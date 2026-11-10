<template>
  <label class="flex cursor-pointer items-start gap-2.5" :class="{ 'cursor-not-allowed opacity-55': disabled }">
    <input
      type="checkbox"
      :checked="modelValue"
      :disabled="disabled"
      class="mt-[3px] h-3.5 w-3.5 shrink-0 cursor-[inherit] accent-accent"
      @change="$emit('update:modelValue', ($event.target as HTMLInputElement).checked)"
    />
    <span class="grid">
      <span class="text-ui text-ink"><slot /></span>
      <span v-if="hint" class="text-xs text-ink-faint">{{ hint }}</span>
    </span>
  </label>
</template>

<script setup lang="ts">
defineProps<{ modelValue?: boolean; hint?: string; disabled?: boolean }>();
defineEmits<{ (e: 'update:modelValue', value: boolean): void }>();
</script>
