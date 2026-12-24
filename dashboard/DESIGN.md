# EventOps, système de conception

La console EventOps est un **journal d'exploitation** : on y lit ce qui s'est passé, on y repère ce qui demande une intervention, et on agit. L'interface s'efface devant le contenu. Pas de cartes pour tout, pas d'effets, pas de couleur qui ne dise rien.

Ce document décrit l'état actuel. Les valeurs de référence vivent dans le code : `assets/css/main.css` (jetons), `tailwind.config.ts` (exposition à Tailwind), `components/` (composants).

## 1. Principes

1. **Le normal est discret, l'anormal se voit.** Un état sain (livré, actif, circuit fermé) s'écrit en texte atténué. Seuls les états à surveiller ou en échec prennent une couleur.
2. **La couleur est une information.** Vert : réussi ou sain. Ambre : en attente, à surveiller. Rouge : échec, intervention requise. L'accent (azur) ne sert qu'à l'action principale, au focus et à l'élément actif ; il n'exprime jamais un état.
3. **Un état se lit par un point et un mot**, jamais par la couleur seule. L'échec simple se distingue de l'échec définitif par la forme du point (anneau ou plein), pas par une seconde teinte de rouge.
4. **Un seul bouton plein par écran** : l'action principale.
5. **Chaque écran a la composition de sa fonction** : journal (événements, audit), supervision (vue d'ensemble), liste d'entités (destinations), planning (planifications), gestion d'accès (clés, utilisateurs). La cohérence vient des jetons, de la typographie et des composants fondamentaux, pas d'une mise en page unique.
6. **Pas de décoration** : ni ombre, ni flou, ni dégradé, ni icône d'ornement. Séparation par filets et par écart de surface.

## 2. Jetons

Définis dans `assets/css/main.css` (canaux RVB, pour `bg-canvas/50`) et exposés dans `tailwind.config.ts`.

| Rôle | Jeton | Valeur | Classe Tailwind |
|---|---|---|---|
| Fond de page | `--canvas` | `#0e0e0c` | `bg-canvas` |
| Panneaux, barre latérale, modales | `--surface` | `#1d1d1a` | `bg-surface` |
| Survol, sélection | `--raised` | `#2d2d28` | `bg-raised` |
| Filet | `--line` | `#3a3a35` | `border-line` |
| Séparation marquée | `--line-strong` | `#55554e` | `border-line-strong` |
| Contour de champ (3,3:1) | `--field` | `#6e6d64` | `border-field` |
| Texte | `--text` | `#ecebe6` | `text-ink` |
| Texte atténué | `--text-muted` | `#bcbab0` | `text-ink-muted` |
| Texte discret | `--text-faint` | `#9d9a90` | `text-ink-faint` |
| Accent | `--accent` | `#4d9bff` | `bg-accent`, `text-accent` |
| Réussi, sain | `--ok` | `#6fbf8b` | `text-ok`, `bg-ok` |
| En attente, à surveiller | `--warn` | `#d9a24a` | `text-warn`, `bg-warn` |
| Échec | `--danger` | `#ee6c63` | `text-danger`, `bg-danger` |

Rayon unique : `--radius` = 3 px (`rounded-ui`). Mode sombre uniquement.

**Contrastes** (calculés) : texte 14,5:1 ; atténué 7,1:1 ; discret ≥ 4,9:1 sur toutes les surfaces ; états ≥ 5,1:1 ; contour de champ 3,3:1. Le texte discret est réservé aux informations secondaires de 12 px minimum.

## 3. Typographie

- **IBM Plex Sans** (400, 500, 600) pour l'interface. **JetBrains Mono** (400, 500) pour les données techniques uniquement : identifiants, URL, durées, codes HTTP, JSON, expressions cron. Jamais pour les boutons, les libellés ou les phrases.
- Polices **auto-hébergées** (`public/fonts`, licences SIL OFL jointes). Aucune requête externe à l'exécution.
- Échelle : 12 / 14 / 16 / 20 / 24 / 36 px. **Aucun texte sous 12 px.** Corps et cellules 14 px (interligne 22 px), texte secondaire 12 px, identifiants en monospace 12,5 px, en-têtes de colonne et titres de groupe en graisse 600, titre de page 20 px, chiffre dominant 36 px.
- Graisses 400, 500 et 600 (titres). Pas de gras 700, pas de majuscules espacées.
- Chiffres tabulaires partout où des nombres s'alignent. Ligatures désactivées dans la monospace (`->`, `==` restent lisibles).

## 4. Composants (`components/`)

| Composant | Rôle |
|---|---|
| `AppButton` | `primary`, `secondary`, `ghost`, `danger`, `danger-solid` ; tailles `md`/`sm` ; `loading`, `icon-only` ; cibles agrandies sur écran tactile |
| `AppField`, `AppInput`, `AppSelect`, `AppTextarea`, `AppCheckbox` | Formulaire : libellé lié, aide, erreur annoncée (`role="alert"`), `aria-invalid`, `aria-describedby` |
| `StatusDot` | Point d'état et libellé (`ok`, `warn`, `danger`, `info`, `failed`, `idle`) |
| `AppTag` | Étiquette neutre (rôles, permissions, « Local », « Vous ») |
| `AppModal`, `ConfirmModal` | Fenêtre : titre, corps défilant, pied. Filet supérieur ambre (action à vérifier) ou rouge (destructive) |
| `AppDialog` | Base des fenêtres et des tiroirs : élément `<dialog>` natif (piège de focus, Échap, retour du focus) |
| `AppToasts`, `AppToast` | Notifications, au-dessus des fenêtres ; le délai s'interrompt au survol et au focus |
| `SidePanel` | Détail : colonne à droite de la liste sur grand écran, tiroir sur petit écran |
| `AppMenu` | Menu « … » : clavier complet, sorti des tableaux, repositionné près des bords |
| `AppTabs`, `FilterChips` | Onglets (changent de vue, trait d'accent) ; filtres (segment actif sur fond plus clair) |
| `CodeBlock`, `CopyButton`, `SecretField` | Code, copie avec confirmation, valeur sensible masquée par défaut |
| `AppPagination`, `EmptyState`, `ErrorState`, `SkeletonRows` | Pagination (masquée si une page suffit), absence de données, échec de requête (« Réessayer »), chargement |
| `PageHeader`, `TimeText`, `AppNav` | En-tête d'écran, date en heure locale (date complète au survol), navigation |

Les tableaux sont des classes (`.tbl`, `.tbl-tight`, `.tbl-roomy`, `.row-link`, `.row-action`, `.row-alert`) et non un composant : chaque écran compose ses lignes.

Composables : `useFormat` (dates, nombres, durées, pluriels), `useStatus` (libellés et couleurs des états), `useRoles`, `useNotify` (notifications), `useCopy`, `useUrlState` (filtres dans l'URL), `useNav`, `useMediaQuery`.

## 5. Règles d'affichage

- **Dates** : heure locale. Même jour : `14:32:08`. Même année : `10/11 14:32:08`. Autre année : `10/11/2025 14:32`. Date complète avec fuseau au survol. **Les expressions cron sont en UTC** : l'écran des planifications le dit, et la prochaine exécution s'affiche en heure locale.
- **Nombres** : virgule décimale, espace insécable (`98,4 %`, `1 248`). Durées : `184 ms`, puis `1,2 s`.
- **Chargement** : lignes squelettes au premier chargement ; ensuite les données restent à l'écran pendant l'actualisation. **Échec** : message avec « Réessayer », jamais un faux état vide.
- **Actions de ligne** : l'action attendue (« Rétablir », « Réactiver ») est toujours visible ; une action répétée sur chaque ligne n'apparaît qu'au survol, au focus et sur la ligne sélectionnée (toujours visible sur écran tactile). Les actions sensibles vont dans le menu « … ».
- **Filtres** : reflétés dans l'URL (`/events?status=DEAD_LETTER`), donc partageables.
- **Notifications** : en bas à droite, filet de couleur à gauche, titre court et une ligne d'explication.

## 6. Accessibilité

- Focus clavier toujours visible (contour d'accent 2 px). Lien « Aller au contenu ».
- Les lignes cliquables ont un vrai bouton dans la première cellule (Tab, Entrée). Les panneaux se ferment par Échap et rendent le focus.
- Modales et tiroirs : piège de focus, Échap, nom accessible. Menus : flèches, Début, Fin, Échap.
- Audit automatisé (axe-core, WCAG 2.0 à 2.2 A et AA, bonnes pratiques) : aucune violation sur les écrans et états principaux.
- `prefers-reduced-motion` respecté. Cibles tactiles de 36 px minimum sur écran tactile.

## 7. Responsive

- **≥ 1024 px** : barre latérale fixe, panneau de détail en colonne.
- **< 1024 px** : barre supérieure et tiroir de navigation, panneau de détail en tiroir.
- Les tableaux défilent horizontalement dans leur conteneur ; la page ne défile jamais horizontalement (vérifié de 320 à 1920 px).

## 8. Ressources externes

Aucune. Polices et icônes sont embarquées (`@nuxt/icon`, mode `provider: 'none'` : une icône absente du lot n'est pas chargée depuis un CDN). Une nouvelle icône écrite dans un composable (et non dans un fichier `.vue`) doit être ajoutée à la liste `icon.clientBundle.icons` de `nuxt.config.ts`.

## 9. Identifiants de démonstration

La page de connexion n'affiche aucun identifiant. Pour un raccourci de développement, voir `dashboard/.env.example` : les variables sont lues **à la compilation** et ne doivent jamais être définies pour un build de production (`.dockerignore` empêche un `dashboard/.env` local d'entrer dans l'image).

## Marque, navigation et écrans clés (mise à jour)

- **Marque** : `AppMark` — trois segments clairs, un quatrième en azur (tentative en cours) et un anneau (tentative à venir). Même dessin que `public/favicon.svg`.
- **Surfaces étagées** : canvas < surface < raised ; les panneaux se distinguent par l'écart de surface autant que par le filet.
- **Navigation** : `useAlerts` alimente les compteurs de la barre latérale (échecs définitifs, circuits ouverts) à partir de `/api/v1/stats/overview`.
- **Vue d'ensemble** : l'incident vient d'abord (panneau cadré, grand compteur rouge) ; sans incident, une simple ligne « tout est sain » et trois indicateurs.
- **Événements** : bloc « Par destination » pour rejouer les échecs définitifs d'une destination, avec confirmation.
- **États vides** : `EmptyState` avec aperçu fantôme (« Exemple »), décoratif et masqué aux lecteurs d'écran.
- **Alertes et erreurs** : cadre de 1 px teinté (danger ou warn), jamais de bandeau coloré latéral. Les marqueurs de 2 px restent réservés à l'état de ligne et à l'élément de navigation actif.
- **Rôles** : affichés en texte simple, sans pastille de couleur.
