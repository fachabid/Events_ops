<template>
  <div class="space-y-6">
    <!-- En-tête -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">Explorateur d'Événements</h1>
        <p class="text-sm text-slate-300 mt-1">Inspection détaillée des payloads, cycle de vie et historique des tentatives</p>
      </div>

      <div class="flex items-center gap-3">
        <UButton
          icon="i-heroicons-arrow-path"
          color="gray"
          variant="outline"
          size="sm"
          class="text-slate-300 hover:text-white border-slate-700"
          :loading="loading"
          @click="fetchEvents"
        >
          Actualiser
        </UButton>
      </div>
    </div>

    <!-- Barre de Filtres & Recherche -->
    <div class="bg-[#111827] border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row items-center gap-4 justify-between">
      <!-- Filtres d'état (Tabs segmented) -->
      <div class="flex flex-wrap items-center gap-1.5 w-full md:w-auto">
        <button
          v-for="tab in statusTabs"
          :key="tab.value"
          @click="filterStatus = tab.value; fetchEvents()"
          class="px-3.5 py-1.5 rounded-lg text-xs font-medium transition"
          :class="filterStatus === tab.value
            ? 'bg-slate-800 text-white border border-slate-700 font-semibold shadow-sm'
            : 'text-slate-300 hover:text-white hover:bg-slate-800/40'"
        >
          {{ tab.label }}
        </button>
      </div>

      <!-- Recherche & Endpoint -->
      <div class="flex items-center gap-3 w-full md:w-auto">
        <UInput
          v-model="searchQuery"
          icon="i-heroicons-magnifying-glass"
          placeholder="Rechercher (ID, type, clé)..."
          size="sm"
          class="w-full md:w-64"
          @keyup.enter="fetchEvents"
        />

        <select
          v-model="selectedEndpoint"
          class="select-custom bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:border-teal-500 focus:outline-none"
          @change="fetchEvents"
        >
          <option value="">Toutes les destinations</option>
          <option v-for="ep in endpoints" :key="ep.id" :value="ep.id">
            {{ ep.name }}
          </option>
        </select>
      </div>
    </div>

    <!-- Tableau des Événements -->
    <div class="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden shadow-sm">
      <div v-if="loading" class="p-12 text-center text-xs text-slate-400 font-mono">
        Chargement des événements...
      </div>
      <div v-else-if="events.length === 0" class="p-12 text-center text-xs text-slate-400">
        Aucun événement ne correspond à vos critères de recherche.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-900/80 text-slate-300 border-b border-slate-800 uppercase font-mono text-xs tracking-wider">
            <tr>
              <th class="py-3.5 px-4 font-semibold">Statut</th>
              <th class="py-3.5 px-4 font-semibold">ID Événement</th>
              <th class="py-3.5 px-4 font-semibold">Type</th>
              <th class="py-3.5 px-4 font-semibold">Destination</th>
              <th class="py-3.5 px-4 font-semibold">Tentatives</th>
              <th class="py-3.5 px-4 font-semibold">Date d'Ingestion</th>
              <th class="py-3.5 px-4 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80 font-sans">
            <tr
              v-for="ev in events"
              :key="ev.id"
              class="hover:bg-slate-800/40 transition cursor-pointer"
              @click="openEventDetails(ev.id)"
            >
              <td class="py-3.5 px-4">
                <UBadge
                  :color="getStatusColor(ev.status)"
                  variant="subtle"
                  size="xs"
                  class="font-mono text-[11px] font-semibold"
                >
                  {{ ev.status }}
                </UBadge>
              </td>

              <td class="py-3.5 px-4 font-mono text-slate-300">
                <div class="flex items-center gap-1.5">
                  <span>{{ ev.id.slice(0, 8) }}...</span>
                  <UIcon
                    name="i-heroicons-clipboard-document"
                    class="w-3.5 h-3.5 text-slate-400 hover:text-white transition"
                    title="Copier l'UUID complet"
                    @click.stop="copyToClipboard(ev.id, 'ID copié !')"
                  />
                </div>
              </td>

              <td class="py-3.5 px-4 font-semibold text-white">
                {{ ev.event_type }}
              </td>

              <td class="py-3.5 px-4 text-slate-200">
                {{ ev.endpoint_name }}
              </td>

              <td class="py-3.5 px-4 font-mono">
                <span :class="ev.attempts_count >= ev.max_retries ? 'text-rose-400 font-bold' : 'text-slate-300'">
                  {{ ev.attempts_count }} / {{ ev.max_retries }}
                </span>
              </td>

              <td class="py-3.5 px-4 text-slate-400 text-xs font-mono">
                {{ formatDate(ev.created_at) }}
              </td>

              <td class="py-3.5 px-4 text-right" @click.stop>
                <div class="flex items-center justify-end gap-2">
                  <UButton
                    v-if="ev.status === 'DEAD_LETTER' || ev.status === 'FAILED'"
                    icon="i-heroicons-arrow-path"
                    color="emerald"
                    variant="ghost"
                    size="xs"
                    class="text-emerald-400 hover:text-emerald-300"
                    title="Rejouer cet événement"
                    @click="handleReplay(ev.id)"
                  />
                  <UButton
                    icon="i-heroicons-eye"
                    color="gray"
                    variant="ghost"
                    size="xs"
                    class="text-slate-400 hover:text-white"
                    title="Inspecter le payload et l'historique"
                    @click="openEventDetails(ev.id)"
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination -->
      <div class="p-4 border-t border-slate-800 bg-slate-900/40 flex items-center justify-between text-xs text-slate-300">
        <div>Total : <strong class="text-white">{{ totalEvents }}</strong> événement(s)</div>
        <div class="flex items-center gap-2">
          <UButton
            icon="i-heroicons-chevron-left"
            color="gray"
            variant="ghost"
            size="xs"
            class="text-slate-300 hover:text-white"
            :disabled="offset === 0"
            @click="offset = Math.max(0, offset - limit); fetchEvents()"
          />
          <span class="font-mono text-xs text-slate-300">Page {{ Math.floor(offset / limit) + 1 }}</span>
          <UButton
            icon="i-heroicons-chevron-right"
            color="gray"
            variant="ghost"
            size="xs"
            class="text-slate-300 hover:text-white"
            :disabled="offset + limit >= totalEvents"
            @click="offset += limit; fetchEvents()"
          />
        </div>
      </div>
    </div>

    <!-- Modal d'Inspection Approfondie de l'Événement -->
    <UModal v-model="showDetailsModal" :ui="{ width: 'max-w-4xl' }">
      <div v-if="selectedEventData" class="p-6 bg-[#111827] text-slate-100 rounded-xl space-y-6">
        <!-- En-tête Modal -->
        <div class="flex items-start justify-between border-b border-slate-800 pb-4">
          <div>
            <div class="flex items-center gap-3">
              <h3 class="text-base font-bold text-white">{{ selectedEventData.event.event_type }}</h3>
              <UBadge
                :color="getStatusColor(selectedEventData.event.status)"
                variant="subtle"
                size="xs"
                class="font-mono text-[11px] font-semibold"
              >
                {{ selectedEventData.event.status }}
              </UBadge>
            </div>
            <div class="text-xs font-mono text-slate-400 mt-1 flex items-center gap-2">
              <span>ID : {{ selectedEventData.event.id }}</span>
              <UIcon
                name="i-heroicons-clipboard-document"
                class="w-3.5 h-3.5 text-slate-400 hover:text-white cursor-pointer transition"
                @click="copyToClipboard(selectedEventData.event.id, 'ID copié !')"
              />
            </div>
          </div>

          <div class="flex items-center gap-2">
            <UButton
              v-if="selectedEventData.event.status === 'DEAD_LETTER' || selectedEventData.event.status === 'FAILED'"
              icon="i-heroicons-arrow-path"
              color="emerald"
              size="xs"
              :loading="replayingSingle"
              @click="handleReplay(selectedEventData.event.id)"
            >
              Rejouer maintenant
            </UButton>
            <UButton icon="i-heroicons-x-mark" color="gray" variant="ghost" size="xs" @click="showDetailsModal = false" />
          </div>
        </div>

        <!-- Onglets Payload & Historique des Tentatives -->
        <div class="space-y-4">
          <div class="flex items-center gap-3 border-b border-slate-800 pb-2">
            <button
              class="px-3.5 py-1.5 rounded-lg text-xs font-medium transition"
              :class="activeTab === 'payload' ? 'bg-slate-800 text-white font-semibold border border-slate-700' : 'text-slate-400 hover:text-white hover:bg-slate-800/40'"
              @click="activeTab = 'payload'"
            >
              Corps du Payload (JSON)
            </button>
            <button
              class="px-3.5 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-2"
              :class="activeTab === 'attempts' ? 'bg-slate-800 text-white font-semibold border border-slate-700' : 'text-slate-400 hover:text-white hover:bg-slate-800/40'"
              @click="activeTab = 'attempts'"
            >
              <span>Historique des Tentatives</span>
              <span class="text-xs font-mono px-1.5 py-0.5 rounded bg-slate-900 text-slate-300 border border-slate-700">
                {{ selectedEventData.attempts.length }}
              </span>
            </button>
          </div>

          <!-- Contenu Tab 1 : Payload JSON -->
          <div v-if="activeTab === 'payload'" class="space-y-4">
            <div class="flex items-center justify-between text-xs text-slate-300">
              <span class="truncate mr-2">Destination cible : <strong class="text-white font-mono break-all">{{ selectedEventData.event.endpoint_url }}</strong></span>
              <UButton
                icon="i-heroicons-clipboard-document"
                color="gray"
                variant="ghost"
                size="2xs"
                class="text-slate-300 hover:text-white shrink-0"
                @click="copyToClipboard(JSON.stringify(selectedEventData.event.payload, null, 2), 'JSON copié !')"
              >
                Copier JSON
              </UButton>
            </div>
            <pre class="p-4 bg-slate-950 border border-slate-800 rounded-lg text-xs font-mono text-emerald-400 overflow-x-auto max-h-80">{{ JSON.stringify(selectedEventData.event.payload, null, 2) }}</pre>
          </div>

          <!-- Contenu Tab 2 : Historique des Tentatives -->
          <div v-if="activeTab === 'attempts'" class="space-y-3">
            <div v-if="selectedEventData.attempts.length === 0" class="text-xs text-slate-400 p-6 text-center">
              Aucune tentative enregistrée. L'événement est en attente d'expédition par le worker.
            </div>
            <div
              v-for="att in selectedEventData.attempts"
              :key="att.id"
              class="p-4 rounded-lg bg-slate-900/80 border border-slate-800 space-y-2 text-xs"
            >
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2.5 font-mono">
                  <span class="font-bold text-white">Tentative #{{ att.attempt_number }}</span>
                  <span class="text-slate-600">•</span>
                  <span :class="att.response_status >= 200 && att.response_status < 300 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'">
                    HTTP {{ att.response_status || 'ERR' }}
                  </span>
                  <span class="text-slate-600">•</span>
                  <span class="text-cyan-400">{{ att.latency_ms }} ms</span>
                </div>
                <span class="text-xs text-slate-400 font-mono">{{ formatDate(att.created_at || att.attempted_at) }}</span>
              </div>

              <div v-if="att.error_message" class="text-rose-300 bg-rose-950/30 border border-rose-800/40 p-3 rounded font-mono text-xs">
                {{ att.error_message }}
              </div>

              <div v-if="att.response_body_snippet" class="space-y-1.5">
                <span class="text-xs text-slate-400 font-mono">Extrait réponse serveur :</span>
                <pre class="p-2.5 bg-slate-950 border border-slate-800 rounded font-mono text-xs text-slate-200 overflow-x-auto max-h-28">{{ att.response_body_snippet }}</pre>
              </div>
            </div>
          </div>
        </div>

        <!-- Pied de Modal : Actions -->
        <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-slate-800">
          <span class="text-xs text-slate-500 font-mono truncate">
            UUID : {{ selectedEventData.event.id }}
          </span>

          <div class="flex items-center justify-end gap-2 shrink-0">
            <UButton
              v-if="selectedEventData.event.status === 'DEAD_LETTER' || selectedEventData.event.status === 'FAILED'"
              icon="i-heroicons-arrow-path"
              color="emerald"
              variant="outline"
              size="sm"
              :loading="replayingSingle"
              @click="handleReplay(selectedEventData.event.id)"
            >
              Rejouer maintenant
            </UButton>
            <UButton color="gray" size="sm" class="shrink-0" @click="showDetailsModal = false">Fermer</UButton>
          </div>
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
  { label: 'Tous', value: '' },
  { label: 'Livrés (DELIVERED)', value: 'DELIVERED' },
  { label: 'En attente (PENDING)', value: 'PENDING' },
  { label: 'Dead Letter (DLQ)', value: 'DEAD_LETTER' },
  { label: 'Échecs définitifs', value: 'FAILED' },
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

const getStatusColor = (status: string) => {
  switch (status) {
    case 'DELIVERED':
      return 'emerald';
    case 'PENDING':
      return 'amber';
    case 'DEAD_LETTER':
      return 'rose';
    case 'FAILED':
      return 'red';
    default:
      return 'gray';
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
