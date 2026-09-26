import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { AuditService } from '../../services/audit.js';
import { requireSession } from '../middleware/auth.js';

export async function auditRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', requireSession);

  /**
   * GET /api/v1/audit-logs
   * Consultation paginée de la piste d'audit des actions utilisateurs.
   */
  fastify.get('/', async (request: FastifyRequest<{
    Querystring: {
      limit?: number;
      offset?: number;
      action?: string;
      userId?: string;
    };
  }>, reply: FastifyReply) => {
    const limit = Math.min(request.query.limit || 50, 100);
    const offset = request.query.offset || 0;
    const { action, userId } = request.query;

    const result = await AuditService.list({ limit, offset, action, userId });
    return reply.send(result);
  });
}
