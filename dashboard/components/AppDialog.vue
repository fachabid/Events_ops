<template>
  <Teleport to="body">
    <dialog
      v-if="modelValue"
      ref="dialogEl"
      v-bind="$attrs"
      :aria-labelledby="labelledby"
      class="app-dialog"
      :class="`app-dialog--${placement}`"
      @cancel="onCancel"
      @close="onClose"
      @pointerdown="pressedBackdrop = $event.target === dialogEl"
      @click="onClick"
    >
      <div class="h-full"><slot /></div>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
/**
 * Base des fenêtres modales et des tiroirs : élément <dialog> natif.
 * Le navigateur fournit le piège de focus, la touche Échap, l'arrière-plan inerte et le retour du focus.
 */
defineOptions({ inheritAttrs: false }); // la racine est un Teleport : les classes vont sur <dialog>

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    /** Identifiant du titre visible */
    labelledby: string;
    placement?: 'center' | 'left' | 'right';
    preventClose?: boolean;
  }>(),
  { placement: 'center' },
);

const emit = defineEmits<{ (e: 'update:modelValue', value: boolean): void }>();

const dialogEl = ref<HTMLDialogElement | null>(null);
const pressedBackdrop = ref(false);

const requestClose = () => {
  if (!props.preventClose) emit('update:modelValue', false);
};

// Échap : c'est le composant parent qui décide de fermer
const onCancel = (event: Event) => {
  if (event.target !== dialogEl.value) return;
  event.preventDefault();
  requestClose();
};

// Certains navigateurs ferment malgré tout après plusieurs appuis sur Échap : on resynchronise l'état
const onClose = () => {
  if (!props.modelValue || !dialogEl.value) return;
  if (props.preventClose) dialogEl.value.showModal();
  else emit('update:modelValue', false);
};

// Clic sur l'arrière-plan : il doit commencer et finir dehors (une sélection de texte qui déborde ne ferme rien)
const onClick = (event: MouseEvent) => {
  if (event.target === dialogEl.value && pressedBackdrop.value) requestClose();
};

// Avant le rendu : le dialogue est encore dans la page, close() rend le focus à l'élément d'origine
watch(
  () => props.modelValue,
  (open) => {
    if (!open) dialogEl.value?.close();
  },
);
watch(dialogEl, (el) => el?.showModal(), { flush: 'post' });
onBeforeUnmount(() => dialogEl.value?.close());
</script>
