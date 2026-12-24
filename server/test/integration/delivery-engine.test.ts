import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildServer } from '../../src/api/server.js';
import { config } from '../../src/config.js';
import { query } from '../../src/db/client.js';
import { CircuitBreakerService } from '../../src/services/circuit-breaker.js';
import { nextCronRun } from '../../src/services/cron.js';
import { CronScheduler } from '../../src/services/scheduler.js';
import { verifyWebhookSignature } from '../../src/services/signer.js';
import { DeliveryWorker } from '../../src/worker/delivery-worker.js';

const SECRET = 'whsec_test_moteur_1234567890';
const initialConfig = { ...config };

/** Attend qu'une condition devienne vraie (les livraisons sont asynchrones). */
async function waitFor<T>(read: () => Promise<T | false | undefined> | T | false | undefined, timeoutMs = 8000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error('Condition non atteinte dans le délai imparti');
    await new Promise((r) => setTimeout(r, 20));
  }
}

describe('Moteur de livraison (base réelle, récepteur HTTP réel)', () => {
  let app: FastifyInstance;
  let cookie: string;
  let receiver: http.Server;
  let baseUrl: string;
  let worker: DeliveryWorker | null = null;
  const endpointIds: string[] = [];

  let status = 200;
  let delayMs = 0;
  let active = 0;
  let maxActive = 0;
  let received: Array<{ id: string; body: string; signature: string }> = [];

  beforeAll(async () => {
    app = await buildServer();
    await app.ready();
    const admin = (await query(`SELECT id, email FROM users WHERE role = 'ADMIN' LIMIT 1`)).rows[0];
    cookie = `token=${app.jwt.sign({ id: admin.id, email: admin.email, role: 'ADMIN' })}`;

    receiver = http.createServer((req, res) => {
      active++;
      maxActive = Math.max(maxActive, active);
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        received.push({ id: String(req.headers['x-webhook-id']), body, signature: String(req.headers['x-webhook-signature']) });
        const answer = status;
        setTimeout(() => {
          active--;
          res.writeHead(answer).end('reponse');
        }, delayMs);
      });
    });
    await new Promise<void>((resolve) => receiver.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${(receiver.address() as AddressInfo).port}`;

    // Le worker traite toute la file : on écarte les événements laissés par d'autres tests
    await query(`UPDATE events SET status = 'FAILED' WHERE status IN ('PENDING', 'PROCESSING')`);
    await query(`UPDATE schedules SET is_active = FALSE`);
  });

  beforeEach(() => {
    status = 200;
    delayMs = 0;
    active = 0;
    maxActive = 0;
    received = [];
    Object.assign(config, initialConfig, { SSRF_PROTECTION_ENABLED: false, WORKER_POLL_INTERVAL_MS: 50 });
  });

  afterEach(async () => {
    await worker?.stop();
    worker = null;
    Object.assign(config, initialConfig);
    if (endpointIds.length) await query('DELETE FROM endpoints WHERE id = ANY($1::uuid[])', [endpointIds.splice(0)]);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => receiver.close(() => resolve()));
    await app.close();
  });

  const createEndpoint = async (): Promise<string> => {
    const { rows } = await query(`INSERT INTO endpoints (name, url, secret) VALUES ('Test moteur', $1, $2) RETURNING id`, [baseUrl, SECRET]);
    endpointIds.push(rows[0].id);
    return rows[0].id;
  };
  const ingest = async (endpointId: string, n = 1): Promise<string> => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/events',
      headers: { cookie },
      payload: { endpoint_id: endpointId, event_type: 'test.moteur', payload: { n } },
    });
    expect(res.statusCode).toBe(202);
    return res.json().event_id;
  };
  const getEvent = async (id: string) => (await query('SELECT * FROM events WHERE id = $1', [id])).rows[0];
  const waitStatus = (id: string, expected: string) =>
    waitFor(async () => {
      const event = await getEvent(id);
      return event.status === expected && event;
    });
  const startWorker = async () => {
    worker = new DeliveryWorker();
    await worker.start();
  };

  it('parcours complet : ingestion, échecs, file DLQ, rejeu puis livraison signée', async () => {
    Object.assign(config, { DEFAULT_MAX_RETRIES: 2 });
    const endpointId = await createEndpoint();
    status = 503;
    await startWorker();
    const id = await ingest(endpointId);

    const dead = await waitStatus(id, 'DEAD_LETTER');
    expect(dead).toMatchObject({ attempts_count: 2, max_retries: 2 }); // DEFAULT_MAX_RETRIES est appliqué

    // Le rejeu redonne toutes les tentatives : un nouvel échec temporaire ne renvoie pas aussitôt en DLQ
    const replay = await app.inject({ method: 'POST', url: `/api/v1/events/${id}/replay`, headers: { cookie } });
    expect(replay.statusCode).toBe(200);
    await waitFor(async () => (await getEvent(id)).attempts_count === 1);
    expect((await getEvent(id)).status).toBe('PENDING');

    status = 200;
    await waitStatus(id, 'DELIVERED');
    const last = received.at(-1)!;
    expect(last.id).toBe(id);
    expect(verifyWebhookSignature(SECRET, last.body, last.signature).isValid).toBe(true);

    // L'historique reste complet et numéroté sans doublon
    const attempts = await query('SELECT attempt_number FROM delivery_attempts WHERE event_id = $1 ORDER BY attempt_number', [id]);
    expect(attempts.rows.map((r) => r.attempt_number)).toEqual([1, 2, 3, 4]);

    // Un événement livré ne peut pas être rejoué
    const again = await app.inject({ method: 'POST', url: `/api/v1/events/${id}/replay`, headers: { cookie } });
    expect(again.statusCode).toBe(409);
  });

  it('respecte WORKER_CONCURRENCY malgré une rafale de notifications', async () => {
    Object.assign(config, { WORKER_CONCURRENCY: 2 });
    const endpointId = await createEndpoint();
    delayMs = 60;
    await startWorker();
    for (let i = 0; i < 12; i++) await ingest(endpointId, i);

    await waitFor(() => received.length >= 12 && active === 0);
    expect(maxActive).toBe(2);
    expect(new Set(received.map((r) => r.id)).size).toBe(12); // chaque événement part une seule fois
  });

  it("termine les envois en cours avant de s'arrêter", async () => {
    const endpointId = await createEndpoint();
    delayMs = 300;
    await startWorker();
    const id = await ingest(endpointId);
    await waitFor(() => received.length === 1);

    await worker!.stop();
    worker = null;
    expect((await getEvent(id)).status).toBe('DELIVERED');
  });

  it('coupe-circuit : compte tous les échecs simultanés puis n’autorise qu’une seule sonde', async () => {
    const endpointId = await createEndpoint();
    const results = await Promise.all(Array.from({ length: 5 }, () => CircuitBreakerService.recordFailure(endpointId, 5, 60000)));
    expect(results.filter((r) => r.tripped)).toHaveLength(1);
    expect(await CircuitBreakerService.getOrCreate(endpointId)).toMatchObject({ state: 'OPEN', consecutive_failures: 5 });
    expect(await CircuitBreakerService.canExecute(endpointId)).toBe(false);

    const probes = async () => {
      await query(`UPDATE circuit_breakers SET next_probe_at = NOW() - INTERVAL '1 second' WHERE endpoint_id = $1`, [endpointId]);
      const allowed = await Promise.all(Array.from({ length: 10 }, () => CircuitBreakerService.canExecute(endpointId)));
      return allowed.filter(Boolean).length;
    };
    expect(await probes()).toBe(1);

    // La sonde échoue : le circuit se rouvre ; la suivante réussit : il se ferme
    expect(await CircuitBreakerService.recordFailure(endpointId, 5, 60000)).toMatchObject({ tripped: true, newState: 'OPEN' });
    expect(await probes()).toBe(1);
    await CircuitBreakerService.recordSuccess(endpointId);
    expect(await CircuitBreakerService.getOrCreate(endpointId)).toMatchObject({ state: 'CLOSED', consecutive_failures: 0 });
  });

  describe('Planificateur', () => {
    const createSchedule = async (endpointId: string, cron: string): Promise<string> => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/schedules',
        headers: { cookie },
        payload: { endpoint_id: endpointId, name: 'Test cron', cron_expression: cron, event_type: 'test.cron' },
      });
      expect(res.statusCode).toBe(201);
      return res.json().schedule.id;
    };
    const patch = (id: string, payload: object) =>
      app.inject({ method: 'PATCH', url: `/api/v1/schedules/${id}`, headers: { cookie }, payload });
    const makeDue = (id: string) => query(`UPDATE schedules SET next_run_at = NOW() - INTERVAL '3 hours' WHERE id = $1`, [id]);

    it('interprète les expressions cron en UTC', () => {
      expect(nextCronRun('0 2 * * *', new Date('2026-07-01T00:30:00Z'))?.toISOString()).toBe('2026-07-01T02:00:00.000Z');
    });

    it('une échéance ne part qu’une fois avec plusieurs instances, et une seule fois après un arrêt', async () => {
      const id = await createSchedule(await createEndpoint(), '*/5 * * * *');
      await makeDue(id);
      const created = await Promise.all(Array.from({ length: 4 }, () => new CronScheduler().runDueSchedules()));
      expect(created.reduce((a, b) => a + b, 0)).toBe(1);
      expect(await new CronScheduler().runDueSchedules()).toBe(0);

      const { rows } = await query('SELECT next_run_at, last_run_at FROM schedules WHERE id = $1', [id]);
      expect(rows[0].next_run_at.getTime()).toBeGreaterThan(Date.now());
      expect(rows[0].last_run_at).not.toBeNull();
    });

    it('applique aussitôt une nouvelle fréquence', async () => {
      const id = await createSchedule(await createEndpoint(), '0 0 1 1 *');
      const res = await patch(id, { cron_expression: '* * * * *' });
      expect(res.statusCode).toBe(200);
      expect(new Date(res.json().schedule.next_run_at).getTime() - Date.now()).toBeLessThanOrEqual(60_000);
    });

    it('la reprise d’une tâche en pause ne déclenche pas l’échéance passée', async () => {
      const id = await createSchedule(await createEndpoint(), '0 0 1 1 *');
      await patch(id, { is_active: false });
      await makeDue(id);
      expect((await patch(id, { is_active: true })).statusCode).toBe(200);
      expect(await new CronScheduler().runDueSchedules()).toBe(0);
    });
  });
});
