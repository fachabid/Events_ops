import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { query } from '../../db/client.js';
import { AuditService } from '../../services/audit.js';
import { requireSession, requireRole } from '../middleware/auth.js';
import { nextCronRun } from '../../services/cron.js';
import { config } from '../../config.js';

const createScheduleSchema = z.object({
  endpoint_id: z.string().uuid('ID de destination invalide (UUID requis)'),
  name: z.string().min(2, 'Le nom doit comporter au moins 2 caractères').max(255),
  cron_expression: z.string().min(1, 'Expression cron requise').max(64),
  event_type: z.string().min(1, 'Type d événement requis').max(128),
  payload: z.record(z.string(), z.any()).default({}),
  is_active: z.boolean().default(true),
});

const updateScheduleSchema = z.object({
  name: z.string().min(2).max(255).optional(),
  cron_expression: z.string().min(1).max(64).optional(),
  event_type: z.string().min(1).max(128).optional(),
  payload: z.record(z.string(), z.any()).optional(),
  is_active: z.boolean().optional(),
});

export async function scheduleRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requireSession);

  /**
   * GET /api/v1/schedules
   * Liste les tâches planifiées récurrentes avec pagination, recherche et filtres de statut.
   */
  fastify.get('/', async (request: FastifyRequest, reply: FastifyReply) => {
    const q = request.query as {
      limit?: string;
      offset?: string;
      search?: string;
      is_active?: string;
      all?: string;
    };

    const isAll = q.all === 'true';
    const limit = Math.min(Math.max(parseInt(q.limit || '20', 10) || 20, 1), 100);
    const offset = Math.max(parseInt(q.offset || '0', 10) || 0, 0);

    const conditions: string[] = [];
    const values: any[] = [];

    if (q.search && q.search.trim()) {
      values.push(`%${q.search.trim()}%`);
      conditions.push(`(
        s.name ILIKE $${values.length} OR
        s.event_type ILIKE $${values.length} OR
        ep.name ILIKE $${values.length} OR
        ep.url ILIKE $${values.length}
      )`);
    }

    if (q.is_active !== undefined && (q.is_active === 'true' || q.is_active === 'false')) {
      values.push(q.is_active === 'true');
      conditions.push(`s.is_active = $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Calcul du total filtré
    const countSql = `
      SELECT COUNT(*)::int as count
      FROM schedules s
      JOIN endpoints ep ON s.endpoint_id = ep.id
      ${whereClause}
    `;
    const countRes = await query<{ count: number }>(countSql, values);
    const total = countRes.rows[0]?.count || 0;

    // Statistiques globales
    const statsSql = `
      SELECT
        COUNT(*)::int as total,
        COUNT(*) FILTER (WHERE s.is_active = true)::int as active,
        COUNT(*) FILTER (WHERE s.is_active = false)::int as paused
      FROM schedules s
    `;
    const statsRes = await query<{ total: number; active: number; paused: number }>(statsSql);
    const stats = statsRes.rows[0] || { total: 0, active: 0, paused: 0 };

    let sql = `
      SELECT s.id, s.endpoint_id, ep.name as endpoint_name, ep.url as endpoint_url, ep.is_active as endpoint_is_active,
             s.name, s.cron_expression, s.event_type, s.payload, s.is_active,
             s.last_run_at, s.next_run_at, s.created_at, s.updated_at
      FROM schedules s
      JOIN endpoints ep ON s.endpoint_id = ep.id
      ${whereClause}
      ORDER BY s.created_at DESC
    `;

    if (!isAll) {
      values.push(limit);
      sql += ` LIMIT $${values.length}`;
      values.push(offset);
      sql += ` OFFSET $${values.length}`;
    }

    const { rows } = await query(sql, values);
    return reply.send({
      schedules: rows,
      total,
      limit: isAll ? total : limit,
      offset: isAll ? 0 : offset,
      stats,
    });
  });

  /**
   * POST /api/v1/schedules
   * Création d'une tâche récurrente (Cron Webhook).
   */
  fastify.post('/', { preHandler: [requireRole(['ADMIN', 'OPERATOR'])] }, async (request: FastifyRequest, reply: FastifyReply) => {
    const parseResult = createScheduleSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Paramètres invalides', details: parseResult.error.format() },
      });
    }

    const { endpoint_id, name, cron_expression, event_type, payload, is_active } = parseResult.data;

    // 1. Validation de l'expression cron avec Croner
    let nextRunDate: Date | null = null;
    try {
      nextRunDate = nextCronRun(cron_expression);
      if (!nextRunDate) {
        return reply.status(400).send({
          error: { code: 'INVALID_CRON', message: 'L expression cron ne produit aucune date future valide.' },
        });
      }
    } catch (err: any) {
      return reply.status(400).send({
        error: { code: 'INVALID_CRON', message: `Expression cron invalide : ${err.message}` },
      });
    }

    // 2. Vérification de l'endpoint cible
    const epCheck = await query('SELECT id FROM endpoints WHERE id = $1', [endpoint_id]);
    if (epCheck.rows.length === 0) {
      return reply.status(404).send({
        error: { code: 'ENDPOINT_NOT_FOUND', message: 'La destination spécifiée n existe pas.' },
      });
    }

    // 3. Insertion en base
    const insertSql = `
      INSERT INTO schedules (endpoint_id, name, cron_expression, event_type, payload, is_active, next_run_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `;
    const res = await query(insertSql, [
      endpoint_id,
      name,
      cron_expression,
      event_type,
      JSON.stringify(payload),
      is_active,
      nextRunDate,
    ]);

    const createdSchedule = res.rows[0];

    await AuditService.log({
      userId: request.user?.id,
      action: 'SCHEDULE_CREATED',
      targetType: 'schedule',
      targetId: createdSchedule.id,
      details: { name: createdSchedule.name, cron: createdSchedule.cron_expression },
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || null,
    });

    return reply.status(201).send({ schedule: createdSchedule });
  });

  /**
   * PATCH /api/v1/schedules/:id
   * Mise à jour d'une tâche récurrente.
   */
  fastify.patch<{ Params: { id: string } }>('/:id', { preHandler: [requireRole(['ADMIN', 'OPERATOR'])] }, async (request, reply) => {
    const { id } = request.params;
    const parseResult = updateScheduleSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Paramètres invalides', details: parseResult.error.format() },
      });
    }

    const updates = parseResult.data;
    const fields: string[] = [];
    const values: any[] = [];

    if (updates.name !== undefined) {
      values.push(updates.name);
      fields.push(`name = $${values.length}`);
    }
    // La prochaine échéance est recalculée si la fréquence change, ou à la reprise d'une tâche en pause
    // (sinon l'échéance passée pendant la pause partirait aussitôt).
    if (updates.cron_expression !== undefined || updates.is_active === true) {
      const current = await query<{ cron_expression: string; is_active: boolean; next_run_at: Date }>(
        'SELECT cron_expression, is_active, next_run_at FROM schedules WHERE id = $1',
        [id]
      );
      if (current.rows.length === 0) {
        return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Tâche planifiée introuvable.' } });
      }
      const { cron_expression: currentCron, is_active: wasActive, next_run_at: currentNextRun } = current.rows[0];
      const expression = updates.cron_expression ?? currentCron;
      try {
        const unchanged = wasActive && expression === currentCron;
        const nextDate = unchanged ? currentNextRun : nextCronRun(expression);
        if (!nextDate) throw new Error('Aucune prochaine date');
        values.push(expression);
        fields.push(`cron_expression = $${values.length}`);
        values.push(nextDate);
        fields.push(`next_run_at = $${values.length}`);
      } catch (err: any) {
        return reply.status(400).send({
          error: { code: 'INVALID_CRON', message: `Expression cron invalide : ${err.message}` },
        });
      }
    }
    if (updates.event_type !== undefined) {
      values.push(updates.event_type);
      fields.push(`event_type = $${values.length}`);
    }
    if (updates.payload !== undefined) {
      values.push(JSON.stringify(updates.payload));
      fields.push(`payload = $${values.length}`);
    }
    if (updates.is_active !== undefined) {
      values.push(updates.is_active);
      fields.push(`is_active = $${values.length}`);
    }

    if (fields.length === 0) {
      return reply.status(400).send({ error: { code: 'NO_UPDATES', message: 'Aucun champ à modifier.' } });
    }

    values.push(id);
    const updateSql = `
      UPDATE schedules
      SET ${fields.join(', ')}
      WHERE id = $${values.length}
      RETURNING *
    `;
    const res = await query(updateSql, values);

    if (res.rows.length === 0) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Tâche planifiée introuvable.' } });
    }

    await AuditService.log({
      userId: request.user?.id,
      action: 'SCHEDULE_UPDATED',
      targetType: 'schedule',
      targetId: id,
      details: updates,
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || null,
    });

    return reply.send({ schedule: res.rows[0] });
  });

  /**
   * DELETE /api/v1/schedules/:id
   * Suppression d'une tâche récurrente.
   */
  fastify.delete<{ Params: { id: string } }>('/:id', { preHandler: [requireRole(['ADMIN', 'OPERATOR'])] }, async (request, reply) => {
    const { id } = request.params;
    const res = await query('DELETE FROM schedules WHERE id = $1 RETURNING id, name', [id]);

    if (res.rows.length === 0) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Tâche planifiée introuvable.' } });
    }

    await AuditService.log({
      userId: request.user?.id,
      action: 'SCHEDULE_DELETED',
      targetType: 'schedule',
      targetId: id,
      details: { name: res.rows[0].name },
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || null,
    });

    return reply.send({ message: 'Tâche planifiée supprimée avec succès.' });
  });

  /**
   * POST /api/v1/schedules/:id/trigger
   * Déclenche manuellement et immédiatement la tâche planifiée.
   */
  fastify.post<{ Params: { id: string } }>('/:id/trigger', { preHandler: [requireRole(['ADMIN', 'OPERATOR'])] }, async (request, reply) => {
    const { id } = request.params;

    const schedRes = await query('SELECT * FROM schedules WHERE id = $1', [id]);
    if (schedRes.rows.length === 0) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Tâche planifiée introuvable.' } });
    }

    const schedule = schedRes.rows[0];

    const epRes = await query('SELECT id, is_active FROM endpoints WHERE id = $1', [schedule.endpoint_id]);
    if (epRes.rows.length === 0) {
      return reply.status(404).send({ error: { code: 'ENDPOINT_NOT_FOUND', message: 'La destination associée n existe plus.' } });
    }
    if (!epRes.rows[0].is_active) {
      return reply.status(400).send({
        error: { code: 'ENDPOINT_INACTIVE', message: 'Impossible de déclencher la tâche : la destination cible est désactivée.' },
      });
    }

    const insertEventSql = `
      INSERT INTO events (endpoint_id, event_type, payload, status, next_retry_at, max_retries)
      VALUES ($1, $2, $3, 'PENDING', NOW(), $4)
      RETURNING id, status, created_at
    `;
    const eventRes = await query(insertEventSql, [
      schedule.endpoint_id,
      schedule.event_type,
      typeof schedule.payload === 'string' ? schedule.payload : JSON.stringify(schedule.payload || {}),
      config.DEFAULT_MAX_RETRIES,
    ]);

    const createdEvent = eventRes.rows[0];

    await query('UPDATE schedules SET last_run_at = NOW(), updated_at = NOW() WHERE id = $1', [id]);

    query(`NOTIFY new_event, '${createdEvent.id}'`).catch(() => {});

    await AuditService.log({
      userId: request.user?.id,
      action: 'SCHEDULE_TRIGGERED',
      targetType: 'schedule',
      targetId: id,
      details: {
        scheduleName: schedule.name,
        eventId: createdEvent.id,
        eventType: schedule.event_type,
      },
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || null,
    });

    return reply.status(202).send({
      message: 'Tâche récurrente déclenchée immédiatement avec succès.',
      event_id: createdEvent.id,
    });
  });
}
