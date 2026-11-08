<template>
  <div class="space-y-6">
    <!-- Barre Supérieure d'Exploitation -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#21262d]">
      <div>
        <div class="flex items-center gap-2.5">
          <h1 class="text-base font-semibold text-[#f0f6fc] tracking-tight">
            Tour de Contrôle & Supervision
          </h1>
          <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-semibold">
            SRE LIVE CONSOLE
          </span>
        </div>
        <p class="text-xs text-[#8b949e] mt-1 font-sans">
          Moteur de livraison asynchrone, santé des disjoncteurs et télémétrie en temps réel via Server-Sent Events (SSE).
        </p>
      </div>

      <div class="flex items-center gap-2 flex-wrap font-mono">
        <!-- Rejouer la DLQ si présence d'erreurs -->
        <button
          v-if="canOperate && (stats?.dlq_events > 0)"
          @click="handleReplayDlq"
          :disabled="replayingDlq"
          class="text-xs px-3 py-1.5 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
        >
          <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" :class="{ 'animate-spin': replayingDlq }" />
          <span>Rejouer la file DLQ ({{ stats.dlq_events }})</span>
        </button>

        <!-- Injecter un événement test -->
        <button
          v-if="canOperate"
          @click="showTestModal = true"
          class="text-xs px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-sm"
        >
          <UIcon name="i-heroicons-paper-airplane" class="w-3.5 h-3.5" />
          <span>Injecter un webhook test</span>
        </button>

        <!-- Rafraîchir -->
        <button
          @click="fetchStats"
          :disabled="loadingStats"
          class="p-1.5 rounded bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f0f6fc] border border-[#30363d] transition disabled:opacity-50 cursor-pointer"
          title="Actualiser la télémétrie"
        >
          <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" :class="{ 'animate-spin': loadingStats }" />
        </button>
      </div>
    </div>

    <!-- Diagnostic Global de Santé du Système (Diagnostic Banner) -->
    <div
      class="p-3.5 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-sans transition"
      :class="isSystemHealthy
        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
        : 'bg-amber-500/10 border-amber-500/30 text-amber-300'"
    >
      <div class="flex items-center gap-2.5">
        <div
          class="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
          :class="isSystemHealthy ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'"
        >
          <UIcon :name="isSystemHealthy ? 'i-heroicons-check-circle' : 'i-heroicons-exclamation-triangle'" class="w-4 h-4" />
        </div>
        <div>
          <span class="font-bold text-[#f0f6fc] text-xs">
            {{ isSystemHealthy ? 'Tous les systèmes de distribution sont nominaux' : 'Attention : Événements en souffrance ou disjoncteur activé' }}
          </span>
          <p class="text-[11px] text-[#8b949e] mt-0.5">
            {{ isSystemHealthy
              ? `Taux de réussite de ${stats?.success_rate_percent ?? 100}% — Aucune coupure de disjoncteur détectée.`
              : `${stats?.dlq_events ?? 0} webhooks en échec critique (DLQ), ${stats?.tripped_circuits ?? 0} cible protégée par disjoncteur.` }}
          </p>
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <NuxtLink
          v-if="(stats?.dlq_events ?? 0) > 0"
          to="/events?status=DEAD_LETTER"
          class="px-2.5 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[11px] font-mono flex items-center gap-1 transition"
        >
          <span>Examiner la DLQ ({{ stats.dlq_events }})</span>
          <UIcon name="i-heroicons-arrow-right" class="w-3 h-3" />
        </NuxtLink>
        <NuxtLink
          to="/endpoints"
          class="px-2.5 py-1 rounded bg-[#161b22] hover:bg-[#21262d] text-[#f0f6fc] border border-[#30363d] text-[11px] font-mono flex items-center gap-1 transition"
        >
          <span>Gérer les destinations</span>
          <UIcon name="i-heroicons-arrow-right" class="w-3 h-3" />
        </NuxtLink>
      </div>
    </div>

    <!-- Guide de Prise en Main Rapide (Masquable avec persistance) -->
    <div v-if="showQuickstart && (stats?.total_events ?? 0) < 5" class="p-4 rounded-lg bg-[#0d1117] border border-[#21262d] text-xs font-sans space-y-3 relative">
      <div class="flex items-center justify-between">
        <h3 class="font-semibold text-[#f0f6fc] flex items-center gap-2">
          <UIcon name="i-heroicons-rocket-launch" class="w-4 h-4 text-emerald-400" />
          <span>Guide de Démarrage Rapide : Expédiez votre premier webhook</span>
        </h3>
        <button @click="dismissQuickstart" class="text-[#8b949e] hover:text-[#f0f6fc] p-0.5 cursor-pointer" title="Masquer le guide">
          <UIcon name="i-heroicons-x-mark" class="w-3.5 h-3.5" />
        </button>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
        <div class="p-3 bg-[#161b22] rounded-md border border-[#21262d] space-y-1">
          <div class="font-mono text-emerald-400 font-bold text-[11px]">Étape 1</div>
          <div class="font-semibold text-[#f0f6fc]">Déclarer une Destination</div>
          <p class="text-[#8b949e] text-[11px] leading-relaxed">
            Renseignez l'URL réceptrice où livrer vos webhooks. Un secret HMAC unique sera généré automatiquement.
          </p>
          <NuxtLink to="/endpoints" class="text-emerald-400 hover:underline text-[11px] block pt-1 font-mono">
            Créer un endpoint ➔
          </NuxtLink>
        </div>

        <div class="p-3 bg-[#161b22] rounded-md border border-[#21262d] space-y-1">
          <div class="font-mono text-emerald-400 font-bold text-[11px]">Étape 2</div>
          <div class="font-semibold text-[#f0f6fc]">Générer une Clé d'API</div>
          <p class="text-[#8b949e] text-[11px] leading-relaxed">
            Créez une clé d'accès sécurisée pour autoriser vos microservices à injecter des événements dans la file.
          </p>
          <NuxtLink to="/api-keys" class="text-emerald-400 hover:underline text-[11px] block pt-1 font-mono">
            Générer une clé ➔
          </NuxtLink>
        </div>

        <div class="p-3 bg-[#161b22] rounded-md border border-[#21262d] space-y-1">
          <div class="font-mono text-emerald-400 font-bold text-[11px]">Étape 3</div>
          <div class="font-semibold text-[#f0f6fc]">Tester l'Acheminement</div>
          <p class="text-[#8b949e] text-[11px] leading-relaxed">
            Utilisez le simulateur ci-dessus ou envoyez une requête HTTP cURL pour voir le flux réagir en temps réel.
          </p>
          <button @click="showTestModal = true" class="text-emerald-400 hover:underline text-[11px] block pt-1 font-mono cursor-pointer">
            Ouvrir l'injecteur test ➔
          </button>
        </div>
      </div>
    </div>

    <!-- Bandeau de Télémétrie SRE Unifié (Cartes Interactives 1-Clic vers Journaux) -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg divide-y md:divide-y-0 md:divide-x divide-[#21262d] grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 shadow-sm overflow-hidden font-mono">
      <!-- 1. Total Ingestion -->
      <NuxtLink to="/events" class="p-3.5 hover:bg-[#161b22]/70 transition group block">
        <div class="text-[10px] uppercase tracking-wider text-[#6e7681] group-hover:text-[#f0f6fc] transition">Total Ingestion</div>
        <div class="text-xl font-bold text-[#f0f6fc] mt-1 tabular-nums">{{ stats?.total_events ?? 0 }}</div>
        <div class="text-[10px] font-sans text-[#8b949e] mt-0.5">Accusé de réception (202)</div>
      </NuxtLink>

      <!-- 2. En cours / Backoff -->
      <NuxtLink to="/events?status=PENDING" class="p-3.5 hover:bg-[#161b22]/70 transition group block">
        <div class="text-[10px] uppercase tracking-wider text-[#6e7681] group-hover:text-amber-400 transition">En Cours / Réessai</div>
        <div
          class="text-xl font-bold mt-1 tabular-nums"
          :class="(stats?.pending_events ?? 0) > 0 ? 'text-amber-400' : 'text-[#f0f6fc]'"
        >
          {{ stats?.pending_events ?? 0 }}
        </div>
        <div class="text-[10px] font-sans text-[#8b949e] mt-0.5">Backoff progressif</div>
      </NuxtLink>

      <!-- 3. Taux de Succès -->
      <NuxtLink to="/events?status=DELIVERED" class="p-3.5 hover:bg-[#161b22]/70 transition group block">
        <div class="text-[10px] uppercase tracking-wider text-[#6e7681] group-hover:text-emerald-400 transition">Délivrabilité</div>
        <div class="text-xl font-bold text-emerald-400 mt-1 tabular-nums">
          {{ stats?.success_rate_percent ?? 100 }}%
        </div>
        <div class="text-[10px] font-sans text-[#8b949e] mt-0.5">{{ stats?.delivered_events ?? 0 }} livrés (2xx)</div>
      </NuxtLink>

      <!-- 4. Latence Moyenne -->
      <NuxtLink to="/events" class="p-3.5 hover:bg-[#161b22]/70 transition group block">
        <div class="text-[10px] uppercase tracking-wider text-[#6e7681] group-hover:text-sky-400 transition">Latence Réseau Moy.</div>
        <div class="text-xl font-bold text-sky-400 mt-1 tabular-nums">{{ stats?.avg_latency_ms ?? 0 }} ms</div>
        <div class="text-[10px] font-sans text-[#8b949e] mt-0.5">Sur les 100 derniers</div>
      </NuxtLink>

      <!-- 5. Coupe-Circuits -->
      <NuxtLink to="/endpoints?circuit_state=OPEN" class="p-3.5 hover:bg-[#161b22]/70 transition group block">
        <div class="text-[10px] uppercase tracking-wider text-[#6e7681] group-hover:text-rose-400 transition">Disjoncteurs Ouverts</div>
        <div
          class="text-xl font-bold mt-1 tabular-nums"
          :class="stats?.tripped_circuits > 0 ? 'text-rose-400' : 'text-emerald-400'"
        >
          {{ stats?.tripped_circuits ?? 0 }}
        </div>
        <div class="text-[10px] font-sans mt-0.5" :class="stats?.tripped_circuits > 0 ? 'text-rose-400 font-semibold' : 'text-[#8b949e]'">
          {{ stats?.tripped_circuits > 0 ? 'Cibles protégées' : 'Toutes saines' }}
        </div>
      </NuxtLink>

      <!-- 6. Dead Letter Queue -->
      <NuxtLink
        to="/events?status=DEAD_LETTER"
        class="p-3.5 hover:bg-[#161b22]/70 transition group block"
        :class="stats?.dlq_events > 0 ? 'bg-rose-950/20' : ''"
      >
        <div class="text-[10px] uppercase tracking-wider" :class="stats?.dlq_events > 0 ? 'text-rose-400 font-bold' : 'text-[#6e7681]'">
          Lettres Mortes (DLQ)
        </div>
        <div
          class="text-xl font-bold mt-1 tabular-nums"
          :class="stats?.dlq_events > 0 ? 'text-rose-400 font-bold' : 'text-[#8b949e]'"
        >
          {{ stats?.dlq_events ?? 0 }}
        </div>
        <div class="text-[10px] font-mono mt-0.5" :class="stats?.dlq_events > 0 ? 'text-rose-300 font-semibold' : 'text-[#6e7681]'">
          {{ stats?.dlq_events > 0 ? 'Échecs définitifs' : 'Aucun rejet' }}
        </div>
      </NuxtLink>
    </div>

    <!-- Section Principale : Tableau d'Ingénierie & Terminal Live Telemetry -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 font-mono text-xs">
      <!-- Colonne Gauche (2/3) : Table des Derniers Événements -->
      <div class="lg:col-span-2 space-y-3">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="text-xs font-semibold uppercase tracking-wider text-[#f0f6fc]">Derniers Webhooks Acheminés</span>
            <span class="text-[10px] px-1.5 py-0.2 rounded bg-[#161b22] text-[#8b949e] border border-[#21262d]">{{ recentEvents.length }}</span>
          </div>
          <NuxtLink to="/events" class="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-1 transition">
            <span>Journal complet</span>
            <UIcon name="i-heroicons-arrow-right" class="w-3 h-3" />
          </NuxtLink>
        </div>

        <div class="bg-[#0d1117] border border-[#21262d] rounded-lg overflow-hidden">
          <div v-if="loadingEvents" class="p-8 text-center text-xs text-[#8b949e]">
            <UIcon name="i-heroicons-arrow-path" class="w-4 h-4 animate-spin mx-auto mb-2 text-emerald-400" />
            Lecture du registre d'événements...
          </div>
          <div v-else-if="recentEvents.length === 0" class="p-8 text-center text-xs text-[#8b949e]">
            <UIcon name="i-heroicons-inbox" class="w-8 h-8 text-[#6e7681] mx-auto mb-2" />
            <p class="text-[#f0f6fc] font-semibold">Aucun événement enregistré</p>
            <p class="text-[11px] text-[#6e7681] mt-1">Injectez votre premier webhook pour démarrer la télémétrie.</p>
          </div>
          <div v-else class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="border-b border-[#21262d] bg-[#090b0e] text-[10px] text-[#6e7681] uppercase tracking-wider">
                  <th class="py-2.5 px-3">Statut</th>
                  <th class="py-2.5 px-3">Type & UUID</th>
                  <th class="py-2.5 px-3">Destination Cible</th>
                  <th class="py-2.5 px-3">Date & Heure</th>
                  <th class="py-2.5 px-3 text-right">Essais</th>
                  <th class="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#21262d]">
                <tr
                  v-for="ev in recentEvents"
                  :key="ev.id"
                  class="hover:bg-[#161b22]/50 transition group cursor-pointer"
                  @click="$router.push(`/events?id=${ev.id}`)"
                >
                  <!-- Statut Humain (Indicateur Passif) -->
                  <td class="py-2.5 px-3 whitespace-nowrap">
                    <div class="inline-flex items-center gap-2 text-xs font-sans text-[#c9d1d9] cursor-default select-none">
                      <span class="w-2 h-2 rounded-full shrink-0" :class="getStatusDotClass(ev.status)"></span>
                      <span class="font-medium text-[11px]">{{ getStatusHumanLabel(ev.status) }}</span>
                    </div>
                  </td>

                  <!-- Type & ID -->
                  <td class="py-2.5 px-3 min-w-[140px]">
                    <div class="font-bold text-[#f0f6fc] text-xs truncate">{{ ev.event_type }}</div>
                    <div class="text-[10px] text-[#6e7681] truncate">#{{ ev.id.slice(0, 8) }}</div>
                  </td>

                  <!-- Target Endpoint -->
                  <td class="py-2.5 px-3 text-[#8b949e] truncate max-w-[160px]">
                    <span class="text-[#f0f6fc] font-medium">{{ ev.endpoint_name }}</span>
                  </td>

                  <!-- Date & Heure -->
                  <td class="py-2.5 px-3 text-[#6e7681] text-[11px] tabular-nums whitespace-nowrap">
                    {{ formatDate(ev.created_at) }}
                  </td>

                  <!-- Tentatives -->
                  <td class="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                    <span :class="ev.attempts_count >= ev.max_retries ? 'text-rose-400 font-bold' : 'text-[#8b949e]'">
                      {{ ev.attempts_count }} / {{ ev.max_retries }}
                    </span>
                  </td>

                  <!-- Action Directe -->
                  <td class="py-2.5 px-3 text-right whitespace-nowrap" @click.stop>
                    <NuxtLink
                      :to="`/events?id=${ev.id}`"
                      class="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#f0f6fc] bg-[#161b22] hover:bg-[#21262d] border border-[#30363d]/60 hover:border-[#484f58] active:scale-95 shadow-xs transition-all cursor-pointer"
                      title="Inspecter le payload et les détails d'acheminement"
                    >
                      <span>Inspecter</span>
                      <UIcon name="i-heroicons-arrow-top-right-on-square" class="w-3 h-3 text-[#8b949e]" />
                    </NuxtLink>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Colonne Droite (1/3) : Terminal Live Telemetry SSE -->
      <div class="space-y-3">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="relative flex h-2 w-2">
              <span
                v-if="sseConnected"
                class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"
              ></span>
              <span
                class="relative inline-flex rounded-full h-2 w-2"
                :class="sseConnected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'"
              ></span>
            </span>
            <span class="text-xs font-semibold uppercase tracking-wider text-[#f0f6fc]">Flux SSE en Direct</span>
          </div>
          <div class="flex items-center gap-2">
            <span
              class="text-[9px] font-semibold px-1.5 py-0.2 rounded border"
              :class="sseConnected ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-amber-500/10 text-amber-400 border-amber-500/30'"
            >
              {{ sseConnected ? 'CONNECTÉ' : 'RECONNEXION...' }}
            </span>
            <span class="text-[10px] text-[#6e7681]">{{ liveAttempts.length }} captures</span>
          </div>
        </div>

        <div class="bg-[#08090d] border border-[#21262d] rounded-lg p-2.5 h-[440px] overflow-y-auto space-y-1.5 text-xs">
          <div v-if="liveAttempts.length === 0" class="h-full flex flex-col items-center justify-center text-center p-6 text-[#6e7681]">
            <UIcon name="i-heroicons-signal" class="w-6 h-6 text-[#30363d] mb-2" />
            <div class="text-[#8b949e] text-xs">En attente d'expéditions...</div>
            <div class="text-[10px] text-[#6e7681] mt-1 font-sans">Le worker diffuse chaque essai HTTP en temps réel via Server-Sent Events.</div>
          </div>

          <transition-group name="list" tag="div" class="space-y-1.5">
            <div
              v-for="attempt in liveAttempts"
              :key="attempt.id || attempt.eventId + attempt.attemptNumber"
              class="p-2.5 rounded bg-[#0d1117] border border-[#21262d] hover:border-[#30363d] transition cursor-pointer"
              @click="$router.push(`/events?id=${attempt.eventId}`)"
            >
              <div class="flex items-center justify-between gap-1 text-[11px]">
                <span class="text-[#f0f6fc] font-bold truncate">{{ attempt.eventType }}</span>
                <span
                  class="px-1.5 py-0.2 rounded text-[10px] font-bold border tabular-nums"
                  :class="getHttpStatusBadge(attempt.status)"
                >
                  {{ attempt.status ? `HTTP ${attempt.status}` : 'ERR RÉSEAU' }}
                </span>
              </div>

              <div class="flex items-center justify-between text-[10px] text-[#6e7681] mt-1">
                <span class="truncate max-w-[130px] text-[#8b949e]">{{ attempt.endpointName }}</span>
                <div class="flex items-center gap-2">
                  <span class="text-[#6e7681] tabular-nums">{{ attempt.timestamp }}</span>
                  <span class="tabular-nums font-semibold" :class="attempt.latencyMs > 500 ? 'text-amber-400' : 'text-emerald-400'">
                    {{ attempt.latencyMs }} ms
                  </span>
                </div>
              </div>
            </div>
          </transition-group>
        </div>
      </div>
    </div>

    <!-- Modal d'Injection d'Événement Test -->
    <UModal v-model="showTestModal">
      <div class="p-5 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-4 font-mono text-xs">
        <div class="flex items-center justify-between border-b border-[#21262d] pb-3">
          <div class="flex items-center gap-2">
            <div class="w-5 h-5 rounded bg-[#161b22] border border-[#30363d] flex items-center justify-center text-emerald-400">
              <UIcon name="i-heroicons-paper-airplane" class="w-3 h-3" />
            </div>
            <h3 class="text-xs font-semibold uppercase tracking-wider text-[#f0f6fc]">Injecter un Webhook Test</h3>
          </div>
          <button @click="showTestModal = false" class="text-[#8b949e] hover:text-[#f0f6fc] p-1 cursor-pointer">
            <UIcon name="i-heroicons-x-mark" class="w-4 h-4" />
          </button>
        </div>

        <!-- Alerte si aucun endpoint -->
        <div v-if="endpoints.length === 0" class="p-3 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 space-y-2">
          <p class="font-sans">Aucune destination (endpoint) n'est configurée pour recevoir ce webhook test.</p>
          <NuxtLink
            to="/endpoints"
            class="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-[#161b22] text-[#f0f6fc] border border-[#30363d] text-xs font-mono hover:bg-[#21262d]"
          >
            <span>Créer un premier endpoint</span>
            <UIcon name="i-heroicons-arrow-right" class="w-3.5 h-3.5" />
          </NuxtLink>
        </div>

        <form v-else @submit.prevent="handleSendTestEvent" class="space-y-4 font-mono text-xs">
          <div>
            <label class="block text-[#8b949e] mb-1 font-medium">Destination Cible (Endpoint)</label>
            <select
              v-model="testForm.endpointId"
              class="w-full bg-[#161b22] border border-[#30363d] rounded-md p-2 text-xs font-mono text-[#f0f6fc] focus:border-emerald-500 focus:outline-none cursor-pointer"
              required
            >
              <option value="" disabled>Sélectionner un endpoint destinataire...</option>
              <option v-for="ep in endpoints" :key="ep.id" :value="ep.id">
                {{ ep.name }} ({{ ep.url }}) {{ ep.is_active === false ? '[INACTIF]' : '' }}
              </option>
            </select>
          </div>

          <div>
            <label class="block text-[#8b949e] mb-1 font-medium">Type d'Événement (event_type)</label>
            <input
              v-model="testForm.eventType"
              placeholder="ex: order.created, invoice.paid, user.welcome"
              class="w-full bg-[#161b22] border border-[#30363d] rounded-md px-3 py-1.5 text-xs font-mono text-[#f0f6fc] placeholder-[#6e7681] focus:outline-none focus:border-emerald-500"
              required
            />
          </div>

          <div>
            <label class="block text-[#8b949e] mb-1 font-medium">Charge Utile (JSON Payload)</label>
            <textarea
              v-model="testForm.payloadJson"
              rows="5"
              class="w-full bg-[#090b0e] border border-[#30363d] rounded-md p-2.5 text-xs text-emerald-400 font-mono focus:border-emerald-500 focus:outline-none leading-relaxed"
            ></textarea>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-[#21262d]">
            <button
              type="button"
              @click="showTestModal = false"
              class="px-3 py-1.5 rounded bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f0f6fc] border border-[#30363d] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              :disabled="sendingTest || !testForm.endpointId"
              class="px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            >
              <UIcon v-if="sendingTest" name="i-heroicons-arrow-path" class="w-3.5 h-3.5 animate-spin" />
              <span>{{ sendingTest ? 'Injection en cours...' : 'Injecter dans la file' }}</span>
            </button>
          </div>
        </form>
      </div>
    </UModal>
  </div>
</template>

<script setup lang="ts">
const { apiFetch } = useApi();
const { canOperate } = useAuth();
const toast = useToast();

const stats = ref<any>(null);
const loadingStats = ref(false);
const replayingDlq = ref(false);

const recentEvents = ref<any[]>([]);
const loadingEvents = ref(false);

const endpoints = ref<any[]>([]);
const showTestModal = ref(false);
const sendingTest = ref(false);
const showQuickstart = ref(true);

const liveAttempts = ref<any[]>([]);
const sseConnected = ref(false);
let eventSource: EventSource | null = null;

const testForm = reactive({
  endpointId: '',
  eventType: 'payment.success',
  payloadJson: JSON.stringify(
    {
      payment_id: 'pay_test_9921',
      amount: 49.99,
      currency: 'EUR',
      customer_email: 'client@example.com',
      timestamp: new Date().toISOString(),
    },
    null,
    2
  ),
});

const isSystemHealthy = computed(() => {
  if (!stats.value) return true;
  return (stats.value.dlq_events ?? 0) === 0 && (stats.value.tripped_circuits ?? 0) === 0;
});

const dismissQuickstart = () => {
  showQuickstart.value = false;
  if (typeof window !== 'undefined' && window.localStorage) {
    localStorage.setItem('eventops_hide_quickstart', 'true');
  }
};

const fetchStats = async () => {
  try {
    loadingStats.value = true;
    const res = await apiFetch<any>('/api/v1/stats/overview');
    stats.value = res.stats || res;
  } catch (err) {
    console.error('Erreur chargement métriques dashboard :', err);
  } finally {
    loadingStats.value = false;
  }
};

const fetchRecentEvents = async () => {
  try {
    loadingEvents.value = true;
    const res = await apiFetch<any>('/api/v1/events?limit=8&offset=0');
    recentEvents.value = res.events || [];
  } catch (err) {
    console.error('Erreur chargement événements récents :', err);
  } finally {
    loadingEvents.value = false;
  }
};

const fetchEndpoints = async () => {
  try {
    const res = await apiFetch<any>('/api/v1/endpoints?all=true');
    endpoints.value = res.endpoints || [];
    if (endpoints.value.length > 0 && !testForm.endpointId) {
      testForm.endpointId = endpoints.value[0].id;
    }
  } catch (err) {
    console.error('Erreur endpoints :', err);
  }
};

const handleSendTestEvent = async () => {
  try {
    sendingTest.value = true;
    let parsedPayload = {};
    try {
      parsedPayload = JSON.parse(testForm.payloadJson);
    } catch {
      toast.add({ title: 'Erreur', description: 'Le payload JSON est mal formaté.', color: 'red' });
      return;
    }

    const res = await apiFetch<any>('/api/v1/events', {
      method: 'POST',
      body: {
        endpoint_id: testForm.endpointId,
        event_type: testForm.eventType,
        payload: parsedPayload,
      },
    });

    toast.add({
      title: 'Webhook accepté pour livraison !',
      description: `Accepté (ID: ${res.event_id?.slice(0, 8)}...). Dispatch asynchrone en cours.`,
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });

    showTestModal.value = false;
    await fetchRecentEvents();
    await fetchStats();
  } catch (err: any) {
    toast.add({
      title: 'Échec de l\'envoi',
      description: err?.data?.error?.message || 'Erreur lors de l\'injection.',
      color: 'red',
    });
  } finally {
    sendingTest.value = false;
  }
};

const handleReplayDlq = async () => {
  try {
    replayingDlq.value = true;
    const res = await apiFetch<any>('/api/v1/events/replay-dlq', { method: 'POST' });
    toast.add({
      title: 'File Dead Letter rejouée !',
      description: `${res.replayed_count || 0} événements réinjectés en file active.`,
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });
    await fetchStats();
    await fetchRecentEvents();
  } catch (err: any) {
    toast.add({
      title: 'Erreur de rejeu DLQ',
      description: err?.data?.error?.message || 'Action impossible.',
      color: 'red',
    });
  } finally {
    replayingDlq.value = false;
  }
};

const setupSse = () => {
  if (typeof window === 'undefined') return;
  try {
    eventSource = new EventSource('/api/v1/stream/attempts');

    eventSource.onopen = () => {
      sseConnected.value = true;
    };

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        liveAttempts.value.unshift({
          id: data.id || Date.now().toString(),
          eventId: data.event_id || data.eventId,
          eventType: data.event_type || data.eventType || 'webhook.dispatch',
          endpointName: data.endpoint_name || data.endpointName || 'Target Endpoint',
          status: data.response_status || data.status,
          latencyMs: data.latency_ms || data.latencyMs || 0,
          timestamp: new Date().toLocaleTimeString('fr-FR', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        });

        if (liveAttempts.value.length > 30) {
          liveAttempts.value.pop();
        }

        fetchStats();
        fetchRecentEvents();
      } catch {
        // Ignorer les heartbeats SSE silencieusement
      }
    };

    eventSource.onerror = () => {
      sseConnected.value = false;
    };
  } catch (err) {
    console.error('Erreur d initialisation SSE :', err);
    sseConnected.value = false;
  }
};

const getStatusHumanLabel = (status: string) => {
  switch (status) {
    case 'DELIVERED':
      return 'Livré';
    case 'PENDING':
      return 'En attente';
    case 'DEAD_LETTER':
      return 'Échec (DLQ)';
    case 'FAILED':
      return 'Échoué';
    case 'PROCESSING':
      return 'En cours';
    default:
      return status;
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
    default:
      return 'bg-zinc-500';
  }
};

const getHttpStatusBadge = (statusCode: number) => {
  if (!statusCode) return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
  if (statusCode >= 200 && statusCode < 300) return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
  if (statusCode >= 300 && statusCode < 400) return 'bg-sky-500/10 text-sky-400 border-sky-500/30';
  if (statusCode >= 400 && statusCode < 500) return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
  return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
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

onMounted(async () => {
  if (typeof window !== 'undefined' && window.localStorage) {
    if (localStorage.getItem('eventops_hide_quickstart') === 'true') {
      showQuickstart.value = false;
    }
  }
  await Promise.all([fetchStats(), fetchRecentEvents(), fetchEndpoints()]);
  setupSse();
});

onUnmounted(() => {
  if (eventSource) {
    eventSource.close();
  }
});
</script>

<style scoped>
.list-enter-active,
.list-leave-active {
  transition: all 0.25s ease;
}
.list-enter-from {
  opacity: 0;
  transform: translateY(-8px);
}
.list-leave-to {
  opacity: 0;
}
</style>
