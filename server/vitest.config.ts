import { defineConfig } from 'vitest/config';
import dotenv from 'dotenv';
import path from 'path';

// Les tests n'utilisent JAMAIS la base de développement : ils ont leur propre base (eventops_test par défaut),
// créée et migrée automatiquement par test/global-setup.ts. TEST_DATABASE_URL permet d'en choisir une autre.
dotenv.config({ path: path.resolve(__dirname, '../.env') });

export function testDatabaseUrl(): string {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const base = process.env.DATABASE_URL || 'postgresql://eventops:eventops_password@localhost:5432/eventops_db';
  const url = new URL(base);
  url.pathname = '/eventops_test';
  return url.toString();
}

const url = testDatabaseUrl();
process.env.TEST_DATABASE_URL = url;

export default defineConfig({
  test: {
    fileParallelism: false,
    testTimeout: 10000,
    globalSetup: ['./test/global-setup.ts'],
    env: { DATABASE_URL: url, NODE_ENV: 'test' },
  },
});
