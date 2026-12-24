import { pool } from '../db/client.js';
import { config } from '../config.js';
import { nextCronRun } from './cron.js';

interface DueSchedule {
  id: string;
  endpoint_id: string;
  name: string;
  cron_expression: string;
  event_type: string;
  payload: Record<string, any>;
}

const TICK_MS = 1000;
const BATCH_SIZE = 50;

/**
 * Planificateur des tâches récurrentes, piloté par la colonne schedules.next_run_at.
 *
 * - Une modification (fréquence, contenu, pause) s'applique immédiatement : rien n'est gardé en mémoire.
 * - Plusieurs instances peuvent tourner : chaque échéance est verrouillée puis avancée dans la même
 *   transaction que la création de l'événement, elle ne part donc qu'une fois.
 * - Après un arrêt, une échéance manquée est rattrapée une seule fois, pas une fois par période écoulée.
 */
export class CronScheduler {
  private isRunning = false;
  private timer: NodeJS.Timeout | null = null;
  private currentTick: Promise<void> = Promise.resolve();

  async start(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;
    console.log('⏰ Planificateur de tâches (Cron Scheduler) démarré.');
    this.scheduleTick(0);
  }

  async stop(): Promise<void> {
    this.isRunning = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    await this.currentTick;
    console.log('🛑 Planificateur de tâches arrêté.');
  }

  private scheduleTick(delayMs: number): void {
    if (!this.isRunning) return;
    this.timer = setTimeout(() => {
      this.currentTick = this.runDueSchedules()
        .then(() => undefined)
        .catch((err) => console.error('[Scheduler] Erreur lors du traitement des échéances :', err))
        .finally(() => this.scheduleTick(TICK_MS));
    }, delayMs);
  }

  /**
   * Crée un événement pour chaque tâche échue et calcule l'échéance suivante. Retourne le nombre d'événements créés.
   */
  async runDueSchedules(): Promise<number> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query<DueSchedule>(
        `SELECT id, endpoint_id, name, cron_expression, event_type, payload
         FROM schedules
         WHERE is_active = TRUE AND next_run_at <= NOW()
         ORDER BY next_run_at ASC
         LIMIT $1
         FOR UPDATE SKIP LOCKED`,
        [BATCH_SIZE]
      );

      let created = 0;
      for (const schedule of rows) {
        let nextRunAt: Date | null;
        try {
          nextRunAt = nextCronRun(schedule.cron_expression);
        } catch (err: any) {
          console.error(`[Scheduler] Tâche « ${schedule.name} » mise en pause, expression invalide (${schedule.cron_expression}) :`, err.message);
          await client.query('UPDATE schedules SET is_active = FALSE WHERE id = $1', [schedule.id]);
          continue;
        }

        const event = await client.query<{ id: string }>(
          `INSERT INTO events (endpoint_id, event_type, payload, status, next_retry_at, max_retries)
           VALUES ($1, $2, $3, 'PENDING', NOW(), $4)
           RETURNING id`,
          [schedule.endpoint_id, schedule.event_type, JSON.stringify(schedule.payload || {}), config.DEFAULT_MAX_RETRIES]
        );
        // Sans échéance suivante, la tâche est terminée : elle passe en pause
        await client.query(
          `UPDATE schedules
           SET last_run_at = NOW(), next_run_at = COALESCE($2, next_run_at), is_active = $3
           WHERE id = $1`,
          [schedule.id, nextRunAt, nextRunAt !== null]
        );
        // Transactionnel : les workers ne sont réveillés qu'au COMMIT
        await client.query(`SELECT pg_notify('new_event', $1)`, [event.rows[0].id]);
        created++;
      }

      await client.query('COMMIT');
      return created;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
}
