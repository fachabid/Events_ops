/**
 * Synchronise des filtres avec l'URL : l'adresse reflète l'état de la recherche, et inversement.
 *
 *  - lecture au montage (liens profonds : /events?status=DEAD_LETTER)
 *  - écriture à chaque changement (router.replace : pas d'entrée d'historique par frappe)
 *  - relecture quand l'URL change de l'extérieur (précédent/suivant, lien de la navigation)
 *
 * Seules les valeurs différentes de leur valeur par défaut figurent dans l'URL.
 * Les paramètres qui ne font pas partie des filtres (ex. `id`) sont préservés.
 */
export function useUrlState<T extends Record<string, string>>(defaults: T, onExternalChange?: () => void) {
  const route = useRoute();
  const router = useRouter();
  const keys = Object.keys(defaults) as Array<keyof T & string>;
  const state = reactive({ ...defaults }) as T;

  const readFromRoute = () => {
    for (const key of keys) {
      const value = route.query[key];
      (state as Record<string, string>)[key] = typeof value === 'string' ? value : defaults[key];
    }
  };

  const serialize = (source: Record<string, string>) => keys.map((k) => `${k}=${source[k] ?? ''}`).join('&');

  let lastWritten = '';

  const write = () => {
    const query: Record<string, any> = { ...route.query };
    for (const key of keys) {
      const value = state[key];
      if (value && value !== defaults[key]) query[key] = value;
      else delete query[key];
    }
    lastWritten = serialize(state as Record<string, string>);
    router.replace({ query });
  };

  readFromRoute();
  lastWritten = serialize(state as Record<string, string>);

  watch(
    () => keys.map((k) => route.query[k]),
    () => {
      const fromRoute: Record<string, string> = {};
      for (const key of keys) {
        const value = route.query[key];
        fromRoute[key] = typeof value === 'string' ? value : defaults[key];
      }
      // Ignore l'écho d'une écriture faite par ce composable
      if (serialize(fromRoute) === lastWritten) return;
      readFromRoute();
      lastWritten = serialize(state as Record<string, string>);
      onExternalChange?.();
    },
  );

  const reset = () => {
    for (const key of keys) (state as Record<string, string>)[key] = defaults[key];
  };

  return { state, write, reset, readFromRoute };
}
