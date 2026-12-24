# Journal des versions

## 0.1.0 (à publier)

Première version publique.

- Moteur de livraison de webhooks : réception immédiate (202), idempotence, réessais avec temporisation et aléa, coupe-circuit par destination, file de lettres mortes rejouable, planifications cron, signature HMAC-SHA256, protection SSRF.
- Console d'exploitation en temps réel (Nuxt 4, interface en français) : vue d'ensemble centrée sur les incidents, journal et inspection des événements, destinations, planifications, clés d'API, utilisateurs et journal d'audit.
- Installation par Docker Compose avec `scripts/init-env.sh` (secrets uniques) ; refus de démarrer en production avec des secrets d'exemple.
- Limitation des tentatives de connexion, cookie de session adapté au protocole, CORS limité à la même origine en production.
- Clés d'API à permissions (`events:write`, `events:read`).
- Plusieurs instances possibles sur une même base, sans envoi cron en double.
- Mode démonstration (`seed-demo --erase-all-data`).
