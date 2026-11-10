/**
 * Formats d'affichage communs : dates en heure locale, nombres français, durées.
 *
 * Règles (voir DESIGN.md) :
 *  - même jour : heure seule (14:32:08)
 *  - même année : jour/mois et heure (10/11 14:32:08)
 *  - autre année : date complète (10/11/2025 14:32)
 *  - la date complète, avec fuseau, est toujours disponible au survol (formatFull)
 */

const numberFormat = new Intl.NumberFormat('fr-FR');
const relativeFormat = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });

const toDate = (value?: string | number | Date | null): Date | null => {
  if (value === null || value === undefined || value === '') return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

const pad = (n: number) => String(n).padStart(2, '0');

export function formatDateTime(value?: string | number | Date | null, options: { seconds?: boolean } = {}): string {
  const d = toDate(value);
  if (!d) return '–';
  const now = new Date();
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}${options.seconds === false ? '' : `:${pad(d.getSeconds())}`}`;
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return time;
  const day = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  if (d.getFullYear() === now.getFullYear()) return `${day} ${time}`;
  return `${day}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Date et heure complètes avec fuseau, pour l'attribut title. */
export function formatFull(value?: string | number | Date | null): string {
  const d = toDate(value);
  if (!d) return '';
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZoneName: 'short',
  });
}

/** « il y a 3 min », « dans 2 h » */
export function formatRelative(value?: string | number | Date | null): string {
  const d = toDate(value);
  if (!d) return '–';
  const diffSec = Math.round((d.getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSec);
  if (abs < 45) return diffSec >= 0 ? 'dans un instant' : "à l'instant";
  if (abs < 3600) return relativeFormat.format(Math.round(diffSec / 60), 'minute');
  if (abs < 86400) return relativeFormat.format(Math.round(diffSec / 3600), 'hour');
  return relativeFormat.format(Math.round(diffSec / 86400), 'day');
}

/** Intitulé de jour pour regrouper un planning ou un journal : Aujourd'hui, Demain, Hier, ou date. */
export function formatDayLabel(value?: string | number | Date | null): string {
  const d = toDate(value);
  if (!d) return '';
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((start(d) - start(new Date())) / 86400000);
  const long = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  if (diffDays === 0) return `Aujourd'hui, ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;
  if (diffDays === 1) return `Demain, ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;
  if (diffDays === -1) return `Hier, ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;
  return long.charAt(0).toUpperCase() + long.slice(1);
}

/** Clé de regroupement par jour calendaire local (AAAA-MM-JJ). */
export function dayKey(value?: string | number | Date | null): string {
  const d = toDate(value);
  if (!d) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Heure seule (HH:mm), sans les secondes. */
export function formatClock(value?: string | number | Date | null): string {
  const d = toDate(value);
  return d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '–';
}

export function formatNumber(value?: number | null): string {
  return numberFormat.format(value ?? 0);
}

/** 98,4 % (espace fine insécable avant le signe). `value` est exprimé en pourcentage (98.4). */
export function formatPercent(value?: number | null, maximumFractionDigits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '–';
  const n = new Intl.NumberFormat('fr-FR', { maximumFractionDigits }).format(value);
  return `${n} %`;
}

/** 184 ms sous une seconde, puis 1,2 s */
export function formatDuration(ms?: number | null): string {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return '–';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(ms / 1000)} s`;
}

/** « 1 événement », « 2 événements » */
export function plural(count: number, one: string, many?: string): string {
  const word = Math.abs(count) > 1 ? many ?? `${one}s` : one;
  return `${formatNumber(count)} ${word}`;
}
