import { db } from '@/db';
import { assertTransition } from '@/lib/state-machine';

export interface DecideReviewInput {
  reviewId: string;
  action: 'APPROVE' | 'REJECT';
  fromWalletId?: string;
  toWalletId?: string;
  decidedBy?: string;
}

export async function listOpenReviews() {
  return db
    .selectFrom('review_queue as q')
    .innerJoin('transactions as t', 't.id', 'q.transaction_id')
    .innerJoin('risk_assessments as r', 'r.id', 'q.risk_assessment_id')
    .select([
      'q.id as review_id',
      'q.status as queue_status',
      't.id as transaction_id',
      't.idempotency_key',
      't.amount',
      't.currency',
      't.status as transaction_status',
      'r.score',
      'r.decision',
      'r.signals',
      'r.llm_explanation',
      'r.model_version',
    ])
    .where('q.status', '=', 'OPEN')
    .execute();
}

export async function decideReview(input: DecideReviewInput) {
  return db.transaction().execute(async (trx) => {
    // 1. Lock the review queue row so two reviewers can't decide it simultaneously
    const review = await trx
      .selectFrom('review_queue')
      .selectAll()
      .where('id', '=', input.reviewId)
      .forUpdate()
      .executeTakeFirst();

    if (!review) {
      throw new Error('REVIEW_NOT_FOUND');
    }
    if (review.status !== 'OPEN') {
      throw new Error('REVIEW_ALREADY_RESOLVED');
    }

    // 2. Lock the associated transaction
    const txn = await trx
      .selectFrom('transactions')
      .selectAll()
      .where('id', '=', review.transaction_id)
      .forUpdate()
      .executeTakeFirstOrThrow();

    if (txn.status !== 'HOLD_FOR_REVIEW') {
      throw new Error(`INVALID_STATE_TRANSITION: ${txn.status}`);
    }

    // 3a. REJECT -> transition HOLD_FOR_REVIEW -> FAILED (zero money moves)
    if (input.action === 'REJECT') {
      assertTransition('HOLD_FOR_REVIEW', 'FAILED');

      const failedTxn = await trx
        .updateTable('transactions')
        .set({ status: 'FAILED' })
        .where('id', '=', txn.id)
        .returningAll()
        .executeTakeFirstOrThrow();

      const updatedReview = await trx
        .updateTable('review_queue')
        .set({ status: 'REJECTED', decided_by: input.decidedBy ?? null })
        .where('id', '=', review.id)
        .returningAll()
        .executeTakeFirstOrThrow();

      return { review: updatedReview, transaction: failedTxn };
    }

    // 3b. APPROVE -> lock wallets, run double-entry ledger writes, transition to COMPLETED
    if (!input.fromWalletId || !input.toWalletId) {
      throw new Error('WALLETS_REQUIRED_FOR_APPROVAL');
    }
    if (input.fromWalletId === input.toWalletId) {
      throw new Error('SELF_TRANSFER_NOT_ALLOWED');
    }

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

    const amount = BigInt(txn.amount);
    const senderBalance = BigInt(sender.balance);

    if (senderBalance < amount) {
      throw new Error('INSUFFICIENT_FUNDS');
    }

    const newSenderBalance = (senderBalance - amount).toString();
    const newReceiverBalance = (BigInt(receiver.balance) + amount).toString();

    await trx
      .insertInto('ledger_entries')
      .values([
        {
          transaction_id: txn.id,
          wallet_id: sender.id,
          direction: 'DEBIT',
          amount: amount.toString(),
          balance_after: newSenderBalance,
        },
        {
          transaction_id: txn.id,
          wallet_id: receiver.id,
          direction: 'CREDIT',
          amount: amount.toString(),
          balance_after: newReceiverBalance,
        },
      ])
      .execute();

    await trx
      .updateTable('wallets')
      .set({ balance: newSenderBalance })
      .where('id', '=', sender.id)
      .execute();

    await trx
      .updateTable('wallets')
      .set({ balance: newReceiverBalance })
      .where('id', '=', receiver.id)
      .execute();

    assertTransition('HOLD_FOR_REVIEW', 'COMPLETED');

    const completedTxn = await trx
      .updateTable('transactions')
      .set({ status: 'COMPLETED' })
      .where('id', '=', txn.id)
      .returningAll()
      .executeTakeFirstOrThrow();

    const updatedReview = await trx
      .updateTable('review_queue')
      .set({ status: 'APPROVED', decided_by: input.decidedBy ?? null })
      .where('id', '=', review.id)
      .returningAll()
      .executeTakeFirstOrThrow();

    return { review: updatedReview, transaction: completedTxn };
  });
}