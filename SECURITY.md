# Politique de sécurité

## Signaler une vulnérabilité

Merci de **ne pas** ouvrir d'issue publique pour une faille de sécurité.

Utilisez le signalement privé de GitHub : onglet **Security** du dépôt, puis **Report a vulnerability**
(https://github.com/fachabid/Events_ops/security/advisories/new).

Décrivez le problème, les étapes pour le reproduire et la version concernée. Vous recevrez une réponse dès que possible ; une correction est publiée avant toute divulgation.

## Versions prises en charge

Le projet est en version 0.x : seule la dernière version publiée reçoit des correctifs de sécurité.

## Ce qu'EventOps fait pour vous protéger

- Refus de démarrer en production avec des secrets, un mot de passe PostgreSQL ou un mot de passe administrateur d'exemple.
- Mots de passe hachés (bcrypt), clés d'API stockées sous forme de hachage, session en cookie `HttpOnly` (`Secure` en HTTPS).
- Limitation des tentatives de connexion, CORS limité à la même origine en production.
- Permissions des clés d'API (`events:write`, `events:read`) ; secrets de signature masqués au rôle lecteur et absents du journal d'audit.
- Protection SSRF avec épinglage d'adresse IP, aucune redirection suivie.
- Signature HMAC-SHA256 horodatée des webhooks envoyés.

## Ce qui reste à votre charge

- Servir EventOps en HTTPS derrière un reverse proxy, et activer `TRUST_PROXY=true` derrière ce proxy.
- Protéger `.env` et sauvegarder la base.
- Ne jamais exécuter `seed-demo` sur une instance réelle : il efface toutes les données et crée des comptes aux mots de passe publics.
- Garder les dépendances à jour (`npm audit`).
