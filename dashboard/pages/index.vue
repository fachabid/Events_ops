<template>
  <div class="space-y-8">
    <!-- Barre d'actions supérieures -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">Vue d'ensemble</h1>
        <p class="text-xs text-slate-400 mt-1">Supervision de l'ingestion, distribution asynchrone et résilience</p>
      </div>

      <div class="flex items-center gap-3">
        <!-- Rejouer toute la DLQ -->
        <UButton
          v-if="stats?.dlq_events > 0"
          icon="i-heroicons-arrow-path"
          color="red"
          variant="solid"
          size="sm"
          :loading="replayingDlq"
          @click="handleReplayDlq"
        >
          Rejouer toute la DLQ ({{ stats.dlq_events }})
        </UButton>

        <!-- Test Ping Webhook Modal Trigger -->
        <UButton
          icon="i-heroicons-paper-airplane"
          color="emerald"
          variant="solid"
          size="sm"
          @click="showTestModal = true"
        >
          Injecter un événement test
        </UButton>

        <UButton
          icon="i-heroicons-arrow-path"
          color="gray"
          variant="outline"
          size="sm"
          :loading="loadingStats"
          @click="fetchStats"
        />
      </div>
    </div>

    <!-- Grille des Cartes KPIs -->
    <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
      <!-- Total Événements -->
      <div class="bg-[#0d121f] border border-slate-800/80 rounded-xl p-4 flex flex-col justify-between">
        <div class="flex items-center justify-between text-slate-400 text-xs font-medium">
          <span>Total Événements</span>
          <UIcon name="i-heroicons-inbox-stack" class="w-4 h-4 text-slate-500" />
        </div>
        <div class="mt-3">
          <div class="text-2xl font-bold text-white font-mono">{{ stats?.total_events ?? 0 }}</div>
          <div class="text-[11px] text-slate-500 mt-1">Ingérés depuis création</div>
        </div>
      </div>

      <!-- Taux de Succès -->
      <div class="bg-[#0d121f] border border-slate-800/80 rounded-xl p-4 flex flex-col justify-between">
        <div class="flex items-center justify-between text-slate-400 text-xs font-medium">
          <span>Taux de Succès</span>
          <UIcon name="i-heroicons-check-badge" class="w-4 h-4 text-emerald-500" />
        </div>
        <div class="mt-3">
          <div class="text-2xl font-bold text-emerald-400 font-mono">{{ stats?.success_rate_percent ?? 100 }}%</div>
          <div class="text-[11px] text-slate-500 mt-1">{{ stats?.delivered_events ?? 0 }} livrés avec succès</div>
        </div>
      </div>

      <!-- En attente / Retries -->
      <div class="bg-[#0d121f] border border-slate-800/80 rounded-xl p-4 flex flex-col justify-between">
        <div class="flex items-center justify-between text-slate-400 text-xs font-medium">
          <span>En Attente / Retries</span>
          <UIcon name="i-heroicons-clock" class="w-4 h-4 text-amber-500" />
        </div>
        <div class="mt-3">
          <div class="text-2xl font-bold text-amber-400 font-mono">{{ stats?.pending_events ?? 0 }}</div>
          <div class="text-[11px] text-slate-500 mt-1">Backoff exponentiel actif</div>
        </div>
      </div>

      <!-- Dead Letter Queue (DLQ) -->
      <div class="bg-[#0d121f] border rounded-xl p-4 flex flex-col justify-between"
           :class="stats?.dlq_events > 0 ? 'border-red-500/40 bg-red-950/10' : 'border-slate-800/80'">
        <div class="flex items-center justify-between text-slate-400 text-xs font-medium">
          <span :class="stats?.dlq_events > 0 ? 'text-red-400 font-semibold' : ''">Dead Letter Queue</span>
          <UIcon name="i-heroicons-archive-box-x-mark" class="w-4 h-4" :class="stats?.dlq_events > 0 ? 'text-red-400' : 'text-slate-500'" />
        </div>
        <div class="mt-3">
          <div class="text-2xl font-bold font-mono" :class="stats?.dlq_events > 0 ? 'text-red-400' : 'text-slate-300'">
            {{ stats?.dlq_events ?? 0 }}
          </div>
          <div class="text-[11px] text-slate-500 mt-1">Échecs définitifs à rejouer</div>
        </div>
      </div>

      <!-- Coupe-Circuits -->
      <div class="bg-[#0d121f] border rounded-xl p-4 flex flex-col justify-between"
           :class="stats?.tripped_circuits > 0 ? 'border-amber-500/40 bg-amber-950/10' : 'border-slate-800/80'">
        <div class="flex items-center justify-between text-slate-400 text-xs font-medium">
          <span>Coupe-Circuits</span>
          <UIcon name="i-heroicons-bolt-slash" class="w-4 h-4" :class="stats?.tripped_circuits > 0 ? 'text-amber-400' : 'text-slate-500'" />
        </div>
        <div class="mt-3">
          <div class="text-2xl font-bold font-mono" :class="stats?.tripped_circuits > 0 ? 'text-amber-400' : 'text-emerald-400'">
            {{ stats?.tripped_circuits > 0 ? `${stats.tripped_circuits} OUVERT` : '0 OUVERT' }}
          </div>
          <div class="text-[11px] text-slate-500 mt-1">
            {{ stats?.tripped_circuits > 0 ? 'Protection active' : 'Toutes destinations saines' }}
          </div>
        </div>
      </div>

      <!-- Latence Moyenne -->
      <div class="bg-[#0d121f] border border-slate-800/80 rounded-xl p-4 flex flex-col justify-between">
        <div class="flex items-center justify-between text-slate-400 text-xs font-medium">
          <span>Latence Moyenne</span>
          <UIcon name="i-heroicons-chart-bar" class="w-4 h-4 text-cyan-400" />
        </div>
        <div class="mt-3">
          <div class="text-2xl font-bold text-cyan-400 font-mono">{{ stats?.avg_latency_ms ?? 0 }} ms</div>
          <div class="text-[11px] text-slate-500 mt-1">Échantillon 100 tentatives</div>
        </div>
      </div>
    </div>

    <!-- Section Principale : Flux Temps Réel (SSE Ticker) & Activité Récente -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <!-- Colonne Gauche (2/3) : Derniers Événements avec actions -->
      <div class="lg:col-span-2 space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-base font-bold text-white flex items-center gap-2">
            <UIcon name="i-heroicons-queue-list" class="w-5 h-5 text-emerald-400" />
            Événements Récents
          </h2>
          <NuxtLink to="/events" class="text-xs text-emerald-400 hover:text-emerald-300 font-medium flex items-center gap-1">
            Tout voir dans l'Explorateur
            <UIcon name="i-heroicons-arrow-right" class="w-3.5 h-3.5" />
          </NuxtLink>
        </div>

        <div class="bg-[#0d121f] border border-slate-800/80 rounded-xl overflow-hidden shadow-sm">
          <div v-if="loadingEvents" class="p-8 text-center text-xs text-slate-500 font-mono">
            Chargement des événements récents...
          </div>
          <div v-else-if="recentEvents.length === 0" class="p-8 text-center text-xs text-slate-500">
            Aucun événement ingéré pour le moment. Utilisez le bouton "Injecter un événement test" ci-dessus.
          </div>
          <div v-else class="divide-y divide-slate-800/60">
            <div
              v-for="ev in recentEvents"
              :key="ev.id"
              class="p-4 hover:bg-slate-800/30 transition flex items-center justify-between gap-4"
            >
              <div class="flex items-center gap-3 min-w-0">
                <span
                  class="w-2 h-2 rounded-full flex-shrink-0"
                  :class="{
                    'bg-emerald-400': ev.status === 'DELIVERED',
                    'bg-amber-400 animate-pulse': ev.status === 'PENDING',
                    'bg-red-500': ev.status === 'DEAD_LETTER',
                    'bg-rose-600': ev.status === 'FAILED',
                  }"
                />
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <span class="text-xs font-semibold text-white truncate">{{ ev.event_type }}</span>
                    <span class="text-[10px] font-mono text-slate-500 truncate">#{{ ev.id.slice(0, 8) }}</span>
                  </div>
                  <div class="text-[11px] text-slate-400 truncate flex items-center gap-2 mt-0.5">
                    <span>Vers : {{ ev.endpoint_name }}</span>
                    <span>•</span>
                    <span>Tentative {{ ev.attempts_count }}/{{ ev.max_retries }}</span>
                  </div>
                </div>
              </div>

              <div class="flex items-center gap-3 flex-shrink-0">
                <UBadge
                  :color="getStatusColor(ev.status)"
                  variant="subtle"
                  size="xs"
                  class="font-mono text-[10px]"
                >
                  {{ ev.status }}
                </UBadge>
                <NuxtLink :to="`/events?id=${ev.id}`">
                  <UButton icon="i-heroicons-eye" color="gray" variant="ghost" size="xs" />
                </NuxtLink>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Colonne Droite (1/3) : Ticker Live SSE (Tentatives en temps réel) -->
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-base font-bold text-white flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-live-pulse" />
            Flux Temps Réel (Live SSE)
          </h2>
          <span class="text-[11px] font-mono text-slate-500">{{ liveAttempts.length }} récents</span>
        </div>

        <div class="bg-[#0d121f] border border-slate-800/80 rounded-xl p-3 h-[460px] overflow-y-auto space-y-2.5">
          <div v-if="liveAttempts.length === 0" class="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500 text-xs">
            <UIcon name="i-heroicons-signal" class="w-8 h-8 text-slate-600 mb-2 animate-pulse" />
            <div>En attente de livraisons actives...</div>
            <div class="text-[10px] text-slate-600 mt-1">Les tentatives d'envois HTTP s'afficheront ici instantanément.</div>
          </div>

          <transition-group name="list" tag="div" class="space-y-2">
            <div
              v-for="attempt in liveAttempts"
              :key="attempt.id || attempt.eventId + attempt.attemptNumber"
              class="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800/80 text-xs hover:border-slate-700 transition"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="font-semibold text-slate-200 truncate">{{ attempt.eventType }}</span>
                <span
                  class="font-mono text-[10px] px-1.5 py-0.5 rounded font-bold"
                  :class="getHttpStatusBadge(attempt.status)"
                >
                  {{ attempt.status ? `${attempt.status}` : 'ERR' }}
                </span>
              </div>

              <div class="flex items-center justify-between text-[11px] text-slate-400 mt-1.5">
                <span class="truncate max-w-[140px] text-slate-400">{{ attempt.endpointName }}</span>
                <span class="font-mono text-cyan-400 text-[10px]">{{ attempt.latencyMs }} ms</span>
              </div>
            </div>
          </transition-group>
        </div>
      </div>
    </div>

    <!-- Modal d'Injection d'Événement Test -->
    <UModal v-model="showTestModal">
      <div class="p-6 bg-[#0d121f] text-slate-100 rounded-xl space-y-4">
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <UIcon name="i-heroicons-paper-airplane" class="w-4 h-4 text-emerald-400" />
            Injecter un Événement Webhook Test
          </h3>
          <UButton icon="i-heroicons-x-mark" color="gray" variant="ghost" size="xs" @click="showTestModal = false" />
        </div>

        <form @submit.prevent="handleSendTestEvent" class="space-y-4 text-xs">
          <div>
            <label class="block text-slate-300 mb-1 font-medium">Destination (Endpoint Cible)</label>
            <select
              v-model="testForm.endpointId"
              class="w-full bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
              required
            >
              <option value="" disabled>Sélectionnez un endpoint...</option>
              <option v-for="ep in endpoints" :key="ep.id" :value="ep.id">
                {{ ep.name }} ({{ ep.url }})
              </option>
            </select>
          </div>

          <div>
            <label class="block text-slate-300 mb-1 font-medium">Type d'Événement</label>
            <UInput v-model="testForm.eventType" placeholder="ex: payment.succeeded, order.shipped" size="sm" required />
          </div>

          <div>
            <label class="block text-slate-300 mb-1 font-medium">Payload JSON</label>
            <textarea
              v-model="testForm.payloadJson"
              rows="4"
              class="w-full font-mono text-[11px] bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-slate-200 focus:border-emerald-500 focus:outline-none"
            ></textarea>
          </div>

          <div class="flex justify-end gap-2 pt-2 border-t border-slate-800">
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
      return 'red';
    case 'FAILED':
      return 'rose';
    default:
      return 'gray';
  }
};

const getHttpStatusBadge = (status: number | null) => {
  if (!status) return 'bg-rose-500/20 text-rose-400 border border-rose-500/30';
  if (status >= 200 && status < 300) return 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30';
  if (status === 429) return 'bg-purple-500/20 text-purple-400 border border-purple-500/30';
  if (status >= 400 && status < 500) return 'bg-amber-500/20 text-amber-400 border border-amber-500/30';
  return 'bg-red-500/20 text-red-400 border border-red-500/30';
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
