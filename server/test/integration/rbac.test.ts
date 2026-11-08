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
});
