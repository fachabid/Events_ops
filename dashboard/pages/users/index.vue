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
          class="text-xs font-mono px-3 py-1.5 rounded bg-[#161b22] hover:bg-[#21262d] text-[#f0f6fc] border border-[#30363d] flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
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

    <!-- Cartes Métriques Interactives (Filtres Rapides 1-Clic) -->
    <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
      <!-- Total Équipe -->
      <button
        type="button"
        @click="filterRole = 'ALL'; page = 1; fetchUsers()"
        class="p-3.5 rounded-lg border text-left transition-all cursor-pointer font-mono"
        :class="filterRole === 'ALL' ? 'bg-[#161b22] border-emerald-500/50 ring-1 ring-emerald-500/30' : 'bg-[#0d1117] border-[#21262d] hover:border-[#30363d]'"
      >
        <div class="text-[10px] text-[#8b949e] uppercase tracking-wider font-sans font-medium flex items-center justify-between">
          <span>Total Équipe</span>
          <UIcon name="i-heroicons-users" class="w-4 h-4 text-[#8b949e]" />
        </div>
        <div class="text-xl font-bold text-[#f0f6fc] mt-1 tabular-nums">{{ stats.total }}</div>
        <div class="text-[10px] text-[#6e7681] mt-0.5">Comptes enregistrés</div>
      </button>

      <!-- Administrateurs -->
      <button
        type="button"
        @click="filterRole = 'ADMIN'; page = 1; fetchUsers()"
        class="p-3.5 rounded-lg border text-left transition-all cursor-pointer font-mono"
        :class="filterRole === 'ADMIN' ? 'bg-[#161b22] border-purple-500/50 ring-1 ring-purple-500/30' : 'bg-[#0d1117] border-[#21262d] hover:border-[#30363d]'"
      >
        <div class="text-[10px] text-purple-400 uppercase tracking-wider font-sans font-medium flex items-center justify-between">
          <span>Administrateurs</span>
          <span class="w-2 h-2 rounded-full bg-purple-400 ring-2 ring-purple-400/20"></span>
        </div>
        <div class="text-xl font-bold text-purple-400 mt-1 tabular-nums">{{ stats.admins }}</div>
        <div class="text-[10px] text-[#6e7681] mt-0.5">Contrôle absolu & sécurité</div>
      </button>

      <!-- Opérateurs -->
      <button
        type="button"
        @click="filterRole = 'OPERATOR'; page = 1; fetchUsers()"
        class="p-3.5 rounded-lg border text-left transition-all cursor-pointer font-mono"
        :class="filterRole === 'OPERATOR' ? 'bg-[#161b22] border-sky-500/50 ring-1 ring-sky-500/30' : 'bg-[#0d1117] border-[#21262d] hover:border-[#30363d]'"
      >
        <div class="text-[10px] text-sky-400 uppercase tracking-wider font-sans font-medium flex items-center justify-between">
          <span>Opérateurs</span>
          <span class="w-2 h-2 rounded-full bg-sky-400 ring-2 ring-sky-400/20"></span>
        </div>
        <div class="text-xl font-bold text-sky-400 mt-1 tabular-nums">{{ stats.operators }}</div>
        <div class="text-[10px] text-[#6e7681] mt-0.5">Rejeux & opérations</div>
      </button>

      <!-- Comptes Actifs -->
      <div class="p-3.5 rounded-lg border text-left font-mono bg-[#0d1117] border-[#21262d]">
        <div class="text-[10px] text-emerald-400 uppercase tracking-wider font-sans font-medium flex items-center justify-between">
          <span>Comptes Actifs</span>
          <span class="w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-emerald-400/20"></span>
        </div>
        <div class="text-xl font-bold text-emerald-400 mt-1 tabular-nums">{{ stats.active }}</div>
        <div class="text-[10px] text-[#6e7681] mt-0.5">Autorisés à se connecter</div>
      </div>
    </div>

    <!-- Barre de Recherche et Filtres Haute Densité -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg p-3 space-y-3 font-mono text-xs">
      <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <!-- Recherche textuelle -->
        <div class="relative flex-1">
          <UIcon name="i-heroicons-magnifying-glass" class="w-4 h-4 text-[#8b949e] absolute left-3 top-2.5" />
          <input
            v-model="searchQuery"
            @input="onSearchInput"
            type="text"
            placeholder="Rechercher par nom complet ou adresse email..."
            class="w-full bg-[#161b22] border border-[#30363d] rounded-md pl-9 pr-8 py-1.5 text-xs text-[#f0f6fc] placeholder-[#6e7681] focus:outline-none focus:border-emerald-500 font-mono"
          />
          <button
            v-if="searchQuery"
            @click="searchQuery = ''; page = 1; fetchUsers()"
            class="absolute right-2.5 top-2.5 text-[#8b949e] hover:text-[#f0f6fc] cursor-pointer"
          >
            <UIcon name="i-heroicons-x-mark" class="w-3.5 h-3.5" />
          </button>
        </div>

        <!-- Segmented track pour rôles -->
        <div class="flex items-center rounded-md bg-[#161b22] border border-[#30363d] p-0.5 shrink-0 self-start sm:self-auto">
          <button
            @click="filterRole = 'ALL'; page = 1; fetchUsers()"
            class="px-2.5 py-1 text-xs font-mono rounded transition cursor-pointer"
            :class="filterRole === 'ALL' ? 'bg-[#21262d] text-[#f0f6fc] font-semibold shadow-xs' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
          >
            Tous ({{ stats.total }})
          </button>
          <button
            @click="filterRole = 'ADMIN'; page = 1; fetchUsers()"
            class="px-2.5 py-1 text-xs font-mono rounded transition cursor-pointer flex items-center gap-1.5"
            :class="filterRole === 'ADMIN' ? 'bg-[#21262d] text-purple-400 font-semibold shadow-xs' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
          >
            <span>ADMIN ({{ stats.admins }})</span>
          </button>
          <button
            @click="filterRole = 'OPERATOR'; page = 1; fetchUsers()"
            class="px-2.5 py-1 text-xs font-mono rounded transition cursor-pointer flex items-center gap-1.5"
            :class="filterRole === 'OPERATOR' ? 'bg-[#21262d] text-sky-400 font-semibold shadow-xs' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
          >
            <span>OPERATOR ({{ stats.operators }})</span>
          </button>
          <button
            @click="filterRole = 'VIEWER'; page = 1; fetchUsers()"
            class="px-2.5 py-1 text-xs font-mono rounded transition cursor-pointer flex items-center gap-1.5"
            :class="filterRole === 'VIEWER' ? 'bg-[#21262d] text-zinc-400 font-semibold shadow-xs' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
          >
            <span>VIEWER ({{ stats.viewers }})</span>
          </button>
        </div>

        <!-- Réinitialiser si filtre actif -->
        <button
          v-if="searchQuery || filterRole !== 'ALL'"
          @click="resetFilters"
          class="text-xs font-mono px-2.5 py-1.5 rounded bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f0f6fc] border border-[#30363d] transition cursor-pointer shrink-0"
        >
          Réinitialiser
        </button>
      </div>
    </div>

    <!-- Tableau des Utilisateurs -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg overflow-hidden font-mono text-xs">
      <div v-if="loading" class="p-12 text-center text-xs text-[#8b949e] font-mono">
        <UIcon name="i-heroicons-arrow-path" class="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-400" />
        Chargement des membres de l'équipe...
      </div>
      <div v-else-if="users.length === 0" class="p-12 text-center text-xs text-[#8b949e]">
        <UIcon name="i-heroicons-users" class="w-8 h-8 text-[#6e7681] mx-auto mb-2" />
        <p class="text-[#f0f6fc] font-semibold">Aucun utilisateur trouvé</p>
        <p class="text-[11px] text-[#6e7681] mt-1">
          {{ searchQuery || filterRole !== 'ALL' ? 'Aucun résultat ne correspond à vos filtres actuels.' : 'Ajoutez un opérateur avec le bouton ci-dessus.' }}
        </p>
        <button
          v-if="searchQuery || filterRole !== 'ALL'"
          @click="resetFilters"
          class="mt-3 text-xs font-mono px-3 py-1 rounded bg-[#161b22] text-[#f0f6fc] border border-[#30363d] hover:bg-[#21262d] cursor-pointer inline-flex items-center gap-1.5"
        >
          <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" />
          <span>Effacer les filtres</span>
        </button>
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-xs font-mono border-collapse">
          <thead>
            <tr class="border-b border-[#21262d] bg-[#090b0e] text-[10px] text-[#6e7681] uppercase tracking-wider">
              <th class="py-2.5 px-3">Statut</th>
              <th class="py-2.5 px-3">Utilisateur</th>
              <th class="py-2.5 px-3">Rôle RBAC</th>
              <th class="py-2.5 px-3">Dernière Connexion</th>
              <th class="py-2.5 px-3">Date de Création</th>
              <th class="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[#21262d]">
            <tr
              v-for="u in users"
              :key="u.id"
              class="hover:bg-[#161b22]/60 transition cursor-pointer group"
              :class="{ 'opacity-60': !u.is_active }"
              @click="openDetails(u)"
            >
              <!-- Statut (Indicateur Passif) -->
              <td class="py-3 px-3 whitespace-nowrap">
                <div
                  class="inline-flex items-center gap-2 text-xs font-sans text-[#c9d1d9] cursor-default select-none"
                  :title="u.is_active ? 'Compte actif et autorisé à opérer' : 'Accès temporairement suspendu par un administrateur'"
                >
                  <span
                    class="w-2 h-2 rounded-full shrink-0"
                    :class="u.is_active ? 'bg-emerald-400 ring-2 ring-emerald-400/20' : 'bg-rose-500 ring-2 ring-rose-500/20'"
                  ></span>
                  <span class="font-medium text-xs">{{ u.is_active ? 'Actif' : 'Désactivé' }}</span>
                </div>
              </td>

              <!-- Nom & Email -->
              <td class="py-2.5 px-3">
                <div class="flex items-center gap-3">
                  <div
                    class="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-mono border shrink-0"
                    :class="getUserAvatarClass(u.role)"
                  >
                    {{ u.name.charAt(0).toUpperCase() }}
                  </div>
                  <div class="min-w-0">
                    <div class="font-semibold text-[#f0f6fc] flex items-center gap-2">
                      <span class="truncate">{{ u.name }}</span>
                      <span v-if="u.id === currentUser?.id" class="text-[9px] uppercase px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-mono shrink-0">
                        Vous
                      </span>
                    </div>
                    <div class="text-[11px] text-[#8b949e] font-mono mt-0.5 truncate">{{ u.email }}</div>
                  </div>
                </div>
              </td>

              <!-- Rôle RBAC -->
              <td class="py-2.5 px-3 whitespace-nowrap">
                <span
                  class="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-medium border select-none cursor-default"
                  :class="getRoleBadgeClass(u.role)"
                >
                  {{ getRoleHumanLabel(u.role) }}
                </span>
              </td>

              <!-- Dernière Connexion -->
              <td class="py-2.5 px-3 text-[#8b949e] text-[11px] tabular-nums whitespace-nowrap">
                {{ u.last_login_at ? formatDate(u.last_login_at) : 'Jamais connecté' }}
              </td>

              <!-- Date de Création -->
              <td class="py-2.5 px-3 text-[#6e7681] text-[11px] tabular-nums whitespace-nowrap">
                {{ formatDate(u.created_at) }}
              </td>

              <!-- Actions Directes -->
              <td class="py-3 px-3 text-right whitespace-nowrap" @click.stop>
                <div class="flex items-center justify-end gap-1.5">
                  <!-- Consulter profil et permissions -->
                  <button
                    type="button"
                    @click="openDetails(u)"
                    class="p-1.5 rounded-md text-[#8b949e] hover:text-[#f0f6fc] bg-[#161b22] hover:bg-[#21262d] border border-[#30363d]/60 hover:border-[#484f58] active:scale-95 shadow-xs transition-all cursor-pointer"
                    title="Consulter la fiche profil et les permissions"
                  >
                    <UIcon name="i-heroicons-eye" class="w-3.5 h-3.5" />
                  </button>

                  <!-- Voir l'audit de cet utilisateur -->
                  <NuxtLink
                    :to="`/audit?userId=${u.id}`"
                    class="p-1.5 rounded-md text-[#8b949e] hover:text-emerald-400 bg-[#161b22] hover:bg-emerald-500/10 border border-[#30363d]/60 hover:border-emerald-500/30 active:scale-95 shadow-xs transition-all cursor-pointer inline-flex items-center justify-center"
                    title="Consulter l'historique d'activités"
                  >
                    <UIcon name="i-heroicons-shield-check" class="w-3.5 h-3.5" />
                  </NuxtLink>

                  <template v-if="currentUser?.role === 'ADMIN'">
                    <!-- Modifier rôle & statut -->
                    <button
                      type="button"
                      @click="openEditModal(u)"
                      class="p-1.5 rounded-md text-[#8b949e] hover:text-[#f0f6fc] bg-[#161b22] hover:bg-[#21262d] border border-[#30363d]/60 hover:border-[#484f58] active:scale-95 shadow-xs transition-all cursor-pointer"
                      title="Modifier le rôle ou suspendre l'accès"
                    >
                      <UIcon name="i-heroicons-pencil-square" class="w-3.5 h-3.5" />
                    </button>

                    <!-- Réinitialiser mot de passe -->
                    <button
                      type="button"
                      @click="openResetPasswordModal(u)"
                      class="p-1.5 rounded-md text-[#8b949e] hover:text-amber-300 bg-[#161b22] hover:bg-amber-500/10 border border-[#30363d]/60 hover:border-amber-500/30 active:scale-95 shadow-xs transition-all cursor-pointer"
                      title="Réinitialiser le mot de passe"
                    >
                      <UIcon name="i-heroicons-key" class="w-3.5 h-3.5" />
                    </button>

                    <!-- Supprimer -->
                    <button
                      v-if="u.id !== currentUser?.id"
                      type="button"
                      @click="promptDelete(u)"
                      class="p-1.5 rounded-md text-[#8b949e] hover:text-rose-400 bg-[#161b22] hover:bg-rose-500/15 border border-[#30363d]/60 hover:border-rose-500/30 active:scale-95 shadow-xs transition-all cursor-pointer"
                      title="Supprimer définitivement l'utilisateur"
                    >
                      <UIcon name="i-heroicons-trash" class="w-3.5 h-3.5" />
                    </button>
                  </template>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pied de Tableau : Pagination Technique -->
      <div class="flex flex-col sm:flex-row items-center justify-between gap-3 px-3.5 py-3 border-t border-[#21262d] bg-[#090b0e] text-xs font-mono text-[#8b949e]">
        <div class="flex items-center gap-2">
          <span>Total : <strong class="text-[#f0f6fc]">{{ total }}</strong> membre(s)</span>
          <span class="text-[#30363d]">•</span>
          <span>Page <strong class="text-[#f0f6fc]">{{ page }}</strong> sur <strong class="text-[#f0f6fc]">{{ totalPages }}</strong></span>
        </div>

        <div class="flex items-center gap-2">
          <button
            @click="prevPage"
            :disabled="page <= 1 || loading"
            class="px-2.5 py-1 rounded bg-[#161b22] hover:bg-[#21262d] text-[#f0f6fc] border border-[#30363d] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer flex items-center gap-1"
          >
            <UIcon name="i-heroicons-chevron-left" class="w-3.5 h-3.5" />
            <span>Précédent</span>
          </button>
          <button
            @click="nextPage"
            :disabled="page >= totalPages || loading"
            class="px-2.5 py-1 rounded bg-[#161b22] hover:bg-[#21262d] text-[#f0f6fc] border border-[#30363d] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer flex items-center gap-1"
          >
            <span>Suivant</span>
            <UIcon name="i-heroicons-chevron-right" class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Création Utilisateur -->
    <UModal v-model="showCreateModal">
      <div class="p-5 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-4 font-mono text-xs">
        <div class="flex items-center justify-between border-b border-[#21262d] pb-3">
          <div class="flex items-center gap-2">
            <div class="w-5 h-5 rounded bg-[#161b22] border border-[#30363d] flex items-center justify-center text-emerald-400">
              <UIcon name="i-heroicons-user-plus" class="w-3 h-3" />
            </div>
            <h3 class="text-xs font-semibold uppercase tracking-wider text-[#f0f6fc]">Créer un Nouvel Opérateur</h3>
          </div>
          <button @click="showCreateModal = false" class="text-[#8b949e] hover:text-[#f0f6fc] p-1 cursor-pointer">
            <UIcon name="i-heroicons-x-mark" class="w-4 h-4" />
          </button>
        </div>

        <form @submit.prevent="handleCreateUser" class="space-y-4 font-mono text-xs">
          <div>
            <label class="block text-[#8b949e] mb-1.5 font-medium">Nom complet de l'opérateur</label>
            <input
              v-model="createForm.name"
              placeholder="ex: Sarah Connor"
              class="w-full bg-[#161b22] border border-[#30363d] rounded-md px-3 py-1.5 text-xs text-[#f0f6fc] placeholder-[#6e7681] focus:outline-none focus:border-emerald-500 font-mono"
              required
            />
          </div>

          <div>
            <label class="block text-[#8b949e] mb-1.5 font-medium">Adresse Email professionnelle</label>
            <input
              v-model="createForm.email"
              type="email"
              placeholder="sarah@eventops.internal"
              class="w-full bg-[#161b22] border border-[#30363d] rounded-md px-3 py-1.5 text-xs text-[#f0f6fc] placeholder-[#6e7681] focus:outline-none focus:border-emerald-500 font-mono"
              required
            />
          </div>

          <div>
            <label class="block text-[#8b949e] mb-1.5 font-medium">Mot de passe temporaire</label>
            <div class="relative">
              <input
                v-model="createForm.password"
                :type="showCreatePassword ? 'text' : 'password'"
                placeholder="Minimum 8 caractères"
                class="w-full bg-[#161b22] border border-[#30363d] rounded-md pl-3 pr-8 py-1.5 text-xs text-[#f0f6fc] placeholder-[#6e7681] focus:outline-none focus:border-emerald-500 font-mono"
                required
              />
              <button
                type="button"
                @click="showCreatePassword = !showCreatePassword"
                class="absolute right-2.5 top-2 text-[#8b949e] hover:text-[#f0f6fc] cursor-pointer"
              >
                <UIcon :name="showCreatePassword ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'" class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div>
            <label class="block text-[#8b949e] mb-1.5 font-medium">Rôle & Privilèges RBAC</label>
            <select
              v-model="createForm.role"
              class="w-full bg-[#161b22] border border-[#30363d] rounded-md p-2 text-xs text-[#f0f6fc] focus:border-emerald-500 focus:outline-none font-mono"
            >
              <option value="OPERATOR">OPERATOR — Gestion des flux, rejeux & planifications</option>
              <option value="VIEWER">VIEWER — Consultation en lecture seule</option>
              <option value="ADMIN">ADMIN — Accès total et gestion de l'équipe</option>
            </select>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-[#21262d]">
            <button
              type="button"
              @click="showCreateModal = false"
              class="text-xs font-mono px-3 py-1.5 rounded bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f0f6fc] border border-[#30363d] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              :disabled="creating"
              class="text-xs font-mono px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            >
              <UIcon v-if="creating" name="i-heroicons-arrow-path" class="w-3.5 h-3.5 animate-spin" />
              <span>Créer l'utilisateur</span>
            </button>
          </div>
        </form>
      </div>
    </UModal>

    <!-- Modal Modification Profil & Rôle -->
    <UModal v-model="showEditModal">
      <div v-if="editingUser" class="p-5 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-4 font-mono text-xs">
        <div class="flex items-center justify-between border-b border-[#21262d] pb-3">
          <div class="flex items-center gap-2">
            <div class="w-5 h-5 rounded bg-[#161b22] border border-[#30363d] flex items-center justify-center text-emerald-400">
              <UIcon name="i-heroicons-pencil-square" class="w-3 h-3" />
            </div>
            <h3 class="text-xs font-semibold uppercase tracking-wider text-[#f0f6fc]">Modifier le Profil Utilisateur</h3>
          </div>
          <button @click="showEditModal = false" class="text-[#8b949e] hover:text-[#f0f6fc] p-1 cursor-pointer">
            <UIcon name="i-heroicons-x-mark" class="w-4 h-4" />
          </button>
        </div>

        <form @submit.prevent="handleUpdateUser" class="space-y-4 font-mono text-xs">
          <div>
            <label class="block text-[#8b949e] mb-1.5 font-medium">Nom complet</label>
            <input
              v-model="editForm.name"
              class="w-full bg-[#161b22] border border-[#30363d] rounded-md px-3 py-1.5 text-xs text-[#f0f6fc] focus:outline-none focus:border-emerald-500 font-mono"
              required
            />
          </div>

          <div>
            <label class="block text-[#8b949e] mb-1.5 font-medium">Adresse Email (Identifiant)</label>
            <input
              :value="editingUser.email"
              disabled
              class="w-full bg-[#090b0e] border border-[#21262d] rounded-md px-3 py-1.5 text-xs text-[#6e7681] font-mono cursor-not-allowed"
            />
          </div>

          <div>
            <label class="block text-[#8b949e] mb-1.5 font-medium">Rôle assigné</label>
            <select
              v-model="editForm.role"
              :disabled="editingUser.id === currentUser?.id"
              class="w-full bg-[#161b22] border border-[#30363d] rounded-md p-2 text-xs text-[#f0f6fc] focus:border-emerald-500 focus:outline-none font-mono disabled:opacity-50"
            >
              <option value="OPERATOR">OPERATOR — Gestion des flux, rejeux & planifications</option>
              <option value="VIEWER">VIEWER — Consultation en lecture seule</option>
              <option value="ADMIN">ADMIN — Accès total et gestion de l'équipe</option>
            </select>
            <p v-if="editingUser.id === currentUser?.id" class="text-[10px] text-amber-400 mt-1 font-sans">
              Protection anti-verrouillage : vous ne pouvez pas modifier votre propre rôle administrateur.
            </p>
          </div>

          <div>
            <label class="block text-[#8b949e] mb-1.5 font-medium">État du compte</label>
            <div class="flex items-center gap-3 bg-[#161b22] p-2.5 rounded-md border border-[#21262d]">
              <label class="flex items-center gap-2 cursor-pointer text-[#f0f6fc]">
                <input
                  type="checkbox"
                  v-model="editForm.isActive"
                  :disabled="editingUser.id === currentUser?.id"
                  class="rounded bg-[#0d1117] border-[#30363d] text-emerald-500 focus:ring-emerald-500/20"
                />
                <span class="text-xs">Compte actif (autorisé à se connecter)</span>
              </label>
            </div>
            <p v-if="editingUser.id === currentUser?.id" class="text-[10px] text-amber-400 mt-1 font-sans">
              Vous ne pouvez pas désactiver votre propre compte administrateur.
            </p>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-[#21262d]">
            <button
              type="button"
              @click="showEditModal = false"
              class="text-xs font-mono px-3 py-1.5 rounded bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f0f6fc] border border-[#30363d] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              :disabled="updating"
              class="text-xs font-mono px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            >
              <UIcon v-if="updating" name="i-heroicons-arrow-path" class="w-3.5 h-3.5 animate-spin" />
              <span>Enregistrer les modifications</span>
            </button>
          </div>
        </form>
      </div>
    </UModal>

    <!-- Modal Réinitialisation Mot de Passe -->
    <UModal v-model="showResetPasswordModal">
      <div v-if="resetPasswordUser" class="p-5 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-4 font-mono text-xs">
        <div class="flex items-center justify-between border-b border-[#21262d] pb-3">
          <div class="flex items-center gap-2">
            <div class="w-5 h-5 rounded bg-[#161b22] border border-[#30363d] flex items-center justify-center text-amber-400">
              <UIcon name="i-heroicons-key" class="w-3 h-3" />
            </div>
            <h3 class="text-xs font-semibold uppercase tracking-wider text-[#f0f6fc]">Réinitialiser le Mot de Passe</h3>
          </div>
          <button @click="showResetPasswordModal = false" class="text-[#8b949e] hover:text-[#f0f6fc] p-1 cursor-pointer">
            <UIcon name="i-heroicons-x-mark" class="w-4 h-4" />
          </button>
        </div>

        <p class="text-xs text-[#8b949e] font-sans">
          Vous définissez un nouveau mot de passe pour <strong class="text-[#f0f6fc]">{{ resetPasswordUser.name }}</strong> ({{ resetPasswordUser.email }}).
        </p>

        <form @submit.prevent="handleResetPassword" class="space-y-4 font-mono text-xs">
          <div>
            <label class="block text-[#8b949e] mb-1.5 font-medium">Nouveau mot de passe</label>
            <div class="relative">
              <input
                v-model="newPassword"
                :type="showNewPassword ? 'text' : 'password'"
                placeholder="Minimum 8 caractères"
                class="w-full bg-[#161b22] border border-[#30363d] rounded-md pl-3 pr-8 py-1.5 text-xs text-[#f0f6fc] placeholder-[#6e7681] focus:outline-none focus:border-emerald-500 font-mono"
                required
              />
              <button
                type="button"
                @click="showNewPassword = !showNewPassword"
                class="absolute right-2.5 top-2 text-[#8b949e] hover:text-[#f0f6fc] cursor-pointer"
              >
                <UIcon :name="showNewPassword ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'" class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-[#21262d]">
            <button
              type="button"
              @click="showResetPasswordModal = false"
              class="text-xs font-mono px-3 py-1.5 rounded bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f0f6fc] border border-[#30363d] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              :disabled="resettingPassword || newPassword.length < 8"
              class="text-xs font-mono px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            >
              <UIcon v-if="resettingPassword" name="i-heroicons-arrow-path" class="w-3.5 h-3.5 animate-spin" />
              <span>Mettre à jour le mot de passe</span>
            </button>
          </div>
        </form>
      </div>
    </UModal>

    <!-- Modal d'Inspection Fiche Profil & Permissions -->
    <UModal v-model="showDetailsModal" :ui="{ width: 'max-w-3xl' }">
      <div v-if="selectedUser" class="p-5 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-4 font-mono text-xs">
        <div class="flex items-start justify-between border-b border-[#21262d] pb-4">
          <div class="flex items-center gap-3">
            <div
              class="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold font-mono border"
              :class="getUserAvatarClass(selectedUser.role)"
            >
              {{ selectedUser.name.charAt(0).toUpperCase() }}
            </div>
            <div>
              <div class="flex items-center gap-2">
                <h3 class="text-sm font-bold text-[#f0f6fc]">{{ selectedUser.name }}</h3>
                <span v-if="selectedUser.id === currentUser?.id" class="text-[9px] uppercase px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-mono">
                  Vous
                </span>
                <span
                  class="text-[10px] font-mono px-2 py-0.2 rounded font-semibold border"
                  :class="selectedUser.is_active ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-rose-500/10 text-rose-400 border-rose-500/30'"
                >
                  {{ selectedUser.is_active ? 'ACTIF' : 'DÉSACTIVÉ' }}
                </span>
              </div>
              <div class="text-xs font-mono text-[#8b949e] mt-0.5">{{ selectedUser.email }}</div>
            </div>
          </div>

          <button @click="showDetailsModal = false" class="text-[#8b949e] hover:text-[#f0f6fc] p-1 cursor-pointer">
            <UIcon name="i-heroicons-x-mark" class="w-4 h-4" />
          </button>
        </div>

        <div class="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div class="p-3 bg-[#161b22] rounded-md border border-[#21262d] min-w-0">
            <span class="text-[#8b949e] block text-[11px]">Rôle assigné :</span>
            <span class="font-mono font-bold text-xs mt-1 block truncate" :class="getRoleTextClass(selectedUser.role)">
              {{ selectedUser.role }}
            </span>
          </div>

          <div class="p-3 bg-[#161b22] rounded-md border border-[#21262d] min-w-0">
            <span class="text-[#8b949e] block text-[11px]">Dernière connexion :</span>
            <span class="font-mono text-[#f0f6fc] text-xs mt-1 block truncate">
              {{ selectedUser.last_login_at ? formatDate(selectedUser.last_login_at) : 'Jamais connecté' }}
            </span>
          </div>

          <div class="p-3 bg-[#161b22] rounded-md border border-[#21262d] min-w-0">
            <span class="text-[#8b949e] block text-[11px]">Date de création :</span>
            <span class="font-mono text-[#f0f6fc] text-xs mt-1 block truncate">{{ formatDate(selectedUser.created_at) }}</span>
          </div>

          <div class="p-3 bg-[#161b22] rounded-md border border-[#21262d] min-w-0">
            <span class="text-[#8b949e] block text-[11px]">Identifiant UUID :</span>
            <div class="flex items-center gap-1.5 mt-1">
              <span class="font-mono text-[#f0f6fc] text-xs truncate">{{ selectedUser.id.slice(0, 8) }}...</span>
              <UIcon
                name="i-heroicons-clipboard-document"
                class="w-3.5 h-3.5 text-[#8b949e] hover:text-[#f0f6fc] cursor-pointer transition shrink-0"
                title="Copier l'UUID"
                @click="copyText(selectedUser.id, 'UUID copié !')"
              />
            </div>
          </div>
        </div>

        <!-- Section Permissions du Rôle -->
        <div class="p-3.5 bg-[#161b22] rounded-md border border-[#21262d] space-y-2">
          <div class="text-xs font-semibold text-[#f0f6fc] flex items-center gap-2">
            <UIcon name="i-heroicons-shield-check" class="w-4 h-4 text-emerald-400" />
            <span>Périmètre d'action du rôle {{ selectedUser.role }}</span>
          </div>
          <p class="text-xs text-[#8b949e] font-sans">
            {{ getRoleDescription(selectedUser.role) }}
          </p>
          <div class="space-y-1 pt-1 text-xs">
            <div class="flex items-center gap-2">
              <UIcon :name="hasUserMgmt(selectedUser.role) ? 'i-heroicons-check-circle' : 'i-heroicons-x-circle'" :class="hasUserMgmt(selectedUser.role) ? 'text-emerald-400' : 'text-[#6e7681]'" class="w-4 h-4 shrink-0" />
              <span>Gestion de l'équipe (création, modification et suppression des membres)</span>
            </div>
            <div class="flex items-center gap-2">
              <UIcon :name="hasOpsMgmt(selectedUser.role) ? 'i-heroicons-check-circle' : 'i-heroicons-x-circle'" :class="hasOpsMgmt(selectedUser.role) ? 'text-emerald-400' : 'text-[#6e7681]'" class="w-4 h-4 shrink-0" />
              <span>Gestion des destinations, coupes-circuits, clés d'API et cron webhooks</span>
            </div>
            <div class="flex items-center gap-2">
              <UIcon :name="hasReplay(selectedUser.role) ? 'i-heroicons-check-circle' : 'i-heroicons-x-circle'" :class="hasReplay(selectedUser.role) ? 'text-emerald-400' : 'text-[#6e7681]'" class="w-4 h-4 shrink-0" />
              <span>Rejeu des événements en échec et vidage de la Dead-Letter Queue (DLQ)</span>
            </div>
          </div>
        </div>

        <div class="p-3 bg-[#090b0e] border border-[#21262d] rounded-md flex items-center justify-between text-xs">
          <div class="text-[#8b949e]">
            Voir l'ensemble des actions consignées pour cet utilisateur :
          </div>
          <NuxtLink
            :to="`/audit?userId=${selectedUser.id}`"
            class="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5 transition shrink-0"
          >
            <span>Ouvrir l'audit</span>
            <UIcon name="i-heroicons-arrow-right" class="w-3.5 h-3.5 shrink-0" />
          </NuxtLink>
        </div>

        <!-- Pied de Modal : Actions -->
        <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-[#21262d]">
          <div v-if="currentUser?.role === 'ADMIN'" class="flex items-center gap-2">
            <button
              type="button"
              class="px-3 py-1.5 rounded bg-[#161b22] hover:bg-[#21262d] text-[#f0f6fc] border border-[#30363d] cursor-pointer text-xs font-mono flex items-center gap-1.5"
              @click="openEditFromDetails"
            >
              <UIcon name="i-heroicons-pencil-square" class="w-3.5 h-3.5" />
              <span>Modifier profil</span>
            </button>
            <button
              type="button"
              class="px-3 py-1.5 rounded bg-[#161b22] hover:bg-[#21262d] text-amber-300 border border-[#30363d] cursor-pointer text-xs font-mono flex items-center gap-1.5"
              @click="openResetPasswordFromDetails"
            >
              <UIcon name="i-heroicons-key" class="w-3.5 h-3.5" />
              <span>Réinitialiser mot de passe</span>
            </button>
          </div>
          <div v-else></div>

          <button
            type="button"
            class="px-3 py-1.5 rounded bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f0f6fc] border border-[#30363d] cursor-pointer"
            @click="showDetailsModal = false"
          >
            Fermer
          </button>
        </div>
      </div>
    </UModal>

    <!-- Modal Confirmation Suppression -->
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
const { apiFetch } = useApi();
const { user: currentUser } = useAuth();
const toast = useToast();

const users = ref<any[]>([]);
const loading = ref(false);
const total = ref(0);
const page = ref(1);
const limit = ref(15);
const searchQuery = ref('');
const filterRole = ref<'ALL' | 'ADMIN' | 'OPERATOR' | 'VIEWER'>('ALL');

const stats = reactive({
  total: 0,
  admins: 0,
  operators: 0,
  viewers: 0,
  active: 0,
  inactive: 0,
});

const showCreateModal = ref(false);
const showEditModal = ref(false);
const showResetPasswordModal = ref(false);
const showDetailsModal = ref(false);
const showDeleteConfirm = ref(false);

const selectedUser = ref<any>(null);
const editingUser = ref<any>(null);
const resetPasswordUser = ref<any>(null);
const userToDelete = ref<any>(null);

const creating = ref(false);
const updating = ref(false);
const resettingPassword = ref(false);
const isDeleting = ref(false);

const showCreatePassword = ref(false);
const showNewPassword = ref(false);
const newPassword = ref('');

const createForm = reactive({
  name: '',
  email: '',
  password: '',
  role: 'OPERATOR',
});

const editForm = reactive({
  name: '',
  role: 'OPERATOR',
  isActive: true,
});

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / limit.value)));

const prevPage = () => {
  if (page.value > 1) {
    page.value--;
    fetchUsers();
  }
};

const nextPage = () => {
  if (page.value < totalPages.value) {
    page.value++;
    fetchUsers();
  }
};

let searchTimer: any = null;
const onSearchInput = () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    page.value = 1;
    fetchUsers();
  }, 250);
};

const resetFilters = () => {
  searchQuery.value = '';
  filterRole.value = 'ALL';
  page.value = 1;
  fetchUsers();
};

const fetchUsers = async () => {
  try {
    loading.value = true;
    const offset = (page.value - 1) * limit.value;
    const params = new URLSearchParams({
      limit: String(limit.value),
      offset: String(offset),
    });

    if (searchQuery.value.trim()) {
      params.append('search', searchQuery.value.trim());
    }

    if (filterRole.value !== 'ALL') {
      params.append('role', filterRole.value);
    }

    const res = await apiFetch<any>(`/api/v1/users?${params.toString()}`);
    users.value = res.users || [];
    total.value = res.total ?? 0;

    if (res.stats) {
      stats.total = res.stats.total ?? 0;
      stats.admins = res.stats.admins ?? 0;
      stats.operators = res.stats.operators ?? 0;
      stats.viewers = res.stats.viewers ?? 0;
      stats.active = res.stats.active ?? 0;
      stats.inactive = res.stats.inactive ?? 0;
    }
  } catch (err) {
    console.error('Erreur chargement utilisateurs :', err);
    toast.add({ title: 'Erreur', description: 'Impossible de charger la liste des utilisateurs.', color: 'red' });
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
    creating.value = true;
    await apiFetch('/api/v1/users', {
      method: 'POST',
      body: {
        name: createForm.name,
        email: createForm.email,
        password: createForm.password,
        role: createForm.role,
      },
    });

    toast.add({
      title: 'Opérateur créé avec succès',
      description: `${createForm.name} peut désormais se connecter avec ses identifiants.`,
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });

    showCreateModal.value = false;
    await fetchUsers();
  } catch (err: any) {
    toast.add({
      title: 'Erreur lors de la création',
      description: err?.data?.error?.message || 'Impossible de créer le compte.',
      color: 'red',
    });
  } finally {
    creating.value = false;
  }
};

const openEditModal = (u: any) => {
  editingUser.value = u;
  editForm.name = u.name;
  editForm.role = u.role;
  editForm.isActive = u.is_active;
  showEditModal.value = true;
};

const openEditFromDetails = () => {
  if (!selectedUser.value) return;
  showDetailsModal.value = false;
  openEditModal(selectedUser.value);
};

const handleUpdateUser = async () => {
  if (!editingUser.value) return;
  try {
    updating.value = true;
    await apiFetch(`/api/v1/users/${editingUser.value.id}`, {
      method: 'PUT',
      body: {
        name: editForm.name,
        role: editForm.role,
        is_active: editForm.isActive,
      },
    });

    toast.add({
      title: 'Profil mis à jour',
      description: `Les informations de ${editForm.name} ont été enregistrées.`,
      color: 'emerald',
    });

    showEditModal.value = false;
    await fetchUsers();
    if (selectedUser.value?.id === editingUser.value.id) {
      const updated = users.value.find((u) => u.id === editingUser.value.id);
      if (updated) selectedUser.value = { ...updated };
    }
  } catch (err: any) {
    toast.add({
      title: 'Erreur de modification',
      description: err?.data?.error?.message || 'Action impossible.',
      color: 'red',
    });
  } finally {
    updating.value = false;
  }
};

const openResetPasswordModal = (u: any) => {
  resetPasswordUser.value = u;
  newPassword.value = '';
  showNewPassword.value = false;
  showResetPasswordModal.value = true;
};

const openResetPasswordFromDetails = () => {
  if (!selectedUser.value) return;
  showDetailsModal.value = false;
  openResetPasswordModal(selectedUser.value);
};

const handleResetPassword = async () => {
  if (!resetPasswordUser.value) return;
  try {
    resettingPassword.value = true;
    await apiFetch(`/api/v1/users/${resetPasswordUser.value.id}/reset-password`, {
      method: 'POST',
      body: { newPassword: newPassword.value },
    });

    toast.add({
      title: 'Mot de passe réinitialisé',
      description: `Le mot de passe de ${resetPasswordUser.value.name} a été mis à jour.`,
      color: 'emerald',
    });

    showResetPasswordModal.value = false;
  } catch (err: any) {
    toast.add({
      title: 'Erreur de réinitialisation',
      description: err?.data?.error?.message || 'Action impossible.',
      color: 'red',
    });
  } finally {
    resettingPassword.value = false;
  }
};

const promptDelete = (u: any) => {
  userToDelete.value = u;
  showDeleteConfirm.value = true;
};

const confirmDelete = async () => {
  if (!userToDelete.value) return;
  try {
    isDeleting.value = true;
    await apiFetch(`/api/v1/users/${userToDelete.value.id}`, { method: 'DELETE' });
    toast.add({ title: 'Utilisateur supprimé', color: 'emerald' });
    showDeleteConfirm.value = false;
    userToDelete.value = null;
    await fetchUsers();
  } catch (err: any) {
    toast.add({
      title: 'Erreur de suppression',
      description: err?.data?.error?.message || 'Action impossible.',
      color: 'red',
    });
  } finally {
    isDeleting.value = false;
  }
};

const openDetails = (u: any) => {
  selectedUser.value = { ...u };
  showDetailsModal.value = true;
};

const getRoleHumanLabel = (role: string) => {
  if (role === 'ADMIN') return 'ADMINISTRATEUR';
  if (role === 'OPERATOR') return 'OPÉRATEUR';
  return 'OBSERVATEUR (VIEWER)';
};

const getRoleBadgeClass = (role: string) => {
  if (role === 'ADMIN') return 'bg-purple-500/10 text-purple-400 border-purple-500/30';
  if (role === 'OPERATOR') return 'bg-sky-500/10 text-sky-400 border-sky-500/30';
  return 'bg-zinc-800 text-zinc-300 border-zinc-700';
};

const getRoleTextClass = (role: string) => {
  if (role === 'ADMIN') return 'text-purple-400';
  if (role === 'OPERATOR') return 'text-sky-400';
  return 'text-zinc-400';
};

const getUserAvatarClass = (role: string) => {
  if (role === 'ADMIN') return 'bg-purple-950 text-purple-300 border-purple-700';
  if (role === 'OPERATOR') return 'bg-sky-950 text-sky-300 border-sky-700';
  return 'bg-zinc-900 text-zinc-300 border-zinc-700';
};

const getRoleDescription = (role: string) => {
  if (role === 'ADMIN') return "Contrôle total sur l'ensemble de l'infrastructure, gestion des membres, des clés et des configurations critiques.";
  if (role === 'OPERATOR') return "Gestion quotidienne des événements, déclenchement des rejeux DLQ, création de destinations et tâches cron.";
  return "Accès en lecture seule sur l'ensemble des journaux, métriques et pistes d'audit, sans droit de mutation.";
};

const hasUserMgmt = (role: string) => role === 'ADMIN';
const hasOpsMgmt = (role: string) => role === 'ADMIN' || role === 'OPERATOR';
const hasReplay = (role: string) => role === 'ADMIN' || role === 'OPERATOR';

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
  fetchUsers();
});
</script>
