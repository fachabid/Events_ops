<template>
  <div class="grid gap-5">
    <div class="flex items-center gap-3 text-xl font-semibold tracking-tight">
      <AppMark :size="64" />
      EventOps
    </div>

    <div>
      <h1 class="text-2xl font-semibold tracking-tight">Connexion</h1>
      <p class="mt-1 text-ui text-ink-muted">La fiabilité de vos webhooks, sous votre contrôle.</p>
    </div>

    <form class="grid gap-4" novalidate @submit.prevent="handleSubmit">
      <AppField label="Adresse e-mail" v-slot="f">
        <AppInput
          :id="f.id"
          v-model="email"
          type="email"
          required
          autofocus
          autocomplete="email"
          placeholder="vous@exemple.fr"
          :invalid="!!errorMessage"
          :described-by="errorMessage ? 'login-error' : undefined"
          @update:model-value="errorMessage = ''"
        />
      </AppField>

      <AppField label="Mot de passe" v-slot="f">
        <div class="relative">
          <AppInput
            :id="f.id"
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            required
            autocomplete="current-password"
            class="pr-20"
            :invalid="!!errorMessage"
            :described-by="errorMessage ? 'login-error' : undefined"
            @update:model-value="errorMessage = ''"
          />
          <button
            type="button"
            class="absolute right-1 top-1 h-6 rounded-ui px-2 text-xs text-ink-muted hover:bg-raised hover:text-ink"
            @click="showPassword = !showPassword"
          >
            {{ showPassword ? 'Masquer' : 'Afficher' }}
          </button>
        </div>
      </AppField>

      <div v-if="errorMessage" id="login-error" class="rounded-ui border border-danger/65 bg-danger/[0.09] px-3 py-2" role="alert">
        <p class="text-ui font-medium text-ink">{{ email && password ? 'Connexion impossible' : 'Champs manquants' }}</p>
        <p class="text-xs text-ink-muted">{{ errorMessage }}</p>
      </div>

      <AppButton
        variant="primary"
        type="submit"
        class="!h-[36px] w-full"
        :loading="loading"
      >
        {{ loading ? 'Connexion…' : 'Se connecter' }}
      </AppButton>
    </form>

    <!-- Développement uniquement : n'existe que si dashboard/.env définit les identifiants (voir nuxt.config.ts) -->
    <div v-if="demoCredentials" class="grid gap-2 border-t border-line pt-4 text-xs text-ink-muted">
      <p><AppTag>Développement</AppTag> Compte défini dans <span class="font-mono">dashboard/.env</span></p>
      <AppButton size="sm" class="self-start" @click="fillDefaults">{{ hasFilled ? 'Champs remplis' : 'Remplir les champs' }}</AppButton>
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({
  layout: 'auth',
});

useHead({ title: 'Connexion' });

const email = ref('');
const password = ref('');
const showPassword = ref(false);
const errorMessage = ref('');
const hasFilled = ref(false);
let filledTimeout: ReturnType<typeof setTimeout> | null = null;

const { login, loading } = useAuth();
const router = useRouter();
const route = useRoute();

// Identifiants de démonstration : uniquement si dashboard/.env les définit (développement).
// Vides dans un build de production, le bloc n'est alors pas affiché.
const runtimeConfig = useRuntimeConfig();
const demoCredentials = computed(() => {
  const demo = runtimeConfig.public.demoLogin as { email?: string; password?: string } | undefined;
  return demo?.email && demo?.password ? { email: demo.email, password: demo.password } : null;
});

const fillDefaults = () => {
  if (!demoCredentials.value) return;
  email.value = demoCredentials.value.email;
  password.value = demoCredentials.value.password;
  errorMessage.value = '';
  hasFilled.value = true;
  if (filledTimeout) clearTimeout(filledTimeout);
  filledTimeout = setTimeout(() => {
    hasFilled.value = false;
  }, 2500);
};

const handleSubmit = async () => {
  if (!email.value || !password.value) {
    errorMessage.value = "Renseignez votre adresse e-mail et votre mot de passe.";
    return;
  }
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
      'Vérifiez votre adresse e-mail et votre mot de passe.';
  }
};

onUnmounted(() => {
  if (filledTimeout) clearTimeout(filledTimeout);
});
</script>
