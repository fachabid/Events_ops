<template>
  <div
    :role="toast.urgent ? 'alert' : 'status'"
    class="flex w-full items-start gap-3 rounded-ui border border-l-2 border-line-strong bg-raised p-4 text-ink"
    :class="toast.border"
    @mouseenter="pause"
    @mouseleave="resume"
    @focusin="pause"
    @focusout="resume"
  >
    <Icon :name="toast.icon" class="h-5 w-5 shrink-0" :class="toast.iconClass" aria-hidden="true" />
    <div class="min-w-0 flex-1">
      <p class="text-sm font-medium text-ink">{{ toast.title }}</p>
      <p v-if="toast.description" class="mt-0.5 text-xs leading-5 text-ink-muted [overflow-wrap:anywhere]">{{ toast.description }}</p>
    </div>
    <AppButton variant="ghost" size="sm" icon-only icon="heroicons:x-mark" aria-label="Fermer la notification" @click="$emit('close')" />
  </div>
</template>

<script setup lang="ts">
import type { Toast } from '~/composables/useToasts';

const props = defineProps<{ toast: Toast }>();
const emit = defineEmits<{ (e: 'close'): void }>();

// Le compte à rebours s'interrompt pendant la lecture (survol ou focus)
let timer: ReturnType<typeof setTimeout> | undefined;
let startedAt = 0;
let remaining = props.toast.timeout;
const resume = () => {
  clearTimeout(timer);
  startedAt = Date.now();
  timer = setTimeout(() => emit('close'), remaining);
};
const pause = () => {
  clearTimeout(timer);
  remaining = Math.max(1000, remaining - (Date.now() - startedAt));
};
onMounted(resume);
onUnmounted(() => clearTimeout(timer));
</script>
