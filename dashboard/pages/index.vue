<template>
  <div class="space-y-6">
    <!-- Barre Supérieure d'Exploitation -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#21262d]">
      <div>
        <h1 class="text-base font-semibold text-[#f0f6fc] tracking-tight flex items-center gap-2">
          Vue d'ensemble opérationnelle
          <span class="text-[10px] font-mono font-normal px-2 py-0.5 rounded bg-[#161b22] text-[#8b949e] border border-[#21262d]">
            SRE CONSOLE
          </span>
        </h1>
        <p class="text-xs text-[#8b949e] mt-0.5 font-mono">Surveillance du worker asynchrone, santé des circuits et flux temps réel</p>
      </div>

      <div class="flex items-center gap-2 flex-wrap">
        <!-- Rejouer la DLQ si présence d'erreurs -->
        <button
          v-if="stats?.dlq_events > 0"
          @click="handleReplayDlq"
          :disabled="replayingDlq"
          class="text-xs font-mono px-3 py-1.5 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
        >
          <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" :class="{ 'animate-spin': replayingDlq }" />
          <span>REJOUER DLQ ({{ stats.dlq_events }})</span>
        </button>

        <!-- Injecter un événement test -->
        <button
          @click="showTestModal = true"
          class="text-xs font-mono px-3 py-1.5 rounded bg-[#161b22] hover:bg-[#1f242c] text-[#f0f6fc] border border-[#30363d] flex items-center gap-1.5 transition cursor-pointer"
        >
          <UIcon name="i-heroicons-paper-airplane" class="w-3.5 h-3.5 text-emerald-400" />
          <span>INJECTER ÉVÉNEMENT</span>
        </button>

        <!-- Rafraîchir -->
        <button
          @click="fetchStats"
          :disabled="loadingStats"
          class="p-1.5 rounded bg-[#161b22] hover:bg-[#1f242c] text-[#8b949e] hover:text-[#f0f6fc] border border-[#21262d] transition disabled:opacity-50 cursor-pointer"
          title="Actualiser la télémétrie"
        >
          <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" :class="{ 'animate-spin': loadingStats }" />
        </button>
      </div>
    </div>

    <!-- Bandeau de Télémétrie SRE (Bande Unifiée Compacte) -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg divide-y md:divide-y-0 md:divide-x divide-[#21262d] grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 shadow-sm">
      <!-- 1. Ingestion Totale -->
      <div class="p-3.5">
        <div class="text-[10px] font-mono uppercase tracking-wider text-[#6e7681]">Total Ingestion</div>
        <div class="text-xl font-bold font-mono text-[#f0f6fc] mt-1 tabular-nums">{{ stats?.total_events ?? 0 }}</div>
        <div class="text-[10px] font-mono text-[#8b949e] mt-0.5">202 Accepted</div>
      </div>

      <!-- 2. En cours / Backoff -->
      <div class="p-3.5">
        <div class="text-[10px] font-mono uppercase tracking-wider text-[#6e7681]">In-Flight / Retry</div>
        <div
          class="text-xl font-bold font-mono mt-1 tabular-nums"
          :class="(stats?.pending_events ?? 0) > 0 ? 'text-amber-400' : 'text-[#f0f6fc]'"
        >
          {{ stats?.pending_events ?? 0 }}
        </div>
        <div class="text-[10px] font-mono text-[#8b949e] mt-0.5">Backoff exponentiel</div>
      </div>

      <!-- 3. Taux de Succès -->
      <div class="p-3.5">
        <div class="text-[10px] font-mono uppercase tracking-wider text-[#6e7681]">Success Rate</div>
        <div class="text-xl font-bold font-mono text-emerald-400 mt-1 tabular-nums">
          {{ stats?.success_rate_percent ?? 100 }}%
        </div>
        <div class="text-[10px] font-mono text-[#8b949e] mt-0.5">{{ stats?.delivered_events ?? 0 }} livrés (2xx)</div>
      </div>

      <!-- 4. Latence Médiane -->
      <div class="p-3.5">
        <div class="text-[10px] font-mono uppercase tracking-wider text-[#6e7681]">Avg Latency</div>
        <div class="text-xl font-bold font-mono text-sky-400 mt-1 tabular-nums">{{ stats?.avg_latency_ms ?? 0 }} ms</div>
        <div class="text-[10px] font-mono text-[#8b949e] mt-0.5">Sur 100 derniers</div>
      </div>

      <!-- 5. Coupe-Circuits -->
      <div class="p-3.5">
        <div class="text-[10px] font-mono uppercase tracking-wider text-[#6e7681]">Circuit Breakers</div>
        <div
          class="text-xl font-bold font-mono mt-1 tabular-nums"
          :class="stats?.tripped_circuits > 0 ? 'text-rose-400' : 'text-emerald-400'"
        >
          {{ stats?.tripped_circuits ?? 0 }}
        </div>
        <div class="text-[10px] font-mono mt-0.5" :class="stats?.tripped_circuits > 0 ? 'text-rose-400 font-semibold' : 'text-[#8b949e]'">
          {{ stats?.tripped_circuits > 0 ? 'CIRCUITS OUVERTS' : 'ALL HEALTHY' }}
        </div>
      </div>

      <!-- 6. Dead Letter Queue -->
      <div class="p-3.5" :class="stats?.dlq_events > 0 ? 'bg-rose-950/20' : ''">
        <div class="text-[10px] font-mono uppercase tracking-wider" :class="stats?.dlq_events > 0 ? 'text-rose-400 font-bold' : 'text-[#6e7681]'">
          DLQ Backlog
        </div>
        <div
          class="text-xl font-bold font-mono mt-1 tabular-nums"
          :class="stats?.dlq_events > 0 ? 'text-rose-400 font-bold' : 'text-[#8b949e]'"
        >
          {{ stats?.dlq_events ?? 0 }}
        </div>
        <div class="text-[10px] font-mono mt-0.5" :class="stats?.dlq_events > 0 ? 'text-rose-300 font-semibold' : 'text-[#6e7681]'">
          {{ stats?.dlq_events > 0 ? 'Échecs épuisés' : 'Aucun échec bloqué' }}
        </div>
      </div>
    </div>

    <!-- Section Principale : Tableau d'Ingénierie & Terminal Live Telemetry -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <!-- Colonne Gauche (2/3) : Table des Derniers Événements -->
      <div class="lg:col-span-2 space-y-3">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="text-xs font-mono font-semibold uppercase tracking-wider text-[#f0f6fc]">Derniers Événements</span>
            <span class="text-[10px] font-mono px-1.5 py-0.2 rounded bg-[#161b22] text-[#8b949e] border border-[#21262d]">{{ recentEvents.length }}</span>
          </div>
          <NuxtLink to="/events" class="text-xs font-mono text-emerald-400 hover:text-emerald-300 flex items-center gap-1 transition">
            <span>EXPLORATEUR COMPLET</span>
            <UIcon name="i-heroicons-arrow-right" class="w-3 h-3" />
          </NuxtLink>
        </div>

        <div class="bg-[#0d1117] border border-[#21262d] rounded-lg overflow-hidden">
          <div v-if="loadingEvents" class="p-8 text-center text-xs font-mono text-[#8b949e]">
            Lecture du registre d'événements...
          </div>
          <div v-else-if="recentEvents.length === 0" class="p-8 text-center text-xs font-mono text-[#8b949e]">
            Aucun événement ingéré pour le moment.
          </div>
          <div v-else class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="border-b border-[#21262d] bg-[#090b0e] text-[10px] font-mono text-[#6e7681] uppercase tracking-wider">
                  <th class="py-2 px-3">Status</th>
                  <th class="py-2 px-3">Type</th>
                  <th class="py-2 px-3">Endpoint</th>
                  <th class="py-2 px-3 text-right">Retries</th>
                  <th class="py-2 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#21262d] text-xs font-mono">
                <tr
                  v-for="ev in recentEvents"
                  :key="ev.id"
                  class="hover:bg-[#161b22]/50 transition group"
                >
                  <!-- Status Tag -->
                  <td class="py-2.5 px-3 whitespace-nowrap">
                    <span
                      class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono font-semibold border"
                      :class="getStatusBadgeClass(ev.status)"
                    >
                      <span class="w-1.5 h-1.5 rounded-full" :class="getStatusDotClass(ev.status)"></span>
                      {{ ev.status }}
                    </span>
                  </td>

                  <!-- Type & ID -->
                  <td class="py-2.5 px-3 min-w-[140px]">
                    <div class="font-medium text-[#f0f6fc] text-xs truncate">{{ ev.event_type }}</div>
                    <div class="text-[10px] text-[#6e7681] truncate">#{{ ev.id.slice(0, 8) }}</div>
                  </td>

                  <!-- Target Endpoint -->
                  <td class="py-2.5 px-3 text-[#8b949e] truncate max-w-[180px]">
                    <span class="text-[#f0f6fc]">{{ ev.endpoint_name }}</span>
                  </td>

                  <!-- Tentatives -->
                  <td class="py-2.5 px-3 text-right text-[#8b949e] tabular-nums whitespace-nowrap">
                    {{ ev.attempts_count }} / {{ ev.max_retries }}
                  </td>

                  <!-- Action -->
                  <td class="py-2.5 px-3 text-right whitespace-nowrap">
                    <NuxtLink
                      :to="`/events?id=${ev.id}`"
                      class="text-[11px] font-mono text-[#8b949e] hover:text-emerald-400 inline-flex items-center gap-1 transition"
                    >
                      <span>INSPECT</span>
                      <UIcon name="i-heroicons-arrow-top-right-on-square" class="w-3 h-3" />
                    </NuxtLink>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Colonne Droite (1/3) : Terminal Live Telemetry SSE -->
      <div class="space-y-3">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="relative flex h-2 w-2">
              <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span class="relative inline-flex rounded-full h-2 w-2 bg-emerald-400"></span>
            </span>
            <span class="text-xs font-mono font-semibold uppercase tracking-wider text-[#f0f6fc]">Telemetry Feed</span>
          </div>
          <span class="text-[10px] font-mono text-[#6e7681]">{{ liveAttempts.length }} captures</span>
        </div>

        <div class="bg-[#08090d] border border-[#21262d] rounded-lg p-2.5 h-[440px] overflow-y-auto space-y-1.5 font-mono text-xs">
          <div v-if="liveAttempts.length === 0" class="h-full flex flex-col items-center justify-center text-center p-6 text-[#6e7681]">
            <UIcon name="i-heroicons-signal" class="w-6 h-6 text-[#30363d] mb-2" />
            <div class="text-[#8b949e] text-xs font-mono">En attente d'expéditions...</div>
            <div class="text-[10px] text-[#6e7681] mt-1">Le worker diffuse chaque essai HTTP en direct.</div>
          </div>

          <transition-group name="list" tag="div" class="space-y-1.5">
            <div
              v-for="attempt in liveAttempts"
              :key="attempt.id || attempt.eventId + attempt.attemptNumber"
              class="p-2 rounded bg-[#0d1117] border border-[#21262d] hover:border-[#30363d] transition"
            >
              <div class="flex items-center justify-between gap-1 text-[11px]">
                <span class="text-[#f0f6fc] font-semibold truncate">{{ attempt.eventType }}</span>
                <span
                  class="px-1.5 py-0.2 rounded text-[10px] font-bold border tabular-nums"
                  :class="getHttpStatusBadge(attempt.status)"
                >
                  {{ attempt.status ? `${attempt.status}` : 'ERR' }}
                </span>
              </div>

              <div class="flex items-center justify-between text-[10px] text-[#6e7681] mt-1">
                <span class="truncate max-w-[130px] text-[#8b949e]">{{ attempt.endpointName }}</span>
                <span class="tabular-nums" :class="attempt.latencyMs > 500 ? 'text-amber-400' : 'text-emerald-400'">
                  {{ attempt.latencyMs }}ms
                </span>
              </div>
            </div>
          </transition-group>
        </div>
      </div>
    </div>

    <!-- Modal d'Injection d'Événement Test -->
    <UModal v-model="showTestModal">
      <div class="p-5 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-4 font-mono">
        <div class="flex items-center justify-between border-b border-[#21262d] pb-3">
          <div class="flex items-center gap-2">
            <div class="w-5 h-5 rounded bg-[#161b22] border border-[#30363d] flex items-center justify-center text-emerald-400">
              <UIcon name="i-heroicons-paper-airplane" class="w-3 h-3" />
            </div>
            <h3 class="text-xs font-semibold uppercase tracking-wider text-[#f0f6fc]">Injecter un webhook test</h3>
          </div>
          <button @click="showTestModal = false" class="text-[#8b949e] hover:text-[#f0f6fc] p-1">
            <UIcon name="i-heroicons-x-mark" class="w-4 h-4" />
          </button>
        </div>

        <form @submit.prevent="handleSendTestEvent" class="space-y-3 text-xs">
          <div>
            <label class="block text-[10px] uppercase tracking-wider text-[#8b949e] mb-1">Destination (Endpoint)</label>
            <select
              v-model="testForm.endpointId"
              class="w-full bg-[#161b22] border border-[#30363d] rounded p-2 text-xs text-[#f0f6fc] focus:border-emerald-500 focus:outline-none"
              required
            >
              <option value="" disabled>Sélectionner un endpoint cible...</option>
              <option v-for="ep in endpoints" :key="ep.id" :value="ep.id">
                {{ ep.name }} ({{ ep.url }})
              </option>
            </select>
          </div>

          <div>
            <label class="block text-[10px] uppercase tracking-wider text-[#8b949e] mb-1">Type d'Événement (event_type)</label>
            <input
              v-model="testForm.eventType"
              placeholder="ex: order.created, invoice.paid"
              class="w-full bg-[#161b22] border border-[#30363d] rounded p-2 text-xs text-[#f0f6fc] focus:border-emerald-500 focus:outline-none"
              required
            />
          </div>

          <div>
            <label class="block text-[10px] uppercase tracking-wider text-[#8b949e] mb-1">Payload JSON</label>
            <textarea
              v-model="testForm.payloadJson"
              rows="4"
              class="w-full bg-[#08090d] border border-[#30363d] rounded p-2 text-xs text-emerald-400 font-mono focus:border-emerald-500 focus:outline-none"
            ></textarea>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-[#21262d]">
            <button
              type="button"
              @click="showTestModal = false"
              class="px-3 py-1.5 rounded bg-[#161b22] text-[#8b949e] hover:text-[#f0f6fc] text-xs font-mono transition cursor-pointer"
            >
              ANNULER
            </button>
            <button
              type="submit"
              :disabled="sendingTest"
              class="px-3 py-1.5 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-mono font-semibold transition disabled:opacity-50 cursor-pointer"
            >
              {{ sendingTest ? 'ENVOI...' : 'INJECTER (202 ACCEPTED)' }}
            </button>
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

const getHttpStatusBadge = (status: number | null) => {
  if (!status) return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
  if (status >= 200 && status < 300) return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
  if (status === 429) return 'bg-purple-500/10 text-purple-400 border-purple-500/30';
  if (status >= 400 && status < 500) return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
  return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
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
  transition: all 0.2s ease;
}
.list-enter-from {
  opacity: 0;
  transform: translateY(-4px);
}
.list-leave-to {
  opacity: 0;
  transform: scale(0.98);
}
</style>
