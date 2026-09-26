<template>
  <div class="space-y-6">
    <!-- En-tête -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">Piste d'Audit des Opérateurs</h1>
        <p class="text-xs text-slate-400 mt-1">Historique immuable de chaque action réalisée sur la plateforme (Rejeux, Endpoints, Clés, Connexions)</p>
      </div>

      <div class="flex items-center gap-3">
        <UButton
          icon="i-heroicons-arrow-path"
          color="gray"
          variant="outline"
          size="sm"
          :loading="loading"
          @click="fetchLogs"
        >
          Actualiser
        </UButton>
      </div>
    </div>

    <!-- Tableau d'Audit -->
    <div class="bg-[#0d121f] border border-slate-800/80 rounded-xl overflow-hidden shadow-sm">
      <div v-if="loading" class="p-12 text-center text-xs text-slate-500 font-mono">
        Chargement du journal d'audit...
      </div>
      <div v-else-if="logs.length === 0" class="p-12 text-center text-xs text-slate-500">
        Aucune entrée dans la piste d'audit pour le moment.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-900/60 text-slate-400 border-b border-slate-800 uppercase font-mono text-[10px] tracking-wider">
            <tr>
              <th class="py-3 px-4">Date & Heure</th>
              <th class="py-3 px-4">Opérateur</th>
              <th class="py-3 px-4">Action</th>
              <th class="py-3 px-4">Cible</th>
              <th class="py-3 px-4">Adresse IP</th>
              <th class="py-3 px-4 text-right">Détails</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/60 font-sans">
            <tr
              v-for="log in logs"
              :key="log.id"
              class="hover:bg-slate-800/30 transition"
            >
              <td class="py-3 px-4 font-mono text-slate-400 text-[11px] whitespace-nowrap">
                {{ formatDate(log.created_at) }}
              </td>

              <td class="py-3 px-4">
                <div class="font-semibold text-white">{{ log.user_name || 'Système / Anonyme' }}</div>
                <div class="text-[11px] text-slate-500 font-mono">{{ log.user_email || '-' }}</div>
              </td>

              <td class="py-3 px-4">
                <UBadge
                  :color="getActionColor(log.action)"
                  variant="subtle"
                  size="xs"
                  class="font-mono text-[10px]"
                >
                  {{ log.action }}
                </UBadge>
              </td>

              <td class="py-3 px-4 font-mono text-slate-300">
                <span class="text-slate-400 uppercase text-[10px] mr-1">{{ log.target_type }}:</span>
                <span>{{ log.target_id ? log.target_id.slice(0, 8) + '...' : '-' }}</span>
              </td>

              <td class="py-3 px-4 font-mono text-slate-400 text-[11px]">
                {{ log.ip_address || '127.0.0.1' }}
              </td>

              <td class="py-3 px-4 text-right">
                <UButton
                  v-if="log.details && Object.keys(log.details).length > 0"
                  icon="i-heroicons-code-bracket"
                  color="gray"
                  variant="ghost"
                  size="xs"
                  @click="openDetails(log)"
                />
                <span v-else class="text-slate-600 font-mono text-[10px]">-</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination -->
      <div class="p-4 border-t border-slate-800/80 bg-slate-900/30 flex items-center justify-between text-xs text-slate-400">
        <div>Total : {{ totalLogs }} entrée(s) d'audit enregistrée(s)</div>
        <div class="flex items-center gap-2">
          <UButton
            icon="i-heroicons-chevron-left"
            color="gray"
            variant="ghost"
            size="xs"
            :disabled="offset === 0"
            @click="offset = Math.max(0, offset - limit); fetchLogs()"
          />
          <span class="font-mono text-xs">Page {{ Math.floor(offset / limit) + 1 }}</span>
          <UButton
            icon="i-heroicons-chevron-right"
            color="gray"
            variant="ghost"
            size="xs"
            :disabled="offset + limit >= totalLogs"
            @click="offset += limit; fetchLogs()"
          />
        </div>
      </div>
    </div>

    <!-- Modal Détails JSON d'Audit -->
    <UModal v-model="showDetailsModal">
      <div v-if="selectedLog" class="p-6 bg-[#0d121f] text-slate-100 rounded-xl space-y-4">
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 class="text-sm font-bold text-white font-mono flex items-center gap-2">
            <UIcon name="i-heroicons-shield-check" class="w-4 h-4 text-emerald-400" />
            Audit Action : {{ selectedLog.action }}
          </h3>
          <UButton icon="i-heroicons-x-mark" color="gray" variant="ghost" size="xs" @click="showDetailsModal = false" />
        </div>

        <div>
          <label class="block text-slate-400 text-xs mb-1 font-mono">Détails enregistrés :</label>
          <pre class="p-3 bg-slate-950 border border-slate-800 rounded text-xs font-mono text-emerald-400 overflow-x-auto">{{ JSON.stringify(selectedLog.details, null, 2) }}</pre>
        </div>

        <div class="flex justify-end pt-2">
          <UButton color="gray" size="sm" @click="showDetailsModal = false">Fermer</UButton>
        </div>
      </div>
    </UModal>
  </div>
</template>

<script setup lang="ts">
const { apiFetch } = useApi();

const logs = ref<any[]>([]);
const totalLogs = ref(0);
const loading = ref(false);
const limit = ref(25);
const offset = ref(0);

const showDetailsModal = ref(false);
const selectedLog = ref<any>(null);

const fetchLogs = async () => {
  try {
    loading.value = true;
    const res = await apiFetch<any>(`/api/v1/audit-logs?limit=${limit.value}&offset=${offset.value}`);
    logs.value = res.audit_logs;
    totalLogs.value = res.total;
  } catch (err) {
    console.error('Erreur chargement logs :', err);
  } finally {
    loading.value = false;
  }
};

const openDetails = (log: any) => {
  selectedLog.value = log;
  showDetailsModal.value = true;
};

const getActionColor = (action: string) => {
  if (action.includes('REPLAY')) return 'emerald';
  if (action.includes('RESET')) return 'amber';
  if (action.includes('DELETE')) return 'red';
  if (action.includes('LOGIN')) return 'cyan';
  return 'indigo';
};

const formatDate = (isoStr: string) => {
  const d = new Date(isoStr);
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
};

onMounted(() => {
  fetchLogs();
});
</script>
