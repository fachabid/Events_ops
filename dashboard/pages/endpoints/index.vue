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
              <th class="py-3.5 px-4 font-semibold">Retries Max</th>
              <th class="py-3.5 px-4 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80 font-sans">
            <tr
              v-for="ep in endpoints"
              :key="ep.id"
              class="hover:bg-slate-800/40 transition"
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
                    @click="handleResetCircuit(ep.id)"
                  >
                    Rétablir
                  </UButton>
                </div>
              </td>

              <td class="py-3.5 px-4 font-mono text-slate-300">
                {{ ep.consecutive_failures ?? 0 }}
              </td>

              <td class="py-3.5 px-4 font-mono text-slate-300">
                {{ ep.max_retries ?? 5 }}
              </td>

              <td class="py-3.5 px-4 text-right">
                <div class="flex items-center justify-end gap-1.5">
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
            <UInput v-model="form.name" placeholder="ex: Service Facturation Stripe" size="sm" required />
          </div>

          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">URL Cible (HTTPS recommandé)</label>
            <UInput
              v-model="form.url"
              placeholder="https://api.example.com/webhooks"
              size="sm"
              required
            />
            <div class="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
              <UIcon name="i-heroicons-shield-check" class="w-4 h-4 text-emerald-400" />
              Protection Anti-SSRF active (blocage automatique des IP privées et métadonnées Cloud).
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label class="text-slate-300 font-medium">Secret de Signature HMAC</label>
              <button
                type="button"
                @click="generateRandomSecret"
                class="text-xs text-teal-400 hover:text-teal-300 transition"
              >
                Générer un secret aléatoire
              </button>
            </div>
            <UInput
              v-model="form.secret"
              :type="showSecret ? 'text' : 'password'"
              size="sm"
              required
              font-mono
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
                  class="text-slate-400 hover:text-white transition"
                  title="Afficher ou masquer la clé secrète"
                  @click="showSecret = !showSecret"
                />
              </template>
            </UInput>
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-slate-300 mb-1.5 font-medium">Nombre de retries max</label>
              <UInput v-model.number="form.maxRetries" type="number" min="0" max="20" size="sm" />
            </div>

            <div>
              <label class="block text-slate-300 mb-1.5 font-medium">Délai de base (ms)</label>
              <UInput v-model.number="form.retryIntervalMs" type="number" min="500" step="500" size="sm" />
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <UButton color="gray" variant="ghost" size="sm" @click="showCreateModal = false">Annuler</UButton>
            <UButton type="submit" color="emerald" size="sm" :loading="creating">Créer la destination</UButton>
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
const showCreateModal = ref(false);
const showSecret = ref(false);
const creating = ref(false);

const form = reactive({
  name: '',
  url: '',
  secret: '',
  maxRetries: 5,
  retryIntervalMs: 1000,
});

const generateRandomSecret = () => {
  const chars = '0123456789abcdef';
  let s = '';
  for (let i = 0; i < 64; i++) {
    s += chars[Math.floor(Math.random() * chars.length)];
  }
  form.secret = s;
};

const openCreateModal = () => {
  form.name = '';
  form.url = '';
  showSecret.value = false;
  generateRandomSecret();
  showCreateModal.value = true;
};

const fetchEndpoints = async () => {
  try {
    loading.value = true;
    const res = await apiFetch<any>('/api/v1/endpoints');
    endpoints.value = res.endpoints;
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

const handleDelete = async (id: string) => {
  if (!confirm('Supprimer définitivement cet endpoint et tous ses événements associés ?')) return;
  try {
    await apiFetch(`/api/v1/endpoints/${id}`, { method: 'DELETE' });
    toast.add({ title: 'Endpoint supprimé', color: 'emerald' });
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

onMounted(() => {
  fetchEndpoints();
});
</script>
