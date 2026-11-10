/**
 * Copie dans le presse-papiers, avec repli quand l'API moderne est indisponible
 * (contexte non sécurisé, vieux navigateurs). Retourne true si la copie a réussi.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // on tente le repli ci-dessous
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function useCopy() {
  const notify = useNotify();

  /** Copie et notifie. `message` est le texte de succès (ex. « Identifiant copié »). */
  const copy = async (text: string, message = 'Copié dans le presse-papiers') => {
    const ok = await copyToClipboard(text);
    if (ok) notify.success(message, undefined, { timeout: 2000 });
    else notify.error('Copie impossible', 'Sélectionnez le texte et copiez-le manuellement.');
    return ok;
  };

  return { copy };
}
