import { NextResponse } from 'next/server';
import { z } from 'zod';
import { decideReview } from '@/services/review.service';
import { requireRole } from '@/lib/auth';

const decideSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT']),
  fromWalletId: z.string().uuid().optional(),
  toWalletId: z.string().uuid().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireRole(['ADMIN']);
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = decideSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await decideReview({
      reviewId: id,
      ...parsed.data,
      decidedBy: session.userId,
    });

    return NextResponse.json(
      {
        message:
          parsed.data.action === 'APPROVE'
            ? 'Transfer approved and executed'
            : 'Transfer rejected (no funds moved)',
        data: result,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : '';

    if (msg === 'REVIEW_NOT_FOUND' || msg === 'WALLET_NOT_FOUND') {
      return NextResponse.json({ error: msg }, { status: 404 });
    }
    if (msg === 'REVIEW_ALREADY_RESOLVED' || msg.startsWith('INVALID_STATE_TRANSITION')) {
      return NextResponse.json({ error: msg }, { status: 409 });
    }
    if (msg === 'WALLETS_REQUIRED_FOR_APPROVAL' || msg === 'SELF_TRANSFER_NOT_ALLOWED') {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    if (msg === 'WALLET_FROZEN') {
      return NextResponse.json({ error: msg }, { status: 403 });
    }
    if (msg === 'INSUFFICIENT_FUNDS') {
      return NextResponse.json({ error: msg }, { status: 422 });
    }

    console.error('Review decision failed:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
