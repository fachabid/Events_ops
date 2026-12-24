import { FastifyRequest, FastifyReply } from 'fastify';
import { query } from '../../db/client.js';
import { AuthService } from '../../services/auth.js';

const LAST_USED_INTERVAL_MS = 60_000;
const lastTouched = new Map<string, number>();

/**
 * Note la date de dernière utilisation, au plus une fois par minute et par clé.
 * Une écriture par requête mettrait tous les envois en file sur le verrou de la même ligne,
 * jusqu'à occuper toutes les connexions à la base.
 */
function touchApiKey(id: string): void {
  const now = Date.now();
  if (now - (lastTouched.get(id) ?? 0) < LAST_USED_INTERVAL_MS) return;
  lastTouched.set(id, now);
  query('UPDATE api_keys SET last_used_at = NOW() WHERE id = $1', [id]).catch((err) =>
    console.error('[ApiKey] Échec update last_used_at:', err)
  );
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: 'ADMIN' | 'OPERATOR' | 'VIEWER';
}

export interface AuthenticatedApiKey {
  id: string;
  name: string;
  permissions: string[];
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { id: string; email: string; role: 'ADMIN' | 'OPERATOR' | 'VIEWER' };
    user: AuthenticatedUser;
  }
}

declare module 'fastify' {
  interface FastifyRequest {
    apiKey?: AuthenticatedApiKey;
  }
}

/**
 * Middleware pour protéger les routes du Dashboard via session Cookie HttpOnly (JWT).
 */
export async function requireSession(request: FastifyRequest, reply: FastifyReply) {
  try {
    const token = request.cookies.token;
    if (!token) {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: 'Session non authentifiée. Veuillez vous connecter.' },
      });
    }

    const decoded = request.server.jwt.verify<{ id: string; email: string }>(token);

    const sql = `
      SELECT id, email, name, role, is_active
      FROM users
      WHERE id = $1
    `;
    const res = await query<AuthenticatedUser & { is_active: boolean }>(sql, [decoded.id]);

    if (res.rows.length === 0 || !res.rows[0].is_active) {
      reply.clearCookie('token');
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: 'Utilisateur introuvable ou compte désactivé.' },
      });
    }

    request.user = {
      id: res.rows[0].id,
      email: res.rows[0].email,
      name: res.rows[0].name,
      role: res.rows[0].role,
    };
  } catch (err: any) {
    reply.clearCookie('token');
    return reply.status(401).send({
      error: { code: 'INVALID_TOKEN', message: 'Session expirée ou jeton invalide.' },
    });
  }
}

/**
 * Middleware vérifiant que l'utilisateur connecté possède l'un des rôles autorisés.
 */
export function requireRole(allowedRoles: ('ADMIN' | 'OPERATOR' | 'VIEWER')[]) {
  return async function (request: FastifyRequest, reply: FastifyReply) {
    await requireSession(request, reply);
    if (reply.sent) return;

    if (!request.user || !allowedRoles.includes(request.user.role)) {
      return reply.status(403).send({
        error: { code: 'FORBIDDEN', message: 'Action non autorisée pour votre profil utilisateur.' },
      });
    }
  };
}

/**
 * Middleware pour restreindre l'accès aux administrateurs uniquement.
 */
export async function requireAdmin(request: FastifyRequest, reply: FastifyReply) {
  await requireSession(request, reply);
  if (reply.sent) return;

  if (request.user?.role !== 'ADMIN') {
    return reply.status(403).send({
      error: { code: 'FORBIDDEN', message: 'Action réservée aux administrateurs système.' },
    });
  }
}

export const API_KEY_PERMISSIONS = ['events:write', 'events:read'] as const;
export type ApiKeyPermission = (typeof API_KEY_PERMISSIONS)[number];

/** Les permissions sont un tableau JSONB, parfois enregistré sous forme de texte JSON. */
function parsePermissions(raw: unknown): string[] {
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(value) ? value.filter((p): p is string => typeof p === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Accès par clé d'API (Authorization: Bearer <clé> ou X-API-Key: <clé>) portant la permission demandée,
 * ou par session de la console avec l'un des rôles autorisés.
 */
export function requireApiKeyOrRole(permission: ApiKeyPermission, allowedRoles: AuthenticatedUser['role'][]) {
  const requireAllowedRole = requireRole(allowedRoles);

  return async function (request: FastifyRequest, reply: FastifyReply) {
    const authHeader = request.headers['authorization'];
    const xApiKeyHeader = request.headers['x-api-key'];

    let rawKey: string | undefined;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      rawKey = authHeader.substring(7).trim();
    } else if (typeof xApiKeyHeader === 'string') {
      rawKey = xApiKeyHeader.trim();
    }

    // 1. Clé d'API fournie : elle doit être active et porter la permission
    if (rawKey) {
      const res = await query('SELECT id, name, permissions, is_active FROM api_keys WHERE key_hash = $1', [
        AuthService.hashApiKey(rawKey),
      ]);

      if (res.rows.length === 0 || !res.rows[0].is_active) {
        return reply.status(401).send({
          error: { code: 'INVALID_API_KEY', message: "Clé d'API invalide ou révoquée." },
        });
      }

      const permissions = parsePermissions(res.rows[0].permissions);
      if (!permissions.includes(permission)) {
        return reply.status(403).send({
          error: { code: 'INSUFFICIENT_PERMISSION', message: `Cette clé d'API n'a pas la permission « ${permission} ».` },
        });
      }

      touchApiKey(res.rows[0].id);

      request.apiKey = { id: res.rows[0].id, name: res.rows[0].name, permissions };
      return;
    }

    // 2. Sinon, session de la console
    if (request.cookies.token) {
      return requireAllowedRole(request, reply);
    }

    // 3. Aucune méthode d'authentification fournie
    return reply.status(401).send({
      error: {
        code: 'AUTH_REQUIRED',
        message: "Authentification requise : fournissez un en-tête Authorization: Bearer <clé d'API> ou connectez-vous à la console.",
      },
    });
  };
}
