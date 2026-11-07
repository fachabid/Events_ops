<template>
  <UModal :model-value="modelValue" @update:model-value="$emit('update:modelValue', $event)">
    <div class="p-5 bg-[#0d1117] text-[#f0f6fc] border border-[#21262d] rounded-lg space-y-4 font-mono">
      <div class="flex items-center justify-between border-b border-[#21262d] pb-3">
        <div class="flex items-center gap-2">
          <div
            class="w-6 h-6 rounded flex items-center justify-center"
            :class="danger ? 'bg-rose-500/10 border border-rose-500/30 text-rose-400' : 'bg-amber-500/10 border border-amber-500/30 text-amber-400'"
          >
            <UIcon :name="danger ? 'i-heroicons-exclamation-triangle' : 'i-heroicons-question-mark-circle'" class="w-4 h-4" />
          </div>
          <h3 class="text-xs font-bold uppercase tracking-wider text-[#f0f6fc]">
            {{ title }}
          </h3>
        </div>
        <button
          @click="$emit('update:modelValue', false)"
          class="text-[#8b949e] hover:text-[#f0f6fc] transition cursor-pointer"
        >
          <UIcon name="i-heroicons-x-mark" class="w-4 h-4" />
        </button>
      </div>

      <div class="space-y-2 text-xs text-[#8b949e]">
        <p class="leading-relaxed">{{ description }}</p>
        <div v-if="target" class="p-2.5 bg-[#08090d] border border-[#21262d] rounded text-[#f0f6fc] break-all font-mono">
          {{ target }}
        </div>
      </div>

      <div class="flex items-center justify-end gap-2 pt-3 border-t border-[#21262d]">
        <button
          type="button"
          @click="$emit('update:modelValue', false)"
          class="px-3 py-1.5 rounded bg-[#161b22] text-[#8b949e] hover:text-[#f0f6fc] border border-[#21262d] text-xs transition cursor-pointer"
        >
          Annuler
        </button>
        <button
          type="button"
          @click="$emit('confirm')"
          :disabled="loading"
          class="px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          :class="danger ? 'bg-rose-600 hover:bg-rose-500 text-white' : 'bg-emerald-600 hover:bg-emerald-500 text-white'"
        >
          <UIcon v-if="loading" name="i-heroicons-arrow-path" class="w-3.5 h-3.5 animate-spin" />
          <span>{{ confirmLabel || (danger ? 'Supprimer' : 'Confirmer') }}</span>
        </button>
      </div>
    </div>
  </UModal>
</template>

<script setup lang="ts">
defineProps<{
  modelValue: boolean;
  title: string;
  description: string;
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
