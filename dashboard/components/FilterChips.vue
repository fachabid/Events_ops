<template>
  <div class="flex flex-wrap gap-0.5" role="group" :aria-label="label">
    <button
      v-for="item in items"
      :key="item.value"
      type="button"
      :aria-pressed="item.value === modelValue"
      class="inline-flex items-center gap-1.5 rounded-ui px-2.5 py-1 text-ui transition-colors"
      :class="item.value === modelValue ? 'bg-raised text-ink' : 'text-ink-muted hover:bg-raised hover:text-ink'"
      @click="$emit('update:modelValue', item.value)"
    >
      <StatusDot v-if="item.tone" :tone="item.tone" plain class="[&>span:first-child]:h-1.5 [&>span:first-child]:w-1.5" />
      <span>{{ item.label }}</span>
      <span v-if="item.count !== undefined" class="text-xs text-ink-faint tabular-nums">{{ item.count }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import type { Tone } from '~/composables/useStatus';

/**
 * Filtre à choix unique, sous forme de segments (fond plus clair pour le segment actif).
 * À ne pas confondre avec AppTabs, qui change de vue.
 */
defineProps<{
  items: Array<{ value: string; label: string; count?: number | string; tone?: Tone }>;
  modelValue: string;
  label: string;
}>();

defineEmits<{ (e: 'update:modelValue', value: string): void }>();
</script>
