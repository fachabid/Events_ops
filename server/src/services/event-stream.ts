import { ServerResponse } from 'node:http';
import { getClient, query } from '../db/client.js';

export interface SseEvent<T = any> {
  event: string;
  data: T;
  id?: string;
}

export class EventStreamService {
  private static clients: Set<ServerResponse> = new Set();
  private static listenClient: any = null;
  private static heartbeatInterval: NodeJS.Timeout | null = null;
  private static isRunning: boolean = false;

  /**
   * Initialise l'écoute des notifications PostgreSQL et le battement de cœur (heartbeat).
   */
  static async start(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;

    // 1. Démarrage du battement de cœur (ping SSE toutes les 15 secondes)
    this.heartbeatInterval = setInterval(() => {
      this.sendHeartbeat();
    }, 15000);

    // 2. Écoute des canaux PostgreSQL
    await this.setupNotificationListener();
  }

  /**
   * Arrête le service de streaming et libère les ressources.
   */
  static async stop(): Promise<void> {
    this.isRunning = false;

    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }

    if (this.listenClient) {
      try {
        await this.listenClient.query('UNLISTEN *');
        this.listenClient.release();
        this.listenClient = null;
      } catch (err) {
        console.error('[SSE Stream] Erreur lors de la fermeture du listener :', err);
      }
    }

    // Fermeture propre de toutes les connexions clientes ouvertes
    for (const client of this.clients) {
      try {
        client.end();
      } catch {
        // Ignorer les erreurs sur les clients déjà déconnectés
      }
    }
    this.clients.clear();
  }

  /**
   * Enregistre une nouvelle connexion cliente SSE (Dashboard).
   */
  static addClient(response: ServerResponse): void {
    this.clients.add(response);

    // Événement d'accueil immédiat
    const welcomePayload = JSON.stringify({
      status: 'connected',
      connectedAt: new Date().toISOString(),
      activeClients: this.clients.size,
    });
    response.write(`event: connected\ndata: ${welcomePayload}\n\n`);

    // Nettoyage automatique en cas de fermeture de connexion
    response.on('close', () => {
      this.removeClient(response);
    });
  }

  /**
   * Retire une connexion cliente.
   */
  static removeClient(response: ServerResponse): void {
    this.clients.delete(response);
  }

  /**
   * Nombre de clients actuellement connectés au flux SSE.
   */
  static get clientCount(): number {
    return this.clients.size;
  }

  /**
   * Diffuse un événement formaté SSE à l'ensemble des clients connectés.
   */
  static broadcast(eventName: string, data: any): void {
    if (this.clients.size === 0) return;

    const payload = typeof data === 'string' ? data : JSON.stringify(data);
    const message = `event: ${eventName}\ndata: ${payload}\n\n`;

    for (const client of this.clients) {
      try {
        client.write(message);
      } catch (err) {
        // Client déconnecté de manière abrupte
        this.clients.delete(client);
      }
    }
  }

  /**
   * Envoie un battement de cœur léger (SSE ping) pour maintenir les connexions actives
   * à travers les proxys inverses (Nginx, Cloudflare, Traefik).
   */
  private static sendHeartbeat(): void {
    if (this.clients.size === 0) return;

    for (const client of this.clients) {
      try {
        client.write(': ping\n\n');
      } catch {
        this.clients.delete(client);
      }
    }
  }

  /**
   * Écoute en continu les canaux NOTIFY PostgreSQL.
   */
  private static async setupNotificationListener(): Promise<void> {
    let client: any;
    try {
      client = await getClient();
      client.on('error', (err: any) => {
        if (this.listenClient !== client) return;
        console.error('[SSE Stream Listen Error] Perte de connexion :', err);
        this.listenClient = null;
        client.release(true); // connexion morte : retirée du pool
        this.retryNotificationListener();
      });
      this.listenClient = client;
      await this.listenClient.query('LISTEN attempt_created');
      await this.listenClient.query('LISTEN dlq_event');
      await this.listenClient.query('LISTEN circuit_tripped');
      await this.listenClient.query('LISTEN circuit_reset');
      await this.listenClient.query('LISTEN new_event');

      this.listenClient.on('notification', async (msg: any) => {
        if (!this.isRunning) return;

        try {
          await this.handlePgNotification(msg.channel, msg.payload);
        } catch (err) {
          console.error('[SSE Stream] Erreur traitement notification :', err);
        }
      });
    } catch (err) {
      console.error('[SSE Stream] Impossible de configurer le listener Postgres :', err);
      // Si le gestionnaire d'erreur a déjà rendu la connexion, il a aussi programmé la reconnexion
      if (client && this.listenClient !== client) return;
      this.listenClient = null;
      client?.release(true);
      this.retryNotificationListener();
    }
  }

  private static retryNotificationListener(): void {
    setTimeout(() => {
      if (this.isRunning && !this.listenClient) void this.setupNotificationListener();
    }, 5000).unref();
  }

  /**
   * Traite une notification PostgreSQL et la transforme en événement SSE enrichi.
   */
  private static async handlePgNotification(channel: string, payload?: string): Promise<void> {
    switch (channel) {
      case 'attempt_created': {
        if (!payload) return;
        // Récupération de la dernière tentative liée à cet événement
        const res = await query(
          `SELECT da.id, da.event_id, da.attempt_number, da.response_status, da.latency_ms,
                  da.error_message, da.created_at, ep.name as endpoint_name, ep.url as endpoint_url,
                  ev.event_type, ev.status as event_status
           FROM delivery_attempts da
           JOIN endpoints ep ON da.endpoint_id = ep.id
           JOIN events ev ON da.event_id = ev.id
           WHERE da.event_id = $1
           ORDER BY da.created_at DESC
           LIMIT 1`,
          [payload]
        );

        if (res.rows.length > 0) {
          const attempt = res.rows[0];
          this.broadcast('attempt', {
            id: attempt.id,
            eventId: attempt.event_id,
            eventType: attempt.event_type,
            endpointName: attempt.endpoint_name,
            endpointUrl: attempt.endpoint_url,
            attemptNumber: attempt.attempt_number,
            status: attempt.response_status,
            latencyMs: attempt.latency_ms,
            error: attempt.error_message,
            eventStatus: attempt.event_status,
            createdAt: attempt.created_at,
          });
        }
        break;
      }

      case 'dlq_event': {
        if (!payload) return;
        const res = await query(
          `SELECT ev.id, ev.event_type, ev.attempts_count, ev.updated_at,
                  ep.name as endpoint_name
           FROM events ev
           JOIN endpoints ep ON ev.endpoint_id = ep.id
           WHERE ev.id = $1`,
          [payload]
        );
        if (res.rows.length > 0) {
          const item = res.rows[0];
          this.broadcast('dlq', {
            eventId: item.id,
            eventType: item.event_type,
            endpointName: item.endpoint_name,
            attemptsCount: item.attempts_count,
            timestamp: item.updated_at,
          });
        }
        break;
      }

      case 'circuit_tripped': {
        if (!payload) return;
        const res = await query(
          `SELECT cb.endpoint_id, cb.state, cb.consecutive_failures, cb.next_probe_at,
                  ep.name as endpoint_name
           FROM circuit_breakers cb
           JOIN endpoints ep ON cb.endpoint_id = ep.id
           WHERE cb.endpoint_id = $1`,
          [payload]
        );
        if (res.rows.length > 0) {
          const cb = res.rows[0];
          this.broadcast('circuit', {
            endpointId: cb.endpoint_id,
            endpointName: cb.endpoint_name,
            state: cb.state,
            consecutiveFailures: cb.consecutive_failures,
            nextProbeAt: cb.next_probe_at,
          });
        }
        break;
      }

      case 'circuit_reset': {
        if (!payload) return;
        this.broadcast('circuit_reset', {
          endpointId: payload,
          timestamp: new Date().toISOString(),
        });
        break;
      }

      case 'new_event': {
        this.broadcast('event_ingested', {
          eventId: payload,
          timestamp: new Date().toISOString(),
        });
        break;
      }
    }
  }
}
