import { db } from '@/db';
import { assertTransition } from '@/lib/state-machine';

export interface ReverseTransactionInput {
  originalTransactionId: string;
  idempotencyKey: string;
  reason?: string;
  initiatedBy?: string;
}

export class ReversalError extends Error {
  constructor(
    public code:
      | 'TRANSACTION_NOT_FOUND'
      | 'NOT_REVERSIBLE'
      | 'ALREADY_REVERSED'
      | 'MISSING_WALLETS'
      | 'INSUFFICIENT_FUNDS_FOR_REVERSAL',
    message: string,
    public status: number
  ) {
    super(message);
  }
}

export async function reverseTransaction(input: ReverseTransactionInput) {
  return db.transaction().execute(async (trx) => {
    // 1. Idempotency check on the reversal request itself
    const existingReversal = await trx
      .selectFrom('transactions')
      .selectAll()
      .where('idempotency_key', '=', input.idempotencyKey)
      .executeTakeFirst();

    if (existingReversal) {
      return { replayed: true, data: existingReversal };
    }

    // 2. Lock the original transaction row so concurrent refunds serialize safely
    const original = await trx
      .selectFrom('transactions')
      .selectAll()
      .where('id', '=', input.originalTransactionId)
      .forUpdate()
      .executeTakeFirst();

    if (!original) {
      throw new ReversalError(
        'TRANSACTION_NOT_FOUND',
        'Original transaction not found',
        404
      );
    }

    if (original.status === 'REVERSED') {
      throw new ReversalError(
        'ALREADY_REVERSED',
        'Transaction has already been reversed',
        409
      );
    }

    if (original.type !== 'TRANSFER' || original.status !== 'COMPLETED') {
      throw new ReversalError(
        'NOT_REVERSIBLE',
        `Only COMPLETED TRANSFER transactions can be reversed (current: ${original.type} / ${original.status})`,
        409
      );
    }

    if (!original.source_wallet_id || !original.destination_wallet_id) {
      throw new ReversalError(
        'MISSING_WALLETS',
        'Original transaction is missing source or destination wallet IDs',
        400
      );
    }

    assertTransition('COMPLETED', 'REVERSED');

    const senderWalletId = original.source_wallet_id; // Gets refunded (CREDIT)
    const recipientWalletId = original.destination_wallet_id; // Gives back funds (DEBIT)
    const amount = BigInt(original.amount);

    // 3. Lock both wallets in deterministic sorted ID order to prevent deadlocks
    const [firstId, secondId] = [senderWalletId, recipientWalletId].sort();
    const lockedWallets = await trx
      .selectFrom('wallets')
      .selectAll()
      .where('id', 'in', [firstId, secondId])
      .orderBy('id', 'asc')
      .forUpdate()
      .execute();

    const senderWallet = lockedWallets.find((w) => w.id === senderWalletId);
    const recipientWallet = lockedWallets.find((w) => w.id === recipientWalletId);

    if (!senderWallet || !recipientWallet) {
      throw new ReversalError(
        'MISSING_WALLETS',
        'One or both wallets no longer exist',
        404
      );
    }

    const recipientBalance = BigInt(recipientWallet.balance);
    const senderBalance = BigInt(senderWallet.balance);

    // 4. Verify the original recipient still has enough balance to return the money
    if (recipientBalance < amount) {
      throw new ReversalError(
        'INSUFFICIENT_FUNDS_FOR_REVERSAL',
        'Recipient wallet has insufficient funds to reverse this transfer',
        409
      );
    }

    const newRecipientBalance = recipientBalance - amount;
    const newSenderBalance = senderBalance + amount;
    const now = new Date();

    // 5. Create the new immutable REVERSAL transaction linked to the original
    const reversalTxn = await trx
      .insertInto('transactions')
      .values({
        idempotency_key: input.idempotencyKey,
        type: 'REVERSAL',
        status: 'COMPLETED',
        amount: original.amount,
        currency: original.currency,
        source_wallet_id: recipientWalletId,
        destination_wallet_id: senderWalletId,
        reference_transaction_id: original.id,
        initiated_by: input.initiatedBy ?? null,
        failure_reason: input.reason ?? null,
        completed_at: now,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    // 6. Write compensating double-entry rows (DEBIT recipient, CREDIT original sender)
    await trx
      .insertInto('ledger_entries')
      .values([
        {
          transaction_id: reversalTxn.id,
          wallet_id: recipientWalletId,
          direction: 'DEBIT',
          amount: original.amount,
          balance_after: newRecipientBalance.toString(),
        },
        {
          transaction_id: reversalTxn.id,
          wallet_id: senderWalletId,
          direction: 'CREDIT',
          amount: original.amount,
          balance_after: newSenderBalance.toString(),
        },
      ])
      .execute();

    // 7. Update both wallet balances
    await trx
      .updateTable('wallets')
      .set({ balance: newRecipientBalance.toString(), updated_at: now })
      .where('id', '=', recipientWalletId)
      .execute();

    await trx
      .updateTable('wallets')
      .set({ balance: newSenderBalance.toString(), updated_at: now })
      .where('id', '=', senderWalletId)
      .execute();

    // 8. Mark original transaction as REVERSED
    await trx
      .updateTable('transactions')
      .set({ status: 'REVERSED' })
      .where('id', '=', original.id)
      .execute();

    return { replayed: false, data: reversalTxn };
  });
}