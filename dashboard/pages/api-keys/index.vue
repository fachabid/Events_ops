<template>
  <div class="space-y-6">
    <!-- En-tête -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">Clés d'API (Ingestion)</h1>
        <p class="text-sm text-slate-300 mt-1">Authentification sécurisée pour émettre des webhooks via HTTP (Header X-API-Key)</p>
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
    <div class="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden shadow-sm">
      <div v-if="loading" class="p-12 text-center text-xs text-slate-400 font-mono">
        Chargement des clés d'accès...
      </div>
      <div v-else-if="apiKeys.length === 0" class="p-12 text-center text-xs text-slate-400">
        Aucune clé d'API générée. Créez-en une pour commencer à ingérer des événements depuis vos microservices.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-900/80 text-slate-300 border-b border-slate-800 uppercase font-mono text-xs tracking-wider">
            <tr>
              <th class="py-3.5 px-4 font-semibold">Nom de la Clé</th>
              <th class="py-3.5 px-4 font-semibold">Préfixe Identifiant</th>
              <th class="py-3.5 px-4 font-semibold">Dernière Utilisation</th>
              <th class="py-3.5 px-4 font-semibold">Date de Création</th>
              <th class="py-3.5 px-4 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80 font-sans">
            <tr
              v-for="k in apiKeys"
              :key="k.id"
              class="hover:bg-slate-800/40 transition"
            >
              <td class="py-3.5 px-4 font-semibold text-white">
                {{ k.name }}
              </td>

              <td class="py-3.5 px-4 font-mono text-teal-300 font-bold">
                {{ k.key_prefix }}...
              </td>

              <td class="py-3.5 px-4 font-mono text-slate-300 text-xs">
                {{ k.last_used_at ? formatDate(k.last_used_at) : 'Jamais' }}
              </td>

              <td class="py-3.5 px-4 font-mono text-slate-400 text-xs">
                {{ formatDate(k.created_at) }}
              </td>

              <td class="py-3.5 px-4 text-right">
                <UButton
                  icon="i-heroicons-trash"
                  color="red"
                  variant="ghost"
                  size="xs"
                  class="text-rose-400 hover:text-rose-300"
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
      <div class="p-6 bg-[#111827] text-slate-100 rounded-xl space-y-5">
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <UIcon name="i-heroicons-key" class="w-4 h-4 text-teal-400" />
            Générer une Nouvelle Clé d'API
          </h3>
          <UButton icon="i-heroicons-x-mark" color="gray" variant="ghost" size="xs" @click="showCreateModal = false" />
        </div>

        <!-- Formulaire de saisie du nom -->
        <form v-if="!createdRawKey" @submit.prevent="handleCreateKey" class="space-y-4 text-xs">
          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">Nom de la clé (Usage / Service appelant)</label>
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
            title="Conservez cette clé en lieu sûr"
            description="Elle ne sera plus jamais réaffichée. En cas de perte, vous devrez en générer une nouvelle."
            class="text-xs"
          />

          <div class="p-3.5 bg-slate-950 border border-slate-800 rounded-lg flex items-center justify-between gap-2">
            <code class="text-xs font-mono text-teal-300 select-all break-all">{{ createdRawKey }}</code>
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

const fetchKeys = async () => {
  try {
    loading.value = true;
    const res = await apiFetch<any>('/api/v1/api-keys');
    apiKeys.value = res.api_keys;
  } catch (err) {
    console.error('Erreur chargement clés :', err);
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
    createdRawKey.value = res.api_key.raw_key;
    toast.add({
      title: 'Clé d\'API créée',
      description: 'Copiez la clé maintenant avant de fermer.',
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });
    await fetchKeys();
  } catch (err: any) {
    toast.add({
      title: 'Erreur de génération',
      description: err?.data?.error?.message || 'Échec de création.',
      color: 'red',
    });
  } finally {
    creating.value = false;
  }
};

const copyKey = async () => {
  if (!createdRawKey.value) return;
  try {
    await navigator.clipboard.writeText(createdRawKey.value);
    toast.add({ title: 'Clé copiée dans le presse-papier !', color: 'emerald', timeout: 2000 });
  } catch {
    toast.add({ title: 'Échec de copie', color: 'red' });
  }
};

const closeModal = () => {
  showCreateModal.value = false;
  createdRawKey.value = null;
  keyName.value = '';
};

const handleRevoke = async (id: string) => {
  if (!confirm('Révoquer définitivement cette clé d\'API ? Les services l\'utilisant ne pourront plus envoyer d\'événements.')) return;
  try {
    await apiFetch(`/api/v1/api-keys/${id}`, { method: 'DELETE' });
    toast.add({ title: 'Clé d\'API révoquée', color: 'emerald' });
    await fetchKeys();
  } catch (err: any) {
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
  fetchKeys();
});
</script>
