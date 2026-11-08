import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import crypto from 'crypto';
import { query } from '../../db/client.js';
import { validateUrlSafety } from '../../services/ssrf.js';
import { CircuitBreakerService } from '../../services/circuit-breaker.js';
import { AuditService } from '../../services/audit.js';
import { requireSession, requireRole } from '../middleware/auth.js';
import { config } from '../../config.js';

const createEndpointSchema = z.object({
  name: z.string().min(2, 'Le nom doit comporter au moins 2 caractères'),
  url: z.string().url('URL de destination invalide'),
  secret: z.string().min(16, 'Le secret doit comporter au moins 16 caractères').optional(),
  is_active: z.boolean().default(true),
});

const updateEndpointSchema = z.object({
  name: z.string().min(2).optional(),
  url: z.string().url().optional(),
  secret: z.string().min(16).optional(),
  is_active: z.boolean().optional(),
});

export async function endpointRoutes(fastify: FastifyInstance) {
  // Les routes endpoints sont réservées aux opérateurs authentifiés
  fastify.addHook('preHandler', requireSession);

  /**
   * GET /api/v1/endpoints
   * Liste toutes les destinations avec l'état de leur coupe-circuit associé.
   */
  fastify.get('/', async (request: FastifyRequest, reply: FastifyReply) => {
    const sql = `
      SELECT e.id, e.name, e.url, e.secret, e.is_active, e.created_at, e.updated_at,
             COALESCE(cb.state, 'CLOSED') as circuit_state,
             COALESCE(cb.consecutive_failures, 0) as consecutive_failures,
             cb.last_failure_at, cb.opened_at, cb.next_probe_at
      FROM endpoints e
      LEFT JOIN circuit_breakers cb ON e.id = cb.endpoint_id
      ORDER BY e.created_at DESC
    `;
    const { rows } = await query(sql);
    return reply.send({ endpoints: rows });
  });

  /**
   * POST /api/v1/endpoints
   * Enregistre une nouvelle destination avec validation SSRF préalable.
   */
  fastify.post('/', { preHandler: [requireRole(['ADMIN', 'OPERATOR'])] }, async (request: FastifyRequest, reply: FastifyReply) => {
    const parseResult = createEndpointSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Paramètres invalides', details: parseResult.error.format() },
      });
    }

    const { name, url, is_active } = parseResult.data;

    // 1. Validation Anti-SSRF stricte de l'URL cible
    if (config.SSRF_PROTECTION_ENABLED) {
      const ssrfCheck = await validateUrlSafety(url);
      if (!ssrfCheck.isSafe) {
        return reply.status(400).send({
          error: {
            code: 'SSRF_BLOCKED',
            message: `URL refusée par la protection anti-SSRF : ${ssrfCheck.reason}`,
          },
        });
      }
    }

    // 2. Génération automatique du secret HMAC si non fourni
    const secret =
      parseResult.data.secret ||
      `whsec_${crypto.randomBytes(24).toString('hex')}`;

    // 3. Enregistrement en base
    const insertSql = `
      INSERT INTO endpoints (name, url, secret, is_active)
      VALUES ($1, $2, $3, $4)
      RETURNING id, name, url, secret, is_active, created_at
    `;
    const res = await query(insertSql, [name, url, secret, is_active]);
    const createdEndpoint = res.rows[0];

    // 4. Initialisation du circuit breaker pour cet endpoint
    await CircuitBreakerService.getOrCreate(createdEndpoint.id);

    // 5. Journalisation d'audit
    await AuditService.log({
      userId: request.user?.id,
      action: 'ENDPOINT_CREATED',
      targetType: 'endpoint',
      targetId: createdEndpoint.id,
      details: { name: createdEndpoint.name, url: createdEndpoint.url },
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || null,
    });

    return reply.status(201).send({ endpoint: createdEndpoint });
  });

  /**
   * GET /api/v1/endpoints/:id
   * Détail d'une destination avec statistiques de livraison.
   */
  fastify.get<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const { id } = request.params;
    const sql = `
      SELECT e.id, e.name, e.url, e.secret, e.is_active, e.created_at, e.updated_at,
             COALESCE(cb.state, 'CLOSED') as circuit_state,
             COALESCE(cb.consecutive_failures, 0) as consecutive_failures,
             cb.last_failure_at, cb.opened_at, cb.next_probe_at
      FROM endpoints e
      LEFT JOIN circuit_breakers cb ON e.id = cb.endpoint_id
      WHERE e.id = $1
    `;
    const res = await query(sql, [id]);
    if (res.rows.length === 0) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Destination introuvable.' } });
    }

    return reply.send({ endpoint: res.rows[0] });
  });

  /**
   * PATCH /api/v1/endpoints/:id
   * Modification d'une destination.
   */
  fastify.patch<{ Params: { id: string } }>('/:id', { preHandler: [requireRole(['ADMIN', 'OPERATOR'])] }, async (request, reply) => {
    const { id } = request.params;
    const parseResult = updateEndpointSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Paramètres invalides', details: parseResult.error.format() },
      });
    }

    const updates = parseResult.data;

    // Si l'URL est modifiée, revérifier la sécurité SSRF
    if (updates.url && config.SSRF_PROTECTION_ENABLED) {
      const ssrfCheck = await validateUrlSafety(updates.url);
      if (!ssrfCheck.isSafe) {
        return reply.status(400).send({
          error: {
            code: 'SSRF_BLOCKED',
            message: `Nouvelle URL refusée par la protection anti-SSRF : ${ssrfCheck.reason}`,
          },
        });
      }
    }

    const fields: string[] = [];
    const values: any[] = [];

    if (updates.name !== undefined) {
      values.push(updates.name);
      fields.push(`name = $${values.length}`);
    }
    if (updates.url !== undefined) {
      values.push(updates.url);
      fields.push(`url = $${values.length}`);
    }
    if (updates.secret !== undefined) {
      values.push(updates.secret);
      fields.push(`secret = $${values.length}`);
    }
    if (updates.is_active !== undefined) {
      values.push(updates.is_active);
      fields.push(`is_active = $${values.length}`);
    }

    if (fields.length === 0) {
      return reply.status(400).send({ error: { code: 'NO_UPDATES', message: 'Aucun champ à mettre à jour.' } });
    }

    values.push(id);
    const updateSql = `
      UPDATE endpoints
      SET ${fields.join(', ')}
      WHERE id = $${values.length}
      RETURNING id, name, url, secret, is_active, updated_at
    `;
    const res = await query(updateSql, values);

    if (res.rows.length === 0) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Destination introuvable.' } });
    }

    await AuditService.log({
      userId: request.user?.id,
      action: 'ENDPOINT_UPDATED',
      targetType: 'endpoint',
      targetId: id,
      details: updates,
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || null,
    });

    return reply.send({ endpoint: res.rows[0] });
  });

  /**
   * DELETE /api/v1/endpoints/:id
   * Suppression d'une destination.
   */
  fastify.delete<{ Params: { id: string } }>('/:id', { preHandler: [requireRole(['ADMIN', 'OPERATOR'])] }, async (request, reply) => {
    const { id } = request.params;
    const res = await query('DELETE FROM endpoints WHERE id = $1 RETURNING id, name', [id]);

    if (res.rows.length === 0) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Destination introuvable.' } });
    }

    await AuditService.log({
      userId: request.user?.id,
      action: 'ENDPOINT_DELETED',
      targetType: 'endpoint',
      targetId: id,
      details: { name: res.rows[0].name },
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || null,
    });

    return reply.send({ message: 'Destination supprimée avec succès.' });
  });

  /**
   * POST /api/v1/endpoints/:id/reset-circuit
   * Réinitialisation manuelle du coupe-circuit d'un endpoint par un opérateur.
   */
  fastify.post<{ Params: { id: string } }>('/:id/reset-circuit', { preHandler: [requireRole(['ADMIN', 'OPERATOR'])] }, async (request, reply) => {
    const { id } = request.params;

    // Vérifier que l'endpoint existe
    const epCheck = await query('SELECT id, name FROM endpoints WHERE id = $1', [id]);
    if (epCheck.rows.length === 0) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Destination introuvable.' } });
    }

    await CircuitBreakerService.resetCircuit(id);

    await AuditService.log({
      userId: request.user?.id,
      action: 'CIRCUIT_BREAKER_RESET',
      targetType: 'circuit_breaker',
      targetId: id,
      details: { endpointName: epCheck.rows[0].name },
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || null,
    });

    return reply.send({ message: 'Coupe-circuit réinitialisé avec succès en position CLOSED.' });
  });
}
