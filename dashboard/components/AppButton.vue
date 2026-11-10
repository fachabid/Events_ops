<template>
  <component
    :is="to ? NuxtLink : 'button'"
    :to="to"
    :type="to ? undefined : type"
    :disabled="!to && (disabled || loading)"
    :aria-busy="loading || undefined"
    :aria-disabled="to && disabled ? 'true' : undefined"
    :class="classes"
  >
    <span
      v-if="loading"
      class="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent"
      aria-hidden="true"
    ></span>
    <UIcon v-else-if="icon" :name="icon" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    <slot />
  </component>
</template>

<script setup lang="ts">
import { NuxtLink } from '#components';

/**
 * Bouton. Un seul bouton `primary` par écran : l'action principale.
 * `danger` est bordé ; `danger-solid` n'apparaît que dans une confirmation destructive.
 */
const props = withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-solid';
    size?: 'md' | 'sm';
    type?: 'button' | 'submit' | 'reset';
    to?: string;
    icon?: string;
    /** Bouton carré, sans texte : fournir un aria-label */
    iconOnly?: boolean;
    loading?: boolean;
    disabled?: boolean;
  }>(),
  { variant: 'secondary', size: 'md', type: 'button' },
);

// Chaque variante fixe sa propre couleur de bordure (pas de couleur par défaut dans la base : les classes se contrediraient)
const VARIANTS: Record<string, string> = {
  primary: 'border-transparent bg-accent text-accent-ink hover:bg-accent-hover',
  secondary: 'border-line-strong text-ink hover:border-ink-faint hover:bg-raised',
  ghost: 'border-transparent text-ink-muted hover:bg-raised hover:text-ink',
  danger: 'border-danger/55 text-danger hover:bg-danger/15',
  'danger-solid': 'border-danger bg-danger text-danger-ink hover:brightness-110',
};

const classes = computed(() => [
  'inline-flex shrink-0 select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-ui border font-medium',
  'transition-colors disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45',
  props.iconOnly ? (props.size === 'sm' ? 'h-[26px] w-[26px] p-0' : 'h-7 w-7 p-0') : props.size === 'sm' ? 'h-[26px] px-2.5 text-xs' : 'h-[30px] px-3 text-ui',
  VARIANTS[props.variant],
  // Cibles plus grandes sur écran tactile
  '[@media(pointer:coarse)]:min-h-[36px] [@media(pointer:coarse)]:min-w-[36px]',
]);
</script>
