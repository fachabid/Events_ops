<template>
  <!-- popover : affiché au-dessus des fenêtres modales, qui occupent la couche supérieure du navigateur -->
  <div ref="container" popover="manual" class="app-toasts" aria-live="polite">
    <TransitionGroup name="toast">
      <AppToast v-for="toast in toasts" :key="toast.id" :toast="toast" @close="remove(toast.id)" />
    </TransitionGroup>
  </div>
</template>

<script setup lang="ts">
const { toasts, remove } = useToasts();
const container = ref<HTMLElement | null>(null);

// Rouvrir le popover le replace au sommet, au-dessus d'une fenêtre ouverte entre-temps
watch(
  () => toasts.value.at(-1)?.id,
  (id) => {
    if (id === undefined || !container.value?.showPopover) return;
    if (container.value.matches(':popover-open')) container.value.hidePopover();
    container.value.showPopover();
  },
  { flush: 'post' },
);
</script>
