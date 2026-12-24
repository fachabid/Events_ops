# Architecture & Technical Design — EventOps ⚡

> **Document de Référence Technique & Architecture Système**  
> Ce document détaille l'architecture interne, le modèle de données, les garanties de concurrence et les mécanismes de résilience d'EventOps.

---

## 1. Vue d'Ensemble & Diagramme Système

EventOps est conçu comme un **moteur de distribution asynchrone non-bloquant** et auto-hébergé, conçu pour absorber des pics d'envois sans bloquer les appelants, et pour livrer chaque événement au moins une fois (réessais, coupe-circuit, file DLQ), sans dépendre d'un broker de messages externe (zéro Kafka, zéro RabbitMQ, zéro Redis).

```text
 ┌────────────────────────────────────────────────────────┐
 │ Applications Internes (Microservices, Monolithe, ERP)  │
 └──────────────────────────┬─────────────────────────────┘
                            │ POST /api/v1/events (Bearer Token / X-API-Key)
                            ▼
 ┌────────────────────────────────────────────────────────────────────────┐
 │                      EventOps Core Engine (Fastify)                    │
 │                                                                        │
 │  [Ingestion Handler]                                                   │
 │    ├── Validation Zod (Schémas stricts)                                │
 │    ├── Vérification d'Idempotence Atomique (ON CONFLICT DO NOTHING)    │
 │    └── Persistance Transactionnelle (PostgreSQL ACID)                  │
 │         │                                                              │
 │         ├──► Retour HTTP 202 Accepted (réponse immédiate)               │
 │         └──► Déclenchement PostgreSQL NOTIFY 'new_event'               │
 └──────────────────────────┬─────────────────────────────────────────────┘
                            │
                            ▼
 ┌────────────────────────────────────────────────────────────────────────┐
 │               Base de Données PostgreSQL 16+ (Moteur de File)          │
 │                                                                        │
 │  Table `events` : Stockage JSONB, Index partiel sur PENDING            │
 │  Concurrence : `FOR UPDATE SKIP LOCKED` (Dépilage sans blocage)        │
 └──────────────────────────┬─────────────────────────────┬───────────────┘
                            │                             │
                            │ SKIP LOCKED                 │ LISTEN/NOTIFY
                            ▼                             ▼
 ┌───────────────────────────────────────┐    ┌───────────────────────────┐
 │       Concurrent Async Workers        │    │    Real-Time SSE Engine   │
 │                                       │    │   (Fastify + PG Listener) │
 │  ├── HMAC-SHA256 Signer               │    └─────────────┬─────────────┘
 │  ├── Anti-SSRF Socket Pinning Guard   │                  │ Server-Sent
 │  ├── Circuit Breaker State Machine    │                  │ Events (SSE)
 │  └── Exponential Backoff + Jitter     │                  ▼
 └──────────────────┬────────────────────┘    ┌───────────────────────────┐
                    │ HTTP/HTTPS Post         │  Ops Console (Nuxt 4 SPA) │
                    ▼ (Signed Webhook)        │  - Live Telemetry Stream  │
 ┌───────────────────────────────────────┐    │  - Circuit Breakers Ops   │
 │  Destinations Externes (Webhooks)     │    │  - 1-Click Replay (DLQ)   │
 │  (Serveurs clients, API tierces)      │    │  - Audit Trail            │
 └───────────────────────────────────────┘    └───────────────────────────┘
```

---

## 2. Modèle de Concurrence : PostgreSQL `FOR UPDATE SKIP LOCKED`

Plutôt que d'introduire la complexité opérationnelle d'un broker tiers (Redis, RabbitMQ, Kafka), EventOps exploite la primitive native de PostgreSQL `FOR UPDATE SKIP LOCKED` :

```sql
SELECT ev.id, ev.endpoint_id, ev.payload, ...
FROM events ev
JOIN endpoints ep ON ev.endpoint_id = ep.id
WHERE ev.status = 'PENDING'
  AND ev.next_retry_at <= NOW()
ORDER BY ev.next_retry_at ASC
LIMIT $1 -- places libres du worker
FOR UPDATE OF ev SKIP LOCKED;
```

### Pourquoi ce choix ?
1. **Peu de contention** : les workers concurrents sautent les lignes verrouillées par les autres (`FOR UPDATE SKIP LOCKED`) au lieu d'attendre la libération des verrous.
2. **Cohérence transactionnelle (ACID)** : le verrou de ligne empêche que deux workers prennent le même événement en parallèle.
3. **Récupération automatique des crashs** : Si un nœud est tué brutalement (SIGKILL), PostgreSQL libère automatiquement ses verrous. Une routine de récupération réinitialise les événements orphelins restés en statut `PROCESSING` depuis plus de 5 minutes.
4. **Réveil rapide** : `LISTEN new_event` déclenche le dépilage dès l'insertion d'un événement, sans attendre le prochain cycle de polling.
5. **Une seule boucle par instance** : elle remplit les places libres (`WORKER_CONCURRENCY`), une destination lente n'occupe donc que ses propres places. À l'arrêt, les envois en cours se terminent.

Le planificateur suit le même principe : l'échéance `schedules.next_run_at` est verrouillée puis avancée dans la transaction qui crée l'événement. Plusieurs instances ne produisent pas de doublon, et une modification s'applique immédiatement.

---

## 3. Garantie d'Idempotence Atomique

Pour prévenir les doubles débits ou doubles actions chez les clients, EventOps combine une clé unique en base et une gestion atomique au niveau du router d'ingestion :

```text
Table `events` : CONSTRAINT uq_endpoint_idempotency UNIQUE(endpoint_id, idempotency_key)
```

Lorsqu'un appelant transmet un header `Idempotency-Key: <unique_id>` :
1. Si l'événement existe déjà, le moteur renvoie immédiatement `200 OK` avec `is_duplicate: true` et les détails de l'événement d'origine.
2. En cas d'appels strictement simultanés (race condition milliseconde), le conflit PostgreSQL `23505` est intercepté de manière transparente pour retourner le résultat initial sans lever d'erreur HTTP 500.

---

## 4. Machine d'État du Coupe-Circuit (Circuit Breaker)

Chaque destination (endpoint) dispose de son propre automate d'état pour protéger à la fois le serveur tiers en difficulté et le pool de sockets TCP d'EventOps.

```text
  ┌─────────────────────────────────────────────────────────────┐
  │                                                             │
  │                  ┌──────────────┐                           │
  │   Succès (2xx)   │              │  5 échecs consécutifs     │
  │  ──────────────► │    CLOSED    │ ──────────────────────┐   │
  │                  │  (Trafic OK) │                       │   │
  │                  └──────────────┘                       ▼   │
  │                         ▲                       ┌──────────────┐
  │                         │                       │              │
  │            Sonde OK     │                       │     OPEN     │
  │            (2xx)        │                       │ (Suspendu)   │
  │                         │                       └──────────────┘
  │                  ┌──────────────┐                       │
  │                  │              │                       │ Reset timeout
  │                  │  HALF_OPEN   │ ◄─────────────────────┘ (60s)
  │                  │ (Sonde test) │
  │                  └──────────────┘
  │                         │
  │                         │ Échec de la sonde
  │                         └──────────────────────► Retour en OPEN
  └─────────────────────────────────────────────────────────────┘
```

* **CLOSED** : Trafic normal. Les compteurs d'échecs sont à zéro.
* **OPEN** : Déclenché après 5 échecs consécutifs. Tout le trafic sortant vers cette destination est mis en pause immédiate (reprogrammé à 15s) sans consommer de requête réseau.
* **HALF_OPEN** : Après un délai de temporisation (par défaut 60s), une sonde unique est autorisée à passer, réservée par un `UPDATE` conditionnel (une seule pour toutes les instances). Si elle réussit, le circuit se referme (`CLOSED`). Si elle échoue, le circuit retourne immédiatement en `OPEN`.

---

## 5. Sécurité Cryptographique & Anti-SSRF Strict

### Protection Anti-SSRF avec Socket-Level IP Binding (Anti-DNS Rebinding)
Les moteurs de webhooks classiques souffrent souvent d'une faille TOCTOU (*Time-of-Check to Time-of-Use*) : ils vérifient l'URL par DNS, puis laissent la bibliothèque HTTP ré-exécuter une requête DNS autonome vers une adresse IP locale piratée (`169.254.169.254` ou loopback).

**Dans EventOps** :
1. `validateUrlSafety()` valide que le protocole est `http:` ou `https:` et que toutes les adresses IP résolues sont publiques (hors RFC 1918, RFC 3927, CGNAT, loopback, multicast et autres plages réservées, y compris une IPv4 encapsulée en IPv6).
2. `dispatchWebhook()` instancie un Agent Undici personnalisé forçant l'adresse IP de socket (`lookup` callback) sur **l'adresse IP exacte préalablement validée**. Aucun appel DNS supplémentaire ne peut dérouter la connexion vers une ressource privée.

### Signatures Cryptographiques HMAC-SHA256
Chaque requête envoyée vers l'extérieur injecte l'en-tête suivant :
```http
X-Webhook-Signature: t=1731024000,v1=9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08
```
Le destinataire calcule :
$$\text{HMAC-SHA256}(\text{secret}, t + "." + \text{raw\_body})$$
L'inclusion du timestamp $t$ et la comparaison en temps constant (`crypto.timingSafeEqual`) protègent le récepteur contre les altérations de données et les attaques par rejeu (*replay attacks*).

---

## 6. Observabilité & Télémétrie Temps Réel (SSE)

La console Nuxt 4 ne pratique aucun polling excessif. Elle s'abonne à `GET /api/v1/stream` (Server-Sent Events) :
1. Les workers et triggers SQL émettent des notifications `NOTIFY attempt_created, '<event_id>'`.
2. Le service `EventStreamService` écoute ces notifications et diffuse les paquets de télémétrie en streaming JSON aux navigateurs connectés.
3. Un heartbeat périodique (15 secondes) maintient les connexions persistantes ouvertes à travers les proxies et reverse-proxies Nginx/Cloudflare.
4. La console ferme son flux quand la page est quittée ou l'onglet masqué : en HTTP/1.1, un navigateur n'accorde que 6 connexions par site.
