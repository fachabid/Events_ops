<template>
  <div class="flex min-h-0 items-start">
    <div class="min-w-0 flex-1">
      <PageHeader title="Utilisateurs" description="Trois rôles : administrateur, opérateur et lecteur.">
        <AppButton icon="i-heroicons-arrow-path" :loading="loading && !firstLoad" @click="fetchUsers()">Actualiser</AppButton>
        <AppButton v-if="isAdmin" variant="primary" icon="i-heroicons-plus" @click="openCreateModal">Ajouter un utilisateur</AppButton>
      </PageHeader>

      <div class="mb-3 flex flex-wrap items-center gap-x-4 gap-y-3">
        <div class="relative min-w-[14rem] max-w-sm flex-1">
          <UIcon name="i-heroicons-magnifying-glass" class="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-faint" aria-hidden="true" />
          <AppInput
            v-model="searchInput"
            aria-label="Rechercher un utilisateur"
            placeholder="Nom ou adresse e-mail"
            class="!pl-8"
            @update:model-value="onSearchTyping"
            @keydown.enter="applySearch"
          />
        </div>
        <FilterChips v-model="state.role" label="Rôle" :items="roleFilters" @update:model-value="applyFilters" />
        <button v-if="hasFilters" type="button" class="text-ui text-accent hover:text-accent-hover hover:underline" @click="resetFilters">Réinitialiser</button>
      </div>

      <div class="rounded-ui border border-line">
        <SkeletonRows v-if="firstLoad && loading" :rows="4" :widths="[22, 12, 14, 6]" row-height="3.375rem" />

        <ErrorState
          v-else-if="loadError && users.length === 0"
          title="Impossible de charger les utilisateurs"
          description="Le serveur n'a pas répondu. Vos filtres sont conservés."
          :retrying="loading"
          @retry="fetchUsers()"
        />

        <EmptyState
          v-else-if="users.length === 0"
          :title="hasFilters ? 'Aucun utilisateur ne correspond' : 'Aucun utilisateur'"
          :description="hasFilters ? 'Modifiez les filtres ou la recherche pour élargir les résultats.' : 'Ajoutez un premier utilisateur pour lui donner accès à la console.'"
        >
          <AppButton v-if="hasFilters" @click="resetFilters">Réinitialiser les filtres</AppButton>
        </EmptyState>

        <div v-else class="overflow-x-auto" :aria-busy="loading || undefined">
          <table class="tbl tbl-roomy min-w-[40rem]">
            <thead>
              <tr>
                <th>Utilisateur</th>
                <th>Rôle</th>
                <th>Dernière connexion</th>
                <th><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="u in users" :key="u.id" class="cursor-pointer" :data-selected="u.id === state.id" @click="openDetail(u.id)">
                <td class="max-w-[20rem]">
                  <div class="grid leading-snug">
                    <span class="flex items-center gap-2">
                      <StatusDot v-if="!u.is_active" tone="idle" class="shrink-0" />
                      <button type="button" class="row-link truncate font-medium" :class="u.is_active ? 'text-ink' : 'text-ink-muted'" @click.stop="openDetail(u.id)">{{ u.name }}</button>
                      <AppTag v-if="u.id === currentUser?.id">Vous</AppTag>
                      <span v-if="!u.is_active" class="shrink-0 text-xs text-ink-faint">désactivé</span>
                    </span>
                    <span class="truncate text-xs text-ink-faint">{{ u.email }}</span>
                  </div>
                </td>
                <td :class="u.is_active ? 'text-ink' : 'text-ink-muted'">{{ roleInfo(u.role).label }}</td>
                <td class="whitespace-nowrap text-ink-muted"><TimeText :value="u.last_login_at" empty="Jamais connecté" :seconds="false" /></td>
                <td class="col-end" @click.stop>
                  <AppMenu :groups="menuFor(u)" :label="`Actions pour ${u.name}`" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <AppPagination :total="total" :page="page" :page-size="limit" :loading="loading" class="border-t border-line" @update:page="goToPage" />
      </div>
    </div>

    <!-- Fiche d'un utilisateur -->
    <SidePanel v-model="panelOpen" :title="selected?.name || 'Utilisateur'" @update:model-value="onPanelToggle">
      <template #subtitle>
        <span v-if="selected" class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <StatusDot :tone="selected.is_active ? 'ok' : 'idle'" :label="selected.is_active ? 'Compte actif' : 'Compte désactivé'" />
          <AppTag v-if="selected.id === currentUser?.id">Vous</AppTag>
        </span>
      </template>

      <div v-if="selected" class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        <dl class="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 text-ui">
          <dt class="text-xs text-ink-faint">Adresse e-mail</dt>
          <dd class="break-all text-ink">{{ selected.email }}</dd>
          <dt class="text-xs text-ink-faint">Rôle</dt>
          <dd class="text-ink">{{ roleInfo(selected.role).label }} <span class="font-mono text-xs text-ink-faint">{{ selected.role }}</span></dd>
          <dt class="text-xs text-ink-faint">Dernière connexion</dt>
          <dd class="text-ink-muted"><TimeText :value="selected.last_login_at" empty="Jamais connecté" /></dd>
          <dt class="text-xs text-ink-faint">Création</dt>
          <dd class="text-ink-muted"><TimeText :value="selected.created_at" /></dd>
          <dt class="text-xs text-ink-faint">Identifiant</dt>
          <dd class="flex min-w-0 items-start gap-1">
            <span class="min-w-0 break-all pt-0.5 font-mono text-xs text-ink-muted">{{ selected.id }}</span>
            <CopyButton :text="selected.id" label="Copier l'identifiant" icon-only variant="ghost" />
          </dd>
        </dl>

        <section aria-labelledby="role-perms">
          <h3 id="role-perms" class="mb-1 text-xs font-medium text-ink">Ce que permet le rôle {{ roleInfo(selected.role).label.toLowerCase() }}</h3>
          <p class="mb-2 text-xs text-ink-muted">{{ roleInfo(selected.role).description }}</p>
          <ul class="m-0 grid list-none gap-1.5 p-0 text-ui">
            <li><StatusDot :tone="roleInfo(selected.role).manageTeam ? 'ok' : 'idle'" :label="`${roleInfo(selected.role).manageTeam ? 'Peut' : 'Ne peut pas'} gérer l'équipe (créer, modifier, supprimer des utilisateurs)`" plain /></li>
            <li><StatusDot :tone="roleInfo(selected.role).manageOps ? 'ok' : 'idle'" :label="`${roleInfo(selected.role).manageOps ? 'Peut' : 'Ne peut pas'} gérer les destinations, les clés d'API et les planifications`" plain /></li>
            <li><StatusDot :tone="roleInfo(selected.role).replay ? 'ok' : 'idle'" :label="`${roleInfo(selected.role).replay ? 'Peut' : 'Ne peut pas'} rejouer les événements en échec et la file DLQ`" plain /></li>
          </ul>
        </section>

        <div class="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <NuxtLink :to="`/audit?userId=${selected.id}`" class="text-ui text-accent hover:text-accent-hover hover:underline">Voir l'activité de cet utilisateur</NuxtLink>
          <div v-if="isAdmin" class="flex flex-wrap gap-2">
            <AppButton size="sm" @click="openEditModal(selected)">Modifier</AppButton>
            <AppButton size="sm" @click="openResetPasswordModal(selected)">Mot de passe</AppButton>
          </div>
        </div>
      </div>
    </SidePanel>

    <!-- Ajouter un utilisateur -->
    <AppModal v-model="showCreateModal" title="Ajouter un utilisateur" :prevent-close="creating">
      <form id="user-create-form" class="grid gap-4" novalidate @submit.prevent="handleCreateUser">
        <div v-if="createError" class="rounded-ui border border-danger/65 bg-danger/[0.09] px-3 py-1.5" role="alert">
          <p class="text-ui font-medium text-ink">Le compte n'a pas pu être créé</p>
          <p class="text-xs text-ink-muted">{{ createError }}</p>
        </div>
        <AppField label="Nom complet" required v-slot="f">
          <AppInput :id="f.id" v-model="createForm.name" required autofocus autocomplete="off" />
        </AppField>
        <AppField label="Adresse e-mail" required v-slot="f">
          <AppInput :id="f.id" v-model="createForm.email" type="email" required autocomplete="off" placeholder="prenom@exemple.fr" />
        </AppField>
        <AppField label="Mot de passe temporaire" required hint="8 caractères au minimum. L'utilisateur pourra le changer ensuite." v-slot="f">
          <div class="relative">
            <AppInput :id="f.id" v-model="createForm.password" :type="showCreatePassword ? 'text' : 'password'" required autocomplete="new-password" class="pr-20" :described-by="f.describedBy" />
            <button type="button" class="absolute right-1 top-1 h-6 rounded-ui px-2 text-xs text-ink-muted hover:bg-raised hover:text-ink" @click="showCreatePassword = !showCreatePassword">
              {{ showCreatePassword ? 'Masquer' : 'Afficher' }}
            </button>
          </div>
        </AppField>
        <AppField label="Rôle" required v-slot="f">
          <AppSelect :id="f.id" v-model="createForm.role">
            <option v-for="r in ROLE_OPTIONS" :key="r.value" :value="r.value">{{ r.label }} ({{ r.value }}) : {{ r.hint }}</option>
          </AppSelect>
        </AppField>
      </form>
      <template #footer>
        <AppButton variant="ghost" :disabled="creating" @click="showCreateModal = false">Annuler</AppButton>
        <AppButton variant="primary" type="submit" form="user-create-form" :loading="creating" :disabled="!createForm.name.trim() || !createForm.email || createForm.password.length < 8">Créer le compte</AppButton>
      </template>
    </AppModal>

    <!-- Modifier -->
    <AppModal v-model="showEditModal" title="Modifier l'utilisateur" :prevent-close="updating">
      <form v-if="editingUser" id="user-edit-form" class="grid gap-4" novalidate @submit.prevent="handleUpdateUser">
        <div v-if="editError" class="rounded-ui border border-danger/65 bg-danger/[0.09] px-3 py-1.5" role="alert">
          <p class="text-ui font-medium text-ink">Les modifications n'ont pas pu être enregistrées</p>
          <p class="text-xs text-ink-muted">{{ editError }}</p>
        </div>
        <AppField label="Nom complet" required v-slot="f">
          <AppInput :id="f.id" v-model="editForm.name" required />
        </AppField>
        <AppField label="Adresse e-mail" hint="L'adresse sert d'identifiant et ne peut pas être modifiée." v-slot="f">
          <AppInput :id="f.id" :model-value="editingUser.email" disabled :described-by="f.describedBy" />
        </AppField>
        <AppField label="Rôle" :hint="isSelf(editingUser) ? 'Vous ne pouvez pas modifier votre propre rôle : cela vous retirerait l\'accès administrateur.' : undefined" v-slot="f">
          <AppSelect :id="f.id" v-model="editForm.role" :disabled="isSelf(editingUser)" :described-by="f.describedBy">
            <option v-for="r in ROLE_OPTIONS" :key="r.value" :value="r.value">{{ r.label }} ({{ r.value }})</option>
          </AppSelect>
        </AppField>
        <div class="grid gap-1">
          <AppCheckbox v-model="editForm.isActive" :disabled="isSelf(editingUser)">Compte actif (autorisé à se connecter)</AppCheckbox>
          <p v-if="isSelf(editingUser)" class="text-xs text-ink-faint">Vous ne pouvez pas désactiver votre propre compte.</p>
        </div>
      </form>
      <template #footer>
        <AppButton variant="ghost" :disabled="updating" @click="showEditModal = false">Annuler</AppButton>
        <AppButton variant="primary" type="submit" form="user-edit-form" :loading="updating" :disabled="!editForm.name.trim()">Enregistrer</AppButton>
      </template>
    </AppModal>

    <!-- Réinitialiser le mot de passe -->
    <AppModal v-model="showResetPasswordModal" title="Réinitialiser le mot de passe" :prevent-close="resettingPassword" size="sm">
      <form v-if="resetPasswordUser" id="user-password-form" class="grid gap-4" novalidate @submit.prevent="handleResetPassword">
        <p class="text-ui text-ink-muted">Vous définissez un nouveau mot de passe pour <span class="text-ink">{{ resetPasswordUser.name }}</span> ({{ resetPasswordUser.email }}).</p>
        <div v-if="resetError" class="rounded-ui border border-danger/65 bg-danger/[0.09] px-3 py-1.5" role="alert">
          <p class="text-ui font-medium text-ink">Le mot de passe n'a pas pu être modifié</p>
          <p class="text-xs text-ink-muted">{{ resetError }}</p>
        </div>
        <AppField label="Nouveau mot de passe" required hint="8 caractères au minimum." v-slot="f">
          <div class="relative">
            <AppInput :id="f.id" v-model="newPassword" :type="showNewPassword ? 'text' : 'password'" required autofocus autocomplete="new-password" class="pr-20" :described-by="f.describedBy" />
            <button type="button" class="absolute right-1 top-1 h-6 rounded-ui px-2 text-xs text-ink-muted hover:bg-raised hover:text-ink" @click="showNewPassword = !showNewPassword">
              {{ showNewPassword ? 'Masquer' : 'Afficher' }}
            </button>
          </div>
        </AppField>
      </form>
      <template #footer>
        <AppButton variant="ghost" :disabled="resettingPassword" @click="showResetPasswordModal = false">Annuler</AppButton>
        <AppButton variant="primary" type="submit" form="user-password-form" :loading="resettingPassword" :disabled="newPassword.length < 8">Mettre à jour</AppButton>
      </template>
    </AppModal>

    <ConfirmModal
      v-model="showDeleteConfirm"
      danger
      title="Supprimer l'utilisateur"
      description="Cette action est irréversible. L'utilisateur ne pourra plus se connecter."
      :target="userToDelete ? `${userToDelete.name}  ${userToDelete.email}` : ''"
      :loading="isDeleting"
      @confirm="confirmDelete"
    />
  </div>
</template>

<script setup lang="ts">
import type { MenuItem } from '~/components/AppMenu.vue';

const { apiFetch } = useApi();
const { user: currentUser, isAdmin } = useAuth();
const notify = useNotify();

const limit = 20;

// Filtres reflétés dans l'URL : /users?search=…&role=ADMIN&page=2&id=…
const { state, write, reset } = useUrlState({ search: '', role: '', page: '1', id: '' }, () => {
  searchInput.value = state.search;
  fetchUsers();
  if (state.id) loadDetail(state.id);
  else closePanelSilently();
});

const users = ref<any[]>([]);
const total = ref(0);
const stats = reactive({ total: 0, admins: 0, operators: 0, viewers: 0 });
const loading = ref(true);
const firstLoad = ref(true);
const loadError = ref(false);

const searchInput = ref(state.search);
const page = computed(() => Math.max(1, parseInt(state.page, 10) || 1));
const hasFilters = computed(() => !!(state.search.trim() || state.role));
const isSelf = (u: any) => u?.id === currentUser.value?.id;

const roleFilters = computed(() => [
  { value: '', label: 'Tous', count: firstLoad.value ? undefined : stats.total },
  { value: 'ADMIN', label: 'Administrateurs', count: firstLoad.value ? undefined : stats.admins },
  { value: 'OPERATOR', label: 'Opérateurs', count: firstLoad.value ? undefined : stats.operators },
  { value: 'VIEWER', label: 'Lecteurs', count: firstLoad.value ? undefined : stats.viewers },
]);

const fetchUsers = async () => {
  try {
    loading.value = true;
    const params = new URLSearchParams({ limit: String(limit), offset: String((page.value - 1) * limit) });
    if (state.search.trim()) params.set('search', state.search.trim());
    if (state.role) params.set('role', state.role);
    const res = await apiFetch<any>(`/api/v1/users?${params.toString()}`);
    users.value = res.users || [];
    total.value = res.total ?? 0;
    if (res.stats) {
      stats.total = res.stats.total ?? 0;
      stats.admins = res.stats.admins ?? 0;
      stats.operators = res.stats.operators ?? 0;
      stats.viewers = res.stats.viewers ?? 0;
    }
    loadError.value = false;
    if (selected.value) {
      const updated = users.value.find((u) => u.id === selected.value.id);
      if (updated) selected.value = { ...updated };
    }
  } catch (err) {
    loadError.value = true;
    console.error('Erreur chargement utilisateurs :', err);
    if (users.value.length > 0) notify.fail('Actualisation impossible', err, 'La liste affichée peut ne plus être à jour.');
  } finally {
    loading.value = false;
    firstLoad.value = false;
  }
};

const applyFilters = () => {
  state.page = '1';
  write();
  fetchUsers();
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
  fetchUsers();
};

const goToPage = (n: number) => {
  state.page = String(n);
  write();
  fetchUsers();
};

// ---- Fiche
const panelOpen = ref(false);
const selected = ref<any>(null);

const openDetail = async (id: string) => {
  state.id = id;
  write();
  await loadDetail(id);
};

const loadDetail = async (id: string) => {
  let found = users.value.find((u) => u.id === id);
  if (!found) {
    try {
      const res = await apiFetch<any>('/api/v1/users?all=true');
      found = (res.users || []).find((u: any) => u.id === id);
    } catch {
      found = undefined;
    }
  }
  if (!found) {
    notify.error('Utilisateur introuvable', "Ce compte n'existe plus.");
    closePanel();
    return;
  }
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

// ---- Création
const showCreateModal = ref(false);
const creating = ref(false);
const createError = ref('');
const showCreatePassword = ref(false);
const createForm = reactive({ name: '', email: '', password: '', role: 'OPERATOR' });

const openCreateModal = () => {
  createForm.name = '';
  createForm.email = '';
  createForm.password = '';
  createForm.role = 'OPERATOR';
  createError.value = '';
  showCreatePassword.value = false;
  showCreateModal.value = true;
};

const handleCreateUser = async () => {
  createError.value = '';
  try {
    creating.value = true;
    await apiFetch('/api/v1/users', {
      method: 'POST',
      body: { name: createForm.name.trim(), email: createForm.email, password: createForm.password, role: createForm.role },
    });
    notify.success('Compte créé', `${createForm.name.trim()} peut se connecter avec ses identifiants.`);
    showCreateModal.value = false;
    await fetchUsers();
  } catch (err) {
    createError.value = errorMessage(err, 'Le compte n\'a pas pu être créé.');
  } finally {
    creating.value = false;
  }
};

// ---- Modification
const showEditModal = ref(false);
const updating = ref(false);
const editError = ref('');
const editingUser = ref<any>(null);
const editForm = reactive({ name: '', role: 'OPERATOR', isActive: true });

const openEditModal = (u: any) => {
  editingUser.value = u;
  editForm.name = u.name;
  editForm.role = u.role;
  editForm.isActive = u.is_active;
  editError.value = '';
  showEditModal.value = true;
};

const handleUpdateUser = async () => {
  if (!editingUser.value) return;
  editError.value = '';
  try {
    updating.value = true;
    await apiFetch(`/api/v1/users/${editingUser.value.id}`, {
      method: 'PUT',
      body: { name: editForm.name.trim(), role: editForm.role, is_active: editForm.isActive },
    });
    notify.success('Modifications enregistrées', editForm.name.trim());
    showEditModal.value = false;
    await fetchUsers();
  } catch (err) {
    editError.value = errorMessage(err, 'Les modifications n\'ont pas pu être enregistrées.');
  } finally {
    updating.value = false;
  }
};

// ---- Mot de passe
const showResetPasswordModal = ref(false);
const resettingPassword = ref(false);
const resetError = ref('');
const resetPasswordUser = ref<any>(null);
const showNewPassword = ref(false);
const newPassword = ref('');

const openResetPasswordModal = (u: any) => {
  resetPasswordUser.value = u;
  newPassword.value = '';
  resetError.value = '';
  showNewPassword.value = false;
  showResetPasswordModal.value = true;
};

const handleResetPassword = async () => {
  if (!resetPasswordUser.value) return;
  resetError.value = '';
  try {
    resettingPassword.value = true;
    await apiFetch(`/api/v1/users/${resetPasswordUser.value.id}/reset-password`, {
      method: 'POST',
      body: { newPassword: newPassword.value },
    });
    notify.success('Mot de passe modifié', `Le mot de passe de ${resetPasswordUser.value.name} a été mis à jour.`);
    showResetPasswordModal.value = false;
    newPassword.value = '';
  } catch (err) {
    resetError.value = errorMessage(err, 'Le mot de passe n\'a pas pu être modifié.');
  } finally {
    resettingPassword.value = false;
  }
};

// ---- Suppression
const showDeleteConfirm = ref(false);
const userToDelete = ref<any>(null);
const isDeleting = ref(false);

const promptDelete = (u: any) => {
  userToDelete.value = u;
  showDeleteConfirm.value = true;
};

const confirmDelete = async () => {
  if (!userToDelete.value) return;
  try {
    isDeleting.value = true;
    const target = userToDelete.value;
    await apiFetch(`/api/v1/users/${target.id}`, { method: 'DELETE' });
    notify.success('Utilisateur supprimé', target.name);
    if (selected.value?.id === target.id) closePanel();
    showDeleteConfirm.value = false;
    userToDelete.value = null;
    await fetchUsers();
  } catch (err) {
    notify.fail('Suppression impossible', err, "L'utilisateur n'a pas pu être supprimé.");
  } finally {
    isDeleting.value = false;
  }
};

const menuFor = (u: any): MenuItem[][] => {
  const common: MenuItem[] = [
    { label: 'Voir la fiche', click: () => openDetail(u.id) },
    { label: "Voir l'activité", to: `/audit?userId=${u.id}` },
  ];
  if (isAdmin.value) {
    common.push({ label: 'Modifier', click: () => openEditModal(u) });
    common.push({ label: 'Réinitialiser le mot de passe', click: () => openResetPasswordModal(u) });
  }
  const sensitive: MenuItem[] = isAdmin.value && !isSelf(u) ? [{ label: 'Supprimer', danger: true, click: () => promptDelete(u) }] : [];
  return [common, sensitive];
};

onMounted(async () => {
  await fetchUsers();
  if (state.id) loadDetail(state.id);
});

onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer);
});
</script>
