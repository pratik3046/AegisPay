CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    full_name VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Wallets (User wallets + Internal System Liquidity pools)
CREATE TABLE wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE RESTRICT,
    account_type VARCHAR(20) NOT NULL CHECK (account_type IN ('USER', 'SYSTEM')),
    system_code VARCHAR(50) UNIQUE, -- e.g., 'SYSTEM_LIQUIDITY_IN', 'SYSTEM_LIQUIDITY_OUT'
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    balance BIGINT NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'FROZEN')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- User wallets cannot go negative; system liquidity pools can hold negative offsets
    CONSTRAINT chk_user_wallet_non_negative CHECK (
        account_type = 'SYSTEM' OR balance >= 0
    ),
    -- Ensure USER wallets belong to a user, and SYSTEM wallets have a system_code
    CONSTRAINT chk_wallet_owner CHECK (
        (account_type = 'USER' AND user_id IS NOT NULL AND system_code IS NULL) OR
        (account_type = 'SYSTEM' AND user_id IS NULL AND system_code IS NOT NULL)
    )
);

CREATE INDEX idx_wallets_user_id ON wallets(user_id);

-- 3. Transactions (High-level business intent & idempotency guard)
CREATE TABLE transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key VARCHAR(255) NOT NULL UNIQUE,
    type VARCHAR(20) NOT NULL CHECK (type IN ('DEPOSIT', 'WITHDRAWAL', 'TRANSFER', 'REVERSAL')),
    status VARCHAR(20) NOT NULL CHECK (status IN ('PENDING', 'COMPLETED', 'FAILED', 'REVERSED')),
    amount BIGINT NOT NULL CHECK (amount > 0),
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    source_wallet_id UUID NOT NULL REFERENCES wallets(id),
    destination_wallet_id UUID NOT NULL REFERENCES wallets(id),
    reference_transaction_id UUID UNIQUE REFERENCES transactions(id), -- Prevents double-reversals
    failure_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,

    CONSTRAINT chk_distinct_wallets CHECK (source_wallet_id <> destination_wallet_id)
);

CREATE INDEX idx_transactions_source_wallet ON transactions(source_wallet_id, created_at DESC);
CREATE INDEX idx_transactions_dest_wallet ON transactions(destination_wallet_id, created_at DESC);

-- 4. Ledger Entries (Immutable double-entry accounting log)
CREATE TABLE ledger_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE RESTRICT,
    wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
    direction VARCHAR(10) NOT NULL CHECK (direction IN ('DEBIT', 'CREDIT')),
    amount BIGINT NOT NULL CHECK (amount > 0),
    balance_after BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ledger_wallet_created ON ledger_entries(wallet_id, created_at DESC);
CREATE INDEX idx_ledger_transaction_id ON ledger_entries(transaction_id);

-- 5. Audit Logs (Immutable security & state-change trail)
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type VARCHAR(50) NOT NULL,
    entity_id UUID NOT NULL,
    action VARCHAR(100) NOT NULL,
    actor_id UUID,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id, created_at DESC);

-- Seed Internal System Liquidity Wallets (INR)
INSERT INTO wallets (account_type, system_code, currency, balance)
VALUES 
    ('SYSTEM', 'SYSTEM_LIQUIDITY_IN', 'INR', 0),
    ('SYSTEM', 'SYSTEM_LIQUIDITY_OUT', 'INR', 0);