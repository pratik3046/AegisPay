import { NextResponse } from 'next/server';
import { z } from 'zod';
import { depositFunds } from '@/services/ledger.service';

const depositSchema = z.object({
  idempotencyKey: z.string().min(8, 'idempotencyKey must be at least 8 characters'),
  walletId: z.string().uuid('walletId must be a valid UUID'),
  amountPaise: z.string().regex(/^\d+$/, 'amountPaise must be a positive integer string'),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = depositSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await depositFunds(parsed.data);

    return NextResponse.json(
      {
        message: result.replayed ? 'Deposit already processed (idempotent replay)' : 'Deposit completed',
        replayed: result.replayed,
        data: result.transaction,
      },
      { status: result.replayed ? 200 : 201 }
    );
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'INVALID_AMOUNT') {
      return NextResponse.json({ error: 'Amount must be greater than zero' }, { status: 400 });
    }
    if (msg === 'WALLET_NOT_FOUND') {
      return NextResponse.json({ error: 'Wallet not found' }, { status: 404 });
    }
    if (msg === 'WALLET_FROZEN') {
      return NextResponse.json({ error: 'Wallet is frozen' }, { status: 403 });
    }
    console.error('Deposit failed:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}