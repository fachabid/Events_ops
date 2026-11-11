<template>
  <div
    class="flex flex-wrap items-center justify-between gap-3 rounded-ui border border-danger/65 bg-danger/[0.09] px-3 py-2.5"
    role="alert"
  >
    <div class="min-w-0">
      <p class="text-ui font-medium text-ink">{{ title }}</p>
      <p v-if="description" class="text-xs text-ink-muted">{{ description }}</p>
    </div>
    <AppButton size="sm" :loading="retrying" @click="$emit('retry')">Réessayer</AppButton>
  </div>
</template>

<script setup lang="ts">
/** Échec d'une requête de chargement. Distinct de l'état vide, qui signifie « aucun résultat ». */
defineProps<{ title: string; description?: string; retrying?: boolean }>();
defineEmits<{ (e: 'retry'): void }>();
</script>
