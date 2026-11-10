/**
 * Vocabulaire des états : libellé, couleur et explication, définis une seule fois.
 *
 * Règle : un état normal (livré, actif, circuit fermé) reste discret ; un état à surveiller
 * (réessai, circuit en test) ou en échec (DLQ, circuit ouvert) prend la couleur.
 */

export type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'idle' | 'failed';

export interface StatusInfo {
  label: string;
  tone: Tone;
  description: string;
}

const EVENT_STATUS: Record<string, StatusInfo> = {
  DELIVERED: { label: 'Livré', tone: 'ok', description: 'Le serveur cible a répondu avec un code HTTP 2xx.' },
  PENDING: { label: 'En attente', tone: 'warn', description: 'En attente d’envoi ou de réessai : un nouvel essai est programmé.' },
  PROCESSING: { label: 'Envoi en cours', tone: 'info', description: 'Une tentative d’envoi est en cours.' },
  DEAD_LETTER: { label: 'Échec définitif', tone: 'danger', description: 'Toutes les tentatives ont échoué. L’événement est dans la file DLQ et peut être rejoué.' },
  FAILED: { label: 'Échec', tone: 'failed', description: 'Livraison impossible ou annulée.' },
};

const CIRCUIT_STATE: Record<string, StatusInfo> = {
  CLOSED: { label: 'Circuit fermé', tone: 'ok', description: 'Trafic normal : les webhooks sont envoyés dès leur réception.' },
  HALF_OPEN: { label: 'Circuit en test', tone: 'warn', description: 'Après un temps de repos, une requête sonde est envoyée. Si elle réussit, le circuit se referme.' },
  OPEN: { label: 'Circuit ouvert', tone: 'danger', description: 'Les envois sont suspendus après des échecs consécutifs, pour laisser le serveur récepteur se rétablir.' },
};

export const eventStatusInfo = (status: string): StatusInfo =>
  EVENT_STATUS[status] ?? { label: status || 'Inconnu', tone: 'idle', description: '' };

export const circuitStateInfo = (state: string): StatusInfo =>
  CIRCUIT_STATE[state] ?? { label: state || 'Inconnu', tone: 'idle', description: '' };

/** Classe de couleur de texte pour un code de réponse HTTP (null = erreur réseau). */
export const httpTone = (status?: number | null): Tone => {
  if (!status) return 'danger';
  if (status >= 200 && status < 300) return 'ok';
  if (status >= 400 && status < 500) return 'warn';
  if (status >= 500) return 'danger';
  return 'idle';
};

export const toneTextClass = (tone: Tone): string => {
  switch (tone) {
    case 'ok':
      return 'text-ok';
    case 'warn':
      return 'text-warn';
    case 'danger':
    case 'failed':
      return 'text-danger';
    case 'info':
      return 'text-accent';
    default:
      return 'text-ink-muted';
  }
};
