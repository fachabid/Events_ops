<template>
  <div class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1">
    <span v-if="label" :id="labelId" class="text-xs font-medium text-ink">{{ label }}</span>
    <div class="flex items-center gap-1 rounded-ui border border-line bg-canvas py-1 pl-3 pr-1">
      <code
        class="min-w-0 flex-1 select-all font-mono text-xs"
        :class="alwaysVisible ? 'whitespace-normal [overflow-wrap:anywhere]' : 'overflow-hidden text-ellipsis whitespace-nowrap'"
        :aria-labelledby="label ? labelId : undefined"
      >{{ shown ? value : masked }}</code>
      <AppButton
        v-if="!alwaysVisible"
        variant="ghost"
        size="sm"
        icon-only
        :icon="shown ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'"
        :aria-label="shown ? 'Masquer le secret' : 'Afficher le secret'"
        :aria-pressed="shown"
        @click="shown = !shown"
      />
      <CopyButton :text="value" />
    </div>
    <p v-if="hint" class="text-xs text-ink-faint">{{ hint }}</p>
  </div>
</template>

<script setup lang="ts">
/** Valeur sensible : masquée par défaut, affichable, copiable. `alwaysVisible` pour une valeur montrée une seule fois. */
const props = defineProps<{
  value: string;
  label?: string;
  hint?: string;
  alwaysVisible?: boolean;
}>();

const shown = ref(!!props.alwaysVisible);
const labelId = `secret-${useId()}`;
const masked = computed(() => '•'.repeat(Math.min(Math.max(props.value?.length || 0, 8), 40)));

watch(
  () => props.value,
  () => {
    shown.value = !!props.alwaysVisible;
  },
);
</script>
