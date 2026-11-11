import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { query } from '../db/client.js';
import { config, assertSafeAdminPassword } from '../config.js';

export class AuthService {
  /**
   * Hache un mot de passe avec bcrypt (10 rounds de salage).
   */
  static async hashPassword(password: string): Promise<string> {
    const salt = await bcrypt.genSalt(10);
    return bcrypt.hash(password, salt);
  }

  /**
   * Compare un mot de passe en clair avec son empreinte hachée.
   */
  static async comparePassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  /**
   * Génère une clé d'API pour les microservices appelants.
   * Format : ev_live_<32_caracteres_hex>
   * 
   * Seul le hash SHA-256 est conservé en base. La clé brute n'est affichée qu'une seule fois.
   */
  static generateApiKey(name: string, permissions: string[] = ['events:write']) {
    const randomHex = crypto.randomBytes(24).toString('hex');
    const rawKey = `ev_live_${randomHex}`;
    const keyPrefix = rawKey.substring(0, 16); // ex: 'ev_live_7a8b9c...'
    const keyHash = this.hashApiKey(rawKey);

    return {
      name,
      rawKey,
      keyPrefix,
      keyHash,
      permissions,
    };
  }

  /**
   * Calcule le hash SHA-256 d'une clé d'API pour comparaison en base.
   */
  static hashApiKey(rawKey: string): string {
    return crypto.createHash('sha256').update(rawKey, 'utf8').digest('hex');
  }

  /**
   * Provisionne automatiquement le compte administrateur initial si la table est vide.
   */
  static async ensureInitialAdmin(): Promise<void> {
    const { rows } = await query('SELECT id FROM users LIMIT 1');
    if (rows.length === 0) {
      assertSafeAdminPassword();
      console.log(`[Auth] Création du premier compte administrateur (${config.ADMIN_EMAIL})...`);
      const passwordHash = await this.hashPassword(config.ADMIN_PASSWORD);
      await query(
        `INSERT INTO users (email, password_hash, name, role)
         VALUES ($1, $2, $3, 'ADMIN')`,
        [config.ADMIN_EMAIL, passwordHash, config.ADMIN_NAME]
      );
      console.log('[Auth] Compte administrateur initial provisionné avec succès.');
    }
  }
}
