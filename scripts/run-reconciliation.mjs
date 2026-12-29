import 'dotenv/config';
import pg from 'pg';

const { Pool } = pg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function runReconciliation() {
  const client = await pool.connect();

  try {
    // 1. Fetch internal COMPLETED transactions from PostgreSQL
    const { rows: internalTxns } = await client.query(`
      SELECT id, idempotency_key, amount::text AS amount, status
      FROM transactions
      WHERE status = 'COMPLETED'
      ORDER BY created_at ASC
    `);

    // 2. Build a mock external settlement statement matching real DB rows,
    //    plus synthetic breaks if requested with --simulate-break
    const simulateBreak = process.argv.includes('--simulate-break');
    const externalStatement = internalTxns.map((t) => ({
      idempotency_key: t.idempotency_key,
      amount: t.amount,
      status: 'SETTLED',
    }));

    if (simulateBreak && externalStatement.length > 0) {
      // Simulate an amount mismatch on the first record
      externalStatement[0].amount = String(BigInt(externalStatement[0].amount) + 100n);
      // Simulate a bank transaction missing in AegisPay ledger
      externalStatement.push({
        idempotency_key: 'bank-only-phantom-999',
        amount: '500000',
        status: 'SETTLED',
      });
    }

    const internalMap = new Map(internalTxns.map((t) => [t.idempotency_key, t]));
    const externalMap = new Map(externalStatement.map((e) => [e.idempotency_key, e]));

    const matched = [];
    const missingInProvider = [];
    const missingInLedger = [];
    const amountMismatch = [];

    for (const [key, internal] of internalMap) {
      const external = externalMap.get(key);
      if (!external) {
        missingInProvider.push({ key, internalAmount: internal.amount });
      } else if (BigInt(internal.amount) !== BigInt(external.amount)) {
        amountMismatch.push({
          key,
          internalAmount: internal.amount,
          externalAmount: external.amount,
        });
      } else {
        matched.push(key);
      }
    }

    for (const [key, external] of externalMap) {
      if (!internalMap.has(key)) {
        missingInLedger.push({ key, externalAmount: external.amount });
      }
    }

    const internalTotal = internalTxns.reduce((sum, t) => sum + BigInt(t.amount), 0n);
    const externalTotal = externalStatement.reduce((sum, e) => sum + BigInt(e.amount), 0n);

    const mismatchCount =
      missingInProvider.length + missingInLedger.length + amountMismatch.length;
    const status = mismatchCount > 0 ? 'DISCREPANCY' : 'MATCHED';

    const details = {
      matchedCount: matched.length,
      missingInProvider,
      missingInLedger,
      amountMismatch,
    };

    // 3. Log the audit run into reconciliation_runs (never mutates ledger balances)
    const { rows: inserted } = await client.query(
      `
      INSERT INTO reconciliation_runs (
        run_date,
        status,
        internal_total_credits,
        internal_total_debits,
        external_total_amount,
        mismatch_count,
        details
      )
      VALUES (CURRENT_DATE, $1, $2, $3, $4, $5, $6::jsonb)
      RETURNING id, run_date, status, internal_total_credits, internal_total_debits, external_total_amount, mismatch_count
      `,
      [
        status,
        internalTotal.toString(),
        internalTotal.toString(),
        externalTotal.toString(),
        mismatchCount,
        JSON.stringify(details),
      ]
    );

    console.log('Reconciliation run saved:', inserted[0]);
    console.log('Details:', JSON.stringify(details, null, 2));
  } finally {
    client.release();
    await pool.end();
  }
}

runReconciliation().catch((err) => {
  console.error('Reconciliation failed:', err);
  process.exit(1);
});