<template>
  <div class="min-w-0">
    <div v-if="label || $slots.actions || copy" class="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
      <span v-if="label" class="text-xs text-ink-muted">{{ label }}</span>
      <span v-else></span>
      <div class="flex flex-wrap items-center gap-2">
        <slot name="actions" />
        <CopyButton v-if="copy" :text="code" :label="copyLabel" />
      </div>
    </div>
    <pre
      class="m-0 max-w-full overflow-x-auto rounded-ui border border-line bg-canvas px-3.5 py-3 font-mono text-xs leading-[1.65] text-ink"
      :class="maxHeight ? 'overflow-y-auto' : ''"
      :style="maxHeight ? { maxHeight } : undefined"
      tabindex="0"
      :aria-label="ariaLabel || label"
    ><code>{{ code }}</code></pre>
  </div>
</template>

<script setup lang="ts">
/** Bloc de code, JSON ou commande : monospace, défilement horizontal, copie en un clic. Focusable au clavier pour défiler. */
withDefaults(
  defineProps<{
    code: string;
    label?: string;
    ariaLabel?: string;
    copy?: boolean;
    copyLabel?: string;
    maxHeight?: string;
  }>(),
  { copy: true, copyLabel: 'Copier' },
);
</script>
