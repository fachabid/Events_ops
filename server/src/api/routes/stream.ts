import { FastifyInstance } from 'fastify';
import { requireSession } from '../middleware/auth.js';
import { EventStreamService } from '../../services/event-stream.js';

export async function streamRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * GET /api/v1/stream
   * Établit un canal persistant Server-Sent Events (SSE) pour le Dashboard.
   * Diffuse en temps réel les tentatives de livraison, bascules en DLQ et états des coupe-circuits.
   */
  fastify.get('/', { preHandler: [requireSession] }, async (request, reply) => {
    // Configuration des en-têtes SSE
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    EventStreamService.addClient(reply.raw);

    // Maintien de la connexion ouverte jusqu'à la fermeture par le client
    await new Promise<void>((resolve) => {
      request.raw.on('close', () => {
        EventStreamService.removeClient(reply.raw);
        resolve();
      });
    });
  });
}
