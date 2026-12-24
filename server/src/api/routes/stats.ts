import { FastifyInstance } from 'fastify';
import { query } from '../../db/client.js';
import { requireApiKeyOrRole } from '../middleware/auth.js';

const requireStatsRead = requireApiKeyOrRole('events:read', ['ADMIN', 'OPERATOR', 'VIEWER']);

export async function statsRoutes(fastify: FastifyInstance): Promise<void> {
  const getStatsHandler = async (_request: any, reply: any) => {
    // 1. Décompte des événements par statut
    const eventsStatusSql = `
      SELECT status, count(*)::int as count
      FROM events
      GROUP BY status
    `;
    const eventsStatusRes = await query(eventsStatusSql);

    const counts: Record<string, number> = {
      DELIVERED: 0,
      PENDING: 0,
      DEAD_LETTER: 0,
      FAILED: 0,
    };
    let totalEvents = 0;

    for (const row of eventsStatusRes.rows) {
      if (counts[row.status] !== undefined) {
        counts[row.status] = row.count;
      }
      totalEvents += row.count;
    }

    // 2. Décompte des endpoints et des coupe-circuits ouverts
    const endpointsRes = await query(`
      SELECT 
        count(*)::int as total,
        count(CASE WHEN is_active THEN 1 END)::int as active
      FROM endpoints
    `);
    const endpointCounts = endpointsRes.rows[0] || { total: 0, active: 0 };

    const circuitsRes = await query(`
      SELECT 
        count(CASE WHEN state = 'OPEN' THEN 1 END)::int as open,
        count(CASE WHEN state = 'HALF_OPEN' THEN 1 END)::int as half_open
      FROM circuit_breakers
    `);
    const circuitCounts = circuitsRes.rows[0] || { open: 0, half_open: 0 };

    // 3. Métriques de latence et taux de succès sur les 100 dernières tentatives
    const latencySql = `
      SELECT 
        COALESCE(ROUND(AVG(latency_ms)), 0)::int as avg_latency,
        COALESCE(MAX(latency_ms), 0)::int as max_latency,
        count(*)::int as sample_size,
        count(CASE WHEN response_status >= 200 AND response_status < 300 THEN 1 END)::int as successful_attempts
      FROM (
        SELECT latency_ms, response_status
        FROM delivery_attempts
        ORDER BY created_at DESC
        LIMIT 100
      ) recent
    `;
    const latencyRes = await query(latencySql);
    const latencyData = latencyRes.rows[0] || { avg_latency: 0, max_latency: 0, sample_size: 0, successful_attempts: 0 };

    const successRate = latencyData.sample_size > 0
      ? Math.round((latencyData.successful_attempts / latencyData.sample_size) * 1000) / 10
      : 100.0;

    // 4. Nombre de tâches cron planifiées
    const schedulesRes = await query(`SELECT count(*)::int as total FROM schedules WHERE is_active = true`);
    const activeSchedules = schedulesRes.rows[0]?.total || 0;

    const statsPayload = {
      total_events: totalEvents,
      delivered_events: counts.DELIVERED,
      pending_events: counts.PENDING,
      dlq_events: counts.DEAD_LETTER,
      failed_events: counts.FAILED,
      success_rate_percent: successRate,
      avg_latency_ms: latencyData.avg_latency,
      max_latency_ms: latencyData.max_latency,
      total_endpoints: endpointCounts.total,
      active_endpoints: endpointCounts.active,
      tripped_circuits: circuitCounts.open + circuitCounts.half_open,
      active_schedules: activeSchedules,
    };

    return reply.send({
      ...statsPayload,
      stats: statsPayload,
      timestamp: new Date().toISOString(),
    });
  };

  /**
   * Routes de télémétrie et métriques KPIs (supporte /overview, /dashboard et /).
   */
  fastify.get('/overview', { preHandler: [requireStatsRead] }, getStatsHandler);
  fastify.get('/dashboard', { preHandler: [requireStatsRead] }, getStatsHandler);
  fastify.get('/', { preHandler: [requireStatsRead] }, getStatsHandler);
}
