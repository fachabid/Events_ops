<template>
  <div class="flex min-h-0 items-start">
    <div class="min-w-0 flex-1">
      <PageHeader title="Clés d'API">
        <template #description>
          Elles permettent à vos services d'envoyer des événements, avec l'en-tête <code class="font-mono text-xs text-ink">X-API-Key</code>.
        </template>
        <AppButton icon="i-heroicons-arrow-path" :loading="loading && !firstLoad" @click="fetchKeys()">Actualiser</AppButton>
        <AppButton v-if="canOperate" variant="primary" icon="i-heroicons-plus" @click="openCreateModal">Générer une clé</AppButton>
      </PageHeader>

      <div class="mb-3 flex flex-wrap items-center gap-x-4 gap-y-3">
        <div class="relative min-w-[14rem] max-w-sm flex-1">
          <UIcon name="i-heroicons-magnifying-glass" class="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-faint" aria-hidden="true" />
          <AppInput
            v-model="searchInput"
            aria-label="Rechercher une clé"
            placeholder="Nom ou préfixe"
            class="!pl-8"
            @update:model-value="onSearchTyping"
            @keydown.enter="applySearch"
          />
        </div>
        <FilterChips v-model="state.status" label="État des clés" :items="statusFilters" @update:model-value="applyFilters" />
        <button v-if="hasFilters" type="button" class="text-ui text-accent hover:text-accent-hover hover:underline" @click="resetFilters">Réinitialiser</button>
      </div>

      <div class="rounded-ui border border-line">
        <SkeletonRows v-if="firstLoad && loading" :rows="4" :widths="[22, 14, 12, 6]" row-height="3.375rem" />

        <ErrorState
          v-else-if="loadError && apiKeys.length === 0"
          title="Impossible de charger les clés d'API"
          description="Le serveur n'a pas répondu. Vos filtres sont conservés."
          :retrying="loading"
          @retry="fetchKeys()"
        />

        <EmptyState
          v-else-if="apiKeys.length === 0"
          :title="hasFilters ? 'Aucune clé ne correspond' : 'Aucune clé d\'API'"
          :description="hasFilters
            ? 'Modifiez les filtres ou la recherche pour élargir les résultats.'
            : 'Une clé permet à l\'un de vos services d\'envoyer des événements à EventOps.'"
        >
          <template v-if="!hasFilters" #preview>
            <div class="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] items-center gap-4 px-4 py-3">
              <div class="min-w-0"><p class="font-medium text-ink">Checkout paiement</p><p class="font-mono text-xs text-ink-faint">ev_live_7kq2…</p></div>
              <p class="flex flex-wrap gap-1"><span class="rounded-[2px] border border-line-strong px-1.5 font-mono text-xs text-ink-muted">events:write</span></p>
            </div>
          </template>
          <AppButton v-if="hasFilters" @click="resetFilters">Réinitialiser les filtres</AppButton>
          <AppButton v-else-if="canOperate" variant="primary" icon="i-heroicons-plus" @click="openCreateModal">Générer une clé</AppButton>
        </EmptyState>

        <div v-else class="overflow-x-auto" :aria-busy="loading || undefined">
          <table class="tbl tbl-roomy min-w-[40rem]">
            <thead>
              <tr>
                <th>Service</th>
                <th>Permissions</th>
                <th>Dernière utilisation</th>
                <th><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="k in apiKeys" :key="k.id" class="cursor-pointer" :data-selected="k.id === state.id" @click="openDetail(k.id)">
                <td class="max-w-[18rem]">
                  <div class="grid leading-snug">
                    <span class="flex items-center gap-2">
                      <StatusDot v-if="!k.is_active" tone="idle" class="shrink-0" />
                      <button type="button" class="row-link truncate font-medium" :class="k.is_active ? 'text-ink' : 'text-ink-muted'" @click.stop="openDetail(k.id)">{{ k.name }}</button>
                      <span v-if="!k.is_active" class="shrink-0 text-xs text-ink-faint">révoquée</span>
                    </span>
                    <span class="truncate font-mono text-xs text-ink-faint">{{ k.key_prefix }}…</span>
                  </div>
                </td>
                <td>
                  <span class="flex flex-wrap gap-1">
                    <AppTag v-for="perm in permissionList(k.permissions)" :key="perm" mono>{{ perm }}</AppTag>
                  </span>
                </td>
                <td class="whitespace-nowrap">
                  <div class="grid leading-snug">
                    <span class="text-ink-muted"><TimeText :value="k.last_used_at" empty="Jamais utilisée" :seconds="false" /></span>
                    <span class="text-xs text-ink-faint">créée le <TimeText :value="k.created_at" :seconds="false" /></span>
                  </div>
                </td>
                <td class="col-end whitespace-nowrap" @click.stop>
                  <div class="flex items-center justify-end gap-1.5">
                    <AppButton v-if="canOperate && !k.is_active" size="sm" :loading="reactivatingId === k.id" @click="handleReactivate(k)">Réactiver</AppButton>
                    <AppMenu :groups="menuFor(k)" :label="`Actions pour ${k.name}`" />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <AppPagination :total="total" :page="page" :page-size="limit" :loading="loading" class="border-t border-line" @update:page="goToPage" />
      </div>
    </div>

    <!-- Détail et exemples d'intégration -->
    <SidePanel v-model="panelOpen" :title="selected?.name || 'Clé d\'API'" @update:model-value="onPanelToggle">
      <template #subtitle>
        <StatusDot v-if="selected" :tone="selected.is_active ? 'ok' : 'idle'" :label="selected.is_active ? 'Active' : 'Révoquée'" />
      </template>

      <div v-if="selected" class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        <dl class="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 text-ui">
          <dt class="text-xs text-ink-faint">Préfixe</dt>
          <dd class="font-mono text-xs text-ink">{{ selected.key_prefix }}…</dd>
          <dt class="text-xs text-ink-faint">Permissions</dt>
          <dd class="grid gap-1.5">
            <span v-for="perm in permissionList(selected.permissions)" :key="perm" class="flex flex-wrap items-baseline gap-x-2">
              <AppTag mono>{{ perm }}</AppTag>
              <span class="text-xs text-ink-muted">{{ PERMISSION_HELP[perm] || '' }}</span>
            </span>
          </dd>
          <dt class="text-xs text-ink-faint">Création</dt>
          <dd class="text-ink-muted"><TimeText :value="selected.created_at" /></dd>
          <dt class="text-xs text-ink-faint">Dernière utilisation</dt>
          <dd class="text-ink-muted"><TimeText :value="selected.last_used_at" empty="Jamais utilisée" /></dd>
        </dl>

        <CodeBlock :code="snippet" label="Envoyer un événement" copy-label="Copier l'exemple" max-height="20rem">
          <template #actions>
            <FilterChips v-model="snippetLang" label="Langage" :items="snippetLangs" />
          </template>
        </CodeBlock>
        <p class="-mt-2 text-xs text-ink-faint">La clé complète n'est affichée qu'à la création : l'exemple utilise son préfixe.</p>

        <div v-if="canOperate" class="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
          <AppButton v-if="selected.is_active" size="sm" variant="danger" @click="promptRevoke(selected)">Révoquer cette clé</AppButton>
          <template v-else>
            <AppButton size="sm" :loading="reactivatingId === selected.id" @click="handleReactivate(selected)">Réactiver</AppButton>
            <AppButton v-if="isAdmin" size="sm" variant="danger" @click="promptPermanentDelete(selected)">Supprimer définitivement</AppButton>
          </template>
        </div>
      </div>
    </SidePanel>

    <!-- Génération : formulaire, puis révélation unique de la clé -->
    <AppModal
      v-model="showCreateModal"
      :title="createdRawKey ? 'Clé d\'API générée' : 'Générer une clé d\'API'"
      :tone="createdRawKey ? 'warn' : 'none'"
      :prevent-close="creating || !!createdRawKey"
      :hide-close="!!createdRawKey"
      size="md"
    >
      <form v-if="!createdRawKey" id="key-form" class="grid gap-4" novalidate @submit.prevent="handleCreateKey">
        <div v-if="createError" class="rounded-ui border border-danger/65 bg-danger/[0.09] px-3 py-1.5" role="alert">
          <p class="text-ui font-medium text-ink">La clé n'a pas pu être générée</p>
          <p class="text-xs text-ink-muted">{{ createError }}</p>
        </div>

        <AppField label="Nom du service" required hint="Le service qui utilisera cette clé, par exemple « Checkout paiement »." v-slot="f">
          <AppInput :id="f.id" v-model="keyName" required autofocus :disabled="creating" :described-by="f.describedBy" />
        </AppField>

        <fieldset class="grid gap-2">
          <legend class="mb-0.5 text-xs font-medium text-ink">Permissions</legend>
          <AppCheckbox v-model="permEventsWrite" hint="Envoyer des événements à livrer.">
            <span class="font-mono text-xs">events:write</span>
          </AppCheckbox>
          <AppCheckbox v-model="permEventsRead" hint="Consulter les statuts et les statistiques.">
            <span class="font-mono text-xs">events:read</span>
          </AppCheckbox>
          <p v-if="!permEventsWrite && !permEventsRead" class="text-xs text-danger" role="alert">Choisissez au moins une permission.</p>
        </fieldset>
      </form>

      <div v-else class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        <div class="rounded-ui border border-warn/45 bg-warn/5 px-3 py-1" role="alert">
          <p class="text-ui font-medium text-ink">Copiez cette clé maintenant.</p>
          <p class="text-xs text-ink-muted">Elle ne sera plus affichée une fois cette fenêtre fermée. En cas de perte, révoquez-la et générez-en une nouvelle.</p>
        </div>
        <SecretField label="Clé d'API" :value="createdRawKey" always-visible />
        <CodeBlock :code="createdCurl" label="Exemple d'envoi" copy-label="Copier la commande" />
      </div>

      <template #footer>
        <template v-if="!createdRawKey">
          <AppButton variant="ghost" :disabled="creating" @click="closeCreateModal">Annuler</AppButton>
          <AppButton variant="primary" type="submit" form="key-form" :loading="creating" :disabled="!keyName.trim() || (!permEventsWrite && !permEventsRead)">Générer la clé</AppButton>
        </template>
        <AppButton v-else variant="secondary" @click="closeCreateModal">J'ai copié la clé</AppButton>
      </template>
    </AppModal>

    <ConfirmModal
      :model-value="confirmAction !== null"
      :danger="confirmAction === 'delete'"
      :title="confirmAction === 'delete' ? 'Supprimer définitivement la clé' : 'Révoquer la clé'"
      :description="confirmAction === 'delete'
        ? 'Cette action est irréversible. La clé sera effacée de la base.'
        : 'Les services qui utilisent cette clé seront refusés (erreur 401). Vous pourrez la réactiver plus tard.'"
      :target="keyForAction ? `${keyForAction.name}  ${keyForAction.key_prefix}…` : ''"
      :confirm-label="confirmAction === 'delete' ? 'Supprimer définitivement' : 'Révoquer la clé'"
      :loading="actionLoading"
      @update:model-value="(open: boolean) => { if (!open) { confirmAction = null; keyForAction = null; } }"
      @confirm="handleConfirmAction"
    />
  </div>
</template>

<script setup lang="ts">
import type { MenuItem } from '~/components/AppMenu.vue';

const { apiFetch } = useApi();
const { canOperate, isAdmin } = useAuth();
const notify = useNotify();

const limit = 20;

// Filtres reflétés dans l'URL : /api-keys?search=…&status=REVOKED&page=2&id=…
const { state, write, reset } = useUrlState({ search: '', status: '', page: '1', id: '' }, () => {
  searchInput.value = state.search;
  fetchKeys();
  if (state.id) loadDetail(state.id);
  else closePanelSilently();
});

const apiKeys = ref<any[]>([]);
const total = ref(0);
const stats = reactive({ total: 0, active: 0, revoked: 0 });
const loading = ref(true);
const firstLoad = ref(true);
const loadError = ref(false);

const searchInput = ref(state.search);
const page = computed(() => Math.max(1, parseInt(state.page, 10) || 1));
const hasFilters = computed(() => !!(state.search.trim() || state.status));

const statusFilters = computed(() => [
  { value: '', label: 'Toutes', count: firstLoad.value ? undefined : stats.total },
  { value: 'ACTIVE', label: 'Actives', tone: 'ok' as const, count: firstLoad.value ? undefined : stats.active },
  { value: 'REVOKED', label: 'Révoquées', tone: 'idle' as const, count: firstLoad.value ? undefined : stats.revoked },
]);

const PERMISSION_HELP: Record<string, string> = {
  'events:write': 'Envoyer des événements à livrer.',
  'events:read': 'Consulter les statuts et les statistiques.',
};

/** Les permissions arrivent en tableau ou en JSON texte selon l'enregistrement. */
const permissionList = (perms: any): string[] => {
  if (Array.isArray(perms)) return perms;
  if (typeof perms === 'string') {
    try {
      const parsed = JSON.parse(perms);
      return Array.isArray(parsed) ? parsed : [perms];
    } catch {
      return [perms];
    }
  }
  return ['events:write'];
};

const fetchKeys = async () => {
  try {
    loading.value = true;
    const params = new URLSearchParams({ limit: String(limit), offset: String((page.value - 1) * limit) });
    if (state.search.trim()) params.set('search', state.search.trim());
    if (state.status === 'ACTIVE') params.set('is_active', 'true');
    else if (state.status === 'REVOKED') params.set('is_active', 'false');

    const res = await apiFetch<any>(`/api/v1/api-keys?${params.toString()}`);
    apiKeys.value = res.api_keys || [];
    total.value = res.total ?? 0;
    if (res.stats) {
      stats.total = res.stats.total ?? 0;
      stats.active = res.stats.active ?? 0;
      stats.revoked = res.stats.revoked ?? 0;
    }
    loadError.value = false;
    if (selected.value) {
      const updated = apiKeys.value.find((k) => k.id === selected.value.id);
      if (updated) selected.value = { ...updated };
    }
  } catch (err) {
    loadError.value = true;
    console.error('Erreur chargement clés :', err);
    if (apiKeys.value.length > 0) notify.fail('Actualisation impossible', err, 'La liste affichée peut ne plus être à jour.');
  } finally {
    loading.value = false;
    firstLoad.value = false;
  }
};

const applyFilters = () => {
  state.page = '1';
  write();
  fetchKeys();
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
  fetchKeys();
};

const goToPage = (n: number) => {
  state.page = String(n);
  write();
  fetchKeys();
};

// ---- Détail
const panelOpen = ref(false);
const selected = ref<any>(null);
const snippetLang = ref<'curl' | 'node' | 'python'>('curl');
const snippetLangs = [
  { value: 'curl', label: 'cURL' },
  { value: 'node', label: 'Node.js' },
  { value: 'python', label: 'Python' },
];

const openDetail = async (id: string) => {
  state.id = id;
  write();
  await loadDetail(id);
};

const loadDetail = async (id: string) => {
  let found = apiKeys.value.find((k) => k.id === id);
  if (!found) {
    try {
      const res = await apiFetch<any>('/api/v1/api-keys?limit=100&offset=0');
      found = (res.api_keys || []).find((k: any) => k.id === id);
    } catch {
      found = undefined;
    }
  }
  if (!found) {
    notify.error('Clé introuvable', "Cette clé n'existe plus.");
    closePanel();
    return;
  }
  if (!selected.value || selected.value.id !== id) snippetLang.value = 'curl';
  selected.value = { ...found };
  panelOpen.value = true;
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

// Les exemples utilisent l'adresse réelle de l'application, pas une adresse locale écrite en dur
const baseUrl = computed(() => (typeof window !== 'undefined' ? window.location.origin : ''));

const snippet = computed(() => {
  const key = selected.value?.key_prefix ? `${selected.value.key_prefix}…` : 'ev_live_votre_cle';
  const url = `${baseUrl.value}/api/v1/events`;
  if (snippetLang.value === 'curl') {
    return `curl -X POST ${url} \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${key}" \\
  -d '{
    "endpoint_id": "UUID_DE_DESTINATION",
    "event_type": "commande.payee",
    "payload": {
      "order_id": "ord_987654",
      "amount": 49.90,
      "currency": "EUR"
    }
  }'`;
  }
  if (snippetLang.value === 'node') {
    return `// Envoi d'un événement en Node.js / TypeScript
const res = await fetch('${url}', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': '${key}'
  },
  body: JSON.stringify({
    endpoint_id: 'UUID_DE_DESTINATION',
    event_type: 'commande.payee',
    payload: { order_id: 'ord_987654', amount: 49.90 }
  })
});
const data = await res.json();
console.log('Événement accepté (202) :', data.event_id);`;
  }
  return `# Envoi d'un événement en Python
import requests

response = requests.post(
    "${url}",
    headers={"Content-Type": "application/json", "X-API-Key": "${key}"},
    json={
        "endpoint_id": "UUID_DE_DESTINATION",
        "event_type": "commande.payee",
        "payload": {"order_id": "ord_987654", "amount": 49.90},
    },
)
print("Événement accepté (202) :", response.json()["event_id"])`;
});

// ---- Génération de clé
const showCreateModal = ref(false);
const creating = ref(false);
const createError = ref('');
const keyName = ref('');
const permEventsWrite = ref(true);
const permEventsRead = ref(false);
const createdRawKey = ref<string | null>(null);

const createdCurl = computed(
  () =>
    `curl -X POST ${baseUrl.value}/api/v1/events \\
  -H "X-API-Key: ${createdRawKey.value}" \\
  -H "Content-Type: application/json" \\
  -d '{"endpoint_id": "UUID_DE_DESTINATION", "event_type": "user.signup", "payload": {"user_id": 42}}'`,
);

const openCreateModal = () => {
  keyName.value = '';
  permEventsWrite.value = true;
  permEventsRead.value = false;
  createdRawKey.value = null;
  createError.value = '';
  showCreateModal.value = true;
};

const handleCreateKey = async () => {
  if (!keyName.value.trim() || creating.value) return;
  const permissions: string[] = [];
  if (permEventsWrite.value) permissions.push('events:write');
  if (permEventsRead.value) permissions.push('events:read');
  if (permissions.length === 0) return;

  createError.value = '';
  try {
    creating.value = true;
    const res = await apiFetch<any>('/api/v1/api-keys', {
      method: 'POST',
      body: { name: keyName.value.trim(), permissions },
    });
    createdRawKey.value = res.raw_key || res.api_key?.raw_key;
    await fetchKeys();
  } catch (err: any) {
    createError.value = errorMessage(err, 'La clé n\'a pas pu être générée.');
  } finally {
    creating.value = false;
  }
};

const closeCreateModal = () => {
  showCreateModal.value = false;
  // La clé en clair n'existe que dans cette fenêtre : on l'efface dès la fermeture
  createdRawKey.value = null;
  keyName.value = '';
};

// ---- Révocation, réactivation, suppression
const confirmAction = ref<'revoke' | 'delete' | null>(null);
const keyForAction = ref<any>(null);
const actionLoading = ref(false);
const reactivatingId = ref('');

const promptRevoke = (k: any) => {
  keyForAction.value = k;
  confirmAction.value = 'revoke';
};

const promptPermanentDelete = (k: any) => {
  keyForAction.value = k;
  confirmAction.value = 'delete';
};

const handleConfirmAction = async () => {
  if (!keyForAction.value || !confirmAction.value) return;
  actionLoading.value = true;
  const k = keyForAction.value;
  const isDelete = confirmAction.value === 'delete';
  try {
    if (isDelete) {
      await apiFetch(`/api/v1/api-keys/${k.id}?permanent=true`, { method: 'DELETE' });
      notify.success('Clé supprimée définitivement', k.name);
      if (selected.value?.id === k.id) closePanel();
    } else {
      await apiFetch(`/api/v1/api-keys/${k.id}`, { method: 'DELETE' });
      notify.success('Clé révoquée', `${k.name} n'est plus acceptée.`);
    }
    confirmAction.value = null;
    keyForAction.value = null;
    await fetchKeys();
  } catch (err) {
    notify.fail(isDelete ? 'Suppression impossible' : 'Révocation impossible', err, 'Action impossible.');
  } finally {
    actionLoading.value = false;
  }
};

const handleReactivate = async (k: any) => {
  try {
    reactivatingId.value = k.id;
    await apiFetch(`/api/v1/api-keys/${k.id}/reactivate`, { method: 'PATCH' });
    notify.success('Clé réactivée', `${k.name} peut de nouveau envoyer des événements.`);
    await fetchKeys();
  } catch (err) {
    notify.fail('Réactivation impossible', err, 'Action impossible.');
  } finally {
    reactivatingId.value = '';
  }
};

const menuFor = (k: any): MenuItem[][] => {
  const common: MenuItem[] = [{ label: "Voir les exemples d'intégration", click: () => openDetail(k.id) }];
  if (canOperate.value) {
    common.push(k.is_active ? { label: 'Révoquer la clé', click: () => promptRevoke(k) } : { label: 'Réactiver', click: () => handleReactivate(k) });
  }
  const sensitive: MenuItem[] = isAdmin.value && !k.is_active ? [{ label: 'Supprimer définitivement', danger: true, click: () => promptPermanentDelete(k) }] : [];
  return [common, sensitive];
};

onMounted(async () => {
  await fetchKeys();
  if (state.id) loadDetail(state.id);
});

onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer);
});
</script>
