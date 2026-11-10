# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Une petite équipe technique (développeurs et personnes d'exploitation) qui fait tourner des services envoyant des webhooks vers des systèmes tiers. Trois rôles : administrateur (équipe, clés, destinations, planifications), opérateur (exploitation quotidienne, rejeux) et lecteur (consultation seule). Ils ouvrent la console pour vérifier que tout est livré, repérer ce qui échoue, et agir vite : rejouer un événement ou la file DLQ, rétablir un circuit, créer une destination ou une clé d'API. Usage régulier au bureau, parfois sous pression lors d'un incident, parfois sur téléphone.

## Product Purpose
EventOps est un moteur de fiabilité de webhooks auto-hébergé, avec une console d'exploitation en temps réel. Il reçoit des événements, les livre avec signature HMAC, réessaie avec temporisation, ouvre un coupe-circuit quand une destination ne répond plus et place les échecs définitifs dans une file de lettres mortes (DLQ) qu'on peut rejouer. Réussir, c'est qu'aucun événement ne se perde en silence et que l'équipe comprenne en quelques secondes ce qui se passe et quoi faire.

## Positioning
Deux arguments, tous deux à garder : auto-hébergé et maîtrisé (un conteneur plus PostgreSQL, les données restent chez soi, ni abonnement ni service tiers) et fiabilité lisible (réessais, circuits et file DLQ sont rendus visibles, pour expliquer pourquoi un envoi a échoué et agir).

## Operating Context
Application web monopage servie par le moteur lui-même. Mode sombre uniquement. Interface entièrement en français. Les opérateurs travaillent avec des identifiants techniques (UUID, URL, codes HTTP, expressions cron, JSON) qui doivent rester copiables et lisibles. Les heures s'affichent en heure locale ; les expressions cron sont en UTC. Un flux d'événements en direct (SSE) met l'écran à jour.

## Capabilities and Constraints
- Écrans : vue d'ensemble, événements (journal et inspection), destinations (état du circuit, secret de signature), planifications (cron), clés d'API, utilisateurs, journal d'audit.
- Aucune ressource externe à l'exécution (polices et icônes embarquées). Aucun changement des API, du modèle de données ni des règles métier dans le cadre du travail de design.
- Technique : Nuxt 3 en mode SPA, Nuxt UI et Tailwind, serveur Fastify, PostgreSQL.
- Pas de graphiques historiques aujourd'hui : l'API n'expose que des agrégats et la liste des événements.

## Brand Commitments
Le nom « EventOps » est fixé. Aucun logo ni couleur n'est imposé : l'identité visuelle est ouverte. Voix de l'interface : français naturel, direct, sans jargon décoratif, en gardant les termes techniques utiles (DLQ, HMAC, idempotence, circuit breaker).

## Evidence on Hand
Aucun témoignage, client, chiffre ni logo à afficher : ne rien inventer de tel. Des données de démonstration réalistes existent (`npm run seed:demo`, base jetable) pour juger les écrans remplis. Le système visuel actuel est documenté dans `dashboard/DESIGN.md`.

## Product Principles
1. L'utilisateur doit comprendre l'état du système en quelques secondes, sans lire.
2. Les états normaux restent discrets, les anomalies se voient.
3. Chaque action sensible est explicite et réversible quand c'est possible.
4. Les données techniques sont des données : lisibles, copiables, jamais décoratives.
5. La console doit inspirer confiance : sobre, précise, sans effet gratuit.

## Accessibility & Inclusion
Viser WCAG 2.2 AA : contrastes vérifiés, navigation complète au clavier, focus visible, lecteurs d'écran (états annoncés par un mot et non par la couleur seule), mouvement réduit respecté, cibles tactiles suffisantes sur mobile.
