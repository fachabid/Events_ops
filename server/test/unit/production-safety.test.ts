import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { assertProductionSecrets, assertSafeAdminPassword, DEFAULT_ADMIN_PASSWORD } from '../../src/config.js';
import { LoginLimiter } from '../../src/services/login-limiter.js';

const strong = 'a3f9c2e17b5d4086a1c3e5f7092b4d6e8f0a1b2c3d4e5f60718293a4b5c6d7e8';

describe('Démarrage en production : secrets', () => {
  const good = { JWT_SECRET: strong, COOKIE_SECRET: strong.split('').reverse().join(''), DATABASE_URL: 'postgresql://eventops:Xk29fJq8@db:5432/eventops' };

  it('accepte des secrets forts', () => {
    expect(() => assertProductionSecrets(good, 'production')).not.toThrow();
  });

  it("ne vérifie rien hors production", () => {
    expect(() => assertProductionSecrets({}, 'development')).not.toThrow();
    expect(() => assertProductionSecrets({}, 'test')).not.toThrow();
  });

  it('refuse des secrets absents', () => {
    expect(() => assertProductionSecrets({ DATABASE_URL: good.DATABASE_URL }, 'production')).toThrow(/JWT_SECRET n'est pas défini/);
  });

  it("refuse les valeurs d'exemple du dépôt", () => {
    expect(() => assertProductionSecrets({ ...good, JWT_SECRET: 'dev_super_secret_jwt_key_at_least_32_chars_long_12345' }, 'production')).toThrow(/valeur d'exemple/);
    expect(() => assertProductionSecrets({ ...good, COOKIE_SECRET: 'super_secret_cookie_key_change_me_in_production_min_32_chars' }, 'production')).toThrow(/COOKIE_SECRET/);
  });

  it('refuse un secret trop court', () => {
    expect(() => assertProductionSecrets({ ...good, JWT_SECRET: 'court' }, 'production')).toThrow(/au moins 32/);
  });

  it('refuse le mot de passe PostgreSQL par défaut', () => {
    expect(() => assertProductionSecrets({ ...good, DATABASE_URL: 'postgres://eventops:eventops_password@postgres:5432/eventops_db' }, 'production')).toThrow(/mot de passe PostgreSQL par défaut/);
  });
});

describe("Démarrage en production : mot de passe de l'administrateur initial", () => {
  it('refuse le mot de passe du dépôt et les mots de passe courts', () => {
    expect(() => assertSafeAdminPassword(DEFAULT_ADMIN_PASSWORD, 'production')).toThrow();
    expect(() => assertSafeAdminPassword('Court1!', 'production')).toThrow();
  });

  it('accepte un mot de passe long et personnalisé, et ne vérifie rien hors production', () => {
    expect(() => assertSafeAdminPassword('Un-mot-de-passe-solide-42', 'production')).not.toThrow();
    expect(() => assertSafeAdminPassword(DEFAULT_ADMIN_PASSWORD, 'development')).not.toThrow();
  });
});

describe('Limiteur de tentatives de connexion', () => {
  const previous = process.env.NODE_ENV;
  beforeEach(() => {
    process.env.NODE_ENV = 'development'; // le limiteur est inactif en environnement de test
    LoginLimiter.reset();
  });
  afterEach(() => {
    process.env.NODE_ENV = previous;
    LoginLimiter.reset();
  });

  it('bloque après 10 échecs, par IP et e-mail, puis se libère à l’expiration', () => {
    const t0 = 1_000_000;
    for (let i = 0; i < 9; i++) LoginLimiter.recordFailure('1.2.3.4', 'a@b.fr', t0);
    expect(LoginLimiter.retryAfterSeconds('1.2.3.4', 'a@b.fr', t0)).toBe(0);
    LoginLimiter.recordFailure('1.2.3.4', 'A@B.fr', t0);
    expect(LoginLimiter.retryAfterSeconds('1.2.3.4', 'a@b.fr', t0)).toBeGreaterThan(0);
    expect(LoginLimiter.retryAfterSeconds('9.9.9.9', 'a@b.fr', t0)).toBe(0);
    expect(LoginLimiter.retryAfterSeconds('1.2.3.4', 'a@b.fr', t0 + 15 * 60 * 1000 + 1)).toBe(0);
  });

  it('une connexion réussie remet le compteur à zéro', () => {
    for (let i = 0; i < 10; i++) LoginLimiter.recordFailure('1.2.3.4', 'a@b.fr');
    LoginLimiter.recordSuccess('1.2.3.4', 'a@b.fr');
    expect(LoginLimiter.retryAfterSeconds('1.2.3.4', 'a@b.fr')).toBe(0);
  });

  it('est inactif en environnement de test', () => {
    process.env.NODE_ENV = 'test';
    for (let i = 0; i < 20; i++) LoginLimiter.recordFailure('1.2.3.4', 'a@b.fr');
    expect(LoginLimiter.retryAfterSeconds('1.2.3.4', 'a@b.fr')).toBe(0);
  });
});
