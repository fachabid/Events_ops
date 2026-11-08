<template>
  <div class="space-y-5">
    <!-- En-tête -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#21262d]">
      <div>
        <div class="flex items-center gap-2.5">
          <h1 class="text-base font-semibold text-[#f0f6fc] tracking-tight">
            Clés d'API M2M
          </h1>
          <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-semibold">
            API KEYS
          </span>
        </div>
        <p class="text-xs text-[#8b949e] mt-1 font-sans">
          Authentification Machine-to-Machine pour l'ingestion d'événements et de webhooks (Header <code class="text-emerald-400 font-mono text-[11px]">X-API-Key</code>).
        </p>
      </div>

      <div class="flex items-center gap-2">
        <button
          @click="fetchKeys"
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
          <span>Générer une clé</span>
        </button>
      </div>
    </div>

    <!-- Cartes Métriques Interactives (Filtres Rapides 1-Clic) -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <!-- Total Clés -->
      <button
        type="button"
        @click="statusFilter = 'ALL'; page = 1; fetchKeys()"
        class="p-3.5 rounded-lg border text-left transition-all cursor-pointer font-mono"
        :class="statusFilter === 'ALL' ? 'bg-[#161b22] border-emerald-500/50 ring-1 ring-emerald-500/30' : 'bg-[#0d1117] border-[#21262d] hover:border-[#30363d]'"
      >
        <div class="text-[11px] text-[#8b949e] font-sans font-medium flex items-center justify-between">
          <span>Total Clés d'API M2M</span>
          <UIcon name="i-heroicons-key" class="w-4 h-4 text-[#8b949e]" />
        </div>
        <div class="text-xl font-bold text-[#f0f6fc] mt-1 tabular-nums">{{ stats.total }}</div>
        <div class="text-[10px] text-[#6e7681] mt-0.5">Identifiants d'ingestion émis</div>
      </button>

      <!-- Clés Actives -->
      <button
        type="button"
        @click="statusFilter = 'ACTIVE'; page = 1; fetchKeys()"
        class="p-3.5 rounded-lg border text-left transition-all cursor-pointer font-mono"
        :class="statusFilter === 'ACTIVE' ? 'bg-[#161b22] border-emerald-500/50 ring-1 ring-emerald-500/30' : 'bg-[#0d1117] border-[#21262d] hover:border-[#30363d]'"
      >
        <div class="text-[11px] text-[#8b949e] font-sans font-medium flex items-center justify-between">
          <span>Clés Actives</span>
          <span class="w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-emerald-400/20"></span>
        </div>
        <div class="text-xl font-bold text-emerald-400 mt-1 tabular-nums">{{ stats.active }}</div>
        <div class="text-[10px] text-[#6e7681] mt-0.5">Autorisées à ingérer des flux</div>
      </button>

      <!-- Clés Révoquées -->
      <button
        type="button"
        @click="statusFilter = 'REVOKED'; page = 1; fetchKeys()"
        class="p-3.5 rounded-lg border text-left transition-all cursor-pointer font-mono"
        :class="statusFilter === 'REVOKED' ? 'bg-[#161b22] border-rose-500/50 ring-1 ring-rose-500/30' : 'bg-[#0d1117] border-[#21262d] hover:border-[#30363d]'"
      >
        <div class="text-[11px] text-[#8b949e] font-sans font-medium flex items-center justify-between">
          <span>Clés Révoquées</span>
          <span class="w-2 h-2 rounded-full bg-rose-500 ring-2 ring-rose-500/20"></span>
        </div>
        <div class="text-xl font-bold text-rose-400 mt-1 tabular-nums">{{ stats.revoked }}</div>
        <div class="text-[10px] text-[#6e7681] mt-0.5">Accès coupé (rejet HTTP 401)</div>
      </button>
    </div>

    <!-- Barre de Recherche et Filtres Haute Densité -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg p-3 space-y-3 font-mono text-xs">
      <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <!-- Champ de recherche textuelle -->
        <div class="relative flex-1">
          <UIcon name="i-heroicons-magnifying-glass" class="w-4 h-4 text-[#8b949e] absolute left-3 top-2.5" />
          <input
            v-model="searchQuery"
            @input="onSearchInput"
            type="text"
            placeholder="Rechercher par nom de service, usage ou préfixe (ev_live_...)..."
            class="w-full bg-[#161b22] border border-[#30363d] rounded-md pl-9 pr-8 py-1.5 text-xs text-[#f0f6fc] placeholder-[#6e7681] focus:outline-none focus:border-emerald-500 font-mono"
          />
          <button
            v-if="searchQuery"
            @click="searchQuery = ''; page = 1; fetchKeys()"
            class="absolute right-2.5 top-2.5 text-[#8b949e] hover:text-[#f0f6fc] cursor-pointer"
          >
            <UIcon name="i-heroicons-x-mark" class="w-3.5 h-3.5" />
          </button>
        </div>

        <!-- Boutons de statut (Segmented Track) -->
        <div class="flex items-center rounded-md bg-[#161b22] border border-[#30363d] p-0.5 shrink-0 self-start sm:self-auto">
          <button
            @click="statusFilter = 'ALL'; page = 1; fetchKeys()"
            class="px-2.5 py-1 text-xs font-mono rounded transition cursor-pointer"
            :class="statusFilter === 'ALL' ? 'bg-[#21262d] text-[#f0f6fc] font-semibold shadow-xs' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
          >
            Toutes ({{ stats.total }})
          </button>
          <button
            @click="statusFilter = 'ACTIVE'; page = 1; fetchKeys()"
            class="px-2.5 py-1 text-xs font-mono rounded transition cursor-pointer flex items-center gap-1.5"
            :class="statusFilter === 'ACTIVE' ? 'bg-[#21262d] text-emerald-400 font-semibold shadow-xs' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
          >
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            <span>Actives ({{ stats.active }})</span>
          </button>
          <button
            @click="statusFilter = 'REVOKED'; page = 1; fetchKeys()"
            class="px-2.5 py-1 text-xs font-mono rounded transition cursor-pointer flex items-center gap-1.5"
            :class="statusFilter === 'REVOKED' ? 'bg-[#21262d] text-rose-400 font-semibold shadow-xs' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
          >
            <span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
            <span>Révoquées ({{ stats.revoked }})</span>
          </button>
        </div>

        <!-- Bouton réinitialiser si filtre actif -->
        <button
          v-if="searchQuery || statusFilter !== 'ALL'"
          @click="resetFilters"
          class="text-xs font-mono px-2.5 py-1.5 rounded bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f0f6fc] border border-[#30363d] transition cursor-pointer shrink-0"
        >
          Réinitialiser
        </button>
      </div>
    </div>

    <!-- Tableau des Clés d'API -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg overflow-hidden font-mono text-xs">
      <div v-if="loading" class="p-12 text-center text-xs text-[#8b949e] font-mono">
        <UIcon name="i-heroicons-arrow-path" class="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-400" />
        Chargement des clés d'accès...
      </div>
      <div v-else-if="apiKeys.length === 0" class="p-12 text-center text-xs text-[#8b949e]">
        <UIcon name="i-heroicons-key" class="w-8 h-8 text-[#6e7681] mx-auto mb-2" />
        <p class="text-[#f0f6fc] font-semibold">Aucune clé d'API trouvée</p>
        <p class="text-[11px] text-[#6e7681] mt-1">
          {{ searchQuery || statusFilter !== 'ALL' ? 'Aucun résultat ne correspond à vos filtres actuels.' : 'Générez votre première clé d\'API avec le bouton ci-dessus pour alimenter vos webhooks.' }}
        </p>
        <button
          v-if="searchQuery || statusFilter !== 'ALL'"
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
              <th class="py-2.5 px-3">Nom du Service</th>
              <th class="py-2.5 px-3">Préfixe Identifiant</th>
              <th class="py-2.5 px-3">Permissions</th>
              <th class="py-2.5 px-3">Dernière Utilisation</th>
              <th class="py-2.5 px-3">Date de Création</th>
              <th class="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[#21262d]">
            <tr
              v-for="k in apiKeys"
              :key="k.id"
              class="hover:bg-[#161b22]/60 transition cursor-pointer group"
              :class="{ 'opacity-60': !k.is_active }"
              @click="openDetails(k)"
            >
              <!-- Statut (Indicateur Passif - Aucune confusion avec un bouton) -->
              <td class="py-3 px-3 whitespace-nowrap">
                <div
                  class="inline-flex items-center gap-2 text-xs font-sans text-[#c9d1d9] cursor-default select-none"
                  :title="k.is_active ? 'Clé opérationnelle pour l\'ingestion de webhooks' : 'Clé révoquée : tout appel entrant sera rejeté avec une erreur 401'"
                >
                  <span
                    class="w-2 h-2 rounded-full shrink-0"
                    :class="k.is_active ? 'bg-emerald-400 ring-2 ring-emerald-400/20' : 'bg-rose-500 ring-2 ring-rose-500/20'"
                  ></span>
                  <span class="font-medium text-xs">{{ k.is_active ? 'Actif' : 'Révoqué' }}</span>
                </div>
              </td>

              <!-- Nom du Service -->
              <td class="py-2.5 px-3 font-semibold text-[#f0f6fc]">
                <div class="text-xs font-semibold">{{ k.name }}</div>
                <div class="text-[10px] text-[#6e7681] mt-0.5 font-mono">ID: {{ k.id.slice(0, 8) }}...</div>
              </td>

              <!-- Préfixe Identifiant -->
              <td class="py-2.5 px-3 whitespace-nowrap">
                <span class="font-mono text-emerald-400 font-semibold bg-[#161b22] px-2 py-0.5 rounded border border-[#21262d] text-xs">
                  {{ k.key_prefix }}...
                </span>
              </td>

              <!-- Permissions -->
              <td class="py-2.5 px-3">
                <div class="flex flex-wrap gap-1">
                  <span
                    v-for="perm in formatPermissions(k.permissions)"
                    :key="perm"
                    class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#161b22] text-[#8b949e] border border-[#30363d]"
                  >
                    {{ perm }}
                  </span>
                </div>
              </td>

              <!-- Dernière Utilisation -->
              <td class="py-2.5 px-3 text-[#8b949e] text-[11px] tabular-nums whitespace-nowrap">
                {{ k.last_used_at ? formatDate(k.last_used_at) : 'Jamais' }}
              </td>

              <!-- Date de Création -->
              <td class="py-2.5 px-3 text-[#6e7681] text-[11px] tabular-nums whitespace-nowrap">
                {{ formatDate(k.created_at) }}
              </td>

              <!-- Actions Directes -->
              <td class="py-3 px-3 text-right whitespace-nowrap" @click.stop>
                <div class="flex items-center justify-end gap-1.5">
                  <!-- Voir les détails & snippets -->
                  <button
                    type="button"
                    @click="openDetails(k)"
                    class="p-1.5 rounded-md text-[#8b949e] hover:text-[#f0f6fc] bg-[#161b22] hover:bg-[#21262d] border border-[#30363d]/60 hover:border-[#484f58] active:scale-95 shadow-xs transition-all cursor-pointer"
                    title="Voir les détails et snippets d'intégration"
                  >
                    <UIcon name="i-heroicons-eye" class="w-3.5 h-3.5" />
                  </button>

                  <!-- Clé Active : Révoquer -->
                  <button
                    v-if="canOperate && k.is_active"
                    type="button"
                    @click="promptRevoke(k)"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-mono font-medium text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 active:scale-95 border border-amber-500/30 shadow-xs transition-all cursor-pointer"
                    title="Révoquer cette clé (désactivation immédiate)"
                  >
                    <UIcon name="i-heroicons-no-symbol" class="w-3.5 h-3.5" />
                    <span>Révoquer</span>
                  </button>

                  <!-- Clé Révoquée : Réactiver -->
                  <button
                    v-if="canOperate && !k.is_active"
                    type="button"
                    @click="handleReactivate(k)"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-mono font-semibold text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 active:scale-95 border border-emerald-500/30 shadow-xs transition-all cursor-pointer"
                    title="Réactiver cette clé d'API"
                  >
                    <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" />
                    <span>Réactiver</span>
                  </button>

                  <!-- Clé Révoquée : Supprimer Définitivement (Admin uniquement) -->
                  <button
                    v-if="isAdmin && !k.is_active"
                    type="button"
                    @click="promptPermanentDelete(k)"
                    class="p-1.5 rounded-md text-[#8b949e] hover:text-rose-400 bg-[#161b22] hover:bg-rose-500/15 border border-[#30363d]/60 hover:border-rose-500/30 active:scale-95 shadow-xs transition-all cursor-pointer"
                    title="Supprimer définitivement de la base"
                  >
                    <UIcon name="i-heroicons-trash" class="w-3.5 h-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pied de Tableau : Pagination Technique -->
      <div class="flex flex-col sm:flex-row items-center justify-between gap-3 px-3.5 py-3 border-t border-[#21262d] bg-[#090b0e] text-xs font-mono text-[#8b949e]">
        <div class="flex items-center gap-2">
          <span>Total : <strong class="text-[#f0f6fc]">{{ total }}</strong> clé(s) M2M</span>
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

    <!-- Modal Création de Clé d'API -->
    <UModal v-model="showCreateModal" :prevent-close="creating || !!createdRawKey">
      <div class="p-5 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-4 font-mono text-xs">
        <div class="flex items-center justify-between border-b border-[#21262d] pb-3">
          <div class="flex items-center gap-2">
            <div class="w-5 h-5 rounded bg-[#161b22] border border-[#30363d] flex items-center justify-center text-emerald-400">
              <UIcon name="i-heroicons-key" class="w-3 h-3" />
            </div>
            <h3 class="text-xs font-semibold uppercase tracking-wider text-[#f0f6fc]">
              {{ createdRawKey ? 'Clé d\'API Générée avec Succès' : 'Générer une Nouvelle Clé d\'API M2M' }}
            </h3>
          </div>
          <button
            v-if="!creating"
            @click="closeModal"
            class="text-[#8b949e] hover:text-[#f0f6fc] p-1 cursor-pointer"
          >
            <UIcon name="i-heroicons-x-mark" class="w-4 h-4" />
          </button>
        </div>

        <!-- Étape 1 : Formulaire de saisie -->
        <form v-if="!createdRawKey" @submit.prevent="handleCreateKey" class="space-y-4 font-mono text-xs">
          <div>
            <label class="block text-[#8b949e] mb-1.5 font-medium">
              Nom de la clé (Usage / Microservice appelant) <span class="text-rose-400">*</span>
            </label>
            <input
              v-model="keyName"
              placeholder="ex: Microservice Paiement Checkout, CLI Développeur"
              class="w-full bg-[#161b22] border border-[#30363d] rounded-md px-3 py-1.5 text-xs text-[#f0f6fc] placeholder-[#6e7681] focus:outline-none focus:border-emerald-500 font-mono"
              required
              autofocus
              :disabled="creating"
            />
          </div>

          <div>
            <label class="block text-[#8b949e] mb-1.5 font-medium">Droits d'accès (Permissions)</label>
            <div class="space-y-2 bg-[#161b22] p-3 rounded-md border border-[#21262d]">
              <label class="flex items-center gap-2 cursor-pointer text-[#f0f6fc]">
                <input
                  type="checkbox"
                  v-model="permEventsWrite"
                  class="rounded bg-[#0d1117] border-[#30363d] text-emerald-500 focus:ring-emerald-500/20"
                />
                <span class="font-mono text-emerald-400">events:write</span>
                <span class="text-[#8b949e] text-[11px]">— Ingestion asynchrone de webhooks HTTP</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer text-[#f0f6fc]">
                <input
                  type="checkbox"
                  v-model="permEventsRead"
                  class="rounded bg-[#0d1117] border-[#30363d] text-emerald-500 focus:ring-emerald-500/20"
                />
                <span class="font-mono text-emerald-400">events:read</span>
                <span class="text-[#8b949e] text-[11px]">— Consultation des statuts et métriques</span>
              </label>
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-[#21262d]">
            <button
              type="button"
              :disabled="creating"
              @click="closeModal"
              class="text-xs font-mono px-3 py-1.5 rounded bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f0f6fc] border border-[#30363d] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              :disabled="creating || !keyName.trim()"
              class="text-xs font-mono px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            >
              <UIcon v-if="creating" name="i-heroicons-arrow-path" class="w-3.5 h-3.5 animate-spin" />
              <span>Générer la clé</span>
            </button>
          </div>
        </form>

        <!-- Étape 2 : Révélation sécurisée unique avec bouton Copier -->
        <div v-else class="space-y-4 font-mono text-xs">
          <div class="p-3 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-start gap-2.5">
            <UIcon name="i-heroicons-shield-exclamation" class="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div class="text-[11px] leading-relaxed">
              <strong>Conservez cette clé secrète maintenant :</strong> Pour des impératifs stricts de sécurité, cette clé en clair ne sera plus <strong>JAMAIS</strong> accessible une fois cette boîte fermée. En cas de perte, il faudra la révoquer et en émettre une nouvelle.
            </div>
          </div>

          <div class="space-y-1.5">
            <label class="block text-[#8b949e] text-xs font-medium">Clé secrète d'ingestion (Header X-API-Key) :</label>
            <div class="p-3 bg-[#090b0e] border border-[#21262d] rounded-md flex items-center justify-between gap-3">
              <code class="text-xs font-mono text-emerald-400 select-all break-all tracking-wide font-semibold">
                {{ createdRawKey }}
              </code>
              <button
                type="button"
                class="px-2.5 py-1 rounded bg-[#161b22] hover:bg-[#21262d] text-[#f0f6fc] border border-[#30363d] text-xs font-mono shrink-0 flex items-center gap-1 transition cursor-pointer"
                @click="copyKey"
              >
                <UIcon :name="copied ? 'i-heroicons-check' : 'i-heroicons-clipboard-document'" class="w-3.5 h-3.5 text-emerald-400" />
                <span>{{ copied ? 'Copié !' : 'Copier' }}</span>
              </button>
            </div>
          </div>

          <div class="space-y-1.5 pt-1">
            <div class="flex items-center justify-between">
              <label class="block text-[#8b949e] text-xs font-medium">Commande d'ingestion cURL prête à l'emploi :</label>
              <button
                type="button"
                class="text-[10px] text-emerald-400 hover:underline font-mono cursor-pointer"
                @click="copyCreatedCurlSnippet"
              >
                COPIER CURL
              </button>
            </div>
            <pre class="p-3 bg-[#090b0e] border border-[#21262d] rounded-md text-[11px] font-mono text-emerald-400 overflow-x-auto select-all leading-relaxed">curl -X POST http://localhost:3000/api/v1/events \
  -H "X-API-Key: {{ createdRawKey }}" \
  -H "Content-Type: application/json" \
  -d '{
    "endpoint_id": "&lt;ID_DESTINATION&gt;",
    "event_type": "user.signup",
    "payload": { "user_id": 42, "email": "dev@example.com" }
  }'</pre>
          </div>

          <div class="flex justify-end pt-3 border-t border-[#21262d]">
            <button
              type="button"
              class="text-xs font-mono px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition cursor-pointer shadow-xs"
              @click="closeModal"
            >
              J'ai bien sauvegardé cette clé
            </button>
          </div>
        </div>
      </div>
    </UModal>

    <!-- Modal d'Inspection Approfondie de la Clé d'API -->
    <UModal v-model="showDetailsModal" :ui="{ width: 'max-w-3xl' }">
      <div v-if="selectedApiKey" class="p-5 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-4 font-mono text-xs">
        <!-- En-tête Modal -->
        <div class="flex items-start justify-between border-b border-[#21262d] pb-4">
          <div>
            <div class="flex items-center gap-3">
              <h3 class="text-sm font-bold text-[#f0f6fc]">{{ selectedApiKey.name }}</h3>
              <span
                class="text-[10px] font-mono px-2 py-0.5 rounded font-semibold border"
                :class="selectedApiKey.is_active ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-rose-500/10 text-rose-400 border-rose-500/30'"
              >
                {{ selectedApiKey.is_active ? 'ACTIF' : 'RÉVOQUÉ' }}
              </span>
            </div>
            <div class="text-xs font-mono text-[#8b949e] mt-1.5 flex items-center gap-2">
              <span>ID : {{ selectedApiKey.id }}</span>
              <UIcon
                name="i-heroicons-clipboard-document"
                class="w-3.5 h-3.5 text-[#8b949e] hover:text-[#f0f6fc] cursor-pointer transition"
                title="Copier l'UUID"
                @click="copySnippetText(selectedApiKey.id, 'ID copié !')"
              />
            </div>
          </div>

          <button @click="showDetailsModal = false" class="text-[#8b949e] hover:text-[#f0f6fc] p-1 cursor-pointer">
            <UIcon name="i-heroicons-x-mark" class="w-4 h-4" />
          </button>
        </div>

        <!-- Synthèse Clé & Métadonnées -->
        <div class="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div class="p-3 bg-[#161b22] rounded-md border border-[#21262d] min-w-0">
            <span class="text-[#8b949e] block text-[11px]">Préfixe public :</span>
            <span
              class="font-mono text-emerald-400 font-bold text-xs mt-0.5 block truncate select-all"
              :title="selectedApiKey.key_prefix"
            >
              {{ selectedApiKey.key_prefix }}...
            </span>
          </div>

          <div class="p-3 bg-[#161b22] rounded-md border border-[#21262d] min-w-0">
            <span class="text-[#8b949e] block text-[11px]">Permissions :</span>
            <div class="flex flex-wrap gap-1 mt-0.5">
              <span
                v-for="p in formatPermissions(selectedApiKey.permissions)"
                :key="p"
                class="text-[10px] font-mono px-1 py-0.2 rounded bg-[#0d1117] text-[#8b949e] border border-[#30363d]"
              >
                {{ p }}
              </span>
            </div>
          </div>

          <div class="p-3 bg-[#161b22] rounded-md border border-[#21262d] min-w-0">
            <span class="text-[#8b949e] block text-[11px]">Date de création :</span>
            <span class="font-mono text-[#f0f6fc] text-xs mt-0.5 block truncate">{{ formatDate(selectedApiKey.created_at) }}</span>
          </div>

          <div class="p-3 bg-[#161b22] rounded-md border border-[#21262d] min-w-0">
            <span class="text-[#8b949e] block text-[11px]">Dernière activité :</span>
            <span class="font-mono text-[#f0f6fc] text-xs mt-0.5 block truncate">
              {{ selectedApiKey.last_used_at ? formatDate(selectedApiKey.last_used_at) : 'Jamais' }}
            </span>
          </div>
        </div>

        <!-- Section Snippets d'intégration -->
        <div class="space-y-3">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#21262d] pb-2">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-xs font-semibold text-[#f0f6fc]">Exemple d'Ingestion Webhook HTTP :</span>
              <div class="flex items-center gap-1 bg-[#161b22] p-0.5 rounded border border-[#30363d] text-[11px]">
                <button
                  type="button"
                  @click="codeSnippetLang = 'curl'"
                  class="px-2.5 py-0.5 rounded font-mono transition cursor-pointer"
                  :class="codeSnippetLang === 'curl' ? 'bg-[#21262d] text-emerald-400 font-bold' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
                >
                  cURL
                </button>
                <button
                  type="button"
                  @click="codeSnippetLang = 'node'"
                  class="px-2.5 py-0.5 rounded font-mono transition cursor-pointer"
                  :class="codeSnippetLang === 'node' ? 'bg-[#21262d] text-emerald-400 font-bold' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
                >
                  Node.js
                </button>
                <button
                  type="button"
                  @click="codeSnippetLang = 'python'"
                  class="px-2.5 py-0.5 rounded font-mono transition cursor-pointer"
                  :class="codeSnippetLang === 'python' ? 'bg-[#21262d] text-emerald-400 font-bold' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
                >
                  Python
                </button>
              </div>
            </div>

            <button
              type="button"
              class="text-[11px] text-[#8b949e] hover:text-[#f0f6fc] flex items-center gap-1 cursor-pointer shrink-0 self-end sm:self-auto"
              @click="copySnippetText(currentCodeSnippet, 'Snippet copié !')"
            >
              <UIcon name="i-heroicons-clipboard-document" class="w-3.5 h-3.5" />
              <span>Copier Exemple</span>
            </button>
          </div>

          <pre class="p-3.5 bg-[#090b0e] border border-[#21262d] rounded-md font-mono text-emerald-400 text-xs overflow-x-auto max-h-56 leading-relaxed">{{ currentCodeSnippet }}</pre>
        </div>

        <!-- Pied de Modal : Actions -->
        <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-[#21262d]">
          <div v-if="canOperate" class="flex flex-wrap items-center gap-2">
            <button
              v-if="selectedApiKey.is_active"
              type="button"
              class="px-3 py-1.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 text-xs font-mono font-medium transition cursor-pointer flex items-center gap-1.5"
              @click="handleRevokeFromModal"
            >
              <UIcon name="i-heroicons-no-symbol" class="w-3.5 h-3.5" />
              <span>Révoquer cette clé</span>
            </button>
            <template v-else>
              <button
                type="button"
                class="px-3 py-1.5 rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 text-xs font-mono font-semibold transition cursor-pointer flex items-center gap-1.5"
                @click="handleReactivateFromModal"
              >
                <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" />
                <span>Réactiver la clé</span>
              </button>
              <button
                v-if="isAdmin"
                type="button"
                class="px-3 py-1.5 rounded border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 text-xs font-mono font-medium transition cursor-pointer flex items-center gap-1.5"
                @click="handlePermanentDeleteFromModal"
              >
                <UIcon name="i-heroicons-trash" class="w-3.5 h-3.5" />
                <span>Supprimer définitivement</span>
              </button>
            </template>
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

    <!-- Modal Confirmation Révocation / Suppression Définitive -->
    <ConfirmModal
      :model-value="confirmAction !== null"
      @update:model-value="(val: boolean) => { if (!val) confirmAction = null; }"
      :title="confirmAction === 'revoke' ? 'Révoquer la clé d\'API' : 'Supprimer définitivement la clé'"
      :description="confirmAction === 'revoke' ? 'Tous les microservices utilisant cette clé se verront refuser l\'accès (rejet HTTP 401).' : 'Cette action est irréversible. L\'empreinte de la clé sera définitivement effacée de la base.'"
      :target="keyForAction ? `${keyForAction.name} (${keyForAction.key_prefix}...)` : ''"
      :danger="confirmAction === 'delete'"
      :confirm-label="confirmAction === 'revoke' ? 'Révoquer' : 'Supprimer définitivement'"
      :loading="actionLoading"
      @confirm="handleConfirmAction"
    />
  </div>
</template>

<script setup lang="ts">
const { apiFetch } = useApi();
const { canOperate, isAdmin } = useAuth();
const toast = useToast();

const apiKeys = ref<any[]>([]);
const loading = ref(false);
const total = ref(0);
const page = ref(1);
const limit = ref(15);
const searchQuery = ref('');
const statusFilter = ref<'ALL' | 'ACTIVE' | 'REVOKED'>('ALL');

const stats = reactive({
  total: 0,
  active: 0,
  revoked: 0,
});

const showCreateModal = ref(false);
const showDetailsModal = ref(false);
const selectedApiKey = ref<any>(null);
const codeSnippetLang = ref<'curl' | 'node' | 'python'>('curl');
const creating = ref(false);
const keyName = ref('');
const permEventsWrite = ref(true);
const permEventsRead = ref(false);
const createdRawKey = ref<string | null>(null);
const copied = ref(false);
const confirmAction = ref<'revoke' | 'delete' | null>(null);
const keyForAction = ref<any>(null);
const actionLoading = ref(false);

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / limit.value)));

const prevPage = () => {
  if (page.value > 1) {
    page.value--;
    fetchKeys();
  }
};

const nextPage = () => {
  if (page.value < totalPages.value) {
    page.value++;
    fetchKeys();
  }
};

let searchTimer: any = null;
const onSearchInput = () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    page.value = 1;
    fetchKeys();
  }, 250);
};

const resetFilters = () => {
  searchQuery.value = '';
  statusFilter.value = 'ALL';
  page.value = 1;
  fetchKeys();
};

const formatPermissions = (perms: any): string[] => {
  let list: string[] = [];
  if (Array.isArray(perms)) list = perms;
  else if (typeof perms === 'string') {
    try {
      const parsed = JSON.parse(perms);
      if (Array.isArray(parsed)) list = parsed;
      else list = [perms];
    } catch {
      list = [perms];
    }
  } else {
    list = ['events:write'];
  }

  return list.map((p) => {
    if (p === 'events:write') return 'events:write (Ingestion)';
    if (p === 'events:read') return 'events:read (Lecture)';
    return p;
  });
};

const fetchKeys = async () => {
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

    if (statusFilter.value === 'ACTIVE') {
      params.append('is_active', 'true');
    } else if (statusFilter.value === 'REVOKED') {
      params.append('is_active', 'false');
    }

    const res = await apiFetch<any>(`/api/v1/api-keys?${params.toString()}`);
    apiKeys.value = res.api_keys || [];
    total.value = res.total ?? 0;

    if (res.stats) {
      stats.total = res.stats.total ?? 0;
      stats.active = res.stats.active ?? 0;
      stats.revoked = res.stats.revoked ?? 0;
    }
  } catch (err) {
    console.error('Erreur chargement clés :', err);
    toast.add({ title: 'Erreur', description: 'Impossible de charger la liste des clés.', color: 'red' });
  } finally {
    loading.value = false;
  }
};

const openCreateModal = () => {
  keyName.value = '';
  permEventsWrite.value = true;
  permEventsRead.value = false;
  createdRawKey.value = null;
  copied.value = false;
  showCreateModal.value = true;
};

const handleCreateKey = async () => {
  if (!keyName.value.trim() || creating.value) return;

  const permissions: string[] = [];
  if (permEventsWrite.value) permissions.push('events:write');
  if (permEventsRead.value) permissions.push('events:read');
  if (permissions.length === 0) permissions.push('events:write');

  try {
    creating.value = true;
    const res = await apiFetch<any>('/api/v1/api-keys', {
      method: 'POST',
      body: {
        name: keyName.value.trim(),
        permissions,
      },
    });

    createdRawKey.value = res.raw_key || res.api_key?.raw_key;

    toast.add({
      title: 'Clé d\'API générée avec succès',
      description: 'Copiez la clé immédiatement.',
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });

    await fetchKeys();
  } catch (err: any) {
    toast.add({
      title: 'Erreur de génération',
      description: err?.data?.error?.message || 'Échec de création de la clé.',
      color: 'red',
    });
  } finally {
    creating.value = false;
  }
};

const copyKey = async () => {
  if (!createdRawKey.value) return;
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(createdRawKey.value);
    } else {
      const el = document.createElement('textarea');
      el.value = createdRawKey.value;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }

    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 2500);

    toast.add({
      title: 'Copié dans le presse-papier !',
      description: 'La clé d\'accès est prête à être utilisée.',
      color: 'emerald',
      timeout: 2500,
    });
  } catch {
    toast.add({
      title: 'Échec de copie automatique',
      description: 'Veuillez sélectionner et copier manuellement le texte affiché.',
      color: 'red',
    });
  }
};

const copyCreatedCurlSnippet = () => {
  if (!createdRawKey.value) return;
  const curlCmd = `curl -X POST http://localhost:3000/api/v1/events -H "X-API-Key: ${createdRawKey.value}" -H "Content-Type: application/json" -d '{"endpoint_id": "<ID_DESTINATION>", "event_type": "user.signup", "payload": {"user_id": 42}}'`;
  copySnippetText(curlCmd, 'Commande cURL copiée !');
};

const closeModal = () => {
  showCreateModal.value = false;
  createdRawKey.value = null;
  keyName.value = '';
  copied.value = false;
};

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
      toast.add({
        title: 'Clé d\'API supprimée définitivement',
        color: 'emerald',
      });
      if (selectedApiKey.value?.id === k.id) {
        showDetailsModal.value = false;
        selectedApiKey.value = null;
      }
    } else {
      await apiFetch(`/api/v1/api-keys/${k.id}`, { method: 'DELETE' });
      toast.add({
        title: 'Clé d\'API révoquée',
        description: `La clé "${k.name}" a été désactivée avec succès.`,
        color: 'amber',
      });
      if (selectedApiKey.value?.id === k.id) {
        selectedApiKey.value.is_active = false;
      }
    }
    confirmAction.value = null;
    keyForAction.value = null;
    await fetchKeys();
  } catch (err: any) {
    toast.add({
      title: isDelete ? 'Erreur lors de la suppression' : 'Erreur lors de la révocation',
      description: err?.data?.error?.message || 'Action impossible.',
      color: 'red',
    });
  } finally {
    actionLoading.value = false;
  }
};

const handleReactivate = async (k: any) => {
  try {
    await apiFetch(`/api/v1/api-keys/${k.id}/reactivate`, { method: 'PATCH' });
    toast.add({
      title: 'Clé d\'API réactivée',
      description: `La clé "${k.name}" peut à nouveau ingérer des événements.`,
      color: 'emerald',
    });
    await fetchKeys();
  } catch (err: any) {
    toast.add({
      title: 'Erreur lors de la réactivation',
      description: err?.data?.error?.message || 'Action impossible.',
      color: 'red',
    });
  }
};

const openDetails = (k: any) => {
  selectedApiKey.value = { ...k };
  codeSnippetLang.value = 'curl';
  showDetailsModal.value = true;
};

const handleRevokeFromModal = () => {
  if (!selectedApiKey.value) return;
  promptRevoke(selectedApiKey.value);
};

const handleReactivateFromModal = async () => {
  if (!selectedApiKey.value) return;
  await handleReactivate(selectedApiKey.value);
  const updated = apiKeys.value.find((k) => k.id === selectedApiKey.value.id);
  if (updated) selectedApiKey.value = { ...updated };
};

const handlePermanentDeleteFromModal = () => {
  if (!selectedApiKey.value) return;
  promptPermanentDelete(selectedApiKey.value);
};

const copySnippetText = async (text: string, msg: string) => {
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

const currentCodeSnippet = computed(() => {
  const prefix = selectedApiKey.value?.key_prefix ? `${selectedApiKey.value.key_prefix}...` : 'ev_live_votre_cle';

  if (codeSnippetLang.value === 'curl') {
    return `curl -X POST http://localhost:3000/api/v1/events \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${prefix}" \\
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

  if (codeSnippetLang.value === 'node') {
    return `// Ingestion d'événement Webhook en Node.js / TypeScript
const res = await fetch('http://localhost:3000/api/v1/events', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': '${prefix}'
  },
  body: JSON.stringify({
    endpoint_id: 'UUID_DE_DESTINATION',
    event_type: 'commande.payee',
    payload: { order_id: 'ord_987654', amount: 49.90 }
  })
});
const data = await res.json();
console.log('Événement accepté (202):', data.event_id);`;
  }

  return `# Ingestion d'événement Webhook en Python
import requests

url = "http://localhost:3000/api/v1/events"
headers = {
    "Content-Type": "application/json",
    "X-API-Key": "${prefix}"
}
payload = {
    "endpoint_id": "UUID_DE_DESTINATION",
    "event_type": "commande.payee",
    "payload": {
        "order_id": "ord_987654",
        "amount": 49.90
    }
}

response = requests.post(url, json=payload, headers=headers)
print("Statut:", response.status_code)
print("Réponse:", response.json())`;
});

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
  fetchKeys();
});
</script>
