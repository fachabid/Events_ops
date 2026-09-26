import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { query } from '../../db/client.js';
import { AuthService } from '../../services/auth.js';
import { AuditService } from '../../services/audit.js';
import { requireSession } from '../middleware/auth.js';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function authRoutes(fastify: FastifyInstance) {
  /**
   * POST /api/v1/auth/login
   * Connexion au dashboard avec email et mot de passe.
   */
  fastify.post('/login', async (request: FastifyRequest, reply: FastifyReply) => {
    const parseResult = loginSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Paramètres invalides', details: parseResult.error.format() },
      });
    }

    const { email, password } = parseResult.data;

    const sql = `
      SELECT id, email, password_hash, name, role, is_active
      FROM users
      WHERE email = $1
    `;
    const res = await query(sql, [email]);
    const user = res.rows[0];

    const ipAddress = request.ip;
    const userAgent = request.headers['user-agent'] || null;

    if (!user || !user.is_active) {
      await AuditService.log({
        action: 'USER_LOGIN_FAILED',
        targetType: 'user',
        details: { email, reason: 'Utilisateur inconnu ou inactif' },
        ipAddress,
        userAgent,
      });

      return reply.status(401).send({
        error: { code: 'INVALID_CREDENTIALS', message: 'Identifiants incorrects.' },
      });
    }

    const isMatch = await AuthService.comparePassword(password, user.password_hash);
    if (!isMatch) {
      await AuditService.log({
        userId: user.id,
        action: 'USER_LOGIN_FAILED',
        targetType: 'user',
        targetId: user.id,
        details: { email, reason: 'Mot de passe erroné' },
        ipAddress,
        userAgent,
      });

      return reply.status(401).send({
        error: { code: 'INVALID_CREDENTIALS', message: 'Identifiants incorrects.' },
      });
    }

    // Mise à jour de la date de dernière connexion
    await query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [user.id]);

    // Génération du token JWT
    const token = fastify.jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      { expiresIn: '7d' }
    );

    // Envoi du token sous forme de Cookie HttpOnly sécurisé
    reply.setCookie('token', token, {
      path: '/',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60, // 7 jours
    });

    await AuditService.log({
      userId: user.id,
      action: 'USER_LOGIN',
      targetType: 'user',
      targetId: user.id,
      ipAddress,
      userAgent,
    });

    return reply.send({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    });
  });

  /**
   * POST /api/v1/auth/logout
   * Déconnexion de l'opérateur et invalidation du cookie.
   */
  fastify.post('/logout', { preHandler: [requireSession] }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.user) {
      await AuditService.log({
        userId: request.user.id,
        action: 'USER_LOGOUT',
        targetType: 'user',
        targetId: request.user.id,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'] || null,
      });
    }

    reply.clearCookie('token', { path: '/' });
    return reply.send({ message: 'Déconnexion réussie.' });
  });

  /**
   * GET /api/v1/auth/me
   * Récupère le profil de l'utilisateur connecté.
   */
  fastify.get('/me', { preHandler: [requireSession] }, async (request: FastifyRequest, reply: FastifyReply) => {
    return reply.send({ user: request.user });
  });
}
