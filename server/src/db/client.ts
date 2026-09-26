import pg from 'pg';
import { config } from '../config.js';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: config.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('[Database Pool Error] Unhandled PostgreSQL error:', err);
});

/**
 * Exécute une requête SQL avec paramètres
 */
export async function query<T extends pg.QueryResultRow = any>(
  text: string,
  params?: any[]
): Promise<pg.QueryResult<T>> {
  return pool.query<T>(text, params);
}

/**
 * Récupère un client dédié du pool (utile pour les transactions ou LISTEN)
 */
export async function getClient(): Promise<pg.PoolClient> {
  return pool.connect();
}
