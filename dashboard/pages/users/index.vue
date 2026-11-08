<template>
  <div class="space-y-5">
    <!-- En-tête -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#21262d]">
      <div>
        <div class="flex items-center gap-2.5">
          <h1 class="text-base font-semibold text-[#f0f6fc] tracking-tight">
            Opérateurs & Rôles d'Accès
          </h1>
          <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-500/10 text-purple-400 border border-purple-500/30 font-semibold">
            RBAC
          </span>
        </div>
        <p class="text-xs text-[#8b949e] mt-1 font-sans">
          Gestion des membres de l'équipe, des sessions et des privilèges RBAC : <strong>ADMIN</strong> (accès total), <strong>OPERATOR</strong> (gestion et rejeux), <strong>VIEWER</strong> (lecture seule).
        </p>
      </div>

      <div class="flex items-center gap-2">
        <button
          @click="fetchUsers"
          :disabled="loading"
          class="text-xs font-mono px-3 py-1.5 rounded bg-[#161b22] hover:bg-[#1f242c] text-[#f0f6fc] border border-[#30363d] flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
        >
          <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" :class="{ 'animate-spin': loading }" />
          <span>Actualiser</span>
        </button>
        <button
          v-if="currentUser?.role === 'ADMIN'"
          @click="openCreateModal"
          class="text-xs font-mono px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-sm"
        >
          <UIcon name="i-heroicons-user-plus" class="w-3.5 h-3.5" />
          <span>Nouvel opérateur</span>
        </button>
      </div>
    </div>

    <!-- Bandeau Statistique RBAC Unifié -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg divide-y md:divide-y-0 md:divide-x divide-[#21262d] grid grid-cols-2 md:grid-cols-4 font-mono shadow-sm">
      <div class="p-3.5">
        <div class="text-[10px] uppercase tracking-wider text-[#6e7681]">Total Équipe</div>
        <div class="text-xl font-bold text-[#f0f6fc] mt-1 tabular-nums">{{ users.length }}</div>
      </div>
      <div class="p-3.5">
        <div class="text-[10px] uppercase tracking-wider text-purple-400">Administrateurs</div>
        <div class="text-xl font-bold text-purple-400 mt-1 tabular-nums">{{ adminCount }}</div>
      </div>
      <div class="p-3.5">
        <div class="text-[10px] uppercase tracking-wider text-sky-400">Opérateurs</div>
        <div class="text-xl font-bold text-sky-400 mt-1 tabular-nums">{{ operatorCount }}</div>
      </div>
      <div class="p-3.5">
        <div class="text-[10px] uppercase tracking-wider text-emerald-400">Comptes Actifs</div>
        <div class="text-xl font-bold text-emerald-400 mt-1 tabular-nums">{{ activeCount }}</div>
      </div>
    </div>

    <!-- Tableau des Utilisateurs -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg overflow-hidden font-mono text-xs">
      <div v-if="loading" class="p-12 text-center text-xs text-slate-400 font-mono">
        Chargement des membres de l'équipe...
      </div>
      <div v-else-if="users.length === 0" class="p-12 text-center text-xs text-slate-400">
        Aucun utilisateur trouvé.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-900/80 text-slate-300 border-b border-slate-800 uppercase font-mono text-xs tracking-wider">
            <tr>
              <th class="py-3.5 px-4 font-semibold">Utilisateur</th>
              <th class="py-3.5 px-4 font-semibold">Rôle</th>
              <th class="py-3.5 px-4 font-semibold">Statut</th>
              <th class="py-3.5 px-4 font-semibold">Dernière Connexion</th>
              <th class="py-3.5 px-4 font-semibold">Créé le</th>
              <th class="py-3.5 px-4 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80 font-sans">
            <tr
              v-for="u in users"
              :key="u.id"
              class="hover:bg-slate-800/40 transition cursor-pointer"
              :class="{ 'opacity-60': !u.is_active }"
              @click="openDetails(u)"
            >
              <!-- Nom & Email -->
              <td class="py-3.5 px-4">
                <div class="flex items-center gap-3">
                  <div
                    class="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold font-mono border"
                    :class="getUserAvatarClass(u.role)"
                  >
                    {{ u.name.charAt(0).toUpperCase() }}
                  </div>
                  <div>
                    <div class="font-semibold text-white flex items-center gap-2">
                      {{ u.name }}
                      <span v-if="u.id === currentUser?.id" class="text-[10px] uppercase px-1.5 py-0.5 rounded bg-teal-500/10 text-teal-300 border border-teal-500/20 font-mono">
                        Vous
                      </span>
                    </div>
                    <div class="text-xs text-slate-400 font-mono mt-0.5">{{ u.email }}</div>
                  </div>
                </div>
              </td>

              <!-- Rôle RBAC -->
              <td class="py-3.5 px-4 whitespace-nowrap">
                <span
                  class="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono font-medium border select-none cursor-default"
                  :class="getRoleBadgeClass(u.role)"
                >
                  {{ getRoleHumanLabel(u.role) }}
                </span>
              </td>

              <!-- Statut Compte (Indicateur Passif - Zéro confusion bouton) -->
              <td class="py-3.5 px-4 whitespace-nowrap">
                <div
                  class="inline-flex items-center gap-2 text-xs font-sans text-[#c9d1d9] cursor-default select-none"
                  :title="u.is_active ? 'Compte actif et autorisé à opérer' : 'Accès temporairement suspendu par un administrateur'"
                >
                  <span
                    class="w-2 h-2 rounded-full shrink-0"
                    :class="u.is_active ? 'bg-emerald-400 ring-2 ring-emerald-400/20' : 'bg-rose-500'"
                  ></span>
                  <span class="font-medium">{{ u.is_active ? 'Actif' : 'Désactivé' }}</span>
                </div>
              </td>

              <!-- Dernière Connexion -->
              <td class="py-3.5 px-4 font-mono text-slate-300 text-xs">
                {{ u.last_login_at ? formatDate(u.last_login_at) : 'Jamais connecté' }}
              </td>

              <!-- Date de Création -->
              <td class="py-3.5 px-4 font-mono text-slate-400 text-xs">
                {{ formatDate(u.created_at) }}
              </td>

              <!-- Actions Directes (Boutons Tactiles en Haut-Relief) -->
              <td class="py-3.5 px-4 text-right whitespace-nowrap" @click.stop>
                <div class="flex items-center justify-end gap-1.5">
                  <!-- Consulter profil et permissions -->
                  <button
                    type="button"
                    @click="openDetails(u)"
                    class="p-1.5 rounded-md text-[#8b949e] hover:text-[#f0f6fc] bg-[#161b22] hover:bg-[#21262d] border border-[#30363d]/60 hover:border-[#484f58] active:scale-95 shadow-xs transition-all cursor-pointer"
                    title="Consulter la fiche profil et les permissions"
                  >
                    <UIcon name="i-heroicons-eye" class="w-4 h-4" />
                  </button>

                  <!-- Voir l'audit de cet utilisateur -->
                  <NuxtLink
                    :to="`/audit?userId=${u.id}`"
                    class="p-1.5 rounded-md text-[#8b949e] hover:text-emerald-400 bg-[#161b22] hover:bg-emerald-500/10 border border-[#30363d]/60 hover:border-emerald-500/30 active:scale-95 shadow-xs transition-all cursor-pointer inline-flex items-center justify-center"
                    title="Consulter l'historique d'activités"
                  >
                    <UIcon name="i-heroicons-shield-check" class="w-4 h-4" />
                  </NuxtLink>

                  <template v-if="currentUser?.role === 'ADMIN'">
                    <!-- Modifier rôle & statut -->
                    <button
                      type="button"
                      @click="openEditModal(u)"
                      class="p-1.5 rounded-md text-[#8b949e] hover:text-[#f0f6fc] bg-[#161b22] hover:bg-[#21262d] border border-[#30363d]/60 hover:border-[#484f58] active:scale-95 shadow-xs transition-all cursor-pointer"
                      title="Modifier le rôle ou suspendre l'accès"
                    >
                      <UIcon name="i-heroicons-pencil-square" class="w-4 h-4" />
                    </button>

                    <!-- Réinitialiser mot de passe -->
                    <button
                      type="button"
                      @click="openResetPasswordModal(u)"
                      class="p-1.5 rounded-md text-[#8b949e] hover:text-amber-300 bg-[#161b22] hover:bg-amber-500/10 border border-[#30363d]/60 hover:border-amber-500/30 active:scale-95 shadow-xs transition-all cursor-pointer"
                      title="Réinitialiser le mot de passe"
                    >
                      <UIcon name="i-heroicons-key" class="w-4 h-4" />
                    </button>

                    <!-- Supprimer -->
                    <button
                      v-if="u.id !== currentUser?.id"
                      type="button"
                      @click="promptDelete(u)"
                      class="p-1.5 rounded-md text-[#8b949e] hover:text-rose-400 bg-[#161b22] hover:bg-rose-500/15 border border-[#30363d]/60 hover:border-rose-500/30 active:scale-95 shadow-xs transition-all cursor-pointer"
                      title="Supprimer définitivement l'utilisateur"
                    >
                      <UIcon name="i-heroicons-trash" class="w-4 h-4" />
                    </button>
                  </template>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Modal Création Utilisateur -->
    <UModal v-model="showCreateModal">
      <div class="p-6 bg-[#111827] text-slate-100 rounded-xl space-y-5">
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <UIcon name="i-heroicons-user-plus" class="w-4 h-4 text-teal-400" />
            Créer un Nouvel Utilisateur
          </h3>
          <UButton icon="i-heroicons-x-mark" color="gray" variant="ghost" size="xs" @click="showCreateModal = false" />
        </div>

        <form @submit.prevent="handleCreateUser" class="space-y-4 text-xs">
          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">Nom complet de l'opérateur</label>
            <UInput v-model="createForm.name" placeholder="ex: Sarah Connor" size="sm" required />
          </div>

          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">Adresse Email professionnelle</label>
            <UInput v-model="createForm.email" type="email" placeholder="sarah@eventops.internal" size="sm" required />
          </div>

          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">Mot de passe temporaire</label>
            <UInput
              v-model="createForm.password"
              :type="showCreatePassword ? 'text' : 'password'"
              placeholder="Minimum 8 caractères"
              size="sm"
              required
              :ui="{ icon: { trailing: { pointer: '' } } }"
            >
              <template #trailing>
                <UButton
                  type="button"
                  color="gray"
                  variant="link"
                  size="xs"
                  :icon="showCreatePassword ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'"
                  :padded="false"
                  tabindex="-1"
                  class="text-slate-400 hover:text-white transition"
                  title="Afficher ou masquer le mot de passe"
                  @click="showCreatePassword = !showCreatePassword"
                />
              </template>
            </UInput>
          </div>

          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">Rôle & Permissions RBAC</label>
            <select
              v-model="createForm.role"
              class="select-custom w-full bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-100 focus:border-teal-500 focus:outline-none"
            >
              <option value="OPERATOR">OPERATOR - Rejeux DLQ, destinations, tâches cron</option>
              <option value="ADMIN">ADMIN - Contrôle total, gestion utilisateurs, clés d'API</option>
              <option value="VIEWER">VIEWER - Consultation uniquement (lecture seule)</option>
            </select>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <UButton color="gray" variant="ghost" size="sm" @click="showCreateModal = false">Annuler</UButton>
            <UButton type="submit" color="emerald" size="sm" :loading="saving">Créer l'utilisateur</UButton>
          </div>
        </form>
      </div>
    </UModal>

    <!-- Modal Édition Rôle / Statut -->
    <UModal v-model="showEditModal">
      <div v-if="editingUser" class="p-6 bg-[#111827] text-slate-100 rounded-xl space-y-5">
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <UIcon name="i-heroicons-pencil-square" class="w-4 h-4 text-teal-400" />
            Modifier l'accès : {{ editingUser.name }}
          </h3>
          <UButton icon="i-heroicons-x-mark" color="gray" variant="ghost" size="xs" @click="showEditModal = false" />
        </div>

        <form @submit.prevent="handleUpdateUser" class="space-y-4 text-xs">
          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">Nom</label>
            <UInput v-model="editForm.name" size="sm" required />
          </div>

          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">Rôle RBAC</label>
            <select
              v-model="editForm.role"
              :disabled="editingUser.id === currentUser?.id"
              class="select-custom w-full bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-100 focus:border-teal-500 focus:outline-none disabled:opacity-50"
            >
              <option value="OPERATOR">OPERATOR - Rejeux DLQ, destinations, tâches cron</option>
              <option value="ADMIN">ADMIN - Contrôle total</option>
              <option value="VIEWER">VIEWER - Consultation seule</option>
            </select>
            <p v-if="editingUser.id === currentUser?.id" class="text-xs text-amber-300 mt-1">
              Vous ne pouvez pas modifier votre propre rôle d'administrateur.
            </p>
          </div>

          <div class="pt-2">
            <label class="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                v-model="editForm.is_active"
                :disabled="editingUser.id === currentUser?.id"
                class="rounded bg-slate-900 border-slate-700 text-teal-500 focus:ring-teal-500"
              />
              <span class="text-slate-300 font-medium">Compte Actif (Autoriser les connexions)</span>
            </label>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <UButton color="gray" variant="ghost" size="sm" @click="showEditModal = false">Annuler</UButton>
            <UButton type="submit" color="emerald" size="sm" :loading="saving">Sauvegarder</UButton>
          </div>
        </form>
      </div>
    </UModal>

    <!-- Modal Réinitialisation Mot de Passe -->
    <UModal v-model="showResetPasswordModal">
      <div v-if="resetPasswordUser" class="p-6 bg-[#111827] text-slate-100 rounded-xl space-y-5">
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <UIcon name="i-heroicons-key" class="w-4 h-4 text-teal-400" />
            Réinitialiser le Mot de Passe
          </h3>
          <UButton icon="i-heroicons-x-mark" color="gray" variant="ghost" size="xs" @click="showResetPasswordModal = false" />
        </div>

        <form @submit.prevent="handleResetPassword" class="space-y-4 text-xs">
          <p class="text-slate-300">
            Définir un nouveau mot de passe pour <strong class="text-white">{{ resetPasswordUser.name }}</strong> ({{ resetPasswordUser.email }}).
          </p>

          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">Nouveau mot de passe</label>
            <UInput
              v-model="newPassword"
              :type="showResetPassword ? 'text' : 'password'"
              placeholder="Minimum 8 caractères"
              size="sm"
              required
              :ui="{ icon: { trailing: { pointer: '' } } }"
            >
              <template #trailing>
                <UButton
                  type="button"
                  color="gray"
                  variant="link"
                  size="xs"
                  :icon="showResetPassword ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'"
                  :padded="false"
                  tabindex="-1"
                  class="text-slate-400 hover:text-white transition"
                  title="Afficher ou masquer le mot de passe"
                  @click="showResetPassword = !showResetPassword"
                />
              </template>
            </UInput>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <UButton color="gray" variant="ghost" size="sm" @click="showResetPasswordModal = false">Annuler</UButton>
            <UButton type="submit" color="emerald" size="sm" :loading="saving">Mettre à jour le mot de passe</UButton>
          </div>
        </form>
      </div>
    </UModal>

    <!-- Modal d'Inspection Approfondie du Profil Utilisateur -->
    <UModal v-model="showDetailsModal" :ui="{ width: 'max-w-3xl' }">
      <div v-if="selectedUser" class="p-6 bg-[#111827] text-slate-100 rounded-xl space-y-6">
        <!-- En-tête Profil -->
        <div class="flex items-start justify-between border-b border-slate-800 pb-4">
          <div class="flex items-center gap-3.5">
            <div
              class="w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold font-mono border"
              :class="getUserAvatarClass(selectedUser.role)"
            >
              {{ selectedUser.name.charAt(0).toUpperCase() }}
            </div>
            <div>
              <div class="flex items-center gap-2">
                <h3 class="text-base font-bold text-white">{{ selectedUser.name }}</h3>
                <span v-if="selectedUser.id === currentUser?.id" class="text-[10px] uppercase px-1.5 py-0.5 rounded bg-teal-500/10 text-teal-300 border border-teal-500/20 font-mono">
                  Vous
                </span>
                <UBadge
                  :color="selectedUser.is_active ? 'emerald' : 'rose'"
                  variant="subtle"
                  size="xs"
                  class="font-semibold"
                >
                  {{ selectedUser.is_active ? 'ACTIF' : 'DÉSACTIVÉ' }}
                </UBadge>
              </div>
              <div class="text-xs text-slate-400 font-mono mt-0.5 truncate">{{ selectedUser.email }}</div>
            </div>
          </div>

          <UButton icon="i-heroicons-x-mark" color="gray" variant="ghost" size="xs" @click="showDetailsModal = false" />
        </div>

        <!-- Informations Générales & Horodatages -->
        <div class="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div class="p-3 bg-slate-900/60 rounded-lg border border-slate-800 min-w-0">
            <span class="text-slate-400 block text-[11px]">Rôle assigné :</span>
            <UBadge :color="getRoleColor(selectedUser.role)" variant="subtle" size="xs" class="font-mono font-bold mt-1">
              {{ selectedUser.role }}
            </UBadge>
          </div>

          <div class="p-3 bg-slate-900/60 rounded-lg border border-slate-800 min-w-0">
            <span class="text-slate-400 block text-[11px]">Dernière connexion :</span>
            <span class="font-mono text-slate-200 text-xs mt-1 block truncate">
              {{ selectedUser.last_login_at ? formatDate(selectedUser.last_login_at) : 'Jamais connecté' }}
            </span>
          </div>

          <div class="p-3 bg-slate-900/60 rounded-lg border border-slate-800 min-w-0">
            <span class="text-slate-400 block text-[11px]">Date de création :</span>
            <span class="font-mono text-slate-200 text-xs mt-1 block truncate">{{ formatDate(selectedUser.created_at) }}</span>
          </div>

          <div class="p-3 bg-slate-900/60 rounded-lg border border-slate-800 min-w-0">
            <span class="text-slate-400 block text-[11px]">Identifiant UUID :</span>
            <div class="flex items-center gap-1 mt-1">
              <span class="font-mono text-slate-300 text-xs truncate">{{ selectedUser.id.slice(0, 8) }}...</span>
              <UIcon
                name="i-heroicons-clipboard-document"
                class="w-3.5 h-3.5 text-slate-400 hover:text-white cursor-pointer transition shrink-0"
                title="Copier l'UUID"
                @click="copyText(selectedUser.id, 'UUID copié !')"
              />
            </div>
          </div>
        </div>

        <!-- Matrice des Droits & Permissions RBAC -->
        <div class="p-4 bg-slate-900/60 rounded-xl border border-slate-800 space-y-3 text-xs">
          <div class="font-semibold text-white flex items-center gap-2">
            <UIcon name="i-heroicons-shield-check" class="w-4 h-4 text-teal-400" />
            Périmètre d'action du rôle {{ selectedUser.role }}
          </div>
          <p class="text-slate-300 text-xs">
            {{ getRoleDescription(selectedUser.role) }}
          </p>
          <div class="space-y-1.5 pt-1 text-slate-300">
            <div class="flex items-center gap-2">
              <UIcon :name="canManageTeam(selectedUser.role) ? 'i-heroicons-check-circle' : 'i-heroicons-x-circle'" :class="canManageTeam(selectedUser.role) ? 'text-emerald-400' : 'text-slate-600'" class="w-4 h-4 shrink-0" />
              <span>Gestion de l'équipe (création, modification et suppression des membres)</span>
            </div>
            <div class="flex items-center gap-2">
              <UIcon :name="canManageEndpoints(selectedUser.role) ? 'i-heroicons-check-circle' : 'i-heroicons-x-circle'" :class="canManageEndpoints(selectedUser.role) ? 'text-emerald-400' : 'text-slate-600'" class="w-4 h-4 shrink-0" />
              <span>Gestion des destinations, coupes-circuits, clés d'API et cron webhooks</span>
            </div>
            <div class="flex items-center gap-2">
              <UIcon :name="canReplayEvents(selectedUser.role) ? 'i-heroicons-check-circle' : 'i-heroicons-x-circle'" :class="canReplayEvents(selectedUser.role) ? 'text-emerald-400' : 'text-slate-600'" class="w-4 h-4 shrink-0" />
              <span>Rejeu des événements en échec et vidage de la Dead-Letter Queue (DLQ)</span>
            </div>
          </div>
        </div>

        <!-- Raccourci vers la piste d'audit -->
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5 bg-slate-950 border border-slate-800 rounded-lg text-xs">
          <div class="text-slate-300">
            Voir l'ensemble des actions et connexions consignées pour cet utilisateur :
          </div>
          <NuxtLink
            :to="`/audit?userId=${selectedUser.id}`"
            class="text-xs font-semibold text-teal-400 hover:text-teal-300 flex items-center gap-1.5 transition shrink-0"
          >
            <span>Ouvrir l'audit</span>
            <UIcon name="i-heroicons-arrow-right" class="w-3.5 h-3.5 shrink-0" />
          </NuxtLink>
        </div>

        <!-- Pied de Modal : Actions Administrateur -->
        <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-slate-800">
          <div v-if="currentUser?.role === 'ADMIN'" class="flex flex-wrap items-center gap-2">
            <UButton
              icon="i-heroicons-pencil-square"
              color="gray"
              variant="outline"
              size="sm"
              @click="openEditModalFromDetails"
            >
              Modifier profil
            </UButton>
            <UButton
              icon="i-heroicons-key"
              color="gray"
              variant="outline"
              size="sm"
              @click="openResetPasswordFromDetails"
            >
              Réinitialiser mot de passe
            </UButton>
          </div>
          <div v-else></div>

          <UButton color="gray" size="sm" class="shrink-0 self-end sm:self-auto" @click="showDetailsModal = false">Fermer</UButton>
        </div>
      </div>
    </UModal>

    <!-- Modal Confirmation Suppression Utilisateur -->
    <ConfirmModal
      v-model="showDeleteConfirm"
      title="Supprimer l'utilisateur"
      description="Cette action est irréversible. L'utilisateur sera retiré de l'organisation et ne pourra plus se connecter."
      :target="userToDelete ? `${userToDelete.name} (${userToDelete.email})` : ''"
      danger
      :loading="isDeleting"
      @confirm="confirmDelete"
    />
  </div>
</template>

<script setup lang="ts">
const { user: currentUser } = useAuth();
const { apiFetch } = useApi();
const toast = useToast();

const users = ref<any[]>([]);
const loading = ref(false);
const saving = ref(false);
const showDeleteConfirm = ref(false);
const userToDelete = ref<any>(null);
const isDeleting = ref(false);

const showCreateModal = ref(false);
const showEditModal = ref(false);
const showResetPasswordModal = ref(false);
const showDetailsModal = ref(false);
const selectedUser = ref<any>(null);

const editingUser = ref<any>(null);
const resetPasswordUser = ref<any>(null);
const newPassword = ref('');
const showCreatePassword = ref(false);
const showResetPassword = ref(false);

const createForm = reactive({
  name: '',
  email: '',
  password: '',
  role: 'OPERATOR',
});

const editForm = reactive({
  name: '',
  role: 'OPERATOR',
  is_active: true,
});

const adminCount = computed(() => users.value.filter((u) => u.role === 'ADMIN').length);
const operatorCount = computed(() => users.value.filter((u) => u.role === 'OPERATOR').length);
const activeCount = computed(() => users.value.filter((u) => u.is_active).length);

const fetchUsers = async () => {
  try {
    loading.value = true;
    const res = await apiFetch<any>('/api/v1/users');
    users.value = res.users;
  } catch (err: any) {
    toast.add({
      title: 'Erreur',
      description: err.data?.error?.message || 'Impossible de récupérer les utilisateurs',
      color: 'red',
    });
  } finally {
    loading.value = false;
  }
};

const openCreateModal = () => {
  createForm.name = '';
  createForm.email = '';
  createForm.password = '';
  createForm.role = 'OPERATOR';
  showCreatePassword.value = false;
  showCreateModal.value = true;
};

const handleCreateUser = async () => {
  try {
    saving.value = true;
    await apiFetch('/api/v1/users', {
      method: 'POST',
      body: createForm,
    });
    toast.add({
      title: 'Succès',
      description: `L'utilisateur ${createForm.name} a été créé avec succès.`,
      color: 'emerald',
    });
    showCreateModal.value = false;
    await fetchUsers();
  } catch (err: any) {
    toast.add({
      title: 'Erreur de création',
      description: err.data?.error?.message || 'Impossible de créer l\'utilisateur',
      color: 'red',
    });
  } finally {
    saving.value = false;
  }
};

const openEditModal = (u: any) => {
  editingUser.value = u;
  editForm.name = u.name;
  editForm.role = u.role;
  editForm.is_active = u.is_active;
  showEditModal.value = true;
};

const handleUpdateUser = async () => {
  if (!editingUser.value) return;
  try {
    saving.value = true;
    await apiFetch(`/api/v1/users/${editingUser.value.id}`, {
      method: 'PUT',
      body: editForm,
    });
    toast.add({
      title: 'Mise à jour réussie',
      description: `L'utilisateur ${editForm.name} a été mis à jour.`,
      color: 'emerald',
    });
    showEditModal.value = false;
    await fetchUsers();
  } catch (err: any) {
    toast.add({
      title: 'Erreur de modification',
      description: err.data?.error?.message || 'Échec de la mise à jour',
      color: 'red',
    });
  } finally {
    saving.value = false;
  }
};

const openResetPasswordModal = (u: any) => {
  resetPasswordUser.value = u;
  newPassword.value = '';
  showResetPassword.value = false;
  showResetPasswordModal.value = true;
};

const handleResetPassword = async () => {
  if (!resetPasswordUser.value) return;
  try {
    saving.value = true;
    await apiFetch(`/api/v1/users/${resetPasswordUser.value.id}/reset-password`, {
      method: 'POST',
      body: { newPassword: newPassword.value },
    });
    toast.add({
      title: 'Mot de passe mis à jour',
      description: `Nouveau mot de passe enregistré pour ${resetPasswordUser.value.name}.`,
      color: 'emerald',
    });
    showResetPasswordModal.value = false;
  } catch (err: any) {
    toast.add({
      title: 'Erreur',
      description: err.data?.error?.message || 'Impossible de réinitialiser le mot de passe',
      color: 'red',
    });
  } finally {
    saving.value = false;
  }
};

const promptDelete = (u: any) => {
  userToDelete.value = u;
  showDeleteConfirm.value = true;
};

const confirmDelete = async () => {
  if (!userToDelete.value) return;
  isDeleting.value = true;
  const u = userToDelete.value;
  try {
    await apiFetch(`/api/v1/users/${u.id}`, {
      method: 'DELETE',
    });
    toast.add({
      title: 'Utilisateur supprimé',
      description: `${u.name} a été retiré de l'équipe.`,
      color: 'emerald',
    });
    showDeleteConfirm.value = false;
    userToDelete.value = null;
    await fetchUsers();
  } catch (err: any) {
    toast.add({
      title: 'Erreur de suppression',
      description: err.data?.error?.message || 'Impossible de supprimer cet utilisateur',
      color: 'red',
    });
  } finally {
    isDeleting.value = false;
  }
};

const getRoleBadgeClass = (role: string) => {
  switch (role) {
    case 'ADMIN':
      return 'bg-purple-500/10 text-purple-300 border-purple-500/30';
    case 'OPERATOR':
      return 'bg-teal-500/10 text-teal-300 border-teal-500/30';
    case 'VIEWER':
      return 'bg-slate-800 text-slate-300 border-slate-700';
    default:
      return 'bg-slate-800 text-slate-300 border-slate-700';
  }
};

const getRoleHumanLabel = (role: string) => {
  switch (role) {
    case 'ADMIN':
      return 'Administrateur';
    case 'OPERATOR':
      return 'Opérateur';
    case 'VIEWER':
      return 'Observateur';
    default:
      return role;
  }
};

const getRoleColor = (role: string) => {
  switch (role) {
    case 'ADMIN':
      return 'purple';
    case 'OPERATOR':
      return 'teal';
    case 'VIEWER':
      return 'gray';
    default:
      return 'gray';
  }
};

const getUserAvatarClass = (role: string) => {
  switch (role) {
    case 'ADMIN':
      return 'bg-purple-950 text-purple-300 border-purple-700';
    case 'OPERATOR':
      return 'bg-teal-950 text-teal-300 border-teal-700';
    case 'VIEWER':
      return 'bg-slate-800 text-slate-300 border-slate-700';
    default:
      return 'bg-slate-800 text-slate-300 border-slate-700';
  }
};

const openDetails = (u: any) => {
  selectedUser.value = { ...u };
  showDetailsModal.value = true;
};

const openEditModalFromDetails = () => {
  if (!selectedUser.value) return;
  const target = selectedUser.value;
  showDetailsModal.value = false;
  openEditModal(target);
};

const openResetPasswordFromDetails = () => {
  if (!selectedUser.value) return;
  const target = selectedUser.value;
  showDetailsModal.value = false;
  openResetPasswordModal(target);
};

const getRoleDescription = (role: string) => {
  switch (role) {
    case 'ADMIN':
      return 'Privilèges absolus sur le cluster EventOps : gestion de l\'équipe, rotation des clés et suppression des ressources.';
    case 'OPERATOR':
      return 'Exploitation quotidienne : création d\'endpoints, configuration des tâches cron, analyse des flux et rejeux d\'événements.';
    case 'VIEWER':
      return 'Consultation seule : audit, surveillance des métriques et des événements sans possibilité d\'altération.';
    default:
      return 'Profil standard avec droits de lecture.';
  }
};

const canManageTeam = (role: string) => role === 'ADMIN';
const canManageEndpoints = (role: string) => role === 'ADMIN' || role === 'OPERATOR';
const canReplayEvents = (role: string) => role === 'ADMIN' || role === 'OPERATOR';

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

const formatDate = (dateStr: string) => {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

onMounted(() => {
  fetchUsers();
});
</script>
