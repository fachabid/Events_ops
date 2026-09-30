<template>
  <div class="space-y-6">
    <!-- En-tête -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">Endpoints & Coupe-Circuits</h1>
        <p class="text-sm text-slate-300 mt-1">Destinations des webhooks, santé des récepteurs et protection anti-débordement</p>
      </div>

      <div class="flex items-center gap-3">
        <UButton
          icon="i-heroicons-arrow-path"
          color="gray"
          variant="outline"
          size="sm"
          class="text-slate-300 hover:text-white border-slate-700"
          :loading="loading"
          @click="fetchEndpoints"
        >
          Actualiser
        </UButton>
        <UButton
          icon="i-heroicons-plus"
          color="emerald"
          size="sm"
          @click="openCreateModal"
        >
          Nouvelle Destination
        </UButton>
      </div>
    </div>

    <!-- Tableau des Endpoints -->
    <div class="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden shadow-sm">
      <div v-if="loading" class="p-12 text-center text-xs text-slate-400 font-mono">
        Chargement des destinations...
      </div>
      <div v-else-if="endpoints.length === 0" class="p-12 text-center text-xs text-slate-400">
        Aucun endpoint configuré. Créez votre première destination avec le bouton ci-dessus.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-900/80 text-slate-300 border-b border-slate-800 uppercase font-mono text-xs tracking-wider">
            <tr>
              <th class="py-3.5 px-4 font-semibold">Statut</th>
              <th class="py-3.5 px-4 font-semibold">Nom de la Destination</th>
              <th class="py-3.5 px-4 font-semibold">URL Cible</th>
              <th class="py-3.5 px-4 font-semibold">Coupe-Circuit</th>
              <th class="py-3.5 px-4 font-semibold">Échecs Consécutifs</th>
              <th class="py-3.5 px-4 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80 font-sans">
            <tr
              v-for="ep in endpoints"
              :key="ep.id"
              class="hover:bg-slate-800/40 transition cursor-pointer"
              @click="openDetails(ep)"
            >
              <td class="py-3.5 px-4">
                <UBadge
                  :color="ep.is_active ? 'emerald' : 'gray'"
                  variant="subtle"
                  size="xs"
                  class="font-mono text-[11px] font-semibold"
                >
                  {{ ep.is_active ? 'ACTIF' : 'DÉSACTIVÉ' }}
                </UBadge>
              </td>

              <td class="py-3.5 px-4 font-semibold text-white">
                {{ ep.name }}
              </td>

              <td class="py-3.5 px-4 font-mono text-slate-300">
                <span class="truncate max-w-sm block" :title="ep.url">{{ ep.url }}</span>
              </td>

              <td class="py-3.5 px-4">
                <div class="flex items-center gap-2">
                  <UBadge
                    :color="getCircuitColor(ep.circuit_state)"
                    variant="subtle"
                    size="xs"
                    class="font-mono text-[11px] font-semibold"
                  >
                    {{ ep.circuit_state || 'CLOSED' }}
                  </UBadge>

                  <!-- Bouton Réinitialiser le Coupe-circuit -->
                  <UButton
                    v-if="ep.circuit_state === 'OPEN' || ep.circuit_state === 'HALF_OPEN'"
                    icon="i-heroicons-arrow-path"
                    color="amber"
                    variant="ghost"
                    size="2xs"
                    title="Réinitialiser en état CLOSED"
                    @click.stop="handleResetCircuit(ep.id)"
                  >
                    Rétablir
                  </UButton>
                </div>
              </td>

              <td class="py-3.5 px-4 font-mono text-slate-300">
                {{ ep.consecutive_failures ?? 0 }}
              </td>

              <td class="py-3.5 px-4 text-right" @click.stop>
                <div class="flex items-center justify-end gap-1.5">
                  <UButton
                    icon="i-heroicons-eye"
                    color="gray"
                    variant="ghost"
                    size="xs"
                    class="text-slate-400 hover:text-white"
                    title="Inspecter la destination et son secret HMAC"
                    @click="openDetails(ep)"
                  />
                  <UButton
                    icon="i-heroicons-trash"
                    color="red"
                    variant="ghost"
                    size="xs"
                    class="text-rose-400 hover:text-rose-300"
                    title="Supprimer la destination"
                    @click="handleDelete(ep.id)"
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Modal d'Inspection Approfondie de l'Endpoint -->
    <UModal v-model="showDetailsModal" :ui="{ width: 'max-w-3xl' }">
      <div v-if="selectedEndpoint" class="p-6 bg-[#111827] text-slate-100 rounded-xl space-y-6">
        <!-- En-tête Modal -->
        <div class="flex items-start justify-between border-b border-slate-800 pb-4">
          <div>
            <div class="flex items-center gap-3">
              <h3 class="text-base font-bold text-white">{{ selectedEndpoint.name }}</h3>
              <UBadge
                :color="selectedEndpoint.is_active ? 'emerald' : 'gray'"
                variant="subtle"
                size="xs"
                class="font-mono text-[11px] font-semibold"
              >
                {{ selectedEndpoint.is_active ? 'ACTIF' : 'DÉSACTIVÉ' }}
              </UBadge>
              <UBadge
                :color="getCircuitColor(selectedEndpoint.circuit_state)"
                variant="subtle"
                size="xs"
                class="font-mono text-[11px] font-semibold"
              >
                CIRCUIT : {{ selectedEndpoint.circuit_state || 'CLOSED' }}
              </UBadge>
            </div>
            <div class="text-xs font-mono text-slate-400 mt-1 flex items-center gap-2">
              <span>ID : {{ selectedEndpoint.id }}</span>
              <UIcon
                name="i-heroicons-clipboard-document"
                class="w-3.5 h-3.5 text-slate-400 hover:text-white cursor-pointer transition"
                title="Copier l'UUID"
                @click="copyText(selectedEndpoint.id, 'ID copié !')"
              />
            </div>
          </div>

          <div class="flex items-center gap-2">
            <UButton icon="i-heroicons-x-mark" color="gray" variant="ghost" size="xs" @click="showDetailsModal = false" />
          </div>
        </div>

        <!-- Onglets Navigation Détails -->
        <div class="space-y-4">
          <div class="flex items-center gap-2 border-b border-slate-800 pb-2">
            <button
              class="px-3.5 py-1.5 rounded-lg text-xs font-medium transition"
              :class="detailActiveTab === 'security' ? 'bg-slate-800 text-white font-semibold border border-slate-700' : 'text-slate-400 hover:text-white hover:bg-slate-800/40'"
              @click="detailActiveTab = 'security'"
            >
              Sécurité & Signature HMAC
            </button>
            <button
              class="px-3.5 py-1.5 rounded-lg text-xs font-medium transition"
              :class="detailActiveTab === 'circuit' ? 'bg-slate-800 text-white font-semibold border border-slate-700' : 'text-slate-400 hover:text-white hover:bg-slate-800/40'"
              @click="detailActiveTab = 'circuit'"
            >
              Coupe-Circuit & Santé Réseau
            </button>
            <button
              class="px-3.5 py-1.5 rounded-lg text-xs font-medium transition"
              :class="detailActiveTab === 'code' ? 'bg-slate-800 text-white font-semibold border border-slate-700' : 'text-slate-400 hover:text-white hover:bg-slate-800/40'"
              @click="detailActiveTab = 'code'"
            >
              Exemple de Vérification Serveur
            </button>
          </div>

          <!-- Onglet 1 : Sécurité & Signature HMAC -->
          <div v-if="detailActiveTab === 'security'" class="space-y-4 text-xs">
            <div>
              <label class="block text-slate-400 mb-1">URL de destination webhook :</label>
              <div class="p-3 bg-slate-950 border border-slate-800 rounded-lg font-mono text-slate-200 select-all break-all">
                {{ selectedEndpoint.url }}
              </div>
            </div>

            <div>
              <label class="block text-slate-400 mb-1">Clé secrète de signature HMAC (Header X-Signature) :</label>
              <div class="p-3 bg-slate-950 border border-slate-800 rounded-lg flex items-center justify-between gap-3">
                <code class="font-mono text-emerald-400 select-all break-all font-semibold">
                  {{ showModalSecret ? selectedEndpoint.secret : '••••••••••••••••••••••••••••••••' }}
                </code>
                <div class="flex items-center gap-1.5 shrink-0">
                  <UButton
                    :icon="showModalSecret ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'"
                    color="gray"
                    variant="ghost"
                    size="xs"
                    class="text-slate-400 hover:text-white"
                    :title="showModalSecret ? 'Masquer le secret' : 'Afficher le secret en clair'"
                    @click="showModalSecret = !showModalSecret"
                  />
                  <UButton
                    :icon="secretCopied ? 'i-heroicons-check' : 'i-heroicons-clipboard-document'"
                    :color="secretCopied ? 'emerald' : 'gray'"
                    variant="solid"
                    size="xs"
                    @click="copySecret(selectedEndpoint.secret)"
                  >
                    {{ secretCopied ? 'Copié !' : 'Copier Secret' }}
                  </UButton>
                </div>
              </div>
            </div>

            <UAlert
              icon="i-heroicons-shield-check"
              color="teal"
              variant="subtle"
              title="Vérification cryptographique requise"
              description="EventOps calcule un hash HMAC SHA-256 du payload brut avec ce secret et le transmet dans l'en-tête HTTP 'X-Signature'. Votre serveur récepteur doit recalculer ce hash pour valider l'authenticité de l'expéditeur."
              class="text-xs"
            />
          </div>

          <!-- Onglet 2 : Télémétrie Coupe-Circuit -->
          <div v-if="detailActiveTab === 'circuit'" class="space-y-4 text-xs">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="p-3 bg-slate-900/60 rounded-lg border border-slate-800 min-w-0">
                <span class="text-slate-400 block text-[11px]">État du circuit :</span>
                <span
                  class="font-mono font-bold text-sm"
                  :class="{
                    'text-emerald-400': selectedEndpoint.circuit_state === 'CLOSED',
                    'text-amber-400': selectedEndpoint.circuit_state === 'HALF_OPEN',
                    'text-rose-400': selectedEndpoint.circuit_state === 'OPEN',
                  }"
                >
                  {{ selectedEndpoint.circuit_state || 'CLOSED' }}
                </span>
                <span class="text-slate-400 text-[11px] block mt-0.5 truncate">
                  {{ selectedEndpoint.circuit_state === 'OPEN' ? 'Flux suspendus (protection active)' : 'Trafic normal autorisé' }}
                </span>
              </div>

              <div class="p-3 bg-slate-900/60 rounded-lg border border-slate-800 min-w-0">
                <span class="text-slate-400 block text-[11px]">Échecs consécutifs :</span>
                <span class="font-mono font-bold text-sm text-slate-100">
                  {{ selectedEndpoint.consecutive_failures ?? 0 }} / 5
                </span>
                <span class="text-slate-400 text-[11px] block mt-0.5 truncate">
                  Seuil de coupure automatique : 5 échecs consécutifs
                </span>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="p-3 bg-slate-900/60 rounded-lg border border-slate-800 min-w-0">
                <span class="text-slate-400 block text-[11px]">Dernière panne enregistrée :</span>
                <span class="font-mono text-slate-200 block truncate">
                  {{ selectedEndpoint.last_failure_at ? formatDate(selectedEndpoint.last_failure_at) : 'Aucun échec récent' }}
                </span>
              </div>

              <div class="p-3 bg-slate-900/60 rounded-lg border border-slate-800 min-w-0">
                <span class="text-slate-400 block text-[11px]">Prochaine sonde de test (Probe) :</span>
                <span class="font-mono text-slate-200 block truncate">
                  {{ selectedEndpoint.next_probe_at ? formatDate(selectedEndpoint.next_probe_at) : 'Non applicable (Circuit normal)' }}
                </span>
              </div>
            </div>

            <div v-if="selectedEndpoint.circuit_state === 'OPEN' || selectedEndpoint.circuit_state === 'HALF_OPEN'" class="pt-2">
              <UButton
                icon="i-heroicons-arrow-path"
                color="amber"
                variant="solid"
                size="sm"
                class="w-full sm:w-auto"
                @click="handleResetCircuitFromModal(selectedEndpoint.id)"
              >
                Forcer la fermeture du coupe-circuit (Position CLOSED)
              </UButton>
            </div>
          </div>

          <!-- Onglet 3 : Exemple de code serveur -->
          <div v-if="detailActiveTab === 'code'" class="space-y-3 text-xs">
            <div class="flex items-center justify-between text-slate-300">
              <span>Exemple de validation en Node.js (Express / Fastify) :</span>
              <UButton
                icon="i-heroicons-clipboard-document"
                color="gray"
                variant="ghost"
                size="2xs"
                class="text-slate-400 hover:text-white"
                @click="copyText(codeExampleNode, 'Code Node.js copié !')"
              >
                Copier Code
              </UButton>
            </div>
            <pre class="p-3.5 bg-slate-950 border border-slate-800 rounded-lg font-mono text-emerald-400 text-xs overflow-x-auto">{{ codeExampleNode }}</pre>
          </div>
        </div>

        <!-- Pied de Modal : Actions rapides -->
        <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-slate-800">
          <NuxtLink :to="`/events?endpoint_id=${selectedEndpoint.id}`" class="text-xs text-teal-400 hover:text-teal-300 flex items-center gap-1.5 font-medium transition truncate">
            <UIcon name="i-heroicons-queue-list" class="w-4 h-4 shrink-0" />
            <span>Voir les événements de cette destination</span>
          </NuxtLink>

          <div class="flex items-center justify-end gap-2 shrink-0">
            <UButton
              :color="selectedEndpoint.is_active ? 'amber' : 'emerald'"
              variant="outline"
              size="sm"
              :loading="togglingActive"
              @click="handleToggleActive(selectedEndpoint)"
            >
              {{ selectedEndpoint.is_active ? 'Désactiver' : 'Activer' }}
            </UButton>
            <UButton color="gray" size="sm" class="shrink-0" @click="showDetailsModal = false">Fermer</UButton>
          </div>
        </div>
      </div>
    </UModal>

    <!-- Modal Création d'Endpoint -->
    <UModal v-model="showCreateModal">
      <div class="p-6 bg-[#111827] text-slate-100 rounded-xl space-y-5">
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <UIcon name="i-heroicons-bolt" class="w-4 h-4 text-teal-400" />
            Créer un Nouvel Endpoint
          </h3>
          <UButton icon="i-heroicons-x-mark" color="gray" variant="ghost" size="xs" @click="showCreateModal = false" />
        </div>

        <form @submit.prevent="handleCreateEndpoint" class="space-y-4 text-xs">
          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">Nom de la destination</label>
            <UInput v-model="form.name" placeholder="ex: Service Facturation Prod" size="sm" required autofocus />
          </div>

          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">URL Cible (Webhook Receiver)</label>
            <UInput v-model="form.url" type="url" placeholder="https://api.votre-domaine.com/webhooks" size="sm" required />
          </div>

          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label class="block text-slate-300 font-medium">Secret de Signature HMAC</label>
              <button type="button" class="text-xs text-teal-400 hover:text-teal-300" @click="generateRandomSecret">
                Régénérer
              </button>
            </div>
            <UInput
              v-model="form.secret"
              :type="showSecret ? 'text' : 'password'"
              placeholder="whsec_..."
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
                  :icon="showSecret ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'"
                  :padded="false"
                  tabindex="-1"
                  class="text-slate-400 hover:text-emerald-400 transition"
                  title="Afficher ou masquer le secret"
                  @click="showSecret = !showSecret"
                />
              </template>
            </UInput>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <UButton color="gray" variant="ghost" size="sm" @click="showCreateModal = false">Annuler</UButton>
            <UButton type="submit" color="emerald" size="sm" :loading="creating">Créer Endpoint</UButton>
          </div>
        </form>
      </div>
    </UModal>
  </div>
</template>

<script setup lang="ts">
const { apiFetch } = useApi();
const toast = useToast();

const endpoints = ref<any[]>([]);
const loading = ref(false);
const creating = ref(false);
const showCreateModal = ref(false);
const showDetailsModal = ref(false);
const selectedEndpoint = ref<any>(null);
const detailActiveTab = ref<'security' | 'circuit' | 'code'>('security');
const showModalSecret = ref(false);
const secretCopied = ref(false);
const togglingActive = ref(false);

const form = reactive({
  name: '',
  url: '',
  secret: '',
  maxRetries: 5,
  retryIntervalMs: 1000,
});
const showSecret = ref(false);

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
  showDetailsModal.value = true;
};

const copySecret = async (secret: string) => {
  await copyText(secret, 'Secret HMAC copié dans le presse-papier !');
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
    const res = await apiFetch<any>('/api/v1/endpoints');
    endpoints.value = res.endpoints;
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
        max_retries: form.maxRetries,
        retry_interval_ms: form.retryIntervalMs,
      },
    });

    toast.add({
      title: 'Endpoint créé avec succès',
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
      title: nextState ? 'Endpoint activé' : 'Endpoint désactivé',
      color: 'emerald',
    });
    await fetchEndpoints();
  } catch (err: any) {
    toast.add({
      title: 'Erreur de mise à jour',
      description: err?.data?.error?.message || 'Action impossible.',
      color: 'red',
    });
  } finally {
    togglingActive.value = false;
  }
};

const handleResetCircuit = async (endpointId: string) => {
  try {
    await apiFetch(`/api/v1/endpoints/${endpointId}/reset-circuit`, { method: 'POST' });
    toast.add({
      title: 'Coupe-circuit rétabli (CLOSED)',
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });
    await fetchEndpoints();
  } catch (err: any) {
    toast.add({
      title: 'Erreur lors du rétablissement',
      color: 'red',
    });
  }
};

const handleResetCircuitFromModal = async (endpointId: string) => {
  await handleResetCircuit(endpointId);
};

const handleDelete = async (id: string) => {
  if (!confirm('Supprimer définitivement cet endpoint et tous ses événements associés ?')) return;
  try {
    await apiFetch(`/api/v1/endpoints/${id}`, { method: 'DELETE' });
    toast.add({ title: 'Endpoint supprimé', color: 'emerald' });
    if (selectedEndpoint.value?.id === id) {
      showDetailsModal.value = false;
    }
    await fetchEndpoints();
  } catch (err: any) {
    toast.add({ title: 'Erreur de suppression', color: 'red' });
  }
};

const getCircuitColor = (state: string) => {
  switch (state) {
    case 'CLOSED':
      return 'emerald';
    case 'HALF_OPEN':
      return 'amber';
    case 'OPEN':
      return 'rose';
    default:
      return 'gray';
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
    second: '2-digit',
  });
};

const codeExampleNode = computed(() => {
  const sec = selectedEndpoint.value?.secret || 'whsec_votre_secret';
  return `const crypto = require('crypto');

function verifyWebhook(rawPayload, signatureHeader) {
  const secret = '${sec}';
  const expectedSignature = 'sha256=' + crypto
    .createHmac('sha256', secret)
    .update(rawPayload, 'utf8')
    .digest('hex');

  return crypto.timingSafeEqual(
    Buffer.from(signatureHeader),
    Buffer.from(expectedSignature)
  );
}`;
});

onMounted(() => {
  fetchEndpoints();
});
</script>
