import { FastifyRequest, FastifyReply } from 'fastify';
import { query } from '../../db/client.js';
import { AuthService } from '../../services/auth.js';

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

/**
 * Middleware pour l'accès Machine-to-Machine des microservices.
 * Accepte les en-têtes Authorization: Bearer <API_KEY> ou X-API-Key: <API_KEY>.
 * 
 * Permet aussi l'accès si une session utilisateur valide est présente (depuis le Dashboard).
 */
export async function requireApiKeyOrSession(request: FastifyRequest, reply: FastifyReply) {
  // 1. Vérification si une clé d'API est fournie
  const authHeader = request.headers['authorization'];
  const xApiKeyHeader = request.headers['x-api-key'];

  let rawKey: string | undefined;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    rawKey = authHeader.substring(7).trim();
  } else if (typeof xApiKeyHeader === 'string') {
    rawKey = xApiKeyHeader.trim();
  }

  if (rawKey) {
    const keyHash = AuthService.hashApiKey(rawKey);
    const sql = `
      SELECT id, name, permissions, is_active
      FROM api_keys
      WHERE key_hash = $1
    `;
    const res = await query(sql, [keyHash]);

    if (res.rows.length === 0 || !res.rows[0].is_active) {
      return reply.status(401).send({
        error: { code: 'INVALID_API_KEY', message: "Clé d'API invalide ou révoquée." },
      });
    }

    // Mise à jour asynchrone de la date de dernière utilisation
    query('UPDATE api_keys SET last_used_at = NOW() WHERE id = $1', [res.rows[0].id]).catch(
      (err) => console.error('[ApiKey] Échec update last_used_at:', err)
    );

    request.apiKey = {
      id: res.rows[0].id,
      name: res.rows[0].name,
      permissions: res.rows[0].permissions || ['events:write'],
    };
    return;
  }

  // 2. Si aucune clé d'API, repli sur la session opérateur du Dashboard
  if (request.cookies.token) {
    return requireSession(request, reply);
  }

  // 3. Aucune méthode d'authentification fournie
  return reply.status(401).send({
    error: {
      code: 'AUTH_REQUIRED',
      message: 'Authentification requise : fournissez un en-tête Authorization: Bearer <API_KEY> ou connectez-vous au dashboard.',
    },
  });
}
