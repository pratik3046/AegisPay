export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toUpperCase();

  let containerClass =
    'bg-light-surface-recessed dark:bg-dark-surface-recessed text-light-secondary-ink dark:text-dark-secondary-ink';
  let dotClass = 'bg-light-muted-ink dark:bg-dark-muted-ink';

  if (normalized === 'COMPLETED' || normalized === 'MATCHED' || normalized === 'ALLOW' || normalized === 'APPROVED') {
    containerClass =
      'bg-light-completed-container dark:bg-dark-completed-container text-light-on-completed-container dark:text-dark-on-completed-container';
    dotClass = 'bg-light-completed dark:bg-dark-completed';
  } else if (normalized === 'HOLD_FOR_REVIEW' || normalized === 'OPEN') {
    containerClass =
      'bg-light-hold-container dark:bg-dark-hold-container text-light-on-hold-container dark:text-dark-on-hold-container';
    dotClass = 'bg-light-hold dark:bg-dark-hold';
  } else if (normalized === 'BLOCK' || normalized === 'FAILED' || normalized === 'DISCREPANCY' || normalized === 'REJECTED') {
    containerClass =
      'bg-light-block-container dark:bg-dark-block-container text-light-on-block-container dark:text-dark-on-block-container';
    dotClass = 'bg-light-block dark:bg-dark-block';
  } else if (normalized === 'PENDING') {
    containerClass =
      'bg-light-pending-container dark:bg-dark-pending-container text-light-on-pending-container dark:text-dark-on-pending-container';
    dotClass = 'bg-light-pending dark:bg-dark-pending';
  } else if (normalized === 'REVERSED') {
    containerClass =
      'bg-light-reversed-container dark:bg-dark-reversed-container text-light-on-reversed-container dark:text-dark-on-reversed-container';
    dotClass = 'bg-light-reversed dark:bg-dark-reversed';
  }

  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm border border-light-border dark:border-dark-border px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] ${containerClass}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} />
      <span>{normalized}</span>
    </span>
  );
}
