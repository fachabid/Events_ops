# EventOps

**A self-hosted webhook reliability engine with a real-time operations console.**
Your services hand their events to it: it delivers them signed, retries with backoff, opens a circuit breaker when a destination stops answering, and keeps final failures in a queue you can replay in one click.

[Version française](README.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-24_LTS-68a063?logo=node.js&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Fastify](https://img.shields.io/badge/Fastify-5-000000?logo=fastify)](https://fastify.dev)
[![Nuxt](https://img.shields.io/badge/Nuxt-4-00dc82?logo=nuxt.js&logoColor=white)](https://nuxt.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791?logo=postgresql&logoColor=white)](https://www.postgresql.org)

![Console overview: an incident, key figures and the live event feed](docs/screenshots/02-vue-d-ensemble.png)

> The console interface is in French. The engine, API, logs of deliveries and this documentation are usable without it.

## Why EventOps

Sending a webhook straight from your service's code is fragile: the remote server can be down or slow, a network blip loses the event, and nobody knows what failed or why.

EventOps sits between your services and their destinations:

- **Your data stays with you.** One container and PostgreSQL. No subscription, no third-party service, no message broker (no Kafka, RabbitMQ or Redis).
- **Reliability you can read.** Every attempt, open circuit and final failure is visible and explained, so a team sees in seconds what is happening and what to do.
- **Built for a small technical team.** Three roles (administrator, operator, viewer), API keys for services, an audit log of operator actions.

## What the engine does

- **Immediate acknowledgement.** `POST /api/v1/events` answers `202 Accepted` with a tracking id; the caller never waits for the destination.
- **Idempotency.** The same `Idempotency-Key` for the same destination never creates two events.
- **Retries with backoff.** Exponential delay (1 s, doubled on each try, capped at 1 h) with jitter to avoid thundering herds. 5 attempts by default.
- **Circuit breaker per destination.** After 5 consecutive failures, sends are suspended (`CLOSED`, `OPEN`, `HALF_OPEN`) to let the receiving server recover, then a single probe request tests the recovery.
- **SSRF protection.** Private, loopback and reserved addresses and cloud metadata (`169.254.169.254`) are refused, even when wrapped in IPv6, and the validated IP is pinned to defeat DNS rebinding. Redirects are never followed.
- **HMAC-SHA256 signatures.** Every delivery carries `X-Webhook-Signature` with a timestamp so receivers can verify the origin and reject replays.
- **Schedules.** Delayed (`scheduled_for`) and recurring (cron, in UTC) deliveries. After downtime, a missed run is caught up only once.
- **Dead letter queue (DLQ).** Exhausted events are kept and can be replayed one by one or in bulk, with a fresh set of attempts.
- **Real-time console.** A Nuxt app served by the engine itself, live feed (SSE), per-attempt inspection.

**Delivery guarantee: at least once.** An event counts as delivered when the destination answers `2xx`. In rare cases (a response lost after processing) a receiver may get the same event twice: use the `X-Webhook-Id` header to deduplicate on your side.

| | |
| :--- | :--- |
| ![Event log and failure details](docs/screenshots/05-detail-echec.png) | ![Sign-in](docs/screenshots/01-connexion.png) |

## Quick start (Docker)

Requirements: [Docker](https://docs.docker.com/get-docker/) with Compose, and `openssl` (on macOS and Linux; use WSL on Windows).

```bash
git clone https://github.com/fachabid/Events_ops.git
cd Events_ops

./scripts/init-env.sh        # creates .env with unique secrets and prints your password
docker compose up --build -d
```

Open **http://localhost:3000** and sign in with the address and password printed by `init-env.sh`. The password also stays in `.env` (`ADMIN_PASSWORD`).

EventOps **refuses to start in production** with the example secrets or passwords from the repository, on purpose: those values are public.

### Explore with demo data

To see the console filled (destinations, failures, open circuits, audit) with no setup:

```bash
docker compose exec eventops node dist/db/seed-demo.js --erase-all-data
```

> **Warning.** This command **erases all data** (users included) and prints the randomly generated password of the demo accounts when it finishes. It refuses a database that already holds your own destinations. Only run it on a demo instance that is never exposed to the Internet.

## Your first five minutes

1. **Declare a destination** (*Destinations* page): a name and the URL that will receive webhooks. EventOps generates a signing secret, shown on the destination's page.
2. **Create an API key** (*Clés d'API* page). It is shown only once: copy it.
3. **Send an event** from your service:

   ```bash
   curl -X POST http://localhost:3000/api/v1/events \
     -H "Authorization: Bearer <your API key>" \
     -H "Content-Type: application/json" \
     -H "Idempotency-Key: order-1042" \
     -d '{"endpoint_id": "<destination id>", "event_type": "order.created", "payload": {"order_id": 1042}}'
   ```

   The answer is a `202` with the event id. Follow it in *Événements*: attempts, delays, the receiving server's response.
4. **Verify the signature on the receiving side** (below).

The console's overview page shows the same steps, with this `curl` command pre-filled.

### Verifying the signature on the receiver

Every delivery contains `X-Webhook-Signature: t=<timestamp>,v1=<signature>`, where the signature is the HMAC-SHA256 of `<timestamp>.<raw body>` with the destination's secret. Compute it on the **raw body** as received, before any JSON parsing.

Complete examples, tested against the engine: [`docs/examples/verify-signature.mjs`](docs/examples/verify-signature.mjs) (Node.js) and [`docs/examples/verify_signature.py`](docs/examples/verify_signature.py) (Python).

```js
import { verifyEventOpsSignature } from './verify-signature.mjs';

const ok = verifyEventOpsSignature(rawBody, req.get('X-Webhook-Signature'), process.env.EVENTOPS_SECRET);
if (!ok) return res.status(401).end();
```

Answer quickly with a `2xx`: any other status, or a timeout (10 s), triggers a retry.

## Going to production

- **Secrets.** `./scripts/init-env.sh` generates unique secrets. Never reuse another environment's.
- **HTTPS.** Put EventOps behind a reverse proxy that handles the certificate, for example Caddy:

  ```
  eventops.example.com {
      reverse_proxy localhost:3000
  }
  ```

  Then set `TRUST_PROXY=true` in `.env` (real client IP, login rate limiting). With nginx, turn off buffering for the live feed: `proxy_buffering off;`.
- **Session cookie.** It gets the `Secure` attribute automatically when the request arrives over HTTPS (`COOKIE_SECURE=auto`). Without HTTPS (local network) it works over HTTP.
- **Database.** PostgreSQL is not exposed outside the Docker network. Backup: `docker compose exec -T postgres pg_dump -U eventops eventops_db > backup.sql`.
- **Updates.** `git pull && docker compose up --build -d`. Migrations run at startup.
- **Sign-in.** Ten failures in fifteen minutes (same IP and same e-mail) temporarily block sign-in.
- **Several instances.** Several engines can share one database: each event and each cron run is claimed by a single instance.
- **Data volume.** Events, attempts and the audit log are kept forever: watch the size of the database. There is no automatic purge yet.
- **Current limits.** The login rate limiter lives in memory, per engine instance. The console interface is French only.

## Configuration

Every variable is set in `.env` (template: [`.env.example`](.env.example)).

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `DATABASE_URL` | local | PostgreSQL connection |
| `JWT_SECRET`, `COOKIE_SECRET` | none in production | Session secrets, 32 characters minimum |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | | First administrator account (created on first start) |
| `PORT`, `HOST` | `3000`, `0.0.0.0` | Listening address |
| `WORKER_CONCURRENCY` | `10` | Maximum simultaneous deliveries, per instance |
| `WORKER_POLL_INTERVAL_MS` | `1000` | Queue polling interval, on top of notifications |
| `DEFAULT_MAX_RETRIES` | `5` | Attempts before the DLQ |
| `CIRCUIT_BREAKER_FAILURE_THRESHOLD` | `5` | Consecutive failures before a circuit opens |
| `CIRCUIT_BREAKER_RESET_TIMEOUT_MS` | `60000` | Wait before probing an open circuit |
| `SSRF_PROTECTION_ENABLED` | `true` | Only turn off for local tests |
| `TRUST_PROXY` | `false` | Turn on behind a trusted reverse proxy |
| `COOKIE_SECURE` | `auto` | `auto`, `true` or `false` |
| `CORS_ORIGINS` | empty | Origins allowed to call the API from another site |

## Development

Requirements: Node.js 24 (see `.nvmrc`), or 22.22.3 and later.

```bash
npm install
cp .env.example .env     # development values
npm run docker:up        # PostgreSQL only, exposed on 127.0.0.1
npm run dev              # engine + migrations + first administrator
```

The engine serves the compiled console: after changing the interface, run `npm --workspace=dashboard run build` and reload the page.

- **Tests**: `npm test`. They use their own database (`eventops_test`), created and migrated automatically, never your development database.
- **Demo data**: `npm run seed:demo -- --erase-all-data` (erases the targeted database).
- **Test receiver**: `npm run mock:receiver` starts a server on `http://localhost:4000` with `/webhook/success`, `/webhook/flaky` (503 twice then 200), `/webhook/rate-limit`, `/webhook/fail` and `/webhook/slow`. Since EventOps refuses local addresses, start the engine with `SSRF_PROTECTION_ENABLED=false` for these trials (never in production).

See [`ARCHITECTURE.md`](ARCHITECTURE.md) (engine design, in French), [`dashboard/PRODUCT.md`](dashboard/PRODUCT.md) and [`dashboard/DESIGN.md`](dashboard/DESIGN.md) (product and visual system of the console).

## API reference

Operations routes use the console session (cookie). API keys are sent as `Authorization: Bearer <key>` or `X-API-Key: <key>` and carry one or both permissions: `events:write` (send events) and `events:read` (read events and key figures).

| Route | Method | Purpose |
| :--- | :--- | :--- |
| `/api/v1/events` | `POST` | Ingest an event (`202`, optional `Idempotency-Key`; `503` when the database is saturated: retry with the same key) |
| `/api/v1/events`, `/api/v1/events/:id` | `GET` | Filterable list, details and attempt history |
| `/api/v1/events/:id/replay`, `/api/v1/events/replay-dlq` | `POST` | Replay a failed event (`409` otherwise), replay the DLQ |
| `/api/v1/endpoints` | `GET`, `POST`, `PATCH`, `DELETE` | Destinations and signing secrets |
| `/api/v1/endpoints/:id/reset-circuit` | `POST` | Reset an open circuit |
| `/api/v1/schedules` | `GET`, `POST`, `PATCH`, `DELETE` | Scheduled and cron deliveries |
| `/api/v1/api-keys`, `/api/v1/users` | `GET`, `POST`, `PATCH`/`PUT`, `DELETE` | API keys and users |
| `/api/v1/audit-logs` | `GET` | Paginated audit log |
| `/api/v1/stats/overview`, `/api/v1/stream` | `GET` | Key figures, live feed (SSE) |
| `/api/v1/auth/login`, `/logout`, `/me` | `POST`, `POST`, `GET` | Console session |
| `/health` | `GET` | Engine health |

## Security and contributing

- Report a vulnerability: see [`SECURITY.md`](SECURITY.md).
- Contribute: see [`CONTRIBUTING.md`](CONTRIBUTING.md).

## License

[MIT](LICENSE). The IBM Plex Sans and JetBrains Mono fonts bundled with the console are under the SIL OFL (texts in `dashboard/public/fonts/`).

## Author

Designed by **[Abdou Fawaz CHABI DOSSOUMON](https://github.com/fachabid)**.
