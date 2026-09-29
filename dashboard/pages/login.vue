<template>
  <div class="w-full">
    <div class="bg-[#111827] border border-slate-800 rounded-2xl p-8 shadow-2xl relative">
      <!-- En-tête -->
      <div class="text-center mb-8">
        <div class="inline-flex w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 items-center justify-center mb-4 text-emerald-400">
          <UIcon name="i-heroicons-arrow-path-rounded-square" class="w-6 h-6" />
        </div>
        <h1 class="text-xl font-bold text-slate-100 tracking-tight">EventOps Console</h1>
        <p class="text-xs text-slate-400 mt-1.5">Authentification opérateur sécurisée (Session Cookie HttpOnly)</p>
      </div>

      <!-- Alerte Erreur -->
      <UAlert
        v-if="errorMessage"
        icon="i-heroicons-exclamation-triangle"
        color="red"
        variant="subtle"
        :title="errorMessage"
        class="mb-6 text-xs"
      />

      <!-- Formulaire -->
      <form @submit.prevent="handleSubmit" class="space-y-4">
        <div>
          <label class="block text-xs font-semibold text-slate-200 mb-1.5">Adresse Email</label>
          <UInput
            v-model="email"
            type="email"
            placeholder="admin@eventops.internal"
            icon="i-heroicons-envelope"
            size="md"
            required
            autofocus
            autocomplete="email"
            :ui="{ color: { white: { outline: 'bg-slate-900 border-slate-700 text-slate-100 focus:border-emerald-500' } } }"
          />
        </div>

        <div>
          <label class="block text-xs font-semibold text-slate-200 mb-1.5">Mot de Passe</label>
          <UInput
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            placeholder="••••••••••••"
            icon="i-heroicons-lock-closed"
            size="md"
            required
            autocomplete="current-password"
            :ui="{
              color: { white: { outline: 'bg-slate-900 border-slate-700 text-slate-100 focus:border-emerald-500' } },
              icon: { trailing: { pointer: '' } }
            }"
          >
            <template #trailing>
              <UButton
                type="button"
                color="gray"
                variant="link"
                size="xs"
                :icon="showPassword ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'"
                :padded="false"
                tabindex="-1"
                class="text-slate-400 hover:text-emerald-400 transition"
                title="Afficher ou masquer le mot de passe"
                @click="showPassword = !showPassword"
              />
            </template>
          </UInput>
        </div>

        <UButton
          type="submit"
          block
          color="emerald"
          size="md"
          :loading="loading"
          class="font-medium mt-6 shadow-sm transition"
        >
          Se connecter à la console
        </UButton>
      </form>

      <!-- Raccourci Développeur pour compte initial -->
      <div class="mt-6 pt-6 border-t border-slate-800 text-center">
        <div class="text-xs text-slate-400 mb-2">Identifiants préconfigurés par défaut :</div>
        <button
          type="button"
          @click="fillDefaults"
          class="text-xs font-mono text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 rounded-lg px-3 py-1.5 transition inline-flex items-center justify-center gap-1.5 mx-auto"
        >
          <UIcon name="i-heroicons-key" class="w-3.5 h-3.5" />
          admin@eventops.internal
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({
  layout: 'auth',
});

const email = ref('');
const password = ref('');
const showPassword = ref(false);
const errorMessage = ref('');
const { login, loading } = useAuth();
const router = useRouter();

const fillDefaults = () => {
  email.value = 'admin@eventops.internal';
  password.value = 'AdminSecret2026!';
};

const handleSubmit = async () => {
  errorMessage.value = '';
  try {
    await login(email.value, password.value);
    router.push('/');
  } catch (err: any) {
    errorMessage.value =
      err?.data?.error?.message ||
      'Échec d’authentification. Veuillez vérifier vos identifiants.';
  }
};
</script>
