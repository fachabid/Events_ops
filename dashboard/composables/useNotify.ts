/**
 * Notifications : un seul point d'entrée pour tous les messages (réussite, erreur, avertissement, information).
 * L'apparence suit l'identité visuelle : fond de surface, filet de couleur à gauche, couleur réservée à l'état.
 */

type Level = 'success' | 'error' | 'warning' | 'info';

const LEVELS: Record<Level, { icon: string; iconClass: string; border: string; timeout: number }> = {
  success: { icon: 'heroicons:check-circle', iconClass: 'text-ok', border: 'border-l-ok', timeout: 4000 },
  error: { icon: 'heroicons:exclamation-circle', iconClass: 'text-danger', border: 'border-l-danger', timeout: 8000 },
  warning: { icon: 'heroicons:exclamation-triangle', iconClass: 'text-warn', border: 'border-l-warn', timeout: 8000 },
  info: { icon: 'heroicons:information-circle', iconClass: 'text-accent', border: 'border-l-accent', timeout: 5000 },
};

export interface NotifyOptions {
  timeout?: number;
}

/** Extrait un message lisible d'une erreur de requête (contrat d'erreur de l'API : error.message). */
export function errorMessage(err: any, fallback = 'Une erreur est survenue.'): string {
  return err?.data?.error?.message || err?.data?.message || err?.statusMessage || fallback;
}

export function useNotify() {
  const { add } = useToasts();

  const push = (level: Level, title: string, description?: string, options: NotifyOptions = {}) => {
    const cfg = LEVELS[level];
    add({
      title,
      description,
      icon: cfg.icon,
      iconClass: cfg.iconClass,
      border: cfg.border,
      urgent: level === 'error',
      timeout: options.timeout ?? cfg.timeout,
    });
  };

  return {
    success: (title: string, description?: string, options?: NotifyOptions) => push('success', title, description, options),
    error: (title: string, description?: string, options?: NotifyOptions) => push('error', title, description, options),
    warning: (title: string, description?: string, options?: NotifyOptions) => push('warning', title, description, options),
    info: (title: string, description?: string, options?: NotifyOptions) => push('info', title, description, options),
    /** Raccourci : erreur de requête avec son message. */
    fail: (title: string, err: any, fallback?: string) => push('error', title, errorMessage(err, fallback)),
  };
}
