import pg from 'pg';

/**
 * Prépare la base de test : la crée si elle n'existe pas, applique les migrations et provisionne l'administrateur initial.
 * Refuse de s'exécuter sur une base dont le nom ne contient pas « test » (jamais la base de développement ou de production).
 */
export default async function setup(): Promise<void> {
  const target = process.env.TEST_DATABASE_URL;
  if (!target) throw new Error('TEST_DATABASE_URL non défini (vitest.config.ts).');

  const url = new URL(target);
  const dbName = decodeURIComponent(url.pathname.slice(1));
  if (!/test/i.test(dbName)) {
    throw new Error(`Refus d'exécuter les tests sur la base « ${dbName} » : son nom doit contenir « test ».`);
  }

  // 1. Création de la base si besoin (connexion à la base de maintenance « postgres »)
  const admin = new URL(target);
  admin.pathname = '/postgres';
  const client = new pg.Client({ connectionString: admin.toString() });
  try {
    await client.connect();
    const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (exists.rowCount === 0) {
      await client.query(`CREATE DATABASE "${dbName.replace(/"/g, '""')}"`);
      console.log(`[tests] Base « ${dbName} » créée.`);
    }
  } catch (err: any) {
    throw new Error(
      `Impossible de préparer la base de test « ${dbName} » : ${err.message}\n` +
        'Démarrez PostgreSQL (npm run docker:up) ou créez la base à la main : createdb eventops_test',
    );
  } finally {
    await client.end().catch(() => undefined);
  }

  // 2. Migrations et administrateur initial, sur la base de test
  process.env.DATABASE_URL = target;
  process.env.NODE_ENV = 'test';
  const { runMigrations } = await import('../src/db/migrate.js');
  const { AuthService } = await import('../src/services/auth.js');
  const { pool } = await import('../src/db/client.js');
  await runMigrations();
  await AuthService.ensureInitialAdmin();
  await pool.end();
}
