import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildServer } from '../../src/api/server.js';

describe('Fastify API Integration Tests', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildServer();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /health', () => {
    it('retourne le statut ok et les informations de santé', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/health',
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.status).toBe('ok');
      expect(body.service).toBe('eventops-engine');
      expect(body.version).toBe('0.1.0');
      expect(typeof body.uptime).toBe('number');
    });
  });

  describe('Authentification & Guards', () => {
    it('rejette une requête de login avec body vide', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: {},
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe('VALIDATION_ERROR');
    });

    it('bloque l accès à /api/v1/auth/me si aucun cookie de session n est fourni', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
      });

      expect(response.statusCode).toBe(401);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe('UNAUTHORIZED');
    });

    it('bloque l ingestion /api/v1/events si aucune authentification n est fournie', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/events',
        payload: {
          endpoint_id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
          event_type: 'invoice.paid',
          payload: { id: 123 },
        },
      });

      expect(response.statusCode).toBe(401);
      const body = JSON.parse(response.body);
      expect(body.error.code).toBe('AUTH_REQUIRED');
    });

    it('bloque l accès aux endpoints sans session', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/endpoints',
      });

      expect(response.statusCode).toBe(401);
    });

    it('bloque l accès aux schedules sans session', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/schedules',
      });

      expect(response.statusCode).toBe(401);
    });

    it('bloque l accès à l audit trail sans session', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/audit-logs',
      });

      expect(response.statusCode).toBe(401);
    });

    it('bloque l accès au flux SSE temps réel sans session', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/stream',
      });

      expect(response.statusCode).toBe(401);
    });

    it('bloque l accès aux statistiques sans session', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/stats/overview',
      });

      expect(response.statusCode).toBe(401);
    });

    it('bloque l accès à la gestion des utilisateurs sans session', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/v1/users',
      });

      expect(response.statusCode).toBe(401);
    });
  });
});
