<template>
  <AppButton
    :variant="variant"
    :size="size"
    :icon-only="iconOnly"
    :icon="copied ? 'i-heroicons-check' : 'i-heroicons-clipboard-document'"
    :aria-label="iconOnly ? (copied ? copiedLabel : label) : undefined"
    @click="onCopy"
  >
    <template v-if="!iconOnly">{{ copied ? copiedLabel : label }}</template>
    <span class="sr-only" role="status" aria-live="polite">{{ copied ? copiedLabel : '' }}</span>
  </AppButton>
</template>

<script setup lang="ts">
/** Copie un texte et le confirme sur le bouton lui-même (« Copié »), sans notification. */
const props = withDefaults(
  defineProps<{
    text: string;
    label?: string;
    copiedLabel?: string;
    variant?: 'primary' | 'secondary' | 'ghost';
    size?: 'md' | 'sm';
    iconOnly?: boolean;
  }>(),
  { label: 'Copier', copiedLabel: 'Copié', variant: 'secondary', size: 'sm' },
);

const copied = ref(false);
const notify = useNotify();
let timer: ReturnType<typeof setTimeout> | null = null;

const onCopy = async () => {
  const ok = await copyToClipboard(props.text);
  if (!ok) {
    notify.error('Copie impossible', 'Sélectionnez le texte et copiez-le manuellement.');
    return;
  }
  copied.value = true;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => (copied.value = false), 1800);
};

onUnmounted(() => {
  if (timer) clearTimeout(timer);
});
</script>
