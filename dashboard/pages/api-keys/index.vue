<template>
  <div class="space-y-6">
    <!-- En-tête -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">Clés d'API (Ingestion)</h1>
        <p class="text-xs text-slate-400 mt-1">Authentification sécurisée pour émettre des webhooks via HTTP (Header X-API-Key)</p>
      </div>

      <div class="flex items-center gap-3">
        <UButton
          icon="i-heroicons-plus"
          color="emerald"
          size="sm"
          @click="showCreateModal = true"
        >
          Générer une Clé d'API
        </UButton>
      </div>
    </div>

    <!-- Tableau des Clés d'API -->
    <div class="bg-[#0d121f] border border-slate-800/80 rounded-xl overflow-hidden shadow-sm">
      <div v-if="loading" class="p-12 text-center text-xs text-slate-500 font-mono">
        Chargement des clés d'accès...
      </div>
      <div v-else-if="apiKeys.length === 0" class="p-12 text-center text-xs text-slate-500">
        Aucune clé d'API générée. Créez-en une pour commencer à ingérer des événements depuis vos microservices.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-900/60 text-slate-400 border-b border-slate-800 uppercase font-mono text-[10px] tracking-wider">
            <tr>
              <th class="py-3 px-4">Nom de la Clé</th>
              <th class="py-3 px-4">Préfixe Identifiant</th>
              <th class="py-3 px-4">Dernière Utilisation</th>
              <th class="py-3 px-4">Date de Création</th>
              <th class="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/60 font-sans">
            <tr
              v-for="k in apiKeys"
              :key="k.id"
              class="hover:bg-slate-800/30 transition"
            >
              <td class="py-3 px-4 font-semibold text-white">
                {{ k.name }}
              </td>

              <td class="py-3 px-4 font-mono text-emerald-400 font-bold">
                {{ k.key_prefix }}...
              </td>

              <td class="py-3 px-4 font-mono text-slate-400 text-[11px]">
                {{ k.last_used_at ? formatDate(k.last_used_at) : 'Jamais' }}
              </td>

              <td class="py-3 px-4 font-mono text-slate-400 text-[11px]">
                {{ formatDate(k.created_at) }}
              </td>

              <td class="py-3 px-4 text-right">
                <UButton
                  icon="i-heroicons-trash"
                  color="red"
                  variant="ghost"
                  size="xs"
                  title="Révoquer cette clé"
                  @click="handleRevoke(k.id)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Modal Création de Clé d'API -->
    <UModal v-model="showCreateModal">
      <div class="p-6 bg-[#0d121f] text-slate-100 rounded-xl space-y-5">
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <UIcon name="i-heroicons-key" class="w-4 h-4 text-emerald-400" />
            Générer une Nouvelle Clé d'API
          </h3>
          <UButton icon="i-heroicons-x-mark" color="gray" variant="ghost" size="xs" @click="showCreateModal = false" />
        </div>

        <!-- Formulaire de saisie du nom -->
        <form v-if="!createdRawKey" @submit.prevent="handleCreateKey" class="space-y-4 text-xs">
          <div>
            <label class="block text-slate-300 mb-1 font-medium">Nom de la clé (Usage / Service)</label>
            <UInput v-model="keyName" placeholder="ex: Service Facturation Prod, CLI Développeur" size="sm" required autofocus />
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <UButton color="gray" variant="ghost" size="sm" @click="showCreateModal = false">Annuler</UButton>
            <UButton type="submit" color="emerald" size="sm" :loading="creating">Générer la clé</UButton>
          </div>
        </form>

        <!-- Affichage unique de la clé générée -->
        <div v-else class="space-y-4">
          <UAlert
            icon="i-heroicons-exclamation-triangle"
            color="amber"
            variant="subtle"
            title="Attention : Conservez cette clé en lieu sûr"
            description="Elle ne sera plus jamais affichée. En cas de perte, vous devrez en régénérer une nouvelle."
            class="text-xs"
          />

          <div class="p-3 bg-slate-950 border border-slate-800 rounded-lg flex items-center justify-between gap-2">
            <code class="text-xs font-mono text-emerald-400 select-all break-all">{{ createdRawKey }}</code>
            <UButton
              icon="i-heroicons-clipboard-document"
              color="emerald"
              variant="solid"
              size="xs"
              @click="copyKey"
            >
              Copier
            </UButton>
          </div>

          <div class="flex justify-end pt-3 border-t border-slate-800">
            <UButton color="gray" variant="solid" size="sm" @click="closeModal">J'ai bien copié la clé</UButton>
          </div>
        </div>
      </div>
    </UModal>
  </div>
</template>

<script setup lang="ts">
const { apiFetch } = useApi();
const toast = useToast();

const apiKeys = ref<any[]>([]);
const loading = ref(false);
const showCreateModal = ref(false);
const creating = ref(false);
const keyName = ref('');
const createdRawKey = ref<string | null>(null);

const fetchApiKeys = async () => {
  try {
    loading.value = true;
    const res = await apiFetch<any>('/api/v1/api-keys');
    apiKeys.value = res.api_keys;
  } catch (err) {
    console.error('Erreur api-keys :', err);
  } finally {
    loading.value = false;
  }
};

const handleCreateKey = async () => {
  try {
    creating.value = true;
    const res = await apiFetch<any>('/api/v1/api-keys', {
      method: 'POST',
      body: { name: keyName.value },
    });

    createdRawKey.value = res.raw_key;
    await fetchApiKeys();
  } catch (err: any) {
    toast.add({
      title: 'Erreur lors de la création',
      description: err?.data?.error?.message || 'Erreur inconnue.',
      color: 'red',
    });
  } finally {
    creating.value = false;
  }
};

const copyKey = () => {
  if (createdRawKey.value) {
    navigator.clipboard.writeText(createdRawKey.value);
    toast.add({ title: 'Clé d\'API copiée dans le presse-papier !', color: 'emerald' });
  }
};

const closeModal = () => {
  showCreateModal.value = false;
  keyName.value = '';
  createdRawKey.value = null;
};

const handleRevoke = async (id: string) => {
  if (!confirm('Êtes-vous sûr de vouloir révoquer cette clé d\'API ? Tout appel avec celle-ci sera immédiatement rejeté.')) return;

  try {
    await apiFetch(`/api/v1/api-keys/${id}`, { method: 'DELETE' });
    toast.add({ title: 'Clé d\'API révoquée', color: 'emerald' });
    await fetchApiKeys();
  } catch (err) {
    toast.add({ title: 'Erreur lors de la révocation', color: 'red' });
  }
};

const formatDate = (isoStr: string) => {
  const d = new Date(isoStr);
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

onMounted(() => {
  fetchApiKeys();
});
</script>
