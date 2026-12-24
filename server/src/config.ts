import { z } from 'zod';
import dotenv from 'dotenv';
import path from 'path';

// Charge le fichier .env depuis la racine du projet ou du dossier courant
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config(); // fallback local

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default('0.0.0.0'),
  LOG_LEVEL: z.string().default('info'),
  DATABASE_URL: z.string().default('postgresql://eventops:eventops_password@localhost:5432/eventops_db'),
  // Sécurité et Authentification
  JWT_SECRET: z.string().min(16, 'JWT_SECRET doit comporter au moins 16 caractères').default('dev_secret_jwt_key_event_ops_minimum_32_chars_ok'),
  COOKIE_SECRET: z.string().min(16, 'COOKIE_SECRET doit comporter au moins 16 caractères').default('dev_secret_cookie_key_event_ops_minimum_32_chars'),
  ADMIN_EMAIL: z
    .string()
    .email()
    .default(process.env.INITIAL_ADMIN_EMAIL || process.env.ADMIN_EMAIL || 'admin@eventops.local'),
  ADMIN_PASSWORD: z
    .string()
    .min(8)
    .default(process.env.INITIAL_ADMIN_PASSWORD || process.env.ADMIN_PASSWORD || 'AdminEventOps2026!'),
  ADMIN_NAME: z.string().default('Master Admin'),

  // Paramètres Worker
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).default(10),
  WORKER_POLL_INTERVAL_MS: z.coerce.number().int().min(50).default(1000),
  DEFAULT_MAX_RETRIES: z.coerce.number().int().min(1).default(5),
  // Cookie de session : « auto » ajoute Secure quand la requête arrive en HTTPS (directement ou via un proxy qui envoie X-Forwarded-Proto)
  COOKIE_SECURE: z.enum(['auto', 'true', 'false']).default('auto'),
  // À activer derrière un reverse proxy de confiance : request.ip lit alors X-Forwarded-For
  TRUST_PROXY: z
    .enum(['true', 'false'])
    .default('false')
    .transform((val) => val === 'true'),
  // Origines autorisées à appeler l'API depuis un autre site (liste séparée par des virgules). Vide en production : même origine uniquement.
  CORS_ORIGINS: z.string().default(''),
  SSRF_PROTECTION_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((val) => val === 'true'),
  CIRCUIT_BREAKER_FAILURE_THRESHOLD: z.coerce.number().int().min(1).default(5),
  CIRCUIT_BREAKER_RESET_TIMEOUT_MS: z.coerce.number().int().min(1).default(60000),
});

export type Config = z.infer<typeof envSchema>;

export const config: Config = envSchema.parse(process.env);

const KNOWN_WEAK = /change_me|super_secret|dev_secret|dev_super|example|password|eventops_password/i;
export const DEFAULT_ADMIN_PASSWORD = 'AdminEventOps2026!';

/**
 * En production, EventOps refuse de démarrer avec des secrets par défaut ou faibles :
 * ces valeurs sont publiques (dépôt, documentation) et rendraient l'instance accessible à tous.
 */
export function assertProductionSecrets(env: NodeJS.ProcessEnv = process.env, nodeEnv: string = config.NODE_ENV): void {
  if (nodeEnv !== 'production') return;
  const problems: string[] = [];
  for (const name of ['JWT_SECRET', 'COOKIE_SECRET'] as const) {
    const value = env[name];
    if (!value) problems.push(`${name} n'est pas défini.`);
    else if (value.length < 32) problems.push(`${name} doit comporter au moins 32 caractères.`);
    else if (KNOWN_WEAK.test(value)) problems.push(`${name} est une valeur d'exemple connue : générez-en une nouvelle.`);
  }
  const dbUrl = env.DATABASE_URL;
  if (!dbUrl) problems.push("DATABASE_URL n'est pas défini.");
  else if (/:eventops_password@/.test(dbUrl)) problems.push('DATABASE_URL utilise le mot de passe PostgreSQL par défaut (eventops_password).');
  if (problems.length > 0) {
    throw new Error(
      `Configuration de production refusée :\n - ${problems.join('\n - ')}\n` +
        'Générez des secrets avec « ./scripts/init-env.sh » (ou « openssl rand -hex 32 ») et renseignez-les dans .env.',
    );
  }
}

/** Le mot de passe de l'administrateur initial ne peut pas rester celui du dépôt en production. */
export function assertSafeAdminPassword(password: string = config.ADMIN_PASSWORD, nodeEnv: string = config.NODE_ENV): void {
  if (nodeEnv !== 'production') return;
  if (password === DEFAULT_ADMIN_PASSWORD || password.length < 12) {
    throw new Error(
      "ADMIN_PASSWORD doit être défini et comporter au moins 12 caractères en production (la valeur par défaut du dépôt est refusée).",
    );
  }
}
