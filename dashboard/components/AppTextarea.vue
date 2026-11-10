<template>
  <textarea
    :id="id"
    :value="modelValue"
    :rows="rows"
    :placeholder="placeholder"
    :required="required"
    :disabled="disabled"
    :spellcheck="false"
    :aria-invalid="invalid || undefined"
    :aria-describedby="describedBy"
    :class="['field-control', mono ? 'font-mono text-xs' : '']"
    @input="$emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
  ></textarea>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    modelValue?: string;
    rows?: number;
    placeholder?: string;
    required?: boolean;
    disabled?: boolean;
    mono?: boolean;
    invalid?: boolean;
    id?: string;
    describedBy?: string;
  }>(),
  { rows: 4, modelValue: '' },
);

defineEmits<{ (e: 'update:modelValue', value: string): void }>();
</script>
