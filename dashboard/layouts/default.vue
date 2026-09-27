<template>
  <div class="flex h-screen overflow-hidden bg-[#090d16]">
    <!-- Barre Latérale (Sidebar) Haute Densité -->
    <aside class="w-64 border-r border-slate-800/80 bg-[#0d121f] flex flex-col flex-shrink-0">
      <!-- En-tête de la marque -->
      <div class="p-5 border-b border-slate-800/80 flex items-center justify-between">
        <NuxtLink to="/" class="flex items-center gap-3 group">
          <div class="w-9 h-9 rounded-lg bg-gradient-to-tr from-emerald-600 to-teal-400 p-[1px] shadow-lg shadow-emerald-500/20 group-hover:shadow-emerald-500/40 transition">
            <div class="w-full h-full bg-[#090d16] rounded-[7px] flex items-center justify-center">
              <UIcon name="i-heroicons-bolt" class="w-5 h-5 text-emerald-400" />
            </div>
          </div>
          <div>
            <div class="font-bold text-base tracking-tight text-white flex items-center gap-1.5">
              EventOps
              <span class="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">v0.1</span>
            </div>
            <div class="text-[11px] text-slate-400">Webhook Reliability</div>
          </div>
        </NuxtLink>
      </div>

      <!-- Statut de synchronisation temps réel SSE -->
      <div class="px-5 py-3 border-b border-slate-800/60 bg-slate-900/30">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="relative flex h-2.5 w-2.5">
              <span
                v-if="isConnected"
                class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"
              ></span>
              <span
                class="relative inline-flex rounded-full h-2.5 w-2.5"
                :class="isConnected ? 'bg-emerald-500' : 'bg-amber-500'"
              ></span>
            </span>
            <span class="text-xs font-mono font-medium" :class="isConnected ? 'text-emerald-400' : 'text-amber-400'">
              {{ isConnected ? 'SSE LIVE STREAM' : 'RECONNEXION...' }}
            </span>
          </div>
          <span class="text-[11px] text-slate-500 font-mono">SKIP LOCKED</span>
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
              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
          ]"
        >
          <UIcon
            :name="item.icon"
            class="w-4 h-4 transition"
            :class="[
              $route.path === item.path || ($route.path.startsWith(item.path) && item.path !== '/')
                ? 'text-emerald-400'
                : 'text-slate-500 group-hover:text-slate-300'
            ]"
          />
          <span class="flex-1">{{ item.label }}</span>
          <span
            v-if="item.badge"
            class="text-[10px] font-mono px-1.5 py-0.5 rounded"
            :class="item.badgeClass || 'bg-slate-800 text-slate-400'"
          >
            {{ item.badge }}
          </span>
        </NuxtLink>
      </nav>

      <!-- Carte utilisateur connecté & Déconnexion -->
      <div class="p-3 border-t border-slate-800/80 bg-[#090d16]/40">
        <div class="flex items-center gap-3 p-2 rounded-lg bg-slate-900/50 border border-slate-800">
          <div class="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-300 border border-slate-700">
            {{ user?.name ? user.name.charAt(0).toUpperCase() : 'A' }}
          </div>
          <div class="flex-1 min-w-0">
            <div class="text-xs font-semibold text-slate-200 truncate">{{ user?.name || 'Administrateur' }}</div>
            <div class="text-[11px] text-slate-500 truncate font-mono">{{ user?.email || 'admin@eventops.internal' }}</div>
          </div>
          <UButton
            icon="i-heroicons-arrow-right-on-rectangle"
            color="gray"
            variant="ghost"
            size="xs"
            title="Se déconnecter"
            @click="handleLogout"
          />
        </div>
      </div>
    </aside>

    <!-- Zone de Contenu Principal -->
    <main class="flex-1 flex flex-col min-w-0 overflow-y-auto">
      <header class="h-14 border-b border-slate-800/80 px-8 flex items-center justify-between bg-[#0d121f]/50 backdrop-blur sticky top-0 z-20">
        <div class="flex items-center gap-2 text-xs text-slate-400">
          <span class="font-medium text-slate-200">EventOps Console</span>
          <span>/</span>
          <span class="text-emerald-400 font-mono">{{ currentBreadcrumb }}</span>
        </div>
        <div class="flex items-center gap-3">
          <NuxtLink
            to="/events"
            class="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 font-mono transition"
          >
            <UIcon name="i-heroicons-command-line" class="w-4 h-4 text-emerald-500" />
            <span>API Docs: /api/v1/events</span>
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
  return current ? current.label : 'Dashboard';
});

const handleLogout = async () => {
  await logout();
};
</script>
