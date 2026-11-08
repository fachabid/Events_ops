import { query } from '../db/client.js';

export type AuditAction =
  | 'USER_LOGIN'
  | 'USER_LOGOUT'
  | 'USER_LOGIN_FAILED'
  | 'USER_CREATED'
  | 'USER_UPDATED'
  | 'USER_DELETED'
  | 'USER_STATUS_TOGGLED'
  | 'USER_PASSWORD_RESET'
  | 'USER_PASSWORD_CHANGED'
  | 'ENDPOINT_CREATED'
  | 'ENDPOINT_UPDATED'
  | 'ENDPOINT_DELETED'
  | 'ENDPOINT_SECRET_REGENERATED'
  | 'CIRCUIT_BREAKER_RESET'
  | 'EVENT_REPLAYED'
  | 'DLQ_MASS_REPLAYED'
  | 'SCHEDULE_CREATED'
  | 'SCHEDULE_UPDATED'
  | 'SCHEDULE_DELETED'
  | 'SCHEDULE_TOGGLED'
  | 'SCHEDULE_TRIGGERED'
  | 'API_KEY_CREATED'
  | 'API_KEY_REVOKED'
  | 'API_KEY_REACTIVATED'
  | 'API_KEY_DELETED';

export type AuditTargetType =
  | 'user'
  | 'endpoint'
  | 'circuit_breaker'
  | 'event'
  | 'dlq'
  | 'schedule'
  | 'api_key';

export interface AuditLogEntry {
  userId?: string | null;
  action: AuditAction;
  targetType: AuditTargetType;
  targetId?: string | null;
  details?: Record<string, any>;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export class AuditService {
  /**
   * Enregistre un événement dans la piste d'audit immuable (audit_logs).
   */
  static async log(entry: AuditLogEntry): Promise<void> {
    const sql = `
      INSERT INTO audit_logs (user_id, action, target_type, target_id, details, ip_address, user_agent)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `;
    try {
      await query(sql, [
        entry.userId || null,
        entry.action,
        entry.targetType,
        entry.targetId || null,
        JSON.stringify(entry.details || {}),
        entry.ipAddress || null,
        entry.userAgent || null,
      ]);
    } catch (err) {
      // Un échec de journalisation ne doit pas interrompre l'opération principale, mais doit être alerté
      console.error('[AuditService Error] Échec de consignation d audit :', err);
    }
  }

  /**
   * Récupère la liste paginée des logs d'audit avec recherche, filtres et statistiques globales.
   */
  static async list(options: {
    limit?: number;
    offset?: number;
    action?: string;
    userId?: string;
    targetType?: string;
    search?: string;
  } = {}) {
    const limit = options.limit || 50;
    const offset = options.offset || 0;
    const params: any[] = [];
    const conditions: string[] = [];

    if (options.search && options.search.trim()) {
      params.push(`%${options.search.trim()}%`);
      conditions.push(`(
        u.name ILIKE $${params.length} OR
        u.email ILIKE $${params.length} OR
        a.target_id ILIKE $${params.length} OR
        a.ip_address ILIKE $${params.length} OR
        a.action ILIKE $${params.length} OR
        a.details::text ILIKE $${params.length}
      )`);
    }

    if (options.action) {
      params.push(options.action);
      conditions.push(`a.action = $${params.length}`);
    }

    if (options.targetType) {
      params.push(options.targetType);
      conditions.push(`a.target_type = $${params.length}`);
    }

    if (options.userId) {
      params.push(options.userId);
      conditions.push(`a.user_id = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const dataSql = `
      SELECT a.id, a.user_id, u.name as user_name, u.email as user_email,
             a.action, a.target_type, a.target_id, a.details,
             a.ip_address, a.user_agent, a.created_at
      FROM audit_logs a
      LEFT JOIN users u ON a.user_id = u.id
      ${whereClause}
      ORDER BY a.created_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `;

    const countSql = `
      SELECT count(*)::int as total
      FROM audit_logs a
      LEFT JOIN users u ON a.user_id = u.id
      ${whereClause}
    `;

    const statsSql = `
      SELECT
        COUNT(*)::int as total,
        COUNT(*) FILTER (WHERE a.created_at >= CURRENT_DATE)::int as today,
        COUNT(*) FILTER (WHERE a.action LIKE 'USER_%')::int as auth_actions,
        COUNT(*) FILTER (WHERE a.action LIKE '%REPLAY%' OR a.action LIKE '%CIRCUIT%')::int as resilience_actions
      FROM audit_logs a
    `;

    const [dataRes, countRes, statsRes] = await Promise.all([
      query(dataSql, [...params, limit, offset]),
      query(countSql, params),
      query(statsSql),
    ]);

    return {
      logs: dataRes.rows,
      audit_logs: dataRes.rows,
      total: countRes.rows[0]?.total || 0,
      limit,
      offset,
      stats: statsRes.rows[0] || { total: 0, today: 0, auth_actions: 0, resilience_actions: 0 },
    };
  }
}
