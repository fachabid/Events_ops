/** Navigation principale : une seule définition, partagée par la barre latérale, le tiroir mobile et les titres de page. */
export interface NavItem {
  label: string;
  path: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Exploitation',
    items: [
      { label: "Vue d'ensemble", path: '/' },
      { label: 'Événements', path: '/events' },
      { label: 'Destinations', path: '/endpoints' },
      { label: 'Planifications', path: '/schedules' },
    ],
  },
  {
    label: 'Accès',
    items: [
      { label: "Clés d'API", path: '/api-keys' },
      { label: 'Utilisateurs', path: '/users' },
    ],
  },
  {
    label: 'Sécurité',
    items: [{ label: "Journal d'audit", path: '/audit' }],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

export function navLabelFor(path: string): string {
  const item = NAV_ITEMS.find((i) => (i.path === '/' ? path === '/' : path === i.path || path.startsWith(`${i.path}/`)));
  return item?.label ?? 'Console';
}
