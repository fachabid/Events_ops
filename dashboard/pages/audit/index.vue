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
            Registre immuable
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
          class="text-xs font-mono px-3 py-1.5 rounded bg-[#161b22] hover:bg-[#1f242c] text-[#f0f6fc] border border-[#30363d] flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
        >
          <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" :class="{ 'animate-spin': loading }" />
          <span>Actualiser</span>
        </button>
      </div>
    </div>

    <!-- Barre de filtres avancée -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg p-3 flex flex-col md:flex-row gap-3 items-center justify-between text-xs font-mono">
      <div class="flex flex-wrap items-center gap-3 w-full md:w-auto">
        <!-- Filtre par Opérateur -->
        <div class="flex items-center gap-2">
          <label class="text-[11px] text-[#6e7681] uppercase tracking-wider">Opérateur :</label>
          <select
            v-model="selectedUserId"
            class="bg-[#161b22] border border-[#30363d] rounded px-2.5 py-1 text-xs text-[#f0f6fc] focus:border-emerald-500 focus:outline-none"
            @change="handleFilterChange"
          >
            <option value="">Tous les opérateurs</option>
            <option v-for="u in usersList" :key="u.id" :value="u.id">
              {{ u.name }} ({{ u.role }})
            </option>
          </select>
        </div>

        <!-- Filtre par Type d'Action -->
        <div class="flex items-center gap-2">
          <label class="text-[11px] text-[#6e7681] uppercase tracking-wider">Action :</label>
          <select
            v-model="selectedAction"
            class="bg-[#161b22] border border-[#30363d] rounded px-2.5 py-1 text-xs text-[#f0f6fc] focus:border-emerald-500 focus:outline-none"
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
      </div>

      <!-- Indicateur de filtre actif & Bouton Réinitialiser -->
      <div v-if="selectedUserId || selectedAction" class="flex items-center gap-2">
        <span class="text-[10px] text-amber-400 font-bold uppercase tracking-wider">Filtre actif</span>
        <button
          class="px-2 py-0.5 rounded bg-[#161b22] text-[#8b949e] hover:text-[#f0f6fc] border border-[#21262d] text-xs flex items-center gap-1 cursor-pointer"
          @click="resetFilters"
        >
          <UIcon name="i-heroicons-x-mark" class="w-3 h-3" />
          <span>Réinitialiser</span>
        </button>
      </div>
    </div>

    <!-- Tableau d'Audit Haute Densité -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg overflow-hidden font-mono text-xs">
      <div v-if="loading" class="p-10 text-center text-xs text-[#8b949e]">
        Interrogation de la piste d'audit immuable...
      </div>
      <div v-else-if="!logs || logs.length === 0" class="p-10 text-center text-xs text-[#8b949e]">
        Aucune entrée trouvée correspondant aux critères sélectionnés.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b border-[#21262d] bg-[#090b0e] text-[10px] text-[#6e7681] uppercase tracking-wider">
              <th class="py-2 px-3">Date & Heure</th>
              <th class="py-2 px-3">Opérateur</th>
              <th class="py-2 px-3">Action</th>
              <th class="py-2 px-3">Cible</th>
              <th class="py-2 px-3">Adresse IP</th>
              <th class="py-2 px-3 text-right">Détails</th>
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

      <!-- Pagination -->
      <div class="p-3 border-t border-[#21262d] bg-[#090b0e] flex items-center justify-between text-xs text-[#8b949e]">
        <div>Total : <strong class="text-[#f0f6fc]">{{ totalLogs }}</strong> entrées</div>
        <div class="flex items-center gap-2">
          <button
            :disabled="offset === 0"
            @click="offset = Math.max(0, offset - limit); fetchLogs()"
            class="px-2 py-1 rounded bg-[#161b22] text-[#8b949e] hover:text-[#f0f6fc] disabled:opacity-30 border border-[#21262d] cursor-pointer"
          >
            Précédent
          </button>
          <span class="text-[11px] px-2 text-[#f0f6fc]">Page {{ Math.floor(offset / limit) + 1 }}</span>
          <button
            :disabled="offset + limit >= totalLogs"
            @click="offset += limit; fetchLogs()"
            class="px-2 py-1 rounded bg-[#161b22] text-[#8b949e] hover:text-[#f0f6fc] disabled:opacity-30 border border-[#21262d] cursor-pointer"
          >
            Suivant
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Détails JSON d'Audit -->
    <UModal v-model="showDetailsModal" :ui="{ width: 'max-w-3xl' }">
      <div v-if="selectedLog" class="p-5 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-4 font-mono">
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
          <button @click="showDetailsModal = false" class="text-[#8b949e] hover:text-[#f0f6fc] p-1">
            <UIcon name="i-heroicons-x-mark" class="w-4 h-4" />
          </button>
        </div>

        <!-- Contexte Cible & Réseau -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#08090d] p-3 rounded border border-[#21262d]">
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
          <div class="flex items-center justify-between mb-1 text-xs">
            <span class="text-[10px] uppercase tracking-wider text-[#6e7681]">Métadonnées (Audit Payload) :</span>
            <button
              v-if="selectedLog.details && Object.keys(selectedLog.details).length > 0"
              @click="copyJson(selectedLog.details)"
              class="px-2 py-0.5 rounded bg-[#161b22] text-[#f0f6fc] border border-[#21262d] text-[10px] flex items-center gap-1 cursor-pointer"
            >
              <UIcon name="i-heroicons-clipboard-document" class="w-3 h-3" />
              <span>Copier JSON</span>
            </button>
          </div>
          <pre class="p-3 bg-[#08090d] border border-[#21262d] rounded text-xs text-emerald-400 overflow-x-auto max-h-72">{{ JSON.stringify(selectedLog.details || {}, null, 2) }}</pre>
        </div>

        <div class="flex justify-end pt-2 border-t border-[#21262d]">
          <button
            @click="showDetailsModal = false"
            class="px-3 py-1 rounded bg-[#161b22] text-[#8b949e] hover:text-[#f0f6fc] border border-[#21262d] cursor-pointer text-xs"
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

const logs = ref<any[]>([]);
const totalLogs = ref(0);
const usersList = ref<any[]>([]);
const loading = ref(false);
const limit = ref(25);
const offset = ref(0);

const selectedUserId = ref<string>((route.query.userId as string) || '');
const selectedAction = ref<string>('');

const showDetailsModal = ref(false);
const selectedLog = ref<any>(null);

const fetchUsersList = async () => {
  try {
    const res = await apiFetch<any>('/api/v1/users');
    usersList.value = res.users || [];
  } catch (err) {
    console.error('Erreur chargement liste utilisateurs pour filtres :', err);
  }
};

const fetchLogs = async () => {
  try {
    loading.value = true;
    let url = `/api/v1/audit-logs?limit=${limit.value}&offset=${offset.value}`;
    if (selectedUserId.value) {
      url += `&userId=${encodeURIComponent(selectedUserId.value)}`;
    }
    if (selectedAction.value) {
      url += `&action=${encodeURIComponent(selectedAction.value)}`;
    }

    const res = await apiFetch<any>(url);
    logs.value = res.logs || res.audit_logs || [];
    totalLogs.value = res.total || 0;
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
