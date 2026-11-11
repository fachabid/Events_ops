<template>
  <div>
    <PageHeader title="Vue d'ensemble">
      <AppButton v-if="canOperate" :variant="needsAttention ? 'secondary' : 'primary'" @click="openTestModal">Envoyer un test</AppButton>
    </PageHeader>

    <!-- Premier chargement impossible : message d'erreur à la place de chiffres trompeurs -->
    <ErrorState
      v-if="statsError && !stats"
      class="mb-6"
      title="Impossible de charger les indicateurs"
      description="Le serveur n'a pas répondu. Les données affichées ci-dessous peuvent être absentes."
      :retrying="loading"
      @retry="refresh()"
    />

    <!-- Incident : le nombre domine, l'action qui s'impose est le bouton plein -->
    <section
      v-if="stats && needsAttention"
      aria-labelledby="incident-title"
      class="mb-8 grid items-center gap-x-8 gap-y-4 rounded-ui border border-danger/65 bg-surface px-6 py-5 md:grid-cols-[auto_minmax(0,1fr)_auto]"
    >
      <p class="text-6xl font-medium leading-none tracking-tight tabular-nums text-danger" aria-hidden="true">{{ incidentCount }}</p>
      <div class="min-w-0">
        <h2 id="incident-title" class="text-base font-semibold text-ink">{{ incidentTitle }}</h2>
        <p class="mt-1 text-ui text-ink-muted">{{ incidentDetail }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
        <AppButton v-if="canOperate && dlqCount > 0" variant="primary" :loading="replayingDlq" @click="showReplayConfirm = true">Rejouer la file DLQ</AppButton>
        <NuxtLink v-if="dlqCount > 0" to="/events?status=DEAD_LETTER" class="text-ui text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent">Voir les échecs</NuxtLink>
        <NuxtLink v-if="circuitCount > 0" to="/endpoints?circuit_state=OPEN" class="text-ui text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent">Voir les destinations</NuxtLink>
      </div>
    </section>
    <p v-else-if="stats" role="status" class="mb-8 flex items-center gap-2.5 text-ui text-ink-muted">
      <StatusDot tone="ok" plain />
      <span><span class="font-medium text-ink">Tout fonctionne.</span> Aucun échec définitif, aucun circuit ouvert.</span>
    </p>

    <!-- Aide de démarrage : seulement tant que l'application est vide, et masquable -->
    <aside
      v-if="showQuickstart && stats && stats.total_events < 5"
      class="mb-6 flex flex-wrap items-start justify-between gap-3 rounded-ui border border-line bg-surface px-3.5 py-2.5"
      aria-label="Pour commencer"
    >
      <div class="text-ui text-ink-muted">
        <p class="font-medium text-ink">Pour envoyer votre premier webhook</p>
        <ol class="mt-1 list-decimal space-y-0.5 pl-5">
          <li>
            <NuxtLink to="/endpoints" class="text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent">Déclarez une destination</NuxtLink>, l'URL qui recevra les webhooks.
          </li>
          <li>
            <NuxtLink to="/api-keys" class="text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent">Générez une clé d'API</NuxtLink> pour que vos services puissent envoyer des événements.
          </li>
          <li>
            <button v-if="canOperate" type="button" class="text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent" @click="openTestModal">Envoyez un test</button>
            <template v-else>Demandez un test à un opérateur</template>
            pour voir le flux réagir.
          </li>
        </ol>
        <details class="mt-2.5">
          <summary class="cursor-pointer text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent">Envoyer depuis votre service (exemple curl)</summary>
          <CodeBlock class="mt-2" :code="curlExample" label="Remplacez la clé d'API et l'identifiant de la destination" aria-label="Exemple de commande curl" />
        </details>
      </div>
      <AppButton variant="ghost" size="sm" @click="dismissQuickstart">Masquer</AppButton>
    </aside>

    <!-- Chiffres : trois indicateurs, le taux de réussite est coloré selon son niveau -->
    <section aria-label="Indicateurs" class="mb-10 grid border-y border-line sm:grid-cols-3">
      <template v-if="stats">
        <NuxtLink to="/events?status=DELIVERED" class="fig sm:!pl-0">
          <span class="text-xs text-ink-muted">Taux de réussite</span>
          <span class="text-4xl font-medium leading-tight tracking-tight tabular-nums" :class="rateClass">{{ hasActivity ? formatPercent(stats.success_rate_percent) : '–' }}</span>
          <span class="text-xs text-ink-faint">100 derniers envois · {{ plural(stats.total_events, 'événement reçu', 'événements reçus') }}</span>
        </NuxtLink>
        <NuxtLink to="/events?status=PENDING" class="fig">
          <span class="text-xs text-ink-muted">En attente</span>
          <span class="text-4xl font-medium leading-tight tracking-tight tabular-nums" :class="stats.pending_events > 0 ? 'text-warn' : ''">{{ formatNumber(stats.pending_events) }}</span>
          <span class="text-xs text-ink-faint">{{ stats.pending_events > 0 ? 'réessais programmés' : 'aucun réessai en cours' }}</span>
        </NuxtLink>
        <NuxtLink to="/events" class="fig">
          <span class="text-xs text-ink-muted">Latence moyenne</span>
          <span class="text-4xl font-medium leading-tight tracking-tight tabular-nums">{{ hasLatency ? formatDuration(stats.avg_latency_ms) : '–' }}</span>
          <span class="text-xs text-ink-faint">{{ hasLatency ? '100 derniers envois' : 'aucun envoi réussi à mesurer' }}</span>
        </NuxtLink>
      </template>
      <template v-else-if="loading">
        <div v-for="n in 3" :key="n" class="fig" aria-hidden="true">
          <span class="block h-2.5 w-24 animate-row-pulse rounded-[2px] bg-line-strong"></span>
          <span class="block h-9 w-20 animate-row-pulse rounded-[2px] bg-line-strong"></span>
          <span class="block h-2.5 w-28 animate-row-pulse rounded-[2px] bg-line-strong"></span>
        </div>
      </template>
    </section>

    <div class="grid gap-8 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <!-- Derniers événements -->
      <section aria-labelledby="recent-title" class="min-w-0">
        <div class="mb-2 flex items-baseline justify-between gap-3">
          <h2 id="recent-title" class="text-base font-semibold">Derniers événements</h2>
          <NuxtLink to="/events" class="text-ui text-accent hover:text-accent-hover hover:underline">Journal complet</NuxtLink>
        </div>

        <div class="overflow-x-auto">
          <SkeletonRows v-if="loadingEvents" :rows="6" :widths="[14, 30, 24, 10]" row-height="2.125rem" />
          <ErrorState
            v-else-if="eventsError && recentEvents.length === 0"
            title="Impossible de charger les événements"
            description="Le serveur n'a pas répondu."
            @retry="fetchRecentEvents()"
          />
          <EmptyState
            v-else-if="recentEvents.length === 0"
            title="Aucun événement"
            description="Les événements reçus apparaîtront ici dès le premier envoi."
          />
          <table v-else class="tbl tbl-tight min-w-[34rem]">
            <thead>
              <tr>
                <th>État</th>
                <th>Type</th>
                <th>Destination</th>
                <th class="col-end">Reçu</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="ev in recentEvents" :key="ev.id" :class="{ 'row-alert': ev.status === 'DEAD_LETTER' }">
                <td>
                  <StatusDot :tone="eventStatusInfo(ev.status).tone" :label="eventStatusInfo(ev.status).label" />
                </td>
                <td class="max-w-[16rem] truncate">
                  <NuxtLink :to="`/events?id=${ev.id}`" class="font-mono text-xs text-ink hover:underline">{{ ev.event_type }}</NuxtLink>
                </td>
                <td class="max-w-[12rem] truncate text-ink-muted">{{ ev.endpoint_name }}</td>
                <td class="col-end whitespace-nowrap font-mono text-xs text-ink-muted"><TimeText :value="ev.created_at" /></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Flux en direct -->
      <section aria-labelledby="live-title" class="min-w-0">
        <div class="mb-2 flex items-baseline justify-between gap-3">
          <h2 id="live-title" class="text-base font-semibold">Flux en direct</h2>
          <StatusDot :tone="isConnected ? 'ok' : 'warn'" :label="isConnected ? 'connecté' : 'reconnexion…'" class="text-xs" />
        </div>

        <div class="max-h-[26rem] min-h-[10rem] overflow-y-auto rounded-ui border border-line bg-surface">
          <p v-if="liveAttempts.length === 0" class="px-4 py-8 text-center text-ui text-ink-muted">
            En attente d'envois. Chaque tentative d'envoi apparaît ici dès qu'elle a lieu.
          </p>
          <ol v-else role="log" aria-live="off" aria-label="Tentatives d'envoi récentes" class="m-0 list-none p-0">
            <li v-for="attempt in liveAttempts" :key="attempt.id || `${attempt.eventId}-${attempt.attemptNumber}`">
              <NuxtLink
                :to="`/events?id=${attempt.eventId}`"
                class="grid grid-cols-[3.75rem_2.5rem_minmax(0,1fr)_3.5rem] items-baseline gap-2 border-b border-line px-3 py-1.5 font-mono text-xs last:border-b-0 hover:bg-raised"
                :title="attempt.error || undefined"
              >
                <span class="text-ink-muted"><TimeText :value="attempt.createdAt" /></span>
                <span :class="toneTextClass(httpTone(attempt.status))">{{ attempt.status || 'ERR' }}</span>
                <span class="truncate text-ink">{{ attempt.eventType }} <span class="text-ink-faint">→ {{ attempt.endpointName }}</span></span>
                <span class="text-right text-ink-muted">{{ formatDuration(attempt.latencyMs) }}</span>
              </NuxtLink>
            </li>
          </ol>
        </div>
      </section>
    </div>

    <!-- Envoyer un test -->
    <AppModal v-model="showTestModal" title="Envoyer un test" subtitle="L'événement est mis en file et livré comme n'importe quel autre." :prevent-close="sendingTest">
      <div v-if="endpointsLoaded && endpoints.length === 0" class="grid gap-3">
        <p class="text-ui text-ink-muted">Aucune destination n'est déclarée : il n'y a personne pour recevoir ce test.</p>
        <AppButton to="/endpoints" variant="primary" class="self-start" @click="showTestModal = false">Déclarer une destination</AppButton>
      </div>

      <form v-else id="test-form" class="grid gap-4" novalidate @submit.prevent="handleSendTestEvent">
        <AppField label="Destination" required v-slot="f">
          <AppSelect :id="f.id" v-model="testForm.endpointId" required>
            <option value="" disabled>Choisir une destination</option>
            <option v-for="ep in endpoints" :key="ep.id" :value="ep.id">
              {{ ep.name }}{{ ep.is_active === false ? ' (en pause)' : '' }}
            </option>
          </AppSelect>
        </AppField>

        <AppField label="Type d'événement" required hint="Par exemple order.created, invoice.paid." v-slot="f">
          <AppInput :id="f.id" v-model="testForm.eventType" mono required :described-by="f.describedBy" />
        </AppField>

        <AppField label="Contenu (JSON)" :error="payloadError" v-slot="f">
          <AppTextarea :id="f.id" v-model="testForm.payloadJson" mono :rows="6" :invalid="f.invalid" :described-by="f.describedBy" />
        </AppField>
      </form>

      <template v-if="endpoints.length > 0" #footer>
        <AppButton variant="ghost" :disabled="sendingTest" @click="showTestModal = false">Annuler</AppButton>
        <AppButton variant="primary" type="submit" form="test-form" :loading="sendingTest" :disabled="!testForm.endpointId || !testForm.eventType">
          {{ sendingTest ? 'Envoi…' : 'Envoyer' }}
        </AppButton>
      </template>
    </AppModal>

    <!-- Rejouer la file DLQ -->
    <ConfirmModal
      v-model="showReplayConfirm"
      title="Rejouer la file DLQ"
      :description="`${plural(dlqCount, 'événement en échec définitif sera replacé', 'événements en échec définitif seront replacés')} en file d'envoi immédiatement. Vérifiez d'abord que le serveur récepteur répond de nouveau.`"
      :confirm-label="`Rejouer ${plural(dlqCount, 'événement')}`"
      :loading="replayingDlq"
      @confirm="handleReplayDlq"
    />
  </div>
</template>

<script setup lang="ts">
const { apiFetch } = useApi();

// Exemple d'envoi pour un service : l'adresse est celle de cette console, la clé et la destination sont à remplacer
const curlExample = computed(
  () => `curl -X POST ${import.meta.client ? window.location.origin : 'https://votre-instance'}/api/v1/events \\
  -H "Authorization: Bearer <votre clé d'API>" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: commande-1042" \\
  -d '{"endpoint_id": "<identifiant de la destination>", "event_type": "order.created", "payload": {"order_id": 1042}}'`,
);
const { canOperate } = useAuth();
const notify = useNotify();
const { liveAttempts, isConnected } = useEventsStream();

const stats = ref<any>(null);
const openCircuitNames = ref<string[]>([]);
const statsError = ref(false);
const loading = ref(true);
const replayingDlq = ref(false);
const showReplayConfirm = ref(false);

const recentEvents = ref<any[]>([]);
const loadingEvents = ref(true);
const eventsError = ref(false);

const endpoints = ref<any[]>([]);
const endpointsLoaded = ref(false);
const showTestModal = ref(false);
const sendingTest = ref(false);
const payloadError = ref('');
const showQuickstart = ref(true);

const testForm = reactive({
  endpointId: '',
  eventType: 'payment.success',
  payloadJson: JSON.stringify(
    {
      payment_id: 'pay_test_9921',
      amount: 49.99,
      currency: 'EUR',
      customer_email: 'client@example.com',
    },
    null,
    2,
  ),
});

// Sans aucun événement, un taux de 100 % et une latence de 0 ms n'auraient aucun sens : on affiche un tiret
const hasActivity = computed(() => (stats.value?.total_events ?? 0) > 0);
const dlqCount = computed(() => stats.value?.dlq_events ?? 0);
const circuitCount = computed(() => stats.value?.tripped_circuits ?? 0);
const needsAttention = computed(() => dlqCount.value > 0 || circuitCount.value > 0);

// Incident : le nombre affiché est celui des échecs définitifs, ou à défaut celui des circuits
const incidentCount = computed(() => (dlqCount.value > 0 ? dlqCount.value : circuitCount.value));
const incidentTitle = computed(() =>
  dlqCount.value > 0
    ? dlqCount.value > 1 ? 'événements en échec définitif' : 'événement en échec définitif'
    : circuitCount.value > 1 ? 'circuits ouverts ou en test' : 'circuit ouvert ou en test',
);
const incidentDetail = computed(() => {
  const parts: string[] = [];
  if (dlqCount.value > 0) parts.push("Ils n'ont pas pu être livrés. Vérifiez que le serveur récepteur répond, puis rejouez-les.");
  if (circuitCount.value > 0) {
    const names = openCircuitNames.value;
    const who = names.length ? names.join(', ') : plural(circuitCount.value, 'destination', 'destinations');
    parts.push(
      dlqCount.value > 0
        ? `${plural(circuitCount.value, 'circuit ouvert ou en test', 'circuits ouverts ou en test')} : ${who}.`
        : `Les envois vers ${who} sont suspendus : la destination ne répond plus.`,
    );
  }
  return parts.join(' ');
});

const hasLatency = computed(() => hasActivity.value && (stats.value?.success_rate_percent ?? 0) > 0);
// Taux de réussite : normal à 99 % et plus, à surveiller en dessous, en échec sous 90 %
const rateClass = computed(() => {
  if (!hasActivity.value) return '';
  const rate = stats.value?.success_rate_percent ?? 100;
  return rate < 90 ? 'text-danger' : rate < 99 ? 'text-warn' : '';
});

const dismissQuickstart = () => {
  showQuickstart.value = false;
  try {
    localStorage.setItem('eventops_hide_quickstart', 'true');
  } catch {
    // stockage indisponible : le masquage ne sera pas mémorisé
  }
};

const fetchStats = async () => {
  try {
    const res = await apiFetch<any>('/api/v1/stats/overview');
    stats.value = res.stats || res;
    statsError.value = false;
  } catch (err) {
    statsError.value = true;
    console.error('Erreur chargement métriques :', err);
  }
};

/** Noms des destinations dont le circuit est ouvert, pour dire dans l'incident lesquelles ne répondent plus. */
const fetchOpenCircuits = async () => {
  if (circuitCount.value === 0) {
    openCircuitNames.value = [];
    return;
  }
  try {
    const res = await apiFetch<any>('/api/v1/endpoints?circuit_state=OPEN&limit=3&offset=0');
    openCircuitNames.value = (res.endpoints || []).map((e: any) => e.name);
  } catch {
    openCircuitNames.value = [];
  }
};

const fetchRecentEvents = async () => {
  try {
    const res = await apiFetch<any>('/api/v1/events?limit=8&offset=0');
    recentEvents.value = res.events || [];
    eventsError.value = false;
  } catch (err) {
    eventsError.value = true;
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
    console.error('Erreur chargement destinations :', err);
  } finally {
    endpointsLoaded.value = true;
  }
};

/** Actualise les indicateurs et la liste. Les données déjà affichées restent à l'écran pendant l'actualisation. */
const refresh = async () => {
  loading.value = true;
  await Promise.all([fetchStats(), fetchRecentEvents()]);
  await fetchOpenCircuits();
  loading.value = false;
};

const openTestModal = () => {
  payloadError.value = '';
  showTestModal.value = true;
};

const handleSendTestEvent = async () => {
  payloadError.value = '';
  let parsedPayload: unknown;
  try {
    parsedPayload = JSON.parse(testForm.payloadJson);
  } catch {
    payloadError.value = "Ce contenu n'est pas du JSON valide. Vérifiez les guillemets et les virgules.";
    return;
  }

  try {
    sendingTest.value = true;
    const res = await apiFetch<any>('/api/v1/events', {
      method: 'POST',
      body: {
        endpoint_id: testForm.endpointId,
        event_type: testForm.eventType,
        payload: parsedPayload,
      },
    });
    notify.success('Test envoyé', `Événement ${res.event_id?.slice(0, 8) ?? ''} en cours de livraison.`);
    showTestModal.value = false;
    await refresh();
  } catch (err) {
    notify.fail("Échec de l'envoi", err, "L'événement n'a pas pu être envoyé.");
  } finally {
    sendingTest.value = false;
  }
};

const handleReplayDlq = async () => {
  try {
    replayingDlq.value = true;
    const res = await apiFetch<any>('/api/v1/events/replay-dlq', { method: 'POST' });
    notify.success('File DLQ rejouée', `${plural(res.count ?? 0, 'événement replacé', 'événements replacés')} en file d'envoi.`);
    showReplayConfirm.value = false;
    await refresh();
  } catch (err) {
    notify.fail('Échec du rejeu de la file DLQ', err, 'Action impossible.');
  } finally {
    replayingDlq.value = false;
  }
};

// Actualisation quand le flux en direct annonce une tentative : regroupée pour ne pas multiplier les requêtes
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
const scheduleRefresh = () => {
  if (refreshTimer) return;
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    refresh();
  }, 800);
};

watch(() => liveAttempts.value[0]?.id, scheduleRefresh);
// Après une coupure du flux, on se resynchronise à la reconnexion
watch(isConnected, (connected) => {
  if (connected) scheduleRefresh();
});

// Filet de sécurité si le flux est coupé : actualisation toutes les 30 secondes
let interval: ReturnType<typeof setInterval> | null = null;

onMounted(async () => {
  try {
    if (localStorage.getItem('eventops_hide_quickstart') === 'true') showQuickstart.value = false;
  } catch {
    // stockage indisponible
  }
  await Promise.all([refresh(), fetchEndpoints()]);
  interval = setInterval(refresh, 30000);
});

onUnmounted(() => {
  if (refreshTimer) clearTimeout(refreshTimer);
  if (interval) clearInterval(interval);
});
</script>

<style scoped>
.fig {
  display: grid;
  align-content: start;
  gap: 0.125rem;
  padding: 1.125rem 1.25rem;
  border-left: 1px solid rgb(var(--line));
  color: inherit;
}

.fig:first-child {
  border-left: 0;
  padding-left: 0;
}

a.fig:hover > span:nth-child(2) {
  text-decoration: underline;
  text-decoration-color: rgb(var(--line-strong));
  text-underline-offset: 4px;
}

@media (max-width: 639px) {
  .fig {
    border-left: 0;
    border-top: 1px solid rgb(var(--line));
    padding-left: 0;
  }
  .fig:first-child {
    border-top: 0;
  }
}
</style>
