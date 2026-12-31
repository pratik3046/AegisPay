'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

interface WalletRow {
  wallet_id: string;
  email: string;
  full_name: string;
  balance: string;
}

interface TransactionRow {
  id: string;
  idempotency_key: string;
  type: string;
  status: string;
  amount: string;
  currency: string;
  reference_transaction_id: string | null;
  failure_reason: string | null;
  created_at: string;
}

interface ReconciliationRow {
  id: string;
  run_date: string;
  status: string;
  internal_total_credits: string;
  external_total_amount: string;
  mismatch_count: number;
  created_at: string;
}

interface ReviewItem {
  review_id: string;
  transaction_id: string;
  idempotency_key: string;
  amount: string;
  score: number;
  decision: string;
  signals: {
    triggeredRules?: string[];
  };
  llm_explanation: string | null;
}

function formatInr(paiseStr: string): string {
  const rupees = Number(BigInt(paiseStr)) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(rupees);
}

const STATUS_BADGE: Record<string, string> = {
  COMPLETED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  HOLD_FOR_REVIEW: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  FAILED: 'bg-red-500/15 text-red-300 border-red-500/30',
  REVERSED: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
  MATCHED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  DISCREPANCY: 'bg-red-500/15 text-red-300 border-red-500/30',
};

export default function DashboardPage() {
  const router = useRouter();
  const [wallets, setWallets] = useState<WalletRow[]>([]);
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [reconciliations, setReconciliations] = useState<ReconciliationRow[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [fromWalletId, setFromWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [simAmountInr, setSimAmountInr] = useState('1000');
  const [simResult, setSimResult] = useState<{ status: number; label: string; detail: string } | null>(null);
  const [simBusy, setSimBusy] = useState(false);

  useEffect(() => {
    if (wallets.length >= 2 && !fromWalletId && !toWalletId) {
      setFromWalletId(wallets[0].wallet_id);
      setToWalletId(wallets[1].wallet_id);
    }
  }, [wallets, fromWalletId, toWalletId]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, revRes] = await Promise.all([
        fetch('/api/v1/dashboard'),
        fetch('/api/v1/reviews'),
      ]);

      if (dashRes.status === 401 || revRes.status === 401) {
        router.push('/login');
        return;
      }

      if (dashRes.ok) {
        const dashData = await dashRes.json();
        setWallets(dashData.wallets ?? []);
        setTransactions(dashData.transactions ?? []);
        setReconciliations(dashData.reconciliations ?? []);
      }

      if (revRes.ok) {
        const revData = await revRes.json();
        setReviews(revData.data ?? []);
      }
    } catch {
      setActionMsg('Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleDecision(reviewId: string, action: 'APPROVE' | 'REJECT') {
    setBusyId(reviewId);
    setActionMsg('');
    try {
      const res = await fetch(`/api/v1/reviews/${reviewId}/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      setActionMsg(res.ok ? `Review ${action}D successfully.` : data.error || 'Action failed.');
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  async function handleReverse(txId: string) {
    setBusyId(txId);
    setActionMsg('');
    try {
      const key = `rev-ui-${Date.now()}`;
      const res = await fetch(`/api/v1/transactions/${txId}/reverse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idempotencyKey: key, reason: 'Reversed via Ops Dashboard' }),
      });
      const data = await res.json();
      setActionMsg(res.ok ? 'Transaction reversed cleanly.' : data.error || 'Reversal failed.');
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  async function handleSimulateTransfer(e: React.FormEvent) {
    e.preventDefault();
    setSimBusy(true);
    setSimResult(null);

    try {
      const amountNum = Number(simAmountInr);
      if (!Number.isFinite(amountNum) || amountNum <= 0) {
        setSimResult({ status: 400, label: 'INVALID_AMOUNT', detail: 'Enter a positive INR amount.' });
        return;
      }

      const amountPaise = String(Math.round(amountNum * 100));
      const idempotencyKey = `sim-${Date.now()}`;

      const res = await fetch('/api/v1/transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey,
          fromWalletId,
          toWalletId,
          amountPaise,
        }),
      });

      const data = await res.json();
      const label =
        res.status === 201 || res.status === 200
          ? 'ALLOW (COMPLETED)'
          : res.status === 202
          ? 'HOLD_FOR_REVIEW'
          : res.status === 403
          ? 'BLOCKED'
          : `HTTP ${res.status}`;

      setSimResult({
        status: res.status,
        label,
        detail: data.message || data.error || JSON.stringify(data),
      });

      await loadAll();
    } catch {
      setSimResult({ status: 500, label: 'NETWORK_ERROR', detail: 'Failed to reach /api/v1/transfers.' });
    } finally {
      setSimBusy(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/v1/auth/logout', { method: 'POST' });
    router.push('/login');
  }

  return (
    <main className="min-h-screen bg-slate-950 p-6 text-slate-100">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Header */}
        <header className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <h1 className="text-2xl font-bold text-white">AegisPay Ops Dashboard</h1>
            <p className="text-sm text-slate-400">
              Live wallets, AI risk review queue, ledger transactions &amp; reconciliation runs
            </p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={loadAll}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm hover:bg-slate-800"
            >
              Refresh
            </button>
            <button
              onClick={handleLogout}
              className="rounded-lg border border-red-800/60 bg-red-950/40 px-3 py-1.5 text-sm text-red-300 hover:bg-red-900/50"
            >
              Logout
            </button>
          </div>
        </header>

        {actionMsg && (
          <div className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm text-emerald-300">
            {actionMsg}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-slate-400">Loading AegisPay data...</p>
        ) : (
          <>
            {/* Wallets */}
            <section>
              <h2 className="mb-3 text-lg font-semibold text-white">Wallets</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {wallets.map((w) => (
                  <div
                    key={w.wallet_id}
                    className="rounded-xl border border-slate-800 bg-slate-900 p-4"
                  >
                    <p className="text-sm font-medium text-white">{w.full_name}</p>
                    <p className="text-xs text-slate-400">{w.email}</p>
                    <p className="mt-3 text-2xl font-bold text-emerald-400">
                      {formatInr(w.balance)}
                    </p>
                    <p className="mt-1 truncate text-[11px] text-slate-500">{w.wallet_id}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Live Transfer Simulator */}
            <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="mb-1 text-lg font-semibold text-white">Live Transfer Simulator</h2>
              <p className="mb-4 text-xs text-slate-400">
                Demo ALLOW (201), HOLD_FOR_REVIEW (202), and BLOCK (403) right from the browser.
              </p>
              <form onSubmit={handleSimulateTransfer} className="grid gap-3 md:grid-cols-4 md:items-end">
                <div>
                  <label className="mb-1 block text-xs text-slate-400">From Wallet</label>
                  <select
                    value={fromWalletId}
                    onChange={(e) => setFromWalletId(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  >
                    {wallets.map((w) => (
                      <option key={w.wallet_id} value={w.wallet_id}>
                        {w.full_name} ({formatInr(w.balance)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-400">To Wallet</label>
                  <select
                    value={toWalletId}
                    onChange={(e) => setToWalletId(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  >
                    {wallets.map((w) => (
                      <option key={w.wallet_id} value={w.wallet_id}>
                        {w.full_name} ({formatInr(w.balance)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-400">Amount (INR)</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={simAmountInr}
                    onChange={(e) => setSimAmountInr(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={simBusy || !fromWalletId || !toWalletId || fromWalletId === toWalletId}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {simBusy ? 'Sending...' : 'Send Transfer'}
                </button>
              </form>

              {simResult && (
                <div
                  className={`mt-4 rounded-lg border px-3 py-2 text-xs ${
                    simResult.status === 201 || simResult.status === 200
                      ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                      : simResult.status === 202
                      ? 'border-amber-500/40 bg-amber-950/40 text-amber-300'
                      : 'border-red-500/40 bg-red-950/40 text-red-300'
                  }`}
                >
                  <span className="font-semibold">{simResult.label}:</span> {simResult.detail}
                </div>
              )}
            </section>

            {/* Flagged Review Queue */}
            <section>
              <h2 className="mb-3 text-lg font-semibold text-white">
                Open Risk Reviews ({reviews.length})
              </h2>
              {reviews.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">
                  No transfers waiting for review.
                </div>
              ) : (
                <div className="space-y-4">
                  {reviews.map((r) => (
                    <div
                      key={r.review_id}
                      className="rounded-xl border border-amber-500/30 bg-slate-900 p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <span className="text-lg font-bold text-white">
                            {formatInr(r.amount)}
                          </span>
                          <span className="ml-3 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-300">
                            Score {r.score}/100
                          </span>
                          <p className="mt-1 text-xs text-slate-400">
                            Key: {r.idempotency_key}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <button
                            disabled={busyId === r.review_id}
                            onClick={() => handleDecision(r.review_id, 'APPROVE')}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                          >
                            Approve
                          </button>
                          <button
                            disabled={busyId === r.review_id}
                            onClick={() => handleDecision(r.review_id, 'REJECT')}
                            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      </div>

                      {r.signals?.triggeredRules && r.signals.triggeredRules.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {r.signals.triggeredRules.map((rule) => (
                            <span
                              key={rule}
                              className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300"
                            >
                              {rule}
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="mt-3 rounded-lg bg-slate-950 p-3 text-xs leading-relaxed text-slate-300">
                        {r.llm_explanation || 'AI explanation pending from background worker...'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Recent Transactions */}
            <section>
              <h2 className="mb-3 text-lg font-semibold text-white">Recent Transactions</h2>
              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Key</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {transactions.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono text-xs text-slate-300">
                          {t.idempotency_key}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-300">{t.type}</td>
                        <td className="px-4 py-3 font-medium text-white">
                          {formatInr(t.amount)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-xs ${
                              STATUS_BADGE[t.status] ?? 'border-slate-700 text-slate-300'
                            }`}
                          >
                            {t.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {t.type === 'TRANSFER' && t.status === 'COMPLETED' && (
                            <button
                              disabled={busyId === t.id}
                              onClick={() => handleReverse(t.id)}
                              className="rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                            >
                              Reverse
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Reconciliation Runs */}
            <section>
              <h2 className="mb-3 text-lg font-semibold text-white">Reconciliation History</h2>
              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Run Date</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Internal Total</th>
                      <th className="px-4 py-3">External Total</th>
                      <th className="px-4 py-3">Mismatches</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {reconciliations.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-800/40">
                        <td className="px-4 py-3 text-xs text-slate-300">
                          {new Date(rec.run_date).toLocaleDateString('en-IN')}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-xs ${
                              STATUS_BADGE[rec.status] ?? 'border-slate-700 text-slate-300'
                            }`}
                          >
                            {rec.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-200">
                          {formatInr(rec.internal_total_credits)}
                        </td>
                        <td className="px-4 py-3 text-slate-200">
                          {formatInr(rec.external_total_amount)}
                        </td>
                        <td className="px-4 py-3 font-medium text-white">
                          {rec.mismatch_count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}