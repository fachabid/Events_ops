import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool, query } from './client.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runMigrations() {
  console.log('[Migration] Vérification et application des migrations SQL...');

  // Création de la table de suivi des migrations si elle n'existe pas
  await query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL UNIQUE,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const migrationsDir = path.join(__dirname, 'migrations');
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
