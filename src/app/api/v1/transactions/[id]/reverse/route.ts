import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ReversalError, reverseTransaction } from '@/services/reversal.service';
import { requireRole } from '@/lib/auth';

const reverseSchema = z.object({
  idempotencyKey: z.string().min(1),
  reason: z.string().max(255).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireRole(['ADMIN']);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = reverseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const result = await reverseTransaction({
      originalTransactionId: id,
      idempotencyKey: parsed.data.idempotencyKey,
      reason: parsed.data.reason,
      initiatedBy: session.userId,
    });

    return NextResponse.json(
      {
        message: result.replayed
          ? 'Reversal replayed from idempotency key'
          : 'Transaction reversed successfully',
        replayed: result.replayed,
        data: result.data,
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof ReversalError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }

    console.error('Reversal failed:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}