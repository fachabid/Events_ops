/**
 * Limiteur de tentatives de connexion en mémoire (par adresse IP et e-mail).
 * Au-delà de MAX_FAILURES échecs dans la fenêtre, la connexion est refusée jusqu'à l'expiration de la fenêtre.
 * Suffisant pour une instance unique ; désactivé en environnement de test.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 10;

interface Entry {
  count: number;
  resetAt: number;
}

const failures = new Map<string, Entry>();

const keyOf = (ip: string, email: string) => `${ip}|${email.toLowerCase()}`;

function sweep(now: number): void {
  for (const [key, entry] of failures) if (entry.resetAt <= now) failures.delete(key);
}

export const LoginLimiter = {
  enabled: () => process.env.NODE_ENV !== 'test',

  /** Retourne le nombre de secondes à attendre, ou 0 si la tentative est autorisée. */
  retryAfterSeconds(ip: string, email: string, now: number = Date.now()): number {
    if (!this.enabled()) return 0;
    sweep(now);
    const entry = failures.get(keyOf(ip, email));
    if (!entry || entry.count < MAX_FAILURES) return 0;
    return Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  },

  recordFailure(ip: string, email: string, now: number = Date.now()): void {
    if (!this.enabled()) return;
    const key = keyOf(ip, email);
    const entry = failures.get(key);
    if (!entry || entry.resetAt <= now) failures.set(key, { count: 1, resetAt: now + WINDOW_MS });
    else entry.count += 1;
  },

  recordSuccess(ip: string, email: string): void {
    failures.delete(keyOf(ip, email));
  },

  /** Pour les tests. */
  reset(): void {
    failures.clear();
  },
};
