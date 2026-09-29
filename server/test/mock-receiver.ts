import http from 'node:http';
import { verifyWebhookSignature } from '../src/services/signer.js';

const PORT = parseInt(process.env.MOCK_PORT || '4000', 10);
const DEFAULT_SECRET = process.env.WEBHOOK_SECRET || 'test_secret_for_mock_receiver_12345';

let flakyAttemptCounter = 0;
const history: Array<{
  timestamp: string;
  method: string;
  pathname: string;
  webhookId?: string;
  statusCode: number;
  signatureValid?: boolean;
}> = [];

const server = http.createServer(async (req, res) => {
  const reqUrl = req.url || '/';
  const method = req.method || 'GET';
  const parsedUrl = new URL(reqUrl, `http://localhost:${PORT}`);
  const pathname = parsedUrl.pathname;

  // Endpoint de statut / inspection
  if (method === 'GET' && (pathname === '/' || pathname === '/status')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(
      JSON.stringify(
        {
          name: 'EventOps Mock Webhook Receiver',
          status: 'online',
          port: PORT,
          historyCount: history.length,
          recentDeliveries: history.slice(-10),
          routes: [
            'POST /webhook/success          -> 200 OK immédiat',
            'POST /webhook/strict           -> 200 OK si HMAC valide, sinon 401 Unauthorized',
            'POST /webhook/flaky            -> 503 x2 puis rétablissement 200 OK',
            'POST /webhook/fail             -> 500 Échec permanent (pour bascule DLQ & Coupe-circuit)',
            'POST /webhook/rate-limit       -> 429 Too Many Requests',
            'POST /webhook/slow             -> 12s de latence (test timeout client)',
          ],
        },
        null,
        2
      )
    );
  }

  // Réinitialisation du compteur flaky
  if (method === 'POST' && pathname === '/webhook/flaky/reset') {
    flakyAttemptCounter = 0;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ status: 'reset', flakyAttemptCounter }));
  }

  // Récupération du corps brut de la requête
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const rawBody = Buffer.concat(chunks).toString('utf-8');

  // Récupération des en-têtes EventOps
  const webhookId = req.headers['x-webhook-id'] as string;
  const timestampHeader = req.headers['x-webhook-timestamp'] as string;
  const signatureHeader = req.headers['x-webhook-signature'] as string;

  // Détermination du secret à utiliser : paramètre ?secret=... ou en-tête ou défaut
  const secretToUse =
    parsedUrl.searchParams.get('secret') ||
    (req.headers['x-endpoint-secret'] as string) ||
    DEFAULT_SECRET;

  let signatureValid: boolean | undefined = undefined;
  let signatureReason: string | undefined = undefined;

  if (signatureHeader) {
    const verification = verifyWebhookSignature(secretToUse, rawBody, signatureHeader, 300);
    signatureValid = verification.isValid;
    signatureReason = verification.reason;
  }

  const timeStr = new Date().toLocaleTimeString('fr-FR');
  console.log(`\n======================================================`);
  console.log(`📥 [${timeStr}] Requête Webhook : ${method} ${pathname}`);
  console.log(`   🏷️  ID EventOps : ${webhookId || 'N/A'}`);
  console.log(`   🔑 Secret utilisé : ${secretToUse.substring(0, 16)}...`);

  if (signatureHeader) {
    if (signatureValid) {
      console.log(`   🔐 Signature HMAC : \x1b[32m✅ VALIDE\x1b[0m (${signatureHeader.slice(0, 32)}...)`);
    } else {
      console.log(`   🔐 Signature HMAC : \x1b[31m❌ INVALIDE\x1b[0m (${signatureReason})`);
    }
  } else {
    console.log(`   🔐 Signature HMAC : \x1b[33m⚠️ ABSENTE\x1b[0m`);
  }

  if (rawBody) {
    const snippet = rawBody.length > 200 ? rawBody.slice(0, 200) + '...' : rawBody;
    console.log(`   📦 Payload : ${snippet}`);
  }

  const recordDelivery = (statusCode: number) => {
    history.push({
      timestamp: new Date().toISOString(),
      method,
      pathname,
      webhookId,
      statusCode,
      signatureValid,
    });
  };

  // 1. Endpoint : Succès standard (200 OK)
  if (pathname === '/webhook/success') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    recordDelivery(200);
    console.log(`   📤 Réponse : \x1b[32m200 OK\x1b[0m`);
    return res.end(JSON.stringify({ status: 'ok', message: 'Webhook reçu et traité avec succès.', receivedAt: new Date().toISOString() }));
  }

  // 2. Endpoint : Strict (exige une signature HMAC valide)
  if (pathname === '/webhook/strict') {
    if (!signatureValid) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      recordDelivery(401);
      console.log(`   📤 Réponse : \x1b[31m401 Unauthorized (Signature Invalide)\x1b[0m`);
      return res.end(JSON.stringify({ error: 'UNAUTHORIZED_SIGNATURE', reason: signatureReason }));
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    recordDelivery(200);
    console.log(`   📤 Réponse : \x1b[32m200 OK (Signature Authentifiée)\x1b[0m`);
    return res.end(JSON.stringify({ status: 'ok', signature: 'verified_hmac_sha256' }));
  }

  // 3. Endpoint : Flaky / Instable (503 deux fois, puis rétablissement en 200 OK)
  if (pathname === '/webhook/flaky') {
    flakyAttemptCounter++;
    if (flakyAttemptCounter <= 2) {
      console.log(`   ⚠️ [Flaky] Panne temporaire simulée (tentative ${flakyAttemptCounter}/2) -> 503`);
      res.writeHead(503, { 'Content-Type': 'application/json' });
      recordDelivery(503);
      return res.end(JSON.stringify({ error: 'Service Unavailable (simulated flaky failure)', attempt: flakyAttemptCounter }));
    }
    console.log(`   ✅ [Flaky] Rétablissement du service (tentative ${flakyAttemptCounter}) -> 200`);
    flakyAttemptCounter = 0;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    recordDelivery(200);
    return res.end(JSON.stringify({ status: 'recovered', message: 'Service récepteur rétabli.' }));
  }

  // 4. Endpoint : Rate Limit (429)
  if (pathname === '/webhook/rate-limit') {
    console.log('   🛑 [Rate Limit] Simulation 429');
    res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '5' });
    recordDelivery(429);
    return res.end(JSON.stringify({ error: 'Too Many Requests', retryAfter: 5 }));
  }

  // 5. Endpoint : Panne permanente (500 Internal Server Error)
  if (pathname === '/webhook/fail') {
    console.log('   💥 [DLQ Test] Simulation échec 500 permanent');
    res.writeHead(500, { 'Content-Type': 'application/json' });
    recordDelivery(500);
    return res.end(JSON.stringify({ error: 'Internal Server Error (Simulated Downstream Crash)' }));
  }

  // 6. Endpoint : Lenteur extrême / Timeout (12 secondes)
  if (pathname === '/webhook/slow') {
    console.log('   ⏳ [Slow Test] Pause de 12s pour déclencher le timeout...');
    await new Promise((r) => setTimeout(r, 12000));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    recordDelivery(200);
    return res.end(JSON.stringify({ status: 'slow_ok' }));
  }

  // Route par défaut (404)
  res.writeHead(404, { 'Content-Type': 'application/json' });
  recordDelivery(404);
  res.end(JSON.stringify({ error: 'Route non reconnue sur le mock receiver.' }));
});

server.listen(PORT, () => {
  console.log(`\n🎧 [Mock Webhook Receiver] Serveur prêt sur http://localhost:${PORT}`);
  console.log(`   Routes de test disponibles :`);
  console.log(`   - POST http://localhost:${PORT}/webhook/success?secret=<votre_secret>   (200 OK)`);
  console.log(`   - POST http://localhost:${PORT}/webhook/strict?secret=<votre_secret>    (Contrôle HMAC strict)`);
  console.log(`   - POST http://localhost:${PORT}/webhook/flaky?secret=<votre_secret>     (503 x2 puis 200 OK)`);
  console.log(`   - POST http://localhost:${PORT}/webhook/fail?secret=<votre_secret>      (500 échec pour DLQ & Circuit)`);
  console.log(`   - POST http://localhost:${PORT}/webhook/slow                            (12s timeout)`);
  console.log(`   - GET  http://localhost:${PORT}/status                                  (Historique des réceptions)\n`);
});
