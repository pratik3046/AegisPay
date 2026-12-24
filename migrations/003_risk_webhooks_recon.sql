-- 1. AI Risk Assessments (one or more evaluations per transaction)
CREATE TABLE IF NOT EXISTS risk_assessments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE RESTRICT,
    score INTEGER NOT NULL CHECK (score >= 0 AND score <= 100),
    decision VARCHAR(20) NOT NULL CHECK (decision IN ('ALLOW', 'HOLD_FOR_REVIEW', 'BLOCK')),
    signals JSONB NOT NULL DEFAULT '{}'::jsonb,
    llm_explanation TEXT,
    model_version VARCHAR(50) NOT NULL DEFAULT 'rules-v1',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_risk_assessments_txn
    ON risk_assessments(transaction_id);

-- 2. Manual Review Queue (Ops dashboard workflow for HOLD_FOR_REVIEW transfers)
CREATE TABLE IF NOT EXISTS review_queue (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id UUID NOT NULL UNIQUE REFERENCES transactions(id) ON DELETE RESTRICT,
    risk_assessment_id UUID NOT NULL REFERENCES risk_assessments(id) ON DELETE RESTRICT,
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'APPROVED', 'REJECTED')),
    reviewer_id VARCHAR(100),
    reviewer_note TEXT,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_review_queue_status
    ON review_queue(status, created_at ASC);

-- 3. External Webhook Events (idempotent ingestion & replay audit)
CREATE TABLE IF NOT EXISTS webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider VARCHAR(50) NOT NULL,
    event_id VARCHAR(255) NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    signature_valid BOOLEAN NOT NULL,
    payload JSONB NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'RECEIVED' CHECK (status IN ('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED')),
    error_message TEXT,
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (provider, event_id)
);

-- 4. Daily Reconciliation Runs (internal ledger vs. external provider statement)
CREATE TABLE IF NOT EXISTS reconciliation_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL CHECK (status IN ('MATCHED', 'DISCREPANCY', 'FAILED')),
    internal_total_credits BIGINT NOT NULL DEFAULT 0,
    internal_total_debits BIGINT NOT NULL DEFAULT 0,
    external_total_amount BIGINT NOT NULL DEFAULT 0,
    mismatch_count INTEGER NOT NULL DEFAULT 0,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reconciliation_runs_date
    ON reconciliation_runs(run_date DESC);