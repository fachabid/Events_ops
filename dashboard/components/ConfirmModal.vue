<template>
  <AppModal
    :model-value="modelValue"
    :title="title"
    size="sm"
    :tone="danger ? 'danger' : 'warn'"
    :prevent-close="loading"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div class="grid gap-3">
      <p v-if="description" class="text-ui leading-relaxed text-ink-muted">{{ description }}</p>
      <div
        v-if="target"
        class="rounded-ui border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink [overflow-wrap:anywhere]"
      >
        {{ target }}
      </div>
    </div>

    <template #footer>
      <AppButton variant="ghost" :disabled="loading" @click="$emit('update:modelValue', false)">Annuler</AppButton>
      <AppButton :variant="danger ? 'danger-solid' : 'primary'" :loading="loading" @click="$emit('confirm')">
        {{ confirmLabel || (danger ? 'Supprimer' : 'Confirmer') }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/** Confirmation d'une action risquée. `danger` : action destructive (rouge) ; sinon action à vérifier (ambre). */
defineProps<{
  modelValue: boolean;
  title: string;
  description?: string;
  /** Élément concerné, affiché en monospace (nom, URL, identifiant) */
  target?: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
}>();

defineEmits<{
  (e: 'update:modelValue', val: boolean): void;
  (e: 'confirm'): void;
}>();
</script>
