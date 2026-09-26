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
   * Gère la transition automatique de 'OPEN' vers 'HALF_OPEN' si le délai de sonde est atteint.
   */
  static async canExecute(endpointId: string): Promise<boolean> {
    const cb = await this.getOrCreate(endpointId);

    // 1. Circuit Normal (Fermé) -> Tout passe
    if (cb.state === 'CLOSED') {
      return true;
    }

    // 2. Circuit Ouvert (Panne cible en cours) -> Vérifier si le délai de test est arrivé
    if (cb.state === 'OPEN') {
      const now = new Date();
      if (cb.next_probe_at && now >= new Date(cb.next_probe_at)) {
        // Transition vers HALF_OPEN pour tester la cible avec une requête sonde
        await query(
          `UPDATE circuit_breakers SET state = 'HALF_OPEN', updated_at = NOW() WHERE endpoint_id = $1`,
          [endpointId]
        );
        return true;
      }
      return false; // Circuit toujours ouvert : bloquer l'envoi réseau
    }

    // 3. Circuit Half-Open -> Autoriser la tentative sonde
    if (cb.state === 'HALF_OPEN') {
      return true;
    }

    return false;
  }

  /**
   * Enregistre un succès de livraison.
   * Rétablit le circuit en position normale (CLOSED) et remet le compteur d'échecs à zéro.
   */
  static async recordSuccess(endpointId: string): Promise<void> {
    const sql = `
      UPDATE circuit_breakers
      SET state = 'CLOSED',
          consecutive_failures = 0,
          opened_at = NULL,
          next_probe_at = NULL,
          updated_at = NOW()
      WHERE endpoint_id = $1
    `;
    await query(sql, [endpointId]);
    try {
      await query(`NOTIFY circuit_reset, '${endpointId}'`);
    } catch {}
  }

  /**
   * Enregistre un échec de livraison.
   * Si le seuil d'échecs consécutifs est atteint, ouvre le coupe-circuit.
   */
  static async recordFailure(
    endpointId: string,
    threshold: number = config.CIRCUIT_BREAKER_FAILURE_THRESHOLD,
    resetTimeoutMs: number = config.CIRCUIT_BREAKER_RESET_TIMEOUT_MS
  ): Promise<{ tripped: boolean; newState: CircuitState; consecutiveFailures: number }> {
    const cb = await this.getOrCreate(endpointId);
    const newFailures = cb.consecutive_failures + 1;
    const now = new Date();

    // Cas A : La tentative de sonde en HALF_OPEN a échoué -> Re-bascule immédiate en OPEN
    if (cb.state === 'HALF_OPEN') {
      const nextProbe = new Date(now.getTime() + resetTimeoutMs);
      await query(
        `UPDATE circuit_breakers 
         SET state = 'OPEN', 
             consecutive_failures = $2, 
             last_failure_at = $3, 
             next_probe_at = $4,
             updated_at = NOW()
         WHERE endpoint_id = $1`,
        [endpointId, newFailures, now, nextProbe]
      );
      try {
        await query(`NOTIFY circuit_tripped, '${endpointId}'`);
      } catch {}
      return { tripped: true, newState: 'OPEN', consecutiveFailures: newFailures };
    }

    // Cas B : Circuit CLOSED atteignant le seuil maximal d'échecs consécutifs
    if (newFailures >= threshold) {
      const nextProbe = new Date(now.getTime() + resetTimeoutMs);
      await query(
        `UPDATE circuit_breakers 
         SET state = 'OPEN', 
             consecutive_failures = $2, 
             opened_at = $3, 
             last_failure_at = $3, 
             next_probe_at = $4,
             updated_at = NOW()
         WHERE endpoint_id = $1`,
        [endpointId, newFailures, now, nextProbe]
      );
      try {
        await query(`NOTIFY circuit_tripped, '${endpointId}'`);
      } catch {}
      return { tripped: true, newState: 'OPEN', consecutiveFailures: newFailures };
    }

    // Cas C : Échec simple sous le seuil -> Reste CLOSED avec incrément
    await query(
      `UPDATE circuit_breakers 
       SET consecutive_failures = $2, 
           last_failure_at = $3,
           updated_at = NOW()
       WHERE endpoint_id = $1`,
      [endpointId, newFailures, now]
    );

    return { tripped: false, newState: 'CLOSED', consecutiveFailures: newFailures };
  }

  /**
   * Réinitialisation manuelle du coupe-circuit par un opérateur du dashboard.
   */
  static async resetCircuit(endpointId: string): Promise<void> {
    await this.recordSuccess(endpointId);
  }
}
