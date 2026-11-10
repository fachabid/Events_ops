<template>
  <svg
    :width="size"
    :height="Math.round((size * 12) / 32)"
    viewBox="0 10 32 12"
    fill="none"
    class="shrink-0 text-ink"
    :role="label ? 'img' : undefined"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : 'true'"
  >
    <!-- Quatre tentatives (la dernière en accent) puis l'anneau de l'état final : le langage de la jauge d'échecs et des états -->
    <rect x="2" y="12.5" width="4.6" height="7" fill="currentColor" />
    <rect x="8.2" y="12.5" width="4.6" height="7" fill="currentColor" />
    <rect x="14.4" y="12.5" width="4.6" height="7" fill="currentColor" />
    <rect x="20.6" y="12.5" width="4.6" height="7" fill="rgb(var(--accent))" />
    <circle cx="29" cy="16" r="2.2" stroke="currentColor" stroke-width="1.7" />
  </svg>
</template>

<script setup lang="ts">
/** Signe EventOps : quatre segments et un anneau, en bandeau. `size` est la largeur en pixels. Décoratif par défaut ; fournir `label` s'il est seul. */
withDefaults(defineProps<{ size?: number; label?: string }>(), { size: 36 });
</script>
