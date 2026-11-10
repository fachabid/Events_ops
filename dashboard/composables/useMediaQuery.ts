/** Réagit à une media query (ex. '(min-width: 1024px)'). Faux côté serveur et avant le montage. */
export function useMediaQuery(query: string) {
  const matches = ref(false);
  let mql: MediaQueryList | null = null;
  const update = () => {
    matches.value = !!mql?.matches;
  };

  onMounted(() => {
    mql = window.matchMedia(query);
    update();
    mql.addEventListener('change', update);
  });

  onUnmounted(() => {
    mql?.removeEventListener('change', update);
  });

  return matches;
}
