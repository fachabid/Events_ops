<template>
  <div class="flex h-screen overflow-hidden bg-[#08090d] text-[#f0f6fc]">
    <!-- Barre Latérale (Sidebar) - Console SRE Haute Densité -->
    <aside class="w-60 border-r border-[#21262d] bg-[#0d1117] flex flex-col flex-shrink-0 select-none">
      <!-- En-tête de marque -->
      <div class="h-13 px-4 border-b border-[#21262d] flex items-center justify-between">
        <NuxtLink to="/" class="flex items-center gap-2.5 group">
          <div class="w-6 h-6 rounded bg-[#161b22] border border-[#30363d] flex items-center justify-center text-emerald-400 group-hover:border-emerald-500/50 transition">
            <UIcon name="i-heroicons-bolt" class="w-3.5 h-3.5" />
          </div>
          <div class="flex items-baseline gap-1.5">
            <span class="font-semibold text-sm tracking-tight text-[#f0f6fc]">EventOps</span>
            <span class="text-[10px] font-mono text-[#8b949e]">v0.1.0</span>
          </div>
        </NuxtLink>
        <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#161b22] text-[#8b949e] border border-[#21262d]">OPS</span>
      </div>

      <!-- Indicateur de Télémétrie SSE Temps Réel -->
      <div class="px-4 py-2 border-b border-[#21262d] bg-[#08090d]/60 flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span class="relative flex h-2 w-2">
            <span
              v-if="isConnected"
              class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"
            ></span>
            <span
              class="relative inline-flex rounded-full h-2 w-2"
              :class="isConnected ? 'bg-emerald-400' : 'bg-amber-400'"
            ></span>
          </span>
          <span class="text-[11px] font-sans font-medium tracking-tight" :class="isConnected ? 'text-[#8b949e]' : 'text-amber-400'">
            {{ isConnected ? 'Télémétrie en direct' : 'Reconnexion...' }}
          </span>
        </div>
        <span class="text-[10px] font-mono text-[#6e7681]">SSE</span>
      </div>

      <!-- Navigation d'Ingénierie -->
      <nav class="flex-1 p-2 space-y-0.5 overflow-y-auto">
        <div class="px-2 pt-2 pb-1 text-[10px] font-mono uppercase tracking-wider text-[#6e7681]">Modules d'exploitation</div>
        <NuxtLink
          v-for="item in navItems"
          :key="item.path"
          :to="item.path"
          class="flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors"
          :class="[
            $route.path === item.path || ($route.path.startsWith(item.path) && item.path !== '/')
              ? 'bg-[#161b22] text-white font-semibold border border-[#30363d]'
              : 'text-[#8b949e] hover:text-[#f0f6fc] hover:bg-[#161b22]/50'
          ]"
        >
          <UIcon
            :name="item.icon"
            class="w-4 h-4 flex-shrink-0"
            :class="[
              $route.path === item.path || ($route.path.startsWith(item.path) && item.path !== '/')
                ? 'text-emerald-400'
                : 'text-[#6e7681]'
            ]"
          />
          <span class="truncate">{{ item.label }}</span>
        </NuxtLink>
      </nav>

      <!-- Section Utilisateur & Audit Session -->
      <div class="p-2 border-t border-[#21262d] bg-[#090b0e]">
        <div class="flex items-center justify-between p-2 rounded bg-[#0d1117] border border-[#21262d]">
          <div class="flex items-center gap-2 min-w-0">
            <div class="w-6 h-6 rounded bg-[#161b22] border border-[#30363d] flex items-center justify-center text-[10px] font-mono font-bold text-emerald-400 flex-shrink-0">
              {{ user?.name ? user.name.charAt(0).toUpperCase() : 'A' }}
            </div>
            <div class="min-w-0">
              <div class="text-[11px] font-medium text-[#f0f6fc] truncate leading-tight">{{ user?.name || 'Admin' }}</div>
              <div class="text-[10px] font-sans text-[#6e7681] truncate leading-tight">{{ roleHumanLabel }}</div>
            </div>
          </div>
          <button
            type="button"
            @click="handleLogout"
            class="p-1 rounded text-[#8b949e] hover:text-rose-400 hover:bg-[#161b22] transition cursor-pointer"
            title="Terminer la session"
          >
            <UIcon name="i-heroicons-arrow-right-on-rectangle" class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>

    <!-- Zone de Contenu Principal -->
    <main class="flex-1 flex flex-col min-w-0 overflow-y-auto bg-[#08090d]">
      <!-- Barre d'état supérieure (Top Header) -->
      <header class="h-12 border-b border-[#21262d] px-6 flex items-center justify-between bg-[#0d1117]/80 backdrop-blur-md sticky top-0 z-20">
        <div class="flex items-center gap-2 text-xs">
          <span class="font-mono text-[11px] text-[#6e7681]">eventops</span>
          <span class="text-[#30363d] font-mono">/</span>
          <span class="text-[#f0f6fc] font-medium">{{ currentBreadcrumb }}</span>
        </div>

        <div class="flex items-center gap-3">
          <NuxtLink
            to="/api-keys"
            class="hidden sm:flex items-center gap-2 text-[11px] font-mono text-[#8b949e] bg-[#161b22] hover:bg-[#21262d] hover:text-[#f0f6fc] px-2.5 py-1 rounded border border-[#21262d] transition"
            title="Point d'entrée d'ingestion de vos microservices : POST /api/v1/events"
          >
            <span class="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            <span>POST /api/v1/events</span>
          </NuxtLink>
        </div>
      </header>

      <!-- Contenu de la Vue -->
      <div class="p-6 max-w-7xl w-full mx-auto">
        <slot />
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
const route = useRoute();
const { user, logout, roleHumanLabel } = useAuth();
const { isConnected, connect, disconnect } = useEventsStream();

onMounted(() => {
  connect();
});

onUnmounted(() => {
  disconnect();
});

const navItems = [
  { label: "Vue d'ensemble", path: '/', icon: 'i-heroicons-squares-2x2' },
  { label: 'Événements & Livraisons', path: '/events', icon: 'i-heroicons-queue-list' },
  { label: 'Endpoints & Circuits', path: '/endpoints', icon: 'i-heroicons-bolt' },
  { label: 'Planifications Cron', path: '/schedules', icon: 'i-heroicons-clock' },
  { label: "Clés d'API (Ingestion)", path: '/api-keys', icon: 'i-heroicons-key' },
  { label: 'Opérateurs & Rôles', path: '/users', icon: 'i-heroicons-user-group' },
  { label: "Journal d'Audit", path: '/audit', icon: 'i-heroicons-shield-check' },
];

const currentBreadcrumb = computed(() => {
  const current = navItems.find((i) => i.path === route.path || (route.path.startsWith(i.path) && i.path !== '/'));
  return current ? current.label : 'Console';
});

const handleLogout = async () => {
  await logout();
};
</script>
