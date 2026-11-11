# EventOps ⚡
> **Self-hosted, resilient webhook reliability engine and real-time ops engineering console.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-24%20LTS-68a063?logo=node.js)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178c6?logo=typescript)](https://www.typescriptlang.org)
[![Fastify](https://img.shields.io/badge/Fastify-5.x-000000?logo=fastify)](https://fastify.dev)
[![Nuxt 3](https://img.shields.io/badge/Nuxt-3.x-00dc82?logo=nuxt.js)](https://nuxt.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%2B-336791?logo=postgresql)](https://www.postgresql.org)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ed?logo=docker)](https://www.docker.com)

---

## 📖 Overview

In modern distributed systems and microservices architectures, sending webhooks directly and synchronously to third-party endpoints is fragile:
- Target servers may be down, slow, or returning rate limits (429/5xx).
- Synchronous HTTP requests tie up backend sockets and exhaust network resources.
- Network hiccups cause irreversible loss of critical events (payment notifications, order status, webhooks).
- Engineering and SRE teams lack live operational visibility into failing deliveries.

**EventOps** is an open-source, lightweight, self-hosted infrastructure service that sits between your internal microservices and external webhook destinations. It guarantees delivery persistence, cryptographic security, failure tolerance, and real-time observability.

---

## ✨ Key Features

- 🚀 **High-Throughput Ingestion**: Returns `202 Accepted` immediately with a unique tracking UUID; callers are never blocked.
- 🔒 **Guaranteed Idempotency**: Prevents duplicate deliveries with strict unique operation keys (`UNIQUE(endpoint_id, idempotency_key)`).
- 🔁 **Smart Exponential Backoff & Jitter**: Automatically spaces retry attempts with randomized dispersion ($\min(\text{max}, \text{base} \times 2^{\text{attempt}} + \text{jitter})$) to prevent thundering herd.
- ⚡ **Circuit Breaker per Destination**: Pauses outbound requests when a target suffers consecutive outages (`CLOSED`, `OPEN`, `HALF_OPEN`), protecting your internal TCP connection pool.
- 🛡️ **SSRF & DNS Rebinding Protection**: Blocks outbound requests to private RFC 1918 subnets, loopbacks, and cloud provider metadata IPs (`169.254.169.254`), with socket-level IP binding.
- 🔐 **HMAC-SHA256 Signatures**: Injects `X-Webhook-Signature` with timestamp verification to guarantee message integrity and protect receivers against replay attacks.
- ⏰ **Delayed & Recurring Webhooks (Cron Jobs)**: Schedule future one-off event deliveries (`scheduled_for`) or configure recurring cron-based triggers via Croner.
- 🗄️ **Dead Letter Queue (DLQ) & 1-Click Replay**: Safely archives exhausted events with support for individual or bulk replay.
- 👥 **Enterprise Authentication & Audit Trail**: User management with HttpOnly session cookies, API keys for microservices, and an immutable audit log of all operator actions.
- 📊 **Real-time Ops Dashboard**: A modern, dark-themed engineering console built with **Nuxt 3** and powered by **Server-Sent Events (SSE)**.

---

## 🏗️ Architecture

```text
 ┌──────────────────────┐
 │ Internal Services    │
 │ (Microservices / API)│
 └──────────┬───────────┘
            │ POST /api/v1/events (Bearer Token / API Key)
            ▼
 ┌─────────────────────────────────────────────────────────────┐
 │ EventOps Core Engine (Fastify + TypeScript)                 │
 │                                                             │
 │  [Ingestion API] ──► 202 Accepted + Idempotency Check       │
 │         │                                                   │
 │         ▼                                                   │
 │  [PostgreSQL 16+] (JSONB, FOR UPDATE SKIP LOCKED, NOTIFY)   │
 │         ▲                                                   │
 │         │                                                   │
 │  [Concurrent Async Workers]                                 │
 │    ├── HMAC-SHA256 Signature Builder                        │
 │    ├── Anti-SSRF & DNS Rebinding Guard                      │
 │    ├── Circuit Breaker State Machine                        │
 │    └── Exponential Backoff + Jitter Calculator              │
 └─────────┬───────────────────────────────┬───────────────────┘
           │                               │
           │ POST Signed Webhook           │ Server-Sent Events (SSE)
           ▼                               ▼
 ┌──────────────────────┐        ┌─────────────────────────────┐
 │ External Receivers   │        │ Ops Dashboard (Nuxt 3 SPA)  │
 │ (Third-party servers)│        │ - Live Delivery Ticker      │
 └──────────────────────┘        │ - Deep Event JSON Inspector │
                                 │ - Circuit Breaker Reset     │
                                 │ - Immutable Audit Trail     │
                                 └─────────────────────────────┘
```

---

## 🚀 Quickstart

### Prerequisites
- [Docker](https://docs.docker.com/get-docker/) & [Docker Compose](https://docs.docker.com/compose/)
- [Node.js](https://nodejs.org/) v20+ / v24 LTS (for local development)

### Option A: Complete Docker Deployment (1 Command)
```bash
# Clone the repository
git clone https://github.com/fachabid/Events_ops.git
cd Events_ops

# Launch PostgreSQL and EventOps
docker compose up --build -d
```
The console is immediately accessible at **`http://localhost:3000`**!

### Option B: Local Development
```bash
# 1. Install dependencies
npm install

# 2. Start PostgreSQL
npm run docker:up

# 3. Run database migrations
npm run db:migrate

# 4. Start the mock webhook receiver (optional, for local testing)
npm run mock:receiver

# 5. Start the engine
npm run dev
```

### Initial Credentials
| Field | Value |
| :--- | :--- |
| **Email** | `admin@eventops.local` |
| **Password** | `AdminEventOps2026!` |

*(Configurable via `ADMIN_EMAIL` and `ADMIN_PASSWORD` in your `.env` file)*.

### Dashboard
The console is a Nuxt 3 single-page app (`dashboard/`), compiled to static files and served by the engine itself.

- **No external resource at runtime**: fonts (IBM Plex Sans, JetBrains Mono) and icons are bundled with the app.
- **Design system**: see [`dashboard/DESIGN.md`](dashboard/DESIGN.md) (tokens, typography, components, accessibility rules).
- **Login helper (development only)**: to get a "fill in" shortcut on the login page, copy `dashboard/.env.example` to `dashboard/.env` and set `NUXT_PUBLIC_DEMO_LOGIN_EMAIL` and `NUXT_PUBLIC_DEMO_LOGIN_PASSWORD`. These values are read **at build time** and must never be set for a production build (the Docker image does not define them, and `.dockerignore` keeps a local `dashboard/.env` out of the image).

---

## 🎧 Mock Webhook Receiver

For local integration tests and verifying retries, circuit breakers, and timeouts, run:
```bash
npm run mock:receiver
```
It starts an HTTP server on `http://localhost:4000` with the following test routes:
- `POST http://localhost:4000/webhook/success` → Responds with `200 OK`.
- `POST http://localhost:4000/webhook/flaky` → Fails with `503` twice, then recovers with `200 OK` (verifies backoff).
- `POST http://localhost:4000/webhook/rate-limit` → Responds with `429 Too Many Requests`.
- `POST http://localhost:4000/webhook/fail` → Fails with `500` permanently (verifies DLQ transition).
- `POST http://localhost:4000/webhook/slow` → Hangs for 12 seconds (verifies 10s strict timeout).

---

## 📚 API Reference

### 1. Ingestion (`POST /api/v1/events`)
Returns `202 Accepted` immediately. Callers can supply an `Idempotency-Key` header to prevent duplicate deliveries.
```http
POST /api/v1/events
Authorization: Bearer <API_KEY>
Content-Type: application/json
Idempotency-Key: op_order_9981

{
  "endpoint_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "event_type": "invoice.paid",
  "payload": {
    "invoice_id": "inv_12345",
    "amount": 4900,
    "currency": "EUR"
  }
}
```

### 2. Operators & Operations
| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/v1/auth/login` | `POST` | Authenticate and obtain HttpOnly session cookie |
| `/api/v1/auth/logout` | `POST` | Invalidate session |
| `/api/v1/auth/me` | `GET` | Get authenticated user info |
| `/api/v1/stats/overview` | `GET` | Real-time system KPIs and summary |
| `/api/v1/stream` | `GET` | Server-Sent Events (SSE) live feed |
| `/api/v1/events` | `GET` | List & filter events (status, endpoint, search) |
| `/api/v1/events/:id` | `GET` | Deep inspect event & delivery attempt history |
| `/api/v1/events/:id/replay` | `POST` | 1-Click replay of failed or DLQ event |
| `/api/v1/events/replay-dlq` | `POST` | Bulk replay of entire Dead Letter Queue |
| `/api/v1/endpoints` | `GET`, `POST` | Manage destinations and HMAC secrets |
| `/api/v1/endpoints/:id/reset-circuit` | `POST` | Reset tripped circuit breaker to `CLOSED` |
| `/api/v1/schedules` | `GET`, `POST` | Manage cron-based recurring triggers |
| `/api/v1/api-keys` | `GET`, `POST`, `DELETE` | Manage microservice ingestion API keys |
| `/api/v1/audit-logs` | `GET` | Paginated immutable operator activity log |

---

## 🧪 Testing

```bash
# Run the complete test suite (unit + integration)
npm test

# Run tests in watch mode
npm run test:watch
```

---

## 📄 License

Distributed under the **MIT License**. See [`LICENSE`](LICENSE) for more information.

---

## 👤 Author

Developed by **[CHABI DOSSOUMON Abdou Fawaz](https://github.com/fachabid)**.
