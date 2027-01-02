// What an agent's chat stopped on, read from its own blocks: the newest turn failed and nothing came after it. For StateNote, which says it
// at the message box in place of the row in the talk. Pure: it reads, and decides nothing about what may be sent (the box's own rules do).
import type { ConvSnapshot } from '../agent/source';
import { timerAgain } from '../agent/timerMessage';

export interface StoppedTurn {
  /** What to send to try again: what the person had asked, or for a schedule's run a request in words. */
  text: string;
  /** It carried files: only the person can attach those again, so its words go into the box and are not sent. */
  files: boolean;
  /** What the host says about the failure, ready to show; '' when only its steps say that it failed. */
  why: string;
  /** It met its model's limit. */
  limit: boolean;
  /** The row that says so in the talk, to be left out there; null: none. */
  row: string | null;
  /** The last thing it did, where that failed too: what it was, and what its tool answered. Each is one short line; a
   *  `command` can be a whole script, so it is no part of a sentence. */
  step?: { name: string; why: string; command: boolean };
}

/** The first line that says something, cut at `max` signs. */
function oneLine(text: string, max: number): string {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const all = [...(lines[0] ?? '')], cut = all.length > max;
  return cut || lines.length > 1 ? all.slice(0, max).join('').trimEnd() + '…' : all.join('');
}

/** The newest step of a trail that failed with a reason; undefined where the newest one did not fail. */
function failedStep(b: Extract<ConvSnapshot['blocks'][number], { k: 'steps' }>): StoppedTurn['step'] {
  const last = b.rows.filter((r) => r.kind !== 'note').at(-1);
  const why = last?.why?.trim();
  if (last?.state !== 'failed' || !why) return undefined;
  // `text` is the summary with its line breaks kept: a script's first line is read from it.
  const name = (last.text ?? last.summary)?.trim() || last.verb, command = name.startsWith('$ ');
  // "failed: error: Out of memory" says it twice.
  return { name: oneLine(command ? name.slice(2) : name, command ? 120 : 60), why: oneLine(why.replace(/^error:\s*(?=\S)/i, ''), 160), command };
}

/** Null while the newest turn did not fail, and where the failure has a way on of its own: a message with its own Send again or Retry, a
 *  sign-in, a payment, a link. */
export function stoppedTurn(snap: Pick<ConvSnapshot, 'blocks'>): StoppedTurn | null {
  const { blocks } = snap;
  let why = '', row: string | null = null, failed = false, limit = false, looked = false;
  let step: StoppedTurn['step'];
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i];
    if (!b) continue;
    if (b.k === 'user') return failed && !b.actions?.length && b.text.trim() ? { text: timerAgain(b.text, b.sender), files: (b.files?.length ?? 0) > 0, why, limit, row, ...(step ? { step } : {}) } : null;
    // Only what came right before the failure: words the agent wrote after a step say more than that step.
    if (!looked && (b.k === 'steps' || b.k === 'reply')) { looked = true; if (b.k === 'steps') step = failedStep(b); }
    if (b.k === 'line') {
      if (b.signIn || b.credit || b.link || b.ways) return null;
      // A workflow run's failure is its own.
      if (b.end?.state === 'failed' || (b.tone === 'bad' && !b.end && !b.run)) {
        if (!failed) { why = b.text; row = b.key; }
        failed = true;
        limit ||= b.limit === true;
      }
    }
    if (b.k === 'reply' && !failed) return null;
  }
  return null;
}
