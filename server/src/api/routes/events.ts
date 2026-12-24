import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { query } from '../../db/client.js';
import { AuditService } from '../../services/audit.js';
import { config } from '../../config.js';
import { requireApiKeyOrRole, requireRole } from '../middleware/auth.js';

const ingestEventSchema = z.object({
  endpoint_id: z.string().uuid('ID de destination invalide (UUID requis)'),
  event_type: z.string().min(1, 'Type d événement requis').max(128),
  payload: z.record(z.string(), z.any()),
  headers: z.record(z.string(), z.string()).optional(),
  idempotency_key: z.string().max(255).optional(),
  scheduled_for: z.string().datetime({ message: 'Date scheduled_for ISO 8601 invalide' }).optional(),
});

const requireEventsRead = requireApiKeyOrRole('events:read', ['ADMIN', 'OPERATOR', 'VIEWER']);
const requireEventsWrite = requireApiKeyOrRole('events:write', ['ADMIN', 'OPERATOR']);

export async function eventRoutes(fastify: FastifyInstance) {
  /**
   * POST /api/v1/events
   * Ingestion asynchrone non-bloquante d'un événement.
   * Retourne immédiatement 202 Accepted.
   * 
   * Gère l'idempotence et les envois différés (scheduled_for).
   */
  fastify.post('/', { preHandler: [requireEventsWrite] }, async (request: FastifyRequest, reply: FastifyReply) => {
    const parseResult = ingestEventSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Payload invalide', details: parseResult.error.format() },
      });
    }

    const { endpoint_id, event_type, payload, headers, scheduled_for } = parseResult.data;

    // Récupération de la clé d'idempotence (soit dans le body, soit dans l'en-tête HTTP Idempotency-Key)
    const idempotencyKey =
      parseResult.data.idempotency_key ||
      (request.headers['idempotency-key'] as string | undefined);

    if (idempotencyKey && idempotencyKey.length > 255) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Idempotency-Key : 255 caractères au maximum.' },
      });
    }

    // 1. Vérification que l'endpoint existe et est actif
    const epRes = await query('SELECT id, is_active FROM endpoints WHERE id = $1', [endpoint_id]);
    if (epRes.rows.length === 0) {
      return reply.status(404).send({
        error: { code: 'ENDPOINT_NOT_FOUND', message: 'La destination spécifiée n existe pas.' },
      });
    }

    if (!epRes.rows[0].is_active) {
      return reply.status(400).send({
        error: { code: 'ENDPOINT_INACTIVE', message: 'Cette destination est actuellement désactivée.' },
      });
    }

    // 2. Garantie d'idempotence stricte
    if (idempotencyKey) {
      const existingSql = `
        SELECT id, status, next_retry_at, created_at
        FROM events
        WHERE endpoint_id = $1 AND idempotency_key = $2
      `;
      const existing = await query(existingSql, [endpoint_id, idempotencyKey]);

      if (existing.rows.length > 0) {
        // Renvoi de l'événement déjà existant sans réexpédition en double !
        const row = existing.rows[0];
        return reply.status(200).send({
          event_id: row.id,
          status: row.status,
          next_retry_at: row.next_retry_at,
          created_at: row.created_at,
          is_duplicate: true,
        });
      }
    }

    // 3. Détermination de la date de première tentative (immédiate ou différée)
    const nextRetryAt = scheduled_for ? new Date(scheduled_for) : new Date();

    const insertSql = `
      INSERT INTO events (endpoint_id, idempotency_key, event_type, payload, headers, status, next_retry_at, max_retries)
      VALUES ($1, $2, $3, $4, $5, 'PENDING', $6, $7)
      RETURNING id, status, next_retry_at, created_at
    `;

    // 4. Insertion en base avec gestion atomique des conflits d'idempotence
    try {
      const res = await query(insertSql, [
        endpoint_id,
        idempotencyKey || null,
        event_type,
        JSON.stringify(payload),
        JSON.stringify(headers || {}),
        nextRetryAt,
        config.DEFAULT_MAX_RETRIES,
      ]);

      const createdEvent = res.rows[0];

      // Notification PostgreSQL instantanée (LISTEN/NOTIFY) pour réveiller les workers et le flux SSE
      query(`NOTIFY new_event, '${createdEvent.id}'`).catch(() => {});

      // Réponse immédiate 202 Accepted : le client n'attend JAMAIS l'expédition réseau
      return reply.status(202).send({
        event_id: createdEvent.id,
        status: createdEvent.status,
        next_retry_at: createdEvent.next_retry_at,
        created_at: createdEvent.created_at,
        is_duplicate: false,
      });
    } catch (insertErr: any) {
      // Détection de race condition concurrente sur UNIQUE(endpoint_id, idempotency_key)
      if (insertErr.code === '23505' && idempotencyKey) {
        const existing = await query(
          'SELECT id, status, next_retry_at, created_at FROM events WHERE endpoint_id = $1 AND idempotency_key = $2',
          [endpoint_id, idempotencyKey]
        );
        if (existing.rows.length > 0) {
          const row = existing.rows[0];
          return reply.status(200).send({
            event_id: row.id,
            status: row.status,
            next_retry_at: row.next_retry_at,
            created_at: row.created_at,
            is_duplicate: true,
          });
        }
      }
      // JSONB n'accepte pas le caractère nul (\\u0000)
      if (insertErr.code === '22P05') {
        return reply.status(400).send({
          error: { code: 'VALIDATION_ERROR', message: 'Le contenu contient un caractère nul (\\u0000), non pris en charge.' },
        });
      }
      throw insertErr;
    }
  });

  /**
   * GET /api/v1/events
   * Consultation et filtrage des événements pour le Dashboard.
   */
  fastify.get<{
    Querystring: {
      status?: string;
      endpoint_id?: string;
      limit?: number;
      offset?: number;
      search?: string;
    };
  }>('/', { preHandler: [requireEventsRead] }, async (request, reply) => {
    const { status, endpoint_id, search } = request.query;
    const limit = Math.min(Math.max(Number(request.query.limit) || 50, 1), 100);
    const offset = Math.max(Number(request.query.offset) || 0, 0);

    const conditions: string[] = [];
    const params: any[] = [];

    if (status) {
      params.push(status);
      conditions.push(`ev.status = $${params.length}`);
    }

    if (endpoint_id) {
      params.push(endpoint_id);
      conditions.push(`ev.endpoint_id = $${params.length}`);
    }

    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(ev.id::text ILIKE $${params.length} OR ev.idempotency_key ILIKE $${params.length} OR ev.event_type ILIKE $${params.length})`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const listSql = `
      SELECT ev.id, ev.endpoint_id, ep.name as endpoint_name, ep.url as endpoint_url,
             ev.idempotency_key, ev.event_type, ev.status, ev.attempts_count,
             ev.max_retries, ev.next_retry_at, ev.delivered_at, ev.created_at, ev.updated_at
      FROM events ev
      JOIN endpoints ep ON ev.endpoint_id = ep.id
      ${whereClause}
      ORDER BY ev.created_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `;

    const countSql = `
      SELECT count(*)::int as total
      FROM events ev
      ${whereClause}
    `;

    const [listRes, countRes] = await Promise.all([
      query(listSql, [...params, limit, offset]),
      query(countSql, params),
    ]);

    return reply.send({
      events: listRes.rows,
      total: countRes.rows[0]?.total || 0,
      limit,
      offset,
    });
  });

  /**
   * GET /api/v1/events/:id
   * Détail d'un événement avec son payload JSON et l'historique complet de ses tentatives.
   */
  fastify.get<{ Params: { id: string } }>('/:id', { preHandler: [requireEventsRead] }, async (request, reply) => {
    const { id } = request.params;

    const eventSql = `
      SELECT ev.*, ep.name as endpoint_name, ep.url as endpoint_url
      FROM events ev
      JOIN endpoints ep ON ev.endpoint_id = ep.id
      WHERE ev.id = $1
    `;
    const eventRes = await query(eventSql, [id]);

    if (eventRes.rows.length === 0) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Événement introuvable.' } });
    }

    const attemptsSql = `
      SELECT id, attempt_number, response_status, response_headers,
             response_body_snippet, error_message, latency_ms,
             attempted_at,
             COALESCE(created_at, attempted_at) as created_at
      FROM delivery_attempts
      WHERE event_id = $1
      ORDER BY attempt_number ASC
    `;
    const attemptsRes = await query(attemptsSql, [id]);

    return reply.send({
      event: eventRes.rows[0],
      attempts: attemptsRes.rows,
    });
  });

  /**
   * POST /api/v1/events/:id/replay
   * Rejeu unitaire d'un événement échoué ou en DLQ.
   */
  fastify.post<{ Params: { id: string } }>('/:id/replay', { preHandler: [requireRole(['ADMIN', 'OPERATOR'])] }, async (request, reply) => {
    const { id } = request.params;

    const res = await query(
      `UPDATE events
       SET status = 'PENDING',
           attempts_count = 0,
           next_retry_at = NOW(),
           updated_at = NOW()
       WHERE id = $1 AND status IN ('DEAD_LETTER', 'FAILED')
       RETURNING id, endpoint_id, status`,
      [id]
    );

    if (res.rows.length === 0) {
      const existing = await query('SELECT status FROM events WHERE id = $1', [id]);
      if (existing.rows.length > 0) {
        return reply.status(409).send({
          error: {
            code: 'EVENT_NOT_REPLAYABLE',
            message: 'Seul un événement en échec définitif peut être rejoué.',
            status: existing.rows[0].status,
          },
        });
      }
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Événement introuvable.' } });
    }

    // Réveil immédiat des workers
    query(`NOTIFY new_event, '${id}'`).catch(() => {});

    await AuditService.log({
      userId: request.user?.id,
      action: 'EVENT_REPLAYED',
      targetType: 'event',
      targetId: id,
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || null,
    });

    return reply.send({ message: 'Événement reprogrammé pour expédition immédiate.' });
  });

  /**
   * POST /api/v1/events/replay-dlq
   * Rejeu collectif de l'ensemble des événements en Dead Letter Queue.
   */
  fastify.post('/replay-dlq', { preHandler: [requireRole(['ADMIN', 'OPERATOR'])] }, async (request: FastifyRequest, reply: FastifyReply) => {
    const res = await query(
      `UPDATE events
       SET status = 'PENDING',
           attempts_count = 0,
           next_retry_at = NOW(),
           updated_at = NOW()
       WHERE status = 'DEAD_LETTER'
       RETURNING id`
    );

    const replayedCount = res.rowCount || 0;

    // Réveil des workers
    query(`NOTIFY dlq_replayed, '${replayedCount}'`).catch(() => {});

    await AuditService.log({
      userId: request.user?.id,
      action: 'DLQ_MASS_REPLAYED',
      targetType: 'dlq',
      details: { count: replayedCount },
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || null,
    });

    return reply.send({
      message: `${replayedCount} événement(s) de la DLQ reprogrammé(s) avec succès.`,
      count: replayedCount,
    });
  });
}
