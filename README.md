# AegisPay (`wallet-ledger`)

A double-entry digital wallet ledger and payment operations platform built with Next.js 16, TypeScript, Kysely, PostgreSQL 16, and Redis 7. The core money engine enforces exact integer paise accounting (`BIGINT`), deadlock-free pessimistic row locking, idempotent payment APIs, and append-only database immutability, paired with an isolated risk engine, HMAC-verified webhooks, RBAC-protected ops dashboard, and automated reconciliation.

---

## What Is Implemented

- **Core Ledger Engine**: Double-entry `DEBIT` / `CREDIT` postings for deposits, withdrawals, P2P transfers, and compensating reversals, backed by PostgreSQL `BIGINT` paise math, sorted-UUID `SELECT ... FOR UPDATE` row locks, `idempotency_key` replay protection, and immutable `ledger_entries` / `audit_logs` triggers.
- **State Machine**: Explicit transition guards in `src/lib/state-machine.ts` (`PENDING -> HOLD_FOR_REVIEW | COMPLETED | FAILED`, `HOLD_FOR_REVIEW -> COMPLETED | FAILED`, `COMPLETED -> REVERSED`).
- **Risk Engine & Async AI Worker**: Redis sliding-window velocity tracking (`txns/min`, `amount/hr`, `unique recipients/hr`), deterministic rule scoring (`0-100` -> `ALLOW`, `HOLD_FOR_REVIEW`, `BLOCK`), post-commit Redis job enqueueing, and a background worker (`src/risk/worker.ts`) that enriches held transfers with plain-English explanations via Gemini (with a deterministic fallback when `GEMINI_API_KEY` is unset).
- **Auth, RBAC & Audit Attribution**: `scrypt` password hashing, HMAC-signed cookies backed by revocable Redis sessions (`aegispay_session`), `requireRole(['ADMIN'])` guards on ops endpoints, and user attribution columns (`review_queue.decided_by`, `transactions.initiated_by`).
- **Webhooks & Reconciliation**: HMAC-SHA256 verified provider webhook endpoint deduplicated on `(provider, event_id)`, plus CLI scripts for sending mock webhooks and running ledger reconciliation.
- **Ops Dashboard (`/dashboard`)**: Admin UI featuring wallet balances, a Live Transfer Simulator (`201` ALLOW / `202` HOLD / `403` BLOCK), the Open Risk Reviews queue with Approve/Reject actions and AI explanations, recent transactions with one-click reversal, and reconciliation history.

---

## Core Financial Invariants

1. **Double-Entry Accounting (`SUM(CREDIT) - SUM(DEBIT) === 0`)**
   Every balance change writes paired `DEBIT` and `CREDIT` rows to `ledger_entries` inside a single ACID transaction. External inflows and outflows balance against seeded system pools (`SYSTEM_LIQUIDITY_IN`, `SYSTEM_LIQUIDITY_OUT`).
2. **Exact Integer Math (Paise)**
   Monetary values are stored as PostgreSQL `BIGINT` (e.g., `10000` = INR 100.00) and computed in TypeScript using `BigInt` to prevent floating-point drift.
3. **Non-Negative User Balances**
   The `chk_user_wallet_non_negative` constraint prevents `USER` wallets from going negative while allowing `SYSTEM` liquidity pools to hold offsetting balances.
4. **Deadlock-Free Pessimistic Locking**
   `depositFunds`, `withdrawFunds`, `transferFunds`, `decideReview`, and `reverseTransaction` lock involved wallet rows in sorted UUID order (`SELECT ... FOR UPDATE`) before checking balances or mutating state.
5. **Idempotent Execution**
   `transactions.idempotency_key` is `UNIQUE`. Duplicate requests safely replay the existing transaction (`HTTP 200`, `replayed: true`). In `transferFunds`, idempotency is checked before Redis velocity tracking so retries do not inflate risk counters.
6. **Immutable Ledger & Audit Trails**
   `BEFORE UPDATE OR DELETE` triggers (`prevent_mutation()`) reject modifications or deletions on `ledger_entries` and `audit_logs`.
7. **Post-Commit Risk Worker Enqueue**
   AI explanation jobs are pushed to Redis only after the PostgreSQL transaction commits, with non-blocking `.catch(...)` error handling so a transient Redis failure never breaks a `202 Accepted` response.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Framework | Next.js `16.5.1` (App Router, Turbopack), React `19.3.1` |
| Language & Validation | TypeScript `^5`, Zod `^4.6.7` |
| Database & Query Builder | PostgreSQL `16-alpine`, Kysely `^0.29.9`, `pg` `^8.23.1` |
| Cache, Velocity & Queue | Redis `7-alpine`, `ioredis` `^6.2.0` |
| Styling | Tailwind CSS `4.3.3` |
| Local Infrastructure | Docker Compose (`postgres:16-alpine`, `adminer:latest`, `redis:7-alpine`) |
| AI Explanations | Gemini API (`GEMINI_API_KEY`, with deterministic fallback) |

---

## Project Structure

```text
AegisPay/
├── docker-compose.yml                  # PostgreSQL 16 + Adminer + Redis 7 (project name: wallet-ledger)
├── .env                                # DATABASE_URL, REDIS_URL, GEMINI_API_KEY, WEBHOOK_SECRET, SESSION_SECRET
├── package.json
├── tsconfig.json
├── next.config.ts
│
├── migrations/                         # Sequential SQL schema & triggers
│   ├── 001_init_schema.sql             # users, wallets, transactions, ledger_entries, audit_logs
│   ├── 002_immutability.sql            # prevent_mutation() triggers on ledger_entries & audit_logs
│   ├── 003_risk_webhooks_recon.sql     # risk_assessments, review_queue, webhook_events, reconciliation_runs
│   ├── 004_add_auth.sql                # users.role (USER | ADMIN) and users.password_hash
│   └── 005_add_audit_attribution.sql   # review_queue.decided_by & transactions.initiated_by
│
├── scripts/                            # CLI tests, mock senders & reconciliation job
│   ├── test-concurrency.mjs            # Row-locking & idempotency stress test
│   ├── test-aegispay.mjs               # Auth, RBAC, and webhook signature/dedupe checks
│   ├── send-mock-webhook.mjs           # Sends valid, duplicate, and bad-signature webhooks
│   └── run-reconciliation.mjs          # Compares internal ledger vs. external statement
│
└── src/
    ├── db/
    │   ├── index.ts                    # Kysely + pg.Pool singleton
    │   ├── redis.ts                    # ioredis client singleton
    │   └── types.ts                    # Database & table TypeScript interfaces
    │
    ├── lib/
    │   ├── auth.ts                     # scrypt hashing, HMAC+Redis sessions, requireRole()
    │   └── state-machine.ts            # Allowed transaction status transitions
    │
    ├── services/
    │   ├── ledger.service.ts           # depositFunds, withdrawFunds, transferFunds (risk-gated)
    │   ├── review.service.ts           # listOpenReviews, decideReview (APPROVE / REJECT)
    │   └── reversal.service.ts         # reverseTransaction (compensating double-entry refund)
    │
    ├── risk/
    │   ├── velocity.ts                 # Redis sliding-window counters
    │   ├── scorer.ts                   # Deterministic risk score (0-100) -> ALLOW / HOLD_FOR_REVIEW / BLOCK
    │   ├── queue.ts                    # Redis LPUSH risk explanation job queue
    │   └── worker.ts                   # Background worker enriching held reviews via Gemini/fallback
    │
    └── app/
        ├── layout.tsx
        ├── globals.css
        ├── page.tsx                    # App entry page
        ├── login/
        │   └── page.tsx                # Admin sign-in UI
        ├── dashboard/
        │   └── page.tsx                # Ops Dashboard (wallets, transfer simulator, reviews, txns, recon)
        ├── services/
        │   └── wallet.service.ts       # Atomic user + wallet + audit log creation
        └── api/v1/
            ├── auth/
            │   ├── login/route.ts      # POST login (sets aegispay_session cookie)
            │   ├── logout/route.ts     # POST logout (revokes Redis session)
            │   └── me/route.ts         # GET current authenticated session
            ├── users/route.ts          # POST create user + wallet
            ├── deposits/route.ts       # POST deposit funds
            ├── withdrawals/route.ts    # POST withdraw funds
            ├── transfers/route.ts      # POST P2P transfer (risk check -> ledger, hold, or block)
            ├── transactions/[id]/
            │   └── reverse/route.ts    # POST [ADMIN] reverse a COMPLETED TRANSFER
            ├── reviews/
            │   ├── route.ts            # GET [ADMIN] open risk review queue
            │   └── [id]/decide/route.ts # POST [ADMIN] approve/reject held transfer
            ├── dashboard/route.ts      # GET [ADMIN] wallets, recent txns, reconciliation runs
            └── webhooks/
                └── provider/route.ts   # POST HMAC-SHA256 verified provider webhook receiver
```

---

## Getting Started

### Prerequisites

- Node.js 20+ and npm
- Docker and Docker Compose

### 1. Environment Variables

Create a `.env` file in the project root:

```env
DATABASE_URL=postgresql://ledger_admin:ledger_secret_password@localhost:5432/wallet_ledger
REDIS_URL=redis://localhost:6379
GEMINI_API_KEY=<your-gemini-api-key-optional>
WEBHOOK_SECRET=<strong-random-hex-secret>
SESSION_SECRET=<strong-random-hex-secret>
```

`GEMINI_API_KEY` is optional: if omitted, `src/risk/worker.ts` generates a deterministic plain-English explanation from the triggered rules and velocity metrics.

### 2. Start PostgreSQL, Adminer & Redis

`docker-compose.yml` pins `name: wallet-ledger` so existing volumes (`pgdata`, `redis_data`) remain consistent regardless of the local folder name:

```bash
docker compose up -d
```

- PostgreSQL: `localhost:5432` (database: `wallet_ledger`, user: `ledger_admin`)
- Adminer UI: [http://localhost:8080](http://localhost:8080)
- Redis: `localhost:6379`

For an existing database created before later migrations, apply any new SQL files in `migrations/` (`003_risk_webhooks_recon.sql`, `004_add_auth.sql`, `005_add_audit_attribution.sql`).

### 3. Install Dependencies & Run

```bash
npm install
npm run dev
```

App and API run at [http://localhost:3000](http://localhost:3000).
- Admin login: [http://localhost:3000/login](http://localhost:3000/login)
- Ops Dashboard: [http://localhost:3000/dashboard](http://localhost:3000/dashboard)

To run the background AI risk explanation worker in a separate terminal, execute `src/risk/worker.ts` (for example via `npx tsx src/risk/worker.ts`).

---

## API Reference

### Auth
- `POST /api/v1/auth/login` - Verifies credentials, stores session in Redis, sets `aegispay_session` cookie.
- `POST /api/v1/auth/logout` - Revokes the current session in Redis and clears the cookie.
- `GET /api/v1/auth/me` - Returns the active authenticated session.

### Core Money APIs
- `POST /api/v1/users` - Creates a user and active `USER` wallet atomically (`201`, `400`, `409`).
- `POST /api/v1/deposits` - Credits a user wallet from `SYSTEM_LIQUIDITY_IN` (`201` completed, `200` replay, `400`, `403`, `404`).
- `POST /api/v1/withdrawals` - Debits a user wallet to `SYSTEM_LIQUIDITY_OUT` (`201` completed, `200` replay, `400`, `403`, `404`, `422`).
- `POST /api/v1/transfers` - Risk-gated P2P transfer.
  - Request body:
    ```json
    {
      "idempotencyKey": "tx-demo-0001",
      "fromWalletId": "<SENDER_WALLET_UUID>",
      "toWalletId": "<RECEIVER_WALLET_UUID>",
      "amountPaise": "100000"
    }
    ```
  - Responses: `201` (`ALLOW` / `COMPLETED`), `200` (idempotent replay), `202` (`HOLD_FOR_REVIEW`), `403` (`BLOCK` or frozen wallet), `400`, `404`, `409`, `422`.

### Admin / Ops APIs (`requireRole(['ADMIN'])`)
- `GET /api/v1/dashboard` - Returns wallets, the 20 most recent transactions (including `initiated_by`), and the 10 most recent reconciliation runs.
- `GET /api/v1/reviews` - Lists open `review_queue` items joined with transaction and risk assessment data.
- `POST /api/v1/reviews/[id]/decide` - Approves or rejects a held transfer and records `decided_by` (`session.userId`).
- `POST /api/v1/transactions/[id]/reverse` - Reverses a `COMPLETED` `TRANSFER` via compensating double-entry rows and records `initiated_by` (`session.userId`).

### Webhooks
- `POST /api/v1/webhooks/provider` - Verifies `x-webhook-signature` against the raw request body using HMAC-SHA256 (`WEBHOOK_SECRET`), rejects invalid signatures (`401`), and deduplicates replays on `(provider, event_id)` (`200`, `replayed: true`). Provider defaults to `mock-provider` unless `x-webhook-provider` is supplied.

---

## Verification & Scripts

With Docker services and `npm run dev` running:

```bash
# Row-locking & idempotency stress test against POST /api/v1/withdrawals
node scripts/test-concurrency.mjs <WALLET_ID>

# Integration checks for auth, RBAC (401), admin login, and webhooks
node scripts/test-aegispay.mjs

# Send valid, duplicate replay, and bad-signature mock webhooks
node scripts/send-mock-webhook.mjs

# Run ledger reconciliation script
node scripts/run-reconciliation.mjs
```

Other checks:

```bash
npm run build   # Production Next.js build
npm run lint    # ESLint checks
```

---

## Database Schema Overview

- **`users`**: Identity, `role` (`USER` | `ADMIN`), `password_hash`.
- **`wallets`**: `USER` and `SYSTEM` liquidity accounts (`balance BIGINT`, `status` `ACTIVE | FROZEN`, `chk_user_wallet_non_negative`, `chk_wallet_owner`).
- **`transactions`**: Payment intents (`DEPOSIT`, `WITHDRAWAL`, `TRANSFER`, `REVERSAL`), `status` (`PENDING`, `HOLD_FOR_REVIEW`, `COMPLETED`, `FAILED`, `REVERSED`), `UNIQUE` `idempotency_key`, `UNIQUE` `reference_transaction_id`, `initiated_by`, and `chk_distinct_wallets`.
- **`ledger_entries`**: Append-only `DEBIT` / `CREDIT` entries with `balance_after` snapshots (immutable trigger).
- **`audit_logs`**: Append-only event trail with `JSONB` metadata (immutable trigger).
- **`risk_assessments`**: Score (`0-100`), decision, triggered `signals` JSONB, `llm_explanation`, `model_version`.
- **`review_queue`**: Manual ops review workflow (`OPEN`, `APPROVED`, `REJECTED`) with `decided_by`.
- **`webhook_events`**: Deduplicated external webhook log (`UNIQUE (provider, event_id)`).
- **`reconciliation_runs`**: Daily internal vs. external totals and mismatch counts.
