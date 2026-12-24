import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock du module db/client pour tester la machine à états sans base active
vi.mock('../../src/db/client.js', () => {
  return {
    query: vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
  };
});

import { CircuitBreakerService } from '../../src/services/circuit-breaker.js';
import { query } from '../../src/db/client.js';

describe('Circuit Breaker State Machine', () => {
  const endpointId = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
  const mockedQuery = vi.mocked(query);

  beforeEach(() => {
    vi.clearAllMocks();
    mockedQuery.mockResolvedValue({ rows: [], rowCount: 0 });
  });

  it('autorise l exécution quand le circuit est CLOSED', async () => {
    mockedQuery.mockResolvedValueOnce({
      rows: [
        {
          endpoint_id: endpointId,
          state: 'CLOSED',
          consecutive_failures: 0,
          last_failure_at: null,
          opened_at: null,
          next_probe_at: null,
        },
      ],
      rowCount: 1,
      command: 'SELECT',
      oid: 0,
      fields: [],
    });

    const canExec = await CircuitBreakerService.canExecute(endpointId);
    expect(canExec).toBe(true);
  });

  it('bloque l exécution quand le circuit est OPEN et que le délai de sonde n est pas atteint', async () => {
    const futureDate = new Date(Date.now() + 60000); // Dans 1 minute
    mockedQuery.mockResolvedValueOnce({
      rows: [
        {
          endpoint_id: endpointId,
          state: 'OPEN',
          consecutive_failures: 5,
          last_failure_at: new Date(),
          opened_at: new Date(),
          next_probe_at: futureDate,
        },
      ],
      rowCount: 1,
      command: 'SELECT',
      fields: [],
      oid: 0,
    });

    const canExec = await CircuitBreakerService.canExecute(endpointId);
    expect(canExec).toBe(false);
  });

  it('bascule en HALF_OPEN et autorise la sonde si next_probe_at est dépassé', async () => {
    const pastDate = new Date(Date.now() - 5000); // Il y a 5 secondes
    mockedQuery.mockResolvedValueOnce({
      rows: [
        {
          endpoint_id: endpointId,
          state: 'OPEN',
          consecutive_failures: 5,
          last_failure_at: pastDate,
          opened_at: pastDate,
          next_probe_at: pastDate,
        },
      ],
      rowCount: 1,
      command: 'SELECT',
      fields: [],
      oid: 0,
    });

    mockedQuery.mockResolvedValueOnce({ rows: [], rowCount: 1, command: 'UPDATE', fields: [], oid: 0 });

    const canExec = await CircuitBreakerService.canExecute(endpointId);
    expect(canExec).toBe(true);
    // Vérifie que l'UPDATE a bien été appelé pour basculer en HALF_OPEN
    expect(mockedQuery).toHaveBeenCalledWith(
      expect.stringContaining("state = 'HALF_OPEN'"),
      [endpointId]
    );
  });

  it('déclenche l ouverture du circuit (OPEN) quand le seuil d échecs est atteint', async () => {
    mockedQuery.mockResolvedValueOnce({
      rows: [
        {
          endpoint_id: endpointId,
          state: 'CLOSED',
          consecutive_failures: 4, // 4ème échec
          last_failure_at: null,
          opened_at: null,
          next_probe_at: null,
        },
      ],
      rowCount: 1,
      command: 'SELECT',
      fields: [],
      oid: 0,
    });

    mockedQuery.mockResolvedValueOnce({ rows: [{ state: 'OPEN', consecutive_failures: 5, tripped: true }], rowCount: 1, command: 'UPDATE', fields: [], oid: 0 });

    // Avec un seuil de 5, le 5ème échec doit ouvrir le circuit
    const result = await CircuitBreakerService.recordFailure(endpointId, 5, 60000);

    expect(result.tripped).toBe(true);
    expect(result.newState).toBe('OPEN');
    expect(result.consecutiveFailures).toBe(5);
  });

  it('rétablit le circuit en position CLOSED lors d un succès', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [], rowCount: 1, command: 'UPDATE', fields: [], oid: 0 });

    await CircuitBreakerService.recordSuccess(endpointId);

    expect(mockedQuery).toHaveBeenCalledWith(
      expect.stringContaining("state = 'CLOSED'"),
      [endpointId]
    );
  });
});
