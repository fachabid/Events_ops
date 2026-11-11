<template>
  <div class="flex h-dvh flex-col overflow-hidden bg-canvas text-ink lg:flex-row">
    <a
      href="#contenu"
      class="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[60] focus:rounded-ui focus:bg-accent focus:px-3 focus:py-1.5 focus:text-ui focus:font-medium focus:text-accent-ink"
    >
      Aller au contenu
    </a>

    <!-- Grand écran : barre latérale fixe -->
    <aside class="hidden w-56 shrink-0 border-r border-line lg:block">
      <AppNav />
    </aside>

    <!-- Petit écran : barre supérieure et tiroir de navigation -->
    <header class="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-surface px-3 lg:hidden">
      <AppButton variant="ghost" icon-only icon="i-heroicons-bars-3" aria-label="Ouvrir le menu" @click="drawerOpen = true" />
      <NuxtLink to="/" class="shrink-0" aria-label="EventOps, accueil"><AppMark :size="34" /></NuxtLink>
      <p class="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{{ titleVisible ? 'EventOps' : currentLabel }}</p>
      <StatusDot :tone="isConnected ? 'ok' : 'warn'" :label="isConnected ? undefined : 'Reconnexion…'" />
    </header>

    <USlideover v-model="drawerOpen" side="left" :ui="drawerUi">
      <div class="flex h-dvh flex-col bg-surface">
        <h2 id="nav-drawer-title" class="sr-only">Menu de navigation</h2>
        <AppNav closable class="!h-auto min-h-0 flex-1" @navigate="drawerOpen = false" />
      </div>
    </USlideover>

    <main id="contenu" ref="mainEl" tabindex="-1" class="min-w-0 flex-1 overflow-y-auto outline-none">
      <div class="mx-auto w-full max-w-[1400px] px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
        <slot />
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { navLabelFor } from '~/composables/useNav';

const route = useRoute();
const { isConnected, connect, disconnect, liveAttempts } = useEventsStream();
const { refresh: refreshAlerts } = useAlerts();

const drawerOpen = ref(false);
useDialogLabel('nav-drawer-title', () => drawerOpen.value);
const mainEl = ref<HTMLElement | null>(null);

// Barre haute (petit écran) : « EventOps » tant que le titre de la page est visible, puis le nom de la page une fois ce titre défilé
const titleVisible = ref(true);
let titleObserver: IntersectionObserver | null = null;
function observeTitle(retry = true) {
  titleObserver?.disconnect();
  const h1 = mainEl.value?.querySelector('h1');
  if (!h1) {
    titleVisible.value = true;
    if (retry) setTimeout(() => observeTitle(false), 300);
    return;
  }
  titleObserver = new IntersectionObserver(([entry]) => (titleVisible.value = entry.isIntersecting), { root: mainEl.value });
  titleObserver.observe(h1);
}

// Le titre de l'onglet suit la page courante (« Événements · EventOps »)
const currentLabel = computed(() => navLabelFor(route.path));
useHead({ title: () => currentLabel.value });

// Après un changement de page, le focus revient au contenu (lecteurs d'écran, navigation clavier)
watch(
  () => route.path,
  () => {
    drawerOpen.value = false;
    nextTick(() => {
      mainEl.value?.focus({ preventScroll: true });
      observeTitle();
    });
  },
);

const drawerUi = {
  background: 'bg-surface',
  ring: 'ring-1 ring-line-strong',
  shadow: 'shadow-none',
  width: 'w-screen max-w-[15rem]',
  overlay: { background: 'bg-canvas/80 dark:bg-canvas/80' },
};

// Les compteurs de la navigation suivent le flux en direct (regroupés), avec un filet de sécurité toutes les 30 s
let alertsTimer: ReturnType<typeof setTimeout> | null = null;
let alertsInterval: ReturnType<typeof setInterval> | null = null;
watch(
  () => liveAttempts.value[0]?.id,
  () => {
    if (alertsTimer) return;
    alertsTimer = setTimeout(() => {
      alertsTimer = null;
      refreshAlerts();
    }, 1000);
  },
);

onMounted(() => {
  connect();
  observeTitle();
  refreshAlerts();
  alertsInterval = setInterval(refreshAlerts, 30000);
});

onUnmounted(() => {
  disconnect();
  titleObserver?.disconnect();
  if (alertsTimer) clearTimeout(alertsTimer);
  if (alertsInterval) clearInterval(alertsInterval);
});
</script>
