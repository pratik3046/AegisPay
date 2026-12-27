import 'dotenv/config';
import { db } from '@/db';
import { redis } from '@/db/redis';
import { RISK_EXPLAIN_QUEUE, type RiskExplainJob } from '@/risk/queue';

function formatInr(paiseStr: string): string {
  const rupees = Number(BigInt(paiseStr)) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(rupees);
}

function buildFallbackExplanation(job: RiskExplainJob): string {
  const amount = formatInr(job.amountPaise);
  const hourly = formatInr(job.signals.amountPaiseLastHour);
  const rules = job.signals.triggeredRules.join(', ') || 'none';

  return (
    `Flagged ${amount} transfer (score ${job.score}/100, ${job.decision}). ` +
    `Triggered rules: ${rules}. ` +
    `Last-hour velocity: ${job.signals.txnsLastMinute} txns/min, ${hourly} sent in the past hour, ` +
    `${job.signals.uniqueRecipientsLastHour} unique recipient(s). ` +
    `Verify sender intent before approving.`
  );
}

async function generateExplanation(job: RiskExplainJob): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn('GEMINI_API_KEY is missing in .env; using fallback explanation.');
    return buildFallbackExplanation(job);
  }

  const prompt = [
    'You are a concise payment risk analyst.',
    'Explain in 2 plain-English sentences why this transfer was held for manual review and what the ops reviewer should verify.',
    JSON.stringify({
      amount: formatInr(job.amountPaise),
      score: job.score,
      decision: job.decision,
      triggeredRules: job.signals.triggeredRules,
      txnsLastMinute: job.signals.txnsLastMinute,
      hourlyVolume: formatInr(job.signals.amountPaiseLastHour),
      uniqueRecipientsLastHour: job.signals.uniqueRecipientsLastHour,
    }),
  ].join('\n');

  try {
    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: prompt }],
            },
          ],
        }),
        signal: AbortSignal.timeout(15000),
      }
    );

    if (!res.ok) {
      const errBody = await res.text();
      console.error(`Gemini API error (${res.status}):`, errBody);
      return buildFallbackExplanation(job);
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) {
      console.warn('Gemini returned empty text; using fallback.');
      return buildFallbackExplanation(job);
    }
    return text;
  } catch (err) {
    console.error('Gemini fetch failed:', err);
    return buildFallbackExplanation(job);
  }
}

async function runWorker() {
  console.log(`Risk explainer worker listening on "${RISK_EXPLAIN_QUEUE}"...`);

  while (true) {
    const item = await redis.brpop(RISK_EXPLAIN_QUEUE, 0);
    if (!item) continue;

    const [, payload] = item;
    let job: RiskExplainJob;

    try {
      job = JSON.parse(payload) as RiskExplainJob;
    } catch {
      console.error('Skipping malformed queue payload:', payload);
      continue;
    }

    const explanation = await generateExplanation(job);

    await db
      .updateTable('risk_assessments')
      .set({ llm_explanation: explanation })
      .where('id', '=', job.assessmentId)
      .execute();

    console.log(`Updated llm_explanation for assessment ${job.assessmentId}`);
  }
}

runWorker().catch((err) => {
  console.error('Worker crashed:', err);
  process.exit(1);
});