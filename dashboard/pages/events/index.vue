<template>
  <div class="space-y-6">
    <!-- En-tête de Section avec Synthèse Opérationnelle -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#21262d]">
      <div>
        <div class="flex items-center gap-2.5">
          <h1 class="text-base font-semibold text-[#f0f6fc] tracking-tight">
            Journal & Cycle de Vie des Webhooks
          </h1>
          <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-semibold">
            REGISTRE
          </span>
        </div>
        <p class="text-xs text-[#8b949e] mt-1 font-sans">
          Traçabilité complète des webhooks ingérés, chronologie des réessais, latences réseau et inspection des payloads.
        </p>
      </div>

      <div class="flex items-center gap-2">
        <!-- Rejouer toute la DLQ si l'onglet DLQ est sélectionné -->
        <button
          v-if="canOperate && filterStatus === 'DEAD_LETTER' && events.length > 0"
          @click="promptMassReplayDlq"
          :disabled="replayingMass"
          class="text-xs font-mono px-3 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold flex items-center gap-1.5 transition shadow-sm cursor-pointer disabled:opacity-50"
          title="Reprogrammer l'ensemble des événements en échec définitif de la DLQ"
        >
          <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" :class="{ 'animate-spin': replayingMass }" />
          <span>Rejouer toute la file DLQ</span>
        </button>

        <button
          @click="fetchEvents"
          :disabled="loading"
          class="text-xs font-mono px-3 py-1.5 rounded bg-[#161b22] hover:bg-[#1f242c] text-[#f0f6fc] border border-[#30363d] flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
        >
          <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" :class="{ 'animate-spin': loading }" />
          <span>Actualiser</span>
        </button>
      </div>
    </div>

    <!-- Barre de Filtrage & Recherche Haute Précision -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg p-3 space-y-3">
      <!-- Ligne 1 : Barre de Recherche extensible + Sélecteur de Destination -->
      <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <!-- Champ de Recherche extensible -->
        <div class="relative flex-1">
          <UIcon name="i-heroicons-magnifying-glass" class="w-3.5 h-3.5 text-[#6e7681] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            v-model="searchQuery"
            placeholder="Rechercher par identifiant UUID, type d'événement ou clé d'idempotence..."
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

        <!-- Sélecteur de Destination avec icône -->
        <div class="relative w-full sm:w-64 shrink-0">
          <UIcon name="i-heroicons-paper-airplane" class="w-3.5 h-3.5 text-[#6e7681] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            v-model="selectedEndpoint"
            @change="handleEndpointChange"
            class="w-full bg-[#161b22] border border-[#30363d] rounded-md pl-8 pr-3 py-1.5 text-xs font-mono text-[#f0f6fc] focus:border-emerald-500 focus:outline-none cursor-pointer transition shadow-inner"
          >
            <option value="">Toutes les destinations</option>
            <option v-for="ep in endpoints" :key="ep.id" :value="ep.id">
              {{ ep.name }}
            </option>
          </select>
        </div>
      </div>

      <!-- Ligne 2 : Piste Segmentée des Statuts & Compteur de Résultats -->
      <div class="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 pt-2 border-t border-[#21262d]/60">
        <!-- Piste Segmentée Encastrée -->
        <div class="inline-flex flex-wrap items-center gap-1 bg-[#090b0e] p-1 rounded-lg border border-[#21262d] text-xs font-mono shadow-inner">
          <div class="flex items-center gap-1.5 px-2 py-0.5 text-[#6e7681] text-[11px] font-medium uppercase tracking-wider select-none shrink-0 border-r border-[#21262d] mr-0.5 pr-2">
            <UIcon name="i-heroicons-funnel" class="w-3.5 h-3.5 text-emerald-400" />
            <span class="font-semibold text-[#8b949e]">Statut</span>
          </div>

          <button
            v-for="tab in statusTabs"
            :key="tab.value"
            @click="selectStatusFilter(tab.value)"
            class="px-2.5 py-1 rounded-md text-[11px] font-medium transition cursor-pointer flex items-center gap-1.5 shrink-0"
            :class="filterStatus === tab.value
              ? 'bg-[#1c2128] text-[#f0f6fc] border border-[#30363d] shadow-xs font-semibold'
              : 'text-[#8b949e] hover:text-[#f0f6fc] hover:bg-[#161b22]/70 border border-transparent'"
          >
            <span v-if="tab.dotClass" class="w-1.5 h-1.5 rounded-full" :class="tab.dotClass"></span>
            <span>{{ tab.label }}</span>
          </button>
        </div>

        <!-- Indicateur discret de volume répertorié -->
        <div class="text-[11px] font-mono text-[#6e7681] self-center md:self-auto">
          <span class="text-[#f0f6fc] font-semibold">{{ totalEvents }}</span> événement{{ totalEvents > 1 ? 's' : '' }} répertorié{{ totalEvents > 1 ? 's' : '' }}
        </div>
      </div>

      <!-- Bandeau récapitulatif des Filtres Actifs (s'affiche uniquement si un filtre est actif) -->
      <div v-if="hasActiveFilters" class="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#21262d] text-xs font-mono">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-[10px] text-amber-400 font-bold uppercase tracking-wider flex items-center gap-1">
            <span class="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>
            Filtres actifs :
          </span>

          <!-- Badge Statut actif -->
          <span
            v-if="filterStatus"
            class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#161b22] text-[#f0f6fc] border border-[#30363d] text-[11px]"
          >
            <span class="text-[#8b949e]">Statut :</span>
            <span class="font-medium">{{ selectedStatusLabel }}</span>
            <button
              @click="clearStatusFilter"
              class="text-[#8b949e] hover:text-rose-400 ml-0.5 transition cursor-pointer"
              title="Retirer ce filtre"
            >
              <UIcon name="i-heroicons-x-mark" class="w-3 h-3" />
            </button>
          </span>

          <!-- Badge Destination active -->
          <span
            v-if="selectedEndpoint"
            class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#161b22] text-[#f0f6fc] border border-[#30363d] text-[11px]"
          >
            <span class="text-[#8b949e]">Destination :</span>
            <span class="font-medium">{{ selectedEndpointName }}</span>
            <button
              @click="clearEndpointFilter"
              class="text-[#8b949e] hover:text-rose-400 ml-0.5 transition cursor-pointer"
              title="Retirer ce filtre"
            >
              <UIcon name="i-heroicons-x-mark" class="w-3 h-3" />
            </button>
          </span>

          <!-- Badge Recherche active -->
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
        </div>

        <!-- Bouton Tout réinitialiser -->
        <button
          @click="resetAllFilters"
          class="px-2 py-1 rounded bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f0f6fc] border border-[#30363d] text-[11px] flex items-center gap-1.5 transition cursor-pointer"
        >
          <UIcon name="i-heroicons-arrow-path" class="w-3 h-3" />
          <span>Réinitialiser tous les filtres</span>
        </button>
      </div>
    </div>

    <!-- Tableau Haute Densité des Événements -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg overflow-hidden">
      <!-- État de Chargement -->
      <div v-if="loading" class="p-12 text-center text-xs font-mono text-[#8b949e] flex flex-col items-center justify-center gap-3">
        <UIcon name="i-heroicons-arrow-path" class="w-5 h-5 animate-spin text-emerald-400" />
        <span>Interrogation du registre des événements...</span>
      </div>

      <!-- État Vierge Didactique (Zero State) -->
      <div v-else-if="events.length === 0" class="p-12 text-center font-sans space-y-4 max-w-lg mx-auto">
        <div class="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
          <UIcon name="i-heroicons-inbox" class="w-6 h-6" />
        </div>
        <div>
          <h3 class="text-sm font-semibold text-[#f0f6fc]">
            {{ hasActiveFilters ? 'Aucun événement ne correspond à vos filtres' : 'Aucun webhook ingéré pour le moment' }}
          </h3>
          <p class="text-xs text-[#8b949e] mt-1.5 leading-relaxed">
            <template v-if="hasActiveFilters">
              Aucun webhook ne correspond aux critères sélectionnés. Essayez d'ajuster le statut, la destination ou d'effacer les mots-clés de recherche.
            </template>
            <template v-else>
              Pour envoyer un webhook à EventOps, votre backend appelle l'API d'ingestion avec votre clé d'API. EventOps l'enregistre de manière atomique et l'expédie immédiatement vers la destination choisie.
            </template>
          </p>
        </div>

        <div v-if="hasActiveFilters" class="pt-2">
          <button
            @click="resetAllFilters"
            class="px-3.5 py-1.5 rounded-md bg-[#161b22] hover:bg-[#21262d] text-[#f0f6fc] border border-[#30363d] text-xs font-mono inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" />
            <span>Réinitialiser les filtres</span>
          </button>
        </div>

        <div v-else-if="endpoints.length > 0" class="pt-2">
          <button
            @click="sendDemoWebhook"
            :disabled="sendingDemo"
            class="px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
          >
            <UIcon v-if="sendingDemo" name="i-heroicons-arrow-path" class="w-4 h-4 animate-spin" />
            <UIcon v-else name="i-heroicons-paper-airplane" class="w-4 h-4" />
            <span>{{ sendingDemo ? 'Envoi en cours...' : 'Injecter un événement test de démonstration' }}</span>
          </button>
        </div>
      </div>

      <!-- Tableau des Événements -->
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-xs font-mono border-collapse">
          <thead>
            <tr class="border-b border-[#21262d] bg-[#090b0e] text-[10px] text-[#6e7681] uppercase tracking-wider">
              <th class="py-2.5 px-3">Statut de Livraison</th>
              <th class="py-2.5 px-3">Type & Idempotence</th>
              <th class="py-2.5 px-3">Destination Cible</th>
              <th class="py-2.5 px-3 text-center">Tentatives</th>
              <th class="py-2.5 px-3">Horodatage d'Arrivée</th>
              <th class="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[#21262d]">
            <tr
              v-for="ev in events"
              :key="ev.id"
              class="hover:bg-[#161b22]/60 transition cursor-pointer group"
              @click="openEventDetails(ev.id)"
            >
              <!-- Statut Humain (Indicateur Passif - Zéro confusion avec un bouton) -->
              <td class="py-3 px-3 whitespace-nowrap">
                <div
                  class="inline-flex items-center gap-2 text-xs font-sans text-[#c9d1d9] cursor-default select-none"
                  :title="getStatusDescription(ev.status)"
                >
                  <span
                    class="w-2 h-2 rounded-full shrink-0"
                    :class="getStatusDotClass(ev.status)"
                  ></span>
                  <span class="font-medium">{{ getStatusHumanLabel(ev.status) }}</span>
                </div>
              </td>

              <!-- Type d'Événement & Clé d'Idempotence -->
              <td class="py-3 px-3">
                <div class="space-y-0.5">
                  <div class="font-bold text-[#f0f6fc] flex items-center gap-2">
                    <span class="truncate max-w-[200px]">{{ ev.event_type }}</span>
                    <span class="text-[10px] font-normal text-[#6e7681]">#{{ ev.id.slice(0, 8) }}</span>
                  </div>
                  <div v-if="ev.idempotency_key" class="text-[10px] text-[#8b949e] flex items-center gap-1 truncate max-w-[240px]">
                    <span class="text-[#6e7681]">clé :</span>
                    <span class="text-teal-400 select-all font-mono">{{ ev.idempotency_key }}</span>
                  </div>
                </div>
              </td>

              <!-- Destination Cible -->
              <td class="py-3 px-3">
                <div class="space-y-0.5">
                  <span class="font-medium text-[#f0f6fc] block truncate max-w-[180px]">{{ ev.endpoint_name }}</span>
                  <span class="text-[11px] text-[#6e7681] block truncate max-w-[220px]" :title="ev.endpoint_url">
                    {{ ev.endpoint_url }}
                  </span>
                </div>
              </td>

              <!-- Tentatives & Progression -->
              <td class="py-3 px-3 text-center whitespace-nowrap">
                <div class="inline-flex flex-col items-center gap-1">
                  <span class="tabular-nums font-semibold" :class="ev.attempts_count >= ev.max_retries ? 'text-rose-400' : 'text-[#f0f6fc]'">
                    {{ ev.attempts_count }} / {{ ev.max_retries }}
                  </span>
                  <!-- Info si réessai planifié -->
                  <span v-if="ev.status === 'PENDING' && ev.next_retry_at" class="text-[9px] text-amber-400/90 font-mono">
                    {{ formatCountdown(ev.next_retry_at) }}
                  </span>
                </div>
              </td>

              <!-- Horodatage d'arrivée -->
              <td class="py-3 px-3 text-[#8b949e] text-[11px] whitespace-nowrap tabular-nums">
                {{ formatDate(ev.created_at) }}
              </td>

              <!-- Actions Directes (Vrais Boutons de Contrôle) -->
              <td class="py-3 px-3 text-right whitespace-nowrap" @click.stop>
                <div class="flex items-center justify-end gap-2">
                  <button
                    v-if="canOperate && (ev.status === 'DEAD_LETTER' || ev.status === 'FAILED')"
                    class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono font-semibold text-white bg-rose-600 hover:bg-rose-500 active:scale-95 shadow-xs transition-all cursor-pointer"
                    title="Forcer la réexpédition immédiate de ce webhook"
                    @click="handleReplay(ev.id)"
                  >
                    <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" />
                    <span>Rejouer</span>
                  </button>

                  <button
                    class="p-1.5 rounded-md text-[#8b949e] hover:text-[#f0f6fc] bg-[#161b22] hover:bg-[#21262d] border border-[#30363d]/60 hover:border-[#484f58] active:scale-95 shadow-xs transition-all cursor-pointer"
                    title="Inspecter le payload et la chronologie des tentatives"
                    @click="openEventDetails(ev.id)"
                  >
                    <UIcon name="i-heroicons-eye" class="w-3.5 h-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination Technique -->
      <div class="p-3 border-t border-[#21262d] bg-[#090b0e] flex items-center justify-between text-xs font-mono text-[#8b949e]">
        <div>Total : <strong class="text-[#f0f6fc]">{{ totalEvents }}</strong> événements</div>
        <div class="flex items-center gap-2">
          <button
            :disabled="offset === 0"
            @click="offset = Math.max(0, offset - limit); fetchEvents()"
            class="px-2.5 py-1 rounded bg-[#161b22] text-[#8b949e] hover:text-[#f0f6fc] disabled:opacity-30 border border-[#21262d] cursor-pointer"
          >
            Précédent
          </button>
          <span class="text-[11px] px-2 text-[#f0f6fc]">Page {{ Math.floor(offset / limit) + 1 }}</span>
          <button
            :disabled="offset + limit >= totalEvents"
            @click="offset += limit; fetchEvents()"
            class="px-2.5 py-1 rounded bg-[#161b22] text-[#8b949e] hover:text-[#f0f6fc] disabled:opacity-30 border border-[#21262d] cursor-pointer"
          >
            Suivant
          </button>
        </div>
      </div>
    </div>

    <!-- Modal d'Inspection Approfondie (Boîte Noire Ouverte) -->
    <UModal v-model="showDetailsModal" :ui="{ width: 'max-w-4xl' }">
      <div v-if="selectedEventData" class="p-6 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-5 font-mono">
        <!-- En-tête Modal -->
        <div class="flex items-start justify-between border-b border-[#21262d] pb-4">
          <div class="space-y-1">
            <div class="flex items-center gap-2.5">
              <h3 class="text-sm font-bold text-[#f0f6fc]">{{ selectedEventData.event.event_type }}</h3>
              <span
                class="px-2.5 py-0.5 rounded text-[10px] font-semibold border"
                :class="getStatusBadgeClass(selectedEventData.event.status)"
              >
                {{ getStatusHumanLabel(selectedEventData.event.status) }}
              </span>
            </div>
            <div class="text-[11px] text-[#6e7681] flex items-center gap-2">
              <span>UUID : <code class="text-[#8b949e]">{{ selectedEventData.event.id }}</code></span>
              <button
                type="button"
                class="text-[#8b949e] hover:text-emerald-400 p-0.5"
                title="Copier l'UUID"
                @click="copyToClipboard(selectedEventData.event.id, 'UUID copié !')"
              >
                <UIcon name="i-heroicons-clipboard-document" class="w-3 h-3" />
              </button>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <button
              v-if="canOperate && (selectedEventData.event.status === 'DEAD_LETTER' || selectedEventData.event.status === 'FAILED')"
              @click="handleReplay(selectedEventData.event.id)"
              :disabled="replayingSingle"
              class="px-3 py-1.5 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer font-semibold"
            >
              <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" :class="{ 'animate-spin': replayingSingle }" />
              <span>Rejouer le webhook</span>
            </button>
            <button @click="showDetailsModal = false" class="text-[#8b949e] hover:text-[#f0f6fc] p-1">
              <UIcon name="i-heroicons-x-mark" class="w-4 h-4" />
            </button>
          </div>
        </div>

        <!-- Onglets Payload & Historique -->
        <div class="space-y-4">
          <div class="flex items-center gap-2 border-b border-[#21262d] pb-2 text-xs">
            <button
              class="px-3 py-1.5 rounded text-xs transition cursor-pointer"
              :class="activeTab === 'attempts' ? 'bg-[#161b22] text-[#f0f6fc] border border-[#30363d] font-semibold' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
              @click="activeTab = 'attempts'"
            >
              <span class="flex items-center gap-1.5">
                <span>Timeline des Tentatives</span>
                <span class="text-[10px] px-1.5 py-0.2 rounded bg-[#090b0e] text-[#8b949e] border border-[#21262d]">
                  {{ selectedEventData.attempts.length }}
                </span>
              </span>
            </button>
            <button
              class="px-3 py-1.5 rounded text-xs transition cursor-pointer"
              :class="activeTab === 'payload' ? 'bg-[#161b22] text-[#f0f6fc] border border-[#30363d] font-semibold' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
              @click="activeTab = 'payload'"
            >
              Charge Utile (JSON Payload)
            </button>
          </div>

          <!-- Tab 1 : Chronologie des Tentatives (Timeline Visuelle) -->
          <div v-if="activeTab === 'attempts'" class="space-y-3 font-sans">
            <div v-if="selectedEventData.attempts.length === 0" class="text-xs text-[#8b949e] p-8 text-center bg-[#08090d] border border-[#21262d] rounded-lg">
              Aucune tentative effectuée pour le moment. L'événement est en file d'attente d'expédition.
            </div>
            <div
              v-for="att in selectedEventData.attempts"
              :key="att.id"
              class="p-4 rounded-lg bg-[#090b0e] border border-[#21262d] space-y-2.5 text-xs font-mono"
            >
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2.5">
                  <span class="font-bold text-[#f0f6fc] text-xs">Tentative #{{ att.attempt_number }}</span>
                  <span class="text-[#30363d]">•</span>
                  <span
                    class="px-2 py-0.5 rounded text-[10px] font-bold border"
                    :class="att.response_status >= 200 && att.response_status < 300
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      : 'bg-rose-500/10 text-rose-400 border-rose-500/30'"
                  >
                    HTTP {{ att.response_status || 'ERREUR RÉSEAU' }}
                  </span>
                  <span class="text-[#30363d]">•</span>
                  <span class="text-sky-400 tabular-nums text-xs font-semibold">{{ att.latency_ms }} ms</span>
                </div>
                <span class="text-[11px] text-[#6e7681] tabular-nums">{{ formatDate(att.created_at || att.attempted_at) }}</span>
              </div>

              <!-- Message d'erreur explicite si échec -->
              <div v-if="att.error_message" class="text-rose-300 bg-rose-950/25 border border-rose-900/40 p-2.5 rounded text-xs font-sans leading-relaxed">
                <strong class="font-semibold text-rose-200">Diagnostic d'échec :</strong> {{ att.error_message }}
              </div>

              <!-- Snippet du corps de réponse reçu de la cible -->
              <div v-if="att.response_body_snippet" class="space-y-1">
                <span class="text-[10px] uppercase tracking-wider text-[#6e7681] font-sans">Réponse renvoyée par le serveur récepteur :</span>
                <pre class="p-2.5 bg-[#08090d] border border-[#21262d] rounded text-[11px] text-[#8b949e] overflow-x-auto max-h-24">{{ att.response_body_snippet }}</pre>
              </div>
            </div>
          </div>

          <!-- Tab 2 : Payload JSON -->
          <div v-if="activeTab === 'payload'" class="space-y-3 font-mono">
            <div class="flex items-center justify-between text-xs text-[#8b949e]">
              <span class="truncate mr-2">Cible : <strong class="text-[#f0f6fc]">{{ selectedEventData.event.endpoint_url }}</strong></span>
              <button
                type="button"
                @click="copyToClipboard(JSON.stringify(selectedEventData.event.payload, null, 2), 'JSON copié !')"
                class="px-2.5 py-1 rounded bg-[#161b22] hover:bg-[#1f242c] text-[#f0f6fc] border border-[#21262d] text-xs flex items-center gap-1 cursor-pointer"
              >
                <UIcon name="i-heroicons-clipboard-document" class="w-3.5 h-3.5" />
                <span>COPIER LE PAYLOAD</span>
              </button>
            </div>
            <pre class="p-3.5 bg-[#08090d] border border-[#21262d] rounded-lg text-xs text-emerald-400 overflow-x-auto max-h-80 leading-relaxed">{{ JSON.stringify(selectedEventData.event.payload, null, 2) }}</pre>
          </div>
        </div>

        <!-- Pied de Modal -->
        <div class="flex items-center justify-between pt-4 border-t border-[#21262d] text-xs font-mono">
          <div class="text-[11px] text-[#8b949e]">
            <span>Clé d'idempotence : </span>
            <code class="text-[#f0f6fc] bg-[#161b22] px-1.5 py-0.5 rounded border border-[#21262d]">
              {{ selectedEventData.event.idempotency_key || 'Aucune (envoi sans clé)' }}
            </code>
          </div>
          <button
            @click="showDetailsModal = false"
            class="px-3.5 py-1.5 rounded bg-[#161b22] text-[#8b949e] hover:text-[#f0f6fc] border border-[#21262d] cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </UModal>

    <!-- Modal Confirmation Rejeu Massif DLQ -->
    <ConfirmModal
      v-model="showDlqConfirmModal"
      title="Rejouer l'ensemble de la Dead-Letter Queue ?"
      message="Cette action va réinitialiser le statut de tous les événements actuellement en échec définitif pour reprogrammer immédiatement leur expédition par le worker. Assurez-vous que l'incident réseau ou l'indisponibilité du serveur récepteur a été résolu."
      confirm-text="Réexpédier toute la DLQ"
      confirm-color="red"
      :loading="replayingMass"
      @confirm="confirmMassReplayDlq"
    />
  </div>
</template>

<script setup lang="ts">
const { apiFetch } = useApi();
const { canOperate } = useAuth();
const toast = useToast();
const route = useRoute();

const events = ref<any[]>([]);
const totalEvents = ref(0);
const loading = ref(false);
const limit = ref(20);
const offset = ref(0);

const searchQuery = ref('');
const selectedEndpoint = ref('');
const filterStatus = ref('');

const endpoints = ref<any[]>([]);

const showDetailsModal = ref(false);
const showDlqConfirmModal = ref(false);
const selectedEventData = ref<any>(null);
const activeTab = ref<'payload' | 'attempts'>('attempts');
const replayingSingle = ref(false);
const replayingMass = ref(false);
const sendingDemo = ref(false);

const statusTabs = [
  { label: 'Tous', value: '' },
  { label: 'Livrés', value: 'DELIVERED', dotClass: 'bg-emerald-400' },
  { label: 'En attente', value: 'PENDING', dotClass: 'bg-amber-400 animate-pulse' },
  { label: 'Lettres mortes (DLQ)', value: 'DEAD_LETTER', dotClass: 'bg-rose-400' },
  { label: 'Échecs', value: 'FAILED', dotClass: 'bg-red-500' },
];

const hasActiveFilters = computed(() => {
  return !!(filterStatus.value || selectedEndpoint.value || searchQuery.value.trim());
});

const selectedStatusLabel = computed(() => {
  const tab = statusTabs.find(t => t.value === filterStatus.value);
  return tab ? tab.label : filterStatus.value;
});

const selectedEndpointName = computed(() => {
  if (!selectedEndpoint.value) return '';
  const ep = endpoints.value.find((e: any) => e.id === selectedEndpoint.value);
  return ep ? ep.name : selectedEndpoint.value;
});

const selectStatusFilter = (val: string) => {
  filterStatus.value = val;
  offset.value = 0;
  fetchEvents();
};

const handleSearchSubmit = () => {
  offset.value = 0;
  fetchEvents();
};

const clearSearch = () => {
  searchQuery.value = '';
  offset.value = 0;
  fetchEvents();
};

const handleEndpointChange = () => {
  offset.value = 0;
  fetchEvents();
};

const clearStatusFilter = () => {
  filterStatus.value = '';
  offset.value = 0;
  fetchEvents();
};

const clearEndpointFilter = () => {
  selectedEndpoint.value = '';
  offset.value = 0;
  fetchEvents();
};

const resetAllFilters = () => {
  filterStatus.value = '';
  selectedEndpoint.value = '';
  searchQuery.value = '';
  offset.value = 0;
  fetchEvents();
};

const fetchEvents = async () => {
  try {
    loading.value = true;
    let url = `/api/v1/events?limit=${limit.value}&offset=${offset.value}`;
    if (filterStatus.value) url += `&status=${filterStatus.value}`;
    if (selectedEndpoint.value) url += `&endpoint_id=${selectedEndpoint.value}`;
    if (searchQuery.value) url += `&search=${encodeURIComponent(searchQuery.value)}`;

    const res = await apiFetch<any>(url);
    events.value = res.events;
    totalEvents.value = res.total;
  } catch (err) {
    console.error('Erreur chargement events :', err);
  } finally {
    loading.value = false;
  }
};

const fetchEndpoints = async () => {
  try {
    const res = await apiFetch<any>('/api/v1/endpoints?all=true');
    endpoints.value = res.endpoints;
  } catch (err) {
    console.error('Erreur chargement endpoints :', err);
  }
};

const openEventDetails = async (id: string) => {
  try {
    showDetailsModal.value = true;
    selectedEventData.value = null;
    const res = await apiFetch<any>(`/api/v1/events/${id}`);
    selectedEventData.value = res;
    activeTab.value = 'attempts';
  } catch (err) {
    toast.add({ title: 'Erreur', description: 'Impossible de charger l\'événement', color: 'red' });
  }
};

const handleReplay = async (id: string) => {
  try {
    replayingSingle.value = true;
    await apiFetch(`/api/v1/events/${id}/replay`, { method: 'POST' });
    toast.add({
      title: 'Rejeu programmé avec succès',
      description: 'Le webhook a été réinjecté dans la file d\'expédition immédiate.',
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });
    await fetchEvents();
    if (showDetailsModal.value && selectedEventData.value) {
      await openEventDetails(id);
    }
  } catch (err: any) {
    toast.add({
      title: 'Échec du rejeu',
      description: err?.data?.error?.message || 'Erreur lors du rejeu.',
      color: 'red',
    });
  } finally {
    replayingSingle.value = false;
  }
};

const promptMassReplayDlq = () => {
  showDlqConfirmModal.value = true;
};

const confirmMassReplayDlq = async () => {
  try {
    replayingMass.value = true;
    const res = await apiFetch<any>('/api/v1/events/replay-dlq', { method: 'POST' });
    toast.add({
      title: 'File DLQ reprogrammée',
      description: `${res.count || 0} événement(s) replacé(s) en file d'attente d'expédition.`,
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });
    showDlqConfirmModal.value = false;
    await fetchEvents();
  } catch (err: any) {
    toast.add({
      title: 'Erreur de rejeu DLQ',
      description: err?.data?.error?.message || 'Impossible de reprogrammer la file DLQ.',
      color: 'red',
    });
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
          customer: {
            name: 'Jean Dupont',
            email: 'jean.dupont@example.com',
          },
          status: 'paid',
        },
      },
    });

    toast.add({
      title: 'Événement de démonstration ingéré !',
      description: `Accepté (ID: ${res.event_id?.slice(0, 8)}...). En cours de livraison.`,
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });

    await fetchEvents();
  } catch (err: any) {
    toast.add({
      title: 'Erreur d\'ingestion',
      description: err?.data?.error?.message || 'Impossible d\'injecter l\'événement de test.',
      color: 'red',
    });
  } finally {
    sendingDemo.value = false;
  }
};

const copyToClipboard = async (text: string, msg: string) => {
  try {
    await navigator.clipboard.writeText(text);
    toast.add({ title: msg, color: 'emerald', timeout: 2000 });
  } catch {
    toast.add({ title: 'Échec de copie', color: 'red' });
  }
};

const getStatusHumanLabel = (status: string) => {
  switch (status) {
    case 'DELIVERED':
      return 'Livré avec succès';
    case 'PENDING':
      return 'En attente de réessai';
    case 'DEAD_LETTER':
      return 'Échec définitif (DLQ)';
    case 'FAILED':
      return 'Échoué';
    case 'PROCESSING':
      return 'Envoi en cours';
    default:
      return status;
  }
};

const getStatusDescription = (status: string) => {
  switch (status) {
    case 'DELIVERED':
      return 'Le serveur cible a répondu avec un code HTTP 2xx.';
    case 'PENDING':
      return 'La tentative précédente a échoué. Un nouvel essai est programmé.';
    case 'DEAD_LETTER':
      return 'Le nombre maximal de 5 tentatives est épuisé.';
    case 'FAILED':
      return 'Livraison impossible ou annulée.';
    default:
      return '';
  }
};

const getStatusBadgeClass = (status: string) => {
  switch (status) {
    case 'DELIVERED':
      return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
    case 'PENDING':
      return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
    case 'DEAD_LETTER':
      return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
    case 'FAILED':
      return 'bg-red-500/10 text-red-400 border-red-500/30';
    case 'PROCESSING':
      return 'bg-sky-500/10 text-sky-400 border-sky-500/30';
    default:
      return 'bg-zinc-800 text-zinc-400 border-zinc-700';
  }
};

const getStatusDotClass = (status: string) => {
  switch (status) {
    case 'DELIVERED':
      return 'bg-emerald-400';
    case 'PENDING':
      return 'bg-amber-400 animate-pulse';
    case 'DEAD_LETTER':
      return 'bg-rose-400';
    case 'FAILED':
      return 'bg-red-500';
    case 'PROCESSING':
      return 'bg-sky-400 animate-spin';
    default:
      return 'bg-zinc-500';
  }
};

const formatCountdown = (isoDate: string) => {
  if (!isoDate) return '';
  const target = new Date(isoDate).getTime();
  const now = Date.now();
  const diffSec = Math.round((target - now) / 1000);
  if (diffSec <= 0) return 'Réessai imminent...';
  if (diffSec < 60) return `Réessai dans ${diffSec}s`;
  const diffMin = Math.round(diffSec / 60);
  return `Réessai dans ~${diffMin}m`;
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
    second: '2-digit',
  });
};

onMounted(async () => {
  if (route.query.status && typeof route.query.status === 'string') {
    filterStatus.value = route.query.status;
  }
  if (route.query.endpoint_id && typeof route.query.endpoint_id === 'string') {
    selectedEndpoint.value = route.query.endpoint_id;
  }
  if (route.query.search && typeof route.query.search === 'string') {
    searchQuery.value = route.query.search;
  }

  await fetchEndpoints();
  if (route.query.id) {
    openEventDetails(route.query.id as string);
  }
  await fetchEvents();
});
</script>
