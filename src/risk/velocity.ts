import { redis } from '@/db/redis';

export interface VelocityMetrics {
  txnsLastMinute: number;
  amountPaiseLastHour: bigint;
  uniqueRecipientsLastHour: number;
}

export async function recordAndMeasureVelocity(
  fromWalletId: string,
  toWalletId: string,
  amountPaise: bigint
): Promise<VelocityMetrics> {
  const now = Date.now();
  const oneMinuteAgo = now - 60_000;
  const oneHourAgo = now - 3_600_000;

  const txnKey = `risk:vel:txns:${fromWalletId}`;
  const amtKey = `risk:vel:amt:${fromWalletId}`;
  const recipKey = `risk:vel:recip:${fromWalletId}`;

  const memberId = `${now}-${Math.random().toString(36).slice(2, 8)}`;

  const pipeline = redis.pipeline();

  // 1. Transfer count in last 60 seconds (sliding window)
  pipeline.zadd(txnKey, now, memberId);
  pipeline.zremrangebyscore(txnKey, 0, oneMinuteAgo);
  pipeline.zcard(txnKey);
  pipeline.expire(txnKey, 120);

  // 2. Total amount sent in last 60 minutes
  pipeline.zadd(amtKey, now, `${memberId}:${amountPaise.toString()}`);
  pipeline.zremrangebyscore(amtKey, 0, oneHourAgo);
  pipeline.zrange(amtKey, 0, -1);
  pipeline.expire(amtKey, 7200);

  // 3. Unique recipients in last 60 minutes
  pipeline.zadd(recipKey, now, toWalletId);
  pipeline.zremrangebyscore(recipKey, 0, oneHourAgo);
  pipeline.zcard(recipKey);
  pipeline.expire(recipKey, 7200);

  const results = await pipeline.exec();
  if (!results) {
    throw new Error('REDIS_PIPELINE_FAILED');
  }

  const txnsLastMinute = Number(results[2]?.[1] ?? 0);
  const rawAmounts = (results[6]?.[1] as string[]) ?? [];
  const uniqueRecipientsLastHour = Number(results[10]?.[1] ?? 0);

  let amountPaiseLastHour = BigInt(0);
  for (const entry of rawAmounts) {
    const [, paiseStr] = entry.split(':');
    if (paiseStr) {
      amountPaiseLastHour += BigInt(paiseStr);
    }
  }

  return {
    txnsLastMinute,
    amountPaiseLastHour,
    uniqueRecipientsLastHour,
  };
}