<template>
  <AppDialog
    :model-value="modelValue"
    :prevent-close="preventClose"
    :labelledby="titleId"
    :class="WIDTHS[size]"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div :class="['flex max-h-[calc(100vh-2rem)] flex-col', toneClass]">
      <header class="flex items-start justify-between gap-4 border-b border-line px-5 py-3.5">
        <div class="min-w-0">
          <h2 :id="titleId" class="text-sm font-semibold text-ink">{{ title }}</h2>
          <p v-if="subtitle" class="mt-0.5 truncate text-xs text-ink-muted">{{ subtitle }}</p>
        </div>
        <div class="flex shrink-0 items-center gap-1">
          <slot name="header-actions" />
          <AppButton
            v-if="!hideClose"
            variant="ghost"
            icon-only
            icon="heroicons:x-mark"
            aria-label="Fermer"
            :disabled="preventClose"
            @click="$emit('update:modelValue', false)"
          />
        </div>
      </header>

      <div class="min-h-0 flex-1 overflow-y-auto px-5 py-4 text-left">
        <slot />
      </div>

      <footer v-if="$slots.footer" class="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">
        <slot name="footer" />
      </footer>
    </div>
  </AppDialog>
</template>

<script setup lang="ts">
/**
 * Fenêtre modale : un seul gabarit (titre, croix, corps défilant, pied d'actions).
 * Le piège de focus, la touche Échap et le verrouillage du défilement viennent de l'élément <dialog> (AppDialog).
 * `tone` ajoute un filet supérieur de 2 px : `danger` pour une action destructive, `warn` pour une action à vérifier.
 */
const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    title: string;
    subtitle?: string;
    size?: 'sm' | 'md' | 'lg' | 'xl';
    tone?: 'none' | 'warn' | 'danger';
    /** Empêche la fermeture (Échap, clic à l'extérieur, croix), par exemple pendant un envoi */
    preventClose?: boolean;
    hideClose?: boolean;
  }>(),
  { size: 'md', tone: 'none' },
);

defineEmits<{ (e: 'update:modelValue', value: boolean): void }>();

const uid = useId();
const titleId = `modal-title-${uid}`;

const WIDTHS: Record<string, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-3xl',
  xl: 'max-w-4xl',
};

const toneClass = computed(() => {
  if (props.tone === 'danger') return 'border-t-2 border-danger';
  if (props.tone === 'warn') return 'border-t-2 border-warn';
  return '';
});
</script>
