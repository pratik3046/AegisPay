import type { VelocityMetrics } from './velocity';

export type RiskDecision = 'ALLOW' | 'HOLD_FOR_REVIEW' | 'BLOCK';

export interface RiskEvaluation {
  score: number;
  decision: RiskDecision;
  signals: {
    amountPaise: string;
    txnsLastMinute: number;
    amountPaiseLastHour: string;
    uniqueRecipientsLastHour: number;
    triggeredRules: string[];
  };
}

const HIGH_SINGLE_AMOUNT_PAISE = BigInt(5_000_000);     // ₹50,000
const EXTREME_SINGLE_AMOUNT_PAISE = BigInt(20_000_000); // ₹2,00,000
const HOURLY_VOLUME_THRESHOLD_PAISE = BigInt(10_000_000); // ₹1,00,000

export function evaluateRisk(
  amountPaise: bigint,
  velocity: VelocityMetrics
): RiskEvaluation {
  let score = 0;
  const triggeredRules: string[] = [];

  if (amountPaise >= EXTREME_SINGLE_AMOUNT_PAISE) {
    score += 55;
    triggeredRules.push('EXTREME_SINGLE_TRANSFER (>= ₹2,00,000)');
  } else if (amountPaise >= HIGH_SINGLE_AMOUNT_PAISE) {
    score += 35;
    triggeredRules.push('HIGH_SINGLE_TRANSFER (>= ₹50,000)');
  }

  if (velocity.txnsLastMinute >= 5) {
    score += 40;
    triggeredRules.push(`HIGH_TXN_VELOCITY (${velocity.txnsLastMinute} txns/min)`);
  } else if (velocity.txnsLastMinute >= 3) {
    score += 20;
    triggeredRules.push(`ELEVATED_TXN_VELOCITY (${velocity.txnsLastMinute} txns/min)`);
  }

  if (velocity.amountPaiseLastHour >= HOURLY_VOLUME_THRESHOLD_PAISE) {
    score += 25;
    triggeredRules.push('HIGH_HOURLY_VOLUME (>= ₹1,00,000/hr)');
  }

  if (velocity.uniqueRecipientsLastHour >= 4) {
    score += 25;
    triggeredRules.push(
      `FAN_OUT_RECIPIENTS (${velocity.uniqueRecipientsLastHour} unique recipients/hr)`
    );
  }

  score = Math.min(score, 100);

  let decision: RiskDecision = 'ALLOW';
  if (score >= 80) {
    decision = 'BLOCK';
  } else if (score >= 40) {
    decision = 'HOLD_FOR_REVIEW';
  }

  return {
    score,
    decision,
    signals: {
      amountPaise: amountPaise.toString(),
      txnsLastMinute: velocity.txnsLastMinute,
      amountPaiseLastHour: velocity.amountPaiseLastHour.toString(),
      uniqueRecipientsLastHour: velocity.uniqueRecipientsLastHour,
      triggeredRules,
    },
  };
}