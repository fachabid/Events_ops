import { query } from '../db/client.js';
import { config } from '../config.js';

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerRecord {
  endpoint_id: string;
  state: CircuitState;
  consecutive_failures: number;
  last_failure_at: Date | null;
  opened_at: Date | null;
  next_probe_at: Date | null;
}

export class CircuitBreakerService {
  /**
   * Récupère ou initialise l'état du coupe-circuit pour un endpoint donné.
   */
  static async getOrCreate(endpointId: string): Promise<CircuitBreakerRecord> {
    const selectSql = `
      SELECT endpoint_id, state, consecutive_failures, last_failure_at, opened_at, next_probe_at
      FROM circuit_breakers
      WHERE endpoint_id = $1
    `;
    const res = await query<CircuitBreakerRecord>(selectSql, [endpointId]);

    if (res.rows.length > 0) {
      return res.rows[0];
    }

    const insertSql = `
      INSERT INTO circuit_breakers (endpoint_id, state, consecutive_failures)
      VALUES ($1, 'CLOSED', 0)
      ON CONFLICT (endpoint_id) DO UPDATE SET updated_at = NOW()
      RETURNING endpoint_id, state, consecutive_failures, last_failure_at, opened_at, next_probe_at
    `;
    const insertRes = await query<CircuitBreakerRecord>(insertSql, [endpointId]);
    return insertRes.rows[0];
  }

  /**
   * Détermine si une requête réseau peut être expédiée vers cet endpoint.
   *
   * Quand le délai de repos est écoulé, une seule sonde est autorisée : la réservation est un UPDATE
   * conditionnel, donc un seul appelant l'obtient, même entre plusieurs instances du moteur.
   * La réservation expire après 60 secondes, au cas où l'instance qui sonde s'arrêterait brutalement.
   */
  static async canExecute(endpointId: string): Promise<boolean> {
    const cb = await this.getOrCreate(endpointId);
    if (cb.state === 'CLOSED') return true;

    const probe = await query(
      `UPDATE circuit_breakers
       SET state = 'HALF_OPEN', next_probe_at = NOW() + INTERVAL '60 seconds'
       WHERE endpoint_id = $1
         AND state IN ('OPEN', 'HALF_OPEN')
         AND (next_probe_at IS NULL OR next_probe_at <= NOW())`,
      [endpointId]
    );
    return probe.rowCount === 1;
  }

  /**
   * Enregistre un succès de livraison.
   * Rétablit le circuit en position normale (CLOSED) et remet le compteur d'échecs à zéro.
   */
  static async recordSuccess(endpointId: string): Promise<void> {
    const res = await query(
      `UPDATE circuit_breakers
       SET state = 'CLOSED',
           consecutive_failures = 0,
           opened_at = NULL,
           next_probe_at = NULL
       WHERE endpoint_id = $1 AND state <> 'CLOSED'`,
      [endpointId]
    );
    if (!res.rowCount) {
      // Circuit déjà fermé : on efface les échecs passagers, sans annoncer un rétablissement
      await query('UPDATE circuit_breakers SET consecutive_failures = 0 WHERE endpoint_id = $1 AND consecutive_failures > 0', [endpointId]);
      return;
    }
    try {
      await query(`NOTIFY circuit_reset, '${endpointId}'`);
    } catch {}
  }

  /**
   * Enregistre un échec de livraison, en une seule instruction SQL pour que des échecs simultanés soient tous comptés.
   * Ouvre le circuit si le seuil est atteint, ou si la sonde (HALF_OPEN) échoue.
   */
  static async recordFailure(
    endpointId: string,
    threshold: number = config.CIRCUIT_BREAKER_FAILURE_THRESHOLD,
    resetTimeoutMs: number = config.CIRCUIT_BREAKER_RESET_TIMEOUT_MS
  ): Promise<{ tripped: boolean; newState: CircuitState; consecutiveFailures: number }> {
    await this.getOrCreate(endpointId);

    // Un échec tardif sur un circuit déjà OPEN est compté sans repousser la prochaine sonde
    const trips = `(state = 'HALF_OPEN' OR (state = 'CLOSED' AND consecutive_failures + 1 >= $2::int))`;
    const res = await query<{ state: CircuitState; consecutive_failures: number; tripped: boolean }>(
      `UPDATE circuit_breakers
       SET consecutive_failures = consecutive_failures + 1,
           last_failure_at = NOW(),
           opened_at = CASE WHEN ${trips} THEN COALESCE(opened_at, NOW()) ELSE opened_at END,
           next_probe_at = CASE WHEN ${trips} THEN NOW() + $3::int * INTERVAL '1 millisecond' ELSE next_probe_at END,
           state = CASE WHEN ${trips} THEN 'OPEN' ELSE state END
       WHERE endpoint_id = $1
       RETURNING state, consecutive_failures,
                 (state = 'OPEN' AND next_probe_at = NOW() + $3::int * INTERVAL '1 millisecond') AS tripped`,
      [endpointId, threshold, resetTimeoutMs]
    );

    // La destination a pu être supprimée pendant l'envoi
    const row = res.rows[0] ?? { state: 'CLOSED' as CircuitState, consecutive_failures: 0, tripped: false };
    if (row.tripped) {
      try {
        await query(`NOTIFY circuit_tripped, '${endpointId}'`);
      } catch {}
    }
    return { tripped: row.tripped, newState: row.state, consecutiveFailures: row.consecutive_failures };
  }

  /**
   * Réinitialisation manuelle du coupe-circuit par un opérateur du dashboard.
   */
  static async resetCircuit(endpointId: string): Promise<void> {
    await this.recordSuccess(endpointId);
  }
}
