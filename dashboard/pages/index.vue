<template>
  <div class="space-y-8">
    <!-- Barre d'actions supérieures -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">Vue d'ensemble opérationnelle</h1>
        <p class="text-sm text-slate-300 mt-1">Supervision de la file de distribution, santé des flux asynchrones et résilience</p>
      </div>

      <div class="flex items-center gap-3">
        <!-- Rejouer toute la DLQ si des échecs sont présents -->
        <UButton
          v-if="stats?.dlq_events > 0"
          icon="i-heroicons-arrow-path"
          color="red"
          variant="solid"
          size="sm"
          :loading="replayingDlq"
          @click="handleReplayDlq"
        >
          Rejouer le DLQ ({{ stats.dlq_events }})
        </UButton>

        <!-- Test Ping Webhook Modal Trigger -->
        <UButton
          icon="i-heroicons-paper-airplane"
          color="gray"
          variant="solid"
          size="sm"
          class="bg-slate-800 hover:bg-slate-700 text-white border border-slate-700"
          @click="showTestModal = true"
        >
          Injecter un événement test
        </UButton>

        <UButton
          icon="i-heroicons-arrow-path"
          color="gray"
          variant="outline"
          size="sm"
          class="text-slate-300 hover:text-white border-slate-700"
          :loading="loadingStats"
          @click="fetchStats"
        />
      </div>
    </div>

    <!-- Grille des Cartes KPIs organisée par domaines opérationnels -->
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
      <!-- 1. Volume & File d'attente -->
      <div class="bg-[#111827] border border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold text-slate-400 uppercase tracking-wider">Volume & File d'Attente</span>
          <UIcon name="i-heroicons-inbox-stack" class="w-4 h-4 text-slate-400" />
        </div>
        <div class="grid grid-cols-2 gap-4 pt-1">
          <div>
            <div class="text-xs text-slate-400">Total Événements</div>
            <div class="text-2xl font-bold text-white font-mono mt-1">{{ stats?.total_events ?? 0 }}</div>
            <div class="text-xs text-slate-400 mt-1">Ingérés au total</div>
          </div>
          <div class="border-l border-slate-800 pl-4">
            <div class="text-xs text-slate-400">En cours / Retries</div>
            <div class="text-2xl font-bold text-amber-400 font-mono mt-1">{{ stats?.pending_events ?? 0 }}</div>
            <div class="text-xs text-slate-400 mt-1">Backoff actif</div>
          </div>
        </div>
      </div>

      <!-- 2. Santé & Performance -->
      <div class="bg-[#111827] border border-slate-800 rounded-xl p-5 shadow-sm space-y-4">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold text-slate-400 uppercase tracking-wider">Santé & Performance</span>
          <UIcon name="i-heroicons-check-badge" class="w-4 h-4 text-slate-400" />
        </div>
        <div class="grid grid-cols-2 gap-4 pt-1">
          <div>
            <div class="text-xs text-slate-400">Taux de Succès</div>
            <div class="text-2xl font-bold text-emerald-400 font-mono mt-1">{{ stats?.success_rate_percent ?? 100 }}%</div>
            <div class="text-xs text-slate-400 mt-1">{{ stats?.delivered_events ?? 0 }} livrés</div>
          </div>
          <div class="border-l border-slate-800 pl-4">
            <div class="text-xs text-slate-400">Latence Moyenne</div>
            <div class="text-2xl font-bold text-cyan-400 font-mono mt-1">{{ stats?.avg_latency_ms ?? 0 }} ms</div>
            <div class="text-xs text-slate-400 mt-1">Sur 100 envois</div>
          </div>
        </div>
      </div>

      <!-- 3. Résilience & Coupe-Circuits -->
      <div class="bg-[#111827] border rounded-xl p-5 shadow-sm space-y-4 transition"
           :class="stats?.dlq_events > 0 ? 'border-rose-500/50 bg-rose-950/20' : 'border-slate-800'">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold uppercase tracking-wider"
                :class="stats?.dlq_events > 0 ? 'text-rose-300' : 'text-slate-400'">
            Résilience & Triage
          </span>
          <UIcon name="i-heroicons-shield-exclamation" class="w-4 h-4"
                 :class="stats?.dlq_events > 0 ? 'text-rose-400' : 'text-slate-400'" />
        </div>
        <div class="grid grid-cols-2 gap-4 pt-1">
          <div>
            <div class="text-xs" :class="stats?.dlq_events > 0 ? 'text-rose-200' : 'text-slate-400'">Dead Letter Queue</div>
            <div class="text-2xl font-bold font-mono mt-1" :class="stats?.dlq_events > 0 ? 'text-rose-400 font-bold' : 'text-white'">
              {{ stats?.dlq_events ?? 0 }}
            </div>
            <div class="text-xs mt-1" :class="stats?.dlq_events > 0 ? 'text-rose-300' : 'text-slate-400'">
              {{ stats?.dlq_events > 0 ? 'Rejeu requis' : 'Aucun échec bloqué' }}
            </div>
          </div>
          <div class="border-l border-slate-800 pl-4">
            <div class="text-xs text-slate-400">Coupe-Circuits</div>
            <div class="text-2xl font-bold font-mono mt-1" :class="stats?.tripped_circuits > 0 ? 'text-amber-400' : 'text-emerald-400'">
              {{ stats?.tripped_circuits ?? 0 }}
            </div>
            <div class="text-xs text-slate-400 mt-1">
              {{ stats?.tripped_circuits > 0 ? 'Circuit ouvert' : 'Tous opérationnels' }}
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Section Principale : Flux Temps Réel & Activité Récente -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <!-- Colonne Gauche (2/3) : Derniers Événements avec actions -->
      <div class="lg:col-span-2 space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-base font-semibold text-white flex items-center gap-2">
            <UIcon name="i-heroicons-queue-list" class="w-5 h-5 text-teal-400" />
            Événements Récents
          </h2>
          <NuxtLink to="/events" class="text-xs text-teal-400 hover:text-teal-300 font-medium flex items-center gap-1.5 transition">
            Consulter l'Explorateur complet
            <UIcon name="i-heroicons-arrow-right" class="w-3.5 h-3.5" />
          </NuxtLink>
        </div>

        <div class="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden shadow-sm">
          <div v-if="loadingEvents" class="p-12 text-center text-xs text-slate-400 font-mono">
            Chargement des événements récents...
          </div>
          <div v-else-if="recentEvents.length === 0" class="p-12 text-center text-xs text-slate-400">
            Aucun événement ingéré pour le moment. Utilisez le bouton "Injecter un événement test" ci-dessus.
          </div>
          <div v-else class="divide-y divide-slate-800/80">
            <div
              v-for="ev in recentEvents"
              :key="ev.id"
              class="p-4 hover:bg-slate-800/40 transition flex items-center justify-between gap-4"
            >
              <div class="flex items-center gap-3.5 min-w-0">
                <span
                  class="w-2.5 h-2.5 rounded-full flex-shrink-0"
                  :class="{
                    'bg-emerald-400': ev.status === 'DELIVERED',
                    'bg-amber-400 animate-pulse': ev.status === 'PENDING',
                    'bg-rose-500': ev.status === 'DEAD_LETTER',
                    'bg-red-600': ev.status === 'FAILED',
                  }"
                />
                <div class="min-w-0">
                  <div class="flex items-center gap-2.5">
                    <span class="text-sm font-semibold text-white truncate">{{ ev.event_type }}</span>
                    <span class="text-xs font-mono text-slate-400 truncate">#{{ ev.id.slice(0, 8) }}</span>
                  </div>
                  <div class="text-xs text-slate-300 truncate flex items-center gap-2 mt-1">
                    <span>Vers : <strong class="text-slate-200">{{ ev.endpoint_name }}</strong></span>
                    <span class="text-slate-600">•</span>
                    <span class="text-slate-400">Tentative {{ ev.attempts_count }}/{{ ev.max_retries }}</span>
                  </div>
                </div>
              </div>

              <div class="flex items-center gap-3 flex-shrink-0">
                <UBadge
                  :color="getStatusColor(ev.status)"
                  variant="subtle"
                  size="xs"
                  class="font-mono text-[11px] font-semibold"
                >
                  {{ ev.status }}
                </UBadge>
                <NuxtLink :to="`/events?id=${ev.id}`">
                  <UButton icon="i-heroicons-arrow-top-right-on-square" color="gray" variant="ghost" size="xs" class="text-slate-400 hover:text-white" />
                </NuxtLink>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Colonne Droite (1/3) : Ticker Live SSE (Tentatives en temps réel) -->
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-base font-semibold text-white flex items-center gap-2">
            <span class="w-2 h-2 rounded-full bg-emerald-400" />
            Télémétrie en Direct (Live SSE)
          </h2>
          <span class="text-xs text-slate-400">{{ liveAttempts.length }} récents</span>
        </div>

        <div class="bg-[#111827] border border-slate-800 rounded-xl p-3 h-[460px] overflow-y-auto space-y-2.5">
          <div v-if="liveAttempts.length === 0" class="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400 text-xs">
            <UIcon name="i-heroicons-signal" class="w-8 h-8 text-slate-600 mb-2" />
            <div class="text-slate-300 font-medium">En attente d'expéditions actives...</div>
            <div class="text-xs text-slate-500 mt-1">Les tentatives d'envois HTTP s'afficheront ici instantanément.</div>
          </div>

          <transition-group name="list" tag="div" class="space-y-2">
            <div
              v-for="attempt in liveAttempts"
              :key="attempt.id || attempt.eventId + attempt.attemptNumber"
              class="p-3 rounded-lg bg-slate-900/80 border border-slate-800 text-xs hover:border-slate-700 transition"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="font-medium text-slate-100 truncate">{{ attempt.eventType }}</span>
                <span
                  class="font-mono text-xs px-2 py-0.5 rounded font-bold"
                  :class="getHttpStatusBadge(attempt.status)"
                >
                  {{ attempt.status ? `${attempt.status}` : 'ERR' }}
                </span>
              </div>

              <div class="flex items-center justify-between text-xs text-slate-300 mt-2">
                <span class="truncate max-w-[150px] text-slate-400">{{ attempt.endpointName }}</span>
                <span class="font-mono text-cyan-400">{{ attempt.latencyMs }} ms</span>
              </div>
            </div>
          </transition-group>
        </div>
      </div>
    </div>

    <!-- Modal d'Injection d'Événement Test -->
    <UModal v-model="showTestModal">
      <div class="p-6 bg-[#111827] text-slate-100 rounded-xl space-y-5">
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <UIcon name="i-heroicons-paper-airplane" class="w-4 h-4 text-teal-400" />
            Injecter un Événement Webhook Test
          </h3>
          <UButton icon="i-heroicons-x-mark" color="gray" variant="ghost" size="xs" @click="showTestModal = false" />
        </div>

        <form @submit.prevent="handleSendTestEvent" class="space-y-4 text-xs">
          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">Destination Cible (Endpoint)</label>
            <select
              v-model="testForm.endpointId"
              class="select-custom w-full bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-100 focus:border-teal-500 focus:outline-none"
              required
            >
              <option value="" disabled>Sélectionnez un endpoint...</option>
              <option v-for="ep in endpoints" :key="ep.id" :value="ep.id">
                {{ ep.name }} ({{ ep.url }})
              </option>
            </select>
          </div>

          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">Type d'Événement (event_type)</label>
            <UInput v-model="testForm.eventType" placeholder="ex: payment.succeeded, order.shipped" size="sm" required />
          </div>

          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">Payload JSON</label>
            <textarea
              v-model="testForm.payloadJson"
              rows="4"
              class="w-full font-mono text-xs bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-slate-200 focus:border-teal-500 focus:outline-none"
            ></textarea>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <UButton color="gray" variant="ghost" size="sm" @click="showTestModal = false">Annuler</UButton>
            <UButton type="submit" color="emerald" size="sm" :loading="sendingTest">Injecter (202 Accepted)</UButton>
          </div>
        </form>
      </div>
    </UModal>
  </div>
</template>

<script setup lang="ts">
const { apiFetch } = useApi();
const { liveAttempts } = useEventsStream();
const toast = useToast();

const stats = ref<any>(null);
const loadingStats = ref(false);
const recentEvents = ref<any[]>([]);
const loadingEvents = ref(false);
const replayingDlq = ref(false);

const endpoints = ref<any[]>([]);
const showTestModal = ref(false);
const sendingTest = ref(false);
const testForm = reactive({
  endpointId: '',
  eventType: 'payment.succeeded',
  payloadJson: '{\n  "amount": 4900,\n  "currency": "EUR",\n  "customer_id": "cus_99482"\n}',
});

const fetchStats = async () => {
  try {
    loadingStats.value = true;
    const res = await apiFetch<any>('/api/v1/stats/overview');
    stats.value = res.stats;
  } catch (err) {
    console.error('Erreur chargement stats :', err);
  } finally {
    loadingStats.value = false;
  }
};

const fetchRecentEvents = async () => {
  try {
    loadingEvents.value = true;
    const res = await apiFetch<any>('/api/v1/events?limit=8');
    recentEvents.value = res.events;
  } catch (err) {
    console.error('Erreur chargement récents :', err);
  } finally {
    loadingEvents.value = false;
  }
};

const fetchEndpoints = async () => {
  try {
    const res = await apiFetch<any>('/api/v1/endpoints');
    endpoints.value = res.endpoints;
    if (endpoints.value.length > 0 && !testForm.endpointId) {
      testForm.endpointId = endpoints.value[0].id;
    }
  } catch (err) {
    console.error('Erreur chargement endpoints :', err);
  }
};

const handleReplayDlq = async () => {
  try {
    replayingDlq.value = true;
    const res = await apiFetch<any>('/api/v1/events/replay-dlq', { method: 'POST' });
    toast.add({
      title: 'Rejeu DLQ déclenché',
      description: res.message,
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });
    await fetchStats();
    await fetchRecentEvents();
  } catch (err: any) {
    toast.add({
      title: 'Échec du rejeu',
      description: err?.data?.error?.message || 'Erreur lors du rejeu.',
      color: 'red',
      icon: 'i-heroicons-x-circle',
    });
  } finally {
    replayingDlq.value = false;
  }
};

const handleSendTestEvent = async () => {
  try {
    sendingTest.value = true;
    let payload = {};
    try {
      payload = JSON.parse(testForm.payloadJson);
    } catch {
      toast.add({ title: 'JSON invalide', color: 'red' });
      return;
    }

    await apiFetch('/api/v1/events', {
      method: 'POST',
      body: {
        endpoint_id: testForm.endpointId,
        event_type: testForm.eventType,
        payload,
      },
    });

    toast.add({
      title: 'Événement accepté (202)',
      description: 'L\'événement a été ingéré et le worker asynchrone a été notifié.',
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });

    showTestModal.value = false;
    await fetchStats();
    await fetchRecentEvents();
  } catch (err: any) {
    toast.add({
      title: 'Erreur d\'ingestion',
      description: err?.data?.error?.message || 'Échec d\'envoi.',
      color: 'red',
    });
  } finally {
    sendingTest.value = false;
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

const getHttpStatusBadge = (status: number | null) => {
  if (!status) return 'bg-rose-500/20 text-rose-300 border border-rose-500/40';
  if (status >= 200 && status < 300) return 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40';
  if (status === 429) return 'bg-purple-500/20 text-purple-300 border border-purple-500/40';
  if (status >= 400 && status < 500) return 'bg-amber-500/20 text-amber-300 border border-amber-500/40';
  return 'bg-rose-500/20 text-rose-300 border border-rose-500/40';
};

onMounted(() => {
  fetchStats();
  fetchRecentEvents();
  fetchEndpoints();
});
</script>

<style scoped>
.list-enter-active,
.list-leave-active {
  transition: all 0.3s ease;
}
.list-enter-from {
  opacity: 0;
  transform: translateY(-10px);
}
.list-leave-to {
  opacity: 0;
  transform: scale(0.95);
}
</style>
