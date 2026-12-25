import { NextResponse } from 'next/server';
import { z } from 'zod';
import { transferFunds } from '@/services/ledger.service';

const transferSchema = z.object({
  idempotencyKey: z.string().min(8, 'idempotencyKey must be at least 8 characters'),
  fromWalletId: z.string().uuid('fromWalletId must be a valid UUID'),
  toWalletId: z.string().uuid('toWalletId must be a valid UUID'),
  amountPaise: z.string().regex(/^\d+$/, 'amountPaise must be a positive integer string'),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = transferSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await transferFunds(parsed.data);
    const status = result.transaction.status;

    if (result.replayed) {
      return NextResponse.json(
        {
          message: 'Transfer already processed (idempotent replay)',
          replayed: true,
          data: result.transaction,
          risk: result.risk,
        },
        { status: 200 }
      );
    }

    if (status === 'HOLD_FOR_REVIEW') {
      return NextResponse.json(
        {
          message: 'Transfer held for manual risk review',
          replayed: false,
          data: result.transaction,
          risk: result.risk,
        },
        { status: 202 }
      );
    }

    if (status === 'FAILED') {
      return NextResponse.json(
        {
          message: 'Transfer blocked by risk engine',
          replayed: false,
          data: result.transaction,
          risk: result.risk,
        },
        { status: 403 }
      );
    }

    return NextResponse.json(
      {
        message: 'Transfer completed',
        replayed: false,
        data: result.transaction,
        risk: result.risk,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : '';

    if (msg === 'INVALID_AMOUNT' || msg === 'SELF_TRANSFER_NOT_ALLOWED') {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    if (msg === 'WALLET_NOT_FOUND') {
      return NextResponse.json({ error: 'One or both wallets not found' }, { status: 404 });
    }
    if (msg === 'WALLET_FROZEN') {
      return NextResponse.json({ error: 'One or both wallets are frozen' }, { status: 403 });
    }
    if (msg === 'INSUFFICIENT_FUNDS') {
      return NextResponse.json({ error: 'Insufficient balance' }, { status: 422 });
    }
    if (msg.startsWith('INVALID_STATE_TRANSITION')) {
      return NextResponse.json({ error: msg }, { status: 409 });
    }

    console.error('Transfer failed:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}