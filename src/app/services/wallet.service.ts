import { db } from '@/db';

export async function createUserWithWallet(input: {
  email: string;
  fullName: string;
  currency?: string;
}) {
  const currency = input.currency ?? 'INR';

  return await db.transaction().execute(async (trx) => {
    const user = await trx
      .insertInto('users')
      .values({
        email: input.email,
        full_name: input.fullName,
        role: 'USER',
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    const wallet = await trx
      .insertInto('wallets')
      .values({
        user_id: user.id,
        account_type: 'USER',
        system_code: null,
        currency,
        balance: '0',
        status: 'ACTIVE',
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    await trx
      .insertInto('audit_logs')
      .values({
        entity_type: 'WALLET',
        entity_id: wallet.id,
        action: 'WALLET_CREATED',
        actor_id: user.id,
        metadata: {
          email: user.email,
          currency,
        },
      })
      .execute();

    return { user, wallet };
  });
}

export async function getWalletById(walletId: string) {
  return await db
    .selectFrom('wallets')
    .selectAll()
    .where('id', '=', walletId)
    .executeTakeFirst();
}