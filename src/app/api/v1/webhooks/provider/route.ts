import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/db';

const webhookPayloadSchema = z.object({
  eventId: z.string().min(1),
  eventType: z.enum(['TRANSFER_SETTLED', 'TRANSFER_FAILED', 'DEPOSIT_SETTLED']),
  idempotencyKey: z.string().min(1),
  amountPaise: z.string().regex(/^\d+$/),
  currency: z.string().default('INR'),
  occurredAt: z.string().datetime(),
});

function verifySignature(rawBody: string, signatureHeader: string | null, secret: string): boolean {
  if (!signatureHeader) return false;

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(rawBody, 'utf8')
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const receivedBuf = Buffer.from(signatureHeader.trim(), 'utf8');

  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export async function POST(request: Request) {
  const secret = process.env.WEBHOOK_SECRET;
  if (!secret) {
    console.error('WEBHOOK_SECRET is not configured');
    return NextResponse.json({ error: 'Webhook secret not configured' }, { status: 500 });
  }

  // 1. Read RAW text body (never re-stringify parsed JSON before hashing)
  const rawBody = await request.text();
  const signature = request.headers.get('x-webhook-signature');

  // 2. Verify HMAC-SHA256 signature
  if (!verifySignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
  }

  // 3. Validate JSON payload shape
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = webhookPayloadSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const event = parsed.data;
  const provider = request.headers.get('x-webhook-provider') ?? 'mock-provider';

  try {
    // 4. Deduplicate using (provider, event_id) UNIQUE constraint
    const existing = await db
      .selectFrom('webhook_events')
      .select(['id', 'status'])
      .where('provider', '=', provider)
      .where('event_id', '=', event.eventId)
      .executeTakeFirst();

    if (existing) {
      // Always return 200 OK on duplicates so the provider stops retrying
      return NextResponse.json(
        { message: 'Duplicate event ignored', replayed: true, eventId: event.eventId },
        { status: 200 }
      );
    }

    await db
      .insertInto('webhook_events')
      .values({
        provider,
        event_id: event.eventId,
        event_type: event.eventType,
        signature_valid: true,
        payload: event,
        status: 'PROCESSED',
        error_message: null,
        processed_at: new Date(),
      })
      .execute();

    return NextResponse.json(
      { message: 'Webhook processed', replayed: false, eventId: event.eventId },
      { status: 200 }
    );
  } catch (error: unknown) {
    const pgCode =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code: unknown }).code)
        : '';

    // Race-condition safety: if two identical webhooks hit at the exact same ms
    if (pgCode === '23505') {
      return NextResponse.json(
        { message: 'Duplicate event ignored', replayed: true, eventId: event.eventId },
        { status: 200 }
      );
    }

    console.error('Webhook processing failed:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}