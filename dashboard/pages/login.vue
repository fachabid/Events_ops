<template>
  <div class="w-full">
    <div class="bg-[#0d121f] border border-slate-800/90 rounded-2xl p-8 shadow-2xl backdrop-blur-xl relative">
      <!-- En-tête -->
      <div class="text-center mb-8">
        <div class="inline-flex w-14 h-14 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-400 p-[1px] shadow-lg shadow-emerald-500/20 mb-4">
          <div class="w-full h-full bg-[#090d16] rounded-[15px] flex items-center justify-center">
            <UIcon name="i-heroicons-bolt" class="w-7 h-7 text-emerald-400" />
          </div>
        </div>
        <h1 class="text-2xl font-bold text-white tracking-tight">EventOps Console</h1>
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
          <label class="block text-xs font-medium text-slate-300 mb-1.5">Adresse Email</label>
          <UInput
            v-model="email"
            type="email"
            placeholder="admin@eventops.internal"
            icon="i-heroicons-envelope"
            size="md"
            required
            autofocus
            autocomplete="email"
            :ui="{ color: { white: { outline: 'bg-slate-900/60 border-slate-700 focus:border-emerald-500' } } }"
          />
        </div>

        <div>
          <label class="block text-xs font-medium text-slate-300 mb-1.5">Mot de Passe</label>
          <UInput
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            placeholder="••••••••••••"
            icon="i-heroicons-lock-closed"
            size="md"
            required
            autocomplete="current-password"
            :ui="{
              color: { white: { outline: 'bg-slate-900/60 border-slate-700 focus:border-emerald-500' } },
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
          class="font-medium mt-6 shadow-lg shadow-emerald-500/20 hover:shadow-emerald-500/30 transition"
        >
          Se connecter à la console
        </UButton>
      </form>

      <!-- Raccourci Développeur pour compte initial -->
      <div class="mt-6 pt-6 border-t border-slate-800/80 text-center">
        <div class="text-[11px] text-slate-500 mb-2">Identifiants préconfigurés par défaut :</div>
        <button
          type="button"
          @click="fillDefaults"
          class="text-xs font-mono text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 rounded-lg px-2.5 py-1.5 transition flex items-center justify-center gap-1.5 mx-auto"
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
