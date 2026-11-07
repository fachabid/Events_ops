import { pool, query, getClient } from '../db/client.js';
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
  private isRunning: boolean = false;
  private pollTimeout: NodeJS.Timeout | null = null;
  private listenClient: any = null;

  /**
   * Démarre le worker asynchrone et l'écoute des notifications PostgreSQL.
   */
  async start(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;
    console.log('🚀 Moteur de distribution (Delivery Worker) démarré.');

    // 1. Mise en place de l'écoute LISTEN/NOTIFY pour réveil instantané
    await this.setupNotificationListener();

    // 2. Lancement de la boucle de traitement
    this.scheduleNextPoll(0);
  }

  /**
   * Arrête proprement le worker.
   */
  async stop(): Promise<void> {
    this.isRunning = false;
    if (this.pollTimeout) {
      clearTimeout(this.pollTimeout);
      this.pollTimeout = null;
    }

    if (this.listenClient) {
      try {
        await this.listenClient.query('UNLISTEN *');
        this.listenClient.release();
        this.listenClient = null;
      } catch (err) {
        console.error('[Worker] Erreur lors de la fermeture de la connexion LISTEN :', err);
      }
    }
    console.log('🛑 Moteur de distribution arrêté.');
  }

  /**
   * Configure un client dédié pour écouter les canaux PostgreSQL.
   * Permet un réveil à la milliseconde sans attendre le prochain intervalle de polling.
   */
  private async setupNotificationListener(): Promise<void> {
    try {
      this.listenClient = await getClient();
      await this.listenClient.query('LISTEN new_event');
      await this.listenClient.query('LISTEN dlq_replayed');

      this.listenClient.on('notification', (msg: any) => {
        // Un nouvel événement ou un rejeu vient d'arriver -> réveil immédiat !
        if (this.isRunning) {
          this.triggerImmediatePoll();
        }
      });

      this.listenClient.on('error', (err: any) => {
        console.error('[Worker Listen Error] Perte de connexion LISTEN :', err);
        // Tentative de reconnexion après 5 secondes
        setTimeout(() => {
          if (this.isRunning) this.setupNotificationListener();
        }, 5000);
      });
    } catch (err) {
      console.error('[Worker] Impossible d établir la connexion LISTEN :', err);
    }
  }

  private triggerImmediatePoll() {
    if (this.pollTimeout) {
      clearTimeout(this.pollTimeout);
      this.pollTimeout = null;
    }
    setImmediate(() => this.runPollCycle());
  }

  private scheduleNextPoll(delayMs: number = config.WORKER_POLL_INTERVAL_MS) {
    if (!this.isRunning) return;
    this.pollTimeout = setTimeout(() => this.runPollCycle(), delayMs);
  }

  /**
   * Cycle de polling unitaire exécutant un lot d'événements avec FOR UPDATE SKIP LOCKED.
   */
  async runPollCycle(): Promise<void> {
    if (!this.isRunning) return;

    try {
      const processedCount = await this.processBatch();
      // Si des événements ont été traités, on enchaîne immédiatement pour vider la file
      if (processedCount > 0) {
        this.scheduleNextPoll(0);
      } else {
        this.scheduleNextPoll(config.WORKER_POLL_INTERVAL_MS);
      }
    } catch (err) {
      console.error('[Worker] Erreur inattendue dans le cycle de distribution :', err);
      this.scheduleNextPoll(config.WORKER_POLL_INTERVAL_MS * 2);
    }
  }

  /**
   * Dépile et traite un lot d'événements de manière concurrente.
   */
  async processBatch(): Promise<number> {
    const client = await pool.connect();
    let eventsToProcess: LockedEvent[] = [];

    try {
      await client.query('BEGIN');

      // Récupération proactive des événements orphelins bloqués en 'PROCESSING' depuis plus de 5 minutes (ex: crash brutal d'un conteneur)
      await client.query(`
        UPDATE events 
        SET status = 'PENDING', updated_at = NOW() 
        WHERE status = 'PROCESSING' AND updated_at < NOW() - INTERVAL '5 minutes'
      `);

      // Sélection concurrente non-bloquante avec SKIP LOCKED
      const selectSql = `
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
      `;

      const res = await client.query<LockedEvent>(selectSql, [config.WORKER_CONCURRENCY]);
      eventsToProcess = res.rows;

      if (eventsToProcess.length > 0) {
        // Marque immédiatement les événements sélectionnés comme 'PROCESSING'
        const ids = eventsToProcess.map((e) => e.id);
        await client.query(
          `UPDATE events SET status = 'PROCESSING', updated_at = NOW() WHERE id = ANY($1::uuid[])`,
          [ids]
        );
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      console.error('[Worker] Erreur lors du verrouillage des événements :', err);
      return 0;
    } finally {
      client.release();
    }

    if (eventsToProcess.length === 0) {
      return 0;
    }

    // Traitement concurrent en parallèle des événements verrouillés
    await Promise.allSettled(eventsToProcess.map((event) => this.deliverSingleEvent(event)));

    return eventsToProcess.length;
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
        attemptNumber: event.attempts_count + 1,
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
      attemptNumber: newAttemptsCount,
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
    attemptNumber: number;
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
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `;
    try {
      await query(sql, [
        data.eventId,
        data.endpointId,
        data.attemptNumber,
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
