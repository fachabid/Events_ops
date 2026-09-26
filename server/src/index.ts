import { buildServer } from './api/server.js';
import { runMigrations } from './db/migrate.js';
import { AuthService } from './services/auth.js';
import { pool } from './db/client.js';
import { config } from './config.js';

async function start() {
  console.log('⚡ Initialisation de EventOps (Webhook Reliability Engine)...');

  try {
    // 1. Exécution automatique des migrations SQL au démarrage
    await runMigrations();

    // 2. Provisionnement du compte administrateur initial si nécessaire
    await AuthService.ensureInitialAdmin();

    // 3. Construction et démarrage du serveur Fastify
    const server = await buildServer();

    await server.listen({
      port: config.PORT,
      host: config.HOST,
    });

    console.log(`🚀 EventOps API opérationnelle sur http://${config.HOST}:${config.PORT}`);
    console.log(`📊 Endpoint de santé : http://${config.HOST}:${config.PORT}/health`);

    // 4. Gestion propre de l'arrêt (Graceful Shutdown)
    const shutdown = async (signal: string) => {
      console.log(`\n🛑 Signal ${signal} reçu. Arrêt gracieux en cours...`);
      try {
        await server.close();
        await pool.end();
        console.log('✅ Connexions réseau et base de données fermées proprement.');
        process.exit(0);
      } catch (err) {
        console.error("❌ Erreur lors de l'arrêt gracieux :", err);
        process.exit(1);
      }
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('❌ Échec critique au démarrage de EventOps :', err);
    process.exit(1);
  }
}

start();
