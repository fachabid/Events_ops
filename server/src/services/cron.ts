import { Cron } from 'croner';

/**
 * Prochaine échéance d'une expression cron, toujours interprétée en UTC (quel que soit le fuseau du serveur).
 * Retourne null s'il n'y a plus d'échéance ; lève une erreur si l'expression est invalide.
 */
export function nextCronRun(expression: string, from: Date = new Date()): Date | null {
  return new Cron(expression, { timezone: 'UTC' }).nextRun(from);
}
