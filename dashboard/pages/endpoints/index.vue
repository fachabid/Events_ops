<template>
  <div class="space-y-6">
    <!-- En-tête de Section avec Explication Didactique -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#21262d]">
      <div>
        <div class="flex items-center gap-2.5">
          <h1 class="text-base font-semibold text-[#f0f6fc] tracking-tight">
            Destinations & Coupe-Circuits
          </h1>
          <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-semibold">
            RÉCEPTEURS
          </span>
        </div>
        <p class="text-xs text-[#8b949e] mt-1 font-sans">
          Déclarez les URL cibles vers lesquelles EventOps livre vos webhooks avec signature cryptographique HMAC et disjoncteur anti-avalanche.
        </p>
      </div>

      <div class="flex items-center gap-2">
        <button
          @click="fetchEndpoints"
          :disabled="loading"
          class="text-xs font-mono px-3 py-1.5 rounded bg-[#161b22] hover:bg-[#1f242c] text-[#f0f6fc] border border-[#30363d] flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
        >
          <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" :class="{ 'animate-spin': loading }" />
          <span>Actualiser</span>
        </button>
        <button
          v-if="canOperate"
          @click="openCreateModal"
          class="text-xs font-mono px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1.5 transition shadow-sm cursor-pointer"
        >
          <UIcon name="i-heroicons-plus" class="w-3.5 h-3.5" />
          <span>Nouvelle destination</span>
        </button>
      </div>
    </div>

    <!-- Rubrique d'Accompagnement Pédagogique (Masquable) -->
    <div v-if="showGuide" class="p-3.5 rounded-lg bg-[#0d1117] border border-[#30363d] text-xs font-sans text-[#8b949e] relative space-y-2">
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-center gap-2 text-[#f0f6fc] font-semibold text-xs">
          <UIcon name="i-heroicons-information-circle" class="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Comment fonctionne la résilience des destinations ?</span>
        </div>
        <button @click="showGuide = false" class="text-[#8b949e] hover:text-[#f0f6fc] p-0.5" title="Masquer l'explication">
          <UIcon name="i-heroicons-x-mark" class="w-3.5 h-3.5" />
        </button>
      </div>
      <p class="leading-relaxed">
        À chaque livraison, EventOps calcule une empreinte <strong class="text-[#f0f6fc]">HMAC SHA-256</strong> unique pour que votre serveur récepteur puisse prouver l'authenticité du message. Si votre serveur distant tombe en panne (erreurs 5xx en boucle), le <strong class="text-[#f0f6fc]">Coupe-Circuit (Circuit Breaker)</strong> coupe temporairement l'envoi pour éviter de surcharger votre infrastructure, puis reprend automatiquement dès que le service est restauré.
      </p>
    </div>

    <!-- Métriques Synthétiques & Raccourcis de Filtrage -->
    <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
      <!-- Total Destinations -->
      <button
        type="button"
        @click="resetFilters"
        class="p-3 bg-[#0d1117] hover:bg-[#161b22] rounded-lg border font-mono text-left transition cursor-pointer"
        :class="!hasActiveFilters ? 'border-emerald-500/50 shadow-xs' : 'border-[#21262d]'"
        title="Afficher toutes les destinations sans filtre"
      >
        <span class="text-[10px] text-[#8b949e] uppercase tracking-wider block">Total Destinations</span>
        <span class="text-lg font-bold text-[#f0f6fc] mt-0.5 block tabular-nums">{{ stats.total }}</span>
        <span class="text-[10px] text-[#6e7681] block mt-0.5">flotte complète</span>
      </button>

      <!-- Cibles Actives -->
      <button
        type="button"
        @click="toggleActiveFilter('true')"
        class="p-3 bg-[#0d1117] hover:bg-[#161b22] rounded-lg border font-mono text-left transition cursor-pointer"
        :class="filterActive === 'true' ? 'border-emerald-500/60 bg-emerald-950/15 shadow-xs' : 'border-[#21262d]'"
        title="Filtrer uniquement les cibles actives"
      >
        <span class="text-[10px] text-[#8b949e] uppercase tracking-wider block">Cibles Actives</span>
        <div class="flex items-center gap-1.5 mt-0.5">
          <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
          <span class="text-lg font-bold text-emerald-400 tabular-nums">{{ stats.active }}</span>
          <span class="text-xs text-[#8b949e]">/ {{ stats.total }}</span>
        </div>
        <span class="text-[10px] text-emerald-400/80 block mt-0.5">reçoivent le flux</span>
      </button>

      <!-- Disjoncteurs Sains -->
      <button
        type="button"
        @click="toggleCircuitFilter('CLOSED')"
        class="p-3 bg-[#0d1117] hover:bg-[#161b22] rounded-lg border font-mono text-left transition cursor-pointer"
        :class="filterCircuit === 'CLOSED' ? 'border-emerald-500/60 bg-emerald-950/15 shadow-xs' : 'border-[#21262d]'"
        title="Filtrer les cibles en trafic nominal (CLOSED)"
      >
        <span class="text-[10px] text-[#8b949e] uppercase tracking-wider block">Disjoncteurs Sains</span>
        <div class="flex items-center gap-1.5 mt-0.5">
          <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
          <span class="text-lg font-bold text-[#f0f6fc] tabular-nums">{{ stats.closed }}</span>
        </div>
        <span class="text-[10px] text-[#8b949e] block mt-0.5">en trafic nominal</span>
      </button>

      <!-- Disjoncteurs Déclenchés -->
      <button
        type="button"
        @click="toggleCircuitFilter('OPEN')"
        class="p-3 rounded-lg border font-mono text-left transition cursor-pointer"
        :class="filterCircuit === 'OPEN'
          ? 'border-rose-500/70 bg-rose-950/25 shadow-xs'
          : (stats.tripped > 0 ? 'bg-rose-950/10 border-rose-500/40 hover:border-rose-500/60' : 'bg-[#0d1117] hover:bg-[#161b22] border-[#21262d]')"
        title="Filtrer les cibles dont le disjoncteur est déclenché"
      >
        <span class="text-[10px] uppercase tracking-wider block" :class="stats.tripped > 0 ? 'text-rose-400 font-bold' : 'text-[#8b949e]'">
          Disjoncteurs Déclenchés
        </span>
        <div class="flex items-center gap-1.5 mt-0.5">
          <span class="w-2 h-2 rounded-full" :class="stats.tripped > 0 ? 'bg-rose-400 animate-pulse' : 'bg-[#30363d]'"></span>
          <span class="text-lg font-bold tabular-nums" :class="stats.tripped > 0 ? 'text-rose-400' : 'text-[#8b949e]'">
            {{ stats.tripped }}
          </span>
        </div>
        <span class="text-[10px] block mt-0.5" :class="stats.tripped > 0 ? 'text-rose-300 font-medium' : 'text-[#8b949e]'">
          {{ stats.tripped > 0 ? 'coupure active (cliquer)' : 'aucun incident' }}
        </span>
      </button>
    </div>

    <!-- Barre d'outils de Recherche & Filtres -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg p-3 space-y-3">
      <!-- Ligne Principale : Recherche + Sélecteur d'État du Coupe-Circuit + Statut Actif -->
      <div class="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
        <!-- Champ de Recherche extensible -->
        <div class="relative flex-1">
          <UIcon name="i-heroicons-magnifying-glass" class="w-3.5 h-3.5 text-[#6e7681] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            v-model="searchQuery"
            placeholder="Rechercher par nom de service ou URL cible..."
            @keyup.enter="handleSearchSubmit"
            class="w-full bg-[#161b22] border border-[#30363d] rounded-md pl-8 pr-8 py-1.5 text-xs font-mono text-[#f0f6fc] placeholder-[#6e7681] focus:border-emerald-500 focus:outline-none transition shadow-inner"
          />
          <button
            v-if="searchQuery"
            @click="clearSearch"
            class="absolute right-2 top-1/2 -translate-y-1/2 text-[#8b949e] hover:text-[#f0f6fc] p-0.5 rounded hover:bg-[#21262d] transition cursor-pointer"
            title="Effacer la recherche"
          >
            <UIcon name="i-heroicons-x-mark" class="w-3.5 h-3.5" />
          </button>
        </div>

        <!-- Piste Segmentée du Coupe-Circuit -->
        <div class="inline-flex flex-wrap items-center gap-1 bg-[#090b0e] p-1 rounded-lg border border-[#21262d] text-xs font-mono shrink-0 shadow-inner">
          <div class="flex items-center gap-1.5 px-2 py-0.5 text-[#6e7681] text-[11px] font-medium uppercase tracking-wider select-none shrink-0 border-r border-[#21262d] mr-0.5 pr-2">
            <UIcon name="i-heroicons-cpu-chip" class="w-3.5 h-3.5 text-emerald-400" />
            <span class="font-semibold text-[#8b949e]">Disjoncteur</span>
          </div>

          <button
            v-for="tab in circuitTabs"
            :key="tab.value"
            @click="selectCircuitFilter(tab.value)"
            class="px-2.5 py-1 rounded-md text-[11px] font-medium transition cursor-pointer flex items-center gap-1.5 shrink-0"
            :class="filterCircuit === tab.value
              ? 'bg-[#1c2128] text-[#f0f6fc] border border-[#30363d] shadow-xs font-semibold'
              : 'text-[#8b949e] hover:text-[#f0f6fc] hover:bg-[#161b22]/70 border border-transparent'"
          >
            <span v-if="tab.dotClass" class="w-1.5 h-1.5 rounded-full" :class="tab.dotClass"></span>
            <span>{{ tab.label }}</span>
          </button>
        </div>

        <!-- Filtre Activité (Actif / En pause) -->
        <div class="relative w-full md:w-36 shrink-0">
          <select
            v-model="filterActive"
            @change="handleFilterActiveChange"
            class="w-full bg-[#161b22] border border-[#30363d] rounded-md px-2.5 py-1.5 text-xs font-mono text-[#f0f6fc] focus:border-emerald-500 focus:outline-none cursor-pointer transition shadow-inner"
          >
            <option value="">Toutes les cibles</option>
            <option value="true">Actives</option>
            <option value="false">En pause</option>
          </select>
        </div>
      </div>

      <!-- Bandeau Récapitulatif des Filtres Actifs -->
      <div v-if="hasActiveFilters" class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#21262d] text-xs font-mono">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-[10px] text-amber-400 font-bold uppercase tracking-wider flex items-center gap-1">
            <span class="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>
            Filtres actifs :
          </span>

          <span
            v-if="filterCircuit"
            class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#161b22] text-[#f0f6fc] border border-[#30363d] text-[11px]"
          >
            <span class="text-[#8b949e]">Disjoncteur :</span>
            <span class="font-medium">{{ getCircuitTabLabel(filterCircuit) }}</span>
            <button
              @click="clearCircuitFilter"
              class="text-[#8b949e] hover:text-rose-400 ml-0.5 transition cursor-pointer"
              title="Retirer ce filtre"
            >
              <UIcon name="i-heroicons-x-mark" class="w-3 h-3" />
            </button>
          </span>

          <span
            v-if="filterActive"
            class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#161b22] text-[#f0f6fc] border border-[#30363d] text-[11px]"
          >
            <span class="text-[#8b949e]">Activité :</span>
            <span class="font-medium">{{ filterActive === 'true' ? 'Actif' : 'En pause' }}</span>
            <button
              @click="clearActiveFilter"
              class="text-[#8b949e] hover:text-rose-400 ml-0.5 transition cursor-pointer"
              title="Retirer ce filtre"
            >
              <UIcon name="i-heroicons-x-mark" class="w-3 h-3" />
            </button>
          </span>

          <span
            v-if="searchQuery.trim()"
            class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#161b22] text-[#f0f6fc] border border-[#30363d] text-[11px]"
          >
            <span class="text-[#8b949e]">Recherche :</span>
            <span class="font-medium truncate max-w-[150px]">"{{ searchQuery.trim() }}"</span>
            <button
              @click="clearSearch"
              class="text-[#8b949e] hover:text-rose-400 ml-0.5 transition cursor-pointer"
              title="Effacer la recherche"
            >
              <UIcon name="i-heroicons-x-mark" class="w-3 h-3" />
            </button>
          </span>

          <span class="text-[11px] text-[#8b949e]">
            ({{ totalEndpoints }} résultat{{ totalEndpoints > 1 ? 's' : '' }})
          </span>
        </div>

        <button
          @click="resetFilters"
          class="px-2 py-1 rounded bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f0f6fc] border border-[#30363d] text-[11px] flex items-center gap-1.5 transition cursor-pointer"
        >
          <UIcon name="i-heroicons-arrow-path" class="w-3 h-3" />
          <span>Réinitialiser les filtres</span>
        </button>
      </div>
    </div>

    <!-- Tableau Haute Densité des Endpoints -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg overflow-hidden">
      <!-- État de Chargement -->
      <div v-if="loading" class="p-12 text-center text-xs font-mono text-[#8b949e] flex flex-col items-center justify-center gap-3">
        <UIcon name="i-heroicons-arrow-path" class="w-5 h-5 animate-spin text-emerald-400" />
        <span>Synchronisation de la santé des endpoints...</span>
      </div>

      <!-- État Vierge Didactique (Zero State) -->
      <div v-else-if="endpoints.length === 0" class="p-12 text-center font-sans space-y-4 max-w-lg mx-auto">
        <div class="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
          <UIcon name="i-heroicons-server-stack" class="w-6 h-6" />
        </div>
        <div>
          <h3 class="text-sm font-semibold text-[#f0f6fc]">
            {{ hasActiveFilters ? 'Aucune destination ne correspond à vos filtres' : 'Aucune destination webhook déclarée' }}
          </h3>
          <p class="text-xs text-[#8b949e] mt-1.5 leading-relaxed">
            <template v-if="hasActiveFilters">
              Aucun endpoint ne correspond aux critères de recherche actuels. Essayez d'ajuster l'état du disjoncteur ou d'effacer la recherche.
            </template>
            <template v-else>
              Pour commencer à relayer des webhooks fiables, ajoutez l'URL de votre serveur applicatif ou d'un récepteur de test (comme webhook.site).
            </template>
          </p>
        </div>
        <div class="pt-2">
          <button
            v-if="hasActiveFilters"
            @click="resetFilters"
            class="px-3.5 py-1.5 rounded-md bg-[#161b22] hover:bg-[#21262d] text-[#f0f6fc] border border-[#30363d] text-xs font-mono inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" />
            <span>Réinitialiser les filtres</span>
          </button>
          <button
            v-else-if="canOperate"
            @click="openCreateModal"
            class="px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer"
          >
            <UIcon name="i-heroicons-plus" class="w-4 h-4" />
            <span>Déclarer ma première destination</span>
          </button>
        </div>
      </div>

      <!-- Tableau des Destinations -->
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-xs font-mono border-collapse">
          <thead>
            <tr class="border-b border-[#21262d] bg-[#090b0e] text-[10px] text-[#6e7681] uppercase tracking-wider">
              <th class="py-2.5 px-3">Statut</th>
              <th class="py-2.5 px-3">Nom & Destination</th>
              <th class="py-2.5 px-3">Santé du Coupe-Circuit</th>
              <th class="py-2.5 px-3 text-center">Tolérance aux Pannes</th>
              <th class="py-2.5 px-3 text-right">Actions Directes</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[#21262d]">
            <tr
              v-for="ep in endpoints"
              :key="ep.id"
              class="hover:bg-[#161b22]/60 transition cursor-pointer group"
              @click="openDetails(ep)"
            >
              <!-- Statut Actif/Inactif (Indicateur Passif - Zéro confusion bouton) -->
              <td class="py-3 px-3 whitespace-nowrap">
                <div
                  class="inline-flex items-center gap-2 text-xs font-sans text-[#c9d1d9] cursor-default select-none"
                  :title="ep.is_active ? 'La cible reçoit les webhooks acheminés' : 'Distribution temporairement désactivée par un opérateur'"
                >
                  <span
                    class="w-2 h-2 rounded-full shrink-0"
                    :class="ep.is_active ? 'bg-emerald-400 ring-2 ring-emerald-400/20' : 'bg-zinc-600'"
                  ></span>
                  <span class="font-medium">{{ ep.is_active ? 'Actif' : 'En pause' }}</span>
                </div>
              </td>

              <!-- Nom & URL Cible -->
              <td class="py-3 px-3">
                <div class="space-y-0.5">
                  <div class="font-semibold text-[#f0f6fc] flex items-center gap-1.5">
                    <span>{{ ep.name }}</span>
                    <span v-if="ep.url.includes('localhost') || ep.url.includes('127.0.0.1')" class="text-[9px] px-1 py-0.2 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20">
                      Local
                    </span>
                  </div>
                  <div class="flex items-center gap-1.5 text-[#8b949e] text-[11px]">
                    <span class="truncate max-w-xs sm:max-w-md select-all" :title="ep.url">{{ ep.url }}</span>
                    <button
                      type="button"
                      class="text-[#8b949e] hover:text-[#f0f6fc] transition p-0.5 cursor-pointer"
                      title="Copier l'URL cible"
                      @click.stop="copyText(ep.url, 'URL copiée !')"
                    >
                      <UIcon name="i-heroicons-clipboard-document" class="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </td>

              <!-- Circuit Breaker (Diagnostic Passif + Bouton Action Fort) -->
              <td class="py-3 px-3 whitespace-nowrap">
                <div class="flex items-center gap-3">
                  <div
                    class="inline-flex items-center gap-1.5 text-xs font-sans cursor-default select-none"
                    :class="getCircuitTextColor(ep.circuit_state)"
                    :title="getCircuitDescription(ep.circuit_state)"
                  >
                    <UIcon :name="getCircuitIcon(ep.circuit_state)" class="w-4 h-4 shrink-0" />
                    <span class="font-medium">{{ getCircuitHumanLabel(ep.circuit_state) }}</span>
                  </div>

                  <!-- Bouton d'Action Réarmement (Vrai Bouton Tactile Haut Relief) -->
                  <button
                    v-if="canOperate && (ep.circuit_state === 'OPEN' || ep.circuit_state === 'HALF_OPEN')"
                    @click.stop="handleResetCircuit(ep.id)"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-mono font-semibold text-white bg-amber-600 hover:bg-amber-500 active:scale-95 shadow-xs transition-all cursor-pointer"
                    title="Forcer le rétablissement immédiat du trafic nominal (CLOSED)"
                  >
                    <UIcon name="i-heroicons-arrow-path" class="w-3 h-3" />
                    <span>Rétablir</span>
                  </button>
                </div>
              </td>

              <!-- Jauge de Tolérance aux Pannes -->
              <td class="py-3 px-3 text-center whitespace-nowrap">
                <div class="inline-flex flex-col items-center gap-1">
                  <!-- Mini Jauge Visuelle 5 Segments -->
                  <div class="flex items-center gap-1">
                    <span
                      v-for="seg in 5"
                      :key="seg"
                      class="w-2 h-2 rounded-xs border transition-colors"
                      :class="getSegmentClass(seg, ep.consecutive_failures ?? 0)"
                    ></span>
                  </div>
                  <span class="text-[10px] tabular-nums" :class="(ep.consecutive_failures ?? 0) >= 5 ? 'text-rose-400 font-bold' : 'text-[#8b949e]'">
                    {{ ep.consecutive_failures ?? 0 }} / 5 échecs récents
                  </span>
                </div>
              </td>

              <!-- Actions Directes (Vrais Boutons de Contrôle) -->
              <td class="py-3 px-3 text-right whitespace-nowrap" @click.stop>
                <div class="flex items-center justify-end gap-2">
                  <!-- Bouton d'Action : Tester -->
                  <button
                    v-if="canOperate"
                    @click="handleSendTestWebhook(ep)"
                    :disabled="testingEndpointId === ep.id || !ep.is_active"
                    class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono font-medium text-[#f0f6fc] bg-[#21262d] hover:bg-[#30363d] hover:border-[#484f58] active:scale-95 border border-[#30363d] shadow-xs transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    :title="!ep.is_active ? 'Destination en pause - réactivez-la pour envoyer un test' : 'Simuler et envoyer un webhook test (ping) vers cette cible'"
                  >
                    <UIcon v-if="testingEndpointId === ep.id" name="i-heroicons-arrow-path" class="w-3.5 h-3.5 animate-spin text-emerald-400" />
                    <UIcon v-else name="i-heroicons-paper-airplane" class="w-3.5 h-3.5 text-emerald-400" />
                    <span>Tester</span>
                  </button>

                  <!-- Bouton d'Action : Inspecter -->
                  <button
                    @click="openDetails(ep)"
                    class="p-1.5 rounded-md text-[#8b949e] hover:text-[#f0f6fc] bg-[#161b22] hover:bg-[#21262d] border border-[#30363d]/60 hover:border-[#484f58] active:scale-95 shadow-xs transition-all cursor-pointer"
                    title="Inspecter le secret HMAC, les métriques et les snippets de code"
                  >
                    <UIcon name="i-heroicons-eye" class="w-3.5 h-3.5" />
                  </button>

                  <!-- Bouton d'Action : Supprimer -->
                  <button
                    v-if="canOperate"
                    @click="promptDelete(ep)"
                    class="p-1.5 rounded-md text-[#8b949e] hover:text-rose-400 bg-[#161b22] hover:bg-rose-500/15 border border-[#30363d]/60 hover:border-rose-500/30 active:scale-95 shadow-xs transition-all cursor-pointer"
                    title="Supprimer la destination"
                  >
                    <UIcon name="i-heroicons-trash" class="w-3.5 h-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination Technique -->
      <div class="p-3 border-t border-[#21262d] bg-[#090b0e] flex items-center justify-between text-xs font-mono text-[#8b949e]">
        <div>
          Total : <strong class="text-[#f0f6fc]">{{ totalEndpoints }}</strong> destination{{ totalEndpoints > 1 ? 's' : '' }}
          <span v-if="hasActiveFilters" class="text-amber-400 text-[11px] ml-1">(filtrées)</span>
        </div>
        <div class="flex items-center gap-2">
          <button
            :disabled="offset === 0"
            @click="offset = Math.max(0, offset - limit); fetchEndpoints()"
            class="px-2.5 py-1 rounded bg-[#161b22] text-[#8b949e] hover:text-[#f0f6fc] disabled:opacity-30 border border-[#21262d] cursor-pointer"
          >
            Précédent
          </button>
          <span class="text-[11px] px-2 text-[#f0f6fc]">Page {{ Math.floor(offset / limit) + 1 }}</span>
          <button
            :disabled="offset + limit >= totalEndpoints"
            @click="offset += limit; fetchEndpoints()"
            class="px-2.5 py-1 rounded bg-[#161b22] text-[#8b949e] hover:text-[#f0f6fc] disabled:opacity-30 border border-[#21262d] cursor-pointer"
          >
            Suivant
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Détails de l'Endpoint & Snippets de Vérification -->
    <UModal v-model="showDetailsModal" :ui="{ width: 'max-w-3xl' }">
      <div v-if="selectedEndpoint" class="p-6 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-5 font-mono">
        <!-- En-tête Modal -->
        <div class="flex items-start justify-between border-b border-[#21262d] pb-4">
          <div class="space-y-1">
            <div class="flex items-center gap-2">
              <h3 class="text-sm font-bold text-[#f0f6fc]">{{ selectedEndpoint.name }}</h3>
              <span
                class="px-2 py-0.5 rounded text-[10px] font-semibold border"
                :class="getCircuitBadgeClass(selectedEndpoint.circuit_state)"
              >
                {{ getCircuitHumanLabel(selectedEndpoint.circuit_state) }}
              </span>
            </div>
            <div class="text-[11px] text-[#6e7681] flex items-center gap-2">
              <span>Identifiant Cible : <code class="text-[#8b949e]">{{ selectedEndpoint.id }}</code></span>
              <button
                type="button"
                class="text-[#8b949e] hover:text-emerald-400 p-0.5"
                title="Copier l'UUID"
                @click="copyText(selectedEndpoint.id, 'UUID copié !')"
              >
                <UIcon name="i-heroicons-clipboard-document" class="w-3 h-3" />
              </button>
            </div>
          </div>

          <button @click="showDetailsModal = false" class="text-[#8b949e] hover:text-[#f0f6fc] p-1">
            <UIcon name="i-heroicons-x-mark" class="w-4 h-4" />
          </button>
        </div>

        <!-- Onglets Navigation Détails -->
        <div class="space-y-4">
          <div class="flex items-center gap-2 border-b border-[#21262d] pb-2 text-xs">
            <button
              class="px-3 py-1.5 rounded text-xs transition cursor-pointer"
              :class="detailActiveTab === 'security' ? 'bg-[#161b22] text-[#f0f6fc] border border-[#30363d] font-semibold' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
              @click="detailActiveTab = 'security'"
            >
              Sécurité & Signature HMAC
            </button>
            <button
              class="px-3 py-1.5 rounded text-xs transition cursor-pointer"
              :class="detailActiveTab === 'circuit' ? 'bg-[#161b22] text-[#f0f6fc] border border-[#30363d] font-semibold' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
              @click="detailActiveTab = 'circuit'"
            >
              Comprendre le Disjoncteur
            </button>
            <button
              class="px-3 py-1.5 rounded text-xs transition cursor-pointer"
              :class="detailActiveTab === 'code' ? 'bg-[#161b22] text-[#f0f6fc] border border-[#30363d] font-semibold' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
              @click="detailActiveTab = 'code'"
            >
              Code de Validation Serveur
            </button>
          </div>

          <!-- Onglet 1 : Sécurité & Signature HMAC -->
          <div v-if="detailActiveTab === 'security'" class="space-y-3.5 text-xs">
            <div>
              <label class="block text-[10px] uppercase tracking-wider text-[#6e7681] mb-1 font-sans">URL de destination webhook :</label>
              <div class="p-2.5 bg-[#08090d] border border-[#21262d] rounded text-[#f0f6fc] select-all break-all">
                {{ selectedEndpoint.url }}
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="block text-[10px] uppercase tracking-wider text-[#6e7681] font-sans">
                  Clé Secrète de Signature (Header <code class="text-emerald-400">X-Webhook-Signature</code>) :
                </label>
                <span class="text-[10px] text-[#8b949e] font-sans">À garder strictement confidentielle</span>
              </div>
              <div class="p-2.5 bg-[#08090d] border border-[#21262d] rounded flex items-center justify-between gap-2">
                <code class="text-emerald-400 select-all break-all font-semibold text-xs tracking-wider">
                  {{ showModalSecret ? selectedEndpoint.secret : '••••••••••••••••••••••••••••••••••••••••••••••••' }}
                </code>
                <div class="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    class="p-1 rounded text-[#8b949e] hover:text-[#f0f6fc] hover:bg-[#161b22] cursor-pointer"
                    :title="showModalSecret ? 'Masquer le secret' : 'Afficher le secret en clair'"
                    @click="showModalSecret = !showModalSecret"
                  >
                    <UIcon :name="showModalSecret ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'" class="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    @click="copySecret(selectedEndpoint.secret)"
                    class="px-2 py-1 rounded bg-[#161b22] hover:bg-[#1f242c] text-xs text-[#f0f6fc] border border-[#30363d] flex items-center gap-1 cursor-pointer"
                  >
                    <UIcon :name="secretCopied ? 'i-heroicons-check' : 'i-heroicons-clipboard-document'" class="w-3 h-3 text-emerald-400" />
                    <span>{{ secretCopied ? 'COPIÉ' : 'COPIER' }}</span>
                  </button>
                </div>
              </div>
            </div>

            <div class="p-3 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-sans leading-relaxed">
              <strong>Garantie anti-usurpation :</strong> EventOps calcule pour chaque requête l'empreinte <code class="text-white bg-black/30 px-1 py-0.5 rounded">HMAC-SHA256(secret, payload)</code>. Votre serveur récepteur doit recalculer cette signature pour s'assurer que le webhook provient légitimement d'EventOps et n'a pas été altéré en transit.
            </div>
          </div>

          <!-- Onglet 2 : Télémétrie & Coupe-Circuit Didactique -->
          <div v-if="detailActiveTab === 'circuit'" class="space-y-4 text-xs font-sans">
            <!-- Schéma Explicatif des 3 États -->
            <div class="p-4 bg-[#08090d] border border-[#21262d] rounded-lg space-y-3">
              <h4 class="text-xs font-semibold text-[#f0f6fc] flex items-center gap-1.5">
                <UIcon name="i-heroicons-cpu-chip" class="w-4 h-4 text-emerald-400" />
                <span>Machine d'état du Disjoncteur (Circuit Breaker)</span>
              </h4>
              <p class="text-xs text-[#8b949e] leading-relaxed">
                Ce mécanisme protège votre serveur cible contre l'effet d'avalanche. Si votre serveur distant commence à planter ou à saturer, EventOps interrompt les envois pour lui permettre de récupérer, au lieu d'aggraver la panne.
              </p>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-2">
                <div
                  class="p-2.5 rounded border transition-colors"
                  :class="selectedEndpoint.circuit_state === 'CLOSED' ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300' : 'bg-[#161b22]/40 border-[#21262d] text-[#8b949e]'"
                >
                  <div class="font-bold flex items-center gap-1 text-[11px] mb-1">
                    <span class="w-2 h-2 rounded-full" :class="selectedEndpoint.circuit_state === 'CLOSED' ? 'bg-emerald-400' : 'bg-zinc-600'"></span>
                    <span>1. SAIN (Fermé / CLOSED)</span>
                  </div>
                  <p class="text-[10px] leading-normal">
                    Trafic nominal. Les webhooks sont expédiés immédiatement dès leur ingestion.
                  </p>
                </div>

                <div
                  class="p-2.5 rounded border transition-colors"
                  :class="selectedEndpoint.circuit_state === 'OPEN' ? 'bg-rose-500/10 border-rose-500/40 text-rose-300' : 'bg-[#161b22]/40 border-[#21262d] text-[#8b949e]'"
                >
                  <div class="font-bold flex items-center gap-1 text-[11px] mb-1">
                    <span class="w-2 h-2 rounded-full" :class="selectedEndpoint.circuit_state === 'OPEN' ? 'bg-rose-400' : 'bg-zinc-600'"></span>
                    <span>2. COUPÉ (Ouvert / OPEN)</span>
                  </div>
                  <p class="text-[10px] leading-normal">
                    Déclenché après 5 échecs consécutifs. Le trafic est coupé et les webhooks sont conservés au chaud.
                  </p>
                </div>

                <div
                  class="p-2.5 rounded border transition-colors"
                  :class="selectedEndpoint.circuit_state === 'HALF_OPEN' ? 'bg-amber-500/10 border-amber-500/40 text-amber-300' : 'bg-[#161b22]/40 border-[#21262d] text-[#8b949e]'"
                >
                  <div class="font-bold flex items-center gap-1 text-[11px] mb-1">
                    <span class="w-2 h-2 rounded-full" :class="selectedEndpoint.circuit_state === 'HALF_OPEN' ? 'bg-amber-400' : 'bg-zinc-600'"></span>
                    <span>3. TEST REPRISE (HALF_OPEN)</span>
                  </div>
                  <p class="text-[10px] leading-normal">
                    Après un délai de repos, une requête sonde est expédiée. Si elle réussit, le circuit revient à l'état Sain.
                  </p>
                </div>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
              <div class="p-3 bg-[#08090d] rounded border border-[#21262d]">
                <span class="text-[10px] uppercase tracking-wider text-[#6e7681] block">État Actuel :</span>
                <span
                  class="font-bold text-sm block mt-1"
                  :class="{
                    'text-emerald-400': selectedEndpoint.circuit_state === 'CLOSED',
                    'text-amber-400': selectedEndpoint.circuit_state === 'HALF_OPEN',
                    'text-rose-400': selectedEndpoint.circuit_state === 'OPEN',
                  }"
                >
                  {{ getCircuitHumanLabel(selectedEndpoint.circuit_state) }}
                </span>
                <span class="text-[#8b949e] text-[10px] block mt-0.5">
                  {{ getCircuitDescription(selectedEndpoint.circuit_state) }}
                </span>
              </div>

              <div class="p-3 bg-[#08090d] rounded border border-[#21262d]">
                <span class="text-[10px] uppercase tracking-wider text-[#6e7681] block">Échecs consécutifs :</span>
                <span class="font-bold text-sm text-[#f0f6fc] block mt-1 tabular-nums">
                  {{ selectedEndpoint.consecutive_failures ?? 0 }} / 5 échecs
                </span>
                <span class="text-[#8b949e] text-[10px] block mt-0.5">
                  Seuil de déclenchement : 5 échecs consécutifs
                </span>
              </div>
            </div>

            <div v-if="selectedEndpoint.circuit_state === 'OPEN' || selectedEndpoint.circuit_state === 'HALF_OPEN'" class="pt-2">
              <button
                @click="handleResetCircuitFromModal(selectedEndpoint.id)"
                class="px-3.5 py-2 rounded bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer font-mono"
              >
                <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" />
                <span>FORCER LA RÉINITIALISATION EN TRAFIC NOMINAL (CLOSED)</span>
              </button>
            </div>
          </div>

          <!-- Onglet 3 : Exemple de Code Serveur Multilingue -->
          <div v-if="detailActiveTab === 'code'" class="space-y-3 text-xs">
            <!-- Sélecteur de Langage -->
            <div class="flex items-center justify-between text-[#8b949e]">
              <div class="flex items-center gap-1.5 font-mono text-[11px]">
                <button
                  v-for="lang in ['node', 'python', 'php', 'go']"
                  :key="lang"
                  @click="activeCodeLang = lang"
                  class="px-2.5 py-1 rounded transition uppercase cursor-pointer"
                  :class="activeCodeLang === lang ? 'bg-[#161b22] text-emerald-400 font-bold border border-[#30363d]' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
                >
                  {{ lang === 'node' ? 'Node.js' : lang }}
                </button>
              </div>

              <button
                @click="copyText(currentCodeSnippet, 'Code copié dans le presse-papier !')"
                class="px-2.5 py-1 rounded bg-[#161b22] text-[#f0f6fc] border border-[#21262d] text-[10px] font-mono flex items-center gap-1 hover:bg-[#1f242c] cursor-pointer"
              >
                <UIcon name="i-heroicons-clipboard-document" class="w-3 h-3" />
                <span>COPIER LE CODE</span>
              </button>
            </div>

            <pre class="p-3.5 bg-[#08090d] border border-[#21262d] rounded-lg text-emerald-400 text-xs font-mono overflow-x-auto leading-relaxed">{{ currentCodeSnippet }}</pre>
          </div>
        </div>

        <!-- Pied de Modal -->
        <div class="flex items-center justify-between pt-4 border-t border-[#21262d] text-xs font-mono">
          <NuxtLink
            :to="`/events?endpoint_id=${selectedEndpoint.id}`"
            class="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5 transition"
          >
            <UIcon name="i-heroicons-queue-list" class="w-4 h-4" />
            <span>Consulter les événements livrés à cette cible</span>
          </NuxtLink>

          <div class="flex items-center gap-2">
            <button
              @click="handleToggleActive(selectedEndpoint)"
              :disabled="togglingActive"
              class="px-3 py-1.5 rounded text-xs border transition cursor-pointer"
              :class="selectedEndpoint.is_active ? 'bg-amber-500/10 text-amber-300 border-amber-500/30 hover:bg-amber-500/20' : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'"
            >
              {{ selectedEndpoint.is_active ? 'METTRE EN PAUSE' : 'RÉACTIVER' }}
            </button>
            <button
              @click="showDetailsModal = false"
              class="px-3.5 py-1.5 rounded bg-[#161b22] text-[#8b949e] hover:text-[#f0f6fc] border border-[#21262d] cursor-pointer"
            >
              FERMER
            </button>
          </div>
        </div>
      </div>
    </UModal>

    <!-- Modal Déclaration d'Endpoint -->
    <UModal v-model="showCreateModal">
      <div class="p-6 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-4 font-mono">
        <div class="flex items-center justify-between border-b border-[#21262d] pb-3">
          <div class="flex items-center gap-2">
            <div class="w-6 h-6 rounded bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <UIcon name="i-heroicons-plus" class="w-3.5 h-3.5" />
            </div>
            <h3 class="text-xs font-bold uppercase tracking-wider text-[#f0f6fc]">Déclarer une Nouvelle Destination</h3>
          </div>
          <button @click="showCreateModal = false" class="text-[#8b949e] hover:text-[#f0f6fc] p-1">
            <UIcon name="i-heroicons-x-mark" class="w-4 h-4" />
          </button>
        </div>

        <form @submit.prevent="handleCreateEndpoint" class="space-y-4 text-xs font-sans">
          <div>
            <label class="block text-[11px] font-semibold text-[#f0f6fc] mb-1">Nom du service récepteur</label>
            <input
              v-model="form.name"
              placeholder="ex: Facturation Stripe, Microservice Commandes, webhook.site"
              class="w-full bg-[#161b22] border border-[#30363d] rounded p-2 text-xs font-mono text-[#f0f6fc] focus:border-emerald-500 focus:outline-none"
              required
              autofocus
            />
            <span class="text-[10px] text-[#8b949e] mt-1 block">Un libellé clair pour identifier la destination dans vos journaux.</span>
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-[#f0f6fc] mb-1">URL de destination (Webhook URL)</label>
            <input
              v-model="form.url"
              type="url"
              placeholder="https://api.votre-domaine.com/webhooks/listener"
              class="w-full bg-[#161b22] border border-[#30363d] rounded p-2 text-xs font-mono text-[#f0f6fc] focus:border-emerald-500 focus:outline-none"
              required
            />
            <span class="text-[10px] text-[#8b949e] mt-1 block">
              L'adresse HTTP/HTTPS qui recevra les requêtes POST contenant le payload.
            </span>
          </div>

          <div>
            <div class="flex items-center justify-between mb-1">
              <label class="block text-[11px] font-semibold text-[#f0f6fc]">Secret de Signature HMAC</label>
              <button type="button" class="text-[10px] text-emerald-400 hover:underline cursor-pointer font-mono" @click="generateRandomSecret">
                GÉNÉRER UN AUTRE SECRET
              </button>
            </div>
            <div class="relative">
              <input
                v-model="form.secret"
                :type="showSecret ? 'text' : 'password'"
                class="w-full bg-[#161b22] border border-[#30363d] rounded p-2 pr-9 text-xs font-mono text-emerald-400 focus:border-emerald-500 focus:outline-none"
                required
              />
              <button
                type="button"
                tabindex="-1"
                @click="showSecret = !showSecret"
                class="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8b949e] hover:text-[#f0f6fc]"
              >
                <UIcon :name="showSecret ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'" class="w-3.5 h-3.5" />
              </button>
            </div>
            <span class="text-[10px] text-[#8b949e] mt-1 block">
              Généré automatiquement par EventOps pour signer cryptographiquement chaque requête.
            </span>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-[#21262d] font-mono">
            <button
              type="button"
              @click="showCreateModal = false"
              class="px-3.5 py-1.5 rounded bg-[#161b22] text-[#8b949e] hover:text-[#f0f6fc] text-xs transition cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              :disabled="creating"
              class="px-4 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
            >
              {{ creating ? 'Enregistrement...' : 'Créer la destination' }}
            </button>
          </div>
        </form>
      </div>
    </UModal>

    <!-- Modal Confirmation Suppression -->
    <ConfirmModal
      v-model="showDeleteConfirm"
      title="Supprimer la destination"
      description="Cette action est irréversible. La destination sera définitivement retirée ainsi que l'historique associé."
      :target="endpointToDelete ? `${endpointToDelete.name} (${endpointToDelete.url})` : ''"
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

const endpoints = ref<any[]>([]);
const totalEndpoints = ref(0);
const loading = ref(false);
const creating = ref(false);
const limit = ref(20);
const offset = ref(0);

const searchQuery = ref('');
const filterCircuit = ref('');
const filterActive = ref('');

const stats = ref({
  total: 0,
  active: 0,
  closed: 0,
  tripped: 0,
});

const circuitTabs = [
  { label: 'Tous', value: '' },
  { label: 'Sains', value: 'CLOSED', dotClass: 'bg-emerald-400' },
  { label: 'Coupés (OPEN)', value: 'OPEN', dotClass: 'bg-rose-400 animate-pulse' },
  { label: 'En test', value: 'HALF_OPEN', dotClass: 'bg-amber-400' },
];

const hasActiveFilters = computed(() => {
  return !!(searchQuery.value.trim() || filterCircuit.value || filterActive.value);
});

const getCircuitTabLabel = (val: string) => {
  const tab = circuitTabs.find((t) => t.value === val);
  return tab ? tab.label : val;
};

const resetFilters = () => {
  searchQuery.value = '';
  filterCircuit.value = '';
  filterActive.value = '';
  offset.value = 0;
  fetchEndpoints();
};

const toggleActiveFilter = (val: string) => {
  filterActive.value = filterActive.value === val ? '' : val;
  offset.value = 0;
  fetchEndpoints();
};

const toggleCircuitFilter = (val: string) => {
  filterCircuit.value = filterCircuit.value === val ? '' : val;
  offset.value = 0;
  fetchEndpoints();
};

const selectCircuitFilter = (val: string) => {
  filterCircuit.value = val;
  offset.value = 0;
  fetchEndpoints();
};

const handleSearchSubmit = () => {
  offset.value = 0;
  fetchEndpoints();
};

const clearSearch = () => {
  searchQuery.value = '';
  offset.value = 0;
  fetchEndpoints();
};

const handleFilterActiveChange = () => {
  offset.value = 0;
  fetchEndpoints();
};

const clearCircuitFilter = () => {
  filterCircuit.value = '';
  offset.value = 0;
  fetchEndpoints();
};

const clearActiveFilter = () => {
  filterActive.value = '';
  offset.value = 0;
  fetchEndpoints();
};

const showCreateModal = ref(false);
const showDetailsModal = ref(false);
const selectedEndpoint = ref<any>(null);
const detailActiveTab = ref<'security' | 'circuit' | 'code'>('security');
const activeCodeLang = ref<string>('node');
const showModalSecret = ref(false);
const secretCopied = ref(false);
const togglingActive = ref(false);
const showGuide = ref(true);
const testingEndpointId = ref<string | null>(null);

const showDeleteConfirm = ref(false);
const endpointToDelete = ref<any>(null);
const isDeleting = ref(false);

const form = reactive({
  name: '',
  url: '',
  secret: '',
  maxRetries: 5,
  retryIntervalMs: 1000,
});
const showSecret = ref(false);

const brokenCount = computed(() => {
  return stats.value.tripped;
});

const generateRandomSecret = () => {
  const chars = '0123456789abcdef';
  let rand = '';
  for (let i = 0; i < 48; i++) {
    rand += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  form.secret = `whsec_${rand}`;
};

const openCreateModal = () => {
  form.name = '';
  form.url = '';
  showSecret.value = false;
  generateRandomSecret();
  showCreateModal.value = true;
};

const openDetails = (ep: any) => {
  selectedEndpoint.value = { ...ep };
  showModalSecret.value = false;
  secretCopied.value = false;
  detailActiveTab.value = 'security';
  activeCodeLang.value = 'node';
  showDetailsModal.value = true;
};

const copySecret = async (secret: string) => {
  await copyText(secret, 'Secret HMAC copié !');
  secretCopied.value = true;
  setTimeout(() => {
    secretCopied.value = false;
  }, 2500);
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

const fetchEndpoints = async () => {
  try {
    loading.value = true;
    let url = `/api/v1/endpoints?limit=${limit.value}&offset=${offset.value}`;
    if (searchQuery.value.trim()) url += `&search=${encodeURIComponent(searchQuery.value.trim())}`;
    if (filterCircuit.value) url += `&circuit_state=${filterCircuit.value}`;
    if (filterActive.value) url += `&is_active=${filterActive.value}`;

    const res = await apiFetch<any>(url);
    endpoints.value = res.endpoints;
    totalEndpoints.value = res.total ?? res.endpoints.length;
    if (res.stats) {
      stats.value = res.stats;
    }
    if (selectedEndpoint.value) {
      const updated = endpoints.value.find((e) => e.id === selectedEndpoint.value.id);
      if (updated) selectedEndpoint.value = { ...updated };
    }
  } catch (err) {
    console.error('Erreur endpoints :', err);
  } finally {
    loading.value = false;
  }
};

const handleCreateEndpoint = async () => {
  try {
    creating.value = true;
    await apiFetch('/api/v1/endpoints', {
      method: 'POST',
      body: {
        name: form.name,
        url: form.url,
        secret: form.secret,
      },
    });

    toast.add({
      title: 'Destination déclarée avec succès',
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });

    showCreateModal.value = false;
    await fetchEndpoints();
  } catch (err: any) {
    toast.add({
      title: 'Erreur de création',
      description: err?.data?.error?.message || 'Impossible de créer cet endpoint.',
      color: 'red',
    });
  } finally {
    creating.value = false;
  }
};

const handleToggleActive = async (ep: any) => {
  try {
    togglingActive.value = true;
    const nextState = !ep.is_active;
    await apiFetch(`/api/v1/endpoints/${ep.id}`, {
      method: 'PATCH',
      body: { is_active: nextState },
    });
    toast.add({
      title: nextState ? 'Destination activée' : 'Destination mise en pause',
      color: 'emerald',
    });
    await fetchEndpoints();
  } catch (err: any) {
    toast.add({
      title: 'Erreur',
      description: 'Action impossible.',
      color: 'red',
    });
  } finally {
    togglingActive.value = false;
  }
};

const handleResetCircuit = async (endpointId: string) => {
  try {
    await apiFetch(`/api/v1/endpoints/${endpointId}/reset-circuit`, {
      method: 'POST',
    });
    toast.add({
      title: 'Coupe-circuit réarmé',
      description: 'Le trafic nominal (CLOSED) est rétabli pour cette cible.',
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });
    await fetchEndpoints();
  } catch (err: any) {
    toast.add({
      title: 'Erreur lors du rétablissement',
      description: err?.data?.error?.message || 'Action impossible.',
      color: 'red',
    });
  }
};

const handleResetCircuitFromModal = async (endpointId: string) => {
  await handleResetCircuit(endpointId);
};

const handleSendTestWebhook = async (ep: any) => {
  try {
    testingEndpointId.value = ep.id;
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

    toast.add({
      title: 'Webhook test envoyé !',
      description: `Événement accepté (ID: ${res.event_id?.slice(0, 8)}...). Livraison en cours.`,
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });
    await fetchEndpoints();
  } catch (err: any) {
    toast.add({
      title: 'Échec de l\'envoi test',
      description: err?.data?.error?.message || 'Erreur lors de l\'injection de l\'événement test.',
      color: 'red',
    });
  } finally {
    testingEndpointId.value = null;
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
    await apiFetch(`/api/v1/endpoints/${endpointToDelete.value.id}`, { method: 'DELETE' });
    toast.add({ title: 'Endpoint supprimé', color: 'emerald' });
    if (selectedEndpoint.value?.id === endpointToDelete.value.id) {
      showDetailsModal.value = false;
    }
    showDeleteConfirm.value = false;
    await fetchEndpoints();
  } catch (err: any) {
    toast.add({ title: 'Erreur de suppression', color: 'red' });
  } finally {
    isDeleting.value = false;
  }
};

const getCircuitHumanLabel = (state: string) => {
  switch (state) {
    case 'OPEN':
      return 'Coupé (Disjoncteur ouvert)';
    case 'HALF_OPEN':
      return 'Test de rétablissement';
    case 'CLOSED':
    default:
      return 'Sain (Trafic nominal)';
  }
};

const getCircuitDescription = (state: string) => {
  switch (state) {
    case 'OPEN':
      return 'Trafic suspendu après 5 échecs consécutifs. La cible est protégée.';
    case 'HALF_OPEN':
      return 'Envoi de requêtes sondes pour mesurer la reprise de la cible.';
    case 'CLOSED':
    default:
      return 'Trafic normal. Le serveur cible répond sans encombre.';
  }
};

const getCircuitIcon = (state: string) => {
  switch (state) {
    case 'OPEN':
      return 'i-heroicons-exclamation-triangle';
    case 'HALF_OPEN':
      return 'i-heroicons-arrow-path';
    case 'CLOSED':
    default:
      return 'i-heroicons-check-circle';
  }
};

const getCircuitBadgeClass = (state: string) => {
  switch (state) {
    case 'OPEN':
      return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
    case 'HALF_OPEN':
      return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
    case 'CLOSED':
    default:
      return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
  }
};

const getCircuitTextColor = (state: string) => {
  switch (state) {
    case 'OPEN':
      return 'text-rose-400 font-semibold';
    case 'HALF_OPEN':
      return 'text-amber-400 font-semibold';
    case 'CLOSED':
    default:
      return 'text-emerald-400 font-semibold';
  }
};

const getSegmentClass = (segmentIndex: number, failureCount: number) => {
  if (segmentIndex <= failureCount) {
    if (failureCount >= 5) return 'bg-rose-500 border-rose-400';
    if (failureCount >= 3) return 'bg-amber-500 border-amber-400';
    return 'bg-yellow-500 border-yellow-400';
  }
  return 'bg-[#161b22] border-[#21262d]';
};

const currentCodeSnippet = computed(() => {
  const sec = selectedEndpoint.value?.secret || 'whsec_votre_secret';
  switch (activeCodeLang.value) {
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

onMounted(() => {
  fetchEndpoints();
});
</script>
