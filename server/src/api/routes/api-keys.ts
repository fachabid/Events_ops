import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { query } from '../../db/client.js';
import { AuthService } from '../../services/auth.js';
import { AuditService } from '../../services/audit.js';
import { requireSession, API_KEY_PERMISSIONS } from '../middleware/auth.js';

const createApiKeySchema = z.object({
  name: z.string().min(2, 'Le nom de la clé doit comporter au moins 2 caractères').max(255),
  permissions: z.array(z.enum(API_KEY_PERMISSIONS)).min(1, 'Choisissez au moins une permission').default(['events:write']),
});

export async function apiKeyRoutes(fastify: FastifyInstance) {
  // Toutes les routes de gestion des clés sont réservées aux opérateurs connectés
  fastify.addHook('preHandler', requireSession);

  /**
   * GET /api/v1/api-keys
   * Liste les clés d'API avec pagination, recherche textuelle, filtre d'état et métriques globales.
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
      conditions.push(`(name ILIKE $${values.length} OR key_prefix ILIKE $${values.length})`);
    }

    if (q.is_active !== undefined && (q.is_active === 'true' || q.is_active === 'false')) {
      values.push(q.is_active === 'true');
      conditions.push(`is_active = $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Total filtré
    const countSql = `SELECT COUNT(*)::int as count FROM api_keys ${whereClause}`;
    const countRes = await query<{ count: number }>(countSql, values);
    const total = countRes.rows[0]?.count || 0;

    // Métriques globales de santé
    const statsSql = `
      SELECT
        COUNT(*)::int as total,
        COUNT(*) FILTER (WHERE is_active = true)::int as active,
        COUNT(*) FILTER (WHERE is_active = false)::int as revoked
      FROM api_keys
    `;
    const statsRes = await query<{ total: number; active: number; revoked: number }>(statsSql);
    const stats = statsRes.rows[0] || { total: 0, active: 0, revoked: 0 };

    let sql = `
      SELECT id, name, key_prefix, permissions, is_active, last_used_at, created_at
      FROM api_keys
      ${whereClause}
      ORDER BY created_at DESC
    `;

    if (!isAll) {
      values.push(limit);
      sql += ` LIMIT $${values.length}`;
      values.push(offset);
      sql += ` OFFSET $${values.length}`;
    }

    const { rows } = await query(sql, values);
    return reply.send({
      api_keys: rows,
      total,
      limit: isAll ? total : limit,
      offset: isAll ? 0 : offset,
      stats,
    });
  });

  /**
   * POST /api/v1/api-keys
   * Génère une nouvelle clé d'API. La clé brute est affichée une seule fois.
   */
  fastify.post('/', async (request: FastifyRequest, reply: FastifyReply) => {
    const parseResult = createApiKeySchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Paramètres invalides', details: parseResult.error.format() },
      });
    }

    if (request.user?.role === 'VIEWER') {
      return reply.status(403).send({
        error: { code: 'FORBIDDEN', message: 'Action non autorisée pour votre profil utilisateur.' },
      });
    }

    const { name, permissions } = parseResult.data;
    const generated = AuthService.generateApiKey(name, permissions);

    const insertSql = `
      INSERT INTO api_keys (name, key_prefix, key_hash, permissions)
      VALUES ($1, $2, $3, $4)
      RETURNING id, name, key_prefix, permissions, is_active, created_at
    `;
    const res = await query(insertSql, [
      generated.name,
      generated.keyPrefix,
      generated.keyHash,
      JSON.stringify(generated.permissions),
    ]);

    const createdRecord = res.rows[0];

    await AuditService.log({
      userId: request.user?.id,
      action: 'API_KEY_CREATED',
      targetType: 'api_key',
      targetId: createdRecord.id,
      details: { name: createdRecord.name, keyPrefix: createdRecord.key_prefix },
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || null,
    });

    return reply.status(201).send({
      api_key: {
        ...createdRecord,
        raw_key: generated.rawKey,
      },
      raw_key: generated.rawKey, // Ne sera plus jamais accessible par la suite !
      warning: "Copiez cette clé maintenant. Pour des raisons de sécurité, elle ne sera plus jamais réaffichée.",
    });
  });

  /**
   * PATCH /api/v1/api-keys/:id/reactivate
   * Réactive une clé d'API précédemment révoquée.
   */
  fastify.patch<{ Params: { id: string } }>('/:id/reactivate', async (request, reply) => {
    if (request.user?.role === 'VIEWER') {
      return reply.status(403).send({
        error: { code: 'FORBIDDEN', message: 'Action non autorisée pour votre profil utilisateur.' },
      });
    }

    const { id } = request.params;
    const res = await query(
      `UPDATE api_keys SET is_active = TRUE, updated_at = NOW() WHERE id = $1 RETURNING id, name`,
      [id]
    );

    if (res.rows.length === 0) {
      return reply.status(404).send({
        error: { code: 'NOT_FOUND', message: "Clé d'API introuvable." },
      });
    }

    await AuditService.log({
      userId: request.user?.id,
      action: 'API_KEY_REACTIVATED',
      targetType: 'api_key',
      targetId: id,
      details: { name: res.rows[0].name },
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || null,
    });

    return reply.send({ message: "Clé d'API réactivée avec succès." });
  });

  /**
   * DELETE /api/v1/api-keys/:id
   * Révoque une clé d'API (ou la supprime définitivement si ?permanent=true).
   */
  fastify.delete<{ Params: { id: string }; Querystring: { permanent?: string } }>('/:id', async (request, reply) => {
    if (request.user?.role === 'VIEWER') {
      return reply.status(403).send({
        error: { code: 'FORBIDDEN', message: 'Action non autorisée pour votre profil utilisateur.' },
      });
    }

    const { id } = request.params;
    const isPermanent = request.query.permanent === 'true';

    if (isPermanent) {
      if (request.user?.role !== 'ADMIN') {
        return reply.status(403).send({
          error: { code: 'FORBIDDEN', message: "Seul un administrateur peut supprimer définitivement une clé d'API." },
        });
      }

      const res = await query(`DELETE FROM api_keys WHERE id = $1 RETURNING id, name`, [id]);
      if (res.rows.length === 0) {
        return reply.status(404).send({
          error: { code: 'NOT_FOUND', message: "Clé d'API introuvable." },
        });
      }

      await AuditService.log({
        userId: request.user?.id,
        action: 'API_KEY_DELETED',
        targetType: 'api_key',
        targetId: id,
        details: { name: res.rows[0].name, permanent: true },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'] || null,
      });

      return reply.send({ message: "Clé d'API supprimée définitivement." });
    }

    const res = await query(
      `UPDATE api_keys SET is_active = FALSE, updated_at = NOW() WHERE id = $1 RETURNING id, name`,
      [id]
    );

    if (res.rows.length === 0) {
      return reply.status(404).send({
        error: { code: 'NOT_FOUND', message: "Clé d'API introuvable." },
      });
    }

    await AuditService.log({
      userId: request.user?.id,
      action: 'API_KEY_REVOKED',
      targetType: 'api_key',
      targetId: id,
      details: { name: res.rows[0].name },
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || null,
    });

    return reply.send({ message: "Clé d'API révoquée avec succès." });
  });
}
