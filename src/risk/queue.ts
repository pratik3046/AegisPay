import { redis } from '@/db/redis';

export const RISK_EXPLAIN_QUEUE = 'risk:explain:queue';

export interface RiskExplainJob {
  assessmentId: string;
  transactionId: string;
  amountPaise: string;
  score: number;
  decision: 'ALLOW' | 'HOLD_FOR_REVIEW' | 'BLOCK';
  signals: {
    amountPaise: string;
    triggeredRules: string[];
    txnsLastMinute: number;
    amountPaiseLastHour: string;
    uniqueRecipientsLastHour: number;
  };
}

export async function enqueueRiskExplanation(job: RiskExplainJob): Promise<void> {
  await redis.lpush(RISK_EXPLAIN_QUEUE, JSON.stringify(job));
}