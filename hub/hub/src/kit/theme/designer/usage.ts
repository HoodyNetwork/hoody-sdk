// The designer's cost line: the estimate before a message, and what the replies said after it. Every
// line is a strings.en.json key with its values; the panel only renders them. Unknown is never shown as zero, and
// "Free" only when the provider itself reported 0 for every try.
import type { Parsed } from './result';
import type { Line, UsageView } from './session';

/** "$0.12", or four decimals under a cent (a cent is not an amount to round a small cost to). */
export function amount(usd: number): string {
  return '$' + (usd >= 0.01 || usd === 0 ? usd.toFixed(2) : usd.toFixed(4));
}

/**
 * What the message's replies said. results: the parsed replies, one per admitted call that returned a valid body;
 * admitted: every call that reached the model (a failed or dropped one has no result but may still be charged).
 */
export function usageView(results: readonly Parsed[], admitted: number): UsageView {
  const lines: Line[] = [];
  const failed = Math.max(0, admitted - results.length);
  const known = results.filter((r) => r.cost.usd !== null);
  const sum = known.reduce((s, r) => s + (r.cost.usd as number), 0);
  if (results.length > 0) {
    // A try that reached the model but gave no reply may still be charged: the known costs are then a lower bound,
    // never "Free" or an exact amount.
    if (known.length < results.length || failed > 0) {
      lines.push(known.length === 0 ? { key: 'cost.unknown' } : { key: 'cost.atLeast', vars: { amount: amount(sum) } });
    } else if (known.every((r) => r.cost.source === 'provider')) {
      lines.push(sum === 0 ? { key: 'cost.free' } : { key: 'cost.provider', vars: { amount: amount(sum) } });
    } else {
      lines.push({ key: 'cost.estimated', vars: { amount: amount(sum) } });
    }
  }
  if (failed > 0) lines.push({ key: 'cost.failedTry' });
  if (results.length > 0) {
    const t = results.reduce(
      (a, r) => ({ input: a.input + r.usage.input, output: a.output + r.usage.output, cached: a.cached + r.usage.cacheRead, reasoning: a.reasoning + (r.usage.reasoning ?? 0) }),
      { input: 0, output: 0, cached: 0, reasoning: 0 },
    );
    lines.push({ key: 'cost.tokens', vars: { input: String(t.input), output: String(t.output), cached: String(t.cached), reasoning: String(t.reasoning) } });
    // Only the last attempt's usage reaches the result when the adapter resent an incomplete response.
    lines.push({ key: 'cost.retryNote' });
  }
  return { lines };
}

export interface EstimateInput {
  /** USD per million tokens, or null when the row lists no price. */
  price: { in: number; out: number } | null;
  /** UTF-8 bytes of the first call's system prompt plus messages. */
  inputBytes: number;
  /** The output cap that will be (or, from an earlier reply, was) applied. */
  maxTokens: number;
  /** The largest reply that is echoed back in a repair (TEXT_LIMITS.proposal). */
  replyBytes: number;
}

/** Input bytes per token assumed for the estimate (a guess, which is why the line says "Estimate"). */
export const BYTES_PER_TOKEN = 3;
/** The repair line's allowance, in bytes. */
const REPAIR_LINE_BYTES = 200;

/** "Estimate: about $X" for the worst case of one message: the first call and one repair carrying the first reply. */
export function estimateLine(e: EstimateInput): Line {
  if (!e.price) return { key: 'estimate.unlisted' };
  const in1 = Math.ceil(e.inputBytes / BYTES_PER_TOKEN);
  const in2 = Math.ceil((e.inputBytes + e.replyBytes + REPAIR_LINE_BYTES) / BYTES_PER_TOKEN);
  const usd = ((in1 + in2) * e.price.in + 2 * e.maxTokens * e.price.out) / 1e6;
  return usd < 0.01 ? { key: 'estimate.underCent' } : { key: 'estimate.price', vars: { amount: amount(usd) } };
}
