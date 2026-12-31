import { ColumnType, Generated } from 'kysely';

export type Timestamp = ColumnType<Date, Date | string, Date | string>;
export type GeneratedTimestamp = ColumnType<Date, Date | string | undefined, Date | string>;
export type BigIntString = ColumnType<string, string | number | bigint, string | number | bigint>;



export interface UsersTable {
  id: Generated<string>;
  email: string;
  full_name: string;
  created_at: GeneratedTimestamp;
  role: 'USER' | 'ADMIN';
  password_hash: string | null;
}

export interface WalletsTable {
  id: Generated<string>;
  user_id: string | null;
  account_type: 'USER' | 'SYSTEM';
  system_code: string | null;
  currency: string;
  balance: BigIntString;
  status: 'ACTIVE' | 'FROZEN';
  created_at: GeneratedTimestamp;
  updated_at: GeneratedTimestamp;
}

export interface TransactionsTable {
  id: Generated<string>;
  idempotency_key: string;
  type: 'DEPOSIT' | 'WITHDRAWAL' | 'TRANSFER' | 'REVERSAL';
  status: 'PENDING' | 'HOLD_FOR_REVIEW' | 'COMPLETED' | 'FAILED' | 'REVERSED';
  amount: BigIntString;
  currency: string;
  source_wallet_id: string;
  destination_wallet_id: string;
  reference_transaction_id: string | null;
  initiated_by: string | null;
  failure_reason: string | null;
  created_at: GeneratedTimestamp;
  completed_at: Timestamp | null;
}

export interface LedgerEntriesTable {
  id: Generated<string>;
  transaction_id: string;
  wallet_id: string;
  direction: 'DEBIT' | 'CREDIT';
  amount: BigIntString;
  balance_after: BigIntString;
  created_at: GeneratedTimestamp;
}

export interface AuditLogsTable {
  id: Generated<string>;
  entity_type: string;
  entity_id: string;
  action: string;
  actor_id: string | null;
  metadata: Record<string, unknown>;
  created_at: GeneratedTimestamp;
}

export interface Database {
  users: UsersTable;
  wallets: WalletsTable;
  transactions: TransactionsTable;
  ledger_entries: LedgerEntriesTable;
  audit_logs: AuditLogsTable;
  risk_assessments: RiskAssessmentsTable;
  review_queue: ReviewQueueTable;
  webhook_events: WebhookEventsTable;
  reconciliation_runs: ReconciliationRunsTable;
}

export interface RiskAssessmentsTable {
  id: Generated<string>;
  transaction_id: string;
  score: number;
  decision: 'ALLOW' | 'HOLD_FOR_REVIEW' | 'BLOCK';
  signals: Record<string, unknown>;
  llm_explanation: string | null;
  model_version: Generated<string>;
  created_at: GeneratedTimestamp;
}

export interface ReviewQueueTable {
  id: Generated<string>;
  transaction_id: string;
  risk_assessment_id: string;
  status: Generated<'OPEN' | 'APPROVED' | 'REJECTED'>;
  reviewer_id: string | null;
  reviewer_note: string | null;
  decided_by: string | null;
  reviewed_at: Date | null;
  created_at: GeneratedTimestamp;
  updated_at: GeneratedTimestamp;
}

export interface WebhookEventsTable {
  id: Generated<string>;
  provider: string;
  event_id: string;
  event_type: string;
  signature_valid: boolean;
  payload: Record<string, unknown>;
  status: Generated<'RECEIVED' | 'PROCESSED' | 'IGNORED' | 'FAILED'>;
  error_message: string | null;
  processed_at: Date | null;
  created_at: GeneratedTimestamp;
}

export interface ReconciliationRunsTable {
  id: Generated<string>;
  run_date: string;
  status: 'MATCHED' | 'DISCREPANCY' | 'FAILED';
  internal_total_credits: Generated<string>;
  internal_total_debits: Generated<string>;
  external_total_amount: Generated<string>;
  mismatch_count: Generated<number>;
  details: Record<string, unknown>;
  created_at: GeneratedTimestamp;
}