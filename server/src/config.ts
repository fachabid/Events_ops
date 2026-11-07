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
  WORKER_CONCURRENCY: z.coerce.number().default(10),
  WORKER_POLL_INTERVAL_MS: z.coerce.number().default(1000),
  DEFAULT_MAX_RETRIES: z.coerce.number().default(5),
  SSRF_PROTECTION_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((val) => val === 'true'),
  CIRCUIT_BREAKER_FAILURE_THRESHOLD: z.coerce.number().default(5),
  CIRCUIT_BREAKER_RESET_TIMEOUT_MS: z.coerce.number().default(60000),
});

export type Config = z.infer<typeof envSchema>;

export const config: Config = envSchema.parse(process.env);
