import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildServer } from '../../src/api/server.js';
import { query } from '../../src/db/client.js';

describe('API Keys Management Routes (/api/v1/api-keys)', () => {
  let app: FastifyInstance;
  let adminUserId: string;
  let viewerUserId: string;
  let adminCookie: string;
  let viewerCookie: string;
  let testEndpointId: string;

  beforeAll(async () => {
    app = await buildServer();
    await app.ready();

    // 1. Récupérer un administrateur en base
    const adminRes = await query(`SELECT id, email, role FROM users WHERE role = 'ADMIN' LIMIT 1`);
    if (adminRes.rows.length === 0) {
      throw new Error('Aucun admin trouvé en base de test');
    }
    adminUserId = adminRes.rows[0].id;

    // 2. Créer un utilisateur VIEWER pour tester les restrictions RBAC
    const viewerEmail = `viewer_apikey_test_${Date.now()}@eventops.internal`;
    const viewerRes = await query(
      `INSERT INTO users (email, password_hash, name, role, is_active)
       VALUES ($1, 'hash_test', 'Viewer Test', 'VIEWER', TRUE)
       RETURNING id, email, role`,
      [viewerEmail]
    );
    viewerUserId = viewerRes.rows[0].id;

    // 3. Obtenir ou créer un endpoint valide pour tester l'ingestion d'événements
    const epRes = await query(
      `INSERT INTO endpoints (name, url, secret, is_active)
       VALUES ('API Key Test Sink', 'https://mock.eventops.internal/webhook', 'secret_test_key_12345', TRUE)
       RETURNING id`
    );
    testEndpointId = epRes.rows[0].id;

    // 4. Générer les tokens JWT
    const adminToken = app.jwt.sign({ id: adminUserId, email: adminRes.rows[0].email, role: 'ADMIN' });
    const viewerToken = app.jwt.sign({ id: viewerUserId, email: viewerEmail, role: 'VIEWER' });

    adminCookie = `token=${adminToken}`;
    viewerCookie = `token=${viewerToken}`;
  });

  afterAll(async () => {
    // Nettoyage ordonné de l'environnement de test pour éviter tout verrou inter-tables
    await query(`DELETE FROM delivery_attempts WHERE event_id IN (SELECT id FROM events WHERE endpoint_id = $1)`, [testEndpointId]).catch(() => {});
    await query(`DELETE FROM events WHERE endpoint_id = $1`, [testEndpointId]).catch(() => {});
    await query(`DELETE FROM endpoints WHERE id = $1`, [testEndpointId]).catch(() => {});
    await query(`DELETE FROM users WHERE id = $1`, [viewerUserId]).catch(() => {});
    await app.close();
  });

  it('GET /api/v1/api-keys liste les clés d API enregistrées', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/api-keys',
      headers: { cookie: adminCookie },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(Array.isArray(body.api_keys)).toBe(true);
    expect(typeof body.total).toBe('number');
    expect(typeof body.limit).toBe('number');
    expect(typeof body.offset).toBe('number');
    expect(body.stats).toBeDefined();
    expect(typeof body.stats.total).toBe('number');
    expect(typeof body.stats.active).toBe('number');
    expect(typeof body.stats.revoked).toBe('number');

    // Vérifier qu'aucun hash ou secret brut n'est exposé dans la liste
    if (body.api_keys.length > 0) {
      expect(body.api_keys[0].key_hash).toBeUndefined();
      expect(body.api_keys[0].raw_key).toBeUndefined();
    }
  });

  it('GET /api/v1/api-keys supporte la pagination et la recherche par préfixe ou nom', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/api-keys?limit=5&offset=0&search=ev_live',
      headers: { cookie: adminCookie },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.limit).toBe(5);
    expect(body.offset).toBe(0);
    expect(Array.isArray(body.api_keys)).toBe(true);
  });

  it('POST /api/v1/api-keys interdit la création pour un utilisateur VIEWER', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/api-keys',
      headers: { cookie: viewerCookie },
      payload: {
        name: 'Clé non autorisée',
      },
    });

    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.body);
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('Cycle complet : création, ingestion d événement, révocation, rejet, réactivation et suppression définitive', async () => {
    // 1. Création par un ADMIN
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/api-keys',
      headers: { cookie: adminCookie },
      payload: {
        name: 'Service Intégration Vitest',
        permissions: ['events:write'],
      },
    });

    expect(createRes.statusCode).toBe(201);
    const createdBody = JSON.parse(createRes.body);
    expect(createdBody.raw_key).toBeDefined();
    expect(createdBody.raw_key).toMatch(/^ev_live_/);
    expect(createdBody.api_key.id).toBeDefined();
    expect(createdBody.api_key.name).toBe('Service Intégration Vitest');
    expect(createdBody.api_key.is_active).toBe(true);

    const apiKeyId = createdBody.api_key.id;
    const rawKey = createdBody.raw_key;

    // 2. Ingestion réussie d'un événement avec l'en-tête X-API-Key
    const ingestRes = await app.inject({
      method: 'POST',
      url: '/api/v1/events',
      headers: {
        'x-api-key': rawKey,
        'content-type': 'application/json',
      },
      payload: {
        endpoint_id: testEndpointId,
        event_type: 'order.completed',
        payload: { order_id: 'ord_12345', amount: 99.50 },
      },
    });

    expect(ingestRes.statusCode).toBe(202);
    const ingestBody = JSON.parse(ingestRes.body);
    expect(ingestBody.event_id).toBeDefined();
    expect(ingestBody.status).toBe('PENDING');

    // 3. Révocation logique de la clé (DELETE /api/v1/api-keys/:id)
    const revokeRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/api-keys/${apiKeyId}`,
      headers: { cookie: adminCookie },
    });

    expect(revokeRes.statusCode).toBe(200);

    // 4. L'ingestion avec la clé révoquée doit maintenant échouer avec 401
    const rejectedIngest = await app.inject({
      method: 'POST',
      url: '/api/v1/events',
      headers: {
        'x-api-key': rawKey,
        'content-type': 'application/json',
      },
      payload: {
        endpoint_id: testEndpointId,
        event_type: 'order.rejected',
        payload: { error: 'test' },
      },
    });

    expect(rejectedIngest.statusCode).toBe(401);
    const rejectedBody = JSON.parse(rejectedIngest.body);
    expect(rejectedBody.error.code).toBe('INVALID_API_KEY');

    // 5. Réactivation de la clé (PATCH /api/v1/api-keys/:id/reactivate)
    const reactivateRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/api-keys/${apiKeyId}/reactivate`,
      headers: { cookie: adminCookie },
    });

    expect(reactivateRes.statusCode).toBe(200);

    // Vérifier que la réactivation permet à nouveau l'ingestion
    const reIngestRes = await app.inject({
      method: 'POST',
      url: '/api/v1/events',
      headers: {
        'x-api-key': rawKey,
        'content-type': 'application/json',
      },
      payload: {
        endpoint_id: testEndpointId,
        event_type: 'order.reactivated',
        payload: { ok: true },
      },
    });
    expect(reIngestRes.statusCode).toBe(202);

    // 6. Suppression définitive (DELETE /api/v1/api-keys/:id?permanent=true)
    const permDeleteRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/api-keys/${apiKeyId}?permanent=true`,
      headers: { cookie: adminCookie },
    });

    expect(permDeleteRes.statusCode).toBe(200);

    // 7. Vérification que la clé n'existe plus du tout dans la base
    const dbCheck = await query(`SELECT id FROM api_keys WHERE id = $1`, [apiKeyId]);
    expect(dbCheck.rows.length).toBe(0);
  });
});
