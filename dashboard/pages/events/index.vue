<template>
  <div class="space-y-5">
    <!-- En-tête -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#21262d]">
      <div>
        <h1 class="text-base font-semibold text-[#f0f6fc] tracking-tight flex items-center gap-2">
          Explorateur d'Événements
          <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-[#161b22] text-[#8b949e] border border-[#21262d]">
            REGISTRY
          </span>
        </h1>
        <p class="text-xs text-[#8b949e] mt-0.5 font-mono">Cycle de vie des webhooks, idempotence, charges utiles et pistes de livraison</p>
      </div>

      <div class="flex items-center gap-2">
        <button
          @click="fetchEvents"
          :disabled="loading"
          class="text-xs font-mono px-3 py-1.5 rounded bg-[#161b22] hover:bg-[#1f242c] text-[#f0f6fc] border border-[#30363d] flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
        >
          <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" :class="{ 'animate-spin': loading }" />
          <span>ACTUALISER</span>
        </button>
      </div>
    </div>

    <!-- Barre de Filtres & Recherche -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg p-3 flex flex-col md:flex-row items-center gap-3 justify-between">
      <!-- Filtres d'état segmentés -->
      <div class="flex flex-wrap items-center gap-1 w-full md:w-auto font-mono text-xs">
        <button
          v-for="tab in statusTabs"
          :key="tab.value"
          @click="filterStatus = tab.value; offset = 0; fetchEvents()"
          class="px-2.5 py-1 rounded text-[11px] font-medium transition cursor-pointer"
          :class="filterStatus === tab.value
            ? 'bg-[#161b22] text-[#f0f6fc] border border-[#30363d] font-semibold'
            : 'text-[#8b949e] hover:text-[#f0f6fc] hover:bg-[#161b22]/40'"
        >
          {{ tab.label }}
        </button>
      </div>

      <!-- Recherche & Endpoint -->
      <div class="flex items-center gap-2 w-full md:w-auto">
        <div class="relative w-full md:w-64">
          <input
            v-model="searchQuery"
            placeholder="Rechercher (ID, type, clé)..."
            @keyup.enter="offset = 0; fetchEvents()"
            class="w-full bg-[#161b22] border border-[#30363d] rounded px-2.5 py-1 text-xs font-mono text-[#f0f6fc] placeholder-[#6e7681] focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <select
          v-model="selectedEndpoint"
          @change="offset = 0; fetchEvents()"
          class="bg-[#161b22] border border-[#30363d] rounded px-2.5 py-1 text-xs font-mono text-[#f0f6fc] focus:border-emerald-500 focus:outline-none"
        >
          <option value="">Tous les endpoints</option>
          <option v-for="ep in endpoints" :key="ep.id" :value="ep.id">
            {{ ep.name }}
          </option>
        </select>
      </div>
    </div>

    <!-- Tableau Haute Densité des Événements -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg overflow-hidden">
      <div v-if="loading" class="p-10 text-center text-xs font-mono text-[#8b949e]">
        Interrogation du registre des événements...
      </div>
      <div v-else-if="events.length === 0" class="p-10 text-center text-xs font-mono text-[#8b949e]">
        Aucun événement ne correspond aux filtres sélectionnés.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-xs font-mono border-collapse">
          <thead>
            <tr class="border-b border-[#21262d] bg-[#090b0e] text-[10px] text-[#6e7681] uppercase tracking-wider">
              <th class="py-2 px-3">Statut</th>
              <th class="py-2 px-3">UUID</th>
              <th class="py-2 px-3">Type d'Événement</th>
              <th class="py-2 px-3">Destination</th>
              <th class="py-2 px-3 text-right">Tentatives</th>
              <th class="py-2 px-3">Horodatage</th>
              <th class="py-2 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[#21262d]">
            <tr
              v-for="ev in events"
              :key="ev.id"
              class="hover:bg-[#161b22]/60 transition cursor-pointer group"
              @click="openEventDetails(ev.id)"
            >
              <td class="py-2.5 px-3 whitespace-nowrap">
                <span
                  class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-semibold border"
                  :class="getStatusBadgeClass(ev.status)"
                >
                  <span class="w-1.5 h-1.5 rounded-full" :class="getStatusDotClass(ev.status)"></span>
                  {{ ev.status }}
                </span>
              </td>

              <td class="py-2.5 px-3 text-[#8b949e] whitespace-nowrap">
                <div class="flex items-center gap-1.5">
                  <span class="text-[#f0f6fc]">#{{ ev.id.slice(0, 8) }}</span>
                  <button
                    type="button"
                    class="text-[#6e7681] hover:text-emerald-400 p-0.5"
                    title="Copier l'UUID complet"
                    @click.stop="copyToClipboard(ev.id, 'ID copié !')"
                  >
                    <UIcon name="i-heroicons-clipboard-document" class="w-3 h-3" />
                  </button>
                </div>
              </td>

              <td class="py-2.5 px-3 font-semibold text-[#f0f6fc] truncate max-w-[160px]">
                {{ ev.event_type }}
              </td>

              <td class="py-2.5 px-3 text-[#8b949e] truncate max-w-[180px]">
                {{ ev.endpoint_name }}
              </td>

              <td class="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                <span :class="ev.attempts_count >= ev.max_retries ? 'text-rose-400 font-bold' : 'text-[#8b949e]'">
                  {{ ev.attempts_count }} / {{ ev.max_retries }}
                </span>
              </td>

              <td class="py-2.5 px-3 text-[#6e7681] text-[11px] whitespace-nowrap tabular-nums">
                {{ formatDate(ev.created_at) }}
              </td>

              <td class="py-2.5 px-3 text-right whitespace-nowrap" @click.stop>
                <div class="flex items-center justify-end gap-1.5">
                  <button
                    v-if="ev.status === 'DEAD_LETTER' || ev.status === 'FAILED'"
                    class="p-1 rounded text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
                    title="Rejouer cet événement"
                    @click="handleReplay(ev.id)"
                  >
                    <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" />
                  </button>
                  <button
                    class="p-1 rounded text-[#8b949e] hover:text-[#f0f6fc] hover:bg-[#161b22] transition cursor-pointer"
                    title="Inspecter le payload et l'historique"
                    @click="openEventDetails(ev.id)"
                  >
                    <UIcon name="i-heroicons-eye" class="w-3.5 h-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination Technique -->
      <div class="p-3 border-t border-[#21262d] bg-[#090b0e] flex items-center justify-between text-xs font-mono text-[#8b949e]">
        <div>TOTAL : <strong class="text-[#f0f6fc]">{{ totalEvents }}</strong> ÉVÉNEMENTS</div>
        <div class="flex items-center gap-2">
          <button
            :disabled="offset === 0"
            @click="offset = Math.max(0, offset - limit); fetchEvents()"
            class="px-2 py-1 rounded bg-[#161b22] text-[#8b949e] hover:text-[#f0f6fc] disabled:opacity-30 border border-[#21262d] cursor-pointer"
          >
            PREC
          </button>
          <span class="text-[11px] px-2 text-[#f0f6fc]">PAGE {{ Math.floor(offset / limit) + 1 }}</span>
          <button
            :disabled="offset + limit >= totalEvents"
            @click="offset += limit; fetchEvents()"
            class="px-2 py-1 rounded bg-[#161b22] text-[#8b949e] hover:text-[#f0f6fc] disabled:opacity-30 border border-[#21262d] cursor-pointer"
          >
            SUIV
          </button>
        </div>
      </div>
    </div>

    <!-- Modal d'Inspection Approfondie -->
    <UModal v-model="showDetailsModal" :ui="{ width: 'max-w-4xl' }">
      <div v-if="selectedEventData" class="p-5 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-4 font-mono">
        <!-- En-tête Modal -->
        <div class="flex items-start justify-between border-b border-[#21262d] pb-3">
          <div>
            <div class="flex items-center gap-2.5">
              <h3 class="text-sm font-bold text-[#f0f6fc]">{{ selectedEventData.event.event_type }}</h3>
              <span
                class="px-2 py-0.5 rounded text-[10px] font-semibold border"
                :class="getStatusBadgeClass(selectedEventData.event.status)"
              >
                {{ selectedEventData.event.status }}
              </span>
            </div>
            <div class="text-[11px] text-[#6e7681] mt-1 flex items-center gap-2">
              <span>UUID : {{ selectedEventData.event.id }}</span>
              <button
                type="button"
                class="text-[#8b949e] hover:text-emerald-400 p-0.5"
                @click="copyToClipboard(selectedEventData.event.id, 'ID copié !')"
              >
                <UIcon name="i-heroicons-clipboard-document" class="w-3 h-3" />
              </button>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <button
              v-if="selectedEventData.event.status === 'DEAD_LETTER' || selectedEventData.event.status === 'FAILED'"
              @click="handleReplay(selectedEventData.event.id)"
              :disabled="replayingSingle"
              class="px-2.5 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
            >
              <UIcon name="i-heroicons-arrow-path" class="w-3 h-3" :class="{ 'animate-spin': replayingSingle }" />
              <span>REJOUER</span>
            </button>
            <button @click="showDetailsModal = false" class="text-[#8b949e] hover:text-[#f0f6fc] p-1">
              <UIcon name="i-heroicons-x-mark" class="w-4 h-4" />
            </button>
          </div>
        </div>

        <!-- Onglets Payload & Historique -->
        <div class="space-y-3">
          <div class="flex items-center gap-2 border-b border-[#21262d] pb-2 text-xs">
            <button
              class="px-3 py-1 rounded text-xs transition cursor-pointer"
              :class="activeTab === 'payload' ? 'bg-[#161b22] text-[#f0f6fc] border border-[#30363d] font-semibold' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
              @click="activeTab = 'payload'"
            >
              Charge Utile (JSON)
            </button>
            <button
              class="px-3 py-1 rounded text-xs transition flex items-center gap-1.5 cursor-pointer"
              :class="activeTab === 'attempts' ? 'bg-[#161b22] text-[#f0f6fc] border border-[#30363d] font-semibold' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
              @click="activeTab = 'attempts'"
            >
              <span>Tentatives de Livraison</span>
              <span class="text-[10px] px-1.5 py-0.2 rounded bg-[#090b0e] text-[#8b949e] border border-[#21262d]">
                {{ selectedEventData.attempts.length }}
              </span>
            </button>
          </div>

          <!-- Tab 1 : Payload JSON -->
          <div v-if="activeTab === 'payload'" class="space-y-3">
            <div class="flex items-center justify-between text-xs text-[#8b949e]">
              <span class="truncate mr-2">Destination : <strong class="text-[#f0f6fc]">{{ selectedEventData.event.endpoint_url }}</strong></span>
              <button
                type="button"
                @click="copyToClipboard(JSON.stringify(selectedEventData.event.payload, null, 2), 'JSON copié !')"
                class="px-2 py-0.5 rounded bg-[#161b22] hover:bg-[#1f242c] text-[#f0f6fc] border border-[#21262d] text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <UIcon name="i-heroicons-clipboard-document" class="w-3 h-3" />
                COPIER
              </button>
            </div>
            <pre class="p-3 bg-[#08090d] border border-[#21262d] rounded text-xs text-emerald-400 overflow-x-auto max-h-72">{{ JSON.stringify(selectedEventData.event.payload, null, 2) }}</pre>
          </div>

          <!-- Tab 2 : Historique des Tentatives -->
          <div v-if="activeTab === 'attempts'" class="space-y-2">
            <div v-if="selectedEventData.attempts.length === 0" class="text-xs text-[#6e7681] p-6 text-center">
              Aucune tentative enregistrée. Événement en attente de traitement.
            </div>
            <div
              v-for="att in selectedEventData.attempts"
              :key="att.id"
              class="p-3 rounded bg-[#090b0e] border border-[#21262d] space-y-1.5 text-xs"
            >
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <span class="font-bold text-[#f0f6fc]">#{{ att.attempt_number }}</span>
                  <span class="text-[#30363d]">•</span>
                  <span :class="att.response_status >= 200 && att.response_status < 300 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'">
                    HTTP {{ att.response_status || 'ERR' }}
                  </span>
                  <span class="text-[#30363d]">•</span>
                  <span class="text-sky-400 tabular-nums">{{ att.latency_ms }} ms</span>
                </div>
                <span class="text-[11px] text-[#6e7681] tabular-nums">{{ formatDate(att.created_at || att.attempted_at) }}</span>
              </div>

              <div v-if="att.error_message" class="text-rose-400 bg-rose-950/20 border border-rose-900/30 p-2 rounded text-[11px]">
                {{ att.error_message }}
              </div>

              <div v-if="att.response_body_snippet" class="space-y-1">
                <span class="text-[10px] uppercase tracking-wider text-[#6e7681]">Extrait réponse :</span>
                <pre class="p-2 bg-[#08090d] border border-[#21262d] rounded text-[11px] text-[#8b949e] overflow-x-auto max-h-24">{{ att.response_body_snippet }}</pre>
              </div>
            </div>
          </div>
        </div>

        <!-- Pied de Modal -->
        <div class="flex items-center justify-between pt-3 border-t border-[#21262d] text-xs">
          <span class="text-[11px] text-[#6e7681] truncate">
            IDEMPOTENCY KEY : {{ selectedEventData.event.idempotency_key || 'NONE' }}
          </span>
          <button
            @click="showDetailsModal = false"
            class="px-3 py-1 rounded bg-[#161b22] text-[#8b949e] hover:text-[#f0f6fc] border border-[#21262d] cursor-pointer"
          >
            FERMER
          </button>
        </div>
      </div>
    </UModal>
  </div>
</template>

<script setup lang="ts">
const { apiFetch } = useApi();
const toast = useToast();
const route = useRoute();

const events = ref<any[]>([]);
const totalEvents = ref(0);
const loading = ref(false);
const limit = ref(20);
const offset = ref(0);

const searchQuery = ref('');
const selectedEndpoint = ref('');
const filterStatus = ref('');

const endpoints = ref<any[]>([]);

const showDetailsModal = ref(false);
const selectedEventData = ref<any>(null);
const activeTab = ref<'payload' | 'attempts'>('payload');
const replayingSingle = ref(false);

const statusTabs = [
  { label: 'TOUS', value: '' },
  { label: 'DELIVERED', value: 'DELIVERED' },
  { label: 'PENDING', value: 'PENDING' },
  { label: 'DEAD_LETTER', value: 'DEAD_LETTER' },
  { label: 'FAILED', value: 'FAILED' },
];

const fetchEvents = async () => {
  try {
    loading.value = true;
    let url = `/api/v1/events?limit=${limit.value}&offset=${offset.value}`;
    if (filterStatus.value) url += `&status=${filterStatus.value}`;
    if (selectedEndpoint.value) url += `&endpoint_id=${selectedEndpoint.value}`;
    if (searchQuery.value) url += `&search=${encodeURIComponent(searchQuery.value)}`;

    const res = await apiFetch<any>(url);
    events.value = res.events;
    totalEvents.value = res.total;
  } catch (err) {
    console.error('Erreur chargement events :', err);
  } finally {
    loading.value = false;
  }
};

const fetchEndpoints = async () => {
  try {
    const res = await apiFetch<any>('/api/v1/endpoints');
    endpoints.value = res.endpoints;
  } catch (err) {
    console.error('Erreur chargement endpoints :', err);
  }
};

const openEventDetails = async (id: string) => {
  try {
    showDetailsModal.value = true;
    selectedEventData.value = null;
    const res = await apiFetch<any>(`/api/v1/events/${id}`);
    selectedEventData.value = res;
  } catch (err) {
    toast.add({ title: 'Erreur', description: 'Impossible de charger l\'événement', color: 'red' });
  }
};

const handleReplay = async (id: string) => {
  try {
    replayingSingle.value = true;
    await apiFetch(`/api/v1/events/${id}/replay`, { method: 'POST' });
    toast.add({
      title: 'Rejeu programmé',
      description: 'L\'événement a été réinjecté avec succès.',
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });
    await fetchEvents();
    if (showDetailsModal.value && selectedEventData.value) {
      await openEventDetails(id);
    }
  } catch (err: any) {
    toast.add({
      title: 'Échec du rejeu',
      description: err?.data?.error?.message || 'Erreur lors du rejeu.',
      color: 'red',
    });
  } finally {
    replayingSingle.value = false;
  }
};

const copyToClipboard = async (text: string, msg: string) => {
  try {
    await navigator.clipboard.writeText(text);
    toast.add({ title: msg, color: 'emerald', timeout: 2000 });
  } catch {
    toast.add({ title: 'Échec de copie', color: 'red' });
  }
};

const getStatusBadgeClass = (status: string) => {
  switch (status) {
    case 'DELIVERED':
      return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
    case 'PENDING':
      return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
    case 'DEAD_LETTER':
      return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
    case 'FAILED':
      return 'bg-red-500/10 text-red-400 border-red-500/30';
    default:
      return 'bg-zinc-800 text-zinc-400 border-zinc-700';
  }
};

const getStatusDotClass = (status: string) => {
  switch (status) {
    case 'DELIVERED':
      return 'bg-emerald-400';
    case 'PENDING':
      return 'bg-amber-400 animate-pulse';
    case 'DEAD_LETTER':
      return 'bg-rose-400';
    case 'FAILED':
      return 'bg-red-500';
    default:
      return 'bg-zinc-500';
  }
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

onMounted(async () => {
  await fetchEndpoints();
  if (route.query.id) {
    openEventDetails(route.query.id as string);
  }
  await fetchEvents();
});
</script>
