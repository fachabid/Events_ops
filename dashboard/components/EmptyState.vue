<template>
  <div class="mx-auto grid max-w-lg justify-items-center gap-1.5 px-4 py-12 text-center">
    <!-- Aperçu fantôme : montre à quoi ressemblera la liste une fois remplie. Décoratif, jamais lu ni cliquable. -->
    <div
      v-if="$slots.preview"
      class="mb-5 w-full select-none rounded-ui border border-dashed border-line-strong bg-canvas/60 text-left opacity-80"
      aria-hidden="true"
    >
      <p class="border-b border-dashed border-line-strong px-4 py-1.5 text-xs text-ink-faint">Exemple</p>
      <slot name="preview" />
    </div>
    <p class="text-base font-medium text-ink">{{ title }}</p>
    <p v-if="description" class="max-w-[46ch] text-ui text-ink-muted">{{ description }}</p>
    <div v-if="$slots.default" class="mt-3"><slot /></div>
  </div>
</template>

<script setup lang="ts">
/** Absence de données : un aperçu de la structure attendue (facultatif), un titre, une phrase utile, une action. */
defineProps<{ title: string; description?: string }>();
</script>
