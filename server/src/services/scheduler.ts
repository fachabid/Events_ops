import { Cron } from 'croner';
import { query } from '../db/client.js';

interface ActiveSchedule {
  id: string;
  endpoint_id: string;
  name: string;
  cron_expression: string;
  event_type: string;
  payload: Record<string, any>;
  is_active: boolean;
  next_run_at: Date;
}

export class CronScheduler {
  private isRunning: boolean = false;
  private activeJobs: Map<string, Cron> = new Map();
  private syncInterval: NodeJS.Timeout | null = null;

  /**
   * Démarre le planificateur de tâches récurrentes.
   */
  async start(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;
    console.log('⏰ Planificateur de tâches (Cron Scheduler) démarré.');

    // 1. Chargement initial des schedules actifs
    await this.refreshJobs();

    // 2. Synchronisation périodique toutes les 30 secondes pour détecter les nouveaux schedules
    this.syncInterval = setInterval(() => {
      if (this.isRunning) {
        this.refreshJobs().catch((err) =>
          console.error('[Scheduler] Erreur de synchronisation des schedules :', err)
        );
      }
    }, 30000);
  }

  /**
   * Arrête toutes les tâches cron en cours d'exécution.
   */
  async stop(): Promise<void> {
    this.isRunning = false;
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }

    for (const [id, job] of this.activeJobs.entries()) {
      job.stop();
    }
    this.activeJobs.clear();
    console.log('🛑 Planificateur de tâches arrêté.');
  }

  /**
   * Recharge la liste des schedules actifs depuis PostgreSQL.
   */
  async refreshJobs(): Promise<void> {
    try {
      const sql = `
        SELECT id, endpoint_id, name, cron_expression, event_type, payload, is_active, next_run_at
        FROM schedules
        WHERE is_active = TRUE
      `;
      const res = await query<ActiveSchedule>(sql);
      const currentIds = new Set<string>();

      for (const schedule of res.rows) {
        currentIds.add(schedule.id);

        // Si le job est déjà instancié et actif, ne pas le recréer
        if (this.activeJobs.has(schedule.id)) {
          continue;
        }

        try {
          // Création du déclencheur Croner
          const job = new Cron(schedule.cron_expression, async () => {
            await this.triggerSchedule(schedule.id);
          });

          this.activeJobs.set(schedule.id, job);
        } catch (err: any) {
          console.error(
            `[Scheduler] Erreur d enregistrement pour la tâche ${schedule.name} (${schedule.cron_expression}) :`,
            err.message
          );
        }
      }

      // Nettoyage des jobs qui ont été désactivés ou supprimés
      for (const [id, job] of this.activeJobs.entries()) {
        if (!currentIds.has(id)) {
          job.stop();
          this.activeJobs.delete(id);
        }
      }
    } catch (err) {
      console.error('[Scheduler] Échec de rafraîchissement des tâches cron :', err);
    }
  }

  /**
   * Déclenche une tâche récurrente : injecte un événement dans la file et calcule la date suivante.
   */
  async triggerSchedule(scheduleId: string): Promise<void> {
    try {
      const { rows } = await query<ActiveSchedule>(
        'SELECT * FROM schedules WHERE id = $1 AND is_active = TRUE',
        [scheduleId]
      );

      if (rows.length === 0) return;
      const schedule = rows[0];

      // 1. Injection du nouvel événement dans la table events
      const insertEventSql = `
        INSERT INTO events (endpoint_id, event_type, payload, status, next_retry_at)
        VALUES ($1, $2, $3, 'PENDING', NOW())
        RETURNING id
      `;
      const eventRes = await query(insertEventSql, [
        schedule.endpoint_id,
        schedule.event_type,
        JSON.stringify(schedule.payload || {}),
      ]);

      const createdEventId = eventRes.rows[0].id;

      // 2. Calcul de la prochaine date d'exécution
      const cronJob = new Cron(schedule.cron_expression);
      const nextRunAt = cronJob.nextRun() || new Date(Date.now() + 3600000);

      // 3. Mise à jour de la table schedules
      await query(
        `UPDATE schedules SET last_run_at = NOW(), next_run_at = $2, updated_at = NOW() WHERE id = $1`,
        [scheduleId, nextRunAt]
      );

      // 4. Notification pour réveiller immédiatement le delivery worker
      query(`NOTIFY new_event, '${createdEventId}'`).catch(() => {});
    } catch (err) {
      console.error(`[Scheduler] Erreur lors du déclenchement de la tâche ${scheduleId} :`, err);
    }
  }
}
