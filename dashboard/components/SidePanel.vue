<template>
  <!-- Grand écran : panneau en colonne, à côté de la liste -->
  <aside
    v-if="inline && modelValue"
    ref="panelEl"
    :aria-labelledby="titleId"
    class="sticky top-4 ml-6 flex max-h-[calc(100dvh-2rem)] min-h-0 shrink-0 flex-col self-start rounded-ui border border-line bg-surface"
    :class="width === 'lg' ? 'w-[460px]' : 'w-[380px]'"
    @keydown.esc.stop="close"
  >
    <div class="flex items-start justify-between gap-3 px-5 pb-1 pt-4">
      <div class="min-w-0">
        <h2 :id="titleId" ref="headingEl" tabindex="-1" class="text-base font-semibold leading-snug text-ink outline-none [overflow-wrap:anywhere]">{{ title }}</h2>
        <div v-if="$slots.subtitle" class="mt-0.5 text-xs text-ink-muted"><slot name="subtitle" /></div>
      </div>
      <AppButton variant="ghost" icon-only icon="i-heroicons-x-mark" aria-label="Fermer le panneau" @click="close" />
    </div>
    <div class="min-h-0 min-w-0 flex-1 overflow-y-auto px-5 pb-5 pt-3"><slot /></div>
  </aside>

  <!-- Petit écran, ou inspection détaillée : tiroir à droite -->
  <USlideover
    v-else-if="!inline"
    :model-value="modelValue"
    side="right"
    :ui="slideoverUi"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div class="flex h-full flex-col">
      <div class="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5">
        <div class="min-w-0">
          <h2 :id="titleId" class="text-base font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{{ title }}</h2>
          <div v-if="$slots.subtitle" class="mt-0.5 text-xs text-ink-muted"><slot name="subtitle" /></div>
        </div>
        <AppButton variant="ghost" icon-only icon="i-heroicons-x-mark" aria-label="Fermer le panneau" @click="close" />
      </div>
      <div class="min-h-0 flex-1 overflow-y-auto px-5 py-4"><slot /></div>
    </div>
  </USlideover>
</template>

<script setup lang="ts">
/**
 * Panneau de détail.
 *  - mode « colonne » (écran de 1024 px et plus, sauf `overlay`) : à droite de la liste, sans masquer le contenu ;
 *    Échap le ferme, le focus passe au titre à l'ouverture et revient à l'élément d'origine à la fermeture.
 *  - mode « tiroir » (petit écran, ou `overlay`) : tiroir à droite géré par Nuxt UI (piège de focus, Échap).
 * Placer le composant comme dernier enfant d'un conteneur `flex` : en mode colonne, il prend sa largeur fixe.
 */
const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    title: string;
    width?: 'md' | 'lg';
    /** Force le tiroir, même sur grand écran */
    overlay?: boolean;
  }>(),
  { width: 'md' },
);

const emit = defineEmits<{ (e: 'update:modelValue', value: boolean): void }>();

const wide = useMediaQuery('(min-width: 1024px)');
const inline = computed(() => wide.value && !props.overlay);
const titleId = `panel-title-${useId()}`;
useDialogLabel(titleId, () => props.modelValue && !inline.value);
const panelEl = ref<HTMLElement | null>(null);
const headingEl = ref<HTMLElement | null>(null);
let opener: HTMLElement | null = null;

const close = () => emit('update:modelValue', false);

watch(
  () => props.modelValue,
  (open) => {
    if (!inline.value) return;
    if (open) {
      opener = document.activeElement as HTMLElement | null;
      nextTick(() => headingEl.value?.focus());
    } else if (opener && document.contains(opener)) {
      opener.focus();
      opener = null;
    }
  },
);

const slideoverUi = computed(() => ({
  background: 'bg-surface',
  ring: 'ring-1 ring-line-strong',
  shadow: 'shadow-none',
  width: props.width === 'lg' ? 'w-screen max-w-xl' : 'w-screen max-w-md',
  overlay: { background: 'bg-canvas/80 dark:bg-canvas/80' },
}));
</script>
