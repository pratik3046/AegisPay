'use client';

import { useState } from 'react';
import { StatusBadge } from '@/components/StatusBadge';

type PresetKey = 'allow' | 'hold' | 'block';

const PRESETS: Record<
  PresetKey,
  {
    tabLabel: string;
    http: string;
    amount: string;
    status: string;
    score: number;
    barClass: string;
    debit: string;
    credit: string;
    idem: string;
    rules: string[];
  }
> = {
  allow: {
    tabLabel: '₹1,000 ALLOW',
    http: 'HTTP 201',
    amount: '₹1,000.00',
    status: 'COMPLETED',
    score: 15,
    barClass: 'bg-light-completed dark:bg-dark-completed',
    debit: '-₹1,000.00',
    credit: '+₹1,000.00',
    idem: 'idem_inr_94a8f102_allow',
    rules: ['BASELINE_VELOCITY (+15)'],
  },
  hold: {
    tabLabel: '₹60,000 HOLD',
    http: 'HTTP 202',
    amount: '₹60,000.00',
    status: 'HOLD_FOR_REVIEW',
    score: 55,
    barClass: 'bg-light-hold dark:bg-dark-hold',
    debit: 'PENDING_HOLD',
    credit: 'PENDING_HOLD',
    idem: 'idem_inr_31c0e884_hold',
    rules: ['HIGH_SINGLE_TRANSFER (+35)', 'ELEVATED_TXN_VELOCITY (+20)'],
  },
  block: {
    tabLabel: '₹2,50,000 BLOCK',
    http: 'HTTP 403',
    amount: '₹2,50,000.00',
    status: 'BLOCK',
    score: 85,
    barClass: 'bg-light-block dark:bg-dark-block',
    debit: '₹0.00 (NO_MOVE)',
    credit: '₹0.00 (NO_MOVE)',
    idem: 'idem_inr_77b4d219_block',
    rules: ['EXTREME_SINGLE_TRANSFER (+55)', 'HIGH_HOURLY_VOLUME (+25)', 'FAN_OUT_RECIPIENTS (+25)'],
  },
};

export function SettlementDocket() {
  const [presetKey, setPresetKey] = useState<PresetKey>('allow');
  const data = PRESETS[presetKey];

  return (
    <article className="overflow-hidden rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface">
      <header className="flex flex-col gap-2 border-b border-light-border dark:border-dark-border bg-light-surface-recessed dark:bg-dark-surface-recessed px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
            Settlement &amp; Triage Docket
          </span>
          <span className="font-mono text-[11px] font-medium tabular-nums text-light-on-surface dark:text-dark-on-surface">
            {data.http}
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Transfer evaluation preview"
          className="grid grid-cols-3 gap-1 rounded-sm border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas p-1"
        >
          {(Object.keys(PRESETS) as PresetKey[]).map((key) => {
            const active = key === presetKey;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPresetKey(key)}
                className={
                  active
                    ? 'rounded-sm bg-light-primary dark:bg-dark-primary px-2 py-1 font-mono text-[11px] font-medium tabular-nums text-light-on-primary dark:text-dark-on-primary transition-colors duration-100'
                    : 'rounded-sm px-2 py-1 font-mono text-[11px] font-medium tabular-nums text-light-secondary-ink dark:text-dark-secondary-ink transition-colors duration-100 hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }
              >
                {PRESETS[key].tabLabel}
              </button>
            );
          })}
        </div>
      </header>

      <div className="flex flex-col gap-4 p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="mb-1 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
              Transfer Amount
            </p>
            <p className="font-mono text-[20px] font-semibold leading-[26px] tracking-[-0.02em] tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {data.amount}
            </p>
          </div>
          <StatusBadge status={data.status} />
        </div>

        <div className="flex flex-col gap-2 rounded-sm border border-light-border dark:border-dark-border bg-light-surface-recessed dark:bg-dark-surface-recessed p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
              Velocity Risk Score
            </span>
            <span className="font-mono text-[13px] font-medium tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {data.score} / 100
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-sm border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas">
            <div
              className={`h-full transition-all duration-200 ${data.barClass}`}
              style={{ width: `${data.score}%` }}
            />
          </div>
          <div className="flex flex-wrap gap-1 pt-1">
            {data.rules.map((rule) => (
              <span
                key={rule}
                className="rounded-sm border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface px-2 py-0.5 font-mono text-[11px] text-light-secondary-ink dark:text-dark-secondary-ink"
              >
                {rule}
              </span>
            ))}
          </div>
        </div>

        <div className="divide-y divide-light-border dark:divide-dark-border rounded-sm border border-light-border dark:border-dark-border">
          <div className="flex items-center justify-between gap-2 px-4 py-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
              DEBIT · SRC_WALLET
            </span>
            <span className="font-mono text-[13px] font-medium tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {data.debit}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 px-4 py-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
              CREDIT · DST_WALLET
            </span>
            <span className="font-mono text-[13px] font-medium tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {data.credit}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 bg-light-surface-recessed dark:bg-dark-surface-recessed px-4 py-2">
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
              Net Ledger Variance
            </span>
            <span className="font-mono text-[13px] font-medium tabular-nums text-light-on-completed-container dark:text-dark-on-completed-container">
              ₹0.00
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-light-border dark:border-dark-border pt-3">
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
            IDEMPOTENCY_KEY
          </span>
          <code className="font-mono text-[11px] tabular-nums text-light-on-surface dark:text-dark-on-surface">
            {data.idem}
          </code>
        </div>
      </div>
    </article>
  );
}
