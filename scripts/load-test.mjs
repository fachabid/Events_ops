// Mesure une instance en marche : débit accepté, délai de livraison, événements perdus ou livrés en double.
// À lancer là où le moteur peut joindre 127.0.0.1:4100, avec SSRF_PROTECTION_ENABLED=false (jamais sur une instance réelle).
// Variables lues : ADMIN_EMAIL, ADMIN_PASSWORD, EVENTOPS_URL (http://127.0.0.1:3000 par défaut),
//   RATE (événements par seconde, 50), DURATION (secondes, 30), LATENCY_MS (temps de réponse du récepteur, 20).
import assert from 'node:assert/strict';
import http from 'node:http';

const base = process.env.EVENTOPS_URL || 'http://127.0.0.1:3000';
const rate = Number(process.env.RATE || 50);
const duration = Number(process.env.DURATION || 30);
const latency = Number(process.env.LATENCY_MS || 20);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const percentile = (values, p) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * p))] ?? 0;

// Le récepteur refuse une fois 1 événement sur 50, pour faire aussi travailler les reprises
const received = new Map();
const receiver = http.createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', async () => {
    const at = Date.now();
    const id = req.headers['x-webhook-id'];
    const { n } = JSON.parse(body);
    const entry = received.get(id) ?? { refused: false, deliveries: 0, at: 0 };
    received.set(id, entry);
    await sleep(latency);
    if (n % 50 === 0 && !entry.refused) {
      entry.refused = true;
      return res.writeHead(503).end();
    }
    entry.deliveries++;
    entry.at ||= at;
    res.writeHead(200).end();
  });
});
await new Promise((resolve) => receiver.listen(4100, '127.0.0.1', resolve));

async function api(method, path, body, headers) {
  const res = await fetch(base + path, {
    method,
    headers: { ...headers, ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
  const json = await res.json();
  assert.ok(res.ok, `${method} ${path} : ${res.status} ${JSON.stringify(json)}`);
  return { json, res };
}
const { res } = await api('POST', '/api/v1/auth/login', { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
const auth = { cookie: res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };
const { endpoint } = (await api('POST', '/api/v1/endpoints', { name: 'Test de charge', url: 'http://127.0.0.1:4100/' }, auth)).json;
const key = (await api('POST', '/api/v1/api-keys', { name: 'Test de charge', permissions: ['events:write'] }, auth)).json;

const total = rate * duration;
const sent = new Map();
const accept = [];
let errors = 0;
const pending = [];
const start = Date.now();
for (let n = 1; n <= total; n++) {
  const wait = start + (n * 1000) / rate - Date.now();
  if (wait > 0) await sleep(wait);
  const at = Date.now();
  pending.push(
    api('POST', '/api/v1/events', { endpoint_id: endpoint.id, event_type: 'test.load', payload: { n } }, { 'x-api-key': key.raw_key })
      .then(({ json }) => { sent.set(json.event_id, at); accept.push(Date.now() - at); })
      .catch((err) => { if (!errors++) console.error(err.message); }),
  );
}
await Promise.all(pending);
const sendSeconds = (Date.now() - start) / 1000;

const missing = () => [...sent.keys()].filter((id) => !received.get(id)?.deliveries).length;
const drainStart = Date.now();
while (missing() && Date.now() - drainStart < 60_000) await sleep(200);
const drainSeconds = (Date.now() - drainStart) / 1000;
await sleep(1000);

const direct = [...sent].filter(([id]) => received.get(id)?.deliveries && !received.get(id).refused).map(([id, at]) => received.get(id).at - at);
const duplicates = [...sent.keys()].filter((id) => received.get(id)?.deliveries > 1).length;
const lost = missing();
console.log(JSON.stringify({
  acceptes: sent.size, erreurs: errors, debit_accepte_par_s: Math.round(sent.size / sendSeconds),
  acceptation_ms: { p50: percentile(accept, 0.5), p95: percentile(accept, 0.95), p99: percentile(accept, 0.99) },
  livraison_ms: { p50: percentile(direct, 0.5), p95: percentile(direct, 0.95), p99: percentile(direct, 0.99) },
  attente_finale_s: drainSeconds, non_livres: lost, doublons: duplicates,
}, null, 1));
await api('DELETE', `/api/v1/endpoints/${endpoint.id}`, undefined, auth);
await api('DELETE', `/api/v1/api-keys/${key.api_key.id}?permanent=true`, undefined, auth);
process.exit(lost || errors ? 1 : 0);
