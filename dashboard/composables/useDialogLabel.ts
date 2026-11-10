/**
 * Donne un nom accessible à la boîte de dialogue de Nuxt UI (UModal, USlideover), qui ne relaie pas
 * aria-labelledby : une fois ouverte, la boîte qui contient le titre `titleId` est reliée à lui.
 */
export function useDialogLabel(titleId: string, isOpen: () => boolean) {
  watch(
    isOpen,
    (open) => {
      if (!open || typeof document === 'undefined') return;
      let tries = 0;
      const attach = () => {
        const dialog = document.getElementById(titleId)?.closest('[role="dialog"]');
        if (dialog) {
          dialog.setAttribute('aria-labelledby', titleId);
        } else if (tries++ < 15) {
          setTimeout(attach, 30);
        }
      };
      nextTick(attach);
    },
    { immediate: true },
  );
}
