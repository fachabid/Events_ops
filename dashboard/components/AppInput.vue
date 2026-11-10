<template>
  <input
    :id="id"
    :value="modelValue"
    :type="type"
    :placeholder="placeholder"
    :required="required"
    :disabled="disabled"
    :autocomplete="autocomplete"
    :autofocus="autofocus"
    :aria-invalid="invalid || undefined"
    :aria-describedby="describedBy"
    :class="['field-control', mono ? 'font-mono text-xs' : '']"
    @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)"
  />
</template>

<script setup lang="ts">
/** Champ de saisie. `mono` pour les données techniques (URL, identifiants, JSON). */
withDefaults(
  defineProps<{
    modelValue?: string | number;
    type?: string;
    placeholder?: string;
    required?: boolean;
    disabled?: boolean;
    autocomplete?: string;
    autofocus?: boolean;
    mono?: boolean;
    invalid?: boolean;
    id?: string;
    describedBy?: string;
  }>(),
  { type: 'text', modelValue: '' },
);

defineEmits<{ (e: 'update:modelValue', value: string): void }>();
</script>
