import type { ConvSnapshot } from '../source';
import { timerAgain } from '../timerMessage';

/** What the person asked in the last turn (a schedule's run: a request in words), where that turn failed and nothing came after it; null otherwise. A message that has its own
 *  "Send again" or "Retry", and a failure with its own way on (the plan's limit, a sign-in), are left to those. */
export function failedAsk(snap: ConvSnapshot): string | null {
  const { blocks } = snap;
  let failed = false;
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i];
    if (!b) continue;
    if (b.k === 'user') return failed && !b.actions?.length && b.text.trim() ? timerAgain(b.text, b.sender) : null;
    if (b.k === 'line' && (b.limit || b.signIn || b.credit || b.link || b.ways)) return null;
    // A saved answer that failed says so only by its tone; a workflow run's failure is its own.
    if (b.k === 'line' && (b.end?.state === 'failed' || (b.tone === 'bad' && !b.end && !b.run))) failed = true;
    if (b.k === 'reply' && !failed) return null;
  }
  return null;
}
