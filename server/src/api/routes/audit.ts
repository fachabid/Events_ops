import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { AuditService } from '../../services/audit.js';
import { requireSession } from '../middleware/auth.js';

export async function auditRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requireSession);

  /**
   * GET /api/v1/audit-logs
   * Consultation paginée de la piste d'audit des actions utilisateurs avec recherche et statistiques.
   */
  fastify.get('/', async (request: FastifyRequest<{
    Querystring: {
      limit?: string | number;
      offset?: string | number;
      action?: string;
      userId?: string;
      target_type?: string;
      search?: string;
    };
  }>, reply: FastifyReply) => {
    const limit = Math.min(Math.max(Number(request.query.limit) || 25, 1), 100);
    const offset = Math.max(Number(request.query.offset) || 0, 0);
    const { action, userId, target_type, search } = request.query;

    const result = await AuditService.list({
      limit,
      offset,
      action,
      userId,
      targetType: target_type,
      search,
    });
    return reply.send(result);
  });
}
