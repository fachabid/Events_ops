<template>
  <div aria-busy="true" aria-live="polite">
    <span class="sr-only">Chargement en cours</span>
    <div
      v-for="row in rows"
      :key="row"
      class="flex items-center gap-4 border-b border-line px-3"
      :style="{ height: rowHeight }"
      aria-hidden="true"
    >
      <span
        v-for="(width, i) in widths"
        :key="i"
        class="block h-2.5 animate-row-pulse rounded-[2px] bg-line-strong"
        :style="{ width: `${width + ((row * 7 + i * 5) % 12)}%`, animationDelay: `${(row + i) * 60}ms` }"
      ></span>
    </div>
  </div>
</template>

<script setup lang="ts">
/** Lignes squelettes pour le premier chargement d'une liste (à la hauteur réelle des lignes, pour ne rien déplacer). */
withDefaults(
  defineProps<{
    rows?: number;
    /** Largeur approximative de chaque colonne, en pourcentage */
    widths?: number[];
    rowHeight?: string;
  }>(),
  { rows: 5, widths: () => [12, 34, 20, 12], rowHeight: '2.5rem' },
);
</script>
