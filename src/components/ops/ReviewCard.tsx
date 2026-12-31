'use client';

import { StatusBadge } from '@/components/StatusBadge';
import { formatInrFromPaise, shortId } from '@/lib/money';

export interface ReviewItem {
  review_id: string;
  queue_status: string;
  transaction_id: string;
  idempotency_key: string;
  amount: string;
  currency: string;
  transaction_status: string;
  score: number;
  decision: string;
  signals: {
    amountPaise?: string;
    txnsLastMinute?: number;
    amountPaiseLastHour?: string;
    uniqueRecipientsLastHour?: number;
    triggeredRules?: string[];
  };
  llm_explanation: string | null;
  model_version: string;
}

interface ReviewCardProps {
  review: ReviewItem;
  busy: boolean;
  onCopy: (value: string, label?: string) => void;
  onReject: (review: ReviewItem) => void;
  onApprove: (review: ReviewItem) => void;
}

export function ReviewCard({
  review,
  busy,
  onCopy,
  onReject,
  onApprove,
}: ReviewCardProps) {
  const barColor =
    review.score >= 80
      ? 'bg-light-block dark:bg-dark-block'
      : review.score >= 40
      ? 'bg-light-hold dark:bg-dark-hold'
      : 'bg-light-completed dark:bg-dark-completed';

  const rules = review.signals?.triggeredRules ?? [];

  return (
    <article className="overflow-hidden rounded-md border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-light-border dark:border-dark-border bg-light-surface-recessed dark:bg-dark-surface-recessed px-5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onCopy(review.review_id, 'Review ID')}
            className="inline-flex items-center gap-1.5 rounded-sm border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface px-2 py-0.5 font-mono text-[11px] text-light-on-surface dark:text-dark-on-surface transition-colors duration-100 hover:border-light-border-strong dark:hover:border-dark-border-strong"
            title={review.review_id}
          >
            <span>{shortId(review.review_id, 12)}</span>
            <svg
              aria-hidden="true"
              width="11"
              height="11"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <rect width="14" height="14" x="8" y="8" rx="2" />
              <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
            </svg>
          </button>
          <StatusBadge status={review.transaction_status || 'HOLD_FOR_REVIEW'} />
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="h-2 w-20 overflow-hidden rounded-sm border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas">
              <div
                className={`h-full ${barColor}`}
                style={{ width: `${Math.min(Math.max(review.score, 0), 100)}%` }}
              />
            </div>
            <span className="font-mono text-[11px] font-medium tabular-nums text-light-on-hold-container dark:text-dark-on-hold-container">
              {review.score}/100
            </span>
          </div>
          <span className="font-mono text-[20px] font-semibold leading-[26px] tracking-[-0.02em] tabular-nums text-light-on-surface dark:text-dark-on-surface">
            {formatInrFromPaise(review.amount)}
          </span>
        </div>
      </header>

      <div className="flex flex-col gap-4 p-5">
        <div className="grid grid-cols-2 gap-3 rounded-sm border border-light-border dark:border-dark-border bg-light-canvas dark:bg-dark-canvas p-4 lg:grid-cols-4">
          <div>
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
              Idempotency Key
            </p>
            <button
              type="button"
              onClick={() => onCopy(review.idempotency_key, 'Idempotency Key')}
              className="mt-0.5 font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface hover:underline"
              title={review.idempotency_key}
            >
              {shortId(review.idempotency_key, 16)}
            </button>
          </div>
          <div>
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
              Velocity (1 min)
            </p>
            <p className="mt-0.5 font-mono text-[13px] font-medium tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {review.signals?.txnsLastMinute ?? 0} txns/min
            </p>
          </div>
          <div>
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
              Hourly Volume
            </p>
            <p className="mt-0.5 font-mono text-[13px] font-medium tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {review.signals?.amountPaiseLastHour
                ? formatInrFromPaise(review.signals.amountPaiseLastHour)
                : '₹0.00'}
            </p>
          </div>
          <div>
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
              Unique Recipients
            </p>
            <p className="mt-0.5 font-mono text-[13px] font-medium tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {review.signals?.uniqueRecipientsLastHour ?? 0} / hr
            </p>
          </div>
        </div>

        {rules.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {rules.map((rule) => (
              <span
                key={rule}
                className="rounded-sm border border-light-border dark:border-dark-border bg-light-surface-recessed dark:bg-dark-surface-recessed px-2 py-0.5 font-mono text-[11px] text-light-on-surface dark:text-dark-on-surface"
              >
                {rule}
              </span>
            ))}
          </div>
        )}

        <div className="rounded-sm border border-light-border dark:border-dark-border bg-light-surface-recessed dark:bg-dark-surface-recessed p-4">
          <p className="mb-1 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-light-secondary-ink dark:text-dark-secondary-ink">
            {review.llm_explanation
              ? `AI Risk Brief · ${review.model_version}`
              : 'Generating AI risk explanation...'}
          </p>
          {review.llm_explanation ? (
            <p className="text-[13px] leading-[19px] text-light-on-surface dark:text-dark-on-surface">
              {review.llm_explanation}
            </p>
          ) : (
            <div className="flex flex-col gap-2 pt-1">
              <div className="h-3 w-3/4 rounded-sm bg-light-border dark:bg-dark-border" />
              <div className="h-3 w-1/2 rounded-sm bg-light-border dark:bg-dark-border" />
            </div>
          )}
        </div>
      </div>

      <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-light-border dark:border-dark-border px-5 py-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => onReject(review)}
          className="rounded-sm border border-light-border-strong dark:border-dark-border-strong bg-light-surface dark:bg-dark-surface px-3.5 py-1.5 text-[13px] font-medium text-light-on-block-container dark:text-dark-on-block-container transition-colors duration-100 hover:bg-light-block-container dark:hover:bg-dark-block-container disabled:opacity-50"
        >
          Reject Transfer
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onApprove(review)}
          className="rounded-sm bg-light-primary dark:bg-dark-primary px-3.5 py-1.5 text-[13px] font-medium text-light-on-primary dark:text-dark-on-primary transition-colors duration-100 hover:bg-light-primary-hover dark:hover:bg-dark-primary-hover disabled:opacity-50"
        >
          Approve Transfer...
        </button>
      </footer>
    </article>
  );
}
