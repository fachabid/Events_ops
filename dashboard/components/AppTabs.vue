<template>
  <div class="flex gap-5 border-b border-line" role="tablist" :aria-label="label" @keydown="onKeydown">
    <button
      v-for="item in items"
      :id="`${idPrefix}-tab-${item.value}`"
      :key="item.value"
      ref="tabEls"
      type="button"
      role="tab"
      :aria-selected="item.value === modelValue"
      :aria-controls="`${idPrefix}-panel-${item.value}`"
      :tabindex="item.value === modelValue ? 0 : -1"
      class="-mb-px border-b-2 py-2 text-ui font-medium transition-colors"
      :class="item.value === modelValue ? 'border-accent text-ink' : 'border-transparent text-ink-muted hover:text-ink'"
      @click="$emit('update:modelValue', item.value)"
    >
      {{ item.label }}
      <span v-if="item.count !== undefined" class="ml-1 text-ink-faint">{{ item.count }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
/**
 * Onglets : changent de vue (trait d'accent sous l'onglet actif).
 * Les panneaux associés portent id="{idPrefix}-panel-{value}" et role="tabpanel".
 * Navigation : flèches gauche/droite, Début, Fin.
 */
const props = defineProps<{
  items: Array<{ value: string; label: string; count?: number | string }>;
  modelValue: string;
  idPrefix: string;
  label?: string;
}>();

const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>();
const tabEls = ref<HTMLElement[]>([]);

const onKeydown = (event: KeyboardEvent) => {
  const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
  if (!keys.includes(event.key)) return;
  event.preventDefault();
  const index = props.items.findIndex((i) => i.value === props.modelValue);
  let next = index;
  if (event.key === 'ArrowRight') next = (index + 1) % props.items.length;
  if (event.key === 'ArrowLeft') next = (index - 1 + props.items.length) % props.items.length;
  if (event.key === 'Home') next = 0;
  if (event.key === 'End') next = props.items.length - 1;
  emit('update:modelValue', props.items[next].value);
  nextTick(() => tabEls.value[next]?.focus());
};
</script>
