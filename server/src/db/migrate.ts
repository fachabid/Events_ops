import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool, query } from './client.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIGRATION_LOCK_ID = 3000_0001;

/** Applique les migrations, une instance à la fois quand plusieurs moteurs démarrent ensemble. */
async function runMigrations() {
  const lock = await pool.connect();
  try {
    await lock.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_ID]);
    await applyMigrations();
  } finally {
    await lock.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_ID]).catch(() => undefined);
    lock.release();
  }
}

async function applyMigrations() {
  console.log('[Migration] Vérification et application des migrations SQL...');

  // Création de la table de suivi des migrations si elle n'existe pas
  await query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL UNIQUE,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // Résolution multi-chemins robuste (compatible tsx dev, dist/ compilé et docker)
  const candidateDirs = [
    path.join(__dirname, 'migrations'),
    path.join(__dirname, '../../src/db/migrations'),
    path.join(process.cwd(), 'src/db/migrations'),
    path.join(process.cwd(), 'server/src/db/migrations'),
    path.join(process.cwd(), 'dist/db/migrations'),
    path.join(process.cwd(), 'server/dist/db/migrations'),
  ];

  const migrationsDir = candidateDirs.find((dir) => fsSync.existsSync(dir));
  if (!migrationsDir) {
    throw new Error(
      `[Migration] Répertoire de migrations introuvable. Chemins testés : ${candidateDirs.join(', ')}`
    );
  }

  const files = (await fs.readdir(migrationsDir))
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const { rows } = await query('SELECT id FROM _migrations WHERE name = $1', [file]);
    if (rows.length === 0) {
      console.log(`[Migration] Application de la migration: ${file}...`);
      const sql = await fs.readFile(path.join(migrationsDir, file), 'utf-8');
      
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO _migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log(`[Migration] Succès: ${file} appliquée avec succès.`);
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`[Migration] Échec lors de l'application de ${file}:`, err);
        throw err;
      } finally {
        client.release();
      }
    } else {
      console.log(`[Migration] Déjà appliquée: ${file}`);
    }
  }

  console.log('[Migration] Toutes les migrations sont à jour !');
}

// Exécution directe si appelé depuis la ligne de commande
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runMigrations()
    .then(() => pool.end())
    .catch((err) => {
      console.error('[Migration Fatal Error]:', err);
      process.exit(1);
    });
}

export { runMigrations };
