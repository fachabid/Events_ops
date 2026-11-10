/**
 * Notifications : un seul point d'entrée pour tous les messages (réussite, erreur, avertissement, information).
 * L'apparence suit l'identité visuelle : fond de surface, filet de couleur à gauche, couleur réservée à l'état.
 */

type Level = 'success' | 'error' | 'warning' | 'info';

const LEVELS: Record<Level, { icon: string; iconClass: string; border: string; timeout: number }> = {
  success: { icon: 'i-heroicons-check-circle', iconClass: 'text-ok', border: 'border-ok', timeout: 4000 },
  error: { icon: 'i-heroicons-exclamation-circle', iconClass: 'text-danger', border: 'border-danger', timeout: 8000 },
  warning: { icon: 'i-heroicons-exclamation-triangle', iconClass: 'text-warn', border: 'border-warn', timeout: 8000 },
  info: { icon: 'i-heroicons-information-circle', iconClass: 'text-accent', border: 'border-accent', timeout: 5000 },
};

export interface NotifyOptions {
  timeout?: number;
}

/** Extrait un message lisible d'une erreur de requête (contrat d'erreur de l'API : error.message). */
export function errorMessage(err: any, fallback = 'Une erreur est survenue.'): string {
  return err?.data?.error?.message || err?.data?.message || err?.statusMessage || fallback;
}

export function useNotify() {
  const toast = useToast();

  const push = (level: Level, title: string, description?: string, options: NotifyOptions = {}) => {
    const cfg = LEVELS[level];
    toast.add({
      title,
      description,
      icon: cfg.icon,
      timeout: options.timeout ?? cfg.timeout,
      ui: {
        background: `bg-raised border-l-2 ${cfg.border}`,
        ring: 'ring-1 ring-line-strong',
        rounded: 'rounded-ui',
        shadow: 'shadow-none',
        title: 'text-sm font-medium text-ink',
        description: 'mt-0.5 text-xs leading-5 text-ink-muted',
        icon: { base: 'flex-shrink-0 w-5 h-5', color: cfg.iconClass },
        progress: { base: 'absolute bottom-0 end-0 start-0 h-0.5', background: 'bg-line-strong' },
        closeButton: { base: 'text-ink-muted hover:text-ink' },
      } as any,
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
