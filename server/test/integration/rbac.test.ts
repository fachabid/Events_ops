import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildServer } from '../../src/api/server.js';
import { query } from '../../src/db/client.js';

describe('RBAC Route Restrictions & Privilege Separation', () => {
  let app: FastifyInstance;
  let viewerUserId: string;
  let viewerCookie: string;
  let dummyEndpointId: string;

  beforeAll(async () => {
    app = await buildServer();
    await app.ready();

    // 1. Créer un endpoint temporaire pour tester les restrictions
    const epRes = await query(
      `INSERT INTO endpoints (name, url, secret)
       VALUES ('RBAC Test Target', 'https://example.com/webhook', 'whsec_rbactestsecret12345678')
       RETURNING id`
    );
    dummyEndpointId = epRes.rows[0].id;

    // 2. Créer un compte VIEWER
    const viewerEmail = `viewer_${Date.now()}@eventops.internal`;
    const viewerRes = await query(
      `INSERT INTO users (email, password_hash, name, role, is_active)
       VALUES ($1, 'hash_test', 'Viewer Tester', 'VIEWER', TRUE)
       RETURNING id, email, role`,
      [viewerEmail]
    );
    viewerUserId = viewerRes.rows[0].id;

    const viewerToken = app.jwt.sign({ id: viewerUserId, email: viewerEmail, role: 'VIEWER' });
    viewerCookie = `token=${viewerToken}`;
  });

  afterAll(async () => {
    if (viewerUserId) {
      await query(`DELETE FROM users WHERE id = $1`, [viewerUserId]);
    }
    if (dummyEndpointId) {
      await query(`DELETE FROM endpoints WHERE id = $1`, [dummyEndpointId]);
    }
    await app.close();
  });

  describe('Endpoints Mutations Forbidden for VIEWER', () => {
    it('interdit la création d un endpoint à un VIEWER (403)', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/endpoints',
        headers: { cookie: viewerCookie },
        payload: {
          name: 'Forbidden Endpoint',
          url: 'https://example.com/forbidden',
        },
      });

      expect(res.statusCode).toBe(403);
      const body = JSON.parse(res.body);
      expect(body.error.code).toBe('FORBIDDEN');
    });

    it('interdit la modification d un endpoint à un VIEWER (403)', async () => {
      const res = await app.inject({
        method: 'PATCH',
        url: `/api/v1/endpoints/${dummyEndpointId}`,
        headers: { cookie: viewerCookie },
        payload: { name: 'Attempted Renaming' },
      });

      expect(res.statusCode).toBe(403);
    });

    it('interdit la suppression d un endpoint à un VIEWER (403)', async () => {
      const res = await app.inject({
        method: 'DELETE',
        url: `/api/v1/endpoints/${dummyEndpointId}`,
        headers: { cookie: viewerCookie },
      });

      expect(res.statusCode).toBe(403);
    });

    it('interdit le réarmement du disjoncteur à un VIEWER (403)', async () => {
      const res = await app.inject({
        method: 'POST',
        url: `/api/v1/endpoints/${dummyEndpointId}/reset-circuit`,
        headers: { cookie: viewerCookie },
      });

      expect(res.statusCode).toBe(403);
    });

    it('permet la consultation paginée des endpoints avec stats globales et recherche', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/endpoints?limit=10&offset=0&search=Dummy',
        headers: { cookie: viewerCookie },
      });

      expect(res.statusCode).toBe(200);
      const data = JSON.parse(res.body);
      expect(Array.isArray(data.endpoints)).toBe(true);
      expect(typeof data.total).toBe('number');
      expect(data.limit).toBe(10);
      expect(data.offset).toBe(0);
      expect(data.stats).toBeDefined();
      expect(typeof data.stats.total).toBe('number');
      expect(typeof data.stats.closed).toBe('number');
    });
  });

  describe('Schedules Mutations Forbidden for VIEWER', () => {
    it('interdit la création d une tâche cron à un VIEWER (403)', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/schedules',
        headers: { cookie: viewerCookie },
        payload: {
          endpoint_id: dummyEndpointId,
          name: 'Forbidden Schedule',
          cron_expression: '0 9 * * *',
          event_type: 'cron.test',
        },
      });

      expect(res.statusCode).toBe(403);
    });

    it('permet la consultation paginée des schedules avec stats globales et recherche', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/schedules?limit=5&offset=0&search=test',
        headers: { cookie: viewerCookie },
      });

      expect(res.statusCode).toBe(200);
      const data = JSON.parse(res.body);
      expect(Array.isArray(data.schedules)).toBe(true);
      expect(typeof data.total).toBe('number');
      expect(data.limit).toBe(5);
      expect(data.offset).toBe(0);
      expect(data.stats).toBeDefined();
      expect(typeof data.stats.total).toBe('number');
      expect(typeof data.stats.active).toBe('number');
      expect(typeof data.stats.paused).toBe('number');
    });

    it('refuse le déclenchement immédiat d une tâche cron si la destination cible est inactive (400)', async () => {
      // 1. Récupérer un admin
      const adminRes = await query(`SELECT id, email FROM users WHERE role = 'ADMIN' LIMIT 1`);
      const adminToken = app.jwt.sign({ id: adminRes.rows[0].id, email: adminRes.rows[0].email, role: 'ADMIN' });
      const adminCookie = `token=${adminToken}`;

      // 2. Créer un endpoint inactif
      const inactiveEp = await query(
        `INSERT INTO endpoints (name, url, secret, is_active)
         VALUES ('Inactive Scheduler Ep', 'https://example.com/inactive', 'whsec_inactive12345678', false)
         RETURNING id`
      );
      const epId = inactiveEp.rows[0].id;

      // 3. Créer une tâche cron sur cet endpoint
      const schedRes = await app.inject({
        method: 'POST',
        url: '/api/v1/schedules',
        headers: { cookie: adminCookie },
        payload: {
          endpoint_id: epId,
          name: 'Schedule Inactive Target',
          cron_expression: '0 12 * * *',
          event_type: 'cron.inactive',
        },
      });
      expect(schedRes.statusCode).toBe(201);
      const schedData = JSON.parse(schedRes.body);
      const scheduleId = schedData.schedule.id;

      // 4. Tenter le déclenchement manuel
      const trigRes = await app.inject({
        method: 'POST',
        url: `/api/v1/schedules/${scheduleId}/trigger`,
        headers: { cookie: adminCookie },
      });

      expect(trigRes.statusCode).toBe(400);
      const trigData = JSON.parse(trigRes.body);
      expect(trigData.error.code).toBe('ENDPOINT_INACTIVE');

      // Nettoyage
      await query(`DELETE FROM schedules WHERE id = $1`, [scheduleId]);
      await query(`DELETE FROM endpoints WHERE id = $1`, [epId]);
    });
  });

  describe('Events Replay Forbidden for VIEWER', () => {
    it('interdit le rejeu massif de la DLQ à un VIEWER (403)', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/events/replay-dlq',
        headers: { cookie: viewerCookie },
      });

      expect(res.statusCode).toBe(403);
    });
  });

  describe("Secrets et permissions des clés d'API", () => {
    let adminCookie: string;
    const keyIds: string[] = [];

    beforeAll(async () => {
      const admin = (await query(`SELECT id, email FROM users WHERE role = 'ADMIN' LIMIT 1`)).rows[0];
      adminCookie = `token=${app.jwt.sign({ id: admin.id, email: admin.email, role: 'ADMIN' })}`;
    });

    afterAll(async () => {
      await query('DELETE FROM api_keys WHERE id = ANY($1::uuid[])', [keyIds]);
    });

    const createKey = async (permissions: string[]): Promise<string> => {
      const res = await app.inject({ method: 'POST', url: '/api/v1/api-keys', headers: { cookie: adminCookie }, payload: { name: 'Test permissions', permissions } });
      expect(res.statusCode).toBe(201);
      keyIds.push(res.json().api_key.id);
      return res.json().raw_key;
    };
    const send = (headers: Record<string, string>) =>
      app.inject({ method: 'POST', url: '/api/v1/events', headers, payload: { endpoint_id: dummyEndpointId, event_type: 'test.rbac', payload: {} } });

    it('ne transmet le secret de signature qu’aux administrateurs et opérateurs', async () => {
      for (const url of [`/api/v1/endpoints/${dummyEndpointId}`, '/api/v1/endpoints?all=true']) {
        const asViewer = await app.inject({ method: 'GET', url, headers: { cookie: viewerCookie } });
        expect(asViewer.statusCode).toBe(200);
        expect(asViewer.body).not.toContain('whsec_');
        const asAdmin = await app.inject({ method: 'GET', url, headers: { cookie: adminCookie } });
        expect(asAdmin.body).toContain('whsec_rbactestsecret12345678');
      }
    });

    it("n'écrit jamais un nouveau secret dans le journal d'audit", async () => {
      const secret = 'whsec_nouveau_secret_confidentiel';
      const res = await app.inject({ method: 'PATCH', url: `/api/v1/endpoints/${dummyEndpointId}`, headers: { cookie: adminCookie }, payload: { secret } });
      expect(res.statusCode).toBe(200);
      const { rows } = await query(`SELECT details FROM audit_logs WHERE target_id = $1 AND action = 'ENDPOINT_UPDATED' ORDER BY created_at DESC LIMIT 1`, [dummyEndpointId]);
      expect(rows[0].details).toEqual({ secret_changed: true });
    });

    it('applique les permissions des clés', async () => {
      const readKey = { 'x-api-key': await createKey(['events:read']) };
      const writeKey = { 'x-api-key': await createKey(['events:write']) };

      expect((await send(readKey)).statusCode).toBe(403);
      expect((await send(writeKey)).statusCode).toBe(202);
      for (const url of ['/api/v1/events', '/api/v1/stats/overview']) {
        expect((await app.inject({ method: 'GET', url, headers: readKey })).statusCode).toBe(200);
        expect((await app.inject({ method: 'GET', url, headers: writeKey })).statusCode).toBe(403);
      }
      const unknown = await app.inject({ method: 'POST', url: '/api/v1/api-keys', headers: { cookie: adminCookie }, payload: { name: 'Clé', permissions: ['tout'] } });
      expect(unknown.statusCode).toBe(400);
    });

    it('un lecteur ne peut pas envoyer d’événement', async () => {
      expect((await send({ cookie: viewerCookie })).statusCode).toBe(403);
    });

    it('répond 400 à un identifiant ou un contenu mal formé, sans détail interne', async () => {
      const badId = await app.inject({ method: 'GET', url: '/api/v1/events/pas-un-uuid', headers: { cookie: adminCookie } });
      expect(badId.statusCode).toBe(400);
      expect(badId.json().error).toEqual({ code: 'INVALID_PARAMETER', message: 'Paramètre invalide.' });
      const nul = await app.inject({
        method: 'POST', url: '/api/v1/events', headers: { cookie: adminCookie },
        payload: { endpoint_id: dummyEndpointId, event_type: 'test.nul', payload: { texte: String.fromCharCode(0) } },
      });
      expect(nul.statusCode).toBe(400);
    });
  });
});
