import 'dotenv/config';
import crypto from 'node:crypto';

const URL = 'http://localhost:3000/api/v1/webhooks/provider';
const SECRET = process.env.WEBHOOK_SECRET;

if (!SECRET) {
  console.error('Missing WEBHOOK_SECRET in .env');
  process.exit(1);
}

const payload = JSON.stringify({
  eventId: `evt_${crypto.randomUUID().slice(0, 8)}`,
  eventType: 'TRANSFER_SETTLED',
  idempotencyKey: 'tx-ai-11f27116',
  amountPaise: '6000000',
  currency: 'INR',
  occurredAt: new Date().toISOString(),
});

const validSig = crypto.createHmac('sha256', SECRET).update(payload, 'utf8').digest('hex');

async function send(label, sig) {
  const res = await fetch(URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-signature': sig,
    },
    body: payload,
  });
  const body = await res.json();
  console.log(`[${label}] HTTP ${res.status}:`, body);
}

await send('1. VALID WEBHOOK', validSig);
await send('2. DUPLICATE REPLAY', validSig);
await send('3. BAD SIGNATURE', 'deadbeef00000000');