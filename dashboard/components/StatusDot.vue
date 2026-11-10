<template>
  <span class="inline-flex items-center gap-2 whitespace-nowrap">
    <span class="h-2 w-2 shrink-0 rounded-full" :class="dotClass" aria-hidden="true"></span>
    <span v-if="label || $slots.default" :class="labelClass"><slot>{{ label }}</slot></span>
  </span>
</template>

<script setup lang="ts">
import type { Tone } from '~/composables/useStatus';

/**
 * Point d'état et libellé. La couleur ne suffit jamais : le libellé est toujours présent.
 * Un état normal (ok, idle) reste discret, un état à surveiller prend la couleur du texte.
 *  - failed : anneau rouge (échec simple), à distinguer du point plein rouge (échec définitif)
 *  - idle   : anneau gris (en pause, révoqué, désactivé)
 */
const props = defineProps<{
  tone: Tone;
  label?: string;
  /** Texte en couleur de texte normale, quel que soit l'état */
  plain?: boolean;
}>();

const dotClass = computed(() => {
  switch (props.tone) {
    case 'ok':
      return 'bg-ok';
    case 'warn':
      return 'bg-warn';
    case 'danger':
      return 'bg-danger';
    case 'info':
      return 'bg-accent';
    case 'failed':
      return 'bg-transparent shadow-[inset_0_0_0_1.5px_rgb(var(--danger))]';
    default:
      return 'bg-transparent shadow-[inset_0_0_0_1.5px_rgb(var(--text-faint))]';
  }
});

const labelClass = computed(() => {
  if (props.plain) return 'text-ink';
  switch (props.tone) {
    case 'warn':
      return 'text-warn';
    case 'danger':
    case 'failed':
      return 'text-danger';
    case 'info':
      return 'text-ink';
    case 'idle':
      return 'text-ink-faint';
    default:
      return 'text-ink-muted';
  }
});
</script>
