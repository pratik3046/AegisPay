const BASE_URL = 'http://localhost:3000/api/v1/withdrawals';
const WALLET_ID = process.argv[2];

if (!WALLET_ID) {
  console.error('Usage: node scripts/test-concurrency.mjs <WALLET_ID>');
  process.exit(1);
}

async function sendWithdrawal(idempotencyKey, amountPaise) {
  const start = Date.now();
  const res = await fetch(BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idempotencyKey,
      walletId: WALLET_ID,
      amountPaise,
    }),
  });

  const body = await res.json();
  return {
    status: res.status,
    replayed: body.replayed ?? false,
    message: body.message ?? body.error ?? 'Unknown',
    ms: Date.now() - start,
    idempotencyKey,
  };
}

function printSummary(title, results) {
  console.log(`\n=== ${title} ===`);
  const counts = {};

  for (const r of results) {
    const key = `HTTP ${r.status}${r.replayed ? ' (replayed)' : ''}`;
    counts[key] = (counts[key] ?? 0) + 1;
    console.log(`  [${r.ms}ms] ${r.idempotencyKey} -> ${r.status}: ${r.message}`);
  }

  console.log('Summary:', counts);
}

async function runTests() {
  const runId = Date.now();

  // TEST 1: 10 DIFFERENT keys, ₹100.00 (10000 paise) each
  // If Alice has ₹300.00 (30000 paise), ONLY 3 should succeed (201) and 7 must fail (422)
  const lockingRequests = Array.from({ length: 10 }, (_, i) =>
    sendWithdrawal(`lock-test-${runId}-${i + 1}`, '10000')
  );
  const lockingResults = await Promise.all(lockingRequests);
  printSummary('TEST 1: Row Locking (10 distinct keys x ₹100)', lockingResults);

  // TEST 2: 10 IDENTICAL keys, ₹50.00 (5000 paise) each
  // Only 1 should debit the wallet (201); the rest should replay (200) or be blocked by UNIQUE constraint
  const sharedKey = `idem-test-${runId}`;
  const idempotencyRequests = Array.from({ length: 10 }, () =>
    sendWithdrawal(sharedKey, '5000')
  );
  const idempotencyResults = await Promise.all(idempotencyRequests);
  printSummary('TEST 2: Idempotency (10 identical keys x ₹50)', idempotencyResults);
}

runTests().catch((err) => {
  console.error('Test script failed:', err);
  process.exit(1);
});
