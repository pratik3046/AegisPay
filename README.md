# AegisPay (`wallet-ledger`)

A double-entry digital wallet ledger built with Next.js 16, TypeScript, Kysely, and PostgreSQL 16. The core money engine enforces exact integer paise accounting (`BIGINT`), deadlock-free pessimistic row locking, idempotent payment APIs, and append-only database immutability. Upcoming phases add an isolated AI risk engine, an ops review dashboard, provider webhooks, and automated reconciliation.

---

## Current Status

**Completed (M1 - M2: Core Ledger Engine)**
- PostgreSQL 16 + Adminer local setup (`docker-compose.yml`)
- Double-entry schema (`users`, `wallets`, `transactions`, `ledger_entries`, `audit_logs`) and immutability triggers (`migrations/001_init_schema.sql`, `migrations/002_immutability.sql`)
- Atomic user creation and wallet provisioning (`POST /api/v1/users`)
- Idempotent, row-locked deposits (`POST /api/v1/deposits`) and withdrawals (`POST /api/v1/withdrawals`)
- Concurrency and idempotency stress-test script (`scripts/test-concurrency.mjs`)

**Planned (M3 - M4 & Phase 2)**
- P2P transfers, transaction reversals, HMAC-verified provider webhooks, and daily reconciliation
- Redis sliding-window velocity counters, deterministic + AI risk scoring (`ALLOW` / `HOLD` / `BLOCK`), and LLM risk explanations
- Ops dashboard (`/`, `/ops/review`) with live invariant status and manual review actions

---

## Core Financial Architecture & Invariants

1. **Double-Entry Accounting (`SUM(CREDIT) - SUM(DEBIT) === 0`)**
   Every money movement writes paired `DEBIT` and `CREDIT` rows to `ledger_entries` inside a single ACID database transaction. External inflows and outflows balance against seeded system liquidity pools (`SYSTEM_LIQUIDITY_IN`, `SYSTEM_LIQUIDITY_OUT`).
2. **Exact Integer Math (Paise)**
   All monetary amounts and balances are stored as PostgreSQL `BIGINT` (in paise, e.g. `10000` = INR 100.00) and computed in TypeScript using `BigInt` to avoid floating-point drift.
3. **Database-Enforced Non-Negative User Balances**
   The `chk_user_wallet_non_negative` constraint ensures `USER` wallets never drop below `0`, while `SYSTEM` liquidity pools can hold offsetting balances.
4. **Deadlock-Free Pessimistic Locking**
   `depositFunds` and `withdrawFunds` acquire `SELECT ... FOR UPDATE` row locks on both involved wallets sorted by UUID order before checking balances or updating rows, preventing race conditions and lock-order deadlocks under concurrent traffic.
5. **Idempotent Execution**
   `transactions.idempotency_key` has a `UNIQUE` constraint at the database level. Retrying a request with the same key returns the existing transaction (`HTTP 200`, `replayed: true`) without double-crediting or double-debiting.
6. **Immutable Audit & Ledger Trails**
   PostgreSQL `BEFORE UPDATE OR DELETE` triggers (`prevent_mutation()`) block updates and deletes on `ledger_entries` and `audit_logs`.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Framework | Next.js `16.5.1` (App Router, Turbopack), React `19.3.1` |
| Language & Validation | TypeScript `^5`, Zod `^4.6.7` |
| Database & Query Builder | PostgreSQL `16-alpine`, Kysely `^0.29.9`, `pg` `^8.23.1` |
| Styling | Tailwind CSS `4.3.3` |
| Local Infrastructure | Docker Compose (`postgres:16-alpine`, `adminer:latest`) |
| Planned (Phase 2) | Redis, BullMQ, HMAC-SHA256 webhooks, LLM risk explainer |

---

## Project Structure

```text
wallet-ledger/                          # Local folder (GitHub repo name: AegisPay)
├── docker-compose.yml                  # [Done] PostgreSQL 16 + Adminer (Redis added in Phase 2)
├── .env                                # DATABASE_URL (plus REDIS_URL, WEBHOOK_SECRET, LLM_API_KEY in Phase 2)
├── package.json
├── tsconfig.json
├── next.config.ts
│
├── migrations/                         # Sequential SQL schema & triggers
│   ├── 001_init_schema.sql             # [Done] users, wallets, transactions, ledger_entries, audit_logs
│   ├── 002_immutability.sql            # [Done] prevent_mutation() triggers
│   └── 003_risk_webhooks_recon.sql     # [Planned] Risk assessments, manual review queue, webhooks, reconciliation
│
├── scripts/                            # CLI tests, benchmarks & scheduled jobs
│   ├── test-concurrency.mjs            # [Done] Row-locking & idempotency stress test
│   ├── verify-invariants.mjs           # [Planned] Asserts sum(CREDIT) - sum(DEBIT) === 0
│   ├── benchmark-p95.mjs               # [Planned] Measures p50 / p95 / p99 payment API latency
│   └── run-reconciliation.mjs          # [Planned] Daily job comparing internal ledger vs. mock provider CSV
│
└── src/
    ├── db/                             # Database connection & TypeScript schema
    │   ├── index.ts                    # [Done] Kysely + pg.Pool singleton
    │   ├── types.ts                    # [Done] Table interfaces + GeneratedTimestamp
    │   └── redis.ts                    # [Planned] Redis client singleton (velocity counters & BullMQ queues)
    │
    ├── lib/                            # Pure shared utilities (no DB writes)
    │   ├── state-machine.ts            # [Planned] Allowed transfer status transitions (PENDING -> HOLD_FOR_REVIEW -> COMPLETED)
    │   ├── money.ts                    # [Planned] Safe BigInt paise <-> formatted INR helpers
    │   └── hmac.ts                     # [Planned] Webhook HMAC-SHA256 signature verification
    │
    ├── services/                       # Core business logic (deterministic money engine)
    │   ├── wallet.service.ts           # [Done] Atomic user + wallet + audit log creation (currently in src/app/sevices/wallet.service.ts)
    │   ├── ledger.service.ts           # [Done] (M2) / Expand (M3-M4): deposits, withdrawals, transfers, reversals
    │   ├── webhook.service.ts          # [Planned] Signature verify, dedupe, and settle external events
    │   └── reconciliation.service.ts   # [Planned] Detects missing/mismatched transactions vs. provider statement
    │
    ├── risk/                           # Isolated AI Risk Engine (never touches ledger math directly)
    │   ├── velocity.ts                 # [Planned] Redis sliding-window counters (txns/min, amount/hr, device/IP swaps)
    │   ├── scorer.ts                   # [Planned] Deterministic rules + anomaly score (0-100) -> ALLOW / HOLD / BLOCK
    │   ├── explainer.ts                # [Planned] LLM explanation layer turning risk signals into plain-English reasons
    │   └── worker.ts                   # [Planned] Background queue worker enriching HOLD_FOR_REVIEW cases
    │
    ├── components/                     # Reusable React UI components for the Ops Dashboard
    │   ├── RiskQueueTable.tsx          # [Planned] Flagged transfers sorted by AI risk priority
    │   ├── ReviewActionDrawer.tsx      # [Planned] Shows LLM explanation, signals, Approve / Reject buttons
    │   └── InvariantStatusCard.tsx     # [Planned] Live green/red badge for debits === credits & reconciliation
    │
    └── app/
        ├── layout.tsx
        ├── globals.css
        ├── page.tsx                    # AegisPay overview (metrics: invariant, 0 dupes, p95, last recon)
        ├── ops/
        │   └── review/
        │       └── page.tsx            # [Planned] Manual-review risk queue page
        │
        └── api/
            └── v1/
                ├── users/
                │   └── route.ts        # [Done] POST create user + wallet
                ├── deposits/
                │   └── route.ts        # [Done] POST deposit funds
                ├── withdrawals/
                │   └── route.ts        # [Done] POST withdraw funds
                ├── transfers/
                │   └── route.ts        # [Planned] POST P2P transfer (calls risk check -> ledger or HOLD_FOR_REVIEW)
                ├── transactions/
                │   └── [id]/
                │       └── reverse/
                │           └── route.ts # [Planned] POST refund/reversal via reference_transaction_id
                ├── webhooks/
                │   └── provider/
                │       └── route.ts    # [Planned] POST external payment provider webhook receiver
                ├── ops/
                │   ├── health/
                │   │   └── route.ts    # [Planned] GET live ledger invariant & last reconciliation status
                │   └── reviews/
                │       ├── route.ts    # [Planned] GET flagged transactions queue
                │       └── [id]/
                │           └── decision/
                │               └── route.ts # [Planned] POST Approve / Reject a held transfer
                └── reconciliation/
                    └── run/
                        └── route.ts    # [Planned] POST trigger manual reconciliation run
```

---

## Getting Started

### Prerequisites

- Node.js 20+ and npm
- Docker and Docker Compose

### 1. Environment Variables

Create a `.env` file in the project root matching your `docker-compose.yml` database credentials:

```env
DATABASE_URL=postgresql://ledger_admin:ledger_secret_password@localhost:5432/wallet_ledger
```

Phase 2 will also use `REDIS_URL`, `WEBHOOK_SECRET`, and `LLM_API_KEY`.

### 2. Start PostgreSQL & Adminer

`docker-compose.yml` mounts `./migrations` into `/docker-entrypoint-initdb.d`, so PostgreSQL automatically runs `001_init_schema.sql` and `002_immutability.sql` on initial startup:

```bash
docker compose up -d
```

- PostgreSQL: `localhost:5432` (database: `wallet_ledger`, user: `ledger_admin`)
- Adminer UI: [http://localhost:8080](http://localhost:8080)

### 3. Install Dependencies & Run Dev Server

```bash
npm install
npm run dev
```

The API and app run at [http://localhost:3000](http://localhost:3000).

---

## API Reference (Implemented Endpoints)

### 1. Create User & Wallet

`POST /api/v1/users`

Atomically creates a user, provisions an `ACTIVE` `USER` wallet with `0` balance, and writes a `WALLET_CREATED` entry to `audit_logs`.

Request body:
```json
{
  "email": "alice@example.com",
  "fullName": "Alice Sharma",
  "currency": "INR"
}
```

- `currency` is optional (3-letter code, defaults to `"INR"`).
- Responses: `201 Created`, `400 Bad Request` (validation), `409 Conflict` (duplicate email).

### 2. Deposit Funds

`POST /api/v1/deposits`

Debits `SYSTEM_LIQUIDITY_IN` and credits the target `USER` wallet inside a row-locked transaction, recording paired `ledger_entries` and a `DEPOSIT_COMPLETED` audit log.

Request body:
```json
{
  "idempotencyKey": "dep-alice-0001",
  "walletId": "<USER_WALLET_UUID>",
  "amountPaise": "50000"
}
```

- `idempotencyKey`: minimum 8 characters.
- `amountPaise`: positive integer string in paise (`"50000"` = INR 500.00).
- Responses:
  - `201 Created` - deposit completed
  - `200 OK` - idempotent replay (`replayed: true`)
  - `400 Bad Request` - invalid payload or amount `<= 0`
  - `403 Forbidden` - wallet is `FROZEN`
  - `404 Not Found` - wallet not found

### 3. Withdraw Funds

`POST /api/v1/withdrawals`

Locks both the `USER` wallet and `SYSTEM_LIQUIDITY_OUT` in sorted UUID order, checks sufficient balance inside the lock, debits the user wallet, credits `SYSTEM_LIQUIDITY_OUT`, and writes `WITHDRAWAL_COMPLETED` to `audit_logs`.

Request body:
```json
{
  "idempotencyKey": "wd-alice-0001",
  "walletId": "<USER_WALLET_UUID>",
  "amountPaise": "10000"
}
```

- Responses:
  - `201 Created` - withdrawal completed
  - `200 OK` - idempotent replay (`replayed: true`)
  - `400 Bad Request` - invalid payload or amount `<= 0`
  - `403 Forbidden` - wallet is `FROZEN`
  - `404 Not Found` - wallet not found
  - `422 Unprocessable Entity` - insufficient balance

---

## Verification & Concurrency Testing

Run the concurrency and idempotency stress test against a running dev server (`npm run dev`) using an existing funded wallet UUID (for example, seeded with `30000` paise / INR 300.00):

```bash
node scripts/test-concurrency.mjs <WALLET_ID>
```

The script sends two concurrent `Promise.all` bursts to `POST /api/v1/withdrawals`:
1. **Row-Locking Test**: 10 concurrent withdrawals of `10000` paise with 10 distinct idempotency keys, verifying that only available funds succeed (`201`) and the remaining requests fail cleanly (`422`) without overdrawing.
2. **Idempotency Test**: 10 concurrent withdrawals of `5000` paise sharing 1 identical idempotency key, verifying that the wallet is debited only once.

Other npm scripts:

```bash
npm run build   # Production Next.js build
npm run lint    # ESLint checks
```

---

## Database Schema Overview

Defined in `migrations/001_init_schema.sql` and `migrations/002_immutability.sql`:

- **`users`**: User identity (`id`, `email`, `full_name`, `created_at`).
- **`wallets`**: `USER` and `SYSTEM` accounts (`balance BIGINT`, `status` `ACTIVE | FROZEN`, `chk_user_wallet_non_negative`, `chk_wallet_owner`).
- **`transactions`**: Payment intents (`DEPOSIT`, `WITHDRAWAL`, `TRANSFER`, `REVERSAL`), `UNIQUE` `idempotency_key`, `UNIQUE` `reference_transaction_id` (prevents double-reversals), and `chk_distinct_wallets`.
- **`ledger_entries`**: Append-only `DEBIT` / `CREDIT` lines with `balance_after` snapshots (protected by `trg_immutable_ledger_entries`).
- **`audit_logs`**: Append-only security and state-change trail with `JSONB` metadata (protected by `trg_immutable_audit_logs`).
