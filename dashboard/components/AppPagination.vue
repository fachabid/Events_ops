<template>
  <nav
    v-if="total > pageSize"
    class="flex items-center justify-between gap-3 px-3 py-2.5 text-xs text-ink-muted"
    aria-label="Pagination"
  >
    <span class="tabular-nums" aria-live="polite">{{ from }}–{{ to }} sur {{ formatNumber(total) }}</span>
    <span class="flex items-center gap-2">
      <AppButton size="sm" :disabled="page <= 1 || loading" @click="$emit('update:page', page - 1)">Précédent</AppButton>
      <span class="tabular-nums">Page {{ page }} sur {{ pageCount }}</span>
      <AppButton size="sm" :disabled="page >= pageCount || loading" @click="$emit('update:page', page + 1)">Suivant</AppButton>
    </span>
  </nav>
</template>

<script setup lang="ts">
/** Pagination. Masquée quand tout tient sur une page (le total est alors donné par l'en-tête de l'écran). Page 1-indexée. */
const props = defineProps<{
  total: number;
  page: number;
  pageSize: number;
  loading?: boolean;
}>();

defineEmits<{ (e: 'update:page', page: number): void }>();

const pageCount = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)));
const from = computed(() => (props.total === 0 ? 0 : (props.page - 1) * props.pageSize + 1));
const to = computed(() => Math.min(props.total, props.page * props.pageSize));
</script>
