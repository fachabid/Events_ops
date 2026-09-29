<template>
  <div class="flex h-screen overflow-hidden bg-[#0b0f19]">
    <!-- Barre Latérale (Sidebar) Haute Densité -->
    <aside class="w-64 border-r border-slate-800 bg-[#111827] flex flex-col flex-shrink-0">
      <!-- En-tête de la marque -->
      <div class="p-5 border-b border-slate-800/80 flex items-center justify-between">
        <NuxtLink to="/" class="flex items-center gap-3 group">
          <div class="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700 p-[1px] shadow-sm flex items-center justify-center text-teal-400 group-hover:border-teal-500/50 transition">
            <UIcon name="i-heroicons-arrow-path-rounded-square" class="w-5 h-5 text-teal-400" />
          </div>
          <div>
            <div class="font-bold text-base tracking-tight text-white flex items-center gap-2">
              EventOps
              <span class="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">v0.1</span>
            </div>
            <div class="text-xs text-slate-400">Webhook Reliability Engine</div>
          </div>
        </NuxtLink>
      </div>

      <!-- Statut de synchronisation temps réel SSE -->
      <div class="px-5 py-2.5 border-b border-slate-800 bg-slate-900/40">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="relative flex h-2 w-2">
              <span
                v-if="isConnected"
                class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60"
              ></span>
              <span
                class="relative inline-flex rounded-full h-2 w-2"
                :class="isConnected ? 'bg-emerald-400' : 'bg-amber-400'"
              ></span>
            </span>
            <span class="text-xs font-medium" :class="isConnected ? 'text-slate-300' : 'text-amber-300'">
              {{ isConnected ? 'Télémétrie en direct' : 'Reconnexion en cours...' }}
            </span>
          </div>
          <span class="text-xs font-mono text-slate-400">SSE</span>
        </div>
      </div>

      <!-- Liens de navigation -->
      <nav class="flex-1 p-3 space-y-1 overflow-y-auto">
        <NuxtLink
          v-for="item in navItems"
          :key="item.path"
          :to="item.path"
          class="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-all group"
          :class="[
            $route.path === item.path || ($route.path.startsWith(item.path) && item.path !== '/')
              ? 'bg-slate-800/90 text-white font-semibold border border-slate-700 shadow-sm'
              : 'text-slate-300 hover:text-white hover:bg-slate-800/50'
          ]"
        >
          <UIcon
            :name="item.icon"
            class="w-4 h-4 transition"
            :class="[
              $route.path === item.path || ($route.path.startsWith(item.path) && item.path !== '/')
                ? 'text-teal-400'
                : 'text-slate-400 group-hover:text-slate-200'
            ]"
          />
          <span class="flex-1">{{ item.label }}</span>
        </NuxtLink>
      </nav>

      <!-- Carte utilisateur connecté & Déconnexion -->
      <div class="p-3 border-t border-slate-800 bg-[#0d131f]">
        <div class="flex items-center gap-3 p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
          <div class="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-200 border border-slate-700">
            {{ user?.name ? user.name.charAt(0).toUpperCase() : 'A' }}
          </div>
          <div class="flex-1 min-w-0">
            <div class="text-xs font-semibold text-white truncate">{{ user?.name || 'Administrateur' }}</div>
            <div class="text-xs text-slate-400 truncate">{{ user?.email || 'admin@eventops.internal' }}</div>
          </div>
          <UButton
            icon="i-heroicons-arrow-right-on-rectangle"
            color="gray"
            variant="ghost"
            size="xs"
            class="text-slate-400 hover:text-rose-400"
            title="Se déconnecter"
            @click="handleLogout"
          />
        </div>
      </div>
    </aside>

    <!-- Zone de Contenu Principal -->
    <main class="flex-1 flex flex-col min-w-0 overflow-y-auto">
      <header class="h-14 border-b border-slate-800 px-8 flex items-center justify-between bg-[#111827]/70 backdrop-blur sticky top-0 z-20">
        <div class="flex items-center gap-2 text-xs">
          <span class="font-medium text-slate-400">EventOps</span>
          <span class="text-slate-600">/</span>
          <span class="text-white font-medium">{{ currentBreadcrumb }}</span>
        </div>
        <div class="flex items-center gap-3">
          <NuxtLink
            to="/events"
            class="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white font-mono bg-slate-900/60 px-3 py-1.5 rounded-lg border border-slate-800 hover:border-slate-700 transition"
          >
            <UIcon name="i-heroicons-command-line" class="w-4 h-4 text-teal-400" />
            <span>POST /api/v1/events</span>
          </NuxtLink>
        </div>
      </header>

      <div class="p-8 max-w-7xl w-full mx-auto">
        <slot />
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
const route = useRoute();
const { user, logout } = useAuth();
const { isConnected, connect, disconnect } = useEventsStream();

onMounted(() => {
  connect();
});

onUnmounted(() => {
  disconnect();
});

const navItems = [
  { label: "Vue d'ensemble", path: '/', icon: 'i-heroicons-squares-2x2' },
  { label: 'Explorateur d\'Événements', path: '/events', icon: 'i-heroicons-queue-list' },
  { label: 'Endpoints & Circuits', path: '/endpoints', icon: 'i-heroicons-bolt' },
  { label: 'Tâches Cron (Schedules)', path: '/schedules', icon: 'i-heroicons-clock' },
  { label: 'Clés d\'API', path: '/api-keys', icon: 'i-heroicons-key' },
  { label: 'Utilisateurs & Équipe', path: '/users', icon: 'i-heroicons-user-group' },
  { label: 'Piste d\'Audit', path: '/audit', icon: 'i-heroicons-shield-check' },
];

const currentBreadcrumb = computed(() => {
  const current = navItems.find((i) => i.path === route.path || (route.path.startsWith(i.path) && i.path !== '/'));
  return current ? current.label : 'Console';
});

const handleLogout = async () => {
  await logout();
};
</script>
