import { ColumnType, Generated } from 'kysely';

export type Timestamp = ColumnType<Date, Date | string, Date | string>;
export type GeneratedTimestamp = ColumnType<Date, Date | string | undefined, Date | string>;
export type BigIntString = ColumnType<string, string | number | bigint, string | number | bigint>;

export interface UsersTable {
  id: Generated<string>;
  email: string;
  full_name: string;
  created_at: GeneratedTimestamp;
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
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'REVERSED';
  amount: BigIntString;
  currency: string;
  source_wallet_id: string;
  destination_wallet_id: string;
  reference_transaction_id: string | null;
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
}