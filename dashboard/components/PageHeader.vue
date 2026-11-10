<template>
  <header class="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
    <div class="min-w-0">
      <h1 class="text-2xl font-semibold leading-tight tracking-tight text-ink">{{ title }}</h1>
      <p v-if="description || $slots.description" class="mt-1 max-w-[60ch] text-ui text-ink-muted">
        <slot name="description">{{ description }}</slot>
      </p>
    </div>
    <div v-if="$slots.default" class="flex flex-wrap items-center gap-2"><slot /></div>
  </header>
</template>

<script setup lang="ts">
/** En-tête d'écran : titre, une phrase au plus, actions à droite. Un seul bouton principal. */
defineProps<{ title: string; description?: string }>();
</script>
