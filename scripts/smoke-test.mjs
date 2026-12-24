// Vérifie une instance en marche, de bout en bout : connexion, destination, clé d'API, livraison signée, échec, DLQ et rejeu.
// À lancer là où le moteur peut joindre 127.0.0.1:4100, avec SSRF_PROTECTION_ENABLED=false (jamais sur une instance réelle) :
//   docker compose exec -T eventops node --input-type=module - < scripts/smoke-test.mjs
// Variables lues : ADMIN_EMAIL, ADMIN_PASSWORD, EVENTOPS_URL (http://127.0.0.1:3000 par défaut).
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';

const base = process.env.EVENTOPS_URL || 'http://127.0.0.1:3000';
let status = 200;
const received = [];
const receiver = http.createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    received.push({ body, header: req.headers['x-webhook-signature'], id: req.headers['x-webhook-id'] });
    res.writeHead(status).end();
  });
});
await new Promise((resolve) => receiver.listen(4100, '127.0.0.1', resolve));

let auth = {};
async function api(method, path, body, headers = auth) {
  const res = await fetch(base + path, {
    method,
    headers: { ...headers, ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
  const json = await res.json();
  assert.ok(res.ok, `${method} ${path} : ${res.status} ${JSON.stringify(json)}`);
  return { json, res };
}
async function waitForStatus(id, expected) {
  for (let i = 0; i < 240; i++) {
    const { event } = (await api('GET', `/api/v1/events/${id}`)).json;
    if (event.status === expected) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert.fail(`L'événement ${id} n'a pas atteint l'état ${expected}`);
}

const page = await fetch(base);
assert.ok(page.ok && (await page.text()).includes('EventOps'), 'La console doit être servie');

const { res } = await api('POST', '/api/v1/auth/login', { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
auth = { cookie: res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };

const { endpoint } = (await api('POST', '/api/v1/endpoints', { name: 'Test de bout en bout', url: 'http://127.0.0.1:4100/' })).json;
const key = (await api('POST', '/api/v1/api-keys', { name: 'Test de bout en bout', permissions: ['events:write'] })).json;
const send = async () =>
  (await api('POST', '/api/v1/events', { endpoint_id: endpoint.id, event_type: 'test.smoke', payload: { n: 1 } }, { 'x-api-key': key.raw_key })).json.event_id;

const delivered = await send();
await waitForStatus(delivered, 'DELIVERED');
const { body, header } = received.find((r) => r.id === delivered);
const [, t, signature] = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header);
assert.equal(signature, crypto.createHmac('sha256', endpoint.secret).update(`${t}.${body}`).digest('hex'), 'Signature HMAC');

status = 503;
const failed = await send();
await waitForStatus(failed, 'DEAD_LETTER');
status = 200;
await api('POST', `/api/v1/endpoints/${endpoint.id}/reset-circuit`);
await api('POST', `/api/v1/events/${failed}/replay`);
await waitForStatus(failed, 'DELIVERED');

await api('DELETE', `/api/v1/endpoints/${endpoint.id}`);
await api('DELETE', `/api/v1/api-keys/${key.api_key.id}?permanent=true`);
receiver.close();
console.log('Test de bout en bout réussi : livraison signée, DLQ et rejeu.');
process.exit(0);
