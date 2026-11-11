<template>
  <div class="flex min-h-0 items-start">
    <div class="min-w-0 flex-1">
      <PageHeader title="Destinations" description="Les URL qui reçoivent vos webhooks, signées avec HMAC.">
        <AppButton icon="i-heroicons-arrow-path" :loading="loading && !firstLoad" @click="fetchEndpoints()">Actualiser</AppButton>
        <AppButton v-if="canOperate" variant="primary" icon="i-heroicons-plus" @click="openCreateModal">Nouvelle destination</AppButton>
      </PageHeader>

      <!-- Une phrase de synthèse à la place des cartes de compteurs -->
      <p v-if="firstLoad ? false : stats.total > 0" class="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-ui text-ink-muted">
        <span><b class="font-medium text-ink">{{ stats.total }}</b> {{ stats.total > 1 ? 'destinations' : 'destination' }}</span>
        <span><b class="font-medium text-ink">{{ stats.active }}</b> {{ stats.active > 1 ? 'actives' : 'active' }}</span>
        <span v-if="stats.tripped > 0" class="text-danger"><b class="font-medium">{{ stats.tripped }}</b> {{ stats.tripped > 1 ? 'circuits ouverts' : 'circuit ouvert' }}</span>
      </p>

      <div class="mb-3 flex flex-wrap items-center gap-x-4 gap-y-3">
        <div class="relative min-w-[14rem] max-w-sm flex-1">
          <UIcon name="i-heroicons-magnifying-glass" class="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-faint" aria-hidden="true" />
          <AppInput
            v-model="searchInput"
            aria-label="Rechercher une destination"
            placeholder="Nom ou URL"
            class="!pl-8"
            @update:model-value="onSearchTyping"
            @keydown.enter="applySearch"
          />
        </div>
        <FilterChips v-model="state.circuit_state" label="État du circuit" :items="circuitFilters" @update:model-value="applyFilters" />
        <AppSelect v-model="state.is_active" aria-label="Activité" class="!w-40" @update:model-value="applyFilters">
          <option value="">Toutes</option>
          <option value="true">Actives</option>
          <option value="false">En pause</option>
        </AppSelect>
        <button v-if="hasFilters" type="button" class="text-ui text-accent hover:text-accent-hover hover:underline" @click="resetFilters">Réinitialiser</button>
      </div>

      <div class="rounded-ui border border-line">
        <SkeletonRows v-if="firstLoad && loading" :rows="5" :widths="[26, 18, 8]" row-height="3.5rem" />

        <ErrorState
          v-else-if="loadError && endpoints.length === 0"
          title="Impossible de charger les destinations"
          description="Le serveur n'a pas répondu. Vos filtres sont conservés."
          :retrying="loading"
          @retry="fetchEndpoints()"
        />

        <EmptyState
          v-else-if="endpoints.length === 0"
          :title="hasFilters ? 'Aucune destination ne correspond' : 'Aucune destination'"
          :description="hasFilters
            ? 'Modifiez les filtres ou la recherche pour élargir les résultats.'
            : 'Une destination est l\'URL de votre serveur qui reçoit les webhooks. Vous pouvez aussi utiliser un récepteur de test comme webhook.site.'"
        >
          <template v-if="!hasFilters" #preview>
            <div class="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-4 px-4 py-3">
              <div class="min-w-0"><p class="font-medium text-ink">Facturation Stripe</p><p class="truncate font-mono text-xs text-ink-faint">https://api.exemple.fr/webhooks/stripe</p></div>
              <div class="min-w-0"><p class="flex items-center gap-2 text-ink-muted"><span class="h-2 w-2 rounded-full bg-ok"></span>Circuit fermé</p><p class="text-xs text-ink-faint">Aucun échec récent</p></div>
            </div>
          </template>
          <AppButton v-if="hasFilters" @click="resetFilters">Réinitialiser les filtres</AppButton>
          <AppButton v-else-if="canOperate" variant="primary" icon="i-heroicons-plus" @click="openCreateModal">Ajouter une destination</AppButton>
        </EmptyState>

        <ul v-else class="m-0 list-none p-0" :aria-busy="loading || undefined">
          <li
            v-for="ep in endpoints"
            :key="ep.id"
            class="row group relative grid cursor-pointer grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_9.75rem] items-center gap-x-4 gap-y-1 border-b border-line py-2.5 pl-3.5 pr-3 last:border-b-0 hover:bg-raised/60 max-md:grid-cols-[minmax(0,1fr)_auto]"
            :class="[ep.id === state.id ? 'bg-raised' : '', ep.circuit_state === 'OPEN' ? 'shadow-[inset_2px_0_0_rgb(var(--danger))]' : '']"
            :data-selected="ep.id === state.id"
            @click="openDetail(ep.id)"
          >
            <!-- Identité -->
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <button type="button" class="row-link truncate font-medium" :class="ep.is_active ? 'text-ink' : 'text-ink-muted'" @click.stop="openDetail(ep.id)">{{ ep.name }}</button>
                <AppTag v-if="isLocalUrl(ep.url)">Local</AppTag>
              </div>
              <p class="truncate font-mono text-xs text-ink-faint" :title="ep.url">{{ ep.url }}</p>
            </div>

            <!-- État -->
            <div class="min-w-0 max-md:col-start-1 max-md:row-start-2">
              <StatusDot v-if="!ep.is_active" tone="idle" label="En pause" />
              <StatusDot v-else :tone="circuitStateInfo(ep.circuit_state).tone" :label="circuitStateInfo(ep.circuit_state).label" />
              <p class="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-faint">
                <template v-if="!ep.is_active">
                  <span>Ne reçoit aucun envoi</span>
                  <span v-if="ep.circuit_state !== 'CLOSED'">· {{ circuitStateInfo(ep.circuit_state).label.toLowerCase() }}</span>
                </template>
                <template v-else-if="ep.consecutive_failures > 0">
                  <span :class="ep.consecutive_failures >= FAILURE_THRESHOLD ? 'text-danger' : 'text-warn'">{{ plural(ep.consecutive_failures, 'échec consécutif', 'échecs consécutifs') }}</span>
                  <span class="inline-flex gap-[3px]" aria-hidden="true">
                    <i v-for="seg in FAILURE_THRESHOLD" :key="seg" class="h-1 w-2.5 rounded-[1px]" :class="seg <= ep.consecutive_failures ? (ep.consecutive_failures >= FAILURE_THRESHOLD ? 'bg-danger' : 'bg-warn') : 'bg-line-strong'"></i>
                  </span>
                </template>
                <span v-else>Aucun échec récent</span>
              </p>
            </div>

            <!-- Actions : « Rétablir » toujours visible (une action est attendue), le reste au survol ou dans le menu -->
            <div class="flex items-center justify-end gap-1.5 max-md:row-span-2 max-md:row-start-1 max-md:col-start-2" @click.stop>
              <AppButton v-if="canOperate && ep.circuit_state !== 'CLOSED'" size="sm" :loading="resettingId === ep.id" @click="handleResetCircuit(ep.id)">Rétablir</AppButton>
              <AppButton
                v-else-if="canOperate && ep.is_active"
                size="sm"
                class="row-action"
                :loading="testingId === ep.id"
                @click="handleSendTest(ep)"
              >Envoyer un test</AppButton>
              <AppMenu :groups="menuFor(ep)" :label="`Actions pour ${ep.name}`" />
            </div>
          </li>
        </ul>

        <AppPagination :total="total" :page="page" :page-size="limit" :loading="loading" class="border-t border-line" @update:page="goToPage" />
      </div>
    </div>

    <!-- Détail technique : secret de signature, circuit, exemples de code -->
    <SidePanel v-model="panelOpen" :title="selected?.name || 'Destination'" @update:model-value="onPanelToggle">
      <template #subtitle>
        <span v-if="selected" class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <StatusDot v-if="!selected.is_active" tone="idle" label="En pause" />
          <StatusDot v-else :tone="circuitStateInfo(selected.circuit_state).tone" :label="circuitStateInfo(selected.circuit_state).label" />
        </span>
      </template>

      <div v-if="selected" class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        <dl class="grid grid-cols-[6rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 text-ui">
          <dt class="pt-1 text-xs text-ink-faint">URL</dt>
          <dd class="flex min-w-0 items-start gap-1">
            <span class="min-w-0 break-all pt-0.5 font-mono text-xs text-ink">{{ selected.url }}</span>
            <CopyButton :text="selected.url" label="Copier l'URL" icon-only variant="ghost" />
          </dd>
          <dt class="pt-1 text-xs text-ink-faint">Identifiant</dt>
          <dd class="flex min-w-0 items-start gap-1">
            <span class="min-w-0 break-all pt-0.5 font-mono text-xs text-ink-muted">{{ selected.id }}</span>
            <CopyButton :text="selected.id" label="Copier l'identifiant" icon-only variant="ghost" />
          </dd>
        </dl>

        <AppTabs v-model="detailTab" id-prefix="endpoint" label="Détails de la destination" :items="[{ value: 'signature', label: 'Signature' }, { value: 'circuit', label: 'Circuit' }, { value: 'code', label: 'Code' }]" />

        <div v-if="detailTab === 'signature'" id="endpoint-panel-signature" role="tabpanel" aria-labelledby="endpoint-tab-signature" class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
          <SecretField :key="selected.id" label="Secret de signature" :value="selected.secret" hint="À garder confidentiel." />
          <p class="text-ui text-ink-muted">
            Chaque requête porte l'en-tête <code class="font-mono text-xs text-ink">X-Webhook-Signature</code>, un HMAC-SHA256 du contenu calculé avec ce secret.
            Recalculez-le côté récepteur pour vérifier l'origine du message.
          </p>
        </div>

        <div v-else-if="detailTab === 'circuit'" id="endpoint-panel-circuit" role="tabpanel" aria-labelledby="endpoint-tab-circuit" class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
          <dl class="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-ui">
            <dt class="text-xs text-ink-faint">État</dt>
            <dd><StatusDot :tone="circuitStateInfo(selected.circuit_state).tone" :label="circuitStateInfo(selected.circuit_state).label" /></dd>
            <dt class="text-xs text-ink-faint">Échecs</dt>
            <dd class="tabular-nums text-ink">{{ selected.consecutive_failures }} sur {{ FAILURE_THRESHOLD }} avant ouverture</dd>
          </dl>
          <p class="text-ui text-ink-muted">{{ circuitStateInfo(selected.circuit_state).description }}</p>
          <AppButton v-if="canOperate && selected.circuit_state !== 'CLOSED'" variant="primary" class="self-start" :loading="resettingId === selected.id" @click="handleResetCircuit(selected.id)">Rétablir le circuit</AppButton>
        </div>

        <div v-else id="endpoint-panel-code" role="tabpanel" aria-labelledby="endpoint-tab-code" class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
          <CodeBlock :code="codeSnippet" label="Vérifier la signature côté récepteur" copy-label="Copier le code">
            <template #actions>
              <FilterChips v-model="codeLang" label="Langage" :items="codeLangs" />
            </template>
          </CodeBlock>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <NuxtLink :to="`/events?endpoint_id=${selected.id}`" class="text-ui text-accent hover:text-accent-hover hover:underline">Voir les événements de cette destination</NuxtLink>
          <div v-if="canOperate" class="flex gap-2">
            <AppButton size="sm" :loading="togglingId === selected.id" @click="handleToggleActive(selected)">{{ selected.is_active ? 'Mettre en pause' : 'Réactiver' }}</AppButton>
            <AppButton size="sm" variant="danger" @click="promptDelete(selected)">Supprimer</AppButton>
          </div>
        </div>
      </div>
    </SidePanel>

    <!-- Nouvelle destination -->
    <AppModal v-model="showCreateModal" title="Nouvelle destination" :prevent-close="creating">
      <form id="endpoint-form" class="grid gap-4" novalidate @submit.prevent="handleCreateEndpoint">
        <div v-if="createError" class="rounded-ui border border-danger/65 bg-danger/[0.09] px-3 py-1.5" role="alert">
          <p class="text-ui font-medium text-ink">La destination n'a pas pu être créée</p>
          <p class="text-xs text-ink-muted">{{ createError }}</p>
        </div>

        <AppField label="Nom" required hint="Le nom affiché dans les journaux, par exemple « Facturation »." v-slot="f">
          <AppInput :id="f.id" v-model="form.name" required autofocus :described-by="f.describedBy" />
        </AppField>

        <AppField label="URL de réception" required hint="L'adresse qui recevra les requêtes POST." v-slot="f">
          <AppInput :id="f.id" v-model="form.url" type="url" mono required placeholder="https://" :described-by="f.describedBy" />
        </AppField>

        <AppField label="Secret de signature" required>
          <template #label-extra>
            <button type="button" class="text-xs text-accent hover:text-accent-hover hover:underline" @click="generateRandomSecret">Générer un autre secret</button>
          </template>
          <template #default="f">
            <div class="relative">
              <AppInput :id="f.id" v-model="form.secret" :type="showSecret ? 'text' : 'password'" mono required class="pr-20" :described-by="f.describedBy" />
              <button type="button" class="absolute right-1 top-1 h-6 rounded-ui px-2 text-xs text-ink-muted hover:bg-raised hover:text-ink" @click="showSecret = !showSecret">
                {{ showSecret ? 'Masquer' : 'Afficher' }}
              </button>
            </div>
          </template>
          <template #hint>Généré automatiquement. Il sert à signer chaque requête (16 caractères au minimum).</template>
        </AppField>
      </form>

      <template #footer>
        <AppButton variant="ghost" :disabled="creating" @click="showCreateModal = false">Annuler</AppButton>
        <AppButton variant="primary" type="submit" form="endpoint-form" :loading="creating" :disabled="!form.name || !form.url || !form.secret">Créer la destination</AppButton>
      </template>
    </AppModal>

    <ConfirmModal
      v-model="showDeleteConfirm"
      danger
      title="Supprimer la destination"
      description="Cette action est irréversible. La destination et son historique de livraison seront supprimés."
      :target="endpointToDelete ? `${endpointToDelete.name}  ${endpointToDelete.url}` : ''"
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
const { copy } = useCopy();

const limit = 20;
// Seuil d'ouverture du circuit (CIRCUIT_BREAKER_FAILURE_THRESHOLD côté serveur, 5 par défaut)
const FAILURE_THRESHOLD = 5;

// Filtres reflétés dans l'URL : /endpoints?search=…&circuit_state=OPEN&is_active=false&page=2&id=…
const { state, write, reset } = useUrlState({ search: '', circuit_state: '', is_active: '', page: '1', id: '' }, () => {
  searchInput.value = state.search;
  fetchEndpoints();
  if (state.id) loadDetail(state.id);
  else closePanelSilently();
});

const endpoints = ref<any[]>([]);
const total = ref(0);
const stats = ref({ total: 0, active: 0, closed: 0, tripped: 0 });
const loading = ref(true);
const firstLoad = ref(true);
const loadError = ref(false);

const searchInput = ref(state.search);
const page = computed(() => Math.max(1, parseInt(state.page, 10) || 1));
const hasFilters = computed(() => !!(state.search.trim() || state.circuit_state || state.is_active));

const circuitFilters = computed(() => [
  { value: '', label: 'Tous' },
  { value: 'CLOSED', label: 'Fermés', tone: 'ok' as const, count: firstLoad.value ? undefined : stats.value.closed },
  { value: 'OPEN', label: 'Ouverts', tone: 'danger' as const, count: firstLoad.value ? undefined : stats.value.tripped },
  { value: 'HALF_OPEN', label: 'En test', tone: 'warn' as const },
]);

const isLocalUrl = (url: string) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])/i.test(url);

// Détail
const panelOpen = ref(false);
const selected = ref<any>(null);
const detailTab = ref<'signature' | 'circuit' | 'code'>('signature');
const codeLang = ref('node');
const codeLangs = [
  { value: 'node', label: 'Node.js' },
  { value: 'python', label: 'Python' },
  { value: 'php', label: 'PHP' },
  { value: 'go', label: 'Go' },
];

// Actions en cours
const testingId = ref('');
const resettingId = ref('');
const togglingId = ref('');
const showDeleteConfirm = ref(false);
const endpointToDelete = ref<any>(null);
const isDeleting = ref(false);

// Création
const showCreateModal = ref(false);
const creating = ref(false);
const createError = ref('');
const showSecret = ref(false);
const form = reactive({ name: '', url: '', secret: '' });

const fetchEndpoints = async () => {
  try {
    loading.value = true;
    const params = new URLSearchParams({ limit: String(limit), offset: String((page.value - 1) * limit) });
    if (state.search.trim()) params.set('search', state.search.trim());
    if (state.circuit_state) params.set('circuit_state', state.circuit_state);
    if (state.is_active) params.set('is_active', state.is_active);
    const res = await apiFetch<any>(`/api/v1/endpoints?${params.toString()}`);
    endpoints.value = res.endpoints || [];
    total.value = res.total ?? endpoints.value.length;
    if (res.stats) stats.value = res.stats;
    loadError.value = false;
    // Garde le panneau de détail à jour après une action
    if (selected.value) {
      const updated = endpoints.value.find((e) => e.id === selected.value.id);
      if (updated) selected.value = { ...updated };
    }
  } catch (err) {
    loadError.value = true;
    console.error('Erreur chargement destinations :', err);
    if (endpoints.value.length > 0) notify.fail('Actualisation impossible', err, 'La liste affichée peut ne plus être à jour.');
  } finally {
    loading.value = false;
    firstLoad.value = false;
  }
};

const applyFilters = () => {
  state.page = '1';
  write();
  fetchEndpoints();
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
  fetchEndpoints();
};

const goToPage = (n: number) => {
  state.page = String(n);
  write();
  fetchEndpoints();
};

// ---- Panneau de détail
const openDetail = async (id: string) => {
  state.id = id;
  write();
  await loadDetail(id);
};

const loadDetail = async (id: string) => {
  const inList = endpoints.value.find((e) => e.id === id);
  if (inList) {
    if (!selected.value || selected.value.id !== id) {
      detailTab.value = 'signature';
      codeLang.value = 'node';
    }
    selected.value = { ...inList };
    panelOpen.value = true;
    return;
  }
  try {
    const res = await apiFetch<any>(`/api/v1/endpoints/${id}`);
    selected.value = res.endpoint;
    detailTab.value = 'signature';
    panelOpen.value = true;
  } catch (err) {
    notify.fail('Destination introuvable', err, "Cette destination n'existe plus.");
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
const handleResetCircuit = async (id: string) => {
  try {
    resettingId.value = id;
    await apiFetch(`/api/v1/endpoints/${id}/reset-circuit`, { method: 'POST' });
    notify.success('Circuit rétabli', 'Les envois reprennent vers cette destination.');
    await fetchEndpoints();
  } catch (err) {
    notify.fail('Le circuit n\'a pas pu être rétabli', err, 'Action impossible.');
  } finally {
    resettingId.value = '';
  }
};

const handleSendTest = async (ep: any) => {
  try {
    testingId.value = ep.id;
    const res = await apiFetch<any>('/api/v1/events', {
      method: 'POST',
      body: {
        endpoint_id: ep.id,
        event_type: 'eventops.ping',
        payload: {
          test: true,
          message: 'Webhook de vérification envoyé depuis la console EventOps',
          target_name: ep.name,
          sent_at: new Date().toISOString(),
        },
      },
    });
    notify.success('Test envoyé', `Événement ${res.event_id?.slice(0, 8) ?? ''} en cours de livraison vers ${ep.name}.`);
    await fetchEndpoints();
  } catch (err) {
    notify.fail("Échec de l'envoi du test", err, "L'événement de test n'a pas pu être envoyé.");
  } finally {
    testingId.value = '';
  }
};

const handleToggleActive = async (ep: any) => {
  try {
    togglingId.value = ep.id;
    const nextState = !ep.is_active;
    await apiFetch(`/api/v1/endpoints/${ep.id}`, { method: 'PATCH', body: { is_active: nextState } });
    notify.success(nextState ? 'Destination réactivée' : 'Destination mise en pause', nextState ? undefined : 'Elle ne reçoit plus aucun envoi.');
    await fetchEndpoints();
  } catch (err) {
    notify.fail("L'état n'a pas pu être modifié", err, 'Action impossible.');
  } finally {
    togglingId.value = '';
  }
};

const promptDelete = (ep: any) => {
  endpointToDelete.value = ep;
  showDeleteConfirm.value = true;
};

const confirmDelete = async () => {
  if (!endpointToDelete.value) return;
  isDeleting.value = true;
  try {
    const target = endpointToDelete.value;
    await apiFetch(`/api/v1/endpoints/${target.id}`, { method: 'DELETE' });
    notify.success('Destination supprimée', target.name);
    if (selected.value?.id === target.id) closePanel();
    showDeleteConfirm.value = false;
    endpointToDelete.value = null;
    await fetchEndpoints();
  } catch (err) {
    notify.fail('Suppression impossible', err, "La destination n'a pas pu être supprimée.");
  } finally {
    isDeleting.value = false;
  }
};

const menuFor = (ep: any): MenuItem[][] => {
  const common: MenuItem[] = [{ label: 'Voir le détail', click: () => openDetail(ep.id) }];
  if (canOperate.value) {
    common.push({
      label: 'Envoyer un test',
      disabled: !ep.is_active,
      hint: 'en pause',
      click: () => handleSendTest(ep),
    });
    common.push({ label: ep.is_active ? 'Mettre en pause' : 'Réactiver', click: () => handleToggleActive(ep) });
  }
  common.push({ label: "Copier l'URL", click: () => copy(ep.url, 'URL copiée') });
  const sensitive: MenuItem[] = canOperate.value ? [{ label: 'Supprimer', danger: true, click: () => promptDelete(ep) }] : [];
  return [common, sensitive];
};

// ---- Création
const generateRandomSecret = () => {
  // Secret de 48 caractères hexadécimaux, tiré du générateur cryptographique du navigateur
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  form.secret = `whsec_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
};

const openCreateModal = () => {
  form.name = '';
  form.url = '';
  createError.value = '';
  showSecret.value = false;
  generateRandomSecret();
  showCreateModal.value = true;
};

const handleCreateEndpoint = async () => {
  createError.value = '';
  try {
    creating.value = true;
    await apiFetch('/api/v1/endpoints', {
      method: 'POST',
      body: { name: form.name, url: form.url, secret: form.secret },
    });
    notify.success('Destination créée', form.name);
    showCreateModal.value = false;
    await fetchEndpoints();
  } catch (err: any) {
    createError.value = errorMessage(err, 'La destination n\'a pas pu être créée.');
  } finally {
    creating.value = false;
  }
};

// ---- Exemples de code (vérification de la signature côté récepteur)
const codeSnippet = computed(() => {
  const sec = selected.value?.secret || 'whsec_votre_secret';
  switch (codeLang.value) {
    case 'python':
      return `import hmac
import hashlib

def verify_eventops_signature(raw_payload: bytes, signature_header: str, secret: str = "${sec}") -> bool:
    """Vérifie l'authenticité de l'en-tête X-Webhook-Signature d'EventOps."""
    expected = hmac.new(secret.encode('utf-8'), raw_payload, hashlib.sha256).hexdigest()
    return hmac.compare_digest(signature_header, expected)`;

    case 'php':
      return `<?php
function verifyEventOpsSignature($rawPayload, $signatureHeader, $secret = '${sec}') {
    $expected = hash_hmac('sha256', $rawPayload, $secret);
    return hash_equals($signatureHeader, $expected);
}`;

    case 'go':
      return `package main

import (
    "crypto/hmac"
    "crypto/sha256"
    "encoding/hex"
)

func VerifyEventOpsSignature(rawPayload []byte, signatureHeader, secret string) bool {
    mac := hmac.New(sha256.New, []byte(secret))
    mac.Write(rawPayload)
    expected := hex.EncodeToString(mac.Sum(nil))
    return hmac.Equal([]byte(signatureHeader), []byte(expected))
}`;

    case 'node':
    default:
      return `const crypto = require('crypto');

function verifyEventOpsSignature(rawPayload, signatureHeader, secret = '${sec}') {
  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawPayload, 'utf8')
    .digest('hex');

  const sigBuffer = Buffer.from(signatureHeader || '', 'utf8');
  const expBuffer = Buffer.from(expected, 'utf8');

  // timingSafeEqual exige des tampons de taille strictement identique
  if (sigBuffer.length !== expBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(sigBuffer, expBuffer);
}`;
  }
});

onMounted(async () => {
  await fetchEndpoints();
  if (state.id) loadDetail(state.id);
});

onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer);
});
</script>
