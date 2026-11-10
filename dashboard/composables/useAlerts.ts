/**
 * Anomalies à signaler dans la navigation : échecs définitifs (DLQ) et circuits ouverts ou en test.
 * Valeurs issues de /api/v1/stats/overview, partagées par tous les écrans et actualisées avec le flux en direct.
 */
export function useAlerts() {
  const { apiFetch } = useApi();
  const state = useState('nav_alerts', () => ({ dlq: 0, circuits: 0, loaded: false }));

  const refresh = async () => {
    try {
      const res = await apiFetch<any>('/api/v1/stats/overview');
      const stats = res.stats || res;
      state.value = { dlq: stats.dlq_events ?? 0, circuits: stats.tripped_circuits ?? 0, loaded: true };
    } catch {
      // On garde les derniers compteurs connus : la navigation ne doit pas clignoter ni disparaître
    }
  };

  return { alerts: state, refresh };
}
