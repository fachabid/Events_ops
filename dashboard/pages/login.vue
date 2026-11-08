<template>
  <div class="w-full">
    <div class="bg-[#0d1117] border border-[#21262d] rounded-lg p-6 shadow-xl">
      <!-- En-tête Console -->
      <div class="mb-6">
        <div class="flex items-center gap-2 mb-3">
          <div class="w-6 h-6 rounded bg-[#161b22] border border-[#30363d] flex items-center justify-center text-emerald-400">
            <UIcon name="i-heroicons-bolt" class="w-3.5 h-3.5" />
          </div>
          <span class="font-mono text-xs font-semibold text-[#f0f6fc] tracking-tight">EventOps Engine</span>
          <span class="text-[10px] font-mono px-1.5 py-0.2 rounded bg-[#161b22] text-[#8b949e] border border-[#21262d] ml-auto">v0.1.0</span>
        </div>
        <h1 class="text-base font-semibold text-[#f0f6fc]">Connexion opérateur</h1>
        <p class="text-xs text-[#8b949e] mt-0.5">Accès d'ingénierie et d'exploitation sécurisé (HttpOnly JWT)</p>
      </div>

      <!-- Erreur de connexion -->
      <div
        v-if="errorMessage"
        class="mb-4 p-2.5 rounded bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-start gap-2"
      >
        <UIcon name="i-heroicons-exclamation-triangle" class="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
        <span>{{ errorMessage }}</span>
      </div>

      <!-- Formulaire de saisie -->
      <form @submit.prevent="handleSubmit" class="space-y-4">
        <div>
          <label class="block text-[11px] font-mono text-[#8b949e] mb-1">EMAIL OPÉRATEUR</label>
          <input
            v-model="email"
            type="email"
            required
            autofocus
            autocomplete="email"
            placeholder="admin@eventops.local"
            class="w-full bg-[#161b22] border border-[#30363d] rounded px-3 py-2 text-xs text-[#f0f6fc] placeholder-[#6e7681] focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/40 transition font-mono"
          />
        </div>

        <div>
          <div class="flex items-center justify-between mb-1">
            <label class="block text-[11px] font-mono text-[#8b949e]">MOT DE PASSE</label>
          </div>
          <div class="relative">
            <input
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              required
              autocomplete="current-password"
              placeholder="••••••••••••"
              class="w-full bg-[#161b22] border border-[#30363d] rounded px-3 py-2 pr-9 text-xs text-[#f0f6fc] placeholder-[#6e7681] focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/40 transition font-mono"
            />
            <button
              type="button"
              tabindex="-1"
              @click="showPassword = !showPassword"
              class="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8b949e] hover:text-[#f0f6fc] transition"
              title="Afficher/Masquer le mot de passe"
            >
              <UIcon :name="showPassword ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'" class="w-4 h-4" />
            </button>
          </div>
        </div>

        <button
          type="submit"
          :disabled="loading"
          class="w-full mt-2 py-2 px-3 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-semibold tracking-wide flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          <UIcon v-if="loading" name="i-heroicons-arrow-path" class="w-3.5 h-3.5 animate-spin" />
          <span>{{ loading ? 'Authentification...' : 'Ouvrir la console' }}</span>
        </button>
      </form>

      <!-- Raccourci Développeur -->
      <div class="mt-5 pt-4 border-t border-[#21262d] flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px]">
        <span class="text-[#6e7681] font-mono">Compte initial :</span>
        <button
          type="button"
          @click="fillDefaults"
          class="font-mono text-emerald-400 hover:text-emerald-300 hover:underline flex items-center gap-1 cursor-pointer text-left"
          title="Remplir automatiquement : admin@eventops.local / AdminEventOps2026!"
        >
          <UIcon name="i-heroicons-key" class="w-3 h-3 shrink-0" />
          <span>admin@eventops.local (remplir)</span>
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
  email.value = 'admin@eventops.local';
  password.value = 'AdminEventOps2026!';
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
