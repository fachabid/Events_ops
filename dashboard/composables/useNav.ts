/** Navigation principale : une seule définition, partagée par la barre latérale, le tiroir mobile et les titres de page. */
export interface NavItem {
  label: string;
  path: string;
  /** Icône Heroicons (à déclarer aussi dans nuxt.config.ts : elle n'est pas écrite dans un .vue) */
  icon: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Exploitation',
    items: [
      { label: "Vue d'ensemble", path: '/', icon: 'i-heroicons-squares-2x2' },
      { label: 'Événements', path: '/events', icon: 'i-heroicons-bolt' },
      { label: 'Destinations', path: '/endpoints', icon: 'i-heroicons-paper-airplane' },
      { label: 'Planifications', path: '/schedules', icon: 'i-heroicons-clock' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { label: "Clés d'API", path: '/api-keys', icon: 'i-heroicons-key' },
      { label: 'Utilisateurs', path: '/users', icon: 'i-heroicons-users' },
      { label: "Journal d'audit", path: '/audit', icon: 'i-heroicons-clipboard-document-list' },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

export function navLabelFor(path: string): string {
  const item = NAV_ITEMS.find((i) => (i.path === '/' ? path === '/' : path === i.path || path.startsWith(`${i.path}/`)));
  return item?.label ?? 'Console';
}
