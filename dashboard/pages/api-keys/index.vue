<template>
  <div class="space-y-5">
    <!-- En-tête -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#21262d]">
      <div>
        <h1 class="text-base font-semibold text-[#f0f6fc] tracking-tight flex items-center gap-2">
          Clés d'API M2M
          <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-[#161b22] text-[#8b949e] border border-[#21262d]">
            API KEYS
          </span>
        </h1>
        <p class="text-xs text-[#8b949e] mt-0.5 font-mono">Authentification Machine-to-Machine pour l'ingestion d'événements (Header X-API-Key)</p>
      </div>

      <div class="flex items-center gap-2">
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

    <!-- Filtres d'état segmentés -->
    <div class="flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
      <div class="flex items-center gap-1 bg-[#0d1117] p-1 rounded border border-[#21262d]">
        <button
          type="button"
          @click="statusFilter = 'ALL'"
          class="px-2.5 py-1 rounded transition cursor-pointer"
          :class="statusFilter === 'ALL' ? 'bg-[#161b22] text-[#f0f6fc] border border-[#30363d] font-semibold' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
        >
          TOUTES ({{ apiKeys.length }})
        </button>
        <button
          type="button"
          @click="statusFilter = 'ACTIVE'"
          class="px-2.5 py-1 rounded transition cursor-pointer"
          :class="statusFilter === 'ACTIVE' ? 'bg-[#161b22] text-[#f0f6fc] border border-[#30363d] font-semibold' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
        >
          ACTIVES ({{ activeCount }})
        </button>
        <button
          type="button"
          @click="statusFilter = 'REVOKED'"
          class="px-2.5 py-1 rounded transition cursor-pointer"
          :class="statusFilter === 'REVOKED' ? 'bg-[#161b22] text-[#f0f6fc] border border-[#30363d] font-semibold' : 'text-[#8b949e] hover:text-[#f0f6fc]'"
        >
          RÉVOQUÉES ({{ revokedCount }})
        </button>
      </div>

      <div class="text-[11px] text-[#6e7681]">
        {{ filteredKeys.length }} clé{{ filteredKeys.length > 1 ? 's' : '' }} affichée{{ filteredKeys.length > 1 ? 's' : '' }}
      </div>
    </div>

    <!-- Tableau des Clés d'API -->
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg overflow-hidden font-mono text-xs">
      <div v-if="loading" class="p-12 text-center text-xs text-slate-400 font-mono">
        Chargement des clés d'accès...
      </div>
      <div v-else-if="filteredKeys.length === 0" class="p-12 text-center text-xs text-slate-400">
        <span v-if="statusFilter === 'ALL'">Aucune clé d'API générée. Créez-en une pour commencer à ingérer des événements depuis vos microservices.</span>
        <span v-else-if="statusFilter === 'ACTIVE'">Aucune clé active enregistrée.</span>
        <span v-else>Aucune clé révoquée.</span>
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-900/80 text-slate-300 border-b border-slate-800 uppercase font-mono text-xs tracking-wider">
            <tr>
              <th class="py-3.5 px-4 font-semibold">Nom de la Clé</th>
              <th class="py-3.5 px-4 font-semibold">Préfixe Identifiant</th>
              <th class="py-3.5 px-4 font-semibold">Permissions</th>
              <th class="py-3.5 px-4 font-semibold">Statut</th>
              <th class="py-3.5 px-4 font-semibold">Dernière Utilisation</th>
              <th class="py-3.5 px-4 font-semibold">Date de Création</th>
              <th class="py-3.5 px-4 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80 font-sans">
            <tr
              v-for="k in filteredKeys"
              :key="k.id"
              class="hover:bg-slate-800/40 transition cursor-pointer"
              :class="{ 'opacity-60': !k.is_active }"
              @click="openDetails(k)"
            >
              <td class="py-3.5 px-4 font-semibold text-white">
                {{ k.name }}
              </td>

              <td class="py-3.5 px-4 font-mono text-teal-300 font-bold">
                {{ k.key_prefix }}...
              </td>

              <td class="py-3.5 px-4">
                <div class="flex flex-wrap gap-1">
                  <UBadge
                    v-for="perm in formatPermissions(k.permissions)"
                    :key="perm"
                    color="gray"
                    variant="subtle"
                    size="xs"
                    class="font-mono text-[11px]"
                  >
                    {{ perm }}
                  </UBadge>
                </div>
              </td>

              <!-- Statut (Indicateur Passif - Zéro confusion bouton) -->
              <td class="py-3.5 px-4">
                <div
                  class="inline-flex items-center gap-2 text-xs font-sans text-[#c9d1d9] cursor-default select-none"
                  :title="k.is_active ? 'Clé opérationnelle pour l\'ingestion de webhooks' : 'Clé révoquée : tout appel sera rejeté avec une erreur 401'"
                >
                  <span
                    class="w-2 h-2 rounded-full shrink-0"
                    :class="k.is_active ? 'bg-emerald-400 ring-2 ring-emerald-400/20' : 'bg-rose-500'"
                  ></span>
                  <span class="font-medium">{{ k.is_active ? 'Actif' : 'Révoqué' }}</span>
                </div>
              </td>

              <td class="py-3.5 px-4 font-mono text-slate-300 text-xs">
                {{ k.last_used_at ? formatDate(k.last_used_at) : 'Jamais' }}
              </td>

              <td class="py-3.5 px-4 font-mono text-slate-400 text-xs">
                {{ formatDate(k.created_at) }}
              </td>

              <td class="py-3.5 px-4 text-right" @click.stop>
                <div class="flex items-center justify-end gap-1.5">
                  <!-- Action Voir les détails & snippets -->
                  <button
                    type="button"
                    @click="openDetails(k)"
                    class="p-1.5 rounded-md text-[#8b949e] hover:text-[#f0f6fc] bg-[#161b22] hover:bg-[#21262d] border border-[#30363d]/60 hover:border-[#484f58] active:scale-95 shadow-xs transition-all cursor-pointer"
                    title="Voir les détails et snippets d'intégration"
                  >
                    <UIcon name="i-heroicons-eye" class="w-4 h-4" />
                  </button>

                  <!-- Action Clé Active : Révoquer -->
                  <button
                    v-if="canOperate && k.is_active"
                    type="button"
                    @click="promptRevoke(k)"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-mono font-medium text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 active:scale-95 border border-amber-500/30 shadow-xs transition-all cursor-pointer"
                    title="Révoquer cette clé (désactivation)"
                  >
                    <UIcon name="i-heroicons-no-symbol" class="w-3.5 h-3.5" />
                    <span>Révoquer</span>
                  </button>

                  <!-- Action Clé Révoquée : Réactiver -->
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

                  <!-- Action Clé Révoquée : Supprimer Définitivement -->
                  <button
                    v-if="isAdmin && !k.is_active"
                    type="button"
                    @click="promptPermanentDelete(k)"
                    class="p-1.5 rounded-md text-[#8b949e] hover:text-rose-400 bg-[#161b22] hover:bg-rose-500/15 border border-[#30363d]/60 hover:border-rose-500/30 active:scale-95 shadow-xs transition-all cursor-pointer"
                    title="Supprimer définitivement de la base"
                  >
                    <UIcon name="i-heroicons-trash" class="w-4 h-4" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Modal Création de Clé d'API -->
    <UModal v-model="showCreateModal" :prevent-close="creating || !!createdRawKey">
      <div class="p-6 bg-[#111827] text-slate-100 rounded-xl space-y-5">
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <UIcon name="i-heroicons-key" class="w-4 h-4 text-teal-400" />
            {{ createdRawKey ? 'Clé d\'API Générée avec Succès' : 'Générer une Nouvelle Clé d\'API' }}
          </h3>
          <UButton
            v-if="!creating"
            icon="i-heroicons-x-mark"
            color="gray"
            variant="ghost"
            size="xs"
            @click="closeModal"
          />
        </div>

        <!-- Étape 1 : Formulaire de saisie -->
        <form v-if="!createdRawKey" @submit.prevent="handleCreateKey" class="space-y-4 text-xs">
          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">
              Nom de la clé (Usage / Service appelant) <span class="text-rose-400">*</span>
            </label>
            <UInput
              v-model="keyName"
              placeholder="ex: Microservice Paiement Checkout, CLI Développeur"
              size="sm"
              required
              autofocus
              :disabled="creating"
              :ui="{ color: { white: { outline: 'bg-slate-900 border-slate-700 text-slate-100 focus:border-emerald-500' } } }"
            />
          </div>

          <div>
            <label class="block text-slate-300 mb-1.5 font-medium">Droits d'accès (Permissions)</label>
            <div class="space-y-2 bg-slate-900/60 p-3 rounded-lg border border-slate-800">
              <label class="flex items-center gap-2 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  v-model="permEventsWrite"
                  class="rounded bg-slate-800 border-slate-700 text-emerald-500 focus:ring-emerald-500/20"
                />
                <span class="font-mono text-emerald-400">events:write</span>
                <span class="text-slate-400 text-[11px]">— Ingestion asynchrone de webhooks HTTP</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  v-model="permEventsRead"
                  class="rounded bg-slate-800 border-slate-700 text-emerald-500 focus:ring-emerald-500/20"
                />
                <span class="font-mono text-teal-400">events:read</span>
                <span class="text-slate-400 text-[11px]">— Consultation des statuts et métriques</span>
              </label>
            </div>
          </div>

          <div class="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <UButton color="gray" variant="ghost" size="sm" :disabled="creating" @click="closeModal">
              Annuler
            </UButton>
            <UButton
              type="submit"
              color="emerald"
              size="sm"
              :loading="creating"
              :disabled="creating || !keyName.trim()"
            >
              Générer la clé
            </UButton>
          </div>
        </form>

        <!-- Étape 2 : Révélation sécurisée unique avec bouton Copier -->
        <div v-else class="space-y-4">
          <UAlert
            icon="i-heroicons-shield-exclamation"
            color="amber"
            variant="subtle"
            title="Conservez cette clé secrète maintenant"
            description="Pour des impératifs stricts de sécurité, cette clé en clair ne sera plus JAMAIS accessible une fois cette boîte fermée. En cas de perte, il faudra la révoquer et en générer une nouvelle."
            class="text-xs"
          />

          <div class="space-y-1.5">
            <label class="block text-slate-300 text-xs font-medium">Clé secrète d'ingestion (Header X-API-Key) :</label>
            <div class="p-3 bg-slate-950 border border-slate-800 rounded-lg flex items-center justify-between gap-3">
              <code class="text-xs font-mono text-emerald-400 select-all break-all tracking-wide font-semibold">
                {{ createdRawKey }}
              </code>
              <UButton
                :icon="copied ? 'i-heroicons-check' : 'i-heroicons-clipboard-document'"
                :color="copied ? 'emerald' : 'gray'"
                variant="solid"
                size="xs"
                class="shrink-0 transition"
                @click="copyKey"
              >
                {{ copied ? 'Copié !' : 'Copier' }}
              </UButton>
            </div>
          </div>

          <div class="space-y-1.5 pt-1">
            <div class="flex items-center justify-between">
              <label class="block text-slate-300 text-xs font-medium">Commande d'ingestion cURL prête à l'emploi :</label>
              <button
                type="button"
                class="text-[10px] text-emerald-400 hover:underline font-mono cursor-pointer"
                @click="copyCreatedCurlSnippet"
              >
                COPIER CURL
              </button>
            </div>
            <pre class="p-3 bg-slate-950 border border-slate-800 rounded-lg text-[11px] font-mono text-emerald-400 overflow-x-auto select-all leading-relaxed">curl -X POST http://localhost:3000/api/v1/events \
  -H "X-API-Key: {{ createdRawKey }}" \
  -H "Content-Type: application/json" \
  -d '{
    "endpoint_id": "&lt;ID_DESTINATION&gt;",
    "event_type": "user.signup",
    "payload": { "user_id": 42, "email": "dev@example.com" }
  }'</pre>
          </div>

          <div class="flex justify-end pt-3 border-t border-slate-800">
            <UButton
              color="emerald"
              variant="solid"
              size="sm"
              @click="closeModal"
            >
              J'ai bien sauvegardé cette clé
            </UButton>
          </div>
        </div>
      </div>
    </UModal>

    <!-- Modal d'Inspection Approfondie de la Clé d'API -->
    <UModal v-model="showDetailsModal" :ui="{ width: 'max-w-3xl' }">
      <div v-if="selectedApiKey" class="p-6 bg-[#111827] text-slate-100 rounded-xl space-y-6">
        <!-- En-tête Modal -->
        <div class="flex items-start justify-between border-b border-slate-800 pb-4">
          <div>
            <div class="flex items-center gap-3">
              <h3 class="text-base font-bold text-white">{{ selectedApiKey.name }}</h3>
              <UBadge
                :color="selectedApiKey.is_active ? 'emerald' : 'red'"
                variant="subtle"
                size="xs"
                class="font-mono text-[11px] font-semibold"
              >
                {{ selectedApiKey.is_active ? 'ACTIF' : 'RÉVOQUÉ' }}
              </UBadge>
            </div>
            <div class="text-xs font-mono text-slate-400 mt-1 flex items-center gap-2">
              <span>ID : {{ selectedApiKey.id }}</span>
              <UIcon
                name="i-heroicons-clipboard-document"
                class="w-3.5 h-3.5 text-slate-400 hover:text-white cursor-pointer transition"
                title="Copier l'UUID"
                @click="copySnippetText(selectedApiKey.id, 'ID copié !')"
              />
            </div>
          </div>

          <UButton icon="i-heroicons-x-mark" color="gray" variant="ghost" size="xs" @click="showDetailsModal = false" />
        </div>

        <!-- Synthèse Clé & Métadonnées -->
        <div class="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div class="p-3 bg-slate-900/60 rounded-lg border border-slate-800 min-w-0">
            <span class="text-slate-400 block text-[11px]">Préfixe public :</span>
            <span
              class="font-mono text-teal-300 font-bold text-xs mt-0.5 block truncate select-all"
              :title="selectedApiKey.key_prefix"
            >
              {{ selectedApiKey.key_prefix }}...
            </span>
          </div>

          <div class="p-3 bg-slate-900/60 rounded-lg border border-slate-800 min-w-0">
            <span class="text-slate-400 block text-[11px]">Permissions :</span>
            <div class="flex flex-wrap gap-1 mt-0.5">
              <UBadge
                v-for="p in formatPermissions(selectedApiKey.permissions)"
                :key="p"
                color="gray"
                variant="subtle"
                size="xs"
                class="font-mono text-[10px]"
              >
                {{ p }}
              </UBadge>
            </div>
          </div>

          <div class="p-3 bg-slate-900/60 rounded-lg border border-slate-800 min-w-0">
            <span class="text-slate-400 block text-[11px]">Date de création :</span>
            <span class="font-mono text-slate-200 text-xs mt-0.5 block truncate">{{ formatDate(selectedApiKey.created_at) }}</span>
          </div>

          <div class="p-3 bg-slate-900/60 rounded-lg border border-slate-800 min-w-0">
            <span class="text-slate-400 block text-[11px]">Dernière activité :</span>
            <span class="font-mono text-slate-200 text-xs mt-0.5 block truncate">
              {{ selectedApiKey.last_used_at ? formatDate(selectedApiKey.last_used_at) : 'Jamais' }}
            </span>
          </div>
        </div>

        <!-- Section Snippets d'intégration -->
        <div class="space-y-3">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-2">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-xs font-semibold text-white">Exemple d'Ingestion Webhook HTTP :</span>
              <div class="flex items-center gap-1 bg-slate-900 p-0.5 rounded border border-slate-800 text-[11px]">
                <button
                  type="button"
                  @click="codeSnippetLang = 'curl'"
                  class="px-2.5 py-0.5 rounded font-mono transition"
                  :class="codeSnippetLang === 'curl' ? 'bg-slate-800 text-emerald-400 font-bold' : 'text-slate-400 hover:text-slate-200'"
                >
                  cURL
                </button>
                <button
                  type="button"
                  @click="codeSnippetLang = 'node'"
                  class="px-2.5 py-0.5 rounded font-mono transition"
                  :class="codeSnippetLang === 'node' ? 'bg-slate-800 text-emerald-400 font-bold' : 'text-slate-400 hover:text-slate-200'"
                >
                  Node.js
                </button>
                <button
                  type="button"
                  @click="codeSnippetLang = 'python'"
                  class="px-2.5 py-0.5 rounded font-mono transition"
                  :class="codeSnippetLang === 'python' ? 'bg-slate-800 text-emerald-400 font-bold' : 'text-slate-400 hover:text-slate-200'"
                >
                  Python
                </button>
              </div>
            </div>

            <UButton
              icon="i-heroicons-clipboard-document"
              color="gray"
              variant="ghost"
              size="2xs"
              class="text-slate-400 hover:text-white shrink-0 self-end sm:self-auto"
              @click="copySnippetText(currentCodeSnippet, 'Snippet copié !')"
            >
              Copier Exemple
            </UButton>
          </div>

          <pre class="p-3.5 bg-slate-950 border border-slate-800 rounded-lg font-mono text-emerald-400 text-xs overflow-x-auto max-h-56">{{ currentCodeSnippet }}</pre>
        </div>

        <!-- Pied de Modal : Actions -->
        <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-slate-800">
          <div v-if="canOperate" class="flex flex-wrap items-center gap-2">
            <UButton
              v-if="selectedApiKey.is_active"
              icon="i-heroicons-no-symbol"
              color="amber"
              variant="outline"
              size="sm"
              @click="handleRevokeFromModal"
            >
              Révoquer cette clé
            </UButton>
            <template v-else>
              <UButton
                icon="i-heroicons-arrow-path"
                color="emerald"
                variant="outline"
                size="sm"
                @click="handleReactivateFromModal"
              >
                Réactiver la clé
              </UButton>
              <UButton
                v-if="isAdmin"
                icon="i-heroicons-trash"
                color="red"
                variant="outline"
                size="sm"
                @click="handlePermanentDeleteFromModal"
              >
                Supprimer définitivement
              </UButton>
            </template>
          </div>
          <div v-else></div>

          <UButton color="gray" size="sm" class="self-end sm:self-auto shrink-0" @click="showDetailsModal = false">Fermer</UButton>
        </div>
      </div>
    </UModal>

    <!-- Modal Confirmation Révocation / Suppression Définitive -->
    <ConfirmModal
      :model-value="confirmAction !== null"
      @update:model-value="(val: boolean) => { if (!val) confirmAction = null; }"
      :title="confirmAction === 'revoke' ? 'Révoquer la clé d\'API' : 'Supprimer définitivement la clé'"
      :description="confirmAction === 'revoke' ? 'Tous les microservices utilisant cette clé se verront refuser l\'accès.' : 'Cette action est irréversible. L\'empreinte de la clé sera définitivement effacée de la base.'"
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
const statusFilter = ref<'ALL' | 'ACTIVE' | 'REVOKED'>('ALL');
const confirmAction = ref<'revoke' | 'delete' | null>(null);
const keyForAction = ref<any>(null);
const actionLoading = ref(false);

const activeCount = computed(() => apiKeys.value.filter((k) => k.is_active).length);
const revokedCount = computed(() => apiKeys.value.filter((k) => !k.is_active).length);

const filteredKeys = computed(() => {
  if (statusFilter.value === 'ACTIVE') {
    return apiKeys.value.filter((k) => k.is_active);
  }
  if (statusFilter.value === 'REVOKED') {
    return apiKeys.value.filter((k) => !k.is_active);
  }
  return apiKeys.value;
});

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
    if (p === 'events:write') return 'Ingestion (events:write)';
    if (p === 'events:read') return 'Lecture (events:read)';
    return p;
  });
};

const fetchKeys = async () => {
  try {
    loading.value = true;
    const res = await apiFetch<any>('/api/v1/api-keys');
    apiKeys.value = res.api_keys || [];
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

    // Supporte res.raw_key ou res.api_key.raw_key
    createdRawKey.value = res.raw_key || res.api_key?.raw_key;

    toast.add({
      title: 'Clé d\'API générée avec succès',
      description: 'Copiez la clé immédiatement.',
      color: 'emerald',
      icon: 'i-heroicons-check-circle',
    });

    // Rafraîchir la liste en arrière-plan sans fermer le modal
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
      // Fallback si non-HTTPS ou bloqué par le navigateur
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
