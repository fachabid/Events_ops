/** File des notifications affichées par AppToasts. */
export interface Toast {
  id: number;
  title: string;
  description?: string;
  icon: string;
  iconClass: string;
  border: string;
  urgent: boolean;
  timeout: number;
}

const MAX_VISIBLE = 5;
let nextId = 0;

export function useToasts() {
  const toasts = useState<Toast[]>('toasts', () => []);
  return {
    toasts,
    add: (toast: Omit<Toast, 'id'>) => {
      toasts.value = [...toasts.value, { ...toast, id: ++nextId }].slice(-MAX_VISIBLE);
    },
    remove: (id: number) => {
      toasts.value = toasts.value.filter((t) => t.id !== id);
    },
  };
}
