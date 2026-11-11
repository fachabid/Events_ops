import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildServer } from '../../src/api/server.js';
import { config } from '../../src/config.js';

describe('Cookie de session : attribut Secure selon le protocole', () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    app = await buildServer();
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
  });

  const login = (headers: Record<string, string> = {}) =>
    app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers,
      payload: { email: config.ADMIN_EMAIL, password: config.ADMIN_PASSWORD },
    });

  it('sans HTTPS, le cookie reste utilisable (pas de Secure)', async () => {
    const res = await login();
    expect(res.statusCode).toBe(200);
    expect(String(res.headers['set-cookie'])).not.toMatch(/Secure/i);
    expect(String(res.headers['set-cookie'])).toMatch(/HttpOnly/i);
  });

  it('derrière un proxy HTTPS (X-Forwarded-Proto), le cookie est Secure', async () => {
    const res = await login({ 'x-forwarded-proto': 'https' });
    expect(res.statusCode).toBe(200);
    expect(String(res.headers['set-cookie'])).toMatch(/Secure/i);
  });
});
