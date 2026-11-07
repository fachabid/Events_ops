# EventOps — Design System & Craft Specification

> **Mode d'interface : OPERATE**  
> Console d'ingénierie et d'exploitation de webhooks (SRE / Platform Engineering).  
> **Anti-AI Manifesto** : Aucune carte molle flottante, aucune ombre floue gadgets, aucune soupe d'icônes décoratives, aucune palette saturée aléatoire. Clarté chirurgicale, densité d'information maximale, chiffres tabulaires, esthétique terminal/console d'infrastructure (Stripe Dashboard, Linear, Cloudflare, Datadog).

---

## 1. Principes de Conception (The Craft Floor)

1. **Densité & Scannabilité Immédiate** :
   - Un opérateur SRE doit repérer une anomalie en moins de 2 secondes.
   - Espacements maîtrisés : haute densité d'information sans étouffement. Remplacer les paddings excessifs (`p-8`, `p-6`) par des paddings techniques rigoureux (`p-3`, `p-4`, `px-3 py-2`).
2. **Typographie d'Ingénierie & Alignement Tabulaire** :
   - Interface : `IBM Plex Sans` / `Plus Jakarta Sans` (300, 400, 500, 600).
   - Données & Télémétrie : `JetBrains Mono` avec `font-variant-numeric: tabular-nums` obligatoire sur tous les compteurs, latences (ms), timestamps ISO, codes HTTP, UUIDs et clés d'idempotence.
3. **Grammaire Visuelle des Statuts (Sobriété Chromatique)** :
   - Fond d'écran et conteneurs neutres sombres profonds.
   - La couleur est une **information sémantique**, pas une décoration :
     - **Healthy / 2xx** : Vert télémétrie sobre (`text-emerald-400`, `bg-emerald-500/10`, `border-emerald-500/20`).
     - **Retrying / In-Flight / Backoff** : Bleu cobalt / Cyan discret (`text-sky-400`, `bg-sky-500/10`).
     - **Warning / Degraded / Half-Open** : Ambre d'alerte (`text-amber-400`, `bg-amber-500/10`).
     - **Critical / DLQ / Circuit Open / 5xx** : Rouge rubis (`text-rose-400`, `bg-rose-500/10`).
     - **Muted / Inactive** : Zinc technique (`text-zinc-500`).
4. **Bordures Sub-Pixel & Surfaces Hiérarchisées** :
   - Suppression des ombres diffuses `shadow-2xl`.
   - Utilisation de bordures nettes de 1 pixel (`border-zinc-800` / `border-zinc-800/80`) et de micro-surfaces sombres étagées (`#090a0f` -> `#0d1117` -> `#161b22`).
5. **Composants d'Action Spécialisés** :
   - Touches et raccourcis clavier explicites (`Kbd` styling).
   - Inspecteur JSON avec colorisation syntaxique épurée et bouton de copie en un clic avec retour visuel immédiat.

---

## 2. Tokens de Design

### Couleurs & Surfaces
* **Canvas / Fond de page** : `#08090D` (`bg-canvas`)
* **Surface Panneaux / Sidebar** : `#0D1117` (`bg-surface`)
* **Surface Élevée / Cartes d'actions** : `#161B22` (`bg-surface-elevated`)
* **Surfaces Hover / Actives** : `#1F242C` (`bg-surface-hover`)
* **Bordures Subtiles** : `#21262D` (`border-subtle`)
* **Bordures Focus / Actives** : `#30363D` (`border-strong`)

### Typographie
* **Headings** : Semibold / Medium (14px - 18px). Zéro titre géant superflu dans les consoles de travail.
* **Body text** : Regular 13px / 12px (`text-zinc-300`, `text-zinc-400`).
* **Micro-labels techniques** : Uppercase 10px / 11px font-mono tracking-wider (`text-zinc-500`).
* **Telemetry Data** : `font-mono tabular-nums` (11px, 12px, 14px, 20px).

---

## 3. Matrice des Écrans à Purifier

| Écran | Anti-Patterns Actuels | Rendu Cible Purifié |
| :--- | :--- | :--- |
| **Authentification (`/login`)** | Boîte centrale gadget avec ombres molles et bouton vert néon | Console de contrôle sobre, accès opérateur d'infrastructure, inputs précis, raccourcis affichés avec élégance |
| **Shell & Sidebar (`default.vue`)** | Sidebar trop haute, icônes uniformes, manque de repères techniques | Console shell compacte, point de télémétrie SSE battant, navigation ultra-scannable |
| **Vue d'ensemble (`/`)** | 6 cartes démesurées avec doubles compteurs flous, ticker SSE basique | Bandeau de métriques de performance SRE condensé + Terminal Live Telemetry haute fréquence |
| **Événements (`/events`)** | Table avec trop de padding, colonnes déséquilibrées, modal JSON basique | Grille de données télémétriques compacte, statuts compacts, split-pane JSON clair |
| **Endpoints (`/endpoints`)** | Cartes volumineuses avec badges trop voyants | Liste de cibles de distribution avec état du Circuit Breaker façon dashboard Cloudflare |
| **Schedules (`/schedules`)** | Blocs génériques | Tableau de planification cron clair avec prochaine exécution en compte à rebours |
| **Audit Logs (`/audit`)** | Tableau standard | Journal d'audit d'ingénierie type append-only log avec horodatage strict et acteurs identifiés |
