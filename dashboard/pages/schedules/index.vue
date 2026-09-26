<template>
  <div class="space-y-6">
    <!-- En-tête -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">Tâches Récurrentes (Cron Webhooks)</h1>
        <p class="text-xs text-slate-400 mt-1">Génération automatique de webhooks selon des expressions cron périodiques</p>
      </div>

      <div class="flex items-center gap-3">
        <UButton
          icon="i-heroicons-plus"
          color="emerald"
          size="sm"
          @click="openCreateModal"
        >
          Nouvelle Tâche Cron
        </UButton>
      </div>
    </div>

    <!-- Tableau des Schedules -->
    <div class="bg-[#0d121f] border border-slate-800/80 rounded-xl overflow-hidden shadow-sm">
      <div v-if="loading" class="p-12 text-center text-xs text-slate-500 font-mono">
        Chargement des tâches planifiées...
      </div>
      <div v-else-if="schedules.length === 0" class="p-12 text-center text-xs text-slate-500">
        Aucune tâche cron configurée. Créez votre première planification avec le bouton ci-dessus.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-900/60 text-slate-400 border-b border-slate-800 uppercase font-mono text-[10px] tracking-wider">
            <tr>
              <th class="py-3 px-4">Statut</th>
              <th class="py-3 px-4">Nom de la Tâche</th>
              <th class="py-3 px-4">Expression Cron</th>
              <th class="py-3 px-4">Destination</th>
              <th class="py-3 px-4">Dernière Exécution</th>
              <th class="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/60 font-sans">
            <tr
              v-for="sc in schedules"
              :key="sc.id"
              class="hover:bg-slate-800/30 transition"
            >
              <td class="py-3 px-4">
                <UBadge
                  :color="sc.is_active ? 'emerald' : 'gray'"
                  variant="subtle"
                  size="xs"
                >
                  {{ sc.is_active ? 'ACTIF' : 'SUSPENDU' }}
                </UBadge>
              </td>

              <td class="py-3 px-4 font-semibold text-white">
                {{ sc.name }}
              </td>

              <td class="py-3 px-4 font-mono text-emerald-400 font-bold">
                {{ sc.cron_expression }}
              </td>

              <td class="py-3 px-4 text-slate-300">
                {{ sc.endpoint_name }}
              </td>

              <td class="py-3 px-4 font-mono text-slate-400 text-[11px]">
                {{ sc.last_run_at ? formatDate(sc.last_run_at) : 'En attente...' }}
              </td>

              <td class="py-3 px-4 text-right">
                <UButton
                  icon="i-heroicons-trash"
                  color="red"
                  variant="ghost"
                  size="xs"
                  title="Supprimer la planification"
                  @click="handleDelete(sc.id)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Modal Création de Schedule -->
    <UModal v-model="showCreateModal">
      <div class="p-6 bg-[#0d121f] text-slate-100 rounded-xl space-y-5">
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <UIcon name="i-heroicons-clock" class="w-4 h-4 text-emerald-400" />
            Créer une Tâche Cron (Schedule)
          </h3>
          <UButton icon="i-heroicons-x-mark" color="gray" variant="ghost" size="xs" @click="showCreateModal = false" />
        </div>

        <form @submit.prevent="handleCreateSchedule" class="space-y-4 text-xs">
          <div>
            <label class="block text-slate-300 mb-1 font-medium">Nom de la tâche</label>
            <UInput v-model="form.name" placeholder="ex: Rapport Quotidien 09:00" size="sm" required />
          </div>

          <div>
            <label class="block text-slate-300 mb-1 font-medium">Destination Cible</label>
            <select
              v-model="form.endpointId"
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
            <label class="block text-slate-300 mb-1 font-medium">Expression Cron (5 champs standard)</label>
            <UInput v-model="form.cronExpression" placeholder="ex: */15 * * * * (toutes les 15 min)" font-mono size="sm" required />
            <div class="text-[11px] text-slate-500 mt-1">
              Exemples : <code class="text-emerald-400">*/5 * * * *</code> (5 min), <code class="text-emerald-400">0 * * * *</code> (chaque heure), <code class="text-emerald-400">0 9 * * 1-5</code> (jours ouvrés 9h).
            </div>
          </div>

          <div>
            <label class="block text-slate-300 mb-1 font-medium">Corps du Payload JSON à injecter</label>
            <textarea
              v-model="form.payloadJson"
              rows="3"
              class="w-full font-mono text-[11px] bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-slate-200 focus:border-emerald-500 focus:outline-none"
            ></textarea>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <UButton color="gray" variant="ghost" size="sm" @click="showCreateModal = false">Annuler</UButton>
            <UButton type="submit" color="emerald" size="sm" :loading="creating">Créer la tâche cron</UButton>
          </div>
        </form>
      </div>
    </UModal>
  </div>
</template>

<script setup lang="ts">
const { apiFetch } = useApi();
const toast = useToast();

const schedules = ref<any[]>([]);
const endpoints = ref<any[]>([]);
const loading = ref(false);
const showCreateModal = ref(false);
const creating = ref(false);

const form = reactive({
  name: '',
  endpointId: '',
  cronExpression: '*/15 * * * *',
  payloadJson: '{\n  "action": "daily_report",\n  "system": "cron"\n}',
});

const openCreateModal = () => {
  form.name = '';
  if (endpoints.value.length > 0 && !form.endpointId) {
    form.endpointId = endpoints.value[0].id;
  }
  showCreateModal.value = true;
};

const fetchSchedules = async () => {
  try {
    loading.value = true;
    const res = await apiFetch<any>('/api/v1/schedules');
    schedules.value = res.schedules;
  } catch (err) {
    console.error('Erreur schedules :', err);
  } finally {
    loading.value = false;
  }
};

const fetchEndpoints = async () => {
  try {
    const res = await apiFetch<any>('/api/v1/endpoints');
    endpoints.value = res.endpoints;
  } catch (err) {
    console.error('Erreur endpoints :', err);
  }
};

const handleCreateSchedule = async () => {
  try {
    creating.value = true;
    let payload = {};
    try {
      payload = JSON.parse(form.payloadJson);
    } catch {
      toast.add({ title: 'JSON invalide', color: 'red' });
      return;
    }

    await apiFetch('/api/v1/schedules', {
      method: 'POST',
      body: {
        name: form.name,
        endpoint_id: form.endpointId,
        cron_expression: form.cronExpression,
        payload,
      },
    });

    toast.add({
      title: 'Tâche cron programmée',
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });

    showCreateModal.value = false;
    await fetchSchedules();
  } catch (err: any) {
    toast.add({
      title: 'Erreur de planification',
      description: err?.data?.error?.message || 'Expression invalide.',
      color: 'red',
    });
  } finally {
    creating.value = false;
  }
};

const handleDelete = async (id: string) => {
  if (!confirm('Supprimer cette tâche cron ?')) return;
  try {
    await apiFetch(`/api/v1/schedules/${id}`, { method: 'DELETE' });
    toast.add({ title: 'Tâche supprimée', color: 'emerald' });
    await fetchSchedules();
  } catch (err: any) {
    toast.add({ title: 'Erreur de suppression', color: 'red' });
  }
};

const formatDate = (isoStr: string) => {
  const d = new Date(isoStr);
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

onMounted(() => {
  fetchSchedules();
  fetchEndpoints();
});
</script>
