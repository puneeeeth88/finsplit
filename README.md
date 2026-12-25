\# FinSplit — Multi-Currency Double-Entry Ledger \& Settlement Engine



A production-style microservices platform built with \*\*TypeScript, Next.js, Node.js, PostgreSQL, MongoDB, Redis, RabbitMQ, and Docker\*\*. FinSplit eliminates floating-point rounding bugs, prevents double-spending via idempotency keys, and minimizes group settlement transfers using a greedy min-cash-flow algorithm.



\---



\## Architecture



```text

Next.js Dashboard (apps/web :3000)

&#x20;  ├──► Ledger Service (apps/ledger-service :4001) ──► PostgreSQL (ACID Double-Entry)

&#x20;  │         └──► emits events to RabbitMQ ──► Audit Service (apps/audit-service :4003) ──► MongoDB (Immutable Logs)

&#x20;  └──► FX Worker (apps/fx-worker :4002) ──► Redis (Exchange Rate Cache)

```



\## Key Engineering Features

\* \*\*Double-Entry Bookkeeping (ACID):\*\* Every expense is persisted inside a single PostgreSQL `$transaction` using integer minor units (paise/cents) where `SUM(ledger\_entries.amountBaseMinor) === 0`.

\* \*\*Idempotency Keys:\*\* Mutating endpoints require an `Idempotency-Key` header to prevent duplicate charges on network retries or double-clicks.

\* \*\*Debt Simplification Algorithm:\*\* Computes the minimum number of transfers required to settle any group using a greedy min-cash-flow strategy.

\* \*\*Live Multi-Currency Conversion:\*\* `fx-worker` fetches live exchange rates and caches them in Redis with automatic fallback resilience.

\* \*\*Event-Driven Audit Logs:\*\* `audit-service` consumes asynchronous events from RabbitMQ and stores immutable history snapshots in MongoDB.

\* \*\*CI/CD Automation:\*\* GitHub Actions matrix workflow type-checks and builds every service on every push and pull request.



\## Local Quickstart



```bash

\# 1. Copy environment variables

cp .env.example .env



\# 2. Start PostgreSQL, MongoDB, Redis, and RabbitMQ

docker compose up -d



\# 3. Push Prisma schema to PostgreSQL

cd apps/ledger-service

cp ../../.env .env

npm install \&\& npx prisma generate \&\& npx prisma db push

npx ts-node-dev --respawn src/server.ts

```



Run the remaining services in separate terminals:

```bash

\# FX Worker (:4002)

cd apps/fx-worker \&\& npm install \&\& npx ts-node-dev --respawn src/server.ts



\# Audit Service (:4003)

cd apps/audit-service \&\& npm install \&\& npx ts-node-dev --respawn src/server.ts



\# Next.js Frontend (:3000)

cd apps/web \&\& npm install \&\& npm run dev

```



\## Project Structure

```text

finsplit/

├── apps/

│   ├── web/              # Next.js (TypeScript) + Tailwind CSS dashboard

│   ├── ledger-service/   # Double-entry engine, idempotency, debt simplifier (Postgres + Prisma)

│   ├── fx-worker/        # Live exchange-rate service with Redis caching

│   └── audit-service/    # RabbitMQ consumer writing immutable logs to MongoDB

├── packages/

│   └── shared-types/     # Shared Zod schemas \& TypeScript contracts

├── .github/workflows/    # GitHub Actions CI matrix

└── docker-compose.yml    # Local multi-database \& message broker stack

```

