import { request as undiciRequest, Agent } from 'undici';
import { validateUrlSafety } from './ssrf.js';
import { signWebhookPayload } from './signer.js';
import { config } from '../config.js';

export interface DispatchOptions {
  eventId: string;
  url: string;
  secret: string;
  payload: Record<string, any>;
  headers?: Record<string, string>;
  connectTimeoutMs?: number;
  bodyTimeoutMs?: number;
}

export interface DispatchResult {
  success: boolean;
  statusCode?: number;
  responseHeaders?: Record<string, string>;
  responseSnippet?: string;
  latencyMs: number;
  error?: string;
}

/** En-têtes réservés au moteur : un appelant ne peut ni remplacer la signature ni casser le cadrage HTTP. */
const RESERVED_HEADER = /^(x-webhook-.*|content-type|content-length|transfer-encoding|connection|keep-alive|upgrade|expect|te|trailer|host)$/;

const SNIPPET_MAX_CHARS = 2000;
const SNIPPET_MAX_BYTES = SNIPPET_MAX_CHARS * 4;

/** Lit au plus le début de la réponse : un récepteur ne peut pas saturer la mémoire du moteur. */
async function readSnippet(body: AsyncIterable<Buffer>): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of body) {
    chunks.push(chunk);
    size += chunk.length;
    if (size >= SNIPPET_MAX_BYTES) break; // interrompt aussi le téléchargement
  }
  // PostgreSQL refuse le caractère nul dans une colonne TEXT
  return Buffer.concat(chunks).subarray(0, SNIPPET_MAX_BYTES).toString('utf8').replaceAll('\u0000', '').slice(0, SNIPPET_MAX_CHARS);
}

/**
 * Expédie un webhook de manière sécurisée avec signature HMAC-SHA256,
 * protection anti-SSRF avec socket-level IP binding (anti-DNS Rebinding) et timeouts stricts.
 */
export async function dispatchWebhook(options: DispatchOptions): Promise<DispatchResult> {
  const startTime = performance.now();
  const bodyTimeout = options.bodyTimeoutMs || 10000;
  let customDispatcher: Agent | undefined;

  // 1. Contrôle Anti-SSRF préalable avec épinglage d'adresse IP (Socket-level IP binding)
  if (config.SSRF_PROTECTION_ENABLED) {
    const ssrfCheck = await validateUrlSafety(options.url);
    if (!ssrfCheck.isSafe) {
      return {
        success: false,
        latencyMs: Math.round(performance.now() - startTime),
        error: `SSRF_BLOCKED: ${ssrfCheck.reason}`,
      };
    }

    // Épinglage de la socket sur l'adresse IP préalablement validée (bloque 100% du DNS Rebinding TOCTOU)
    if (ssrfCheck.resolvedIps && ssrfCheck.resolvedIps.length > 0) {
      const safeIp = ssrfCheck.resolvedIps[0];
      const ipFamily = safeIp.includes(':') ? 6 : 4;
      customDispatcher = new Agent({
        connect: {
          // Node peut demander une liste d'adresses (option « all ») ou une seule : on répond dans le bon format
          lookup: (_hostname: string, opts: any, callback: any) => {
            if (opts && opts.all) callback(null, [{ address: safeIp, family: ipFamily }]);
            else callback(null, safeIp, ipFamily);
          },
        },
      });
    }
  }

  // 2. Génération de la signature cryptographique HMAC-SHA256
  const timestamp = Math.floor(Date.now() / 1000);
  const signatureData = signWebhookPayload(options.secret, options.payload, timestamp);
  const rawBody = JSON.stringify(options.payload);

  // 3. Préparation des en-têtes de sécurité et de traçabilité
  const requestHeaders: Record<string, string> = { 'user-agent': 'EventOps-Webhook-Engine/0.1.0' };
  for (const [name, value] of Object.entries(options.headers || {})) {
    const key = name.toLowerCase();
    if (!RESERVED_HEADER.test(key)) requestHeaders[key] = value;
  }
  Object.assign(requestHeaders, {
    'content-type': 'application/json',
    'x-webhook-id': options.eventId,
    'x-webhook-timestamp': timestamp.toString(),
    'x-webhook-signature': signatureData.headerValue,
  });

  try {
    const response = await undiciRequest(options.url, {
      method: 'POST',
      body: rawBody,
      headers: requestHeaders,
      // Aucune redirection suivie : undici.request() n'en suit jamais sans intercepteur dédié (protection SSRF)
      headersTimeout: bodyTimeout,
      bodyTimeout,
      dispatcher: customDispatcher,
      signal: AbortSignal.timeout(bodyTimeout),
    });

    const latencyMs = Math.round(performance.now() - startTime);
    const statusCode = response.statusCode;

    let responseSnippet: string | undefined;
    try {
      responseSnippet = await readSnippet(response.body);
    } catch {
      responseSnippet = '<Impossible de lire le corps de réponse>';
    }

    // Conversion des en-têtes de réponse en objet plat
    const respHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(response.headers)) {
      if (typeof v === 'string') respHeaders[k] = v;
      else if (Array.isArray(v)) respHeaders[k] = v.join(', ');
    }

    const success = statusCode >= 200 && statusCode < 300;

    return {
      success,
      statusCode,
      responseHeaders: respHeaders,
      responseSnippet,
      latencyMs,
    };
  } catch (err: any) {
    const latencyMs = Math.round(performance.now() - startTime);
    return {
      success: false,
      latencyMs,
      error: err.message || 'Erreur réseau inconnue lors de l expédition',
    };
  } finally {
    // L'agent est propre à cet envoi (IP épinglée) : on libère sa connexion
    void customDispatcher?.destroy().catch(() => undefined);
  }
}
