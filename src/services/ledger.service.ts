import { db } from '@/db';
import { assertTransition } from '@/lib/state-machine';

export interface MoneyOperationResult {
    replayed: boolean;
    transaction: {
        id: string;
        idempotency_key: string;
        type: string;
        status: string;
        amount: string;
        currency: string;
        source_wallet_id: string;
        destination_wallet_id: string;
        failure_reason: string | null;
        created_at: Date;
        completed_at: Date | null;
    };
}


export async function depositFunds(input: {
    idempotencyKey: string;
    walletId: string;
    amountPaise: string;
    currency?: string;
}): Promise<MoneyOperationResult> {
    const amount = BigInt(input.amountPaise);
    if (amount <= BigInt(0)) {
        throw new Error('INVALID_AMOUNT');
    }

    return await db.transaction().execute(async (trx) => {
        // 1. Idempotency check: return existing transaction if this key was already processed
        const existing = await trx
            .selectFrom('transactions')
            .selectAll()
            .where('idempotency_key', '=', input.idempotencyKey)
            .executeTakeFirst();

        if (existing) {
            return { replayed: true, transaction: existing };
        }

        // 2. Find the system liquidity pool ID for incoming deposits
        const systemWalletRef = await trx
            .selectFrom('wallets')
            .select(['id'])
            .where('system_code', '=', 'SYSTEM_LIQUIDITY_IN')
            .executeTakeFirstOrThrow();

        // 3. Lock BOTH wallets in sorted UUID order to prevent deadlocks
        const walletIdsToLock = [systemWalletRef.id, input.walletId].sort();
        const lockedWallets = await trx
            .selectFrom('wallets')
            .selectAll()
            .where('id', 'in', walletIdsToLock)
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

        // 4. Create the transaction record (intent + COMPLETED state)
        const now = new Date();
        const transaction = await trx
            .insertInto('transactions')
            .values({
                idempotency_key: input.idempotencyKey,
                type: 'DEPOSIT',
                status: 'COMPLETED',
                amount: amount.toString(),
                currency,
                source_wallet_id: sourceWallet.id,
                destination_wallet_id: destWallet.id,
                reference_transaction_id: null,
                failure_reason: null,
                completed_at: now,
            })
            .returningAll()
            .executeTakeFirstOrThrow();

        // 5. Calculate new balances using exact BigInt integer math
        const newSourceBalance = BigInt(sourceWallet.balance) - amount;
        const newDestBalance = BigInt(destWallet.balance) + amount;

        // 6. Update both wallet cached balances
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

        // 7. Write double-entry ledger rows (DEBIT source, CREDIT destination)
        await trx
            .insertInto('ledger_entries')
            .values([
                {
                    transaction_id: transaction.id,
                    wallet_id: sourceWallet.id,
                    direction: 'DEBIT',
                    amount: amount.toString(),
                    balance_after: newSourceBalance.toString(),
                },
                {
                    transaction_id: transaction.id,
                    wallet_id: destWallet.id,
                    direction: 'CREDIT',
                    amount: amount.toString(),
                    balance_after: newDestBalance.toString(),
                },
            ])
            .execute();

        // 8. Append immutable audit log
        await trx
            .insertInto('audit_logs')
            .values({
                entity_type: 'TRANSACTION',
                entity_id: transaction.id,
                action: 'DEPOSIT_COMPLETED',
                actor_id: destWallet.user_id,
                metadata: {
                    idempotencyKey: input.idempotencyKey,
                    amountPaise: amount.toString(),
                    walletId: destWallet.id,
                },
            })
            .execute();

        return { replayed: false, transaction };
    });
}



export async function withdrawFunds(input: {
  idempotencyKey: string;
  walletId: string;
  amountPaise: string;
  currency?: string;
}): Promise<MoneyOperationResult> {
  const amount = BigInt(input.amountPaise);
  if (amount <= BigInt(0)) {
    throw new Error('INVALID_AMOUNT');
  }

  return await db.transaction().execute(async (trx) => {
    // 1. Idempotency check
    const existing = await trx
      .selectFrom('transactions')
      .selectAll()
      .where('idempotency_key', '=', input.idempotencyKey)
      .executeTakeFirst();

    if (existing) {
      return { replayed: true, transaction: existing };
    }

    // 2. Find the system liquidity pool ID for outgoing withdrawals
    const systemWalletRef = await trx
      .selectFrom('wallets')
      .select(['id'])
      .where('system_code', '=', 'SYSTEM_LIQUIDITY_OUT')
      .executeTakeFirstOrThrow();

    // 3. Lock BOTH wallets in sorted UUID order
    const walletIdsToLock = [input.walletId, systemWalletRef.id].sort();
    const lockedWallets = await trx
      .selectFrom('wallets')
      .selectAll()
      .where('id', 'in', walletIdsToLock)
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

    // 4. Balance check happens INSIDE the lock so two concurrent withdrawals cannot overdraw
    const currentSourceBalance = BigInt(sourceWallet.balance);
    if (currentSourceBalance < amount) {
      throw new Error('INSUFFICIENT_FUNDS');
    }

    const currency = input.currency ?? sourceWallet.currency;
    const now = new Date();

    const transaction = await trx
      .insertInto('transactions')
      .values({
        idempotency_key: input.idempotencyKey,
        type: 'WITHDRAWAL',
        status: 'COMPLETED',
        amount: amount.toString(),
        currency,
        source_wallet_id: sourceWallet.id,
        destination_wallet_id: destWallet.id,
        reference_transaction_id: null,
        failure_reason: null,
        completed_at: now,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    const newSourceBalance = currentSourceBalance - amount;
    const newDestBalance = BigInt(destWallet.balance) + amount;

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
          transaction_id: transaction.id,
          wallet_id: sourceWallet.id,
          direction: 'DEBIT',
          amount: amount.toString(),
          balance_after: newSourceBalance.toString(),
        },
        {
          transaction_id: transaction.id,
          wallet_id: destWallet.id,
          direction: 'CREDIT',
          amount: amount.toString(),
          balance_after: newDestBalance.toString(),
        },
      ])
      .execute();

    await trx
      .insertInto('audit_logs')
      .values({
        entity_type: 'TRANSACTION',
        entity_id: transaction.id,
        action: 'WITHDRAWAL_COMPLETED',
        actor_id: sourceWallet.user_id,
        metadata: {
          idempotencyKey: input.idempotencyKey,
          amountPaise: amount.toString(),
          walletId: sourceWallet.id,
        },
      })
      .execute();

    return { replayed: false, transaction };
  });
}

export interface TransferInput {
  idempotencyKey: string;
  fromWalletId: string;
  toWalletId: string;
  amountPaise: string;
}

export async function transferFunds(input: TransferInput): Promise<MoneyOperationResult> {
  const amount = BigInt(input.amountPaise);
  if (amount <= BigInt(0)) {
    throw new Error('INVALID_AMOUNT');
  }
  if (input.fromWalletId === input.toWalletId) {
    throw new Error('SELF_TRANSFER_NOT_ALLOWED');
  }

  return await db.transaction().execute(async (trx) => {
    // 1. Idempotency check
    const existing = await trx
      .selectFrom('transactions')
      .selectAll()
      .where('idempotency_key', '=', input.idempotencyKey)
      .executeTakeFirst();

    if (existing) {
      return { replayed: true, transaction: existing };
    }

    // 2. Lock BOTH wallets in sorted UUID order to prevent deadlocks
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

    // 3. Balance check (exact BigInt math)
    const senderBalance = BigInt(sender.balance);
    if (senderBalance < amount) {
      throw new Error('INSUFFICIENT_FUNDS');
    }

    const now = new Date();
    const newSenderBalance = senderBalance - amount;
    const newReceiverBalance = BigInt(receiver.balance) + amount;

    // 4. Create PENDING transaction record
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

    // 5. Update both wallet balances atomically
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

    // 6. Write balanced double-entry ledger rows (DEBIT sender, CREDIT receiver)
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

    // 7. Validate & transition status PENDING -> COMPLETED
    assertTransition('PENDING', 'COMPLETED');

    const completedTxn = await trx
      .updateTable('transactions')
      .set({ status: 'COMPLETED', completed_at: now })
      .where('id', '=', txn.id)
      .returningAll()
      .executeTakeFirstOrThrow();

    // 8. Append immutable audit log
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
        },
      })
      .execute();

    return { replayed: false, transaction: completedTxn };
  });
}