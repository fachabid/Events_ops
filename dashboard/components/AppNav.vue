<template>
  <div class="flex h-full flex-col bg-surface">
    <div class="flex items-center justify-between gap-2 px-5 pb-4 pt-5">
      <NuxtLink to="/" class="flex items-center gap-2.5 text-base font-semibold tracking-tight text-ink" @click="$emit('navigate')">
        <AppMark :size="42" />
        EventOps
      </NuxtLink>
      <AppButton v-if="closable" variant="ghost" icon-only icon="i-heroicons-x-mark" aria-label="Fermer le menu" class="-mr-2" @click="$emit('navigate')" />
    </div>

    <nav aria-label="Navigation principale" class="min-h-0 flex-1 overflow-y-auto pb-4">
      <section
        v-for="(group, gi) in NAV_GROUPS"
        :key="group.label"
        :aria-labelledby="`nav-group-${gi}`"
        :class="gi > 0 ? 'mt-3 border-t border-line pt-3' : ''"
      >
        <!-- Étiquette de groupe : majuscules, petite, non interactive (jamais confondue avec une entrée) -->
        <h2 :id="`nav-group-${gi}`" class="px-5 pb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">{{ group.label }}</h2>
        <ul class="grid gap-0.5 px-3">
          <li v-for="item in group.items" :key="item.path">
            <NuxtLink
              :to="item.path"
              class="flex items-center gap-2.5 rounded-ui px-2.5 py-1.5 text-ui transition-colors [@media(pointer:coarse)]:py-2.5"
              :class="isActive(item.path) ? 'bg-raised font-medium text-ink' : 'text-ink-muted hover:bg-raised/60 hover:text-ink'"
              :aria-current="isActive(item.path) ? 'page' : undefined"
              @click="$emit('navigate')"
            >
              <UIcon :name="item.icon" class="h-4 w-4 shrink-0" :class="isActive(item.path) ? 'text-accent' : 'text-ink-faint'" aria-hidden="true" />
              <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
              <span v-if="countFor(item.path)" class="rounded-ui bg-danger/15 px-1.5 font-mono text-xs font-medium tabular-nums text-danger">
                {{ countFor(item.path) }}<span class="sr-only"> {{ countLabel(item.path) }}</span>
              </span>
            </NuxtLink>
          </li>
        </ul>
      </section>
    </nav>

    <div class="border-t border-line px-3 py-3">
      <p role="status" class="px-2.5 pb-2.5 text-xs text-ink-muted">
        <StatusDot :tone="isConnected ? 'ok' : 'warn'" :label="isConnected ? 'Flux en direct' : 'Reconnexion…'" plain />
      </p>
      <div class="flex items-center gap-2.5 rounded-ui border border-line bg-canvas/40 p-2">
        <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-ui bg-raised text-xs font-semibold uppercase text-ink" aria-hidden="true">{{ initials }}</span>
        <div class="min-w-0 flex-1">
          <p class="truncate text-ui font-medium leading-tight text-ink">{{ user?.name || 'Utilisateur' }}</p>
          <p class="truncate text-xs leading-tight text-ink-faint">{{ roleHumanLabel }}</p>
        </div>
        <AppButton variant="ghost" size="sm" icon-only icon="i-heroicons-arrow-right-start-on-rectangle" aria-label="Se déconnecter" title="Se déconnecter" @click="logout" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { NAV_GROUPS } from '~/composables/useNav';

defineEmits<{ (e: 'navigate'): void }>();
/** Dans le tiroir mobile : affiche le bouton de fermeture dans l'en-tête */
defineProps<{ closable?: boolean }>();

const route = useRoute();
const { user, logout, roleHumanLabel } = useAuth();
const { isConnected } = useEventsStream();
const { alerts } = useAlerts();

// Compteurs d'anomalies : échecs définitifs sur Événements, circuits ouverts ou en test sur Destinations
const countFor = (path: string) => (path === '/events' ? alerts.value.dlq : path === '/endpoints' ? alerts.value.circuits : 0);
const countLabel = (path: string) => (path === '/events' ? 'échecs définitifs' : 'circuits ouverts ou en test');

const initials = computed(() => (user.value?.name || 'U').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join(''));

const isActive = (path: string) => (path === '/' ? route.path === '/' : route.path === path || route.path.startsWith(`${path}/`));
</script>
