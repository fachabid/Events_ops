<template>
  <div>
    <PageHeader title="Journal d'audit" description="Les actions des utilisateurs, en lecture seule.">
      <AppButton icon="i-heroicons-arrow-path" :loading="loading && !firstLoad" @click="fetchLogs()">Actualiser</AppButton>
    </PageHeader>

    <div class="mb-3 flex flex-wrap items-center gap-x-3 gap-y-3">
      <div class="relative min-w-[14rem] max-w-md flex-1">
        <UIcon name="i-heroicons-magnifying-glass" class="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-faint" aria-hidden="true" />
        <AppInput
          v-model="searchInput"
          aria-label="Rechercher dans le journal"
          placeholder="Utilisateur, adresse IP, cible ou détail"
          class="!pl-8"
          @update:model-value="onSearchTyping"
          @keydown.enter="applySearch"
        />
      </div>
      <AppSelect v-model="state.userId" aria-label="Utilisateur" class="!w-52" @update:model-value="applyFilters">
        <option value="">Tous les utilisateurs</option>
        <option v-for="u in usersList" :key="u.id" :value="u.id">{{ u.name }}</option>
      </AppSelect>
      <AppSelect v-model="state.action" aria-label="Action" class="!w-60" @update:model-value="applyFilters">
        <option value="">Toutes les actions</option>
        <optgroup v-for="group in ACTION_GROUPS" :key="group.label" :label="group.label">
          <option v-for="a in group.actions" :key="a" :value="a">{{ actionLabel(a) }}</option>
        </optgroup>
      </AppSelect>
      <button v-if="hasFilters" type="button" class="text-ui text-accent hover:text-accent-hover hover:underline" @click="resetFilters">Réinitialiser</button>
    </div>

    <p class="mb-2 text-xs text-ink-muted" aria-live="polite">{{ loading && firstLoad ? 'Chargement…' : plural(total, 'entrée', 'entrées') }}</p>

    <div class="rounded-ui border border-line">
      <SkeletonRows v-if="firstLoad && loading" :rows="10" :widths="[8, 14, 30, 14, 10]" row-height="2.375rem" />

      <ErrorState
        v-else-if="loadError && logs.length === 0"
        title="Impossible de charger le journal"
        description="Le serveur n'a pas répondu. Vos filtres sont conservés."
        :retrying="loading"
        @retry="fetchLogs()"
      />

      <EmptyState
        v-else-if="logs.length === 0"
        :title="hasFilters ? 'Aucune entrée ne correspond' : 'Le journal est vide'"
        :description="hasFilters ? 'Modifiez les filtres ou la recherche pour élargir les résultats.' : 'Les actions des utilisateurs apparaîtront ici dès la première opération.'"
      >
        <AppButton v-if="hasFilters" @click="resetFilters">Réinitialiser les filtres</AppButton>
      </EmptyState>

      <div v-else class="overflow-x-auto" :aria-busy="loading || undefined">
        <table class="tbl tbl-tight min-w-[52rem] tabular-nums">
          <thead>
            <tr>
              <th class="w-24">Heure</th>
              <th class="w-48">Utilisateur</th>
              <th>Action</th>
              <th class="w-44">Cible</th>
              <th class="w-36 col-end">Adresse IP</th>
            </tr>
          </thead>
          <tbody v-for="day in days" :key="day.key">
            <tr>
              <th colspan="5" scope="colgroup" class="!border-b-line-strong !pb-1.5 !pt-4 text-xs font-medium text-ink-muted">{{ day.label }}</th>
            </tr>
            <template v-for="log in day.logs" :key="log.id">
              <tr :data-selected="openId === log.id">
                <td class="whitespace-nowrap font-mono text-xs text-ink-muted"><TimeText :value="log.created_at" /></td>
                <td class="max-w-[12rem] truncate">
                  <button
                    v-if="log.user_id"
                    type="button"
                    class="row-link truncate text-ink"
                    :title="`Filtrer sur ${log.user_name || 'cet utilisateur'}`"
                    @click="filterByUser(log.user_id)"
                  >{{ log.user_name || 'Utilisateur supprimé' }}</button>
                  <span v-else class="text-ink-faint">{{ log.user_email || 'Inconnu' }}</span>
                </td>
                <td>
                  <button
                    type="button"
                    class="row-link"
                    :class="log.action === 'USER_LOGIN_FAILED' ? 'text-danger' : 'text-ink'"
                    :aria-expanded="openId === log.id"
                    :aria-controls="`log-detail-${log.id}`"
                    @click="toggle(log.id)"
                  >{{ actionLabel(log.action) }}</button>
                  <span v-if="SENSITIVE_ACTIONS.has(log.action)" class="ml-2 inline-flex items-center gap-1.5 text-xs text-warn" title="Action sensible">
                    <span class="h-1.5 w-1.5 rounded-full bg-warn" aria-hidden="true"></span>sensible
                  </span>
                </td>
                <td class="whitespace-nowrap font-mono text-xs text-ink-muted">
                  <template v-if="log.target_id">{{ log.target_type }} · {{ log.target_id.slice(0, 8) }}</template>
                  <template v-else-if="log.target_type">{{ log.target_type }}</template>
                  <span v-else class="text-ink-faint">–</span>
                </td>
                <td class="col-end whitespace-nowrap font-mono text-xs" :class="log.ip_address ? 'text-ink-muted' : 'text-ink-faint'">{{ log.ip_address || 'inconnue' }}</td>
              </tr>
              <tr v-if="openId === log.id" :id="`log-detail-${log.id}`">
                <td colspan="5" class="!h-auto !border-b-line-strong !bg-surface !py-3">
                  <div class="ml-24 grid gap-3 border-l-2 border-line-strong pl-4">
                    <dl class="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-ui">
                      <dt class="text-xs text-ink-faint">Action</dt>
                      <dd><span class="text-ink">{{ actionLabel(log.action) }}</span> <span class="font-mono text-xs text-ink-faint">{{ log.action }}</span></dd>
                      <dt class="text-xs text-ink-faint">Date</dt>
                      <dd class="font-mono text-xs text-ink-muted">{{ formatFull(log.created_at) }}</dd>
                      <dt class="text-xs text-ink-faint">Utilisateur</dt>
                      <dd class="text-ink">{{ log.user_name || 'Inconnu' }} <span class="text-xs text-ink-muted">{{ log.user_email }}</span></dd>
                      <template v-if="log.target_type">
                        <dt class="text-xs text-ink-faint">Cible</dt>
                        <dd class="flex flex-wrap items-center gap-1 font-mono text-xs text-ink-muted">
                          <span class="break-all">{{ log.target_type }}<template v-if="log.target_id"> · {{ log.target_id }}</template></span>
                          <CopyButton v-if="log.target_id" :text="log.target_id" label="Copier l'identifiant de la cible" icon-only variant="ghost" />
                        </dd>
                      </template>
                      <dt class="text-xs text-ink-faint">Adresse IP</dt>
                      <dd class="font-mono text-xs text-ink-muted">{{ log.ip_address || 'inconnue' }}</dd>
                      <template v-if="log.user_agent">
                        <dt class="text-xs text-ink-faint">Navigateur</dt>
                        <dd class="break-words text-xs text-ink-muted">{{ log.user_agent }}</dd>
                      </template>
                    </dl>
                    <CodeBlock v-if="hasDetails(log)" :code="JSON.stringify(log.details, null, 2)" label="Métadonnées" copy-label="Copier le JSON" max-height="16rem" class="max-w-xl" />
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <AppPagination :total="total" :page="page" :page-size="limit" :loading="loading" class="border-t border-line" @update:page="goToPage" />
    </div>
  </div>
</template>

<script setup lang="ts">
const { apiFetch } = useApi();
const notify = useNotify();

const limit = 25;

// Filtres reflétés dans l'URL : /audit?userId=…&action=…&search=…&page=2
const { state, write, reset } = useUrlState({ userId: '', action: '', search: '', page: '1' }, () => {
  searchInput.value = state.search;
  fetchLogs();
});

const logs = ref<any[]>([]);
const total = ref(0);
const usersList = ref<any[]>([]);
const loading = ref(true);
const firstLoad = ref(true);
const loadError = ref(false);
const openId = ref('');

const searchInput = ref(state.search);
const page = computed(() => Math.max(1, parseInt(state.page, 10) || 1));
const hasFilters = computed(() => !!(state.userId || state.action || state.search.trim()));

const ACTION_LABELS: Record<string, string> = {
  EVENT_REPLAYED: "Rejeu d'événement",
  DLQ_MASS_REPLAYED: 'Rejeu de la file DLQ',
  CIRCUIT_BREAKER_RESET: 'Circuit rétabli',
  CIRCUIT_BREAKER_TRIPPED: 'Circuit ouvert (automatique)',
  USER_LOGIN: 'Connexion',
  USER_LOGOUT: 'Déconnexion',
  USER_LOGIN_FAILED: 'Échec de connexion',
  USER_CREATED: 'Utilisateur créé',
  USER_UPDATED: 'Utilisateur modifié',
  USER_STATUS_TOGGLED: 'Statut modifié',
  USER_PASSWORD_RESET: 'Mot de passe réinitialisé',
  USER_DELETED: 'Utilisateur supprimé',
  ENDPOINT_CREATED: 'Destination créée',
  ENDPOINT_UPDATED: 'Destination modifiée',
  ENDPOINT_DELETED: 'Destination supprimée',
  SCHEDULE_CREATED: 'Planification créée',
  SCHEDULE_UPDATED: 'Planification modifiée',
  SCHEDULE_TRIGGERED: 'Planification déclenchée à la main',
  SCHEDULE_DELETED: 'Planification supprimée',
  API_KEY_CREATED: "Clé d'API générée",
  API_KEY_REVOKED: "Clé d'API révoquée",
  API_KEY_REACTIVATED: "Clé d'API réactivée",
  API_KEY_DELETED: "Clé d'API supprimée",
};

const ACTION_GROUPS = [
  { label: 'Rejeux et circuits', actions: ['EVENT_REPLAYED', 'DLQ_MASS_REPLAYED', 'CIRCUIT_BREAKER_RESET', 'CIRCUIT_BREAKER_TRIPPED'] },
  {
    label: 'Utilisateurs et sécurité',
    actions: ['USER_LOGIN', 'USER_LOGOUT', 'USER_LOGIN_FAILED', 'USER_CREATED', 'USER_UPDATED', 'USER_STATUS_TOGGLED', 'USER_PASSWORD_RESET', 'USER_DELETED'],
  },
  {
    label: 'Destinations et planifications',
    actions: ['ENDPOINT_CREATED', 'ENDPOINT_UPDATED', 'ENDPOINT_DELETED', 'SCHEDULE_CREATED', 'SCHEDULE_UPDATED', 'SCHEDULE_TRIGGERED', 'SCHEDULE_DELETED'],
  },
  { label: "Clés d'API", actions: ['API_KEY_CREATED', 'API_KEY_REVOKED', 'API_KEY_REACTIVATED', 'API_KEY_DELETED'] },
];

// Actions qui suppriment, révoquent ou touchent aux accès : signalées dans le journal
const SENSITIVE_ACTIONS = new Set([
  'USER_DELETED', 'USER_PASSWORD_RESET', 'ENDPOINT_DELETED', 'SCHEDULE_DELETED',
  'API_KEY_REVOKED', 'API_KEY_DELETED', 'DLQ_MASS_REPLAYED',
]);

const actionLabel = (action: string) => ACTION_LABELS[action] || action;
const hasDetails = (log: any) => log.details && typeof log.details === 'object' && Object.keys(log.details).length > 0;

// Regroupement par jour (heure locale), dans l'ordre du journal (le plus récent d'abord)
const days = computed(() => {
  const groups: Array<{ key: string; label: string; logs: any[] }> = [];
  for (const log of logs.value) {
    const key = dayKey(log.created_at);
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      group = { key, label: formatDayLabel(log.created_at), logs: [] };
      groups.push(group);
    }
    group.logs.push(log);
  }
  return groups;
});

const fetchLogs = async () => {
  try {
    loading.value = true;
    const params = new URLSearchParams({ limit: String(limit), offset: String((page.value - 1) * limit) });
    if (state.search.trim()) params.set('search', state.search.trim());
    if (state.userId) params.set('userId', state.userId);
    if (state.action) params.set('action', state.action);
    const res = await apiFetch<any>(`/api/v1/audit-logs?${params.toString()}`);
    logs.value = res.logs || res.audit_logs || [];
    total.value = res.total || 0;
    loadError.value = false;
    openId.value = '';
  } catch (err) {
    loadError.value = true;
    console.error('Erreur chargement du journal :', err);
    if (logs.value.length > 0) notify.fail('Actualisation impossible', err, 'Le journal affiché peut ne plus être à jour.');
  } finally {
    loading.value = false;
    firstLoad.value = false;
  }
};

const fetchUsersList = async () => {
  try {
    const res = await apiFetch<any>('/api/v1/users?all=true');
    usersList.value = res.users || [];
  } catch (err) {
    console.error('Erreur chargement des utilisateurs pour le filtre :', err);
  }
};

const applyFilters = () => {
  state.page = '1';
  write();
  fetchLogs();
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

const filterByUser = (userId: string) => {
  state.userId = userId;
  applyFilters();
};

const resetFilters = () => {
  reset();
  searchInput.value = '';
  write();
  fetchLogs();
};

const goToPage = (n: number) => {
  state.page = String(n);
  write();
  fetchLogs();
};

const toggle = (id: string) => {
  openId.value = openId.value === id ? '' : id;
};

onMounted(async () => {
  await Promise.all([fetchUsersList(), fetchLogs()]);
});

onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer);
});
</script>
