<template>
  <div class="flex min-h-0 items-start gap-0">
    <div class="min-w-0 flex-1">
      <PageHeader title="Événements" description="Chaque webhook reçu, ses tentatives de livraison et son contenu.">
        <AppButton
          v-if="canOperate && state.status === 'DEAD_LETTER' && events.length > 0"
          variant="primary"
          @click="showDlqConfirm = true"
        >
          Rejouer toute la file DLQ
        </AppButton>
        <AppButton icon="i-heroicons-arrow-path" :loading="loading && !firstLoad" @click="fetchEvents()">Actualiser</AppButton>
      </PageHeader>

      <!-- Filtres : recherche, destination, état -->
      <div class="mb-3 flex flex-wrap items-center gap-x-4 gap-y-3">
        <div class="relative min-w-[14rem] max-w-md flex-1">
          <UIcon name="i-heroicons-magnifying-glass" class="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-faint" aria-hidden="true" />
          <AppInput
            v-model="searchInput"
            aria-label="Rechercher un événement"
            placeholder="Identifiant, type ou clé d'idempotence"
            class="!pl-8"
            @update:model-value="onSearchTyping"
            @keydown.enter="applySearch"
          />
        </div>
        <AppSelect v-model="state.endpoint_id" aria-label="Destination" class="!w-52" @update:model-value="applyFilters">
          <option value="">Toutes les destinations</option>
          <option v-for="ep in endpoints" :key="ep.id" :value="ep.id">{{ ep.name }}</option>
        </AppSelect>
        <FilterChips v-model="state.status" label="État de livraison" :items="statusFilters" @update:model-value="applyFilters" />
        <button v-if="hasFilters" type="button" class="text-ui text-accent hover:text-accent-hover hover:underline" @click="resetFilters">
          Réinitialiser
        </button>
      </div>

      <!-- Échecs définitifs regroupés par destination : un rejeu ciblé plutôt qu'un bouton par ligne -->
      <section v-if="canOperate && state.status === 'DEAD_LETTER' && dlqGroups.length > 0" class="mb-4" aria-labelledby="dlq-groups-title">
        <h2 id="dlq-groups-title" class="mb-1.5 text-base font-semibold text-ink">Par destination</h2>
        <ul class="m-0 list-none rounded-ui border border-line bg-surface p-0">
          <li v-for="g in dlqGroups" :key="g.id" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-2.5 last:border-b-0">
            <div class="min-w-0">
              <p class="truncate text-ui text-ink"><span class="font-medium">{{ g.name }}</span> <span class="text-ink-muted">: {{ plural(g.count, 'échec définitif', 'échecs définitifs') }}</span></p>
              <p v-if="g.circuit !== 'CLOSED'" class="text-xs text-warn">
                Le circuit de cette destination est {{ g.circuit === 'OPEN' ? 'ouvert' : 'en test' }} : un rejeu échouera de nouveau tant qu'il n'est pas rétabli.
                <NuxtLink :to="`/endpoints?id=${g.id}`" class="underline underline-offset-2">Voir la destination</NuxtLink>
              </p>
            </div>
            <AppButton size="sm" :disabled="replayingGroup !== ''" :loading="replayingGroup === g.id" @click="groupToReplay = g">Rejouer ces {{ g.count }}</AppButton>
          </li>
        </ul>
        <p v-if="dlqGroupsTruncated" class="mt-1.5 text-xs text-ink-faint">Seuls les 100 échecs les plus récents sont regroupés ici.</p>
      </section>

      <p class="mb-2 text-xs text-ink-muted" aria-live="polite">{{ loading && firstLoad ? 'Chargement…' : plural(total, 'événement', 'événements') }}</p>

      <div class="rounded-ui border border-line">
        <SkeletonRows v-if="firstLoad && loading" :rows="8" :widths="[12, 10, 24, 22, 8]" row-height="3.375rem" />

        <ErrorState
          v-else-if="loadError && events.length === 0"
          title="Impossible de charger les événements"
          description="Le serveur n'a pas répondu. Vos filtres sont conservés."
          :retrying="loading"
          @retry="fetchEvents()"
        />

        <EmptyState
          v-else-if="events.length === 0"
          :title="hasFilters ? 'Aucun événement ne correspond' : 'Aucun événement reçu'"
          :description="hasFilters
            ? 'Modifiez les filtres ou la recherche pour élargir les résultats.'
            : 'Vos services envoient des événements avec une clé d\'API. Vous pouvez aussi en envoyer un de démonstration.'"
        >
          <template v-if="!hasFilters" #preview>
            <div class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 px-4 py-3">
              <p class="flex items-center gap-2 text-ink-muted"><span class="h-2 w-2 rounded-full bg-ok"></span>Livré</p>
              <div class="min-w-0"><p class="font-mono text-[13.5px] text-ink">order.created</p><p class="truncate font-mono text-xs text-ink-faint">Facturation Stripe</p></div>
              <p class="font-mono text-xs text-ink-faint">14:32:08</p>
            </div>
          </template>
          <AppButton v-if="hasFilters" @click="resetFilters">Réinitialiser les filtres</AppButton>
          <AppButton v-else-if="canOperate && endpoints.length > 0" variant="primary" :loading="sendingDemo" @click="sendDemoWebhook">
            Envoyer un événement de démonstration
          </AppButton>
        </EmptyState>

        <div v-else class="overflow-x-auto" :aria-busy="loading || undefined">
          <table class="tbl min-w-[44rem]">
            <thead>
              <tr>
                <th>Reçu</th>
                <th>État</th>
                <th>Événement</th>
                <th>Destination</th>
                <th class="col-end">Essais</th>
                <th><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="ev in events"
                :key="ev.id"
                class="cursor-pointer"
                :class="{ 'row-alert': ev.status === 'DEAD_LETTER' }"
                :data-selected="ev.id === state.id"
                @click="openDetail(ev.id)"
              >
                <td class="whitespace-nowrap font-mono text-xs text-ink-muted"><TimeText :value="ev.created_at" /></td>
                <td>
                  <StatusDot :tone="eventStatusInfo(ev.status).tone" :label="eventStatusInfo(ev.status).label" :plain="ev.status === 'DEAD_LETTER'" :title="eventStatusInfo(ev.status).description" />
                </td>
                <td class="max-w-[18rem]">
                  <div class="grid leading-snug">
                    <button type="button" class="row-link text-left font-mono text-[13.5px] text-ink max-sm:[overflow-wrap:anywhere] sm:truncate" @click.stop="openDetail(ev.id)"><template v-for="(part, i) in typeParts(ev.event_type)" :key="i"><wbr v-if="i" />{{ part }}</template></button>
                    <span class="truncate font-mono text-xs text-ink-faint">{{ ev.id.slice(0, 8) }}<template v-if="ev.idempotency_key"> · clé {{ ev.idempotency_key }}</template></span>
                  </div>
                </td>
                <td class="max-w-[16rem]">
                  <div class="grid leading-snug">
                    <span class="truncate text-ink">{{ ev.endpoint_name }}</span>
                    <span class="truncate font-mono text-xs text-ink-faint" :title="ev.endpoint_url">{{ ev.endpoint_url }}</span>
                  </div>
                </td>
                <td class="col-end whitespace-nowrap">
                  <div class="grid leading-snug">
                    <span class="font-mono text-xs text-ink" :title="replaysText(ev) || undefined">{{ Math.min(ev.attempts_count, ev.max_retries) }}/{{ ev.max_retries }}</span>
                    <span v-if="replaysText(ev)" class="text-xs text-ink-faint">{{ replaysText(ev) }}</span>
                    <span v-if="ev.status === 'PENDING' && ev.next_retry_at" class="text-xs text-warn">{{ formatCountdown(ev.next_retry_at) }}</span>
                  </div>
                </td>
                <td class="col-end whitespace-nowrap" @click.stop>
                  <AppButton v-if="canOperate && isReplayable(ev.status)" size="sm" class="row-action" :loading="replayingId === ev.id" @click="handleReplay(ev.id)">Rejouer</AppButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <AppPagination :total="total" :page="page" :page-size="limit" :loading="loading" class="border-t border-line" @update:page="goToPage" />
      </div>
    </div>

    <!-- Inspection d'un événement -->
    <SidePanel v-model="panelOpen" :title="detail?.event.event_type || 'Événement'" @update:model-value="onPanelToggle">
      <template #subtitle>
        <span v-if="detail" class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <StatusDot :tone="eventStatusInfo(detail.event.status).tone" :label="eventStatusInfo(detail.event.status).label" />
          <span class="inline-flex items-center gap-1 font-mono">{{ detail.event.id.slice(0, 8) }}<CopyButton :text="detail.event.id" label="Copier l'identifiant" icon-only variant="ghost" /></span>
        </span>
      </template>

      <div v-if="detailLoading" class="grid gap-3" aria-busy="true">
        <span v-for="n in 4" :key="n" class="block h-3 animate-row-pulse rounded-[2px] bg-line-strong" :style="{ width: `${90 - n * 12}%` }"></span>
        <span class="sr-only">Chargement de l'événement</span>
      </div>

      <div v-else-if="detail" class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        <dl class="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-ui">
          <dt class="text-xs text-ink-faint">Destination</dt>
          <dd class="min-w-0"><span class="text-ink">{{ detail.event.endpoint_name }}</span><br /><span class="break-all font-mono text-xs text-ink-muted">{{ detail.event.endpoint_url }}</span></dd>
          <dt class="text-xs text-ink-faint">Reçu</dt>
          <dd class="font-mono text-xs text-ink-muted"><TimeText :value="detail.event.created_at" /></dd>
          <dt class="text-xs text-ink-faint">Idempotence</dt>
          <dd class="break-all font-mono text-xs text-ink-muted">{{ detail.event.idempotency_key || 'Aucune clé' }}</dd>
        </dl>

        <AppTabs v-model="activeTab" id-prefix="event" label="Détails de l'événement" :items="[{ value: 'attempts', label: 'Tentatives', count: detail.attempts.length }, { value: 'payload', label: 'Contenu JSON' }]" />

        <div v-if="activeTab === 'attempts'" id="event-panel-attempts" role="tabpanel" aria-labelledby="event-tab-attempts">
          <p v-if="detail.attempts.length === 0" class="py-4 text-ui text-ink-muted">Aucune tentative pour l'instant : l'événement attend d'être envoyé.</p>
          <ol v-else class="m-0 list-none p-0">
            <li v-for="att in attemptsDesc" :key="att.id" class="grid gap-1 border-b border-line py-2.5 first:pt-0">
              <div class="flex items-baseline justify-between gap-3">
                <span class="flex items-baseline gap-2">
                  <span class="font-mono text-xs font-medium" :class="toneTextClass(httpTone(att.response_status))">{{ att.response_status || 'ERR' }}</span>
                  <span class="text-ui text-ink-muted">Tentative {{ att.attempt_number }}</span>
                </span>
                <span class="whitespace-nowrap font-mono text-xs text-ink-muted"><TimeText :value="att.created_at || att.attempted_at" /></span>
              </div>
              <p class="font-mono text-xs text-ink-faint">{{ formatDuration(att.latency_ms) }}</p>
              <p v-if="att.error_message" class="text-xs text-danger">{{ att.error_message }}</p>
              <CodeBlock v-if="att.response_body_snippet" :code="att.response_body_snippet" label="Réponse du serveur récepteur" :copy="false" max-height="6rem" />
            </li>
          </ol>
        </div>

        <div v-else id="event-panel-payload" role="tabpanel" aria-labelledby="event-tab-payload">
          <CodeBlock :code="payloadText" label="Contenu envoyé" copy-label="Copier le JSON" max-height="22rem" />
        </div>
      </div>

      <div v-if="detail && canOperate && isReplayable(detail.event.status)" class="mt-5 flex justify-end border-t border-line pt-3">
        <AppButton variant="primary" :loading="replayingId === detail.event.id" @click="handleReplay(detail.event.id)">Rejouer l'événement</AppButton>
      </div>
    </SidePanel>

    <ConfirmModal
      :model-value="groupToReplay !== null"
      :title="groupToReplay ? `Rejouer ${plural(groupToReplay.count, 'événement')}` : ''"
      :description="groupToReplay ? `Les ${plural(groupToReplay.count, 'événement en échec définitif', 'événements en échec définitifs')} vers ${groupToReplay.name} seront replacés en file d'envoi, un par un. Vérifiez d'abord que ce serveur répond de nouveau.` : ''"
      :confirm-label="groupToReplay ? `Rejouer ces ${groupToReplay.count}` : 'Rejouer'"
      :loading="replayingGroup !== ''"
      @update:model-value="(open: boolean) => { if (!open) groupToReplay = null; }"
      @confirm="confirmGroupReplay"
    />

    <ConfirmModal
      v-model="showDlqConfirm"
      title="Rejouer toute la file DLQ"
      :description="`Tous les événements en échec définitif seront replacés en file d'envoi immédiatement. Vérifiez d'abord que le serveur récepteur répond de nouveau.`"
      confirm-label="Rejouer la file DLQ"
      :loading="replayingMass"
      @confirm="confirmMassReplay"
    />
  </div>
</template>

<script setup lang="ts">
const { apiFetch } = useApi();
const { canOperate } = useAuth();
const notify = useNotify();

// Un type d'événement long se coupe après un point ou un tiret bas plutôt qu'au milieu d'un mot (petits écrans)
const typeParts = (t: string) => t.split(/(?<=[._-])/);

const limit = 20;

// Filtres reflétés dans l'URL : /events?status=DEAD_LETTER&endpoint_id=…&search=…&page=2&id=…
const { state, write, reset } = useUrlState(
  { status: '', endpoint_id: '', search: '', page: '1', id: '' },
  () => {
    searchInput.value = state.search;
    fetchEvents();
    syncDetailWithUrl();
  },
);

const events = ref<any[]>([]);
const total = ref(0);
const loading = ref(true);
const firstLoad = ref(true);
const loadError = ref(false);
const endpoints = ref<any[]>([]);

const searchInput = ref(state.search);
const page = computed(() => Math.max(1, parseInt(state.page, 10) || 1));
const hasFilters = computed(() => !!(state.status || state.endpoint_id || state.search.trim()));

const statusFilters = [
  { value: '', label: 'Tous' },
  { value: 'DELIVERED', label: 'Livrés', tone: 'ok' as const },
  { value: 'PENDING', label: 'En attente', tone: 'warn' as const },
  { value: 'DEAD_LETTER', label: 'Échecs définitifs', tone: 'danger' as const },
  { value: 'FAILED', label: 'Échecs', tone: 'failed' as const },
];

// Détail
const panelOpen = ref(false);
const detail = ref<any>(null);
const detailLoading = ref(false);
const activeTab = ref<'attempts' | 'payload'>('attempts');
const replayingId = ref('');
const showDlqConfirm = ref(false);
const replayingMass = ref(false);
const sendingDemo = ref(false);

// Regroupement des échecs définitifs par destination (calculé côté interface, à partir de la liste des événements)
interface DlqGroup { id: string; name: string; count: number; ids: string[]; circuit: string }
const dlqGroups = ref<DlqGroup[]>([]);
const dlqGroupsTruncated = ref(false);
const groupToReplay = ref<DlqGroup | null>(null);
const replayingGroup = ref('');

const fetchDlqGroups = async () => {
  if (state.status !== 'DEAD_LETTER' || !canOperate.value) {
    dlqGroups.value = [];
    return;
  }
  try {
    const params = new URLSearchParams({ limit: '100', offset: '0', status: 'DEAD_LETTER' });
    if (state.endpoint_id) params.set('endpoint_id', state.endpoint_id);
    if (state.search.trim()) params.set('search', state.search.trim());
    const res = await apiFetch<any>(`/api/v1/events?${params.toString()}`);
    const byId = new Map<string, DlqGroup>();
    for (const ev of res.events || []) {
      const circuit = endpoints.value.find((e: any) => e.id === ev.endpoint_id)?.circuit_state ?? 'CLOSED';
      const g = byId.get(ev.endpoint_id) ?? { id: ev.endpoint_id, name: ev.endpoint_name, count: 0, ids: [], circuit };
      g.count++;
      g.ids.push(ev.id);
      byId.set(ev.endpoint_id, g);
    }
    dlqGroups.value = [...byId.values()].sort((a, b) => b.count - a.count);
    dlqGroupsTruncated.value = (res.total ?? 0) > (res.events || []).length;
  } catch {
    dlqGroups.value = [];
  }
};

const confirmGroupReplay = async () => {
  const group = groupToReplay.value;
  if (!group) return;
  replayingGroup.value = group.id;
  let done = 0;
  let failed = 0;
  // Rejeux envoyés par petits lots, avec les appels existants (un événement à la fois côté serveur)
  for (let i = 0; i < group.ids.length; i += 4) {
    const results = await Promise.allSettled(group.ids.slice(i, i + 4).map((id) => apiFetch(`/api/v1/events/${id}/replay`, { method: 'POST' })));
    done += results.filter((r) => r.status === 'fulfilled').length;
    failed += results.filter((r) => r.status === 'rejected').length;
  }
  replayingGroup.value = '';
  groupToReplay.value = null;
  if (failed === 0) notify.success('Rejeu programmé', `${plural(done, 'événement replacé', 'événements replacés')} en file d'envoi vers ${group.name}.`);
  else notify.warning('Rejeu partiel', `${done} replacé(s), ${failed} en échec. Réessayez pour les restants.`);
  await fetchEvents();
};

const attemptsDesc = computed(() => [...(detail.value?.attempts ?? [])].sort((a, b) => b.attempt_number - a.attempt_number));
const payloadText = computed(() => JSON.stringify(detail.value?.event?.payload ?? {}, null, 2));
const isReplayable = (status: string) => status === 'DEAD_LETTER' || status === 'FAILED';
// Un rejeu relance des tentatives au-delà du maximum prévu : on affiche le maximum et on explique l'excédent
const replaysText = (ev: any) => {
  const extra = ev.attempts_count - ev.max_retries;
  return extra > 0 ? `+${extra} après rejeu` : '';
};

const formatCountdown = (isoDate: string) => {
  const diffSec = Math.round((new Date(isoDate).getTime() - Date.now()) / 1000);
  if (diffSec <= 0) return 'réessai imminent';
  if (diffSec < 60) return `réessai dans ${diffSec} s`;
  return `réessai dans ~${Math.round(diffSec / 60)} min`;
};

const fetchEvents = async () => {
  try {
    loading.value = true;
    const params = new URLSearchParams({ limit: String(limit), offset: String((page.value - 1) * limit) });
    if (state.status) params.set('status', state.status);
    if (state.endpoint_id) params.set('endpoint_id', state.endpoint_id);
    if (state.search.trim()) params.set('search', state.search.trim());
    const res = await apiFetch<any>(`/api/v1/events?${params.toString()}`);
    events.value = res.events || [];
    total.value = res.total ?? 0;
    loadError.value = false;
    fetchDlqGroups();
  } catch (err) {
    loadError.value = true;
    console.error('Erreur chargement événements :', err);
    // Des données sont déjà affichées : elles restent, mais on signale que la liste n'est pas à jour
    if (events.value.length > 0) notify.fail('Actualisation impossible', err, 'La liste affichée peut ne plus être à jour.');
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

/** Un filtre change : retour à la première page, URL mise à jour, rechargement. */
const applyFilters = () => {
  state.page = '1';
  write();
  fetchEvents();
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
  fetchEvents();
};

const goToPage = (n: number) => {
  state.page = String(n);
  write();
  fetchEvents();
};

const openDetail = async (id: string) => {
  state.id = id;
  write();
  await loadDetail(id);
};

const loadDetail = async (id: string) => {
  try {
    panelOpen.value = true;
    detailLoading.value = !detail.value || detail.value.event.id !== id;
    const res = await apiFetch<any>(`/api/v1/events/${id}`);
    if (state.id !== id) return;
    detail.value = res;
    if (detailLoading.value) activeTab.value = 'attempts';
  } catch (err) {
    notify.fail("Impossible de charger l'événement", err, "L'événement est introuvable ou le serveur n'a pas répondu.");
    closePanel();
  } finally {
    detailLoading.value = false;
  }
};

const closePanel = () => {
  panelOpen.value = false;
  detail.value = null;
  if (state.id) {
    state.id = '';
    write();
  }
};

const onPanelToggle = (open: boolean) => {
  if (!open) closePanel();
};

const syncDetailWithUrl = () => {
  if (state.id) loadDetail(state.id);
  else if (panelOpen.value) {
    panelOpen.value = false;
    detail.value = null;
  }
};

const handleReplay = async (id: string) => {
  try {
    replayingId.value = id;
    await apiFetch(`/api/v1/events/${id}/replay`, { method: 'POST' });
    notify.success('Rejeu programmé', "L'événement est replacé en file d'envoi.");
    await fetchEvents();
    if (state.id === id) await loadDetail(id);
  } catch (err) {
    notify.fail('Échec du rejeu', err, "L'événement n'a pas pu être rejoué.");
  } finally {
    replayingId.value = '';
  }
};

const confirmMassReplay = async () => {
  try {
    replayingMass.value = true;
    const res = await apiFetch<any>('/api/v1/events/replay-dlq', { method: 'POST' });
    notify.success('File DLQ rejouée', `${plural(res.count ?? 0, 'événement replacé', 'événements replacés')} en file d'envoi.`);
    showDlqConfirm.value = false;
    await fetchEvents();
  } catch (err) {
    notify.fail('Échec du rejeu de la file DLQ', err, 'Action impossible.');
  } finally {
    replayingMass.value = false;
  }
};

const sendDemoWebhook = async () => {
  if (endpoints.value.length === 0) return;
  try {
    sendingDemo.value = true;
    const target = endpoints.value[0];
    const res = await apiFetch<any>('/api/v1/events', {
      method: 'POST',
      body: {
        endpoint_id: target.id,
        event_type: 'order.payment_completed',
        idempotency_key: `pay_${Date.now()}`,
        payload: {
          order_id: `ord_${Math.floor(Math.random() * 100000)}`,
          amount_cents: 4999,
          currency: 'EUR',
          customer: { name: 'Jean Dupont', email: 'jean.dupont@example.com' },
          status: 'paid',
        },
      },
    });
    notify.success('Événement de démonstration envoyé', `Événement ${res.event_id?.slice(0, 8) ?? ''} en cours de livraison.`);
    await fetchEvents();
  } catch (err) {
    notify.fail("Échec de l'envoi", err, "L'événement de démonstration n'a pas pu être envoyé.");
  } finally {
    sendingDemo.value = false;
  }
};

onMounted(async () => {
  await Promise.all([fetchEndpoints(), fetchEvents()]);
  if (state.id) loadDetail(state.id);
});

onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer);
});
</script>
