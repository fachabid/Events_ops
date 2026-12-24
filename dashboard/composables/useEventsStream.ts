export interface LiveAttempt {
  id: string;
  eventId: string;
  eventType: string;
  endpointName: string;
  endpointUrl: string;
  attemptNumber: number;
  status: number | null;
  latencyMs: number;
  error?: string | null;
  eventStatus: string;
  createdAt: string;
}

export interface LiveDlqEvent {
  eventId: string;
  eventType: string;
  endpointName: string;
  attemptsCount: number;
  timestamp: string;
}

export interface LiveCircuitEvent {
  endpointId: string;
  endpointName: string;
  state: 'OPEN' | 'HALF_OPEN' | 'CLOSED';
  consecutiveFailures: number;
  nextProbeAt?: string;
}

/** Un onglet masqué libère sa connexion après ce délai : en HTTP/1.1, le navigateur n'en accorde que 6 par site. */
const HIDDEN_GRACE_MS = 10_000;

export function useEventsStream() {
  const liveAttempts = useState<LiveAttempt[]>('sse_live_attempts', () => []);
  const isConnected = useState<boolean>('sse_connected', () => false);
  const notify = useNotify();
  let eventSource: EventSource | null = null;
  let reconnectTimeout: any = null;

  let hiddenTimeout: any = null;

  const open = () => {
    if (import.meta.server) return;
    if (eventSource) return;

    try {
      const url = '/api/v1/stream';
      eventSource = new EventSource(url, { withCredentials: true });

      eventSource.addEventListener('connected', () => {
        isConnected.value = true;
      });

      eventSource.addEventListener('attempt', (e: MessageEvent) => {
        try {
          const attempt: LiveAttempt = JSON.parse(e.data);
          // Ajout en tête de liste, conservation des 40 plus récents
          liveAttempts.value = [attempt, ...liveAttempts.value.slice(0, 39)];
        } catch (err) {
          console.error('[SSE] Erreur parsing attempt :', err);
        }
      });

      eventSource.addEventListener('dlq', (e: MessageEvent) => {
        try {
          const dlq: LiveDlqEvent = JSON.parse(e.data);
          notify.error(
            'Échec définitif (DLQ)',
            `${dlq.eventType} (${dlq.eventId.slice(0, 8)}) a épuisé ses tentatives vers ${dlq.endpointName}.`,
          );
        } catch (err) {
          console.error('[SSE] Erreur parsing dlq :', err);
        }
      });

      eventSource.addEventListener('circuit', (e: MessageEvent) => {
        try {
          const circuit: LiveCircuitEvent = JSON.parse(e.data);
          notify.warning(
            'Circuit ouvert',
            `${circuit.endpointName} ne reçoit plus d'envois après ${circuit.consecutiveFailures} échecs consécutifs.`,
            { timeout: 10000 },
          );
        } catch (err) {
          console.error('[SSE] Erreur parsing circuit :', err);
        }
      });

      eventSource.addEventListener('circuit_reset', (e: MessageEvent) => {
        try {
          notify.success('Circuit rétabli', 'Les envois reprennent vers cette destination.');
        } catch (err) {
          console.error('[SSE] Erreur parsing circuit_reset :', err);
        }
      });

      eventSource.onerror = () => {
        isConnected.value = false;
        if (eventSource) {
          eventSource.close();
          eventSource = null;
        }
        // Tentative de reconnexion après 5 secondes
        if (!reconnectTimeout) {
          reconnectTimeout = setTimeout(() => {
            reconnectTimeout = null;
            open();
          }, 5000);
        }
      };
    } catch (err) {
      console.error('[SSE] Impossible d initier la connexion SSE :', err);
    }
  };

  const close = () => {
    if (reconnectTimeout) {
      clearTimeout(reconnectTimeout);
      reconnectTimeout = null;
    }
    if (eventSource) {
      eventSource.close();
      eventSource = null;
      isConnected.value = false;
    }
  };

  const onVisibility = () => {
    clearTimeout(hiddenTimeout);
    if (document.hidden) hiddenTimeout = setTimeout(close, HIDDEN_GRACE_MS);
    else open();
  };

  // pagehide : sans fermeture explicite, une page quittée (rechargement, retour arrière) garderait sa connexion ouverte
  const connect = () => {
    if (import.meta.server) return;
    window.addEventListener('pagehide', close);
    window.addEventListener('pageshow', open);
    document.addEventListener('visibilitychange', onVisibility);
    open();
  };

  const disconnect = () => {
    window.removeEventListener('pagehide', close);
    window.removeEventListener('pageshow', open);
    document.removeEventListener('visibilitychange', onVisibility);
    clearTimeout(hiddenTimeout);
    close();
  };

  return {
    liveAttempts,
    isConnected,
    connect,
    disconnect,
  };
}
