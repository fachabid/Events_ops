<template>
  <div class="space-y-6">
    <!-- En-tête -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">Tâches Récurrentes (Cron Webhooks)</h1>
        <p class="text-xs text-slate-400 mt-1">Génération automatique et déclenchement garanti de webhooks selon un planning défini</p>
      </div>

      <div class="flex items-center gap-3">
        <UButton
          icon="i-heroicons-arrow-path"
          color="gray"
          variant="outline"
          size="sm"
          :loading="loading"
          @click="fetchSchedules"
        >
          Actualiser
        </UButton>
        <UButton
          icon="i-heroicons-plus"
          color="emerald"
          size="sm"
          @click="openCreateModal"
        >
          Nouvelle Tâche Planifiée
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
              <th class="py-3 px-4">Fréquence & Expression</th>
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
                <div>{{ sc.name }}</div>
                <div class="text-[11px] text-slate-400 font-mono mt-0.5">event: {{ sc.event_type || 'cron.tick' }}</div>
              </td>

              <td class="py-3 px-4">
                <div class="flex items-center gap-2">
                  <span class="font-medium text-slate-200">{{ humanizeCron(sc.cron_expression) }}</span>
                  <UBadge color="gray" variant="subtle" size="xs" class="font-mono text-[10px]">
                    {{ sc.cron_expression }}
                  </UBadge>
                </div>
              </td>

              <td class="py-3 px-4 text-slate-300">
                <div class="font-medium">{{ sc.endpoint_name }}</div>
                <div class="text-[11px] text-slate-400 font-mono truncate max-w-xs">{{ sc.endpoint_url }}</div>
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

    <!-- Modal Création de Schedule avec Générateur Visuel de Fréquence -->
    <UModal v-model="showCreateModal" :ui="{ width: 'max-w-xl' }">
      <div class="p-6 bg-[#0d121f] text-slate-100 rounded-xl space-y-5">
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <UIcon name="i-heroicons-clock" class="w-4 h-4 text-emerald-400" />
            Planifier un Webhook Récurrent
          </h3>
          <UButton icon="i-heroicons-x-mark" color="gray" variant="ghost" size="xs" @click="showCreateModal = false" />
        </div>

        <form @submit.prevent="handleCreateSchedule" class="space-y-4 text-xs">
          <div>
            <label class="block text-slate-300 mb-1 font-medium">Nom de la tâche récurrente</label>
            <UInput v-model="form.name" placeholder="ex: Synchronisation des Commandes Nuit" size="sm" required />
          </div>

          <div>
            <label class="block text-slate-300 mb-1 font-medium">Type d'Événement (event_type)</label>
            <UInput v-model="form.eventType" placeholder="ex: sync.orders ou report.daily" size="sm" required font-mono />
          </div>

          <div>
            <label class="block text-slate-300 mb-1 font-medium">Destination Cible (Endpoint)</label>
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

          <!-- Constructeur Visuel de Fréquence (Visual Cron Builder) -->
          <div class="border border-slate-800 rounded-xl p-4 bg-slate-950/60 space-y-3">
            <div class="flex items-center justify-between">
              <label class="text-slate-200 font-semibold flex items-center gap-1.5">
                <UIcon name="i-heroicons-calendar-days" class="w-4 h-4 text-emerald-400" />
                Fréquence d'exécution
              </label>
              <span class="text-[10px] text-emerald-400 font-mono uppercase bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                Générateur Visuel
              </span>
            </div>

            <!-- Choix du Preset -->
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                v-for="preset in frequencyPresets"
                :key="preset.id"
                class="p-2 rounded-lg border text-left transition flex flex-col justify-between h-14"
                :class="[
                  selectedPreset === preset.id
                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-400 font-medium'
                    : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-300'
                ]"
                @click="selectPreset(preset.id)"
              >
                <div class="text-[11px] leading-tight font-medium">{{ preset.label }}</div>
                <div class="text-[9px] font-mono opacity-60">{{ preset.badge }}</div>
              </button>
            </div>

            <!-- Paramètres contextuels : Heure & Jour -->
            <div v-if="selectedPreset === 'daily' || selectedPreset === 'workdays'" class="pt-2 flex items-center gap-3">
              <label class="text-slate-400">Heure de déclenchement :</label>
              <input
                type="time"
                v-model="timeOfDay"
                class="bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none font-mono"
                @input="updateComputedCron"
              />
              <span class="text-[11px] text-slate-500">(UTC)</span>
            </div>

            <div v-else-if="selectedPreset === 'weekly'" class="pt-2 flex flex-wrap items-center gap-3">
              <label class="text-slate-400">Chaque :</label>
              <select
                v-model="dayOfWeek"
                class="bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
                @change="updateComputedCron"
              >
                <option value="1">Lundi</option>
                <option value="2">Mardi</option>
                <option value="3">Mercredi</option>
                <option value="4">Jeudi</option>
                <option value="5">Vendredi</option>
                <option value="6">Samedi</option>
                <option value="0">Dimanche</option>
              </select>

              <label class="text-slate-400">à :</label>
              <input
                type="time"
                v-model="timeOfDay"
                class="bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none font-mono"
                @input="updateComputedCron"
              />
              <span class="text-[11px] text-slate-500">(UTC)</span>
            </div>

            <div v-else-if="selectedPreset === 'custom'" class="pt-2">
              <label class="block text-slate-400 mb-1">Expression Cron 5 champs (Minute Heure Jour Mois JourSemaine)</label>
              <UInput
                v-model="customCron"
                placeholder="ex: 0 4 * * *"
                font-mono
                size="sm"
                @input="updateComputedCron"
              />
            </div>

            <!-- Aperçu humain et badge Cron -->
            <div class="mt-3 p-3 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between text-xs">
              <div class="flex items-center gap-2 text-slate-300">
                <UIcon name="i-heroicons-information-circle" class="w-4 h-4 text-emerald-400 flex-shrink-0" />
                <span>{{ humanDescription }}</span>
              </div>
              <div class="font-mono text-emerald-400 font-bold bg-slate-950 px-2 py-0.5 rounded border border-slate-800 text-[11px]">
                {{ form.cronExpression }}
              </div>
            </div>
          </div>

          <div>
            <label class="block text-slate-300 mb-1 font-medium">Corps du Payload JSON injecté à chaque exécution</label>
            <textarea
              v-model="form.payloadJson"
              rows="3"
              class="w-full font-mono text-[11px] bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-slate-200 focus:border-emerald-500 focus:outline-none"
            ></textarea>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <UButton color="gray" variant="ghost" size="sm" @click="showCreateModal = false">Annuler</UButton>
            <UButton type="submit" color="emerald" size="sm" :loading="creating">Créer la tâche récurrente</UButton>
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
  eventType: 'system.cron',
  endpointId: '',
  cronExpression: '0 * * * *',
  payloadJson: '{\n  "source": "cron_scheduler",\n  "triggered_at": "auto"\n}',
});

// Options du générateur visuel
const selectedPreset = ref('hourly');
const timeOfDay = ref('09:00');
const dayOfWeek = ref('1');
const customCron = ref('0 9 * * 1-5');

const frequencyPresets = [
  { id: 'every_5m', label: 'Toutes les 5 min', badge: '*/5 * * * *' },
  { id: 'every_15m', label: 'Toutes les 15 min', badge: '*/15 * * * *' },
  { id: 'every_30m', label: 'Toutes les 30 min', badge: '*/30 * * * *' },
  { id: 'hourly', label: 'Toutes les heures', badge: '0 * * * *' },
  { id: 'daily', label: 'Tous les jours', badge: 'À heure fixe' },
  { id: 'workdays', label: 'Jours ouvrés (Lun-Ven)', badge: 'Lun-Ven' },
  { id: 'weekly', label: 'Chaque semaine', badge: 'Un jour précis' },
  { id: 'custom', label: 'Mode Avancé', badge: 'Cron personnalisé' },
];

const selectPreset = (presetId: string) => {
  selectedPreset.value = presetId;
  updateComputedCron();
};

const updateComputedCron = () => {
  const [hh, mm] = (timeOfDay.value || '09:00').split(':').map((s) => parseInt(s, 10));
  const minute = isNaN(mm) ? 0 : mm;
  const hour = isNaN(hh) ? 9 : hh;

  switch (selectedPreset.value) {
    case 'every_5m':
      form.cronExpression = '*/5 * * * *';
      break;
    case 'every_15m':
      form.cronExpression = '*/15 * * * *';
      break;
    case 'every_30m':
      form.cronExpression = '*/30 * * * *';
      break;
    case 'hourly':
      form.cronExpression = '0 * * * *';
      break;
    case 'daily':
      form.cronExpression = `${minute} ${hour} * * *`;
      break;
    case 'workdays':
      form.cronExpression = `${minute} ${hour} * * 1-5`;
      break;
    case 'weekly':
      form.cronExpression = `${minute} ${hour} * * ${dayOfWeek.value}`;
      break;
    case 'custom':
      form.cronExpression = customCron.value.trim() || '0 * * * *';
      break;
  }
};

const dayNames: Record<string, string> = {
  '0': 'dimanche',
  '1': 'lundi',
  '2': 'mardi',
  '3': 'mercredi',
  '4': 'jeudi',
  '5': 'vendredi',
  '6': 'samedi',
};

const humanDescription = computed(() => {
  return humanizeCron(form.cronExpression);
});

const humanizeCron = (expr: string) => {
  if (!expr) return 'Fréquence indéfinie';
  const trimmed = expr.trim();

  if (trimmed === '* * * * *') return 'Toutes les minutes';
  if (trimmed === '*/5 * * * *') return 'Toutes les 5 minutes';
  if (trimmed === '*/10 * * * *') return 'Toutes les 10 minutes';
  if (trimmed === '*/15 * * * *') return 'Toutes les 15 minutes';
  if (trimmed === '*/30 * * * *') return 'Toutes les 30 minutes';
  if (trimmed === '0 * * * *') return 'Toutes les heures';

  const parts = trimmed.split(/\s+/);
  if (parts.length === 5) {
    const [min, hour, dom, mon, dow] = parts;

    // Tous les jours à HH:mm
    if (dom === '*' && mon === '*' && dow === '*' && !min.includes('*') && !hour.includes('*')) {
      const paddedMin = min.padStart(2, '0');
      const paddedHour = hour.padStart(2, '0');
      return `Tous les jours à ${paddedHour}:${paddedMin} UTC`;
    }

    // Jours ouvrés
    if (dom === '*' && mon === '*' && dow === '1-5' && !min.includes('*') && !hour.includes('*')) {
      const paddedMin = min.padStart(2, '0');
      const paddedHour = hour.padStart(2, '0');
      return `Du lundi au vendredi à ${paddedHour}:${paddedMin} UTC`;
    }

    // Hebdomadaire jour précis
    if (dom === '*' && mon === '*' && dayNames[dow] && !min.includes('*') && !hour.includes('*')) {
      const paddedMin = min.padStart(2, '0');
      const paddedHour = hour.padStart(2, '0');
      return `Chaque ${dayNames[dow]} à ${paddedHour}:${paddedMin} UTC`;
    }
  }

  return `Expression cron (${trimmed})`;
};

const openCreateModal = () => {
  form.name = '';
  form.eventType = 'system.cron';
  selectedPreset.value = 'hourly';
  updateComputedCron();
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
      toast.add({ title: 'JSON invalide dans le payload', color: 'red' });
      return;
    }

    await apiFetch('/api/v1/schedules', {
      method: 'POST',
      body: {
        name: form.name,
        endpoint_id: form.endpointId,
        cron_expression: form.cronExpression,
        event_type: form.eventType,
        payload,
      },
    });

    toast.add({
      title: 'Tâche planifiée avec succès',
      description: humanDescription.value,
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });

    showCreateModal.value = false;
    await fetchSchedules();
  } catch (err: any) {
    toast.add({
      title: 'Erreur de planification',
      description: err?.data?.error?.message || 'Expression cron invalide ou erreur serveur.',
      color: 'red',
    });
  } finally {
    creating.value = false;
  }
};

const handleDelete = async (id: string) => {
  if (!confirm('Voulez-vous vraiment supprimer cette tâche récurrente ?')) return;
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
