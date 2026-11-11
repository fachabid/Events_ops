// Vérification de la signature EventOps côté récepteur (Node.js 18+, aucune dépendance).
// En-tête reçu : X-Webhook-Signature: t=1731024000,v1=<hex>  (HMAC-SHA256 de « t.corps_brut » avec le secret de la destination)
import crypto from 'node:crypto';

export function verifyEventOpsSignature(rawBody, header, secret, toleranceSeconds = 300) {
  const parts = Object.fromEntries(String(header || '').split(',').map((p) => p.trim().split('=')));
  const t = Number(parts.t);
  if (!t || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - t) > toleranceSeconds) return false; // message trop ancien : rejeu possible
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(parts.v1);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Exemple avec Express : il faut le corps BRUT, avant tout parsing JSON.
//   app.post('/webhooks/eventops', express.raw({ type: 'application/json' }), (req, res) => {
//     const ok = verifyEventOpsSignature(req.body.toString('utf8'), req.get('X-Webhook-Signature'), process.env.EVENTOPS_SECRET);
//     if (!ok) return res.status(401).end();
//     const event = JSON.parse(req.body.toString('utf8'));
//     res.status(200).end(); // répondez vite (2xx) : tout autre code déclenche un réessai
//   });
