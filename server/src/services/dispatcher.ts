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
  const requestHeaders: Record<string, string> = {
    'content-type': 'application/json',
    'user-agent': 'EventOps-Webhook-Engine/0.1.0',
    'x-webhook-id': options.eventId,
    'x-webhook-timestamp': timestamp.toString(),
    'x-webhook-signature': signatureData.headerValue,
    ...(options.headers || {}),
  };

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

    // Récupération d'un extrait du corps de réponse (limité à 2000 caractères)
    let responseSnippet: string | undefined;
    try {
      const responseText = await response.body.text();
      responseSnippet = responseText.slice(0, 2000);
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
  }
}
