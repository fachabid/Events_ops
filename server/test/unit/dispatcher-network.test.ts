import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import http from 'http';
import type { AddressInfo } from 'net';

// L'analyse SSRF est simulée : on valide ici le comportement réseau réel (épinglage d'IP, redirections, signature)
vi.mock('../../src/services/ssrf.js', () => ({
  validateUrlSafety: async () => ({ isSafe: true, resolvedIps: ['127.0.0.1'] }),
}));

import { dispatchWebhook } from '../../src/services/dispatcher.js';
import { verifyWebhookSignature } from '../../src/services/signer.js';

describe('Dispatcher : comportement réseau', () => {
  let server: http.Server;
  let port = 0;
  const hits: string[] = [];
  let lastHeaders: http.IncomingHttpHeaders = {};
  let lastBody = '';

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      hits.push(req.url || '');
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        if (req.url === '/redirect') {
          res.writeHead(302, { location: '/target' });
          res.end();
          return;
        }
        if (req.url === '/huge') {
          // Réponse sans fin : le moteur doit s'arrêter après l'extrait
          res.writeHead(200);
          const timer = setInterval(() => res.write('x'.repeat(4096) + String.fromCharCode(0)), 1);
          res.on('close', () => clearInterval(timer));
          return;
        }
        lastHeaders = req.headers;
        lastBody = body;
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end('{"ok":true}');
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as AddressInfo).port;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("livre via l'IP épinglée (le nom d'hôte n'est jamais re-résolu) et signe le message", async () => {
    const result = await dispatchWebhook({
      eventId: 'b328a6f4-1845-4209-90bc-98de5cf78190',
      url: `http://webhook.example.test:${port}/target`,
      secret: 'whsec_test_secret_1234567890abcdef',
      payload: { hello: 'world' },
    });
    expect(result.error).toBeUndefined();
    expect(result.success).toBe(true);
    expect(result.statusCode).toBe(200);

    const header = String(lastHeaders['x-webhook-signature']);
    expect(header).toMatch(/^t=\d+,v1=[0-9a-f]{64}$/);
    const verification = verifyWebhookSignature('whsec_test_secret_1234567890abcdef', lastBody, header);
    expect(verification.isValid).toBe(true);
  });

  it('ne suit jamais une redirection (protection SSRF)', async () => {
    hits.length = 0;
    const result = await dispatchWebhook({
      eventId: 'b328a6f4-1845-4209-90bc-98de5cf78190',
      url: `http://webhook.example.test:${port}/redirect`,
      secret: 'whsec_test_secret_1234567890abcdef',
      payload: { hello: 'world' },
    });
    expect(result.statusCode).toBe(302);
    expect(result.success).toBe(false);
    expect(hits).toEqual(['/redirect']);
  });

  it('ne laisse pas un appelant remplacer la signature ou les en-têtes réservés', async () => {
    const result = await dispatchWebhook({
      eventId: 'b328a6f4-1845-4209-90bc-98de5cf78190',
      url: `http://webhook.example.test:${port}/target`,
      secret: 'whsec_test_secret_1234567890abcdef',
      payload: { hello: 'world' },
      headers: { 'X-Webhook-Signature': 't=1,v1=faux', 'X-Webhook-Id': 'faux', 'Content-Length': '3', Host: 'autre', 'X-Tenant': 'acme' },
    });
    expect(result.success).toBe(true);
    expect(verifyWebhookSignature('whsec_test_secret_1234567890abcdef', lastBody, String(lastHeaders['x-webhook-signature'])).isValid).toBe(true);
    expect(lastHeaders['x-webhook-id']).toBe('b328a6f4-1845-4209-90bc-98de5cf78190');
    expect(lastHeaders['x-tenant']).toBe('acme');
  });

  it('ne lit que le début d’une réponse sans fin', async () => {
    const result = await dispatchWebhook({
      eventId: 'b328a6f4-1845-4209-90bc-98de5cf78190',
      url: `http://webhook.example.test:${port}/huge`,
      secret: 'whsec_test_secret_1234567890abcdef',
      payload: {},
      bodyTimeoutMs: 3000,
    });
    expect(result.success).toBe(true);
    expect(result.responseSnippet).toBe('x'.repeat(2000));
  });
});
