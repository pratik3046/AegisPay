'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BrandMark } from '@/components/BrandMark';
import { ThemeToggle } from '@/components/ThemeToggle';
import { StatusBadge } from '@/components/StatusBadge';
import { ReviewCard, type ReviewItem } from '@/components/ops/ReviewCard';
import {
  formatInrFromPaise,
  formatTimestampIst,
  inrInputToPaise,
  shortId,
} from '@/lib/money';

type ViewId =
  | 'overview'
  | 'reviews'
  | 'wallets'
  | 'simulator'
  | 'ledger'
  | 'reconciliation';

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
  initiated_by: string | null;
  failure_reason: string | null;
  created_at: string;
}

interface ReconciliationRow {
  id: string;
  run_date: string;
  status: string;
  internal_total_credits: string;
  internal_total_debits: string;
  external_total_amount: string;
  mismatch_count: number;
  details: Record<string, unknown>;
  created_at: string;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'neutral' | 'success' | 'warning' | 'error';
}

const VIEW_TITLES: Record<ViewId, string> = {
  overview: 'Overview',
  reviews: 'Review Queue',
  wallets: 'Wallets & Money Ops',
  simulator: 'Transfer Simulator',
  ledger: 'Ledger',
  reconciliation: 'Reconciliation',
};

function CopyIcon({ size = 12 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <rect width="14" height="14" x="8" y="8" rx="2" />
      <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
    </svg>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const [activeView, setActiveView] = useState<ViewId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [operatorEmail, setOperatorEmail] = useState('');
  const [operatorRole, setOperatorRole] = useState('');

  const [wallets, setWallets] = useState<WalletRow[]>([]);
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [reconciliations, setReconciliations] = useState<ReconciliationRow[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSynced, setLastSynced] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Approval Drawer State
  const [approveTarget, setApproveTarget] = useState<ReviewItem | null>(null);
  const [approveFromId, setApproveFromId] = useState('');
  const [approveToId, setApproveToId] = useState('');
  const [approveError, setApproveError] = useState('');

  // Reversal Modal State
  const [reverseTarget, setReverseTarget] = useState<TransactionRow | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  // Transfer Simulator State
  const [simFromWalletId, setSimFromWalletId] = useState('');
  const [simToWalletId, setSimToWalletId] = useState('');
  const [simAmountInr, setSimAmountInr] = useState('1000');
  const [simBusy, setSimBusy] = useState(false);
  const [simResult, setSimResult] = useState<{
    status: number;
    label: string;
    detail: string;
    idempotencyKey?: string;
    score?: number;
  } | null>(null);

  // Wallets & Money Ops Forms
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserBusy, setNewUserBusy] = useState(false);
  const [opsWalletId, setOpsWalletId] = useState('');
  const [opsAmountInr, setOpsAmountInr] = useState('5000');
  const [opsMode, setOpsMode] = useState<'deposit' | 'withdraw'>('deposit');
  const [opsBusy, setOpsBusy] = useState(false);

  // Ledger Filters
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerStatusFilter, setLedgerStatusFilter] = useState('ALL');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState('ALL');

  // Reconciliation Inspector
  const [selectedReconId, setSelectedReconId] = useState<string | null>(null);

  const pushToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'neutral') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev, { id, text, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const handleCopy = useCallback(
    (value: string, label = 'ID') => {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(value).catch(() => {});
      }
      pushToast(`Copied ${label}: ${shortId(value, 22)}`, 'neutral');
    },
    [pushToast]
  );

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) {
        setRefreshing(true);
      }
      try {
        const [meRes, dashRes, revRes] = await Promise.all([
          fetch('/api/v1/auth/me'),
          fetch('/api/v1/dashboard'),
          fetch('/api/v1/reviews'),
        ]);

        if (meRes.status === 401 || dashRes.status === 401 || revRes.status === 401) {
          router.push('/login?expired=1');
          return;
        }

        if (meRes.ok) {
          const meData = await meRes.json();
          if (meData?.user?.email) setOperatorEmail(meData.user.email);
          if (meData?.user?.role) setOperatorRole(meData.user.role);
        }

        if (dashRes.ok) {
          const dashData = await dashRes.json();
          const nextWallets: WalletRow[] = dashData.wallets ?? [];
          const nextRecons: ReconciliationRow[] = dashData.reconciliations ?? [];
          setWallets(nextWallets);
          setTransactions(dashData.transactions ?? []);
          setReconciliations(nextRecons);
          if (nextRecons.length > 0) {
            setSelectedReconId((prev) => prev ?? nextRecons[0].id);
          }
          if (nextWallets.length >= 1) {
            setOpsWalletId((prev) => prev || nextWallets[0].wallet_id);
          }
          if (nextWallets.length >= 2) {
            setSimFromWalletId((prev) => prev || nextWallets[0].wallet_id);
            setSimToWalletId((prev) => prev || nextWallets[1].wallet_id);
          }
        }

        if (revRes.ok) {
          const revData = await revRes.json();
          const sorted = [...(revData.data ?? [])].sort(
            (a: ReviewItem, b: ReviewItem) => (b.score ?? 0) - (a.score ?? 0)
          );
          setReviews(sorted);
        }

        setLastSynced(
          new Date().toLocaleTimeString('en-IN', {
            timeZone: 'Asia/Kolkata',
            hour12: false,
          })
        );
      } catch {
        if (!silent) {
          pushToast('Failed to load dashboard data.', 'error');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [pushToast, router]
  );

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Poll every 3s while any open review is waiting for an AI risk brief
  const hasPendingBrief = reviews.some((r) => !r.llm_explanation);
  useEffect(() => {
    if (!hasPendingBrief) return;
    const timer = setInterval(() => {
      loadAll(true);
    }, 3000);
    return () => clearInterval(timer);
  }, [hasPendingBrief, loadAll]);

  // Derived KPI metrics
  const totalLiquidityPaise = useMemo(() => {
    return wallets.reduce((acc, w) => acc + BigInt(w.balance || '0'), BigInt(0));
  }, [wallets]);

  const heldTotalPaise = useMemo(() => {
    return reviews.reduce((acc, r) => acc + BigInt(r.amount || '0'), BigInt(0));
  }, [reviews]);

  const latestRecon = reconciliations[0] ?? null;
  const latestVariancePaise = useMemo(() => {
    if (!latestRecon) return BigInt(0);
    return (
      BigInt(latestRecon.internal_total_credits || '0') -
      BigInt(latestRecon.internal_total_debits || '0')
    );
  }, [latestRecon]);

  const filteredTransactions = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return transactions.filter((t) => {
      if (ledgerStatusFilter !== 'ALL' && t.status !== ledgerStatusFilter) return false;
      if (ledgerTypeFilter !== 'ALL' && t.type !== ledgerTypeFilter) return false;
      if (q) {
        const hay = `${t.id} ${t.idempotency_key} ${t.type} ${t.status}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, ledgerSearch, ledgerStatusFilter, ledgerTypeFilter]);

  const selectedRecon = useMemo(() => {
    return reconciliations.find((r) => r.id === selectedReconId) ?? latestRecon;
  }, [reconciliations, selectedReconId, latestRecon]);

  function openApproveDrawer(review: ReviewItem) {
    setApproveTarget(review);
    setApproveError('');
    setApproveFromId(simFromWalletId || wallets[0]?.wallet_id || '');
    setApproveToId(
      simToWalletId || wallets[1]?.wallet_id || wallets[0]?.wallet_id || ''
    );
  }

  async function confirmApprove() {
    if (!approveTarget) return;
    if (!approveFromId || !approveToId) {
      setApproveError('Select both Source and Destination wallets.');
      return;
    }
    if (approveFromId === approveToId) {
      setApproveError('Source and Destination wallets must be distinct.');
      return;
    }

    setBusyId(approveTarget.review_id);
    setApproveError('');
    try {
      const res = await fetch(`/api/v1/reviews/${approveTarget.review_id}/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'APPROVE',
          fromWalletId: approveFromId,
          toWalletId: approveToId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setApproveError(data.error || 'Approval failed.');
        pushToast(data.error || 'Approval failed.', 'error');
        return;
      }
      setApproveTarget(null);
      pushToast('Transfer approved and settled on ledger.', 'success');
      await loadAll();
    } catch {
      setApproveError('Network error while approving transfer.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(review: ReviewItem) {
    setBusyId(review.review_id);
    try {
      const res = await fetch(`/api/v1/reviews/${review.review_id}/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'REJECT' }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Rejection failed.', 'error');
        return;
      }
      pushToast('Transfer rejected. No funds moved.', 'warning');
      await loadAll();
    } catch {
      pushToast('Network error while rejecting transfer.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function confirmReverse() {
    if (!reverseTarget) return;
    setBusyId(reverseTarget.id);
    try {
      const res = await fetch(`/api/v1/transactions/${reverseTarget.id}/reverse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: `rev-ui-${Date.now()}`,
          reason: reverseReason.trim() || 'Reversed via Ops Console',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Reversal failed.', 'error');
        return;
      }
      setReverseTarget(null);
      setReverseReason('');
      pushToast('Compensating reversal recorded on ledger.', 'success');
      await loadAll();
    } catch {
      pushToast('Network error while reversing transaction.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSimulateTransfer(e: React.FormEvent) {
    e.preventDefault();
    setSimBusy(true);
    setSimResult(null);

    try {
      const amountPaise = inrInputToPaise(simAmountInr);
      if (!amountPaise) {
        setSimResult({
          status: 400,
          label: 'INVALID_AMOUNT',
          detail: 'Enter a positive INR amount.',
        });
        return;
      }
      if (!simFromWalletId || !simToWalletId || simFromWalletId === simToWalletId) {
        setSimResult({
          status: 400,
          label: 'INVALID_WALLETS',
          detail: 'Choose two distinct wallets.',
        });
        return;
      }

      const idempotencyKey = `sim-${Date.now()}`;
      const res = await fetch('/api/v1/transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey,
          fromWalletId: simFromWalletId,
          toWalletId: simToWalletId,
          amountPaise,
        }),
      });

      const data = await res.json();
      const label =
        res.status === 201
          ? 'HTTP 201 · ALLOW (COMPLETED)'
          : res.status === 200
          ? 'HTTP 200 · IDEMPOTENT REPLAY'
          : res.status === 202
          ? 'HTTP 202 · HOLD_FOR_REVIEW'
          : res.status === 403
          ? 'HTTP 403 · BLOCKED'
          : `HTTP ${res.status}`;

      setSimResult({
        status: res.status,
        label,
        detail: data.message || data.error || JSON.stringify(data),
        idempotencyKey,
        score: data?.risk?.score,
      });

      if (res.status === 201) pushToast('Transfer settled (HTTP 201).', 'success');
      if (res.status === 202) pushToast('Transfer held for review (HTTP 202).', 'warning');
      if (res.status === 403) pushToast('Transfer blocked by risk engine (HTTP 403).', 'error');

      await loadAll();
    } catch {
      setSimResult({
        status: 500,
        label: 'NETWORK_ERROR',
        detail: 'Failed to reach /api/v1/transfers.',
      });
    } finally {
      setSimBusy(false);
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setNewUserBusy(true);
    try {
      const res = await fetch('/api/v1/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: newUserName.trim(),
          email: newUserEmail.trim(),
          currency: 'INR',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Failed to create user & wallet.', 'error');
        return;
      }
      setNewUserName('');
      setNewUserEmail('');
      pushToast('User and wallet created atomically.', 'success');
      await loadAll();
    } catch {
      pushToast('Network error while creating user.', 'error');
    } finally {
      setNewUserBusy(false);
    }
  }

  async function handleMoneyOp(e: React.FormEvent) {
    e.preventDefault();
    const amountPaise = inrInputToPaise(opsAmountInr);
    if (!amountPaise || !opsWalletId) {
      pushToast('Select a wallet and enter a valid positive amount.', 'error');
      return;
    }

    setOpsBusy(true);
    try {
      const endpoint = opsMode === 'deposit' ? '/api/v1/deposits' : '/api/v1/withdrawals';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: `${opsMode}-${Date.now()}`,
          walletId: opsWalletId,
          amountPaise,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || `${opsMode} failed.`, 'error');
        return;
      }
      pushToast(
        opsMode === 'deposit' ? 'Deposit completed.' : 'Withdrawal completed.',
        'success'
      );
      await loadAll();
    } catch {
      pushToast(`Network error during ${opsMode}.`, 'error');
    } finally {
      setOpsBusy(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/v1/auth/logout', { method: 'POST' });
    window.location.replace('/login');
  }

  function switchView(view: ViewId) {
    setActiveView(view);
    setMobileMenuOpen(false);
  }

  const navItems: { id: ViewId; label: string; badge?: number }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'reviews', label: 'Review Queue', badge: reviews.length },
    { id: 'wallets', label: 'Wallets & Money Ops' },
    { id: 'simulator', label: 'Transfer Simulator' },
    { id: 'ledger', label: 'Ledger' },
    { id: 'reconciliation', label: 'Reconciliation' },
  ];

  return (
    <div className="flex min-h-screen">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-40 bg-light-primary/40 dark:bg-dark-canvas/70 lg:hidden"
        />
      )}

      {/* Left Sidebar (240px fixed desktop) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex min-h-screen w-60 shrink-0 flex-col justify-between border-r border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="flex h-14 items-center justify-between gap-2 border-b border-light-border dark:border-dark-border px-4">
            <Link
              href="/"
              className="flex items-center gap-2 text-light-on-surface dark:text-dark-on-surface"
            >
              <BrandMark size={20} />
              <span className="text-[14px] font-semibold">AegisPay</span>
            </Link>
            <span className="rounded-sm border border-light-border dark:border-dark-border bg-light-surface-recessed dark:bg-dark-surface-recessed px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
              OPS
            </span>
          </div>

          <nav aria-label="Operations Console" className="flex flex-col gap-1 p-2">
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchView(item.id)}
                  className={
                    active
                      ? 'flex w-full items-center justify-between gap-2 rounded-sm bg-light-surface-recessed dark:bg-dark-surface-recessed px-2.5 py-2 text-left text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface'
                      : 'flex w-full items-center justify-between gap-2 rounded-sm px-2.5 py-2 text-left text-[13px] font-medium text-light-secondary-ink dark:text-dark-secondary-ink transition-colors duration-100 hover:bg-light-surface-recessed dark:hover:bg-dark-surface-recessed hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }
                >
                  <span>{item.label}</span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="inline-flex items-center justify-center rounded-sm border border-light-border dark:border-dark-border bg-light-hold-container dark:bg-dark-hold-container px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-light-on-hold-container dark:text-dark-on-hold-container">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Operator Rail */}
        <div className="flex flex-col gap-2 border-t border-light-border dark:border-dark-border p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-mono text-[11px] text-light-on-surface dark:text-dark-on-surface">
              {operatorEmail}
            </span>
            <span className="rounded-sm border border-light-border dark:border-dark-border bg-light-surface-recessed dark:bg-dark-surface-recessed px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase text-light-secondary-ink dark:text-dark-secondary-ink">
              {operatorRole}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <ThemeToggle showLabel />
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-sm border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface px-2 py-1.5 text-[12px] font-medium text-light-secondary-ink dark:text-dark-secondary-ink transition-colors duration-100 hover:bg-light-surface-recessed dark:hover:bg-dark-surface-recessed hover:text-light-on-surface dark:hover:text-dark-on-surface"
            >
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface px-4 lg:px-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-light-border dark:border-dark-border text-light-on-surface dark:text-dark-on-surface lg:hidden"
            >
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              >
                <line x1="4" x2="20" y1="7" y2="7" />
                <line x1="4" x2="20" y1="12" y2="12" />
                <line x1="4" x2="20" y1="17" y2="17" />
              </svg>
            </button>
            <div className="flex items-center gap-1.5">
              <span className="hidden font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink sm:inline">
                CONSOLE /
              </span>
              <h1 className="text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                {VIEW_TITLES[activeView]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {lastSynced && (
              <span className="hidden font-mono text-[11px] tabular-nums text-light-secondary-ink dark:text-dark-secondary-ink md:inline">
                SYNCED {lastSynced} IST
              </span>
            )}
            <button
              type="button"
              onClick={() => loadAll()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-sm border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface px-3 py-1.5 text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface transition-colors duration-100 hover:bg-light-surface-recessed dark:hover:bg-dark-surface-recessed disabled:opacity-60"
            >
              {refreshing ? 'Syncing...' : 'Refresh'}
            </button>
            <button
              type="button"
              onClick={() => switchView('simulator')}
              className="inline-flex items-center rounded-sm bg-light-primary dark:bg-dark-primary px-3 py-1.5 text-[13px] font-medium text-light-on-primary dark:text-dark-on-primary transition-colors duration-100 hover:bg-light-primary-hover dark:hover:bg-dark-primary-hover"
            >
              + New Transfer
            </button>
          </div>
        </header>

        {/* Workspace */}
        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 p-4 pb-24 lg:p-6">
          {loading ? (
            <div className="rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-8 text-center font-mono text-[13px] text-light-secondary-ink dark:text-dark-secondary-ink">
              Loading AegisPay ledger state...
            </div>
          ) : (
            <>
              {/* VIEW 1: OVERVIEW */}
              {activeView === 'overview' && (
                <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                  {/* 4-Cell KPI Strip */}
                  <div className="grid grid-cols-1 divide-y divide-light-border dark:divide-dark-border overflow-hidden rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4 lg:col-span-12">
                    <div className="flex flex-col gap-1 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                          Wallet Liquidity
                        </span>
                        <span className="font-mono text-[11px] text-light-secondary-ink dark:text-dark-secondary-ink">
                          {wallets.length} WALLETS
                        </span>
                      </div>
                      <p className="font-mono text-[20px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface">
                        {formatInrFromPaise(totalLiquidityPaise)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => switchView('reviews')}
                      className="flex flex-col gap-1 p-4 text-left transition-colors duration-100 hover:bg-light-surface-recessed dark:hover:bg-dark-surface-recessed"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                          Held in Review
                        </span>
                        <span className="font-mono text-[11px] text-light-on-hold-container dark:text-dark-on-hold-container">
                          {reviews.length} OPEN →
                        </span>
                      </div>
                      <p className="font-mono text-[20px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface">
                        {formatInrFromPaise(heldTotalPaise)}
                      </p>
                    </button>

                    <div className="flex flex-col gap-1 p-4">
                      <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                        Ledger Health
                      </span>
                      <div className="flex items-center gap-2 pt-1">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            latestVariancePaise === BigInt(0)
                              ? 'bg-light-completed dark:bg-dark-completed'
                              : 'bg-light-block dark:bg-dark-block'
                          }`}
                        />
                        <p
                          className={`font-mono text-[13px] font-medium tabular-nums ${
                            latestVariancePaise === BigInt(0)
                              ? 'text-light-on-completed-container dark:text-dark-on-completed-container'
                              : 'text-light-on-block-container dark:text-dark-on-block-container'
                          }`}
                        >
                          {latestVariancePaise === BigInt(0)
                            ? 'BALANCED · ₹0.00'
                            : `DRIFT · ${formatInrFromPaise(latestVariancePaise)}`}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => switchView('reconciliation')}
                      className="flex flex-col gap-1 p-4 text-left transition-colors duration-100 hover:bg-light-surface-recessed dark:hover:bg-dark-surface-recessed"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                          Reconciliation
                        </span>
                        <span className="font-mono text-[11px] text-light-secondary-ink dark:text-dark-secondary-ink">
                          {latestRecon
                            ? new Date(latestRecon.run_date).toLocaleDateString('en-IN')
                            : 'NO RUNS'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        {latestRecon ? (
                          <>
                            <StatusBadge status={latestRecon.status} />
                            <span className="font-mono text-[12px] tabular-nums text-light-secondary-ink dark:text-dark-secondary-ink">
                              {latestRecon.mismatch_count} drift
                            </span>
                          </>
                        ) : (
                          <span className="font-mono text-[12px] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Pending first run
                          </span>
                        )}
                      </div>
                    </button>
                  </div>

                  {/* Attention Queue */}
                  <div className="flex flex-col gap-3 lg:col-span-8">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface">
                        Attention Queue · Risk Holds
                      </h2>
                      <button
                        type="button"
                        onClick={() => switchView('reviews')}
                        className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink hover:text-light-on-surface dark:hover:text-dark-on-surface"
                      >
                        View All →
                      </button>
                    </div>
                    {reviews.length === 0 ? (
                      <div className="rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-6 text-[13px] text-light-secondary-ink dark:text-dark-secondary-ink">
                        All clear. No transfers currently held for manual review.
                      </div>
                    ) : (
                      <ReviewCard
                        review={reviews[0]}
                        busy={busyId === reviews[0].review_id}
                        onCopy={handleCopy}
                        onReject={handleReject}
                        onApprove={openApproveDrawer}
                      />
                    )}
                  </div>

                  {/* Treasury Snapshot Rail */}
                  <aside className="flex flex-col gap-3 lg:col-span-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface">
                        Treasury Snapshot
                      </h2>
                      <button
                        type="button"
                        onClick={() => switchView('wallets')}
                        className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink hover:text-light-on-surface dark:hover:text-dark-on-surface"
                      >
                        Wallets →
                      </button>
                    </div>

                    <div className="divide-y divide-light-border dark:divide-dark-border overflow-hidden rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface">
                      {wallets.slice(0, 4).map((w) => (
                        <div
                          key={w.wallet_id}
                          className="flex items-center justify-between gap-2 p-4"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface">
                              {w.full_name}
                            </p>
                            <p className="truncate font-mono text-[11px] text-light-secondary-ink dark:text-dark-secondary-ink">
                              {shortId(w.wallet_id, 13)}
                            </p>
                          </div>
                          <span className="shrink-0 font-mono text-[13px] font-medium tabular-nums text-light-on-surface dark:text-dark-on-surface">
                            {formatInrFromPaise(w.balance)}
                          </span>
                        </div>
                      ))}
                      {wallets.length === 0 && (
                        <div className="p-4 text-[13px] text-light-secondary-ink dark:text-dark-secondary-ink">
                          No wallets found yet.
                        </div>
                      )}
                      <div className="flex flex-col gap-2 bg-light-surface-recessed dark:bg-dark-surface-recessed p-4">
                        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                          Quick Operations
                        </p>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => switchView('simulator')}
                            className="rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-2 py-1.5 font-mono text-[11px] uppercase text-light-on-surface dark:text-dark-on-surface hover:bg-light-canvas dark:hover:bg-dark-canvas"
                          >
                            Simulate
                          </button>
                          <button
                            type="button"
                            onClick={() => switchView('wallets')}
                            className="rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-2 py-1.5 font-mono text-[11px] uppercase text-light-on-surface dark:text-dark-on-surface hover:bg-light-canvas dark:hover:bg-dark-canvas"
                          >
                            Fund Wallet
                          </button>
                        </div>
                      </div>
                    </div>
                  </aside>

                  {/* Recent Ledger Activity */}
                  <div className="flex flex-col gap-3 lg:col-span-12">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface">
                        Recent Ledger Activity
                      </h2>
                      <button
                        type="button"
                        onClick={() => switchView('ledger')}
                        className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink hover:text-light-on-surface dark:hover:text-dark-on-surface"
                      >
                        Full Ledger →
                      </button>
                    </div>
                    <div className="w-full overflow-x-auto rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface">
                      <table className="w-full border-collapse text-left">
                        <thead className="border-b border-light-border dark:border-dark-border bg-light-surface-recessed dark:bg-dark-surface-recessed">
                          <tr>
                            <th className="px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                              Timestamp (IST)
                            </th>
                            <th className="px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                              Type
                            </th>
                            <th className="px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                              Status
                            </th>
                            <th className="px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                              Idempotency Key
                            </th>
                            <th className="px-4 py-2.5 text-right font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                              Amount (INR)
                            </th>
                            <th className="px-4 py-2.5 text-right font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                              Action
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-light-border dark:divide-dark-border">
                          {transactions.slice(0, 6).map((t) => (
                            <tr
                              key={t.id}
                              className="hover:bg-light-surface-recessed dark:hover:bg-dark-surface-recessed"
                            >
                              <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] tabular-nums text-light-secondary-ink dark:text-dark-secondary-ink">
                                {formatTimestampIst(t.created_at)}
                              </td>
                              <td className="px-4 py-3 font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface">
                                {t.type}
                              </td>
                              <td className="px-4 py-3">
                                <StatusBadge status={t.status} />
                              </td>
                              <td className="px-4 py-3">
                                <button
                                  type="button"
                                  onClick={() => handleCopy(t.idempotency_key, 'Idempotency Key')}
                                  className="inline-flex items-center gap-1 font-mono text-[12px] text-light-secondary-ink dark:text-dark-secondary-ink hover:text-light-on-surface dark:hover:text-dark-on-surface"
                                  title={t.idempotency_key}
                                >
                                  <span>{shortId(t.idempotency_key, 20)}</span>
                                  <CopyIcon size={11} />
                                </button>
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-[13px] font-medium tabular-nums text-light-on-surface dark:text-dark-on-surface">
                                {formatInrFromPaise(t.amount)}
                              </td>
                              <td className="px-4 py-3 text-right">
                                {t.type === 'TRANSFER' && t.status === 'COMPLETED' ? (
                                  <button
                                    type="button"
                                    disabled={busyId === t.id}
                                    onClick={() => {
                                      setReverseTarget(t);
                                      setReverseReason('');
                                    }}
                                    className="rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-2.5 py-1 font-mono text-[11px] uppercase text-light-on-surface dark:text-dark-on-surface hover:bg-light-canvas dark:hover:bg-dark-canvas disabled:opacity-50"
                                  >
                                    Reverse
                                  </button>
                                ) : (
                                  <span className="font-mono text-[11px] text-light-muted-ink dark:text-dark-muted-ink">
                                    —
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* VIEW 2: REVIEW QUEUE */}
              {activeView === 'reviews' && (
                <div className="flex flex-col gap-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-light-on-surface dark:text-dark-on-surface">
                        AI Risk Review Queue ({reviews.length})
                      </h2>
                      <p className="text-[13px] text-light-secondary-ink dark:text-dark-secondary-ink">
                        Sorted by highest risk score. Approval requires explicit Source &amp;
                        Destination wallet confirmation.
                      </p>
                    </div>
                    {hasPendingBrief && (
                      <span className="rounded-sm border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                        Polling 3000ms for AI brief
                      </span>
                    )}
                  </div>

                  {reviews.length === 0 ? (
                    <div className="rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-8 text-center text-[13px] text-light-secondary-ink dark:text-dark-secondary-ink">
                      No open transfers waiting for manual review.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-4">
                      {reviews.map((review) => (
                        <ReviewCard
                          key={review.review_id}
                          review={review}
                          busy={busyId === review.review_id}
                          onCopy={handleCopy}
                          onReject={handleReject}
                          onApprove={openApproveDrawer}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* VIEW 3: WALLETS & MONEY OPS */}
              {activeView === 'wallets' && (
                <div className="flex flex-col gap-6">
                  <div>
                    <h2 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-light-on-surface dark:text-dark-on-surface">
                      Wallets &amp; Money Ops
                    </h2>
                    <p className="text-[13px] text-light-secondary-ink dark:text-dark-secondary-ink">
                      Inspect user wallet balances, provision new accounts, or execute liquidity
                      deposits and withdrawals.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {/* Create User & Wallet */}
                    <form
                      onSubmit={handleCreateUser}
                      className="flex flex-col gap-4 rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5"
                    >
                      <div>
                        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                          POST /api/v1/users
                        </p>
                        <h3 className="text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                          Create User &amp; Wallet
                        </h3>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="flex flex-col gap-1">
                          <label className="font-mono text-[11px] uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Full Name
                          </label>
                          <input
                            type="text"
                            required
                            minLength={2}
                            value={newUserName}
                            onChange={(e) => setNewUserName(e.target.value)}
                            placeholder="Aarav Mehta"
                            className="rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="font-mono text-[11px] uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Email
                          </label>
                          <input
                            type="email"
                            required
                            value={newUserEmail}
                            onChange={(e) => setNewUserEmail(e.target.value)}
                            placeholder="aarav@example.com"
                            className="rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-3 py-2 font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={newUserBusy}
                        className="self-start rounded-sm bg-light-primary dark:bg-dark-primary px-4 py-2 text-[13px] font-medium text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-hover dark:hover:bg-dark-primary-hover disabled:opacity-50"
                      >
                        {newUserBusy ? 'Creating...' : 'Create User & Wallet'}
                      </button>
                    </form>

                    {/* Deposit / Withdraw */}
                    <form
                      onSubmit={handleMoneyOp}
                      className="flex flex-col gap-4 rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            {opsMode === 'deposit'
                              ? 'POST /api/v1/deposits'
                              : 'POST /api/v1/withdrawals'}
                          </p>
                          <h3 className="text-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                            Liquidity Operation
                          </h3>
                        </div>
                        <div className="inline-flex rounded-sm border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas p-0.5">
                          <button
                            type="button"
                            onClick={() => setOpsMode('deposit')}
                            className={
                              opsMode === 'deposit'
                                ? 'rounded-sm bg-light-primary dark:bg-dark-primary px-2.5 py-1 font-mono text-[11px] uppercase text-light-on-primary dark:text-dark-on-primary'
                                : 'px-2.5 py-1 font-mono text-[11px] uppercase text-light-secondary-ink dark:text-dark-secondary-ink'
                            }
                          >
                            Deposit
                          </button>
                          <button
                            type="button"
                            onClick={() => setOpsMode('withdraw')}
                            className={
                              opsMode === 'withdraw'
                                ? 'rounded-sm bg-light-primary dark:bg-dark-primary px-2.5 py-1 font-mono text-[11px] uppercase text-light-on-primary dark:text-dark-on-primary'
                                : 'px-2.5 py-1 font-mono text-[11px] uppercase text-light-secondary-ink dark:text-dark-secondary-ink'
                            }
                          >
                            Withdraw
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="flex flex-col gap-1">
                          <label className="font-mono text-[11px] uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Wallet
                          </label>
                          <select
                            value={opsWalletId}
                            onChange={(e) => setOpsWalletId(e.target.value)}
                            className="rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-2.5 py-2 font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface"
                          >
                            {wallets.map((w) => (
                              <option key={w.wallet_id} value={w.wallet_id}>
                                {w.full_name} ({formatInrFromPaise(w.balance)})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="font-mono text-[11px] uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Amount (INR)
                          </label>
                          <input
                            type="number"
                            min="1"
                            step="0.01"
                            value={opsAmountInr}
                            onChange={(e) => setOpsAmountInr(e.target.value)}
                            className="rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-3 py-2 font-mono text-[13px] tabular-nums text-light-on-surface dark:text-dark-on-surface"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={opsBusy || !opsWalletId}
                        className="self-start rounded-sm bg-light-primary dark:bg-dark-primary px-4 py-2 text-[13px] font-medium text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-hover dark:hover:bg-dark-primary-hover disabled:opacity-50"
                      >
                        {opsBusy
                          ? 'Processing...'
                          : opsMode === 'deposit'
                          ? 'Execute Deposit'
                          : 'Execute Withdrawal'}
                      </button>
                    </form>
                  </div>

                  {/* Wallets Grid */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {wallets.map((w) => (
                      <article
                        key={w.wallet_id}
                        className="flex flex-col gap-3 rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                              {w.full_name}
                            </p>
                            <p className="truncate font-mono text-[12px] text-light-secondary-ink dark:text-dark-secondary-ink">
                              {w.email}
                            </p>
                          </div>
                          <span className="rounded-sm border border-light-border dark:border-dark-border bg-light-completed-container dark:bg-dark-completed-container px-1.5 py-0.5 font-mono text-[10px] uppercase text-light-on-completed-container dark:text-dark-on-completed-container">
                            INR
                          </span>
                        </div>
                        <p className="font-mono text-[22px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface">
                          {formatInrFromPaise(w.balance)}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleCopy(w.wallet_id, 'Wallet UUID')}
                          className="inline-flex w-fit items-center gap-1.5 rounded-sm border border-light-border dark:border-dark-border bg-light-surface-recessed dark:bg-dark-surface-recessed px-2 py-0.5 font-mono text-[11px] text-light-secondary-ink dark:text-dark-secondary-ink hover:text-light-on-surface dark:hover:text-dark-on-surface"
                          title={w.wallet_id}
                        >
                          <span>{shortId(w.wallet_id, 18)}</span>
                          <CopyIcon size={11} />
                        </button>
                      </article>
                    ))}
                  </div>
                </div>
              )}

              {/* VIEW 4: TRANSFER SIMULATOR */}
              {activeView === 'simulator' && (
                <div className="flex flex-col gap-6">
                  <div>
                    <h2 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-light-on-surface dark:text-dark-on-surface">
                      Live Transfer Simulator
                    </h2>
                    <p className="text-[13px] text-light-secondary-ink dark:text-dark-secondary-ink">
                      Test real POST /api/v1/transfers responses: ALLOW (201), HOLD_FOR_REVIEW
                      (202), and BLOCK (403).
                    </p>
                  </div>

                  <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                    <form
                      onSubmit={handleSimulateTransfer}
                      className="flex flex-col gap-5 rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-6 lg:col-span-7"
                    >
                      <div className="flex flex-wrap gap-2">
                        {[
                          { label: '₹1,000 · ALLOW', val: '1000' },
                          { label: '₹60,000 · HOLD', val: '60000' },
                          { label: '₹2,50,000 · BLOCK', val: '250000' },
                        ].map((p) => (
                          <button
                            key={p.val}
                            type="button"
                            onClick={() => setSimAmountInr(p.val)}
                            className="rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface-recessed dark:bg-dark-surface-recessed px-3 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-light-on-surface dark:text-dark-on-surface hover:bg-light-canvas dark:hover:bg-dark-canvas"
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="flex flex-col gap-1">
                          <label className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            From Wallet
                          </label>
                          <select
                            value={simFromWalletId}
                            onChange={(e) => setSimFromWalletId(e.target.value)}
                            className="rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-3 py-2 font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface"
                          >
                            {wallets.map((w) => (
                              <option key={w.wallet_id} value={w.wallet_id}>
                                {w.full_name} ({formatInrFromPaise(w.balance)})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex flex-col gap-1">
                          <label className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            To Wallet
                          </label>
                          <select
                            value={simToWalletId}
                            onChange={(e) => setSimToWalletId(e.target.value)}
                            className="rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-3 py-2 font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface"
                          >
                            {wallets.map((w) => (
                              <option key={w.wallet_id} value={w.wallet_id}>
                                {w.full_name} ({formatInrFromPaise(w.balance)})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1">
                        <label className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                          Amount (INR)
                        </label>
                        <input
                          type="number"
                          min="1"
                          step="0.01"
                          value={simAmountInr}
                          onChange={(e) => setSimAmountInr(e.target.value)}
                          className="rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-3 py-2 font-mono text-[14px] tabular-nums text-light-on-surface dark:text-dark-on-surface"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={
                          simBusy ||
                          !simFromWalletId ||
                          !simToWalletId ||
                          simFromWalletId === simToWalletId
                        }
                        className="rounded-sm bg-light-primary dark:bg-dark-primary px-4 py-2.5 text-[13px] font-medium text-light-on-primary dark:text-dark-on-primary transition-colors duration-100 hover:bg-light-primary-hover dark:hover:bg-dark-primary-hover disabled:opacity-50"
                      >
                        {simBusy ? 'Executing Transfer...' : 'Execute Transfer Simulation'}
                      </button>
                    </form>

                    <div className="flex flex-col gap-4 rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-6 lg:col-span-5">
                      <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                        HTTP Response Inspector
                      </p>

                      {simResult ? (
                        <div
                          className={`flex flex-col gap-2 rounded-sm border border-light-border dark:border-dark-border p-4 ${
                            simResult.status === 201 || simResult.status === 200
                              ? 'bg-light-completed-container dark:bg-dark-completed-container text-light-on-completed-container dark:text-dark-on-completed-container'
                              : simResult.status === 202
                              ? 'bg-light-hold-container dark:bg-dark-hold-container text-light-on-hold-container dark:text-dark-on-hold-container'
                              : 'bg-light-block-container dark:bg-dark-block-container text-light-on-block-container dark:text-dark-on-block-container'
                          }`}
                        >
                          <span className="font-mono text-[13px] font-semibold">
                            {simResult.label}
                          </span>
                          <span className="text-[13px]">{simResult.detail}</span>
                          {typeof simResult.score === 'number' && (
                            <span className="font-mono text-[11px] tabular-nums">
                              Risk Score: {simResult.score}/100
                            </span>
                          )}
                          {simResult.idempotencyKey && (
                            <span className="font-mono text-[11px]">
                              Key: {simResult.idempotencyKey}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="rounded-sm border border-light-border dark:border-dark-border bg-light-surface-recessed dark:bg-dark-surface-recessed p-4 font-mono text-[12px] text-light-secondary-ink dark:text-dark-secondary-ink">
                          Submit a transfer to inspect its risk evaluation and HTTP outcome.
                        </div>
                      )}

                      {simResult?.status === 202 && (
                        <button
                          type="button"
                          onClick={() => switchView('reviews')}
                          className="rounded-sm border border-light-border-strong dark:border-dark-border-strong px-3 py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-recessed dark:hover:bg-dark-surface-recessed"
                        >
                          Inspect in Review Queue →
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* VIEW 5: FULL LEDGER */}
              {activeView === 'ledger' && (
                <div className="flex flex-col gap-5">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <h2 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-light-on-surface dark:text-dark-on-surface">
                        Transactions Ledger
                      </h2>
                      <p className="text-[13px] text-light-secondary-ink dark:text-dark-secondary-ink">
                        Latest 20 entries. Compensating reversals are permitted strictly on
                        COMPLETED TRANSFER entries.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="search"
                        value={ledgerSearch}
                        onChange={(e) => setLedgerSearch(e.target.value)}
                        placeholder="Search key or ID..."
                        className="w-52 rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-3 py-1.5 font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface"
                      />
                      <select
                        value={ledgerStatusFilter}
                        onChange={(e) => setLedgerStatusFilter(e.target.value)}
                        className="rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-2.5 py-1.5 font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface"
                      >
                        {['ALL', 'COMPLETED', 'HOLD_FOR_REVIEW', 'PENDING', 'FAILED', 'REVERSED'].map(
                          (s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          )
                        )}
                      </select>
                      <select
                        value={ledgerTypeFilter}
                        onChange={(e) => setLedgerTypeFilter(e.target.value)}
                        className="rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-2.5 py-1.5 font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface"
                      >
                        {['ALL', 'DEPOSIT', 'WITHDRAWAL', 'TRANSFER', 'REVERSAL'].map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="w-full overflow-x-auto rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface">
                    <table className="w-full border-collapse text-left">
                      <thead className="border-b border-light-border dark:border-dark-border bg-light-surface-recessed dark:bg-dark-surface-recessed">
                        <tr>
                          <th className="px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Timestamp (IST)
                          </th>
                          <th className="px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Idempotency Key
                          </th>
                          <th className="px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Type
                          </th>
                          <th className="px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Status
                          </th>
                          <th className="px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Initiated By
                          </th>
                          <th className="px-4 py-2.5 text-right font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Amount (INR)
                          </th>
                          <th className="px-4 py-2.5 text-right font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Action
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-border dark:divide-dark-border">
                        {filteredTransactions.map((t) => (
                          <tr
                            key={t.id}
                            className="hover:bg-light-surface-recessed dark:hover:bg-dark-surface-recessed"
                          >
                            <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] tabular-nums text-light-secondary-ink dark:text-dark-secondary-ink">
                              {formatTimestampIst(t.created_at)}
                            </td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={() => handleCopy(t.idempotency_key, 'Idempotency Key')}
                                className="inline-flex items-center gap-1 font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface hover:underline"
                                title={t.idempotency_key}
                              >
                                <span>{shortId(t.idempotency_key, 20)}</span>
                                <CopyIcon size={11} />
                              </button>
                              {t.reference_transaction_id && (
                                <p className="font-mono text-[10px] text-light-muted-ink dark:text-dark-muted-ink">
                                  ref: {shortId(t.reference_transaction_id, 10)}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface">
                              {t.type}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge status={t.status} />
                            </td>
                            <td className="px-4 py-3 font-mono text-[11px] text-light-secondary-ink dark:text-dark-secondary-ink">
                              {t.initiated_by ? (
                                <button
                                  type="button"
                                  onClick={() => handleCopy(t.initiated_by!, 'Admin ID')}
                                  className="hover:underline"
                                  title={t.initiated_by}
                                >
                                  {shortId(t.initiated_by, 10)}
                                </button>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-[13px] font-medium tabular-nums text-light-on-surface dark:text-dark-on-surface">
                              {formatInrFromPaise(t.amount)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {t.type === 'TRANSFER' && t.status === 'COMPLETED' ? (
                                <button
                                  type="button"
                                  disabled={busyId === t.id}
                                  onClick={() => {
                                    setReverseTarget(t);
                                    setReverseReason('');
                                  }}
                                  className="rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-2.5 py-1 font-mono text-[11px] uppercase text-light-on-surface dark:text-dark-on-surface hover:bg-light-canvas dark:hover:bg-dark-canvas disabled:opacity-50"
                                >
                                  Reverse
                                </button>
                              ) : (
                                <span className="font-mono text-[11px] text-light-muted-ink dark:text-dark-muted-ink">
                                  —
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                        {filteredTransactions.length === 0 && (
                          <tr>
                            <td
                              colSpan={7}
                              className="px-4 py-8 text-center font-mono text-[12px] text-light-secondary-ink dark:text-dark-secondary-ink"
                            >
                              No transactions match the current filters.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* VIEW 6: RECONCILIATION */}
              {activeView === 'reconciliation' && (
                <div className="flex flex-col gap-5">
                  <div>
                    <h2 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-light-on-surface dark:text-dark-on-surface">
                      Reconciliation History
                    </h2>
                    <p className="text-[13px] text-light-secondary-ink dark:text-dark-secondary-ink">
                      Click any run row to inspect BigInt credit/debit variance and raw JSON
                      telemetry.
                    </p>
                  </div>

                  <div className="w-full overflow-x-auto rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface">
                    <table className="w-full border-collapse text-left">
                      <thead className="border-b border-light-border dark:border-dark-border bg-light-surface-recessed dark:bg-dark-surface-recessed">
                        <tr>
                          <th className="px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Run Date
                          </th>
                          <th className="px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Status
                          </th>
                          <th className="px-4 py-2.5 text-right font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Credits
                          </th>
                          <th className="px-4 py-2.5 text-right font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Debits
                          </th>
                          <th className="px-4 py-2.5 text-right font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Variance
                          </th>
                          <th className="px-4 py-2.5 text-right font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Mismatches
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-border dark:divide-dark-border">
                        {reconciliations.map((rec) => {
                          const variance =
                            BigInt(rec.internal_total_credits || '0') -
                            BigInt(rec.internal_total_debits || '0');
                          const selected = selectedRecon?.id === rec.id;
                          return (
                            <tr
                              key={rec.id}
                              onClick={() => setSelectedReconId(rec.id)}
                              className={`cursor-pointer transition-colors duration-100 ${
                                selected
                                  ? 'bg-light-surface-recessed dark:bg-dark-surface-recessed'
                                  : 'hover:bg-light-surface-recessed dark:hover:bg-dark-surface-recessed'
                              }`}
                            >
                              <td className="px-4 py-3 font-mono text-[12px] tabular-nums text-light-on-surface dark:text-dark-on-surface">
                                {new Date(rec.run_date).toLocaleDateString('en-IN')}
                              </td>
                              <td className="px-4 py-3">
                                <StatusBadge status={rec.status} />
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums text-light-on-surface dark:text-dark-on-surface">
                                {formatInrFromPaise(rec.internal_total_credits)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums text-light-on-surface dark:text-dark-on-surface">
                                {formatInrFromPaise(rec.internal_total_debits)}
                              </td>
                              <td
                                className={`px-4 py-3 text-right font-mono text-[13px] tabular-nums ${
                                  variance === BigInt(0)
                                    ? 'text-light-on-completed-container dark:text-dark-on-completed-container'
                                    : 'text-light-on-block-container dark:text-dark-on-block-container'
                                }`}
                              >
                                {formatInrFromPaise(variance)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums text-light-on-surface dark:text-dark-on-surface">
                                {rec.mismatch_count}
                              </td>
                            </tr>
                          );
                        })}
                        {reconciliations.length === 0 && (
                          <tr>
                            <td
                              colSpan={6}
                              className="px-4 py-8 text-center font-mono text-[12px] text-light-secondary-ink dark:text-dark-secondary-ink"
                            >
                              No reconciliation runs recorded yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>

                    {selectedRecon && (
                      <div className="border-t border-light-border dark:border-dark-border bg-light-surface-recessed dark:bg-dark-surface-recessed p-5">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                            Reconciliation Details Inspector
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(JSON.stringify(selectedRecon.details ?? {}, null, 2), 'JSON')
                            }
                            className="rounded-sm border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface px-2.5 py-1 font-mono text-[11px] uppercase text-light-on-surface dark:text-dark-on-surface hover:bg-light-canvas dark:hover:bg-dark-canvas"
                          >
                            Copy JSON
                          </button>
                        </div>
                        <pre className="overflow-x-auto rounded-sm border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-4 font-mono text-[11px] text-light-on-surface dark:text-dark-on-surface">
                          {JSON.stringify(selectedRecon.details ?? {}, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Dual-Wallet Approval Drawer */}
      {approveTarget && (
        <div className="fixed inset-0 z-50 flex justify-end bg-light-primary/40 dark:bg-dark-canvas/70">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="approve-title"
            className="flex min-h-screen w-full max-w-md flex-col justify-between border-l border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-6"
          >
            <div className="flex flex-col gap-5">
              <div className="flex items-start justify-between border-b border-light-border dark:border-dark-border pb-4">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                    POST /api/v1/reviews/[id]/decide
                  </p>
                  <h2
                    id="approve-title"
                    className="text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface"
                  >
                    Confirm Dual-Wallet Approval
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setApproveTarget(null)}
                  aria-label="Close drawer"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-light-border dark:border-dark-border text-light-secondary-ink dark:text-dark-secondary-ink"
                >
                  ✕
                </button>
              </div>

              <div className="flex items-center justify-between rounded-sm border border-light-border dark:border-dark-border bg-light-surface-recessed dark:bg-dark-surface-recessed p-4">
                <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                  Review Amount
                </span>
                <span className="font-mono text-[20px] font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface">
                  {formatInrFromPaise(approveTarget.amount)}
                </span>
              </div>

              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                  <label className="font-mono text-[11px] uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                    Source Wallet (fromWalletId) *
                  </label>
                  <select
                    value={approveFromId}
                    onChange={(e) => setApproveFromId(e.target.value)}
                    className="rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-3 py-2 font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface"
                  >
                    {wallets.map((w) => (
                      <option key={w.wallet_id} value={w.wallet_id}>
                        {w.full_name} · {formatInrFromPaise(w.balance)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-mono text-[11px] uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                    Destination Wallet (toWalletId) *
                  </label>
                  <select
                    value={approveToId}
                    onChange={(e) => setApproveToId(e.target.value)}
                    className="rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-3 py-2 font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface"
                  >
                    {wallets.map((w) => (
                      <option key={w.wallet_id} value={w.wallet_id}>
                        {w.full_name} · {formatInrFromPaise(w.balance)}
                      </option>
                    ))}
                  </select>
                </div>

                {approveError && (
                  <p className="rounded-sm border border-light-border dark:border-dark-border bg-light-block-container dark:bg-dark-block-container px-3 py-2 text-[12px] text-light-on-block-container dark:text-dark-on-block-container">
                    {approveError}
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-light-border dark:border-dark-border pt-4">
              <button
                type="button"
                onClick={() => setApproveTarget(null)}
                className="rounded-sm border border-light-border-strong dark:border-dark-border-strong px-4 py-2 text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === approveTarget.review_id}
                onClick={confirmApprove}
                className="rounded-sm bg-light-primary dark:bg-dark-primary px-4 py-2 text-[13px] font-medium text-light-on-primary dark:text-dark-on-primary disabled:opacity-50"
              >
                {busyId === approveTarget.review_id
                  ? 'Settling...'
                  : 'Confirm & Approve Transfer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reversal Confirmation Modal */}
      {reverseTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-light-primary/40 dark:bg-dark-canvas/70 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reverse-title"
            className="flex w-full max-w-md flex-col gap-4 rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface p-6"
          >
            <div className="flex items-center justify-between">
              <h2
                id="reverse-title"
                className="text-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface"
              >
                Execute Transfer Reversal
              </h2>
              <button
                type="button"
                onClick={() => setReverseTarget(null)}
                aria-label="Close modal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-light-border dark:border-dark-border text-light-secondary-ink dark:text-dark-secondary-ink"
              >
                ✕
              </button>
            </div>

            <p className="text-[13px] text-light-secondary-ink dark:text-dark-secondary-ink">
              Creates an immutable <span className="font-mono">REVERSAL</span> entry for{' '}
              <span className="font-mono font-semibold text-light-on-surface dark:text-dark-on-surface">
                {formatInrFromPaise(reverseTarget.amount)}
              </span>{' '}
              linked via <span className="font-mono">reference_transaction_id</span>.
            </p>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between">
                <label className="font-mono text-[11px] uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                  Reason (optional)
                </label>
                <span className="font-mono text-[11px] tabular-nums text-light-secondary-ink dark:text-dark-secondary-ink">
                  {reverseReason.length} / 255
                </span>
              </div>
              <textarea
                rows={3}
                maxLength={255}
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="Duplicate settlement request..."
                className="rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReverseTarget(null)}
                className="rounded-sm border border-light-border-strong dark:border-dark-border-strong px-4 py-2 text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === reverseTarget.id}
                onClick={confirmReverse}
                className="rounded-sm bg-light-block dark:bg-dark-block px-4 py-2 text-[13px] font-medium text-light-on-block dark:text-dark-on-block disabled:opacity-50"
              >
                {busyId === reverseTarget.id ? 'Reversing...' : 'Execute Reversal'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Container */}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rounded-sm border px-4 py-2.5 text-[13px] ${
              t.tone === 'success'
                ? 'border-light-border dark:border-dark-border bg-light-completed-container dark:bg-dark-completed-container text-light-on-completed-container dark:text-dark-on-completed-container'
                : t.tone === 'warning'
                ? 'border-light-border dark:border-dark-border bg-light-hold-container dark:bg-dark-hold-container text-light-on-hold-container dark:text-dark-on-hold-container'
                : t.tone === 'error'
                ? 'border-light-border dark:border-dark-border bg-light-block-container dark:bg-dark-block-container text-light-on-block-container dark:text-dark-on-block-container'
                : 'border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
