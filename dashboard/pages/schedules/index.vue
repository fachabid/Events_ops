<template>
  <div class="flex min-h-0 items-start">
    <div class="min-w-0 flex-1">
      <PageHeader title="Planifications">
        <template #description>
          Webhooks envoyés automatiquement selon un calendrier. Les fréquences sont exprimées en UTC, les prochaines exécutions s'affichent en heure locale.
        </template>
        <AppButton icon="i-heroicons-arrow-path" :loading="loading && !firstLoad" @click="fetchSchedules()">Actualiser</AppButton>
        <AppButton v-if="canOperate" variant="primary" icon="i-heroicons-plus" @click="openCreateModal">Nouvelle planification</AppButton>
      </PageHeader>

      <div class="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <div class="relative min-w-[14rem] max-w-sm flex-1">
          <UIcon name="i-heroicons-magnifying-glass" class="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-faint" aria-hidden="true" />
          <AppInput
            v-model="searchInput"
            aria-label="Rechercher une planification"
            placeholder="Nom, type d'événement ou destination"
            class="!pl-8"
            @update:model-value="onSearchTyping"
            @keydown.enter="applySearch"
          />
        </div>
        <FilterChips v-model="state.status" label="État des planifications" :items="statusFilters" @update:model-value="applyFilters" />
        <button v-if="hasFilters" type="button" class="text-ui text-accent hover:text-accent-hover hover:underline" @click="resetFilters">Réinitialiser</button>
      </div>

      <div class="@container">
        <SkeletonRows v-if="firstLoad && loading" :rows="4" :widths="[8, 24, 20, 14]" row-height="3.5rem" />

        <ErrorState
          v-else-if="loadError && schedules.length === 0"
          title="Impossible de charger les planifications"
          description="Le serveur n'a pas répondu. Vos filtres sont conservés."
          :retrying="loading"
          @retry="fetchSchedules()"
        />

        <EmptyState
          v-else-if="schedules.length === 0"
          :title="hasFilters ? 'Aucune planification ne correspond' : 'Aucune planification'"
          :description="hasFilters
            ? 'Modifiez les filtres ou la recherche pour élargir les résultats.'
            : 'Une planification envoie un webhook à intervalle régulier : synchronisation, rapport, sonde de santé.'"
        >
          <template v-if="!hasFilters" #preview>
            <div class="grid grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-4 px-4 py-3">
              <p class="font-mono text-[15px] font-medium text-ink">02:00</p>
              <div class="min-w-0"><p class="font-medium text-ink">Rapprochement nocturne</p><p class="truncate font-mono text-xs text-ink-faint">finance.reconcile</p></div>
              <p class="text-ui text-ink-muted">Tous les jours à 02:00 UTC</p>
            </div>
          </template>
          <AppButton v-if="hasFilters" @click="resetFilters">Réinitialiser les filtres</AppButton>
          <AppButton v-else-if="canOperate" variant="primary" icon="i-heroicons-plus" @click="openCreateModal">Créer une planification</AppButton>
        </EmptyState>

        <div v-else :aria-busy="loading || undefined">
          <section v-for="group in groups" :key="group.key" :aria-labelledby="`grp-${group.key}`" class="mb-6 last:mb-0">
            <h2 :id="`grp-${group.key}`" class="border-b border-line-strong pb-1.5 text-xs font-medium text-ink-muted">{{ group.label }}</h2>
            <ul class="m-0 list-none p-0">
              <li
                v-for="sc in group.items"
                :key="sc.id"
                class="row group relative grid cursor-pointer grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-b border-line py-2.5 pl-1 pr-1 hover:bg-raised/60 @3xl:grid-cols-[4rem_minmax(0,1.4fr)_minmax(0,1.1fr)_minmax(0,1fr)_9rem]"
                :class="sc.id === state.id ? 'bg-raised' : ''"
                :data-selected="sc.id === state.id"
                @click="openDetail(sc.id)"
              >
                <span class="font-mono text-[15px] font-medium tabular-nums" :class="sc.is_active ? 'text-ink' : 'text-ink-faint'">
                  {{ sc.is_active && sc.next_run_at ? formatClock(sc.next_run_at) : '–' }}
                </span>

                <div class="min-w-0">
                  <button type="button" class="row-link block max-w-full truncate font-medium" :class="sc.is_active ? 'text-ink' : 'text-ink-muted'" @click.stop="openDetail(sc.id)">{{ sc.name }}</button>
                  <p class="truncate font-mono text-xs text-ink-faint">{{ sc.event_type || 'cron.tick' }}</p>
                </div>

                <div class="col-start-2 row-start-2 min-w-0 @3xl:col-auto @3xl:row-auto">
                  <p class="truncate text-ui" :class="sc.is_active ? 'text-ink' : 'text-ink-faint'">{{ humanizeCron(sc.cron_expression) }}</p>
                  <p class="truncate font-mono text-xs text-ink-faint">{{ sc.cron_expression }}</p>
                </div>

                <div class="col-start-2 row-start-3 min-w-0 text-xs @3xl:col-auto @3xl:row-auto">
                  <p class="flex min-w-0 items-center gap-2">
                    <span class="truncate" :class="sc.endpoint_is_active === false ? 'text-ink-faint' : 'text-ink-muted'">{{ sc.endpoint_name }}</span>
                    <span v-if="sc.endpoint_is_active === false" class="shrink-0 text-warn">en pause</span>
                  </p>
                  <p class="text-ink-faint">
                    <template v-if="sc.last_run_at">Dernier envoi <TimeText :value="sc.last_run_at" :seconds="false" /></template>
                    <template v-else>Jamais exécutée</template>
                  </p>
                </div>

                <div class="col-start-3 row-span-3 row-start-1 flex items-center justify-end gap-1.5 @3xl:col-auto @3xl:row-auto @3xl:row-span-1" @click.stop>
                  <AppButton
                    v-if="canOperate"
                    size="sm"
                    class="row-action"
                    :loading="triggeringId === sc.id"
                    :disabled="sc.endpoint_is_active === false"
                    :title="sc.endpoint_is_active === false ? 'Impossible : la destination est en pause' : 'Envoyer le webhook maintenant, sans attendre l\'heure prévue'"
                    @click="handleTrigger(sc)"
                  >Déclencher</AppButton>
                  <AppMenu :groups="menuFor(sc)" :label="`Actions pour ${sc.name}`" />
                </div>
              </li>
            </ul>
          </section>
        </div>

        <AppPagination :total="total" :page="page" :page-size="limit" :loading="loading" class="mt-2 border-t border-line" @update:page="goToPage" />
      </div>
    </div>

    <!-- Détail -->
    <SidePanel v-model="panelOpen" :title="selected?.name || 'Planification'" @update:model-value="onPanelToggle">
      <template #subtitle>
        <span v-if="selected" class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <StatusDot :tone="selected.is_active ? 'ok' : 'idle'" :label="selected.is_active ? 'Active' : 'Suspendue'" />
          <span class="font-mono">{{ selected.cron_expression }}</span>
        </span>
      </template>

      <div v-if="selected" class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        <div v-if="selected.endpoint_is_active === false" class="rounded-ui border border-warn/45 bg-warn/5 px-3 py-1.5 text-xs text-ink-muted" role="note">
          <p class="text-ui font-medium text-ink">La destination est en pause</p>
          <p>Les envois de cette planification ne seront pas livrés tant que la destination n'est pas réactivée.</p>
        </div>

        <dl class="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 text-ui">
          <dt class="text-xs text-ink-faint">Destination</dt>
          <dd class="min-w-0"><span class="text-ink">{{ selected.endpoint_name }}</span><br /><span class="break-all font-mono text-xs text-ink-muted">{{ selected.endpoint_url }}</span></dd>
          <dt class="text-xs text-ink-faint">Type d'événement</dt>
          <dd class="font-mono text-xs text-ink">{{ selected.event_type }}</dd>
          <dt class="text-xs text-ink-faint">Fréquence</dt>
          <dd><span class="text-ink">{{ humanizeCron(selected.cron_expression) }}</span><br /><span class="font-mono text-xs text-ink-faint">{{ selected.cron_expression }} (UTC)</span></dd>
          <dt class="text-xs text-ink-faint">Prochaine exécution</dt>
          <dd class="text-ink-muted">
            <template v-if="selected.is_active && selected.next_run_at"><TimeText :value="selected.next_run_at" /> <span class="text-xs text-ink-faint">({{ formatRelative(selected.next_run_at) }})</span></template>
            <template v-else>{{ selected.is_active ? 'En cours de calcul' : 'Suspendue' }}</template>
          </dd>
          <dt class="text-xs text-ink-faint">Dernière exécution</dt>
          <dd class="text-ink-muted"><TimeText :value="selected.last_run_at" empty="Jamais exécutée" /></dd>
        </dl>

        <CodeBlock :code="JSON.stringify(selected.payload || {}, null, 2)" label="Contenu envoyé à chaque exécution" copy-label="Copier le JSON" max-height="14rem" />

        <div v-if="canOperate" class="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <AppButton variant="primary" size="sm" :loading="triggeringId === selected.id" :disabled="selected.endpoint_is_active === false" @click="handleTrigger(selected)">Déclencher maintenant</AppButton>
          <div class="flex gap-2">
            <AppButton size="sm" :loading="togglingId === selected.id" @click="handleToggleActive(selected)">{{ selected.is_active ? 'Suspendre' : 'Reprendre' }}</AppButton>
            <AppButton size="sm" variant="danger" @click="promptDelete(selected)">Supprimer</AppButton>
          </div>
        </div>
      </div>
    </SidePanel>

    <!-- Nouvelle planification -->
    <AppModal v-model="showCreateModal" title="Nouvelle planification" size="lg" :prevent-close="creating">
      <form id="schedule-form" class="grid gap-4" novalidate @submit.prevent="handleCreateSchedule">
        <div v-if="createError" class="rounded-ui border border-danger/65 bg-danger/[0.09] px-3 py-1.5" role="alert">
          <p class="text-ui font-medium text-ink">La planification n'a pas pu être créée</p>
          <p class="text-xs text-ink-muted">{{ createError }}</p>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <AppField label="Nom" required v-slot="f">
            <AppInput :id="f.id" v-model="form.name" required autofocus placeholder="Synchronisation des commandes" :described-by="f.describedBy" />
          </AppField>
          <AppField label="Type d'événement" required hint="Par exemple sync.orders ou report.daily." v-slot="f">
            <AppInput :id="f.id" v-model="form.eventType" mono required :described-by="f.describedBy" />
          </AppField>
        </div>

        <AppField label="Destination" required v-slot="f">
          <AppSelect :id="f.id" v-model="form.endpointId" required>
            <option value="" disabled>Choisir une destination</option>
            <option v-for="ep in endpoints" :key="ep.id" :value="ep.id">{{ ep.name }}{{ ep.is_active === false ? ' (en pause)' : '' }}</option>
          </AppSelect>
        </AppField>

        <fieldset class="grid gap-2.5">
          <legend class="text-xs font-medium text-ink">Fréquence</legend>
          <FilterChips v-model="selectedPreset" label="Fréquence prédéfinie" :items="frequencyPresets" @update:model-value="updateComputedCron" />

          <div v-if="selectedPreset === 'daily' || selectedPreset === 'workdays' || selectedPreset === 'weekly'" class="flex flex-wrap items-end gap-3">
            <AppField v-if="selectedPreset === 'weekly'" label="Jour" v-slot="f">
              <AppSelect :id="f.id" v-model="dayOfWeek" class="!w-36" @update:model-value="updateComputedCron">
                <option v-for="(name, value) in weekDays" :key="value" :value="value">{{ name }}</option>
              </AppSelect>
            </AppField>
            <AppField label="Heure (UTC)" v-slot="f">
              <AppInput :id="f.id" v-model="timeOfDay" type="time" mono class="!w-32" @update:model-value="updateComputedCron" />
            </AppField>
            <p class="pb-2 text-xs text-ink-faint">soit {{ localEquivalent }} en heure locale</p>
          </div>

          <AppField v-else-if="selectedPreset === 'custom'" label="Expression cron" hint="Cinq champs : minute, heure, jour du mois, mois, jour de la semaine. Exemple : 0 4 * * *" v-slot="f">
            <AppInput :id="f.id" v-model="customCron" mono placeholder="0 4 * * *" :described-by="f.describedBy" @update:model-value="updateComputedCron" />
          </AppField>

          <p class="text-ui text-ink-muted" aria-live="polite">
            <span class="text-ink">{{ humanDescription }}</span> <span class="font-mono text-xs text-ink-faint">{{ form.cronExpression }}</span>
          </p>
        </fieldset>

        <AppField label="Contenu envoyé à chaque exécution (JSON)" :error="payloadError" v-slot="f">
          <AppTextarea :id="f.id" v-model="form.payloadJson" mono :rows="4" :invalid="f.invalid" :described-by="f.describedBy" />
        </AppField>
      </form>

      <template #footer>
        <AppButton variant="ghost" :disabled="creating" @click="showCreateModal = false">Annuler</AppButton>
        <AppButton variant="primary" type="submit" form="schedule-form" :loading="creating" :disabled="!form.name || !form.eventType || !form.endpointId">Créer la planification</AppButton>
      </template>
    </AppModal>

    <ConfirmModal
      v-model="showDeleteConfirm"
      danger
      title="Supprimer la planification"
      description="L'envoi automatique s'arrête immédiatement. Les événements déjà envoyés restent dans le journal."
      :target="scheduleToDelete ? `${scheduleToDelete.name}  ${scheduleToDelete.cron_expression}` : ''"
      :loading="isDeleting"
      @confirm="confirmDelete"
    />
  </div>
</template>

<script setup lang="ts">
import type { MenuItem } from '~/components/AppMenu.vue';

const { apiFetch } = useApi();
const { canOperate } = useAuth();
const notify = useNotify();

const limit = 50;

// Filtres reflétés dans l'URL : /schedules?search=…&status=PAUSED&page=2&id=…
const { state, write, reset } = useUrlState({ search: '', status: '', page: '1', id: '' }, () => {
  searchInput.value = state.search;
  fetchSchedules();
  if (state.id) loadDetail(state.id);
  else closePanelSilently();
});

const schedules = ref<any[]>([]);
const endpoints = ref<any[]>([]);
const total = ref(0);
const stats = reactive({ total: 0, active: 0, paused: 0 });
const loading = ref(true);
const firstLoad = ref(true);
const loadError = ref(false);

const searchInput = ref(state.search);
const page = computed(() => Math.max(1, parseInt(state.page, 10) || 1));
const hasFilters = computed(() => !!(state.search.trim() || state.status));

const statusFilters = computed(() => [
  { value: '', label: 'Toutes', count: firstLoad.value ? undefined : stats.total },
  { value: 'ACTIVE', label: 'Actives', tone: 'ok' as const, count: firstLoad.value ? undefined : stats.active },
  { value: 'PAUSED', label: 'Suspendues', tone: 'idle' as const, count: firstLoad.value ? undefined : stats.paused },
]);

// ---- Lecture de l'expression cron (les heures sont en UTC)
const dayNames: Record<string, string> = { '0': 'dimanche', '1': 'lundi', '2': 'mardi', '3': 'mercredi', '4': 'jeudi', '5': 'vendredi', '6': 'samedi', '7': 'dimanche' };
const weekDays: Record<string, string> = { '1': 'Lundi', '2': 'Mardi', '3': 'Mercredi', '4': 'Jeudi', '5': 'Vendredi', '6': 'Samedi', '0': 'Dimanche' };

const humanizeCron = (expr: string) => {
  if (!expr) return 'Fréquence indéfinie';
  const trimmed = expr.trim();

  if (trimmed === '* * * * *') return 'Toutes les minutes';
  if (trimmed === '*/5 * * * *') return 'Toutes les 5 minutes';
  if (trimmed === '*/10 * * * *') return 'Toutes les 10 minutes';
  if (trimmed === '*/15 * * * *') return 'Toutes les 15 minutes';
  if (trimmed === '*/30 * * * *') return 'Toutes les 30 minutes';
  if (trimmed === '0 * * * *') return 'Toutes les heures';

  const everyMinutes = trimmed.match(/^\*\/(\d+) \* \* \* \*$/);
  if (everyMinutes) return `Toutes les ${everyMinutes[1]} minutes`;
  const everyHours = trimmed.match(/^0 \*\/(\d+) \* \* \*$/);
  if (everyHours) return Number(everyHours[1]) === 1 ? 'Toutes les heures' : `Toutes les ${everyHours[1]} heures`;

  const parts = trimmed.split(/\s+/);
  if (parts.length === 5) {
    const [min, hour, dom, mon, dow] = parts;
    const fixedTime = !min.includes('*') && !hour.includes('*') && !min.includes('/') && !hour.includes('/') && !min.includes(',') && !hour.includes(',') && !min.includes('-') && !hour.includes('-');
    if (fixedTime && dom === '*' && mon === '*') {
      const time = `${hour.padStart(2, '0')}:${min.padStart(2, '0')} UTC`;
      if (dow === '*') return `Tous les jours à ${time}`;
      if (dow === '1-5') return `Du lundi au vendredi à ${time}`;
      if (dayNames[dow]) return `Chaque ${dayNames[dow]} à ${time}`;
    }
  }

  return `Expression cron ${trimmed}`;
};

// ---- Regroupement : par jour de prochaine exécution, puis les planifications suspendues
const groups = computed(() => {
  const active = schedules.value.filter((s) => s.is_active);
  const paused = schedules.value.filter((s) => !s.is_active);
  const byTime = (a: any, b: any) => {
    if (!a.next_run_at) return 1;
    if (!b.next_run_at) return -1;
    return new Date(a.next_run_at).getTime() - new Date(b.next_run_at).getTime();
  };
  const result: Array<{ key: string; label: string; items: any[] }> = [];
  for (const sc of [...active].sort(byTime)) {
    const key = sc.next_run_at ? dayKey(sc.next_run_at) : 'unknown';
    let group = result.find((g) => g.key === key);
    if (!group) {
      group = { key, label: sc.next_run_at ? formatDayLabel(sc.next_run_at) : 'Prochaine exécution en cours de calcul', items: [] };
      result.push(group);
    }
    group.items.push(sc);
  }
  if (paused.length) result.push({ key: 'paused', label: 'Suspendues', items: paused });
  return result;
});

// ---- Chargement
const fetchSchedules = async () => {
  try {
    loading.value = true;
    const params = new URLSearchParams({ limit: String(limit), offset: String((page.value - 1) * limit) });
    if (state.search.trim()) params.set('search', state.search.trim());
    if (state.status === 'ACTIVE') params.set('is_active', 'true');
    else if (state.status === 'PAUSED') params.set('is_active', 'false');

    const res = await apiFetch<any>(`/api/v1/schedules?${params.toString()}`);
    schedules.value = res.schedules || [];
    total.value = res.total ?? 0;
    if (res.stats) {
      stats.total = res.stats.total ?? 0;
      stats.active = res.stats.active ?? 0;
      stats.paused = res.stats.paused ?? 0;
    }
    loadError.value = false;
    if (selected.value) {
      const updated = schedules.value.find((s) => s.id === selected.value.id);
      if (updated) selected.value = { ...updated };
    }
  } catch (err) {
    loadError.value = true;
    console.error('Erreur chargement planifications :', err);
    if (schedules.value.length > 0) notify.fail('Actualisation impossible', err, 'La liste affichée peut ne plus être à jour.');
  } finally {
    loading.value = false;
    firstLoad.value = false;
  }
};

const fetchEndpoints = async () => {
  try {
    const res = await apiFetch<any>('/api/v1/endpoints?all=true');
    endpoints.value = res.endpoints || [];
  } catch (err) {
    console.error('Erreur chargement destinations :', err);
  }
};

const applyFilters = () => {
  state.page = '1';
  write();
  fetchSchedules();
};

let searchTimer: ReturnType<typeof setTimeout> | null = null;
const onSearchTyping = () => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(applySearch, 400);
};
const applySearch = () => {
  if (searchTimer) clearTimeout(searchTimer);
  if (state.search === searchInput.value.trim()) return;
  state.search = searchInput.value.trim();
  applyFilters();
};

const resetFilters = () => {
  const keepId = state.id;
  reset();
  state.id = keepId;
  searchInput.value = '';
  write();
  fetchSchedules();
};

const goToPage = (n: number) => {
  state.page = String(n);
  write();
  fetchSchedules();
};

// ---- Détail
const panelOpen = ref(false);
const selected = ref<any>(null);

const openDetail = async (id: string) => {
  state.id = id;
  write();
  await loadDetail(id);
};

const loadDetail = async (id: string) => {
  const inList = schedules.value.find((s) => s.id === id);
  if (inList) {
    selected.value = { ...inList };
    panelOpen.value = true;
    return;
  }
  // Planification absente de la page courante (lien direct) : on la cherche sans filtre
  try {
    const res = await apiFetch<any>(`/api/v1/schedules?limit=100&offset=0`);
    const found = (res.schedules || []).find((s: any) => s.id === id);
    if (!found) throw new Error('introuvable');
    selected.value = { ...found };
    panelOpen.value = true;
  } catch (err) {
    notify.fail('Planification introuvable', err, "Cette planification n'existe plus.");
    closePanel();
  }
};

const closePanelSilently = () => {
  panelOpen.value = false;
  selected.value = null;
};

const closePanel = () => {
  closePanelSilently();
  if (state.id) {
    state.id = '';
    write();
  }
};

const onPanelToggle = (open: boolean) => {
  if (!open) closePanel();
};

// ---- Actions
const triggeringId = ref('');
const togglingId = ref('');
const showDeleteConfirm = ref(false);
const scheduleToDelete = ref<any>(null);
const isDeleting = ref(false);

const handleTrigger = async (sc: any) => {
  try {
    triggeringId.value = sc.id;
    const res = await apiFetch<any>(`/api/v1/schedules/${sc.id}/trigger`, { method: 'POST' });
    notify.success('Webhook déclenché', `${sc.event_type} envoyé (événement ${res.event_id?.slice(0, 8) ?? ''}).`);
    await fetchSchedules();
  } catch (err) {
    notify.fail('Échec du déclenchement', err, "L'événement n'a pas pu être envoyé.");
  } finally {
    triggeringId.value = '';
  }
};

const handleToggleActive = async (sc: any) => {
  try {
    togglingId.value = sc.id;
    const nextState = !sc.is_active;
    await apiFetch(`/api/v1/schedules/${sc.id}`, { method: 'PATCH', body: { is_active: nextState } });
    notify.success(nextState ? 'Planification reprise' : 'Planification suspendue', sc.name);
    await fetchSchedules();
  } catch (err) {
    notify.fail("L'état n'a pas pu être modifié", err, 'Action impossible.');
  } finally {
    togglingId.value = '';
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
    const target = scheduleToDelete.value;
    await apiFetch(`/api/v1/schedules/${target.id}`, { method: 'DELETE' });
    notify.success('Planification supprimée', target.name);
    if (selected.value?.id === target.id) closePanel();
    showDeleteConfirm.value = false;
    scheduleToDelete.value = null;
    await fetchSchedules();
  } catch (err) {
    notify.fail('Suppression impossible', err, "La planification n'a pas pu être supprimée.");
  } finally {
    isDeleting.value = false;
  }
};

const menuFor = (sc: any): MenuItem[][] => {
  const common: MenuItem[] = [{ label: 'Voir le détail', click: () => openDetail(sc.id) }];
  if (canOperate.value) {
    common.push({ label: 'Déclencher maintenant', disabled: sc.endpoint_is_active === false, hint: 'destination en pause', click: () => handleTrigger(sc) });
    common.push({ label: sc.is_active ? 'Suspendre' : 'Reprendre', click: () => handleToggleActive(sc) });
  }
  return [common, canOperate.value ? [{ label: 'Supprimer', danger: true, click: () => promptDelete(sc) }] : []];
};

// ---- Création, avec le générateur de fréquence
const showCreateModal = ref(false);
const creating = ref(false);
const createError = ref('');
const payloadError = ref('');

const form = reactive({
  name: '',
  eventType: 'system.cron',
  endpointId: '',
  cronExpression: '0 * * * *',
  payloadJson: '{\n  "source": "cron_scheduler"\n}',
});

const selectedPreset = ref('hourly');
const timeOfDay = ref('09:00');
const dayOfWeek = ref('1');
const customCron = ref('0 9 * * 1-5');

const frequencyPresets = [
  { value: 'every_5m', label: 'Toutes les 5 min' },
  { value: 'every_15m', label: 'Toutes les 15 min' },
  { value: 'every_30m', label: 'Toutes les 30 min' },
  { value: 'hourly', label: 'Toutes les heures' },
  { value: 'daily', label: 'Tous les jours' },
  { value: 'workdays', label: 'Jours ouvrés' },
  { value: 'weekly', label: 'Chaque semaine' },
  { value: 'custom', label: 'Expression cron' },
];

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

const humanDescription = computed(() => humanizeCron(form.cronExpression));

// Heure UTC saisie, convertie en heure locale (aujourd'hui)
const localEquivalent = computed(() => {
  const [hh, mm] = (timeOfDay.value || '09:00').split(':').map((s) => parseInt(s, 10));
  const now = new Date();
  return formatClock(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), isNaN(hh) ? 9 : hh, isNaN(mm) ? 0 : mm)));
});

const openCreateModal = () => {
  form.name = '';
  form.eventType = 'system.cron';
  form.payloadJson = '{\n  "source": "cron_scheduler"\n}';
  selectedPreset.value = 'hourly';
  createError.value = '';
  payloadError.value = '';
  updateComputedCron();
  if (endpoints.value.length > 0 && !form.endpointId) form.endpointId = endpoints.value[0].id;
  showCreateModal.value = true;
};

const handleCreateSchedule = async () => {
  createError.value = '';
  payloadError.value = '';
  let payload: unknown = {};
  try {
    payload = JSON.parse(form.payloadJson);
  } catch {
    payloadError.value = "Ce contenu n'est pas du JSON valide. Vérifiez les guillemets et les virgules.";
    return;
  }

  try {
    creating.value = true;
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
    notify.success('Planification créée', `${form.name} : ${humanDescription.value.toLowerCase()}.`);
    showCreateModal.value = false;
    await fetchSchedules();
  } catch (err: any) {
    createError.value = errorMessage(err, 'Expression cron invalide ou erreur du serveur.');
  } finally {
    creating.value = false;
  }
};

onMounted(async () => {
  await Promise.all([fetchSchedules(), fetchEndpoints()]);
  if (state.id) loadDetail(state.id);
});

onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer);
});
</script>
