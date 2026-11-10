<template>
  <span
    class="inline-block rounded-[2px] border border-line-strong px-1.5 text-xs leading-[1.6] text-ink-muted"
    :class="{ 'font-mono': mono }"
  >
    <slot />
  </span>
</template>

<script setup lang="ts">
/** Étiquette neutre. Les rôles et les permissions n'ont pas de couleur propre. */
defineProps<{ mono?: boolean }>();
</script>
