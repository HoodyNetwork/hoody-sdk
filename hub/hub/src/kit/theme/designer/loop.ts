// The designer's per-message driver. One person message makes at most MAX_ADMITTED admitted
// completions (the first, and one repair) and at most MAX_DOWNGRADES format downgrades. A downgrade is the agent's
// pre-call refusal of the response format (400 unsupported_setting naming response_format): the model was not called,
// so it costs nothing and is not an admitted completion. The same pre-call refusal of max_tokens is not admitted either;
// it ends the message 'uncapped'. Every other answer to a sent call (a result, any other
// refusal, a failure, a cancel) is admitted. isCurrent() is asked before every send and after every answer; once it
// says no, the run ends "stale" and sends nothing more, and a late answer is dropped.
import { hintFor } from './codes';
import { stripOneFence } from './fence';
import { parseResult, type Format, type Parsed } from './result';
import { classify, type EndKey } from './stops';

export const MAX_ADMITTED = 2;
export const MAX_DOWNGRADES = 2;
export const DEFAULT_CHAIN: readonly Format[] = ['json_schema', 'json_object', 'none'];
/** The assistant turn sent in place of a reply that is not echoed (cut, blank, or over the byte limit). */
export const PLACEHOLDER = '(answer cut off)';
export const TRUNCATED_LINE = 'refused: text:too-big at /; send a shorter whole document.';
/** The repair line for a refused reading: the code, its path and what to fix (codes.ts, one table keyed by code). */
export const repairLine = (code: string, path: string): string => `refused: ${code} at ${path || '/'} (${hintFor(code)}); send the whole document again.`;

export type Msg = { role: 'user' | 'assistant'; content: string };
export type CallOutcome =
  | { k: 'ok'; body: unknown }
  | { k: 'refused'; status: number; code?: string; details?: Readonly<Record<string, unknown>> }
  | { k: 'failed'; cls: 'transport' | 'timeout' | 'cancel' | 'unknown' };
export type Reading<D> = { ok: true; doc: D } | { ok: false; code: string; path: string };

export interface RunOptions<D> {
  spec: string;
  maxTokens: number;
  /** The largest raw reply echoed back in a repair (TEXT_LIMITS.proposal), in UTF-8 bytes. */
  echoLimitBytes: number;
  /** The conversation so far, ending with the person's message (role user). */
  history: readonly Msg[];
  chain?: readonly Format[];
  /** The format that last worked per model spec, for the panel's lifetime. */
  memory: Map<string, Format>;
  call(req: { messages: Msg[]; format: Format }): Promise<CallOutcome>;
  /** The theme reader in proposal mode, then the word rule. */
  read(text: string): Reading<D>;
  isCurrent(): boolean;
}

export type EndWhy = EndKey | 'refusedTwice' | 'malformed' | 'failed' | 'rejected' | 'ambiguous' | 'formatLimit' | 'noFormat' | 'uncapped';
/** `refusal`: the reader's last refusal of this message (the panel words it when the message ends refusedTwice). */
interface Counts { admitted: number; downgrades: number; results: Parsed[]; refusal?: { code: string; path: string } }
export type RunResult<D> = ({ k: 'card'; doc: D } | { k: 'end'; why: EndWhy } | { k: 'stale' }) & Counts;

const utf8 = (s: string): number => new TextEncoder().encode(s).length;
const settingRefusal = (o: CallOutcome, setting: string): boolean =>
  o.k === 'refused' && o.status === 400 && o.code === 'unsupported_setting' && o.details?.setting === setting;
const isFormatRefusal = (o: CallOutcome): boolean => settingRefusal(o, 'response_format');
/** The agent refused the output cap before calling the model: not admitted (nothing ran), and the message ends
 *  'uncapped' (the designer never sends a call without max_tokens). */
const isCapRefusal = (o: CallOutcome): boolean => settingRefusal(o, 'max_tokens');
/** Refused before the model was called: never an admitted completion. */
const preCall = (o: CallOutcome): boolean => isFormatRefusal(o) || isCapRefusal(o);

export async function runMessage<D>(o: RunOptions<D>): Promise<RunResult<D>> {
  const chain = o.chain ?? DEFAULT_CHAIN;
  const remembered = o.memory.get(o.spec);
  let at = remembered === undefined ? 0 : Math.max(0, chain.indexOf(remembered));
  let messages: Msg[] = [...o.history];
  const c: Counts = { admitted: 0, downgrades: 0, results: [] };
  const end = (why: EndWhy): RunResult<D> => ({ k: 'end', why, ...c });
  const stale = (): RunResult<D> => ({ k: 'stale', ...c });

  for (;;) {
    if (!o.isCurrent()) return stale();
    const format = chain[at] as Format;
    const out = await o.call({ messages, format });
    // A stale answer is dropped, but a call that reached the model still counts as admitted (it may be charged).
    if (!o.isCurrent()) {
      if (!preCall(out)) c.admitted++;
      return stale();
    }

    if (isFormatRefusal(out)) {
      if (c.downgrades >= MAX_DOWNGRADES) return end('formatLimit');
      if (at + 1 >= chain.length) return end('noFormat');
      c.downgrades++;
      at++;
      continue;
    }
    if (isCapRefusal(out)) return end('uncapped');
    c.admitted++;

    if (out.k === 'failed') return end('failed');
    if (out.k === 'refused') {
      // A 502 cannot tell a rejected schema from any other upstream failure: the next message for this model sends
      // no format (deterministic), and this message ends without a retry.
      if (out.status === 502 && format !== 'none') {
        o.memory.set(o.spec, 'none');
        return end('ambiguous');
      }
      return end('rejected');
    }

    const r = parseResult(out.body, { spec: o.spec, maxTokens: o.maxTokens, format });
    if (r.kind === 'malformed') return end('malformed');
    c.results.push(r);
    o.memory.set(o.spec, format);

    const v = classify(r);
    if (v.k === 'end') return end(v.key);

    let assistant: string;
    let line: string;
    if (v.k === 'repair-truncated') {
      assistant = PLACEHOLDER;
      line = TRUNCATED_LINE;
      c.refusal = { code: 'text:too-big', path: '' };
    } else {
      const reading = o.read(stripOneFence(v.text));
      if (reading.ok) return { k: 'card', doc: reading.doc, ...c };
      // The echo is measured as it travels: JSON-escaped in the request body (a quote or a control character takes
      // two to six bytes there), so the repair's body stays inside the room the caller kept for it.
      assistant = v.text.trim() !== '' && utf8(JSON.stringify(v.text)) - 2 <= o.echoLimitBytes ? v.text : PLACEHOLDER;
      line = repairLine(reading.code, reading.path);
      c.refusal = { code: reading.code, path: reading.path };
    }
    if (c.admitted >= MAX_ADMITTED) return end('refusedTwice');
    messages = [...o.history, { role: 'assistant', content: assistant }, { role: 'user', content: line }];
  }
}
