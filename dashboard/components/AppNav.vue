<template>
  <div class="flex h-full flex-col bg-surface">
    <div class="px-5 pb-4 pt-5">
      <NuxtLink to="/" class="flex items-center gap-2.5 text-base font-semibold tracking-tight text-ink" @click="$emit('navigate')">
        <AppMark :size="42" />
        EventOps
      </NuxtLink>
    </div>

    <nav aria-label="Navigation principale" class="min-h-0 flex-1 overflow-y-auto pb-4">
      <template v-for="group in NAV_GROUPS" :key="group.label">
        <p class="px-5 pb-1 pt-4 text-xs font-medium text-ink-muted">{{ group.label }}</p>
        <ul>
          <li v-for="item in group.items" :key="item.path">
            <NuxtLink
              :to="item.path"
              class="flex items-center justify-between gap-3 py-1.5 pl-5 pr-4 text-ui transition-colors"
              :class="isActive(item.path)
                ? 'bg-raised font-medium text-ink shadow-[inset_3px_0_0_rgb(var(--accent))]'
                : 'text-ink-muted hover:bg-raised/60 hover:text-ink'"
              :aria-current="isActive(item.path) ? 'page' : undefined"
              @click="$emit('navigate')"
            >
              <span>{{ item.label }}</span>
              <span v-if="countFor(item.path)" class="font-mono text-xs font-medium tabular-nums text-danger">
                {{ countFor(item.path) }}<span class="sr-only"> {{ countLabel(item.path) }}</span>
              </span>
            </NuxtLink>
          </li>
        </ul>
      </template>
    </nav>

    <div class="grid gap-2.5 border-t border-line px-5 py-3 text-xs">
      <p role="status" class="text-ink-muted">
        <StatusDot :tone="isConnected ? 'ok' : 'warn'" :label="isConnected ? 'Flux en direct' : 'Reconnexion…'" plain />
      </p>
      <div class="min-w-0">
        <p class="truncate text-ui text-ink">{{ user?.name || 'Utilisateur' }}</p>
        <p class="text-ink-faint">{{ roleHumanLabel }}</p>
      </div>
      <AppButton variant="ghost" size="sm" class="-ml-2.5 justify-self-start" @click="logout">Se déconnecter</AppButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { NAV_GROUPS } from '~/composables/useNav';

defineEmits<{ (e: 'navigate'): void }>();

const route = useRoute();
const { user, logout, roleHumanLabel } = useAuth();
const { isConnected } = useEventsStream();
const { alerts } = useAlerts();

// Compteurs d'anomalies : échecs définitifs sur Événements, circuits ouverts ou en test sur Destinations
const countFor = (path: string) => (path === '/events' ? alerts.value.dlq : path === '/endpoints' ? alerts.value.circuits : 0);
const countLabel = (path: string) => (path === '/events' ? 'échecs définitifs' : 'circuits ouverts ou en test');

const isActive = (path: string) => (path === '/' ? route.path === '/' : route.path === path || route.path.startsWith(`${path}/`));
</script>
