export type TransactionStatus =
  | 'PENDING'
  | 'HOLD_FOR_REVIEW'
  | 'COMPLETED'
  | 'FAILED'
  | 'REVERSED';

const ALLOWED_TRANSITIONS: Record<TransactionStatus, readonly TransactionStatus[]> = {
  PENDING: ['HOLD_FOR_REVIEW', 'COMPLETED', 'FAILED'],
  HOLD_FOR_REVIEW: ['COMPLETED', 'FAILED'],
  COMPLETED: ['REVERSED'],
  FAILED: [],
  REVERSED: [],
};

export function canTransition(
  from: TransactionStatus,
  to: TransactionStatus
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertTransition(
  from: TransactionStatus,
  to: TransactionStatus
): void {
  if (!canTransition(from, to)) {
    throw new Error(`INVALID_STATE_TRANSITION:${from}->${to}`);
  }
}