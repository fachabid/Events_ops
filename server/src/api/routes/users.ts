import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { query } from '../../db/client.js';
import { AuthService } from '../../services/auth.js';
import { AuditService } from '../../services/audit.js';
import { requireSession, requireAdmin } from '../middleware/auth.js';

const createUserSchema = z.object({
  email: z.string().email('Adresse email invalide'),
  name: z.string().min(2, 'Le nom doit comporter au moins 2 caractères'),
  password: z.string().min(8, 'Le mot de passe doit comporter au moins 8 caractères'),
  role: z.enum(['ADMIN', 'OPERATOR', 'VIEWER']).default('OPERATOR'),
});

const updateUserSchema = z.object({
  name: z.string().min(2).optional(),
  role: z.enum(['ADMIN', 'OPERATOR', 'VIEWER']).optional(),
  is_active: z.boolean().optional(),
});

const resetPasswordSchema = z.object({
  newPassword: z.string().min(8, 'Le nouveau mot de passe doit comporter au moins 8 caractères'),
});

export async function userRoutes(fastify: FastifyInstance) {
  // 1. Lister les utilisateurs (Tous les opérateurs connectés ont la visibilité)
  fastify.get('/', { preHandler: [requireSession] }, async (_request: FastifyRequest, reply: FastifyReply) => {
    const sql = `
      SELECT id, email, name, role, is_active, last_login_at, created_at, updated_at
      FROM users
      ORDER BY created_at DESC
    `;
    const res = await query(sql);
    return reply.send({ users: res.rows });
  });

  // 2. Créer un nouvel utilisateur (ADMIN uniquement)
  fastify.post('/', { preHandler: [requireAdmin] }, async (request: FastifyRequest, reply: FastifyReply) => {
    const parseResult = createUserSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Paramètres invalides', details: parseResult.error.format() },
      });
    }

    const { email, name, password, role } = parseResult.data;

    // Vérifier l'unicité de l'email
    const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return reply.status(409).send({
        error: { code: 'EMAIL_ALREADY_EXISTS', message: 'Cette adresse email est déjà utilisée.' },
      });
    }

    const passwordHash = await AuthService.hashPassword(password);

    const insertSql = `
      INSERT INTO users (email, password_hash, name, role, is_active)
      VALUES ($1, $2, $3, $4, TRUE)
      RETURNING id, email, name, role, is_active, created_at, updated_at
    `;
    const res = await query(insertSql, [email, passwordHash, name, role]);
    const newUser = res.rows[0];

    await AuditService.log({
      userId: request.user?.id,
      action: 'USER_CREATED',
      targetType: 'user',
      targetId: newUser.id,
      details: { email: newUser.email, name: newUser.name, role: newUser.role },
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || null,
    });

    return reply.status(201).send({ user: newUser });
  });

  // 3. Modifier le rôle, le nom ou le statut d'un utilisateur (ADMIN uniquement)
  fastify.put<{ Params: { id: string } }>('/:id', { preHandler: [requireAdmin] }, async (request, reply) => {
    const { id } = request.params;
    const parseResult = updateUserSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Paramètres invalides', details: parseResult.error.format() },
      });
    }

    const { name, role, is_active } = parseResult.data;

    // Vérifier l'existence
    const target = await query('SELECT id, email, name, role, is_active FROM users WHERE id = $1', [id]);
    if (target.rows.length === 0) {
      return reply.status(404).send({
        error: { code: 'USER_NOT_FOUND', message: 'Utilisateur introuvable.' },
      });
    }
    const targetUser = target.rows[0];

    // Protection anti-verrouillage : l'admin ne peut pas se rétrograder ou se désactiver lui-même
    if (request.user?.id === id) {
      if (is_active === false) {
        return reply.status(400).send({
          error: { code: 'CANNOT_DEACTIVATE_SELF', message: 'Vous ne pouvez pas désactiver votre propre compte administrateur.' },
        });
      }
      if (role && role !== 'ADMIN') {
        return reply.status(400).send({
          error: { code: 'CANNOT_DEMOTE_SELF', message: 'Vous ne pouvez pas retirer votre propre rôle Administrateur.' },
        });
      }
    }

    const updates: string[] = [];
    const values: any[] = [];

    if (name !== undefined) {
      values.push(name);
      updates.push(`name = $${values.length}`);
    }
    if (role !== undefined) {
      values.push(role);
      updates.push(`role = $${values.length}`);
    }
    if (is_active !== undefined) {
      values.push(is_active);
      updates.push(`is_active = $${values.length}`);
    }

    if (updates.length === 0) {
      return reply.send({ user: targetUser });
    }

    values.push(id);
    const updateSql = `
      UPDATE users
      SET ${updates.join(', ')}
      WHERE id = $${values.length}
      RETURNING id, email, name, role, is_active, last_login_at, created_at, updated_at
    `;
    const res = await query(updateSql, values);
    const updatedUser = res.rows[0];

    const action = is_active !== undefined && is_active !== targetUser.is_active ? 'USER_STATUS_TOGGLED' : 'USER_UPDATED';

    await AuditService.log({
      userId: request.user?.id,
      action,
      targetType: 'user',
      targetId: id,
      details: {
        previous: { role: targetUser.role, is_active: targetUser.is_active },
        updated: { role: updatedUser.role, is_active: updatedUser.is_active, name: updatedUser.name },
      },
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || null,
    });

    return reply.send({ user: updatedUser });
  });

  // 4. Réinitialisation du mot de passe d'un utilisateur (ADMIN uniquement)
  fastify.post<{ Params: { id: string } }>('/:id/reset-password', { preHandler: [requireAdmin] }, async (request, reply) => {
    const { id } = request.params;
    const parseResult = resetPasswordSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Paramètres invalides', details: parseResult.error.format() },
      });
    }

    const { newPassword } = parseResult.data;

    const userCheck = await query('SELECT id, email, name FROM users WHERE id = $1', [id]);
    if (userCheck.rows.length === 0) {
      return reply.status(404).send({
        error: { code: 'USER_NOT_FOUND', message: 'Utilisateur introuvable.' },
      });
    }

    const passwordHash = await AuthService.hashPassword(newPassword);
    await query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, id]);

    await AuditService.log({
      userId: request.user?.id,
      action: 'USER_PASSWORD_RESET',
      targetType: 'user',
      targetId: id,
      details: { email: userCheck.rows[0].email },
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || null,
    });

    return reply.send({ message: 'Le mot de passe a été réinitialisé avec succès.' });
  });

  // 5. Supprimer un utilisateur (ADMIN uniquement)
  fastify.delete<{ Params: { id: string } }>('/:id', { preHandler: [requireAdmin] }, async (request, reply) => {
    const { id } = request.params;

    if (request.user?.id === id) {
      return reply.status(400).send({
        error: { code: 'CANNOT_DELETE_SELF', message: 'Vous ne pouvez pas supprimer votre propre compte.' },
      });
    }

    const userCheck = await query('SELECT id, email, name FROM users WHERE id = $1', [id]);
    if (userCheck.rows.length === 0) {
      return reply.status(404).send({
        error: { code: 'USER_NOT_FOUND', message: 'Utilisateur introuvable.' },
      });
    }

    await query('DELETE FROM users WHERE id = $1', [id]);

    await AuditService.log({
      userId: request.user?.id,
      action: 'USER_DELETED',
      targetType: 'user',
      targetId: id,
      details: { email: userCheck.rows[0].email, name: userCheck.rows[0].name },
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || null,
    });

    return reply.send({ message: 'Utilisateur supprimé avec succès.' });
  });
}
