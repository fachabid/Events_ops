<template>
  <time v-if="value" :datetime="iso" :title="formatFull(value)" class="tabular-nums">{{ text }}</time>
  <span v-else class="text-ink-faint">{{ empty }}</span>
</template>

<script setup lang="ts">
/** Date en heure locale (format court), avec la date complète et le fuseau au survol. */
const props = withDefaults(
  defineProps<{
    value?: string | number | Date | null;
    /** Affiche « il y a 3 min » à la place de la date */
    relative?: boolean;
    seconds?: boolean;
    empty?: string;
  }>(),
  { seconds: true, empty: '–' },
);

const iso = computed(() => {
  if (!props.value) return undefined;
  const d = new Date(props.value);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
});
const text = computed(() => (props.relative ? formatRelative(props.value) : formatDateTime(props.value, { seconds: props.seconds })));
</script>
