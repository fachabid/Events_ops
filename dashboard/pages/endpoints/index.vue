<template>
  <div class="space-y-5">
    <!-- En-tête -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#21262d]">
      <div>
        <h1 class="text-base font-semibold text-[#f0f6fc] tracking-tight flex items-center gap-2">
          Endpoints & Coupe-Circuits
          <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-[#161b22] text-[#8b949e] border border-[#21262d]">
            DESTINATIONS
          </span>
        </h1>
        <p class="text-xs text-[#8b949e] mt-0.5 font-mono">Cibles de distribution, santé des récepteurs, signatures HMAC et états de coupure</p>
      </div>

      <div class="flex items-center gap-2">
        <button
          @click="fetchEndpoints"
          :disabled="loading"
          class="text-xs font-mono px-3 py-1.5 rounded bg-[#161b22] hover:bg-[#1f242c] text-[#f0f6fc] border border-[#30363d] flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
        >
          <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" :class="{ 'animate-spin': loading }" />
          <span>ACTUALISER</span>
        </button>
        <button
          @click="openCreateModal"
          class="text-xs font-mono px-3 py-1.5 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-semibold flex items-center gap-1.5 transition cursor-pointer"
        >
          <UIcon name="i-heroicons-plus" class="w-3.5 h-3.5" />
          <span>NOUVELLE CIBLE</span>
        </button>
      </div>
    </div>

    <!-- Tableau Haute Densité des Endpoints -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg overflow-hidden">
      <div v-if="loading" class="p-10 text-center text-xs font-mono text-[#8b949e]">
        Interrogation de la topologie des endpoints...
      </div>
      <div v-else-if="endpoints.length === 0" class="p-10 text-center text-xs font-mono text-[#8b949e]">
        Aucun endpoint configuré. Créez votre première destination ci-dessus.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-xs font-mono border-collapse">
          <thead>
            <tr class="border-b border-[#21262d] bg-[#090b0e] text-[10px] text-[#6e7681] uppercase tracking-wider">
              <th class="py-2 px-3">Statut</th>
              <th class="py-2 px-3">Nom</th>
              <th class="py-2 px-3">URL Cible</th>
              <th class="py-2 px-3">Circuit Breaker</th>
              <th class="py-2 px-3 text-right">Échecs Consécutifs</th>
              <th class="py-2 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[#21262d]">
            <tr
              v-for="ep in endpoints"
              :key="ep.id"
              class="hover:bg-[#161b22]/60 transition cursor-pointer group"
              @click="openDetails(ep)"
            >
              <!-- Statut Actif/Inactif -->
              <td class="py-2.5 px-3 whitespace-nowrap">
                <span
                  class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-semibold border"
                  :class="ep.is_active ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-zinc-800 text-zinc-400 border-zinc-700'"
                >
                  <span class="w-1.5 h-1.5 rounded-full" :class="ep.is_active ? 'bg-emerald-400' : 'bg-zinc-500'"></span>
                  {{ ep.is_active ? 'ACTIVE' : 'DISABLED' }}
                </span>
              </td>

              <!-- Nom -->
              <td class="py-2.5 px-3 font-semibold text-[#f0f6fc] whitespace-nowrap">
                {{ ep.name }}
              </td>

              <!-- URL Cible -->
              <td class="py-2.5 px-3 text-[#8b949e] max-w-sm truncate">
                <span class="truncate block text-[#f0f6fc]" :title="ep.url">{{ ep.url }}</span>
              </td>

              <!-- Circuit Breaker State -->
              <td class="py-2.5 px-3 whitespace-nowrap">
                <div class="flex items-center gap-2">
                  <span
                    class="px-2 py-0.5 rounded text-[10px] font-semibold border"
                    :class="getCircuitBadgeClass(ep.circuit_state)"
                  >
                    {{ ep.circuit_state || 'CLOSED' }}
                  </span>

                  <!-- Bouton reset si ouvert -->
                  <button
                    v-if="ep.circuit_state === 'OPEN' || ep.circuit_state === 'HALF_OPEN'"
                    @click.stop="handleResetCircuit(ep.id)"
                    class="px-2 py-0.5 rounded bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-mono flex items-center gap-1 transition cursor-pointer"
                    title="Forcer la réinitialisation en position CLOSED"
                  >
                    <UIcon name="i-heroicons-arrow-path" class="w-3 h-3" />
                    RÉTABLIR
                  </button>
                </div>
              </td>

              <!-- Échecs consécutifs -->
              <td class="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                <span :class="(ep.consecutive_failures ?? 0) >= 5 ? 'text-rose-400 font-bold' : 'text-[#8b949e]'">
                  {{ ep.consecutive_failures ?? 0 }} / 5
                </span>
              </td>

              <!-- Actions -->
              <td class="py-2.5 px-3 text-right whitespace-nowrap" @click.stop>
                <div class="flex items-center justify-end gap-1.5">
                  <button
                    @click="openDetails(ep)"
                    class="p-1 rounded text-[#8b949e] hover:text-[#f0f6fc] hover:bg-[#161b22] transition cursor-pointer"
                    title="Inspecter le secret HMAC et les métriques"
                  >
                    <UIcon name="i-heroicons-eye" class="w-3.5 h-3.5" />
                  </button>
                  <button
                    @click="promptDelete(ep)"
                    class="p-1 rounded text-[#8b949e] hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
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
    </div>

    <!-- Modal Détails de l'Endpoint -->
    <UModal v-model="showDetailsModal" :ui="{ width: 'max-w-3xl' }">
      <div v-if="selectedEndpoint" class="p-5 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-4 font-mono">
        <!-- En-tête Modal -->
        <div class="flex items-start justify-between border-b border-[#21262d] pb-3">
          <div>
            <div class="flex items-center gap-2">
              <h3 class="text-sm font-bold text-[#f0f6fc]">{{ selectedEndpoint.name }}</h3>
              <span
                class="px-2 py-0.5 rounded text-[10px] font-semibold border"
                :class="getCircuitBadgeClass(selectedEndpoint.circuit_state)"
              >
                CIRCUIT : {{ selectedEndpoint.circuit_state || 'CLOSED' }}
              </span>
            </div>
            <div class="text-[11px] text-[#6e7681] mt-1 flex items-center gap-2">
              <span>UUID : {{ selectedEndpoint.id }}</span>
              <button
                type="button"
                class="text-[#8b949e] hover:text-emerald-400 p-0.5"
                @click="copyText(selectedEndpoint.id, 'ID copié !')"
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
        <div class="space-y-3">
          <div class="flex items-center gap-2 border-b border-[#21262d] pb-2 text-xs">
            <button
              class="px-3 py-1 rounded text-xs transition cursor-pointer"
              :class="detailActiveTab === 'security' ? 'bg-[#161b22] text-[#f0f6fc] border border-[#30363d] font-semibold' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
              @click="detailActiveTab = 'security'"
            >
              Sécurité & Signature HMAC
            </button>
            <button
              class="px-3 py-1 rounded text-xs transition cursor-pointer"
              :class="detailActiveTab === 'circuit' ? 'bg-[#161b22] text-[#f0f6fc] border border-[#30363d] font-semibold' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
              @click="detailActiveTab = 'circuit'"
            >
              Coupe-Circuit & Santé
            </button>
            <button
              class="px-3 py-1 rounded text-xs transition cursor-pointer"
              :class="detailActiveTab === 'code' ? 'bg-[#161b22] text-[#f0f6fc] border border-[#30363d] font-semibold' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
              @click="detailActiveTab = 'code'"
            >
              Vérification Serveur (Code)
            </button>
          </div>

          <!-- Onglet 1 : Sécurité & Signature HMAC -->
          <div v-if="detailActiveTab === 'security'" class="space-y-3 text-xs">
            <div>
              <label class="block text-[10px] uppercase tracking-wider text-[#6e7681] mb-1">URL de destination webhook :</label>
              <div class="p-2.5 bg-[#08090d] border border-[#21262d] rounded text-[#f0f6fc] select-all break-all">
                {{ selectedEndpoint.url }}
              </div>
            </div>

            <div>
              <label class="block text-[10px] uppercase tracking-wider text-[#6e7681] mb-1">Clé secrète de signature HMAC (Header X-Webhook-Signature) :</label>
              <div class="p-2.5 bg-[#08090d] border border-[#21262d] rounded flex items-center justify-between gap-2">
                <code class="text-emerald-400 select-all break-all font-semibold text-xs">
                  {{ showModalSecret ? selectedEndpoint.secret : '••••••••••••••••••••••••••••••••' }}
                </code>
                <div class="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    class="p-1 rounded text-[#8b949e] hover:text-[#f0f6fc] hover:bg-[#161b22]"
                    :title="showModalSecret ? 'Masquer' : 'Afficher'"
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

            <div class="p-2.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs">
              EventOps calcule une empreinte HMAC SHA-256 du payload avec ce secret et l'injecte dans le header <code class="text-white">X-Webhook-Signature</code> avec horodatage anti-rejeu.
            </div>
          </div>

          <!-- Onglet 2 : Télémétrie Coupe-Circuit -->
          <div v-if="detailActiveTab === 'circuit'" class="space-y-3 text-xs">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="p-3 bg-[#08090d] rounded border border-[#21262d]">
                <span class="text-[10px] uppercase tracking-wider text-[#6e7681] block">État du circuit :</span>
                <span
                  class="font-bold text-sm block mt-1"
                  :class="{
                    'text-emerald-400': selectedEndpoint.circuit_state === 'CLOSED',
                    'text-amber-400': selectedEndpoint.circuit_state === 'HALF_OPEN',
                    'text-rose-400': selectedEndpoint.circuit_state === 'OPEN',
                  }"
                >
                  {{ selectedEndpoint.circuit_state || 'CLOSED' }}
                </span>
                <span class="text-[#8b949e] text-[10px] block mt-0.5">
                  {{ selectedEndpoint.circuit_state === 'OPEN' ? 'Trafic suspendu (protection activée)' : 'Distribution normale autorisée' }}
                </span>
              </div>

              <div class="p-3 bg-[#08090d] rounded border border-[#21262d]">
                <span class="text-[10px] uppercase tracking-wider text-[#6e7681] block">Échecs consécutifs :</span>
                <span class="font-bold text-sm text-[#f0f6fc] block mt-1 tabular-nums">
                  {{ selectedEndpoint.consecutive_failures ?? 0 }} / 5
                </span>
                <span class="text-[#8b949e] text-[10px] block mt-0.5">
                  Seuil d'ouverture automatique : 5 échecs consécutifs
                </span>
              </div>
            </div>

            <div v-if="selectedEndpoint.circuit_state === 'OPEN' || selectedEndpoint.circuit_state === 'HALF_OPEN'" class="pt-2">
              <button
                @click="handleResetCircuitFromModal(selectedEndpoint.id)"
                class="px-3 py-1.5 rounded bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5" />
                <span>FORCER LA FERMETURE DU COUPE-CIRCUIT (CLOSED)</span>
              </button>
            </div>
          </div>

          <!-- Onglet 3 : Exemple de code serveur -->
          <div v-if="detailActiveTab === 'code'" class="space-y-2 text-xs">
            <div class="flex items-center justify-between text-[#8b949e]">
              <span>Validation HMAC en Node.js :</span>
              <button
                @click="copyText(codeExampleNode, 'Code Node.js copié !')"
                class="px-2 py-0.5 rounded bg-[#161b22] text-[#f0f6fc] border border-[#21262d] text-[10px] flex items-center gap-1 cursor-pointer"
              >
                <UIcon name="i-heroicons-clipboard-document" class="w-3 h-3" />
                COPIER CODE
              </button>
            </div>
            <pre class="p-3 bg-[#08090d] border border-[#21262d] rounded text-emerald-400 text-xs overflow-x-auto">{{ codeExampleNode }}</pre>
          </div>
        </div>

        <!-- Pied de Modal -->
        <div class="flex items-center justify-between pt-3 border-t border-[#21262d] text-xs">
          <NuxtLink :to="`/events?endpoint_id=${selectedEndpoint.id}`" class="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-1 transition">
            <UIcon name="i-heroicons-queue-list" class="w-3.5 h-3.5" />
            <span>Événements de cette cible</span>
          </NuxtLink>

          <div class="flex items-center gap-2">
            <button
              @click="handleToggleActive(selectedEndpoint)"
              :disabled="togglingActive"
              class="px-2.5 py-1 rounded text-xs border transition cursor-pointer"
              :class="selectedEndpoint.is_active ? 'bg-amber-500/10 text-amber-300 border-amber-500/30 hover:bg-amber-500/20' : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'"
            >
              {{ selectedEndpoint.is_active ? 'DÉSACTIVER' : 'ACTIVER' }}
            </button>
            <button
              @click="showDetailsModal = false"
              class="px-3 py-1 rounded bg-[#161b22] text-[#8b949e] hover:text-[#f0f6fc] border border-[#21262d] cursor-pointer"
            >
              FERMER
            </button>
          </div>
        </div>
      </div>
    </UModal>

    <!-- Modal Création d'Endpoint -->
    <UModal v-model="showCreateModal">
      <div class="p-5 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-4 font-mono">
        <div class="flex items-center justify-between border-b border-[#21262d] pb-3">
          <div class="flex items-center gap-2">
            <div class="w-5 h-5 rounded bg-[#161b22] border border-[#30363d] flex items-center justify-center text-emerald-400">
              <UIcon name="i-heroicons-bolt" class="w-3 h-3" />
            </div>
            <h3 class="text-xs font-semibold uppercase tracking-wider text-[#f0f6fc]">Créer un Nouvel Endpoint</h3>
          </div>
          <button @click="showCreateModal = false" class="text-[#8b949e] hover:text-[#f0f6fc] p-1">
            <UIcon name="i-heroicons-x-mark" class="w-4 h-4" />
          </button>
        </div>

        <form @submit.prevent="handleCreateEndpoint" class="space-y-3 text-xs">
          <div>
            <label class="block text-[10px] uppercase tracking-wider text-[#8b949e] mb-1">Nom de la destination</label>
            <input
              v-model="form.name"
              placeholder="ex: Billing Service Production"
              class="w-full bg-[#161b22] border border-[#30363d] rounded p-2 text-xs text-[#f0f6fc] focus:border-emerald-500 focus:outline-none"
              required
              autofocus
            />
          </div>

          <div>
            <label class="block text-[10px] uppercase tracking-wider text-[#8b949e] mb-1">URL Cible (Webhook Receiver)</label>
            <input
              v-model="form.url"
              type="url"
              placeholder="https://api.domain.com/webhooks"
              class="w-full bg-[#161b22] border border-[#30363d] rounded p-2 text-xs text-[#f0f6fc] focus:border-emerald-500 focus:outline-none"
              required
            />
          </div>

          <div>
            <div class="flex items-center justify-between mb-1">
              <label class="block text-[10px] uppercase tracking-wider text-[#8b949e]">Secret de Signature HMAC</label>
              <button type="button" class="text-[10px] text-emerald-400 hover:underline cursor-pointer" @click="generateRandomSecret">
                RÉGÉNÉRER
              </button>
            </div>
            <div class="relative">
              <input
                v-model="form.secret"
                :type="showSecret ? 'text' : 'password'"
                placeholder="whsec_..."
                class="w-full bg-[#161b22] border border-[#30363d] rounded p-2 pr-9 text-xs text-[#f0f6fc] focus:border-emerald-500 focus:outline-none"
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
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-[#21262d]">
            <button
              type="button"
              @click="showCreateModal = false"
              class="px-3 py-1.5 rounded bg-[#161b22] text-[#8b949e] hover:text-[#f0f6fc] text-xs transition cursor-pointer"
            >
              ANNULER
            </button>
            <button
              type="submit"
              :disabled="creating"
              class="px-3 py-1.5 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
            >
              {{ creating ? 'CRÉATION...' : 'CRÉER DESTINATION' }}
            </button>
          </div>
        </form>
      </div>
    </UModal>

    <!-- Modal Confirmation Suppression -->
    <ConfirmModal
      v-model="showDeleteConfirm"
      title="Supprimer la destination"
      description="Cette action est irréversible. La destination sera supprimée ainsi que toutes les configurations associées."
      :target="endpointToDelete ? `${endpointToDelete.name} (${endpointToDelete.url})` : ''"
      danger
      :loading="isDeleting"
      @confirm="confirmDelete"
    />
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

const getCircuitBadgeClass = (state: string) => {
  switch (state) {
    case 'CLOSED':
      return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
    case 'HALF_OPEN':
      return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
    case 'OPEN':
      return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
    default:
      return 'bg-zinc-800 text-zinc-400 border-zinc-700';
  }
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
