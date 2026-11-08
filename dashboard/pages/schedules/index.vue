<template>
  <div class="space-y-5">
    <!-- En-tête -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#21262d]">
      <div>
        <div class="flex items-center gap-2.5">
          <h1 class="text-base font-semibold text-[#f0f6fc] tracking-tight">
            Tâches Planifiées (Cron Webhooks)
          </h1>
          <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-semibold">
            SCHEDULER
          </span>
        </div>
        <p class="text-xs text-[#8b949e] mt-1 font-sans">
          Déclenchement automatique et récurrent de webhooks avec expression cron (réconciliation comptable, sondes de santé, rapports périodiques).
        </p>
      </div>

      <div class="flex items-center gap-2">
        <button
          @click="fetchSchedules"
          :disabled="loading"
          class="text-xs font-mono px-3 py-1.5 rounded bg-[#161b22] hover:bg-[#1f242c] text-[#f0f6fc] border border-[#30363d] flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
        >
          <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" :class="{ 'animate-spin': loading }" />
          <span>Actualiser</span>
        </button>
        <button
          v-if="canOperate"
          @click="openCreateModal"
          class="text-xs font-mono px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-sm"
        >
          <UIcon name="i-heroicons-plus" class="w-3.5 h-3.5" />
          <span>Nouvelle tâche cron</span>
        </button>
      </div>
    </div>

    <!-- Tableau des Schedules -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg overflow-hidden font-mono text-xs">
      <div v-if="loading" class="p-12 text-center text-xs text-slate-400 font-mono">
        Chargement des tâches planifiées...
      </div>
      <div v-else-if="schedules.length === 0" class="p-12 text-center text-xs text-slate-400">
        Aucune tâche cron configurée. Créez votre première planification avec le bouton ci-dessus.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-xs font-mono border-collapse">
          <thead>
            <tr class="border-b border-[#21262d] bg-[#090b0e] text-[10px] text-[#6e7681] uppercase tracking-wider">
              <th class="py-2 px-3">Statut</th>
              <th class="py-2 px-3">Tâche & Type</th>
              <th class="py-2 px-3">Fréquence Cron</th>
              <th class="py-2 px-3">Destination</th>
              <th class="py-2 px-3">Dernière Exécution</th>
              <th class="py-2 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[#21262d]">
            <tr
              v-for="sc in schedules"
              :key="sc.id"
              class="hover:bg-[#161b22]/60 transition cursor-pointer group"
              @click="openDetails(sc)"
            >
              <!-- Statut (Indicateur Passif) -->
              <td class="py-3 px-3 whitespace-nowrap">
                <div
                  class="inline-flex items-center gap-2 text-xs font-sans text-[#c9d1d9] cursor-default select-none"
                  :title="sc.is_active ? 'La tâche s\'exécute selon sa planification cron' : 'Planification suspendue'"
                >
                  <span
                    class="w-2 h-2 rounded-full shrink-0"
                    :class="sc.is_active ? 'bg-emerald-400 ring-2 ring-emerald-400/20' : 'bg-zinc-600'"
                  ></span>
                  <span class="font-medium">{{ sc.is_active ? 'Actif' : 'En pause' }}</span>
                </div>
              </td>

              <td class="py-2.5 px-3 font-semibold text-[#f0f6fc]">
                <div class="text-xs font-semibold">{{ sc.name }}</div>
                <div class="text-[10px] text-[#6e7681] mt-0.5">{{ sc.event_type || 'cron.tick' }}</div>
              </td>

              <td class="py-2.5 px-3">
                <div class="flex items-center gap-2">
                  <span class="text-xs text-[#f0f6fc]">{{ humanizeCron(sc.cron_expression) }}</span>
                  <span class="text-[10px] px-1.5 py-0.2 rounded bg-[#161b22] text-[#8b949e] border border-[#21262d]">
                    {{ sc.cron_expression }}
                  </span>
                </div>
              </td>

              <td class="py-2.5 px-3 text-[#8b949e]">
                <div class="text-xs text-[#f0f6fc]">{{ sc.endpoint_name }}</div>
                <div class="text-[10px] text-[#6e7681] truncate max-w-xs mt-0.5">{{ sc.endpoint_url }}</div>
              </td>

              <td class="py-2.5 px-3 text-[#6e7681] text-[11px] tabular-nums whitespace-nowrap">
                {{ sc.last_run_at ? formatDate(sc.last_run_at) : 'En attente...' }}
              </td>

              <!-- Actions Directes (Vrais Boutons de Contrôle) -->
              <td class="py-3 px-3 text-right whitespace-nowrap" @click.stop>
                <div class="flex items-center justify-end gap-2">
                  <button
                    v-if="canOperate"
                    class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono font-medium text-[#f0f6fc] bg-[#21262d] hover:bg-[#30363d] hover:border-[#484f58] active:scale-95 border border-[#30363d] shadow-xs transition-all cursor-pointer"
                    title="Déclencher immédiatement cette tâche sans attendre l'heure cron"
                    @click="handleTriggerNow(sc)"
                  >
                    <UIcon name="i-heroicons-bolt" class="w-3.5 h-3.5 text-emerald-400" />
                    <span>Déclencher</span>
                  </button>
                  <button
                    class="p-1.5 rounded-md text-[#8b949e] hover:text-[#f0f6fc] bg-[#161b22] hover:bg-[#21262d] border border-[#30363d]/60 hover:border-[#484f58] active:scale-95 shadow-xs transition-all cursor-pointer"
                    title="Voir les détails"
                    @click="openDetails(sc)"
                  >
                    <UIcon name="i-heroicons-eye" class="w-3.5 h-3.5" />
                  </button>
                  <button
                    v-if="canOperate"
                    class="p-1.5 rounded-md text-[#8b949e] hover:text-rose-400 bg-[#161b22] hover:bg-rose-500/15 border border-[#30363d]/60 hover:border-rose-500/30 active:scale-95 shadow-xs transition-all cursor-pointer"
                    title="Supprimer la planification"
                    @click="promptDelete(sc)"
                  >
                    <UIcon name="i-heroicons-trash" class="w-3.5 h-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Modal Création de Schedule avec Générateur Visuel de Fréquence -->
    <UModal v-model="showCreateModal" :ui="{ width: 'max-w-2xl' }">
      <div class="p-5 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-4 font-mono">
        <div class="flex items-center justify-between border-b border-[#21262d] pb-3">
          <div class="flex items-center gap-2">
            <div class="w-5 h-5 rounded bg-[#161b22] border border-[#30363d] flex items-center justify-center text-emerald-400">
              <UIcon name="i-heroicons-clock" class="w-3 h-3" />
            </div>
            <h3 class="text-xs font-semibold uppercase tracking-wider text-[#f0f6fc]">Planifier un Webhook Récurrent</h3>
          </div>
          <button @click="showCreateModal = false" class="text-[#8b949e] hover:text-[#f0f6fc] p-1">
            <UIcon name="i-heroicons-x-mark" class="w-4 h-4" />
          </button>
        </div>

        <form @submit.prevent="handleCreateSchedule" class="space-y-4 text-xs">
          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">Nom de la tâche récurrente</label>
            <UInput v-model="form.name" placeholder="ex: Synchronisation des Commandes Nuit" size="sm" required />
          </div>

          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">Type d'Événement (event_type)</label>
            <UInput v-model="form.eventType" placeholder="ex: sync.orders ou report.daily" size="sm" required font-mono />
          </div>

          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">Destination Cible (Endpoint)</label>
            <select
              v-model="form.endpointId"
              class="select-custom w-full bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-100 focus:border-teal-500 focus:outline-none"
              required
            >
              <option value="" disabled>Sélectionnez un endpoint...</option>
              <option v-for="ep in endpoints" :key="ep.id" :value="ep.id">
                {{ ep.name }} ({{ ep.url }})
              </option>
            </select>
          </div>

          <!-- Constructeur Visuel de Fréquence (Visual Cron Builder) -->
          <div class="border border-slate-800 rounded-xl p-4 bg-slate-900/60 space-y-3">
            <div class="flex items-center justify-between">
              <label class="text-slate-200 font-semibold flex items-center gap-2">
                <UIcon name="i-heroicons-calendar-days" class="w-4 h-4 text-teal-400" />
                Fréquence d'exécution
              </label>
              <span class="text-xs text-slate-300 font-mono bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
                Générateur Visuel
              </span>
            </div>

            <!-- Choix du Preset -->
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                v-for="preset in frequencyPresets"
                :key="preset.id"
                class="p-2.5 rounded-lg border text-left transition flex flex-col justify-between h-14"
                :class="[
                  selectedPreset === preset.id
                    ? 'border-slate-600 bg-slate-800 text-white font-semibold shadow-sm'
                    : 'border-slate-800 bg-slate-900/40 text-slate-300 hover:border-slate-700 hover:text-white'
                ]"
                @click="selectPreset(preset.id)"
              >
                <div class="text-xs leading-tight font-medium">{{ preset.label }}</div>
                <div class="text-[11px] font-mono text-slate-400">{{ preset.badge }}</div>
              </button>
            </div>

            <!-- Paramètres contextuels : Heure & Jour -->
            <div v-if="selectedPreset === 'daily' || selectedPreset === 'workdays'" class="pt-2 flex items-center gap-3">
              <label class="text-slate-300">Heure de déclenchement :</label>
              <input
                type="time"
                v-model="timeOfDay"
                class="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-teal-500 focus:outline-none font-mono"
                @input="updateComputedCron"
              />
              <span class="text-xs text-slate-400 font-mono">(UTC)</span>
            </div>

            <div v-else-if="selectedPreset === 'weekly'" class="pt-2 flex flex-wrap items-center gap-3">
              <label class="text-slate-300">Chaque :</label>
              <select
                v-model="dayOfWeek"
                class="select-custom bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:border-teal-500 focus:outline-none"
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

              <label class="text-slate-300">à :</label>
              <input
                type="time"
                v-model="timeOfDay"
                class="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-teal-500 focus:outline-none font-mono"
                @input="updateComputedCron"
              />
              <span class="text-xs text-slate-400 font-mono">(UTC)</span>
            </div>

            <div v-else-if="selectedPreset === 'custom'" class="pt-2">
              <label class="block text-slate-300 mb-1">Expression Cron 5 champs (Minute Heure Jour Mois JourSemaine)</label>
              <UInput
                v-model="customCron"
                placeholder="ex: 0 4 * * *"
                font-mono
                size="sm"
                @input="updateComputedCron"
              />
            </div>

            <!-- Aperçu humain et badge Cron -->
            <div class="mt-3 p-3.5 rounded-lg bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div class="flex items-center gap-2 text-slate-200">
                <UIcon name="i-heroicons-information-circle" class="w-4 h-4 text-teal-400 flex-shrink-0" />
                <span class="font-medium">{{ humanDescription }}</span>
              </div>
              <div class="font-mono text-teal-300 font-bold bg-slate-950 px-2.5 py-1 rounded border border-slate-800 text-xs shrink-0 self-start sm:self-auto">
                {{ form.cronExpression }}
              </div>
            </div>
          </div>

          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">Corps du Payload JSON injecté à chaque exécution</label>
            <textarea
              v-model="form.payloadJson"
              rows="3"
              class="w-full font-mono text-xs bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-slate-200 focus:border-teal-500 focus:outline-none"
            ></textarea>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <UButton color="gray" variant="ghost" size="sm" @click="showCreateModal = false">Annuler</UButton>
            <UButton type="submit" color="emerald" size="sm" :loading="creating">Créer la tâche récurrente</UButton>
          </div>
        </form>
      </div>
    </UModal>

    <!-- Modal d'Inspection Approfondie du Schedule -->
    <UModal v-model="showDetailsModal" :ui="{ width: 'max-w-3xl' }">
      <div v-if="selectedSchedule" class="p-5 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-4 font-mono text-xs">
        <!-- En-tête Modal -->
        <div class="flex items-start justify-between border-b border-slate-800 pb-4">
          <div>
            <div class="flex items-center gap-3">
              <h3 class="text-base font-bold text-white">{{ selectedSchedule.name }}</h3>
              <UBadge
                :color="selectedSchedule.is_active ? 'emerald' : 'gray'"
                variant="subtle"
                size="xs"
                class="font-mono text-[11px] font-semibold"
              >
                {{ selectedSchedule.is_active ? 'ACTIF' : 'SUSPENDU' }}
              </UBadge>
              <UBadge color="gray" variant="subtle" size="xs" class="font-mono text-[11px] font-semibold">
                {{ selectedSchedule.cron_expression }}
              </UBadge>
            </div>
            <div class="text-xs font-mono text-slate-400 mt-1 flex items-center gap-2">
              <span>ID : {{ selectedSchedule.id }}</span>
              <UIcon
                name="i-heroicons-clipboard-document"
                class="w-3.5 h-3.5 text-slate-400 hover:text-white cursor-pointer transition"
                title="Copier l'UUID"
                @click="copyText(selectedSchedule.id, 'ID copié !')"
              />
            </div>
          </div>

          <UButton icon="i-heroicons-x-mark" color="gray" variant="ghost" size="xs" @click="showDetailsModal = false" />
        </div>

        <!-- Informations Clés de la Tâche -->
        <div class="space-y-4 text-xs">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="p-3 bg-slate-900/60 rounded-lg border border-slate-800 min-w-0">
              <span class="text-slate-400 block text-[11px]">Destination cible :</span>
              <span class="font-semibold text-white block mt-0.5 truncate">{{ selectedSchedule.endpoint_name }}</span>
              <span class="font-mono text-slate-400 text-[11px] block truncate mt-0.5" :title="selectedSchedule.endpoint_url">{{ selectedSchedule.endpoint_url }}</span>
            </div>

            <div class="p-3 bg-slate-900/60 rounded-lg border border-slate-800 min-w-0">
              <span class="text-slate-400 block text-[11px]">Type d'événement déclenché :</span>
              <span class="font-mono font-semibold text-emerald-400 block mt-0.5 truncate">{{ selectedSchedule.event_type }}</span>
              <span class="text-slate-400 text-[11px] block mt-0.5">Injecté dans la file d'attente à chaque cycle</span>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="p-3 bg-slate-900/60 rounded-lg border border-slate-800 min-w-0">
              <span class="text-slate-400 block text-[11px]">Prochaine exécution planifiée :</span>
              <span class="font-mono font-bold text-teal-300 block mt-0.5 truncate">
                {{ selectedSchedule.next_run_at ? formatDate(selectedSchedule.next_run_at) : 'Calcul en cours...' }}
              </span>
              <span class="text-slate-400 text-[11px] block mt-0.5 truncate">{{ humanizeCron(selectedSchedule.cron_expression) }}</span>
            </div>

            <div class="p-3 bg-slate-900/60 rounded-lg border border-slate-800 min-w-0">
              <span class="text-slate-400 block text-[11px]">Dernière exécution réussie :</span>
              <span class="font-mono text-slate-200 block mt-0.5 truncate">
                {{ selectedSchedule.last_run_at ? formatDate(selectedSchedule.last_run_at) : 'Aucun déclenchement pour l\'instant' }}
              </span>
              <span class="text-slate-400 text-[11px] block mt-0.5">Statut : {{ selectedSchedule.is_active ? 'En écoute active' : 'Planification arrêtée' }}</span>
            </div>
          </div>

          <!-- Payload JSON -->
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label class="block text-slate-300 font-medium">Corps du Payload JSON transmis :</label>
              <UButton
                icon="i-heroicons-clipboard-document"
                color="gray"
                variant="ghost"
                size="2xs"
                class="text-slate-400 hover:text-white"
                @click="copyText(JSON.stringify(selectedSchedule.payload || {}, null, 2), 'JSON copié !')"
              >
                Copier JSON
              </UButton>
            </div>
            <pre class="p-3.5 bg-slate-950 border border-slate-800 rounded-lg font-mono text-emerald-400 text-xs overflow-x-auto max-h-52">{{ JSON.stringify(selectedSchedule.payload || {}, null, 2) }}</pre>
          </div>
        </div>

        <!-- Pied de Modal : Actions -->
        <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-slate-800">
          <UButton
            v-if="canOperate"
            icon="i-heroicons-bolt"
            color="emerald"
            variant="solid"
            size="sm"
            :loading="triggeringNow"
            title="Injecte immédiatement un événement avec ce payload sans attendre l'heure cron"
            @click="handleTriggerNow(selectedSchedule)"
          >
            Déclencher maintenant
          </UButton>

          <div class="flex items-center justify-end gap-2 shrink-0">
            <UButton
              v-if="canOperate"
              :color="selectedSchedule.is_active ? 'amber' : 'emerald'"
              variant="outline"
              size="sm"
              :loading="togglingActive"
              @click="handleToggleActive(selectedSchedule)"
            >
              {{ selectedSchedule.is_active ? 'Suspendre' : 'Activer' }}
            </UButton>
            <UButton color="gray" size="sm" class="shrink-0" @click="showDetailsModal = false">Fermer</UButton>
          </div>
        </div>
      </div>
    </UModal>

    <!-- Modal Confirmation Suppression -->
    <ConfirmModal
      v-model="showDeleteConfirm"
      title="Supprimer la tâche planifiée"
      description="Cette action arrêtera immédiatement l'exécution périodique de cette tâche cron."
      :target="scheduleToDelete ? `${scheduleToDelete.cron_expression} — ${scheduleToDelete.event_type}` : ''"
      danger
      :loading="isDeleting"
      @confirm="confirmDelete"
    />
  </div>
</template>

<script setup lang="ts">
const { apiFetch } = useApi();
const { canOperate } = useAuth();
const toast = useToast();

const schedules = ref<any[]>([]);
const endpoints = ref<any[]>([]);
const loading = ref(false);
const showCreateModal = ref(false);
const showDetailsModal = ref(false);
const selectedSchedule = ref<any>(null);
const creating = ref(false);
const triggeringNow = ref(false);
const togglingActive = ref(false);
const showDeleteConfirm = ref(false);
const scheduleToDelete = ref<any>(null);
const isDeleting = ref(false);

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
  { id: 'workdays', label: 'Jours ouvrés', badge: 'Lun-Ven' },
  { id: 'weekly', label: 'Chaque semaine', badge: 'Un jour précis' },
  { id: 'custom', label: 'Mode Avancé', badge: 'Cron brut' },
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
    const res = await apiFetch<any>('/api/v1/endpoints?all=true');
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

const promptDelete = (sc: any) => {
  scheduleToDelete.value = sc;
  showDeleteConfirm.value = true;
};

const confirmDelete = async () => {
  if (!scheduleToDelete.value) return;
  isDeleting.value = true;
  try {
    await apiFetch(`/api/v1/schedules/${scheduleToDelete.value.id}`, { method: 'DELETE' });
    toast.add({ title: 'Tâche supprimée', color: 'emerald' });
    showDeleteConfirm.value = false;
    scheduleToDelete.value = null;
    await fetchSchedules();
  } catch (err: any) {
    toast.add({ title: 'Erreur de suppression', color: 'red' });
  } finally {
    isDeleting.value = false;
  }
};

const openDetails = (sc: any) => {
  selectedSchedule.value = { ...sc };
  showDetailsModal.value = true;
};

const handleTriggerNow = async (sc: any) => {
  try {
    triggeringNow.value = true;
    const res = await apiFetch<any>(`/api/v1/schedules/${sc.id}/trigger`, { method: 'POST' });
    toast.add({
      title: 'Webhook cron déclenché !',
      description: `Événement ${sc.event_type} injecté avec succès (ID: ${res.event_id?.slice(0, 8)}...).`,
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });
    await fetchSchedules();
    if (selectedSchedule.value?.id === sc.id) {
      const updated = schedules.value.find((s) => s.id === sc.id);
      if (updated) selectedSchedule.value = { ...updated };
    }
  } catch (err: any) {
    toast.add({
      title: 'Échec du déclenchement manuel',
      description: err?.data?.error?.message || 'Erreur lors de l\'injection.',
      color: 'red',
    });
  } finally {
    triggeringNow.value = false;
  }
};

const handleToggleActive = async (sc: any) => {
  try {
    togglingActive.value = true;
    const nextState = !sc.is_active;
    await apiFetch(`/api/v1/schedules/${sc.id}`, {
      method: 'PATCH',
      body: { is_active: nextState },
    });
    toast.add({
      title: nextState ? 'Tâche cron réactivée' : 'Tâche cron suspendue',
      color: 'emerald',
    });
    await fetchSchedules();
    if (selectedSchedule.value?.id === sc.id) {
      const updated = schedules.value.find((s) => s.id === sc.id);
      if (updated) selectedSchedule.value = { ...updated };
    }
  } catch (err: any) {
    toast.add({
      title: 'Erreur lors du changement d\'état',
      description: err?.data?.error?.message || 'Action impossible.',
      color: 'red',
    });
  } finally {
    togglingActive.value = false;
  }
};

const copyText = async (text: string, msg: string) => {
  try {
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
    toast.add({ title: msg, color: 'emerald', timeout: 2000 });
  } catch {
    toast.add({ title: 'Échec de copie', color: 'red' });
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
  });
};

onMounted(() => {
  fetchSchedules();
  fetchEndpoints();
});
</script>
