import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildServer } from '../../src/api/server.js';
import { getClient, pool, query } from '../../src/db/client.js';
import { AuthService } from '../../src/services/auth.js';

describe('Réception des événements quand la base ralentit', () => {
  let app: FastifyInstance;
  let endpointId: string;
  let keyId: string;
  const rawKey = `ev_test_saturation_${Date.now()}`;
  const send = () =>
    app.inject({
      method: 'POST',
      url: '/api/v1/events',
      headers: { 'x-api-key': rawKey },
      payload: { endpoint_id: endpointId, event_type: 'test.saturation', payload: {} },
    });

  beforeAll(async () => {
    app = await buildServer();
    await app.ready();
    endpointId = (await query(`INSERT INTO endpoints (name, url, secret) VALUES ('Saturation', 'https://api.example.com/', 'whsec_x') RETURNING id`)).rows[0].id;
    keyId = (
      await query(`INSERT INTO api_keys (name, key_prefix, key_hash, permissions) VALUES ('Saturation', 'ev_test', $1, '["events:write"]') RETURNING id`, [
        AuthService.hashApiKey(rawKey),
      ])
    ).rows[0].id;
  });

  afterEach(() => vi.restoreAllMocks());

  afterAll(async () => {
    await query('DELETE FROM endpoints WHERE id = $1', [endpointId]);
    await query('DELETE FROM api_keys WHERE id = $1', [keyId]);
    await app.close();
  });

  it("accepte les envois même si la ligne de la clé d'API est verrouillée", async () => {
    const blocker = await getClient();
    try {
      await blocker.query('BEGIN');
      await blocker.query('SELECT 1 FROM api_keys WHERE id = $1 FOR UPDATE', [keyId]);
      // Plus d'envois que de connexions disponibles (20)
      const responses = await Promise.all(Array.from({ length: 60 }, send));
      expect(responses.map((r) => r.statusCode)).toEqual(Array(60).fill(202));
    } finally {
      await blocker.query('ROLLBACK');
      blocker.release();
    }
    await vi.waitFor(async () => {
      expect((await query('SELECT last_used_at FROM api_keys WHERE id = $1', [keyId])).rows[0].last_used_at).not.toBeNull();
    });
  });

  it('répond 503 avec Retry-After quand aucune connexion ne se libère', async () => {
    vi.spyOn(pool, 'query').mockRejectedValueOnce(new Error('timeout exceeded when trying to connect') as never);
    const res = await send();
    expect(res.statusCode).toBe(503);
    expect(res.headers['retry-after']).toBe('5');
    expect(res.json().error.code).toBe('SERVICE_UNAVAILABLE');
  });
});
