// What the outline of a Bot's talk says (kit/chat Outline): each message of the person's with where it stands, read from the log's own
// rows, and the rows that are left when only the results are read. Nothing guessed.
import { answerStart, type AskState } from '@kit/chat/outline.pure';
import type { OutlineItem } from '@kit/chat/Outline';
import { endedBy, replyBody } from '@kit/agent/messageText';
import { mentionsSpoken } from '@kit/mention/mention.pure';
import type { LogRow } from '../data';

type Row = Pick<LogRow, 'seq' | 'kind' | 'text' | 'at' | 'peer' | 'files'>;

/** The person's own message: one another Bot wrote is a row of the Bot's. */
export const isAsk = (r: Pick<LogRow, 'kind' | 'peer'>): boolean => r.kind === 'user' && !r.peer;

/** Each message of the person's with every row up to their next one. What stands before the first belongs to none. */
function asksOf<R extends Row>(rows: readonly R[]): { ask: R; then: R[] }[] {
  const out: { ask: R; then: R[] }[] = [];
  for (const r of rows) {
    if (isAsk(r)) out.push({ ask: r, then: [] });
    else out.at(-1)?.then.push(r);
  }
  return out;
}

/** A Bot's words without the agent's own closing line (kit messageText.ts), where that line says the answer was stopped, by somebody or
 *  by the next message. A line with any other reason stays in them. */
export function stoppedOf(all: string): { words: string; stopped: boolean } {
  const { text, code } = replyBody(all);
  return code !== undefined && endedBy(code) ? { words: text, stopped: true } : { words: all, stopped: false };
}

const isAnswer = (r: Row): boolean => r.kind === 'bot' && !r.peer;
const ENDED: Partial<Record<LogRow['kind'], AskState>> = { error: 'failed', provider: 'failed', stop: 'stopped' };

function stateOf(then: readonly Row[]): AskState {
  for (let i = then.length - 1; i >= 0; i -= 1) {
    const r = then[i] as Row;
    if (isAnswer(r)) return stoppedOf(r.text).stopped ? 'stopped' : 'done';
    const ended = ENDED[r.kind];
    if (ended) return ended;
  }
  return 'done';
}

export interface TalkEnd {
  /** What the newest message waits for: the person's answer, or the Bot, which is at work. */
  open: 'needs' | 'running' | null;
  /** The message the Bot has not begun yet. */
  queued: number | null;
}

/** `say`: a row's words as the log shows them. */
export function outlineOf(rows: readonly Row[], end: TalkEnd, say: (text: string) => string): OutlineItem[] {
  return asksOf(rows).map(({ ask, then }, i, all) => {
    const text = say(mentionsSpoken(ask.text)).trim() || (ask.files ?? []).map((f) => f.name).join(', ');
    const answer = then.findLast(isAnswer);
    return {
      key: String(ask.seq), text, answer: answer ? answerStart(text, say(stoppedOf(answer.text).words)) : '',
      state: ask.seq === end.queued ? 'queued' : i === all.length - 1 && end.open ? end.open : stateOf(then),
      at: Date.parse(ask.at) || 0,
    };
  });
}

/** Only the results: each message with the Bot's last answer to it, or with what ended it. */
export function resultsOf<R extends Row>(rows: readonly R[]): R[] {
  return asksOf(rows).flatMap(({ ask, then }) => {
    const end = then.findLast(isAnswer) ?? then.findLast((r) => ENDED[r.kind] !== undefined);
    return end ? [ask, end] : [ask];
  });
}
