<template>
  <div class="grid gap-1">
    <div class="flex items-baseline justify-between gap-3">
      <label :for="id" class="text-xs font-medium text-ink">
        {{ label }}<span v-if="required" class="ml-0.5 text-ink-muted" aria-hidden="true">*</span>
      </label>
      <slot name="label-extra" />
    </div>
    <slot :id="id" :described-by="describedBy" :invalid="!!error" />
    <p v-if="error" :id="`${id}-error`" class="text-xs text-danger" role="alert">{{ error }}</p>
    <p v-else-if="hint || $slots.hint" :id="`${id}-hint`" class="text-xs text-ink-faint">
      <slot name="hint">{{ hint }}</slot>
    </p>
  </div>
</template>

<script setup lang="ts">
/**
 * Libellé, champ, aide et erreur d'un contrôle de formulaire.
 * Le champ est fourni en slot et reçoit `id`, `described-by` et `invalid` :
 *   <AppField label="Nom" v-slot="f"><AppInput :id="f.id" :described-by="f.describedBy" :invalid="f.invalid" v-model="x" /></AppField>
 */
const props = defineProps<{
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  id?: string;
}>();

const generated = useId();
const id = computed(() => props.id || `f-${generated}`);
const describedBy = computed(() => (props.error ? `${id.value}-error` : props.hint ? `${id.value}-hint` : undefined));
</script>
