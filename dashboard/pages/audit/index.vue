<template>
  <div class="space-y-6">
    <!-- En-tête -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">Piste d'Audit des Opérateurs</h1>
        <p class="text-sm text-slate-300 mt-1">
          Historique immuable et traçabilité de chaque action réalisée sur EventOps (Rejeux, Endpoints, Clés, Utilisateurs)
        </p>
      </div>

      <div class="flex items-center gap-3">
        <UButton
          icon="i-heroicons-arrow-path"
          color="gray"
          variant="outline"
          size="sm"
          class="text-slate-300 hover:text-white border-slate-700"
          :loading="loading"
          @click="fetchLogs"
        >
          Actualiser
        </UButton>
      </div>
    </div>

    <!-- Barre de filtres avancée -->
    <div class="bg-[#111827] border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row gap-4 items-center justify-between">
      <div class="flex flex-wrap items-center gap-3 w-full md:w-auto">
        <!-- Filtre par Opérateur -->
        <div class="flex items-center gap-2">
          <label class="text-xs font-medium text-slate-300">Opérateur :</label>
          <select
            v-model="selectedUserId"
            class="select-custom bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:border-teal-500 focus:outline-none"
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
          <label class="text-xs font-medium text-slate-300">Action :</label>
          <select
            v-model="selectedAction"
            class="select-custom bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:border-teal-500 focus:outline-none"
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
        <span class="text-xs text-amber-300 font-medium">Filtre actif</span>
        <UButton
          size="xs"
          color="gray"
          variant="ghost"
          icon="i-heroicons-x-mark"
          class="text-slate-300 hover:text-white"
          @click="resetFilters"
        >
          Réinitialiser
        </UButton>
      </div>
    </div>

    <!-- Tableau d'Audit -->
    <div class="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden shadow-sm">
      <div v-if="loading" class="p-12 text-center text-xs text-slate-400 font-mono">
        Chargement du journal d'audit...
      </div>
      <div v-else-if="!logs || logs.length === 0" class="p-12 text-center text-xs text-slate-400">
        Aucune entrée trouvée correspondant aux critères sélectionnés.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-900/80 text-slate-300 border-b border-slate-800 uppercase font-mono text-xs tracking-wider">
            <tr>
              <th class="py-3.5 px-4 font-semibold">Date & Heure</th>
              <th class="py-3.5 px-4 font-semibold">Opérateur</th>
              <th class="py-3.5 px-4 font-semibold">Action</th>
              <th class="py-3.5 px-4 font-semibold">Cible</th>
              <th class="py-3.5 px-4 font-semibold">Adresse IP</th>
              <th class="py-3.5 px-4 text-right font-semibold">Détails</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80 font-sans">
            <tr
              v-for="log in logs"
              :key="log.id"
              class="hover:bg-slate-800/40 transition cursor-pointer"
              @click="openDetails(log)"
            >
              <td class="py-3.5 px-4 font-mono text-slate-300 text-xs whitespace-nowrap">
                {{ formatDate(log.created_at) }}
              </td>

              <td class="py-3.5 px-4">
                <div
                  class="font-semibold text-white cursor-pointer hover:text-teal-300 transition"
                  :title="log.user_id ? 'Filtrer sur cet opérateur' : ''"
                  @click.stop="log.user_id ? filterByUser(log.user_id) : null"
                >
                  {{ log.user_name || 'Système / Anonyme' }}
                </div>
                <div class="text-xs text-slate-400 font-mono mt-0.5">{{ log.user_email || '-' }}</div>
              </td>

              <td class="py-3.5 px-4">
                <UBadge
                  :color="getActionColor(log.action)"
                  variant="subtle"
                  size="xs"
                  class="font-mono text-[11px] font-semibold"
                >
                  {{ log.action }}
                </UBadge>
              </td>

              <td class="py-3.5 px-4 font-mono text-slate-300">
                <span class="text-slate-400 uppercase text-xs mr-1">{{ log.target_type }}:</span>
                <span>{{ log.target_id ? log.target_id.slice(0, 8) + '...' : '-' }}</span>
              </td>

              <td class="py-3.5 px-4 font-mono text-slate-300 text-xs">
                {{ log.ip_address || '127.0.0.1' }}
              </td>

              <td class="py-3.5 px-4 text-right" @click.stop>
                <UButton
                  icon="i-heroicons-eye"
                  color="gray"
                  variant="ghost"
                  size="xs"
                  class="text-slate-400 hover:text-white"
                  title="Consulter l'entrée d'audit"
                  @click="openDetails(log)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination -->
      <div class="p-4 border-t border-slate-800 bg-slate-900/40 flex items-center justify-between text-xs text-slate-300">
        <div>Total : <strong class="text-white">{{ totalLogs }}</strong> entrée(s) trouvée(s)</div>
        <div class="flex items-center gap-2">
          <UButton
            icon="i-heroicons-chevron-left"
            color="gray"
            variant="ghost"
            size="xs"
            class="text-slate-300 hover:text-white"
            :disabled="offset === 0"
            @click="offset = Math.max(0, offset - limit); fetchLogs()"
          />
          <span class="font-mono text-xs text-slate-300">Page {{ Math.floor(offset / limit) + 1 }}</span>
          <UButton
            icon="i-heroicons-chevron-right"
            color="gray"
            variant="ghost"
            size="xs"
            class="text-slate-300 hover:text-white"
            :disabled="offset + limit >= totalLogs"
            @click="offset += limit; fetchLogs()"
          />
        </div>
      </div>
    </div>

    <!-- Modal Détails JSON d'Audit -->
    <UModal v-model="showDetailsModal" :ui="{ width: 'max-w-3xl' }">
      <div v-if="selectedLog" class="p-6 bg-[#111827] text-slate-100 rounded-xl space-y-4">
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 class="text-sm font-bold text-white font-mono flex items-center gap-2">
              <UIcon name="i-heroicons-shield-check" class="w-4 h-4 text-teal-400" />
              {{ selectedLog.action }}
            </h3>
            <p class="text-xs text-slate-300 mt-1">
              Par <strong class="text-white">{{ selectedLog.user_name || 'Système / Anonyme' }}</strong> le {{ formatDate(selectedLog.created_at) }}
            </p>
          </div>
          <UButton icon="i-heroicons-x-mark" color="gray" variant="ghost" size="xs" @click="showDetailsModal = false" />
        </div>

        <!-- Contexte Cible & Réseau -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-900/60 p-3 rounded-lg border border-slate-800">
          <div class="min-w-0">
            <span class="text-slate-400 block text-[11px]">Cible de l'action :</span>
            <span class="font-mono text-emerald-400 uppercase font-semibold text-xs truncate block">{{ selectedLog.target_type }}</span>
            <span v-if="selectedLog.target_id" class="text-slate-300 font-mono block text-xs truncate mt-0.5 select-all" :title="selectedLog.target_id">
              {{ selectedLog.target_id }}
            </span>
          </div>
          <div class="min-w-0">
            <span class="text-slate-400 block text-[11px]">Origine réseau :</span>
            <span class="font-mono text-slate-200 text-xs block truncate">{{ selectedLog.ip_address || '127.0.0.1' }}</span>
            <span v-if="selectedLog.user_agent" class="text-slate-400 text-[11px] block truncate mt-0.5" :title="selectedLog.user_agent">
              {{ selectedLog.user_agent }}
            </span>
          </div>
        </div>

        <div>
          <div class="flex items-center justify-between mb-1.5">
            <label class="block text-slate-300 text-xs font-medium">Métadonnées enregistrées (Audit Trail Immuable) :</label>
            <UButton
              v-if="selectedLog.details && Object.keys(selectedLog.details).length > 0"
              icon="i-heroicons-clipboard-document"
              color="gray"
              variant="ghost"
              size="2xs"
              class="text-slate-400 hover:text-white"
              @click="copyJson(selectedLog.details)"
            >
              Copier JSON
            </UButton>
          </div>
          <pre class="p-3.5 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono text-emerald-400 overflow-x-auto max-h-80">{{ JSON.stringify(selectedLog.details || {}, null, 2) }}</pre>
        </div>

        <div class="flex justify-end pt-2 border-t border-slate-800">
          <UButton color="gray" size="sm" @click="showDetailsModal = false">Fermer</UButton>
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

const getActionColor = (action: string) => {
  if (action.includes('REPLAY')) return 'emerald';
  if (action.includes('RESET') || action.includes('PASSWORD')) return 'amber';
  if (action.includes('DELETE') || action.includes('REVOKE') || action.includes('FAILED')) return 'rose';
  if (action.includes('LOGIN')) return 'cyan';
  if (action.includes('USER_CREATED') || action.includes('USER_STATUS')) return 'purple';
  return 'indigo';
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
