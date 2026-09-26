import http from 'node:http';
import { verifyWebhookSignature } from '../src/services/signer.js';

const PORT = parseInt(process.env.MOCK_PORT || '4000', 10);
const DEFAULT_SECRET = process.env.WEBHOOK_SECRET || 'test_secret_for_mock_receiver_12345';

let flakyAttemptCounter = 0;

const server = http.createServer(async (req, res) => {
  const url = req.url || '/';
  const method = req.method || 'GET';

  // Récupération du corps de requête
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const rawBody = Buffer.concat(chunks).toString('utf-8');

  // Récupération des en-têtes de signature EventOps
  const webhookId = req.headers['x-webhook-id'] as string;
  const timestampHeader = req.headers['x-webhook-timestamp'] as string;
  const signatureHeader = req.headers['x-webhook-signature'] as string;

  console.log(`\n📥 [Mock Receiver] Requête reçue : ${method} ${url}`);
  console.log(`   ID Webhook : ${webhookId || 'aucun'}`);

  if (signatureHeader && timestampHeader) {
    const timestamp = parseInt(timestampHeader, 10);
    const verification = verifyWebhookSignature(DEFAULT_SECRET, rawBody, signatureHeader, timestamp);
    console.log(`   🔐 Signature HMAC : ${verification.isValid ? '✅ VALIDE' : `❌ INVALIDE (${verification.reason})`}`);
  }

  // 1. Endpoint : Succès standard (200 OK)
  if (url === '/webhook/success') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ status: 'ok', message: 'Webhook reçu et traité avec succès.' }));
  }

  // 2. Endpoint : Instable / Flaky (500 deux fois, puis 200 OK)
  if (url === '/webhook/flaky') {
    flakyAttemptCounter++;
    if (flakyAttemptCounter <= 2) {
      console.log(`   ⚠️ [Flaky] Simulation panne temporaire (tentative ${flakyAttemptCounter}/2) -> 503`);
      res.writeHead(503, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Service Unavailable (simulated flaky failure)' }));
    }
    console.log(`   ✅ [Flaky] Rétablissement du service (tentative ${flakyAttemptCounter}) -> 200`);
    flakyAttemptCounter = 0; // Réinitialisation
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ status: 'recovered', message: 'Service rétabli après réessais.' }));
  }

  // 3. Endpoint : Débordement / Rate Limit (429 Too Many Requests)
  if (url === '/webhook/rate-limit') {
    console.log('   🛑 [Rate Limit] Simulation 429');
    res.writeHead(429, {
      'Content-Type': 'application/json',
      'Retry-After': '5',
    });
    return res.end(JSON.stringify({ error: 'Too Many Requests' }));
  }

  // 4. Endpoint : Échec permanent (500 pour tester la bascule en DLQ)
  if (url === '/webhook/fail') {
    console.log('   💥 [DLQ Test] Simulation échec 500 systématique');
    res.writeHead(500, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ error: 'Internal Server Error' }));
  }

  // 5. Endpoint : Timeout (attente de 12 secondes, supérieur au timeout de 10s)
  if (url === '/webhook/slow') {
    console.log('   ⏳ [Slow Test] Pause de 12 secondes pour tester le timeout...');
    await new Promise((r) => setTimeout(r, 12000));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ status: 'slow_ok' }));
  }

  // Route par défaut (404)
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Endpoint non reconnu sur le mock receiver.' }));
});

server.listen(PORT, () => {
  console.log(`\n🎧 [Mock Webhook Receiver] Écoute active sur http://localhost:${PORT}`);
  console.log(`   Routes disponibles pour tests :`);
  console.log(`   - POST http://localhost:${PORT}/webhook/success    -> 200 OK`);
  console.log(`   - POST http://localhost:${PORT}/webhook/flaky      -> 503 x2 puis 200 (test retry)`);
  console.log(`   - POST http://localhost:${PORT}/webhook/rate-limit -> 429 Too Many Requests`);
  console.log(`   - POST http://localhost:${PORT}/webhook/fail       -> 500 (test bascule DLQ)`);
  console.log(`   - POST http://localhost:${PORT}/webhook/slow       -> 12s delay (test timeout)\n`);
});
