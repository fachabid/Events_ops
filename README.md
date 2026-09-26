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
- 🔒 **Guaranteed Idempotency**: Prevents duplicate deliveries with strict unique operation keys.
- 🔁 **Smart Exponential Backoff & Jitter**: Automatically spaces retry attempts with randomized dispersion to avoid thundering herd on recovering targets.
- ⚡ **Circuit Breaker per Destination**: Pauses outbound requests when a target suffers consecutive outages (`CLOSED`, `OPEN`, `HALF_OPEN`), protecting your internal TCP connection pool.
- 🛡️ **SSRF & DNS Rebinding Protection**: Blocks outbound requests to private RFC 1918 subnets, loopbacks, and cloud provider metadata IPs (`169.254.169.254`), with socket-level IP binding.
- 🔐 **HMAC-SHA256 Signatures**: Injects `X-Webhook-Signature` with timestamp verification to guarantee message integrity and protect receivers against replay attacks.
- ⏰ **Delayed & Recurring Webhooks (Cron Jobs)**: Schedule future one-off event deliveries (`scheduled_for`) or configure recurring cron-based triggers.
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
- [Node.js](https://nodejs.org/) v20+ (for local development)

### 1. Clone the repository
```bash
git clone https://github.com/chabid19/Events_ops.git
cd Events_ops
```

### 2. Configure environment variables
```bash
cp .env.example .env
```

### 3. Start PostgreSQL with Docker Compose
```bash
docker compose up -d
```

### 4. Install dependencies and run migrations
```bash
npm install
npm run db:migrate
```

### 5. Start the development server
```bash
npm run dev
```

The API will be available at `http://localhost:3000`.

---

## 🛠️ Tech Stack

| Component | Technology | Description |
| :--- | :--- | :--- |
| **Backend Engine** | [Fastify](https://fastify.dev) | High-performance, low-overhead HTTP engine |
| **Language** | [TypeScript](https://www.typescriptlang.org) | Strict mode typing across all modules |
| **Database & Queue** | [PostgreSQL 16](https://www.postgresql.org) | ACID persistence, `FOR UPDATE SKIP LOCKED`, JSONB |
| **Real-time Stream** | Server-Sent Events (SSE) | Unidirectional live metric and event feed |
| **Scheduler** | [Croner](https://github.com/Hexagon/croner) | Dependency-free in-process cron evaluator |
| **Frontend UI** | [Nuxt 3](https://nuxt.com) + [Tailwind CSS](https://tailwindcss.com) | Modern dark-mode DevOps engineering console |
| **Testing** | [Vitest](https://vitest.dev) | Fast unit and integration test runner |

---

## 📚 API Reference (Preview)

### Ingest an Event
```http
POST /api/v1/events
Authorization: Bearer <YOUR_API_KEY>
Content-Type: application/json
Idempotency-Key: op_98a7f1bc-82ef-4d81-8e01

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

**Response (`202 Accepted`)**:
```json
{
  "event_id": "b328a6f4-1845-4209-90bc-98de5cf78190",
  "status": "PENDING",
  "next_retry_at": "2026-09-26T23:00:00.000Z"
}
```

---

## 📄 License

Distributed under the **MIT License**. See [`LICENSE`](LICENSE) for more information.

---

## 👤 Author

Developed by **[Chabid](https://github.com/chabid19)**.
