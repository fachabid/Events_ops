# EventOps

**Un moteur de fiabilité de webhooks, auto-hébergé, avec une console d'exploitation en temps réel.**
Vos services lui confient leurs événements : il les livre signés, réessaie avec temporisation, ouvre un coupe-circuit quand une destination ne répond plus, et garde les échecs définitifs dans une file rejouable en un clic.

[English version](README.en.md)

[![Licence : MIT](https://img.shields.io/badge/Licence-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-24_LTS-68a063?logo=node.js&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Fastify](https://img.shields.io/badge/Fastify-5-000000?logo=fastify)](https://fastify.dev)
[![Nuxt](https://img.shields.io/badge/Nuxt-4-00dc82?logo=nuxt.js&logoColor=white)](https://nuxt.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791?logo=postgresql&logoColor=white)](https://www.postgresql.org)

![Vue d'ensemble de la console : un incident, les indicateurs et le flux d'événements](docs/screenshots/02-vue-d-ensemble.png)

## Pourquoi EventOps

Envoyer un webhook directement, depuis le code de votre service, est fragile : le serveur distant peut être en panne ou lent, une coupure réseau perd l'événement, et personne ne sait ce qui a échoué ni pourquoi.

EventOps se place entre vos services et leurs destinations :

- **Vos données restent chez vous.** Un conteneur et PostgreSQL. Pas d'abonnement, pas de service tiers, pas de broker (ni Kafka, ni RabbitMQ, ni Redis).
- **La fiabilité est lisible.** Chaque tentative, chaque circuit ouvert et chaque échec définitif sont visibles et expliqués. L'équipe voit en quelques secondes ce qui se passe et quoi faire.
- **Pensé pour une petite équipe technique.** Trois rôles (administrateur, opérateur, lecteur), des clés d'API pour les services, un journal d'audit des actions.

## Ce que fait le moteur

- **Réception immédiate.** `POST /api/v1/events` répond `202 Accepted` avec l'identifiant de suivi, l'appelant n'attend jamais la destination.
- **Idempotence.** Une même `Idempotency-Key` pour une même destination ne crée jamais deux événements.
- **Réessais avec temporisation.** Délai exponentiel (1 s, doublé à chaque essai, plafonné à 1 h) avec une part d'aléa pour éviter l'effet de troupeau. 5 tentatives par défaut.
- **Coupe-circuit par destination.** Après 5 échecs consécutifs, les envois sont suspendus (états `CLOSED`, `OPEN`, `HALF_OPEN`) pour laisser le serveur récepteur se rétablir, puis une seule requête sonde teste la reprise.
- **Protection SSRF.** Les adresses privées, locales ou réservées et les métadonnées cloud (`169.254.169.254`) sont refusées, y compris encapsulées en IPv6, avec épinglage de l'adresse IP validée pour bloquer le DNS rebinding. Les redirections ne sont jamais suivies.
- **Signature HMAC-SHA256.** Chaque envoi porte `X-Webhook-Signature` avec un horodatage, pour que le récepteur vérifie l'origine et refuse les rejeux.
- **Planifications.** Envois différés (`scheduled_for`) et récurrents (expressions cron, en UTC). Après un arrêt, une échéance manquée est rattrapée une seule fois.
- **File de lettres mortes (DLQ).** Les événements épuisés sont conservés et rejouables un par un ou en lot, avec un nouveau quota complet de tentatives.
- **Console en temps réel.** Application Nuxt servie par le moteur lui-même, flux d'événements en direct (SSE), inspection de chaque tentative.

**Garantie de livraison : au moins une fois.** Un événement est considéré livré quand la destination répond en `2xx`. Un récepteur peut donc, dans de rares cas (réponse perdue après traitement), recevoir deux fois le même événement : l'en-tête `X-Webhook-Id` permet de dédupliquer côté récepteur.

| | |
| :--- | :--- |
| ![Journal des événements et détail d'un échec](docs/screenshots/05-detail-echec.png) | ![Connexion](docs/screenshots/01-connexion.png) |

## Démarrage rapide (Docker)

Prérequis : [Docker](https://docs.docker.com/get-docker/) avec Compose, et `openssl` (présent sur macOS et Linux ; sous Windows, utilisez WSL).

```bash
git clone https://github.com/fachabid/Events_ops.git
cd Events_ops

./scripts/init-env.sh        # crée .env avec des secrets uniques et affiche votre mot de passe
docker compose up --build -d
```

Ouvrez **http://localhost:3000** et connectez-vous avec l'adresse et le mot de passe affichés par `init-env.sh`. Le mot de passe reste dans `.env` (variable `ADMIN_PASSWORD`).

EventOps **refuse de démarrer en production** avec les secrets ou mots de passe d'exemple du dépôt : c'est volontaire, ces valeurs sont publiques.

### Découvrir avec des données de démonstration

Pour voir la console remplie (destinations, échecs, circuits ouverts, audit) sans rien configurer :

```bash
docker compose exec eventops node dist/db/seed-demo.js --erase-all-data
```

> **Attention.** Cette commande **efface toutes les données** (utilisateurs compris) et affiche à la fin le mot de passe, généré au hasard, des comptes de démonstration. Elle refuse une base qui contient déjà vos destinations. N'exécutez-la que sur une instance de démonstration, jamais exposée sur Internet.

## Vos cinq premières minutes

1. **Déclarez une destination** (page *Destinations*) : le nom et l'URL qui recevra les webhooks. EventOps génère un secret de signature, affiché dans la fiche de la destination.
2. **Créez une clé d'API** (page *Clés d'API*). Elle n'est affichée qu'une fois : copiez-la.
3. **Envoyez un événement** depuis votre service :

   ```bash
   curl -X POST http://localhost:3000/api/v1/events \
     -H "Authorization: Bearer <votre clé d'API>" \
     -H "Content-Type: application/json" \
     -H "Idempotency-Key: commande-1042" \
     -d '{"endpoint_id": "<identifiant de la destination>", "event_type": "order.created", "payload": {"order_id": 1042}}'
   ```

   La réponse est un `202` avec l'identifiant de l'événement. Suivez-le dans *Événements* : tentatives, délais, réponse du serveur récepteur.
4. **Vérifiez la signature côté récepteur** (voir ci-dessous).

La vue d'ensemble de la console propose les mêmes étapes, avec cette commande `curl` pré-remplie.

### Vérifier la signature côté récepteur

Chaque envoi contient `X-Webhook-Signature: t=<horodatage>,v1=<signature>`, où la signature est le HMAC-SHA256 de `<horodatage>.<corps brut>` avec le secret de la destination. Calculez-la sur le **corps brut** reçu, avant tout parsing JSON.

Des exemples complets, testés contre le moteur : [`docs/examples/verify-signature.mjs`](docs/examples/verify-signature.mjs) (Node.js) et [`docs/examples/verify_signature.py`](docs/examples/verify_signature.py) (Python).

```js
import { verifyEventOpsSignature } from './verify-signature.mjs';

const ok = verifyEventOpsSignature(rawBody, req.get('X-Webhook-Signature'), process.env.EVENTOPS_SECRET);
if (!ok) return res.status(401).end();
```

Répondez vite avec un `2xx` : tout autre code, ou un délai dépassé (10 s), déclenche un réessai.

## Mise en production

- **Secrets.** `./scripts/init-env.sh` génère des secrets uniques. Ne réutilisez jamais ceux d'un autre environnement.
- **HTTPS.** Placez EventOps derrière un reverse proxy qui gère le certificat, par exemple Caddy :

  ```
  eventops.exemple.fr {
      reverse_proxy localhost:3000
  }
  ```

  Puis mettez `TRUST_PROXY=true` dans `.env` (adresse IP réelle des clients, limitation des tentatives de connexion). Avec nginx, désactivez la mise en tampon pour le flux en direct : `proxy_buffering off;`.
- **Cookie de session.** Il reçoit l'attribut `Secure` automatiquement quand la requête arrive en HTTPS (`COOKIE_SECURE=auto`). Sans HTTPS (réseau local), il fonctionne en HTTP.
- **Base de données.** PostgreSQL n'est pas exposé en dehors du réseau Docker. Sauvegarde : `docker compose exec -T postgres pg_dump -U eventops eventops_db > sauvegarde.sql`.
- **Mise à jour.** `git pull && docker compose up --build -d`. Les migrations s'appliquent au démarrage.
- **Connexion.** Dix échecs en quinze minutes (même adresse IP et même e-mail) bloquent temporairement la connexion.
- **Plusieurs instances.** Plusieurs moteurs peuvent partager la même base : chaque événement et chaque échéance cron sont réservés par une seule instance.
- **Volume de données.** Les événements, les tentatives et le journal d'audit sont conservés sans limite de durée : surveillez la taille de la base. La purge automatique n'existe pas encore.
- **Limites actuelles.** Le limiteur de tentatives de connexion est en mémoire, propre à chaque instance du moteur. L'interface de la console est en français uniquement.

## Configuration

Toutes les variables se règlent dans `.env` (modèle : [`.env.example`](.env.example)).

| Variable | Défaut | Rôle |
| :--- | :--- | :--- |
| `DATABASE_URL` | local | Connexion PostgreSQL |
| `JWT_SECRET`, `COOKIE_SECRET` | aucun en production | Secrets de session, 32 caractères minimum |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | | Premier compte administrateur (créé au premier démarrage) |
| `PORT`, `HOST` | `3000`, `0.0.0.0` | Adresse d'écoute |
| `WORKER_CONCURRENCY` | `10` | Envois simultanés au maximum, par instance |
| `WORKER_POLL_INTERVAL_MS` | `1000` | Intervalle de vérification de la file, en plus des notifications |
| `DEFAULT_MAX_RETRIES` | `5` | Tentatives avant la file DLQ |
| `CIRCUIT_BREAKER_FAILURE_THRESHOLD` | `5` | Échecs consécutifs avant ouverture du circuit |
| `CIRCUIT_BREAKER_RESET_TIMEOUT_MS` | `60000` | Attente avant de tester un circuit ouvert |
| `SSRF_PROTECTION_ENABLED` | `true` | À ne désactiver que pour des tests locaux |
| `TRUST_PROXY` | `false` | À activer derrière un reverse proxy de confiance |
| `COOKIE_SECURE` | `auto` | `auto`, `true` ou `false` |
| `CORS_ORIGINS` | vide | Origines autorisées à appeler l'API depuis un autre site |

## Développement

Prérequis : Node.js 24 (voir `.nvmrc`), ou 22.22.3 et plus.

```bash
npm install
cp .env.example .env     # valeurs de développement
npm run docker:up        # PostgreSQL seul, exposé sur 127.0.0.1
npm run dev              # moteur + migrations + premier administrateur
```

Le moteur sert la console compilée : après une modification de l'interface, lancez `npm --workspace=dashboard run build` puis rechargez la page.

- **Tests** : `npm test`. Ils utilisent leur propre base (`eventops_test`), créée et migrée automatiquement, jamais votre base de développement.
- **Données de démonstration** : `npm run seed:demo -- --erase-all-data` (efface la base visée).
- **Test de charge** : `scripts/load-test.mjs` mesure le débit, les délais, les pertes et les doublons d'une instance de test (réglages en tête du fichier).
- **Récepteur de test** : `npm run mock:receiver` démarre un serveur sur `http://localhost:4000` avec des routes `/webhook/success`, `/webhook/flaky` (503 deux fois puis 200), `/webhook/rate-limit`, `/webhook/fail` et `/webhook/slow`. Comme EventOps refuse les adresses locales, lancez le moteur avec `SSRF_PROTECTION_ENABLED=false` pour ces essais (jamais en production).

Voir [`ARCHITECTURE.md`](ARCHITECTURE.md) (conception du moteur), [`dashboard/PRODUCT.md`](dashboard/PRODUCT.md) et [`dashboard/DESIGN.md`](dashboard/DESIGN.md) (produit et système visuel de la console).

## Référence de l'API

Les routes d'exploitation utilisent la session de la console (cookie). Les clés d'API se transmettent par `Authorization: Bearer <clé>` ou `X-API-Key: <clé>` et portent une ou deux permissions : `events:write` (envoyer des événements) et `events:read` (lire les événements et les indicateurs).

| Route | Méthode | Rôle |
| :--- | :--- | :--- |
| `/api/v1/events` | `POST` | Ingestion d'un événement (`202`, `Idempotency-Key` facultative ; `503` si la base est saturée : réessayez avec la même clé) |
| `/api/v1/events`, `/api/v1/events/:id` | `GET` | Liste filtrable, détail et historique des tentatives |
| `/api/v1/events/:id/replay`, `/api/v1/events/replay-dlq` | `POST` | Rejeu d'un événement en échec (`409` sinon), rejeu de la file DLQ |
| `/api/v1/endpoints` | `GET`, `POST`, `PATCH`, `DELETE` | Destinations et secrets de signature |
| `/api/v1/endpoints/:id/reset-circuit` | `POST` | Remise à zéro d'un circuit ouvert |
| `/api/v1/schedules` | `GET`, `POST`, `PATCH`, `DELETE` | Envois planifiés et cron |
| `/api/v1/api-keys`, `/api/v1/users` | `GET`, `POST`, `PATCH`/`PUT`, `DELETE` | Clés d'API et utilisateurs |
| `/api/v1/audit-logs` | `GET` | Journal d'audit paginé |
| `/api/v1/stats/overview`, `/api/v1/stream` | `GET` | Indicateurs, flux en direct (SSE) |
| `/api/v1/auth/login`, `/logout`, `/me` | `POST`, `POST`, `GET` | Session de la console |
| `/health` | `GET` | Santé du moteur |

## Sécurité et contribution

- Signaler une vulnérabilité : voir [`SECURITY.md`](SECURITY.md).
- Contribuer : voir [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Licence

[MIT](LICENSE). Les polices IBM Plex Sans et JetBrains Mono, embarquées dans la console, sont sous licence SIL OFL (textes dans `dashboard/public/fonts/`).

## Auteur

Conçu par **[Abdou Fawaz CHABI DOSSOUMON](https://github.com/fachabid)**.
