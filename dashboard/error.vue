<template>
  <div class="flex min-h-dvh items-center justify-center bg-canvas px-4 py-10 text-ink">
    <main class="grid w-full max-w-sm gap-4">
      <p class="flex items-center gap-2.5 text-base font-semibold tracking-tight"><AppMark :size="42" />EventOps</p>
      <div>
        <h1 class="text-xl font-semibold tracking-tight">{{ title }}</h1>
        <p class="mt-1 text-ui text-ink-muted">{{ description }}</p>
      </div>
      <div class="flex gap-2">
        <AppButton variant="primary" @click="handleError">Retour à la vue d'ensemble</AppButton>
      </div>
      <p v-if="statusCode" class="font-mono text-xs text-ink-faint">Code {{ statusCode }}</p>
    </main>
  </div>
</template>

<script setup lang="ts">
import type { NuxtError } from '#app';

const props = defineProps<{ error: NuxtError }>();

const statusCode = computed(() => props.error?.statusCode);
const notFound = computed(() => statusCode.value === 404);
const title = computed(() => (notFound.value ? 'Page introuvable' : 'Une erreur est survenue'));
const description = computed(() =>
  notFound.value
    ? "L'adresse demandée n'existe pas ou a été déplacée."
    : "L'écran n'a pas pu s'afficher. Revenez à la vue d'ensemble et réessayez.",
);

useHead({ title: () => title.value });

const handleError = () => clearError({ redirect: '/' });
</script>
