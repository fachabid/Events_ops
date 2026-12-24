import Fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import jwt from '@fastify/jwt';
import fastifyStatic from '@fastify/static';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { isDatabaseUnavailable } from '../db/client.js';

// Import des routes
import { authRoutes } from './routes/auth.js';
import { apiKeyRoutes } from './routes/api-keys.js';
import { endpointRoutes } from './routes/endpoints.js';
import { eventRoutes } from './routes/events.js';
import { scheduleRoutes } from './routes/schedules.js';
import { auditRoutes } from './routes/audit.js';
import { streamRoutes } from './routes/stream.js';
import { statsRoutes } from './routes/stats.js';
import { userRoutes } from './routes/users.js';

function getLoggerTransport() {
  if (config.NODE_ENV !== 'development') return undefined;
  try {
    return {
      target: 'pino-pretty',
      options: {
        translateTime: 'HH:MM:ss Z',
        ignore: 'pid,hostname',
      },
    };
  } catch {
    return undefined;
  }
}

export async function buildServer(): Promise<FastifyInstance> {
  const server = Fastify({
    trustProxy: config.TRUST_PROXY,
    logger: {
      level: config.LOG_LEVEL,
      transport: getLoggerTransport(),
    },
  });

  // 1. Plugins fondamentaux
  // Même origine par défaut en production (la console est servie par le moteur) ; origines explicites via CORS_ORIGINS.
  const corsOrigins = config.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean);
  await server.register(cors, {
    origin: corsOrigins.length > 0 ? corsOrigins : config.NODE_ENV === 'production' ? false : true,
    credentials: true,
  });

  await server.register(cookie, {
    secret: config.COOKIE_SECRET,
  });

  await server.register(jwt, {
    secret: config.JWT_SECRET,
    cookie: {
      cookieName: 'token',
      signed: false,
    },
  });

  // Gestionnaire global d'erreurs : à installer avant les routes, qui héritent de celui en place à leur enregistrement
  server.setErrorHandler((error: any, request, reply) => {
    // Identifiant mal formé dans l'URL ou un filtre (UUID, nombre) : erreur de l'appelant, pas du moteur
    if (error.code === '22P02') {
      return reply.status(400).send({ error: { code: 'INVALID_PARAMETER', message: 'Paramètre invalide.' } });
    }

    if (isDatabaseUnavailable(error)) {
      request.log.error(error);
      return reply.status(503).header('Retry-After', '5').send({
        error: { code: 'SERVICE_UNAVAILABLE', message: 'Base de données momentanément indisponible. Réessayez dans quelques secondes.' },
      });
    }

    const statusCode = error.statusCode || 500;
    if (statusCode >= 500) {
      // Le détail (requête SQL, chemin…) reste dans les journaux du serveur
      request.log.error(error);
      return reply.status(statusCode).send({
        error: { code: 'INTERNAL_SERVER_ERROR', message: 'Une erreur inattendue est survenue.' },
      });
    }

    request.log.warn(error);
    return reply.status(statusCode).send({
      error: {
        code: error.code || 'INTERNAL_SERVER_ERROR',
        message: error.message || 'Une erreur inattendue est survenue.',
      },
    });
  });

  // 2. Route de vérification de santé (Healthcheck)
  server.get('/health', async () => {
    return {
      status: 'ok',
      service: 'eventops-engine',
      version: '0.1.0',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    };
  });

  // 3. Enregistrement des préfixes d'API
  await server.register(authRoutes, { prefix: '/api/v1/auth' });
  await server.register(apiKeyRoutes, { prefix: '/api/v1/api-keys' });
  await server.register(endpointRoutes, { prefix: '/api/v1/endpoints' });
  await server.register(eventRoutes, { prefix: '/api/v1/events' });
  await server.register(scheduleRoutes, { prefix: '/api/v1/schedules' });
  await server.register(auditRoutes, { prefix: '/api/v1/audit-logs' });
  await server.register(userRoutes, { prefix: '/api/v1/users' });
  await server.register(streamRoutes, { prefix: '/api/v1/stream' });
  await server.register(statsRoutes, { prefix: '/api/v1/stats' });
  await server.register(statsRoutes, { prefix: '/api/v1/metrics' });

  // 4. Service du Dashboard Nuxt SPA si compilé
  const possiblePaths = [
    path.resolve(process.cwd(), '../dashboard/dist'),
    path.resolve(process.cwd(), 'dashboard/dist'),
    path.resolve(process.cwd(), 'public'),
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../dashboard/dist'),
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public'),
  ];

  const staticRoot = possiblePaths.find((p) => fs.existsSync(p));

  if (staticRoot) {
    await server.register(fastifyStatic, {
      root: staticRoot,
      prefix: '/',
    });

    server.setNotFoundHandler((request, reply) => {
      if (request.raw.url && request.raw.url.startsWith('/api')) {
        return reply.status(404).send({
          error: {
            code: 'NOT_FOUND',
            message: 'Point de terminaison d\'API introuvable.',
          },
        });
      }
      return reply.sendFile('index.html');
    });
  }

  return server;
}
