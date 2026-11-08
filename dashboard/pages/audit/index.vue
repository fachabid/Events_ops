<template>
  <div class="space-y-5">
    <!-- En-tête -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#21262d]">
      <div>
        <div class="flex items-center gap-2.5">
          <h1 class="text-base font-semibold text-[#f0f6fc] tracking-tight">
            Registre & Piste d'Audit
          </h1>
          <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-semibold">
            REGISTRE IMMUABLE
          </span>
        </div>
        <p class="text-xs text-[#8b949e] mt-1 font-sans">
          Journalisation immuable et traçabilité de chaque action opérateur (connexions, rejeux manuels, modifications de destinations, clés et accès).
        </p>
      </div>

      <div class="flex items-center gap-2">
        <button
          @click="fetchLogs"
          :disabled="loading"
          class="text-xs font-mono px-3 py-1.5 rounded bg-[#161b22] hover:bg-[#21262d] text-[#f0f6fc] border border-[#30363d] flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
        >
          <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" :class="{ 'animate-spin': loading }" />
          <span>Actualiser</span>
        </button>
      </div>
    </div>

    <!-- Cartes Métriques Interactives (Filtres Rapides 1-Clic) -->
    <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
      <!-- Total Logs -->
      <button
        type="button"
        @click="resetFilters"
        class="p-3.5 rounded-lg border text-left transition-all cursor-pointer font-mono"
        :class="!selectedAction && !selectedUserId && !searchQuery ? 'bg-[#161b22] border-emerald-500/50 ring-1 ring-emerald-500/30' : 'bg-[#0d1117] border-[#21262d] hover:border-[#30363d]'"
      >
        <div class="text-[10px] text-[#8b949e] uppercase tracking-wider font-sans font-medium flex items-center justify-between">
          <span>Total Piste d'Audit</span>
          <UIcon name="i-heroicons-document-text" class="w-4 h-4 text-[#8b949e]" />
        </div>
        <div class="text-xl font-bold text-[#f0f6fc] mt-1 tabular-nums">{{ stats.total }}</div>
        <div class="text-[10px] text-[#6e7681] mt-0.5">Événements enregistrés</div>
      </button>

      <!-- Activité du Jour -->
      <div class="p-3.5 rounded-lg border text-left font-mono bg-[#0d1117] border-[#21262d]">
        <div class="text-[10px] text-emerald-400 uppercase tracking-wider font-sans font-medium flex items-center justify-between">
          <span>Aujourd'hui (UTC)</span>
          <UIcon name="i-heroicons-bolt" class="w-4 h-4 text-emerald-400" />
        </div>
        <div class="text-xl font-bold text-emerald-400 mt-1 tabular-nums">{{ stats.today }}</div>
        <div class="text-[10px] text-[#6e7681] mt-0.5">Actions exécutées ce jour</div>
      </div>

      <!-- Actions de Sécurité & Accès -->
      <button
        type="button"
        @click="selectedAction = 'USER_LOGIN'; handleFilterChange()"
        class="p-3.5 rounded-lg border text-left transition-all cursor-pointer font-mono"
        :class="selectedAction.startsWith('USER_') ? 'bg-[#161b22] border-sky-500/50 ring-1 ring-sky-500/30' : 'bg-[#0d1117] border-[#21262d] hover:border-[#30363d]'"
      >
        <div class="text-[10px] text-sky-400 uppercase tracking-wider font-sans font-medium flex items-center justify-between">
          <span>Sécurité & Accès</span>
          <UIcon name="i-heroicons-shield-check" class="w-4 h-4 text-sky-400" />
        </div>
        <div class="text-xl font-bold text-sky-400 mt-1 tabular-nums">{{ stats.auth_actions }}</div>
        <div class="text-[10px] text-[#6e7681] mt-0.5">Connexions & rôles</div>
      </button>

      <!-- Résilience & Rejeux -->
      <button
        type="button"
        @click="selectedAction = 'EVENT_REPLAYED'; handleFilterChange()"
        class="p-3.5 rounded-lg border text-left transition-all cursor-pointer font-mono"
        :class="selectedAction.includes('REPLAY') || selectedAction.includes('CIRCUIT') ? 'bg-[#161b22] border-amber-500/50 ring-1 ring-amber-500/30' : 'bg-[#0d1117] border-[#21262d] hover:border-[#30363d]'"
      >
        <div class="text-[10px] text-amber-400 uppercase tracking-wider font-sans font-medium flex items-center justify-between">
          <span>Résilience & Rejeux</span>
          <UIcon name="i-heroicons-arrow-path" class="w-4 h-4 text-amber-400" />
        </div>
        <div class="text-xl font-bold text-amber-400 mt-1 tabular-nums">{{ stats.resilience_actions }}</div>
        <div class="text-[10px] text-[#6e7681] mt-0.5">Rejeux DLQ & disjoncteurs</div>
      </button>
    </div>

    <!-- Barre de Recherche et Filtres Haute Densité -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg p-3 space-y-3 font-mono text-xs">
      <div class="flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <!-- Recherche textuelle -->
        <div class="relative flex-1">
          <UIcon name="i-heroicons-magnifying-glass" class="w-4 h-4 text-[#8b949e] absolute left-3 top-2.5" />
          <input
            v-model="searchQuery"
            @input="onSearchInput"
            type="text"
            placeholder="Rechercher par opérateur, email, IP, cible UUID ou détail JSON..."
            class="w-full bg-[#161b22] border border-[#30363d] rounded-md pl-9 pr-8 py-1.5 text-xs text-[#f0f6fc] placeholder-[#6e7681] focus:outline-none focus:border-emerald-500 font-mono"
          />
          <button
            v-if="searchQuery"
            @click="searchQuery = ''; offset = 0; fetchLogs()"
            class="absolute right-2.5 top-2.5 text-[#8b949e] hover:text-[#f0f6fc] cursor-pointer"
          >
            <UIcon name="i-heroicons-x-mark" class="w-3.5 h-3.5" />
          </button>
        </div>

        <!-- Filtre par Opérateur -->
        <div class="flex items-center gap-1.5 shrink-0">
          <label class="text-[10px] text-[#6e7681] uppercase tracking-wider">Opérateur :</label>
          <select
            v-model="selectedUserId"
            class="bg-[#161b22] border border-[#30363d] rounded-md px-2.5 py-1.5 text-xs text-[#f0f6fc] focus:border-emerald-500 focus:outline-none font-mono"
            @change="handleFilterChange"
          >
            <option value="">Tous les opérateurs</option>
            <option v-for="u in usersList" :key="u.id" :value="u.id">
              {{ u.name }} ({{ u.role }})
            </option>
          </select>
        </div>

        <!-- Filtre par Action -->
        <div class="flex items-center gap-1.5 shrink-0">
          <label class="text-[10px] text-[#6e7681] uppercase tracking-wider">Action :</label>
          <select
            v-model="selectedAction"
            class="bg-[#161b22] border border-[#30363d] rounded-md px-2.5 py-1.5 text-xs text-[#f0f6fc] focus:border-emerald-500 focus:outline-none font-mono"
            @change="handleFilterChange"
          >
            <option value="">Toutes les actions</option>
            <optgroup label="Rejeux & Résilience">
              <option value="EVENT_REPLAYED">Rejeu d'événement unitaire</option>
              <option value="DLQ_MASS_REPLAYED">Rejeu massif du Dead-Letter Queue</option>
              <option value="CIRCUIT_BREAKER_RESET">Réinitialisation Circuit Breaker</option>
            </optgroup>
            <optgroup label="Gestion Utilisateurs & Sécurité">
              <option value="USER_LOGIN">Connexion réussie</option>
              <option value="USER_LOGOUT">Déconnexion</option>
              <option value="USER_LOGIN_FAILED">Échec de connexion</option>
              <option value="USER_CREATED">Création d'utilisateur</option>
              <option value="USER_UPDATED">Modification d'utilisateur</option>
              <option value="USER_STATUS_TOGGLED">Activation / Désactivation</option>
              <option value="USER_PASSWORD_RESET">Réinitialisation de mot de passe</option>
              <option value="USER_DELETED">Suppression d'utilisateur</option>
            </optgroup>
            <optgroup label="Endpoints & Schedules">
              <option value="ENDPOINT_CREATED">Création d'un Endpoint</option>
              <option value="ENDPOINT_UPDATED">Mise à jour d'un Endpoint</option>
              <option value="ENDPOINT_DELETED">Suppression d'un Endpoint</option>
              <option value="SCHEDULE_CREATED">Création de tâche Cron</option>
              <option value="SCHEDULE_TRIGGERED">Déclenchement manuel de tâche Cron</option>
              <option value="SCHEDULE_DELETED">Suppression de tâche Cron</option>
            </optgroup>
            <optgroup label="Clés d'API Machine">
              <option value="API_KEY_CREATED">Génération de Clé d'API</option>
              <option value="API_KEY_REVOKED">Révocation de Clé d'API</option>
              <option value="API_KEY_REACTIVATED">Réactivation de Clé d'API</option>
              <option value="API_KEY_DELETED">Suppression définitive de Clé d'API</option>
            </optgroup>
          </select>
        </div>

        <!-- Bouton de réinitialisation si filtre actif -->
        <button
          v-if="searchQuery || selectedUserId || selectedAction"
          @click="resetFilters"
          class="text-xs font-mono px-2.5 py-1.5 rounded bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f0f6fc] border border-[#30363d] transition cursor-pointer shrink-0"
        >
          Réinitialiser
        </button>
      </div>
    </div>

    <!-- Tableau d'Audit Haute Densité -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg overflow-hidden font-mono text-xs">
      <div v-if="loading" class="p-12 text-center text-xs text-[#8b949e]">
        <UIcon name="i-heroicons-arrow-path" class="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-400" />
        Interrogation de la piste d'audit immuable...
      </div>
      <div v-else-if="!logs || logs.length === 0" class="p-12 text-center text-xs text-[#8b949e]">
        <UIcon name="i-heroicons-document-magnifying-glass" class="w-8 h-8 text-[#6e7681] mx-auto mb-2" />
        <p class="text-[#f0f6fc] font-semibold">Aucune entrée d'audit trouvée</p>
        <p class="text-[11px] text-[#6e7681] mt-1">
          {{ searchQuery || selectedUserId || selectedAction ? 'Aucun résultat ne correspond aux filtres appliqués.' : 'Les actions des opérateurs apparaîtront ici de façon immuable.' }}
        </p>
        <button
          v-if="searchQuery || selectedUserId || selectedAction"
          @click="resetFilters"
          class="mt-3 text-xs font-mono px-3 py-1 rounded bg-[#161b22] text-[#f0f6fc] border border-[#30363d] hover:bg-[#21262d] cursor-pointer inline-flex items-center gap-1.5"
        >
          <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" />
          <span>Effacer les filtres</span>
        </button>
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs font-mono">
          <thead>
            <tr class="border-b border-[#21262d] bg-[#090b0e] text-[10px] text-[#6e7681] uppercase tracking-wider">
              <th class="py-2.5 px-3">Date & Heure (UTC)</th>
              <th class="py-2.5 px-3">Opérateur</th>
              <th class="py-2.5 px-3">Action</th>
              <th class="py-2.5 px-3">Cible</th>
              <th class="py-2.5 px-3">Origine Réseau</th>
              <th class="py-2.5 px-3 text-right">Détails</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[#21262d]">
            <tr
              v-for="log in logs"
              :key="log.id"
              class="hover:bg-[#161b22]/60 transition cursor-pointer group"
              @click="openDetails(log)"
            >
              <!-- Date -->
              <td class="py-2.5 px-3 text-[#6e7681] text-[11px] whitespace-nowrap tabular-nums">
                {{ formatDate(log.created_at) }}
              </td>

              <!-- Opérateur -->
              <td class="py-2.5 px-3 whitespace-nowrap">
                <div
                  class="font-semibold text-[#f0f6fc] hover:text-emerald-400 transition"
                  :title="log.user_id ? 'Filtrer sur cet opérateur' : ''"
                  @click.stop="log.user_id ? filterByUser(log.user_id) : null"
                >
                  {{ log.user_name || 'Système / Anonyme' }}
                </div>
                <div class="text-[10px] text-[#6e7681]">{{ log.user_email || '-' }}</div>
              </td>

              <!-- Action -->
              <td class="py-2.5 px-3 whitespace-nowrap">
                <span
                  class="inline-block px-2 py-0.5 rounded text-[10px] font-semibold border"
                  :class="getActionBadgeClass(log.action)"
                >
                  {{ formatActionLabel(log.action) }}
                </span>
              </td>

              <!-- Cible -->
              <td class="py-2.5 px-3 text-[#8b949e] whitespace-nowrap">
                <span class="text-[#6e7681] uppercase text-[10px] mr-1">{{ log.target_type }}:</span>
                <span class="text-[#f0f6fc]">{{ log.target_id ? log.target_id.slice(0, 8) + '...' : '-' }}</span>
              </td>

              <!-- IP -->
              <td class="py-2.5 px-3 text-[#8b949e] text-[11px] tabular-nums whitespace-nowrap">
                {{ log.ip_address || '127.0.0.1' }}
              </td>

              <!-- Détails -->
              <td class="py-2.5 px-3 text-right whitespace-nowrap" @click.stop>
                <button
                  type="button"
                  class="p-1.5 rounded-md text-[#8b949e] hover:text-[#f0f6fc] bg-[#161b22] hover:bg-[#21262d] border border-[#30363d]/60 hover:border-[#484f58] active:scale-95 shadow-xs transition-all cursor-pointer"
                  title="Consulter le journal d'audit complet"
                  @click="openDetails(log)"
                >
                  <UIcon name="i-heroicons-eye" class="w-3.5 h-3.5" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination Standardisée -->
      <div class="flex flex-col sm:flex-row items-center justify-between gap-3 px-3.5 py-3 border-t border-[#21262d] bg-[#090b0e] text-xs font-mono text-[#8b949e]">
        <div class="flex items-center gap-2">
          <span>Total : <strong class="text-[#f0f6fc]">{{ totalLogs }}</strong> entrée(s)</span>
          <span class="text-[#30363d]">•</span>
          <span>Page <strong class="text-[#f0f6fc]">{{ currentPage }}</strong> sur <strong class="text-[#f0f6fc]">{{ totalPages }}</strong></span>
        </div>

        <div class="flex items-center gap-2">
          <button
            @click="prevPage"
            :disabled="offset === 0 || loading"
            class="px-2.5 py-1 rounded bg-[#161b22] hover:bg-[#21262d] text-[#f0f6fc] border border-[#30363d] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer flex items-center gap-1"
          >
            <UIcon name="i-heroicons-chevron-left" class="w-3.5 h-3.5" />
            <span>Précédent</span>
          </button>
          <button
            @click="nextPage"
            :disabled="offset + limit >= totalLogs || loading"
            class="px-2.5 py-1 rounded bg-[#161b22] hover:bg-[#21262d] text-[#f0f6fc] border border-[#30363d] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer flex items-center gap-1"
          >
            <span>Suivant</span>
            <UIcon name="i-heroicons-chevron-right" class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Détails JSON d'Audit -->
    <UModal v-model="showDetailsModal" :ui="{ width: 'max-w-3xl' }">
      <div v-if="selectedLog" class="p-5 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-4 font-mono text-xs">
        <div class="flex items-center justify-between border-b border-[#21262d] pb-3">
          <div>
            <div class="flex items-center gap-2">
              <span
                class="px-2.5 py-0.5 rounded text-[10px] font-semibold border"
                :class="getActionBadgeClass(selectedLog.action)"
              >
                {{ formatActionLabel(selectedLog.action) }}
              </span>
              <span class="text-[10px] text-[#6e7681]">({{ selectedLog.action }})</span>
            </div>
            <p class="text-xs text-[#8b949e] mt-1">
              Par <strong class="text-[#f0f6fc]">{{ selectedLog.user_name || 'Système' }}</strong> le {{ formatDate(selectedLog.created_at) }}
            </p>
          </div>
          <button @click="showDetailsModal = false" class="text-[#8b949e] hover:text-[#f0f6fc] p-1 cursor-pointer">
            <UIcon name="i-heroicons-x-mark" class="w-4 h-4" />
          </button>
        </div>

        <!-- Contexte Cible & Réseau -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#161b22] p-3 rounded-md border border-[#21262d]">
          <div class="min-w-0">
            <span class="text-[10px] uppercase tracking-wider text-[#6e7681] block">Cible de l'action :</span>
            <span class="text-emerald-400 font-semibold truncate block mt-0.5">{{ selectedLog.target_type }}</span>
            <span v-if="selectedLog.target_id" class="text-[#8b949e] block truncate mt-0.5 select-all" :title="selectedLog.target_id">
              {{ selectedLog.target_id }}
            </span>
          </div>
          <div class="min-w-0">
            <span class="text-[10px] uppercase tracking-wider text-[#6e7681] block">Origine réseau :</span>
            <span class="text-[#f0f6fc] block truncate mt-0.5 tabular-nums">{{ selectedLog.ip_address || '127.0.0.1' }}</span>
            <span v-if="selectedLog.user_agent" class="text-[#6e7681] text-[10px] block truncate mt-0.5" :title="selectedLog.user_agent">
              {{ selectedLog.user_agent }}
            </span>
          </div>
        </div>

        <div>
          <div class="flex items-center justify-between mb-1.5 text-xs">
            <span class="text-[10px] uppercase tracking-wider text-[#6e7681]">Métadonnées (Audit Payload) :</span>
            <button
              v-if="selectedLog.details && Object.keys(selectedLog.details).length > 0"
              @click="copyJson(selectedLog.details)"
              class="px-2 py-0.5 rounded bg-[#161b22] hover:bg-[#21262d] text-[#f0f6fc] border border-[#30363d] text-[10px] flex items-center gap-1 cursor-pointer"
            >
              <UIcon name="i-heroicons-clipboard-document" class="w-3 h-3 text-emerald-400" />
              <span>Copier JSON</span>
            </button>
          </div>
          <pre class="p-3.5 bg-[#090b0e] border border-[#21262d] rounded-md text-xs text-emerald-400 overflow-x-auto max-h-72 leading-relaxed font-mono">{{ JSON.stringify(selectedLog.details || {}, null, 2) }}</pre>
        </div>

        <div class="flex justify-end pt-3 border-t border-[#21262d]">
          <button
            @click="showDetailsModal = false"
            class="px-3.5 py-1.5 rounded bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f0f6fc] border border-[#30363d] cursor-pointer text-xs"
          >
            Fermer
          </button>
        </div>
      </div>
    </UModal>
  </div>
</template>

<script setup lang="ts">
const route = useRoute();
const router = useRouter();
const { apiFetch } = useApi();
const toast = useToast();

const logs = ref<any[]>([]);
const totalLogs = ref(0);
const usersList = ref<any[]>([]);
const loading = ref(false);
const limit = ref(25);
const offset = ref(0);

const searchQuery = ref('');
const selectedUserId = ref<string>((route.query.userId as string) || '');
const selectedAction = ref<string>('');

const stats = reactive({
  total: 0,
  today: 0,
  auth_actions: 0,
  resilience_actions: 0,
});

const showDetailsModal = ref(false);
const selectedLog = ref<any>(null);

const currentPage = computed(() => Math.floor(offset.value / limit.value) + 1);
const totalPages = computed(() => Math.max(1, Math.ceil(totalLogs.value / limit.value)));

const prevPage = () => {
  if (offset.value > 0) {
    offset.value = Math.max(0, offset.value - limit.value);
    fetchLogs();
  }
};

const nextPage = () => {
  if (offset.value + limit.value < totalLogs.value) {
    offset.value += limit.value;
    fetchLogs();
  }
};

let searchTimer: any = null;
const onSearchInput = () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    offset.value = 0;
    fetchLogs();
  }, 250);
};

const copyJson = async (data: any) => {
  try {
    const text = JSON.stringify(data, null, 2);
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    toast.add({ title: 'Métadonnées copiées !', color: 'emerald', timeout: 2000 });
  } catch {
    toast.add({ title: 'Échec de copie', color: 'red' });
  }
};

const fetchUsersList = async () => {
  try {
    const res = await apiFetch<any>('/api/v1/users?all=true');
    usersList.value = res.users || [];
  } catch (err) {
    console.error('Erreur chargement liste utilisateurs pour filtres :', err);
  }
};

const fetchLogs = async () => {
  try {
    loading.value = true;
    const params = new URLSearchParams({
      limit: String(limit.value),
      offset: String(offset.value),
    });

    if (searchQuery.value.trim()) {
      params.append('search', searchQuery.value.trim());
    }

    if (selectedUserId.value) {
      params.append('userId', selectedUserId.value);
    }

    if (selectedAction.value) {
      params.append('action', selectedAction.value);
    }

    const res = await apiFetch<any>(`/api/v1/audit-logs?${params.toString()}`);
    logs.value = res.logs || res.audit_logs || [];
    totalLogs.value = res.total || 0;

    if (res.stats) {
      stats.total = res.stats.total ?? 0;
      stats.today = res.stats.today ?? 0;
      stats.auth_actions = res.stats.auth_actions ?? 0;
      stats.resilience_actions = res.stats.resilience_actions ?? 0;
    }
  } catch (err) {
    console.error('Erreur chargement logs :', err);
  } finally {
    loading.value = false;
  }
};

const handleFilterChange = () => {
  offset.value = 0;
  router.replace({
    query: {
      ...route.query,
      userId: selectedUserId.value || undefined,
    },
  });
  fetchLogs();
};

const filterByUser = (userId: string) => {
  selectedUserId.value = userId;
  handleFilterChange();
};

const resetFilters = () => {
  selectedUserId.value = '';
  selectedAction.value = '';
  searchQuery.value = '';
  offset.value = 0;
  router.replace({ query: {} });
  fetchLogs();
};

const openDetails = (log: any) => {
  selectedLog.value = log;
  showDetailsModal.value = true;
};

const formatActionLabel = (action: string) => {
  const map: Record<string, string> = {
    EVENT_REPLAYED: "Rejeu d'événement",
    DLQ_MASS_REPLAYED: 'Rejeu massif DLQ',
    CIRCUIT_BREAKER_RESET: 'Réarmement disjoncteur',
    USER_LOGIN: 'Connexion réussie',
    USER_LOGOUT: 'Déconnexion',
    USER_LOGIN_FAILED: 'Échec de connexion',
    USER_CREATED: "Création d'utilisateur",
    USER_UPDATED: 'Modification profil',
    USER_STATUS_TOGGLED: 'Statut modifié',
    USER_PASSWORD_RESET: 'Réinitialisation mot de passe',
    USER_DELETED: 'Suppression utilisateur',
    ENDPOINT_CREATED: 'Création destination',
    ENDPOINT_UPDATED: 'Mise à jour destination',
    ENDPOINT_DELETED: 'Suppression destination',
    SCHEDULE_CREATED: 'Création tâche Cron',
    SCHEDULE_TRIGGERED: 'Déclenchement manuel Cron',
    SCHEDULE_DELETED: 'Suppression tâche Cron',
    API_KEY_CREATED: 'Génération clé API',
    API_KEY_REVOKED: 'Révocation clé API',
    API_KEY_REACTIVATED: 'Réactivation clé API',
    API_KEY_DELETED: 'Suppression définitive clé',
  };
  return map[action] || action;
};

const getActionBadgeClass = (action: string) => {
  if (action.includes('REPLAY')) return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
  if (action.includes('RESET') || action.includes('PASSWORD')) return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
  if (action.includes('DELETE') || action.includes('REVOKE') || action.includes('FAILED')) return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
  if (action.includes('LOGIN')) return 'bg-sky-500/10 text-sky-400 border-sky-500/30';
  if (action.includes('USER_CREATED') || action.includes('USER_STATUS')) return 'bg-purple-500/10 text-purple-400 border-purple-500/30';
  return 'bg-zinc-800 text-zinc-300 border-zinc-700';
};

const formatDate = (isoStr: string) => {
  if (!isoStr) return '-';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
};

watch(
  () => route.query.userId,
  (newUserId) => {
    if (newUserId !== undefined && newUserId !== selectedUserId.value) {
      selectedUserId.value = (newUserId as string) || '';
      offset.value = 0;
      fetchLogs();
    }
  }
);

onMounted(async () => {
  await fetchUsersList();
  await fetchLogs();
});
</script>
