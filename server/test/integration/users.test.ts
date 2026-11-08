import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildServer } from '../../src/api/server.js';
import { query } from '../../src/db/client.js';

describe('User Management Routes (/api/v1/users)', () => {
  let app: FastifyInstance;
  let adminUserId: string;
  let operatorUserId: string;
  let adminCookie: string;
  let operatorCookie: string;

  beforeAll(async () => {
    app = await buildServer();
    await app.ready();

    // Récupérer un administrateur en base
    const adminRes = await query(`SELECT id, email, role FROM users WHERE role = 'ADMIN' LIMIT 1`);
    if (adminRes.rows.length === 0) {
      throw new Error('Aucun admin trouvé en base de test');
    }
    adminUserId = adminRes.rows[0].id;

    // Créer un utilisateur opérateur pour tester les restrictions de rôle
    const opEmail = `operator_test_${Date.now()}@eventops.internal`;
    const opRes = await query(
      `INSERT INTO users (email, password_hash, name, role, is_active)
       VALUES ($1, 'hash_test', 'Operator Test', 'OPERATOR', TRUE)
       RETURNING id, email, role`,
      [opEmail]
    );
    operatorUserId = opRes.rows[0].id;

    // Générer les tokens JWT signés
    const adminToken = app.jwt.sign({ id: adminUserId, email: adminRes.rows[0].email, role: 'ADMIN' });
    const opToken = app.jwt.sign({ id: operatorUserId, email: opEmail, role: 'OPERATOR' });

    adminCookie = `token=${adminToken}`;
    operatorCookie = `token=${opToken}`;
  });

  afterAll(async () => {
    // Nettoyer l'opérateur créé
    await query(`DELETE FROM users WHERE id = $1`, [operatorUserId]);
    await app.close();
  });

  it('GET /api/v1/users liste les utilisateurs pour un utilisateur connecté', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/users',
      headers: { cookie: adminCookie },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(Array.isArray(body.users)).toBe(true);
    expect(body.users.length).toBeGreaterThan(0);
    expect(typeof body.total).toBe('number');
    expect(typeof body.limit).toBe('number');
    expect(typeof body.offset).toBe('number');
    expect(body.stats).toBeDefined();
    expect(typeof body.stats.admins).toBe('number');
    expect(typeof body.stats.operators).toBe('number');
    // Vérifier qu'aucun password_hash n'est exposé
    expect(body.users[0].password_hash).toBeUndefined();
  });

  it('GET /api/v1/users supporte la pagination, la recherche et le filtre par rôle', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/users?limit=5&offset=0&role=ADMIN',
      headers: { cookie: adminCookie },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.limit).toBe(5);
    expect(body.offset).toBe(0);
    expect(Array.isArray(body.users)).toBe(true);
    expect(body.users.every((u: any) => u.role === 'ADMIN')).toBe(true);
  });

  it('POST /api/v1/users refuse la création si l utilisateur n est pas ADMIN', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: { cookie: operatorCookie },
      payload: {
        email: `denied_${Date.now()}@eventops.internal`,
        name: 'Denied User',
        password: 'Password123!',
        role: 'VIEWER',
      },
    });

    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.body);
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('POST /api/v1/users crée un nouvel utilisateur si ADMIN', async () => {
    const newEmail = `engineer_${Date.now()}@eventops.internal`;
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/users',
      headers: { cookie: adminCookie },
      payload: {
        email: newEmail,
        name: 'DevOps Engineer',
        password: 'SuperSecurePassword2026!',
        role: 'OPERATOR',
      },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body);
    expect(body.user.email).toBe(newEmail);
    expect(body.user.role).toBe('OPERATOR');
    expect(body.user.is_active).toBe(true);
    expect(body.user.password_hash).toBeUndefined();

    // Modification du rôle / statut
    const updateRes = await app.inject({
      method: 'PUT',
      url: `/api/v1/users/${body.user.id}`,
      headers: { cookie: adminCookie },
      payload: { role: 'VIEWER', is_active: false },
    });

    expect(updateRes.statusCode).toBe(200);
    const updatedBody = JSON.parse(updateRes.body);
    expect(updatedBody.user.role).toBe('VIEWER');
    expect(updatedBody.user.is_active).toBe(false);

    // Réinitialisation du mot de passe
    const resetRes = await app.inject({
      method: 'POST',
      url: `/api/v1/users/${body.user.id}/reset-password`,
      headers: { cookie: adminCookie },
      payload: { newPassword: 'NewPassword2026!' },
    });
    expect(resetRes.statusCode).toBe(200);

    // Suppression de l'utilisateur
    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/users/${body.user.id}`,
      headers: { cookie: adminCookie },
    });
    expect(delRes.statusCode).toBe(200);
  });

  it('DELETE /api/v1/users/:id empêche un administrateur de se supprimer lui-même', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: `/api/v1/users/${adminUserId}`,
      headers: { cookie: adminCookie },
    });

    expect(res.statusCode).toBe(400);
    const body = JSON.parse(res.body);
    expect(body.error.code).toBe('CANNOT_DELETE_SELF');
  });
});
