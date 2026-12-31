import Link from 'next/link';
import { BrandMark } from '@/components/BrandMark';
import { ThemeToggle } from '@/components/ThemeToggle';
import { SettlementDocket } from '@/components/SettlementDocket';
import { LandingAuthCta } from '@/components/LandingAuthCta';

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 h-14 border-b border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-4 lg:px-8">
          <Link
            href="/"
            className="flex items-center gap-2 text-light-on-surface dark:text-dark-on-surface"
          >
            <BrandMark size={22} />
            <span className="text-[14px] font-semibold tracking-[-0.01em]">AegisPay</span>
            <span className="hidden rounded-sm border border-light-border dark:border-dark-border bg-light-surface-recessed dark:bg-dark-surface-recessed px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink sm:inline-flex">
              OPS LEDGER
            </span>
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-4 lg:gap-6">
            <a
              href="#architecture"
              className="hidden text-[13px] font-medium text-light-secondary-ink dark:text-dark-secondary-ink transition-colors duration-100 hover:text-light-on-surface dark:hover:text-dark-on-surface md:inline-block"
            >
              Architecture
            </a>
            <a
              href="#risk-engine"
              className="hidden text-[13px] font-medium text-light-secondary-ink dark:text-dark-secondary-ink transition-colors duration-100 hover:text-light-on-surface dark:hover:text-dark-on-surface md:inline-block"
            >
              Risk Engine
            </a>
            <ThemeToggle />
            <LandingAuthCta variant="header" />
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Editorial Split Hero */}
        <section className="border-b border-light-border dark:border-dark-border">
          <div className="mx-auto max-w-7xl px-4 py-12 lg:px-8">
            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
              <div className="flex flex-col gap-6 pt-2 lg:col-span-7">
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                  Internal Payment Operations · INR Double-Entry
                </p>

                <h1 className="max-w-2xl text-[30px] font-semibold leading-[34px] tracking-[-0.03em] text-light-on-canvas dark:text-dark-on-canvas lg:text-[44px] lg:leading-[48px]">
                  Double-entry precision for high-velocity INR operations.
                </h1>

                <p className="max-w-xl text-[14px] leading-[21px] text-light-secondary-ink dark:text-dark-secondary-ink">
                  Atomic BigInt paise accounting, deterministic velocity risk scoring with async
                  LLM triage briefs, and continuous credit/debit reconciliation for internal
                  treasury teams.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href="/dashboard"
                    className="inline-flex items-center justify-center gap-2 rounded-sm bg-light-primary dark:bg-dark-primary px-4 py-2 text-[13px] font-medium text-light-on-primary dark:text-dark-on-primary transition-colors duration-100 hover:bg-light-primary-hover dark:hover:bg-dark-primary-hover"
                  >
                    <span>Access Operations Console</span>
                    <svg
                      aria-hidden="true"
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M5 12h14" />
                      <path d="m12 5 7 7-7 7" />
                    </svg>
                  </Link>

                  <a
                    href="#architecture"
                    className="inline-flex items-center justify-center rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-4 py-2 text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface transition-colors duration-100 hover:bg-light-surface-recessed dark:hover:bg-dark-surface-recessed"
                  >
                    Inspect System Spec
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-light-border dark:border-dark-border pt-4">
                  <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                    BigInt Paise Safe
                  </span>
                  <span className="text-light-border-strong dark:text-dark-border-strong">·</span>
                  <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                    Idempotent Replay
                  </span>
                  <span className="text-light-border-strong dark:text-dark-border-strong">·</span>
                  <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                    Audit-Attributed
                  </span>
                </div>
              </div>

              <div className="lg:col-span-5">
                <SettlementDocket />
              </div>
            </div>
          </div>
        </section>

        {/* System Architecture Grid */}
        <section
          id="architecture"
          className="border-b border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface"
        >
          <div className="mx-auto max-w-7xl px-4 py-12 lg:px-8">
            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
              <div className="flex flex-col gap-2 lg:col-span-4">
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                  01 · System Architecture
                </p>
                <h2 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-light-on-surface dark:text-dark-on-surface">
                  Four deterministic clearinghouse primitives.
                </h2>
                <p className="text-[13px] leading-[18px] text-light-secondary-ink dark:text-dark-secondary-ink">
                  Every ledger mutation is atomic, idempotent, and auditable from initial API
                  ingress to daily reconciliation.
                </p>
              </div>

              <div className="grid grid-cols-1 overflow-hidden rounded-md border border-light-border dark:border-dark-border md:grid-cols-2 lg:col-span-8">
                <div className="flex flex-col gap-2 border-b border-light-border dark:border-dark-border p-6 md:border-r">
                  <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                    01 / Double-Entry Core
                  </p>
                  <h3 className="text-[18px] font-semibold leading-[24px] tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface">
                    Lossless BigInt Paise
                  </h3>
                  <p className="text-[13px] leading-[18px] text-light-secondary-ink dark:text-dark-secondary-ink">
                    Immutable deposits, withdrawals, transfers, and reference-linked reversals
                    formatted safely from integer paise strings.
                  </p>
                </div>

                <div className="flex flex-col gap-2 border-b border-light-border dark:border-dark-border p-6">
                  <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                    02 / Velocity Risk Engine
                  </p>
                  <h3 className="text-[18px] font-semibold leading-[24px] tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface">
                    0–100 Rule Scoring
                  </h3>
                  <p className="text-[13px] leading-[18px] text-light-secondary-ink dark:text-dark-secondary-ink">
                    Real-time Redis sliding-window scoring across transfer size, per-minute
                    velocity, hourly volume, and recipient fan-out before settlement.
                  </p>
                </div>

                <div className="flex flex-col gap-2 border-b border-light-border dark:border-dark-border p-6 md:border-b-0 md:border-r">
                  <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                    03 / Async AI Triage
                  </p>
                  <h3 className="text-[18px] font-semibold leading-[24px] tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface">
                    Dual-Wallet Approval
                  </h3>
                  <p className="text-[13px] leading-[18px] text-light-secondary-ink dark:text-dark-secondary-ink">
                    Held transfers enter the ops review queue enriched asynchronously with
                    explanations and mandatory dual-wallet confirmation.
                  </p>
                </div>

                <div className="flex flex-col gap-2 p-6">
                  <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                    04 / Daily Reconciliation
                  </p>
                  <h3 className="text-[18px] font-semibold leading-[24px] tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface">
                    Invariant Verification
                  </h3>
                  <p className="text-[13px] leading-[18px] text-light-secondary-ink dark:text-dark-secondary-ink">
                    Automated internal credit and debit invariant checks against external totals
                    with mismatch telemetry and raw JSON inspection.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Risk Scoring Specification */}
        <section id="risk-engine" className="border-b border-light-border dark:border-dark-border">
          <div className="mx-auto max-w-7xl px-4 py-12 lg:px-8">
            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
              <div className="flex flex-col gap-4 lg:col-span-4">
                <div className="flex flex-col gap-1">
                  <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
                    02 · Risk Scoring Specification
                  </p>
                  <h2 className="text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-light-on-surface dark:text-dark-on-surface">
                    Deterministic thresholds and rule weights.
                  </h2>
                </div>

                <div className="divide-y divide-light-border dark:divide-dark-border overflow-hidden rounded-md border border-light-border dark:border-dark-border">
                  <div className="flex items-center justify-between gap-2 bg-light-completed-container dark:bg-dark-completed-container px-4 py-3">
                    <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-on-completed-container dark:text-dark-on-completed-container">
                      0–39 · ALLOW
                    </span>
                    <span className="font-mono text-[11px] text-light-on-completed-container dark:text-dark-on-completed-container">
                      HTTP 201
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-light-hold-container dark:bg-dark-hold-container px-4 py-3">
                    <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-on-hold-container dark:text-dark-on-hold-container">
                      40–79 · HOLD_FOR_REVIEW
                    </span>
                    <span className="font-mono text-[11px] text-light-on-hold-container dark:text-dark-on-hold-container">
                      HTTP 202
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-light-block-container dark:bg-dark-block-container px-4 py-3">
                    <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-on-block-container dark:text-dark-on-block-container">
                      80–100 · BLOCK
                    </span>
                    <span className="font-mono text-[11px] text-light-on-block-container dark:text-dark-on-block-container">
                      HTTP 403
                    </span>
                  </div>
                </div>
              </div>

              <div className="overflow-hidden rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface lg:col-span-8">
                <table className="w-full border-collapse text-left">
                  <thead className="border-b border-light-border dark:border-dark-border bg-light-surface-recessed dark:bg-dark-surface-recessed">
                    <tr>
                      <th
                        scope="col"
                        className="px-6 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink"
                      >
                        Triggered Rule &amp; Condition
                      </th>
                      <th
                        scope="col"
                        className="px-6 py-2.5 text-right font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink"
                      >
                        Score Weight
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-border dark:divide-dark-border font-mono text-[13px] tabular-nums">
                    <tr>
                      <td className="px-6 py-4 text-light-on-surface dark:text-dark-on-surface">
                        EXTREME_SINGLE_TRANSFER (&gt;= ₹2,00,000)
                      </td>
                      <td className="px-6 py-4 text-right text-light-on-block-container dark:text-dark-on-block-container">
                        +55
                      </td>
                    </tr>
                    <tr>
                      <td className="px-6 py-4 text-light-on-surface dark:text-dark-on-surface">
                        HIGH_SINGLE_TRANSFER (&gt;= ₹50,000)
                      </td>
                      <td className="px-6 py-4 text-right text-light-on-hold-container dark:text-dark-on-hold-container">
                        +35
                      </td>
                    </tr>
                    <tr>
                      <td className="px-6 py-4 text-light-on-surface dark:text-dark-on-surface">
                        HIGH_TXN_VELOCITY (5+/min) / ELEVATED_TXN_VELOCITY (3–4/min)
                      </td>
                      <td className="px-6 py-4 text-right text-light-on-surface dark:text-dark-on-surface">
                        +40 / +20
                      </td>
                    </tr>
                    <tr>
                      <td className="px-6 py-4 text-light-on-surface dark:text-dark-on-surface">
                        HIGH_HOURLY_VOLUME (&gt;= ₹1,00,000/hr)
                      </td>
                      <td className="px-6 py-4 text-right text-light-on-surface dark:text-dark-on-surface">
                        +25
                      </td>
                    </tr>
                    <tr>
                      <td className="px-6 py-4 text-light-on-surface dark:text-dark-on-surface">
                        FAN_OUT_RECIPIENTS (4+ unique recipients/hr)
                      </td>
                      <td className="px-6 py-4 text-right text-light-on-surface dark:text-dark-on-surface">
                        +25
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Institutional Footer */}
      <footer className="bg-light-surface dark:bg-dark-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              AegisPay Wallet Ledger
            </span>
            <span className="text-light-border-strong dark:text-dark-border-strong">·</span>
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
              Internal Operations Console
            </span>
            <span className="text-light-border-strong dark:text-dark-border-strong">·</span>
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
              INR (Paise-Precision)
            </span>
          </div>
          <LandingAuthCta variant="footer" />
        </div>
      </footer>
    </div>
  );
}
