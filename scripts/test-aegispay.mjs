import 'dotenv/config';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';

const BASE = 'http://localhost:3000';
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;

let sessionCookie = '';

test('1. Protected ops endpoint rejects unauthenticated request (401)', async () => {
  const res = await fetch(`${BASE}/api/v1/reviews`);
  assert.equal(res.status, 401);
});

test('2. Admin login succeeds and returns session cookie', async () => {
  const res = await fetch(`${BASE}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@aegispay.local',
      password: process.env.ADMIN_TEST_PASSWORD || 'Admin@1234',
    }),
  });
  assert.equal(res.status, 200);
  const setCookie = res.headers.get('set-cookie') || '';
  sessionCookie = setCookie.split(';')[0];
  assert.ok(sessionCookie.startsWith('aegispay_session='), 'Missing session cookie');
});

test('3. Webhook rejects bad signature (401) and deduplicates replay (200)', async () => {
  assert.ok(WEBHOOK_SECRET, 'WEBHOOK_SECRET must be set in .env');

  const payload = JSON.stringify({
    eventId: `evt_test_${crypto.randomUUID().slice(0, 8)}`,
    eventType: 'TRANSFER_SETTLED',
    idempotencyKey: 'tx-test-webhook',
    amountPaise: '10000',
    currency: 'INR',
    occurredAt: new Date().toISOString(),
  });

  const validSig = crypto.createHmac('sha256', WEBHOOK_SECRET).update(payload, 'utf8').digest('hex');

  const badRes = await fetch(`${BASE}/api/v1/webhooks/provider`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-webhook-signature': 'invalid_sig' },
    body: payload,
  });
  assert.equal(badRes.status, 401);

  const firstRes = await fetch(`${BASE}/api/v1/webhooks/provider`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-webhook-signature': validSig },
    body: payload,
  });
  assert.equal(firstRes.status, 200);
  const firstBody = await firstRes.json();
  assert.equal(firstBody.replayed, false);

  const replayRes = await fetch(`${BASE}/api/v1/webhooks/provider`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-webhook-signature': validSig },
    body: payload,
  });
  assert.equal(replayRes.status, 200);
  const replayBody = await replayRes.json();
  assert.equal(replayBody.replayed, true);
});

test('4. Dashboard API works with valid admin session', async () => {
  const res = await fetch(`${BASE}/api/v1/dashboard`, {
    headers: { Cookie: sessionCookie },
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(Array.isArray(data.wallets));
  assert.ok(Array.isArray(data.transactions));
});

test('5. Double reversal is rejected with 409 ALREADY_REVERSED', async () => {
  const dashRes = await fetch(`${BASE}/api/v1/dashboard`, {
    headers: { Cookie: sessionCookie },
  });
  const dash = await dashRes.json();
  const alreadyReversed = dash.transactions.find((t) => t.status === 'REVERSED');

  if (!alreadyReversed) {
    console.log('Skipping double-reversal check (no REVERSED tx in DB yet).');
    return;
  }

  const res = await fetch(`${BASE}/api/v1/transactions/${alreadyReversed.id}/reverse`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
    body: JSON.stringify({ idempotencyKey: `rev-test-${Date.now()}` }),
  });
  assert.equal(res.status, 409);
  const body = await res.json();
  assert.equal(body.code, 'ALREADY_REVERSED');
});

test('6. Logout immediately revokes session in Redis (401 on /auth/me)', async () => {
  const logoutRes = await fetch(`${BASE}/api/v1/auth/logout`, {
    method: 'POST',
    headers: { Cookie: sessionCookie },
  });
  assert.equal(logoutRes.status, 200);

  const meRes = await fetch(`${BASE}/api/v1/auth/me`, {
    headers: { Cookie: sessionCookie },
  });
  assert.equal(meRes.status, 401);
});