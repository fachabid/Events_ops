export interface RetryOptions {
  initialDelayMs?: number;   // Délai initial (défaut : 1 000 ms)
  maxDelayMs?: number;       // Plafond maximal de backoff (défaut : 3 600 000 ms = 1h)
  backoffFactor?: number;    // Multiplicateur exponentiel (défaut : 2)
  jitterFactor?: number;     // Facteur de dispersion aléatoire (défaut : 0.25 pour ±25%)
}

const DEFAULT_OPTIONS: Required<RetryOptions> = {
  initialDelayMs: 1000,
  maxDelayMs: 3600000,
  backoffFactor: 2,
  jitterFactor: 0.25,
};

/**
 * Calcule le délai de réessai suivant en millisecondes en appliquant
 * un backoff exponentiel avec dispersion aléatoire (jitter).
 * 
 * Formule :
 * delay = min(maxDelay, (initialDelay * factor^(attempt - 1)) + jitter)
 */
export function calculateNextRetryDelay(
  attemptNumber: number,
  options: RetryOptions = {}
): number {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const safeAttempt = Math.max(1, attemptNumber);

  // Calcul du délai exponentiel de base
  const baseDelay = opts.initialDelayMs * Math.pow(opts.backoffFactor, safeAttempt - 1);

  // Calcul du jitter aléatoire (dispersion) pour éviter le "thundering herd"
  // Jitter varie entre 0 et (baseDelay * jitterFactor)
  const jitter = Math.random() * opts.jitterFactor * baseDelay;

  // Application du plafond maximal
  const finalDelay = Math.min(opts.maxDelayMs, Math.round(baseDelay + jitter));

  return finalDelay;
}

/**
 * Calcule la date (Date) de la prochaine tentative.
 */
export function calculateNextRetryDate(
  attemptNumber: number,
  options: RetryOptions = {}
): Date {
  const delayMs = calculateNextRetryDelay(attemptNumber, options);
  return new Date(Date.now() + delayMs);
}

/**
 * Détermine si un code de statut HTTP correspond à une erreur temporaire (réessayable).
 * 
 * Règles :
 * - 2xx : Succès (non réessayable, c'est livré)
 * - 408 (Request Timeout) & 429 (Too Many Requests) : Réessayable
 * - Autres 4xx (400, 401, 403, 404, 405, 410, 422) : Échec définitif (NON réessayable, abandon immédiat)
 * - 5xx (500, 502, 503, 504) : Erreurs serveur temporaires -> Réessayable
 */
export function isRetryableHttpStatus(statusCode?: number): boolean {
  if (!statusCode) return true; // Si pas de statut (ex: coupure réseau), on réessaie

  // Succès
  if (statusCode >= 200 && statusCode < 300) {
    return false;
  }

  // 408 (Timeout) et 429 (Rate Limit) sont expressément temporaires
  if (statusCode === 408 || statusCode === 429) {
    return true;
  }

  // Les autres erreurs 4xx indiquent un problème client ou une URL introuvable
  if (statusCode >= 400 && statusCode < 500) {
    return false;
  }

  // Erreurs serveur 5xx
  if (statusCode >= 500 && statusCode < 600) {
    return true;
  }

  return false;
}

/**
 * Détermine si une erreur réseau (Node.js / Undici) est temporaire.
 */
export function isRetryableNetworkError(error: any): boolean {
  if (!error) return false;

  const retryableCodes = [
    'ECONNRESET',
    'ECONNREFUSED',
    'ETIMEDOUT',
    'EHOSTUNREACH',
    'ENETUNREACH',
    'UND_ERR_CONNECT_TIMEOUT',
    'UND_ERR_SOCKET',
    'UND_ERR_HEADERS_TIMEOUT',
    'UND_ERR_BODY_TIMEOUT',
  ];

  if (error.code && retryableCodes.includes(error.code)) {
    return true;
  }

  const message = error.message?.toLowerCase() || '';
  if (
    message.includes('timeout') ||
    message.includes('socket hang up') ||
    message.includes('network error') ||
    message.includes('connection refused')
  ) {
    return true;
  }

  return false;
}
