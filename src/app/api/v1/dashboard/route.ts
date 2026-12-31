import { NextResponse } from 'next/server';
import { db } from '@/db';
import { requireRole } from '@/lib/auth';

export async function GET() {
  const { errorResponse } = await requireRole(['ADMIN']);
  if (errorResponse) return errorResponse;

  try {
    const wallets = await db
      .selectFrom('wallets')
      .innerJoin('users', 'users.id', 'wallets.user_id')
      .select([
        'wallets.id as wallet_id',
        'users.email',
        'users.full_name',
        'wallets.balance',
      ])
      .orderBy('users.email', 'asc')
      .execute();

    const transactions = await db
      .selectFrom('transactions')
      .select([
        'id',
        'idempotency_key',
        'type',
        'status',
        'amount',
        'currency',
        'reference_transaction_id',
        'initiated_by',
        'failure_reason',
        'created_at',
      ])
      .orderBy('created_at', 'desc')
      .limit(20)
      .execute();

    const reconciliations = await db
      .selectFrom('reconciliation_runs')
      .select([
        'id',
        'run_date',
        'status',
        'internal_total_credits',
        'internal_total_debits',
        'external_total_amount',
        'mismatch_count',
        'details',
        'created_at',
      ])
      .orderBy('created_at', 'desc')
      .limit(10)
      .execute();

    return NextResponse.json({
      wallets,
      transactions,
      reconciliations,
    });
  } catch (error) {
    console.error('Dashboard fetch failed:', error);
    return NextResponse.json({ error: 'Failed to load dashboard data' }, { status: 500 });
  }
}