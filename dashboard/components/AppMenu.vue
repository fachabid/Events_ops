<template>
  <span class="inline-flex">
    <AppButton
      ref="triggerRef"
      variant="ghost"
      size="sm"
      icon-only
      icon="i-heroicons-ellipsis-horizontal"
      :aria-label="label"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-controls="open ? menuId : undefined"
      @click="toggle"
      @keydown.down.prevent="openMenu('first')"
      @keydown.up.prevent="openMenu('last')"
    />

    <Teleport :to="teleportTarget">
      <div
        v-if="open"
        :id="menuId"
        ref="menuRef"
        role="menu"
        :aria-label="label"
        tabindex="-1"
        class="fixed z-[70] w-56 rounded-ui border border-line-strong bg-raised p-1 outline-none"
        :style="{ top: `${position.top}px`, left: `${position.left}px` }"
        @keydown="onMenuKeydown"
      >
        <template v-for="(group, gi) in visibleGroups" :key="gi">
          <div v-if="gi > 0" role="separator" class="my-1 h-px bg-line"></div>
          <template v-for="item in group" :key="item.label">
            <component
              :is="item.to && !item.disabled ? NuxtLink : 'button'"
              :to="item.to && !item.disabled ? item.to : undefined"
              :type="item.to ? undefined : 'button'"
              role="menuitem"
              tabindex="-1"
              :disabled="item.disabled || undefined"
              class="flex w-full items-center rounded-[2px] px-2.5 py-1.5 text-left text-ui outline-none transition-colors disabled:cursor-not-allowed disabled:opacity-45"
              :class="[item.danger ? 'text-danger' : 'text-ink-muted', item.disabled ? '' : 'hover:bg-line hover:text-ink focus:bg-line focus:text-ink']"
              @click="select(item)"
            >
              <span class="min-w-0 truncate">{{ item.label }}</span>
              <span v-if="item.disabled && item.hint" class="ml-1 shrink-0 text-xs text-ink-faint">({{ item.hint }})</span>
            </component>
          </template>
        </template>
      </div>
    </Teleport>
  </span>
</template>

<script setup lang="ts">
import { NuxtLink } from '#components';

export interface MenuItem {
  label: string;
  /** Rouge : action destructive */
  danger?: boolean;
  disabled?: boolean;
  /** Explication affichée quand l'action est désactivée */
  hint?: string;
  click?: () => void;
  to?: string;
}

/**
 * Menu d'actions « … ». `groups` sépare les actions courantes des actions sensibles par un filet.
 * Clavier : Entrée, Espace ou flèche bas ouvrent le menu ; flèches haut et bas, Début et Fin naviguent ;
 * Échap ferme et rend le focus au bouton ; Tab ferme. Le menu est positionné sous le bouton, ou au-dessus
 * quand la place manque, et sorti du tableau qui le contient (aucune troncature).
 */
const props = withDefaults(
  defineProps<{
    groups: MenuItem[][];
    label?: string;
  }>(),
  { label: "Plus d'actions" },
);

// Le menu est sorti du tableau qui le contient, mais reste dans la zone de contenu (repère « main »)
const teleportTarget = ref<string | HTMLElement>('body');
onMounted(() => {
  const main = document.getElementById('contenu');
  if (main) teleportTarget.value = main;
});

const WIDTH = 224;
const open = ref(false);
const menuId = `menu-${useId()}`;
const triggerRef = ref<any>(null);
const menuRef = ref<HTMLElement | null>(null);
const position = reactive({ top: 0, left: 0 });

const visibleGroups = computed(() => props.groups.filter((g) => g.length));
const triggerEl = () => (triggerRef.value?.$el ?? triggerRef.value) as HTMLElement | null;
const items = () => Array.from(menuRef.value?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? []);

const place = () => {
  const trigger = triggerEl();
  if (!trigger) return;
  const r = trigger.getBoundingClientRect();
  position.left = Math.min(Math.max(8, r.right - WIDTH), window.innerWidth - WIDTH - 8);
  position.top = r.bottom + 4;
  nextTick(() => {
    const h = menuRef.value?.offsetHeight ?? 0;
    if (position.top + h > window.innerHeight - 8) position.top = Math.max(8, r.top - h - 4);
  });
};

const close = (returnFocus = true) => {
  if (!open.value) return;
  open.value = false;
  if (returnFocus) nextTick(() => triggerEl()?.focus());
};

const openMenu = async (focus: 'first' | 'last' | 'menu' = 'first') => {
  if (open.value) return;
  open.value = true;
  place();
  await nextTick();
  const list = items();
  if (focus === 'menu') menuRef.value?.focus();
  else (focus === 'last' ? list[list.length - 1] : list[0])?.focus();
};

const toggle = () => (open.value ? close() : openMenu('menu'));

const select = (item: MenuItem) => {
  if (item.disabled) return;
  close(false);
  item.click?.();
};

const onMenuKeydown = (event: KeyboardEvent) => {
  const list = items();
  const index = list.indexOf(document.activeElement as HTMLElement);
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault();
      list[(index + 1) % list.length]?.focus();
      break;
    case 'ArrowUp':
      event.preventDefault();
      list[(index - 1 + list.length) % list.length]?.focus();
      break;
    case 'Home':
      event.preventDefault();
      list[0]?.focus();
      break;
    case 'End':
      event.preventDefault();
      list[list.length - 1]?.focus();
      break;
    case 'Escape':
      event.preventDefault();
      event.stopPropagation();
      close();
      break;
    case 'Tab':
      close(false);
      break;
  }
};

// Fermeture au clic à l'extérieur, au défilement et au redimensionnement (pendant que le menu est ouvert)
const onOutsidePointer = (event: Event) => {
  const target = event.target as Node;
  if (menuRef.value?.contains(target) || triggerEl()?.contains(target)) return;
  close(false);
};
const onViewportChange = () => close(false);

watch(open, (isOpen) => {
  if (isOpen) {
    document.addEventListener('pointerdown', onOutsidePointer, true);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
  } else {
    document.removeEventListener('pointerdown', onOutsidePointer, true);
    window.removeEventListener('resize', onViewportChange);
    window.removeEventListener('scroll', onViewportChange, true);
  }
});

onUnmounted(() => {
  document.removeEventListener('pointerdown', onOutsidePointer, true);
  window.removeEventListener('resize', onViewportChange);
  window.removeEventListener('scroll', onViewportChange, true);
});
</script>
