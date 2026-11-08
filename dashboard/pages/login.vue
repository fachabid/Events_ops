<template>
  <div class="w-full">
    <div class="bg-[#0d1117] border border-[#30363d] rounded-xl p-6 sm:p-7 shadow-2xl shadow-black/80 relative overflow-hidden">
      <!-- Ligne d'accentuation supérieure discrète émeraude -->
      <div class="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-500 to-transparent opacity-80"></div>

      <!-- En-tête Console -->
      <div class="mb-6">
        <div class="flex items-center justify-between mb-3.5">
          <div class="flex items-center gap-2.5">
            <div class="w-7 h-7 rounded-lg bg-[#161b22] border border-[#30363d] flex items-center justify-center text-emerald-400 shadow-xs">
              <UIcon name="i-heroicons-bolt" class="w-4 h-4" />
            </div>
            <div>
              <span class="font-mono text-xs font-semibold text-[#f0f6fc] tracking-tight block">EventOps Console</span>
              <span class="text-[10px] font-mono text-[#8b949e] block">Moteur de fiabilité webhook</span>
            </div>
          </div>
          <span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-medium select-none">
            v0.1.0-prod
          </span>
        </div>

        <h1 class="text-lg font-semibold text-[#f0f6fc] tracking-tight">Authentification Opérateur</h1>
        <p class="text-xs text-[#8b949e] mt-1 leading-relaxed">
          Connectez-vous pour piloter le cluster de livraison, examiner les disjoncteurs et inspecter les files d'attente.
        </p>
      </div>

      <!-- Alerte d'échec de connexion -->
      <div
        v-if="errorMessage"
        class="mb-5 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2.5"
      >
        <UIcon name="i-heroicons-exclamation-triangle" class="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
        <div class="flex-1">
          <div class="font-semibold text-rose-200">Échec de connexion</div>
          <div class="text-[11px] text-rose-300/90 mt-0.5">{{ errorMessage }}</div>
        </div>
      </div>

      <!-- Formulaire de saisie -->
      <form @submit.prevent="handleSubmit" class="space-y-4">
        <div>
          <div class="flex items-center justify-between mb-1.5">
            <label class="block text-[11px] font-mono text-[#8b949e] font-medium tracking-wide">
              EMAIL PROFESSIONNEL
            </label>
            <span class="text-[10px] font-mono text-[#6e7681]">Compte vérifié</span>
          </div>
          <div class="relative">
            <div class="absolute left-3 top-1/2 -translate-y-1/2 text-[#6e7681]">
              <UIcon name="i-heroicons-envelope" class="w-4 h-4" />
            </div>
            <input
              v-model="email"
              type="email"
              required
              autofocus
              autocomplete="email"
              placeholder="admin@eventops.local"
              @input="errorMessage = ''"
              class="w-full bg-[#161b22] border border-[#30363d] rounded-lg pl-9 pr-3 py-2 text-xs text-[#f0f6fc] placeholder-[#6e7681] focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/40 transition font-mono"
            />
          </div>
        </div>

        <div>
          <div class="flex items-center justify-between mb-1.5">
            <label class="block text-[11px] font-mono text-[#8b949e] font-medium tracking-wide">
              MOT DE PASSE
            </label>
            <span class="text-[10px] font-mono text-[#6e7681]">Min. 8 caractères</span>
          </div>
          <div class="relative">
            <div class="absolute left-3 top-1/2 -translate-y-1/2 text-[#6e7681]">
              <UIcon name="i-heroicons-lock-closed" class="w-4 h-4" />
            </div>
            <input
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              required
              autocomplete="current-password"
              placeholder="••••••••••••"
              @input="errorMessage = ''"
              class="w-full bg-[#161b22] border border-[#30363d] rounded-lg pl-9 pr-9 py-2 text-xs text-[#f0f6fc] placeholder-[#6e7681] focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/40 transition font-mono"
            />
            <button
              type="button"
              tabindex="-1"
              @click="showPassword = !showPassword"
              class="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8b949e] hover:text-[#f0f6fc] transition cursor-pointer p-0.5"
              :title="showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'"
            >
              <UIcon :name="showPassword ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'" class="w-4 h-4" />
            </button>
          </div>
        </div>

        <button
          type="submit"
          :disabled="loading || !email || !password"
          class="w-full mt-2 py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold tracking-wide flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-md shadow-emerald-500/10 active:scale-[0.99]"
        >
          <UIcon v-if="loading" name="i-heroicons-arrow-path" class="w-4 h-4 animate-spin text-slate-950" />
          <UIcon v-else name="i-heroicons-arrow-right-end-on-rectangle" class="w-4 h-4 text-slate-950" />
          <span>{{ loading ? 'Authentification sécurisée...' : 'Ouvrir la console d\'exploitation' }}</span>
        </button>
      </form>

      <!-- Raccourci Développeur / Démonstration -->
      <div class="mt-6 pt-5 border-t border-[#21262d] space-y-2">
        <div class="flex items-center justify-between text-[11px] font-mono text-[#8b949e]">
          <span class="flex items-center gap-1.5 text-[#f0f6fc] font-medium">
            <UIcon name="i-heroicons-key" class="w-3.5 h-3.5 text-emerald-400" />
            <span>Identifiants initiaux (Démo locale)</span>
          </span>
          <span class="text-[10px] text-[#6e7681]">ADMIN</span>
        </div>

        <button
          type="button"
          @click="fillDefaults"
          class="w-full p-2.5 rounded-lg bg-[#161b22] hover:bg-[#1f242c] border border-[#30363d] text-left transition flex items-center justify-between group cursor-pointer"
          title="Pré-remplir les champs avec le compte initial"
        >
          <div class="font-mono text-[11px] text-[#c9d1d9] truncate mr-2">
            <span class="text-emerald-400 font-medium">admin@eventops.local</span>
            <span class="text-[#6e7681] mx-1.5">/</span>
            <span class="text-[#8b949e]">AdminEventOps2026!</span>
          </div>

          <span
            class="text-[10px] font-mono shrink-0 px-2 py-0.5 rounded transition flex items-center gap-1"
            :class="hasFilled ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-[#21262d] text-[#8b949e] group-hover:text-[#f0f6fc] border border-[#30363d]'"
          >
            <UIcon :name="hasFilled ? 'i-heroicons-check' : 'i-heroicons-arrow-down-tray'" class="w-3 h-3" />
            <span>{{ hasFilled ? 'Inséré !' : 'Insérer' }}</span>
          </span>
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
const hasFilled = ref(false);
let filledTimeout: any = null;

const { login, loading } = useAuth();
const router = useRouter();
const route = useRoute();

const fillDefaults = () => {
  email.value = 'admin@eventops.local';
  password.value = 'AdminEventOps2026!';
  errorMessage.value = '';
  hasFilled.value = true;
  if (filledTimeout) clearTimeout(filledTimeout);
  filledTimeout = setTimeout(() => {
    hasFilled.value = false;
  }, 2500);
};

const handleSubmit = async () => {
  if (!email.value || !password.value) return;
  errorMessage.value = '';
  try {
    await login(email.value, password.value);
    const redirectParam = (route.query.redirect as string) || '/';
    // Sécurité: valide que la redirection est un chemin relatif interne
    const safeTarget = redirectParam.startsWith('/') && !redirectParam.startsWith('//') ? redirectParam : '/';
    router.push(safeTarget);
  } catch (err: any) {
    errorMessage.value =
      err?.data?.error?.message ||
      err?.data?.message ||
      err?.message ||
      'Échec d’authentification. Veuillez vérifier vos identifiants.';
  }
};
</script>
