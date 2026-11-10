<template>
  <select
    :id="id"
    :value="modelValue"
    :required="required"
    :disabled="disabled"
    :aria-label="ariaLabel"
    :aria-invalid="invalid || undefined"
    :aria-describedby="describedBy"
    :class="['field-control', mono ? 'font-mono text-xs' : '']"
    @change="$emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
  >
    <slot />
  </select>
</template>

<script setup lang="ts">
/** Liste déroulante native (accessible et fiable au clavier et sur mobile). Options en slot. */
defineProps<{
  modelValue?: string | number;
  required?: boolean;
  disabled?: boolean;
  mono?: boolean;
  invalid?: boolean;
  id?: string;
  describedBy?: string;
  /** À fournir quand il n'y a pas de libellé visible */
  ariaLabel?: string;
}>();

defineEmits<{ (e: 'update:modelValue', value: string): void }>();
</script>
