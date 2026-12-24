import type { PoolClient } from 'pg';
import { query, getClient } from '../db/client.js';
import { dispatchWebhook } from '../services/dispatcher.js';
import { CircuitBreakerService } from '../services/circuit-breaker.js';
import { calculateNextRetryDate, isRetryableHttpStatus, isRetryableNetworkError } from '../services/retry.js';
import { config } from '../config.js';

interface LockedEvent {
  id: string;
  endpoint_id: string;
  event_type: string;
  payload: Record<string, any>;
  headers: Record<string, string>;
  attempts_count: number;
  max_retries: number;
  endpoint_name: string;
  endpoint_url: string;
  endpoint_secret: string;
  endpoint_active: boolean;
}

export class DeliveryWorker {
  private isRunning = false;
  private listenClient: any = null;
  private loopPromise: Promise<void> | null = null;
  private readonly inFlight = new Set<Promise<void>>();
  private wakeRequested = false;
  private wakeSleeper: (() => void) | null = null;

  /**
   * Démarre le worker asynchrone et l'écoute des notifications PostgreSQL.
   */
  async start(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;
    console.log('🚀 Moteur de distribution (Delivery Worker) démarré.');

    // 1. Mise en place de l'écoute LISTEN/NOTIFY pour réveil instantané
    await this.setupNotificationListener();

    // 2. Lancement de l'unique boucle de traitement
    this.loopPromise = this.runLoop();
  }

  /**
   * Arrête proprement le worker : plus aucun événement n'est pris, et les envois en cours se terminent
   * (chaque envoi est borné par le délai HTTP du dispatcher).
   */
  async stop(): Promise<void> {
    this.isRunning = false;
    this.wake();
    await this.loopPromise;
    this.loopPromise = null;
    await Promise.allSettled([...this.inFlight]);

    const client = this.listenClient;
    this.listenClient = null;
    if (client) {
      try {
        await client.query('UNLISTEN *');
        client.release();
      } catch (err) {
        console.error('[Worker] Erreur lors de la fermeture de la connexion LISTEN :', err);
      }
    }
    console.log('🛑 Moteur de distribution arrêté.');
  }

  /**
   * Configure un client dédié pour écouter les canaux PostgreSQL.
   * Permet un réveil immédiat sans attendre le prochain intervalle de polling.
   */
  private async setupNotificationListener(): Promise<void> {
    let client: any;
    try {
      client = await getClient();
      client.on('notification', () => this.wake());
      client.on('error', (err: any) => {
        if (this.listenClient !== client) return;
        console.error('[Worker Listen Error] Perte de connexion LISTEN :', err);
        this.listenClient = null;
        client.release(true); // connexion morte : retirée du pool
        this.retryNotificationListener();
      });
      await client.query('LISTEN new_event');
      await client.query('LISTEN dlq_replayed');
      this.listenClient = client;
    } catch (err) {
      console.error('[Worker] Impossible d établir la connexion LISTEN :', err);
      client?.release(true);
      this.retryNotificationListener();
    }
  }

  /** Sans LISTEN, le polling périodique continue d'assurer les livraisons ; on retente toutes les 5 secondes. */
  private retryNotificationListener(): void {
    setTimeout(() => {
      if (this.isRunning && !this.listenClient) void this.setupNotificationListener();
    }, 5000).unref();
  }

  /** Demande un nouveau passage de la boucle, sans jamais en lancer une seconde. */
  private wake(): void {
    this.wakeRequested = true;
    this.wakeSleeper?.();
  }

  private async sleepUntilWoken(delayMs: number): Promise<void> {
    if (!this.wakeRequested) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, delayMs);
        this.wakeSleeper = () => {
          clearTimeout(timer);
          resolve();
        };
      });
      this.wakeSleeper = null;
    }
    this.wakeRequested = false;
  }

  /**
   * Boucle unique : elle remplit les places libres (WORKER_CONCURRENCY au maximum), puis attend
   * la fin d'un envoi, une notification ou l'intervalle de polling.
   * Une destination lente n'occupe que ses propres places et ne retarde pas les autres.
   */
  private async runLoop(): Promise<void> {
    while (this.isRunning) {
      const freeSlots = config.WORKER_CONCURRENCY - this.inFlight.size;
      if (freeSlots > 0) {
        for (const event of await this.claimEvents(freeSlots)) {
          const delivery: Promise<void> = this.deliverSingleEvent(event)
            .catch((err) => {
              // L'événement reste en PROCESSING : il sera repris par la récupération des orphelins
              console.error(`[Worker] Erreur inattendue pendant la livraison de ${event.id} :`, err);
            })
            .finally(() => {
              this.inFlight.delete(delivery);
              this.wake();
            });
          this.inFlight.add(delivery);
        }
      }
      if (this.isRunning) await this.sleepUntilWoken(config.WORKER_POLL_INTERVAL_MS);
    }
  }

  /**
   * Réserve jusqu'à `limit` événements échus (FOR UPDATE SKIP LOCKED) en les passant en PROCESSING.
   */
  private async claimEvents(limit: number): Promise<LockedEvent[]> {
    let client: PoolClient | undefined;
    try {
      client = await getClient();
      await client.query('BEGIN');

      // Récupération des événements orphelins bloqués en 'PROCESSING' depuis plus de 5 minutes (ex : crash brutal d'un conteneur)
      await client.query(`
        UPDATE events 
        SET status = 'PENDING', updated_at = NOW() 
        WHERE status = 'PROCESSING' AND updated_at < NOW() - INTERVAL '5 minutes'
      `);

      const res = await client.query<LockedEvent>(
        `
        SELECT ev.id, ev.endpoint_id, ev.event_type, ev.payload, ev.headers,
               ev.attempts_count, ev.max_retries,
               ep.name as endpoint_name, ep.url as endpoint_url,
               ep.secret as endpoint_secret, ep.is_active as endpoint_active
        FROM events ev
        JOIN endpoints ep ON ev.endpoint_id = ep.id
        WHERE ev.status = 'PENDING'
          AND ev.next_retry_at <= NOW()
        ORDER BY ev.next_retry_at ASC
        LIMIT $1
        FOR UPDATE OF ev SKIP LOCKED
      `,
        [limit]
      );

      if (res.rows.length > 0) {
        await client.query(
          `UPDATE events SET status = 'PROCESSING', updated_at = NOW() WHERE id = ANY($1::uuid[])`,
          [res.rows.map((e) => e.id)]
        );
      }

      await client.query('COMMIT');
      return res.rows;
    } catch (err) {
      await client?.query('ROLLBACK').catch(() => undefined);
      console.error('[Worker] Erreur lors du verrouillage des événements :', err);
      return [];
    } finally {
      client?.release();
    }
  }

  /**
   * Orchestre la tentative de livraison pour un événement unique.
   */
  async deliverSingleEvent(event: LockedEvent): Promise<void> {
    const { id: eventId, endpoint_id: endpointId } = event;

    // 1. Vérification du Coupe-Circuit (Circuit Breaker)
    const canDeliver = await CircuitBreakerService.canExecute(endpointId);
    if (!canDeliver) {
      // Circuit OPEN : la destination est saturée ou en panne.
      // On retarde le réessai sans gaspiller de ressources TCP ni incrémenter les tentatives.
      const delayUntil = new Date(Date.now() + 15000); // Réessaie dans 15 secondes
      await query(
        `UPDATE events SET status = 'PENDING', next_retry_at = $2, updated_at = NOW() WHERE id = $1`,
        [eventId, delayUntil]
      );
      return;
    }

    // 2. Vérification de l'état de l'endpoint
    if (!event.endpoint_active) {
      await query(
        `UPDATE events SET status = 'FAILED', updated_at = NOW() WHERE id = $1`,
        [eventId]
      );
      await this.recordAttempt({
        eventId,
        endpointId,
        errorMessage: 'Destination désactivée par un opérateur',
        latencyMs: 0,
      });
      return;
    }

    // 3. Expédition HTTP du webhook
    const dispatchResult = await dispatchWebhook({
      eventId,
      url: event.endpoint_url,
      secret: event.endpoint_secret,
      payload: event.payload,
      headers: event.headers,
    });

    const newAttemptsCount = event.attempts_count + 1;

    // 4. Enregistrement systématique de la tentative dans delivery_attempts
    await this.recordAttempt({
      eventId,
      endpointId,
      responseStatus: dispatchResult.statusCode,
      responseHeaders: dispatchResult.responseHeaders,
      responseSnippet: dispatchResult.responseSnippet,
      errorMessage: dispatchResult.error,
      latencyMs: dispatchResult.latencyMs,
    });

    // 5. Traitement selon le résultat (Succès vs Échec)
    if (dispatchResult.success) {
      // ✅ SUCCÈS (2xx)
      await CircuitBreakerService.recordSuccess(endpointId);
      await query(
        `UPDATE events 
         SET status = 'DELIVERED', 
             delivered_at = NOW(), 
             attempts_count = $2, 
             updated_at = NOW() 
         WHERE id = $1`,
        [eventId, newAttemptsCount]
      );

      // Notification pour le flux SSE du dashboard
      query(`NOTIFY attempt_created, '${eventId}'`).catch(() => {});
    } else {
      // ❌ ÉCHEC
      // Mise à jour de la santé du coupe-circuit
      await CircuitBreakerService.recordFailure(endpointId);

      const isRetryable =
        isRetryableHttpStatus(dispatchResult.statusCode) ||
        isRetryableNetworkError(new Error(dispatchResult.error));

      if (isRetryable && newAttemptsCount < event.max_retries) {
        // Réessai temporaire avec Backoff Exponentiel + Jitter
        const nextRetryDate = calculateNextRetryDate(newAttemptsCount);
        await query(
          `UPDATE events 
           SET status = 'PENDING', 
               attempts_count = $2, 
               next_retry_at = $3, 
               updated_at = NOW() 
           WHERE id = $1`,
          [eventId, newAttemptsCount, nextRetryDate]
        );
      } else if (newAttemptsCount >= event.max_retries) {
        // 🗄️ Plafond atteint -> Bascule en Dead Letter Queue (DLQ)
        await query(
          `UPDATE events 
           SET status = 'DEAD_LETTER', 
               attempts_count = $2, 
               updated_at = NOW() 
           WHERE id = $1`,
          [eventId, newAttemptsCount]
        );
        query(`NOTIFY dlq_event, '${eventId}'`).catch(() => {});
      } else {
        // Erreur permanente non réessayable (ex: 404, 401, 400) -> Abandon immédiat
        await query(
          `UPDATE events 
           SET status = 'FAILED', 
               attempts_count = $2, 
               updated_at = NOW() 
           WHERE id = $1`,
          [eventId, newAttemptsCount]
        );
      }

      // Notification pour le flux SSE
      query(`NOTIFY attempt_created, '${eventId}'`).catch(() => {});
    }
  }

  private async recordAttempt(data: {
    eventId: string;
    endpointId: string;
    responseStatus?: number;
    responseHeaders?: Record<string, string>;
    responseSnippet?: string;
    errorMessage?: string;
    latencyMs: number;
  }): Promise<void> {
    const sql = `
      INSERT INTO delivery_attempts (
        event_id, endpoint_id, attempt_number, response_status,
        response_headers, response_body_snippet, error_message, latency_ms
      )
      VALUES (
        $1, $2,
        -- Numérotation continue : un rejeu remet attempts_count à zéro mais conserve l'historique
        (SELECT COALESCE(MAX(attempt_number), 0) + 1 FROM delivery_attempts WHERE event_id = $1),
        $3, $4, $5, $6, $7
      )
    `;
    try {
      await query(sql, [
        data.eventId,
        data.endpointId,
        data.responseStatus || null,
        JSON.stringify(data.responseHeaders || {}),
        data.responseSnippet || null,
        data.errorMessage || null,
        data.latencyMs,
      ]);
    } catch (err) {
      console.error('[Worker] Échec d enregistrement de la tentative d envoi :', err);
    }
  }
}
