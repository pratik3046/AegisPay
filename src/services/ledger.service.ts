import { db } from '@/db';
import { assertTransition } from '@/lib/state-machine';
import { recordAndMeasureVelocity } from '@/risk/velocity';
import { evaluateRisk } from '@/risk/scorer';
import { enqueueRiskExplanation } from '@/risk/queue';

export interface DepositInput {
  idempotencyKey: string;
  walletId: string;
  amountPaise: string;
  currency?: string;
}

export interface WithdrawInput {
  idempotencyKey: string;
  walletId: string;
  amountPaise: string;
  currency?: string;
}

export interface TransferInput {
  idempotencyKey: string;
  fromWalletId: string;
  toWalletId: string;
  amountPaise: string;
}

export async function depositFunds(input: DepositInput) {
  const amount = BigInt(input.amountPaise);
  if (amount <= BigInt(0)) {
    throw new Error('INVALID_AMOUNT');
  }

  return db.transaction().execute(async (trx) => {
    const existing = await trx
      .selectFrom('transactions')
      .selectAll()
      .where('idempotency_key', '=', input.idempotencyKey)
      .executeTakeFirst();

    if (existing) {
      return { replayed: true, transaction: existing };
    }

    const systemWalletRef = await trx
      .selectFrom('wallets')
      .select(['id'])
      .where('system_code', '=', 'SYSTEM_LIQUIDITY_IN')
      .executeTakeFirstOrThrow();

    // Lock both wallets in sorted UUID order to prevent deadlocks
    const walletIdsToLock = [systemWalletRef.id, input.walletId].sort();
    const lockedWallets = await trx
      .selectFrom('wallets')
      .selectAll()
      .where('id', 'in', walletIdsToLock)
      .orderBy('id', 'asc')
      .forUpdate()
      .execute();

    const sourceWallet = lockedWallets.find((w) => w.id === systemWalletRef.id);
    const destWallet = lockedWallets.find((w) => w.id === input.walletId);

    if (!sourceWallet || !destWallet) {
      throw new Error('WALLET_NOT_FOUND');
    }
    if (destWallet.status !== 'ACTIVE') {
      throw new Error('WALLET_FROZEN');
    }

    const currency = input.currency ?? destWallet.currency;
    const now = new Date();
    const newSourceBalance = BigInt(sourceWallet.balance) - amount;
    const newDestBalance = BigInt(destWallet.balance) + amount;

    const txn = await trx
      .insertInto('transactions')
      .values({
        idempotency_key: input.idempotencyKey,
        type: 'DEPOSIT',
        status: 'PENDING',
        amount: amount.toString(),
        currency,
        source_wallet_id: sourceWallet.id,
        destination_wallet_id: destWallet.id,
        reference_transaction_id: null,
        failure_reason: null,
        completed_at: null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    await trx
      .updateTable('wallets')
      .set({ balance: newSourceBalance.toString(), updated_at: now })
      .where('id', '=', sourceWallet.id)
      .execute();

    await trx
      .updateTable('wallets')
      .set({ balance: newDestBalance.toString(), updated_at: now })
      .where('id', '=', destWallet.id)
      .execute();

    await trx
      .insertInto('ledger_entries')
      .values([
        {
          transaction_id: txn.id,
          wallet_id: sourceWallet.id,
          direction: 'DEBIT',
          amount: amount.toString(),
          balance_after: newSourceBalance.toString(),
        },
        {
          transaction_id: txn.id,
          wallet_id: destWallet.id,
          direction: 'CREDIT',
          amount: amount.toString(),
          balance_after: newDestBalance.toString(),
        },
      ])
      .execute();

    assertTransition('PENDING', 'COMPLETED');
    const completedTxn = await trx
      .updateTable('transactions')
      .set({ status: 'COMPLETED', completed_at: now })
      .where('id', '=', txn.id)
      .returningAll()
      .executeTakeFirstOrThrow();

    await trx
      .insertInto('audit_logs')
      .values({
        entity_type: 'TRANSACTION',
        entity_id: completedTxn.id,
        action: 'DEPOSIT_COMPLETED',
        actor_id: destWallet.user_id,
        metadata: {
          idempotencyKey: input.idempotencyKey,
          amountPaise: amount.toString(),
          walletId: destWallet.id,
        },
      })
      .execute();

    return { replayed: false, transaction: completedTxn };
  });
}

export async function withdrawFunds(input: WithdrawInput) {
  const amount = BigInt(input.amountPaise);
  if (amount <= BigInt(0)) {
    throw new Error('INVALID_AMOUNT');
  }

  return db.transaction().execute(async (trx) => {
    const existing = await trx
      .selectFrom('transactions')
      .selectAll()
      .where('idempotency_key', '=', input.idempotencyKey)
      .executeTakeFirst();

    if (existing) {
      return { replayed: true, transaction: existing };
    }

    const systemWalletRef = await trx
      .selectFrom('wallets')
      .select(['id'])
      .where('system_code', '=', 'SYSTEM_LIQUIDITY_OUT')
      .executeTakeFirstOrThrow();

    // Lock both wallets in sorted UUID order to prevent deadlocks
    const walletIdsToLock = [input.walletId, systemWalletRef.id].sort();
    const lockedWallets = await trx
      .selectFrom('wallets')
      .selectAll()
      .where('id', 'in', walletIdsToLock)
      .orderBy('id', 'asc')
      .forUpdate()
      .execute();

    const sourceWallet = lockedWallets.find((w) => w.id === input.walletId);
    const destWallet = lockedWallets.find((w) => w.id === systemWalletRef.id);

    if (!sourceWallet || !destWallet) {
      throw new Error('WALLET_NOT_FOUND');
    }
    if (sourceWallet.status !== 'ACTIVE') {
      throw new Error('WALLET_FROZEN');
    }

    const currentSourceBalance = BigInt(sourceWallet.balance);
    if (currentSourceBalance < amount) {
      throw new Error('INSUFFICIENT_FUNDS');
    }

    const currency = input.currency ?? sourceWallet.currency;
    const now = new Date();
    const newSourceBalance = currentSourceBalance - amount;
    const newDestBalance = BigInt(destWallet.balance) + amount;

    const txn = await trx
      .insertInto('transactions')
      .values({
        idempotency_key: input.idempotencyKey,
        type: 'WITHDRAWAL',
        status: 'PENDING',
        amount: amount.toString(),
        currency,
        source_wallet_id: sourceWallet.id,
        destination_wallet_id: destWallet.id,
        reference_transaction_id: null,
        failure_reason: null,
        completed_at: null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    await trx
      .updateTable('wallets')
      .set({ balance: newSourceBalance.toString(), updated_at: now })
      .where('id', '=', sourceWallet.id)
      .execute();

    await trx
      .updateTable('wallets')
      .set({ balance: newDestBalance.toString(), updated_at: now })
      .where('id', '=', destWallet.id)
      .execute();

    await trx
      .insertInto('ledger_entries')
      .values([
        {
          transaction_id: txn.id,
          wallet_id: sourceWallet.id,
          direction: 'DEBIT',
          amount: amount.toString(),
          balance_after: newSourceBalance.toString(),
        },
        {
          transaction_id: txn.id,
          wallet_id: destWallet.id,
          direction: 'CREDIT',
          amount: amount.toString(),
          balance_after: newDestBalance.toString(),
        },
      ])
      .execute();

    assertTransition('PENDING', 'COMPLETED');
    const completedTxn = await trx
      .updateTable('transactions')
      .set({ status: 'COMPLETED', completed_at: now })
      .where('id', '=', txn.id)
      .returningAll()
      .executeTakeFirstOrThrow();

    await trx
      .insertInto('audit_logs')
      .values({
        entity_type: 'TRANSACTION',
        entity_id: completedTxn.id,
        action: 'WITHDRAWAL_COMPLETED',
        actor_id: sourceWallet.user_id,
        metadata: {
          idempotencyKey: input.idempotencyKey,
          amountPaise: amount.toString(),
          walletId: sourceWallet.id,
        },
      })
      .execute();

    return { replayed: false, transaction: completedTxn };
  });
}

export async function transferFunds(input: TransferInput) {
  const amount = BigInt(input.amountPaise);
  if (amount <= BigInt(0)) {
    throw new Error('INVALID_AMOUNT');
  }
  if (input.fromWalletId === input.toWalletId) {
    throw new Error('SELF_TRANSFER_NOT_ALLOWED');
  }

  // 0. Check idempotency BEFORE calling Redis so retries don't inflate velocity counters
  const existingBefore = await db
    .selectFrom('transactions')
    .selectAll()
    .where('idempotency_key', '=', input.idempotencyKey)
    .executeTakeFirst();

  if (existingBefore) {
    return { replayed: true, transaction: existingBefore, risk: null };
  }

  // 1. Measure velocity in Redis and compute deterministic risk score
  //    (Outside the DB transaction so we never hold row locks during Redis I/O)
  const velocity = await recordAndMeasureVelocity(
    input.fromWalletId,
    input.toWalletId,
    amount
  );
  const risk = evaluateRisk(amount, velocity);

  const result = await db.transaction().execute(async (trx) => {
    // 2. Re-check idempotency inside the DB transaction (race-condition safety)
    const existing = await trx
      .selectFrom('transactions')
      .selectAll()
      .where('idempotency_key', '=', input.idempotencyKey)
      .executeTakeFirst();

    if (existing) {
      return { replayed: true, transaction: existing, risk: null };
    }

    // 3. Lock BOTH wallets in sorted UUID order to prevent deadlocks
    const [firstId, secondId] = [input.fromWalletId, input.toWalletId].sort();

    const lockedWallets = await trx
      .selectFrom('wallets')
      .selectAll()
      .where('id', 'in', [firstId, secondId])
      .orderBy('id', 'asc')
      .forUpdate()
      .execute();

    const sender = lockedWallets.find((w) => w.id === input.fromWalletId);
    const receiver = lockedWallets.find((w) => w.id === input.toWalletId);

    if (!sender || !receiver) {
      throw new Error('WALLET_NOT_FOUND');
    }
    if (sender.status !== 'ACTIVE' || receiver.status !== 'ACTIVE') {
      throw new Error('WALLET_FROZEN');
    }
    if (sender.currency !== receiver.currency) {
      throw new Error('CURRENCY_MISMATCH');
    }

    // 4. Balance check (exact BigInt math)
    const senderBalance = BigInt(sender.balance);
    if (senderBalance < amount) {
      throw new Error('INSUFFICIENT_FUNDS');
    }

    const now = new Date();

    // 5. Create PENDING transaction record
    const txn = await trx
      .insertInto('transactions')
      .values({
        idempotency_key: input.idempotencyKey,
        type: 'TRANSFER',
        status: 'PENDING',
        amount: amount.toString(),
        currency: sender.currency,
        source_wallet_id: sender.id,
        destination_wallet_id: receiver.id,
        reference_transaction_id: null,
        failure_reason: null,
        completed_at: null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    // 6. Persist the risk assessment for auditability
    const assessment = await trx
      .insertInto('risk_assessments')
      .values({
        transaction_id: txn.id,
        score: risk.score,
        decision: risk.decision,
        signals: risk.signals,
        llm_explanation: null,
        model_version: 'rules-v1',
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    // 7a. If BLOCK -> transition PENDING -> FAILED (no money moves)
    if (risk.decision === 'BLOCK') {
      assertTransition('PENDING', 'FAILED');
      const blockedTxn = await trx
        .updateTable('transactions')
        .set({
          status: 'FAILED',
          failure_reason: 'BLOCKED_BY_RISK_ENGINE',
        })
        .where('id', '=', txn.id)
        .returningAll()
        .executeTakeFirstOrThrow();

      await trx
        .insertInto('audit_logs')
        .values({
          entity_type: 'TRANSACTION',
          entity_id: blockedTxn.id,
          action: 'TRANSFER_BLOCKED',
          actor_id: sender.user_id,
          metadata: {
            idempotencyKey: input.idempotencyKey,
            amountPaise: amount.toString(),
            fromWalletId: sender.id,
            toWalletId: receiver.id,
            riskScore: risk.score,
          },
        })
        .execute();

      return { replayed: false, transaction: blockedTxn, risk: assessment };
    }

    // 7b. If HOLD_FOR_REVIEW -> pause & enqueue for manual ops review (no money moves)
    if (risk.decision === 'HOLD_FOR_REVIEW') {
      assertTransition('PENDING', 'HOLD_FOR_REVIEW');
      const heldTxn = await trx
        .updateTable('transactions')
        .set({ status: 'HOLD_FOR_REVIEW' })
        .where('id', '=', txn.id)
        .returningAll()
        .executeTakeFirstOrThrow();

      await trx
        .insertInto('review_queue')
        .values({
          transaction_id: txn.id,
          risk_assessment_id: assessment.id,
          status: 'OPEN',
        })
        .execute();

      await trx
        .insertInto('audit_logs')
        .values({
          entity_type: 'TRANSACTION',
          entity_id: heldTxn.id,
          action: 'TRANSFER_HELD_FOR_REVIEW',
          actor_id: sender.user_id,
          metadata: {
            idempotencyKey: input.idempotencyKey,
            amountPaise: amount.toString(),
            fromWalletId: sender.id,
            toWalletId: receiver.id,
            riskScore: risk.score,
          },
        })
        .execute();

      return { replayed: false, transaction: heldTxn, risk: assessment };
    }

    // 7c. If ALLOW -> update balances & write balanced double-entry ledger rows
    const newSenderBalance = senderBalance - amount;
    const newReceiverBalance = BigInt(receiver.balance) + amount;

    await trx
      .updateTable('wallets')
      .set({ balance: newSenderBalance.toString(), updated_at: now })
      .where('id', '=', sender.id)
      .execute();

    await trx
      .updateTable('wallets')
      .set({ balance: newReceiverBalance.toString(), updated_at: now })
      .where('id', '=', receiver.id)
      .execute();

    await trx
      .insertInto('ledger_entries')
      .values([
        {
          transaction_id: txn.id,
          wallet_id: sender.id,
          direction: 'DEBIT',
          amount: amount.toString(),
          balance_after: newSenderBalance.toString(),
        },
        {
          transaction_id: txn.id,
          wallet_id: receiver.id,
          direction: 'CREDIT',
          amount: amount.toString(),
          balance_after: newReceiverBalance.toString(),
        },
      ])
      .execute();

    assertTransition('PENDING', 'COMPLETED');
    const completedTxn = await trx
      .updateTable('transactions')
      .set({ status: 'COMPLETED', completed_at: now })
      .where('id', '=', txn.id)
      .returningAll()
      .executeTakeFirstOrThrow();

    await trx
      .insertInto('audit_logs')
      .values({
        entity_type: 'TRANSACTION',
        entity_id: completedTxn.id,
        action: 'TRANSFER_COMPLETED',
        actor_id: sender.user_id,
        metadata: {
          idempotencyKey: input.idempotencyKey,
          amountPaise: amount.toString(),
          fromWalletId: sender.id,
          toWalletId: receiver.id,
          riskScore: risk.score,
        },
      })
      .execute();

    return { replayed: false, transaction: completedTxn, risk: assessment };
  });

  // Enqueue AI explanation AFTER commit so the worker can read the committed row
  if (result.risk && result.transaction.status === 'HOLD_FOR_REVIEW') {
    enqueueRiskExplanation({
      assessmentId: result.risk.id,
      transactionId: result.transaction.id,
      amountPaise: result.transaction.amount,
      score: result.risk.score,
      decision: result.risk.decision,
      signals: risk.signals,
    }).catch((err) => {
      console.error('Failed to enqueue risk explanation job:', err);
    });
  }

  return result;
}
