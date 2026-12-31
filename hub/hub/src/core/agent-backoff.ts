// agent-backoff.ts: the shell's background reads of a computer's agent step back while that computer asks for a password.
//
// Contract, in plain words:
//   - A computer is held once its agent's address answered 401 with the code AUTH_REQUIRED: an access rule on the
//     computer wants a password this browser does not hold. Only the shell's own background readers ask agentHeld(target)
//     before an automatic read and skip a held computer: the Bots badge (bots.ts), the AI chat attention (chat-attention.ts)
//     and the Agent button's running count (the Ask registry). Nothing else is gated: a read or a change a person starts
//     goes out at once, held or not.
//   - The hold lasts HOLD_STEPS_MS in turn: 5 minutes, then 10, then 20, then 30 for every later refusal. A refusal that
//     arrives while the computer is held neither lengthens the hold nor counts. When the time is up the next automatic
//     read goes out again; a refusal then takes the next step. The hold's own timer alone says when its time is up: the
//     wall clock is never read, so a clock set back or forward (or a computer asleep) neither keeps nor ends a hold.
//   - Any 2xx answer from that computer's agent (a person's read included) ends the hold and starts the steps again; so does
//     a login the person gave the Hub for the computer (endAgentHold, computer-login.ts).
//   - The key is the computer: project id and computer id. Memory only: nothing is stored or shared with another tab.
//     A generation bump (ctx.ts: realm switch, account change, sign-out) forgets every hold. An answer to a request sent
//     before that bump, or a refusal to a request sent before the computer's last 2xx, changes nothing (agentAnswerMark,
//     taken when the request goes out).
//   - noteAgentAnswer(target, status, code, mark) is told every HTTP answer of an agent call by kit.ts's exchange, and by
//     nothing else; for a 401, code is agentErrorCode(header, body text): the answer's X-Hoody-Error-Code header or its
//     body's `errorCode`, null when the two disagree or the body's field is not text.
//   - onAgentBackoff(fn) tells fn 'held', 'cleared' or 'expired' (one timer per hold); useAgentBackoffRev() re-renders on each.
import { useSyncExternalStore } from 'react';
import { gen, onBump, type Target } from './ctx';
import { isPlainRecord } from './shape';

/** How long each hold lasts, in order; the last one is the ceiling. */
export const HOLD_STEPS_MS: readonly number[] = Object.freeze([5, 10, 20, 30].map((m) => m * 60_000));
/** The code of the refusal that holds a computer. */
export const AUTH_REQUIRED = 'AUTH_REQUIRED';

export type AgentBackoffEvent = 'held' | 'cleared' | 'expired';
/** When a request went out: its generation and how many 2xx answers had been noted by then. */
export interface AgentAnswerMark { readonly gen: number; readonly seq: number }

// `timer`: armed while the hold lasts; its firing (or a 2xx, or a generation bump) ends the hold. The wall clock is never read.
interface Hold { steps: number; gen: number; timer: ReturnType<typeof setTimeout> | null }
const holds = new Map<string, Hold>();
// Each computer's last 2xx, as a count of every 2xx noted (seq): a refusal to a request sent before it is older news.
const lastOk = new Map<string, number>();
let seq = 0;
let rev = 0;
const listeners = new Set<(kind: AgentBackoffEvent) => void>();

/** The computer's key, or null when the target names none (two non-empty ids). */
function keyOf(t: Target | null | undefined): string | null {
  try {
    const p = t?.project?.id, c = t?.container?.id;
    return typeof p === 'string' && p !== '' && typeof c === 'string' && c !== '' ? JSON.stringify([p, c]) : null;
  } catch { return null; }
}

function emit(kind: AgentBackoffEvent): void {
  rev++;
  for (const l of [...listeners]) {
    try { l(kind); } catch { /* the listener's own */ }
  }
}

function heldNow(h: Hold | undefined): boolean {
  return !!h && h.gen === gen() && h.timer !== null;
}

/** The answer's refusal code: the X-Hoody-Error-Code header, else the body's `errorCode`; null when neither names one,
 *  when the body's field is there but not text, or when the two disagree. */
export function agentErrorCode(header: string | null | undefined, text: string | null | undefined): string | null {
  let body: string | undefined;
  if (typeof text === 'string' && text !== '') {
    let d: unknown;
    try { d = JSON.parse(text); } catch { d = undefined; }
    if (isPlainRecord(d) && Object.hasOwn(d, 'errorCode')) {
      if (typeof d.errorCode !== 'string') return null;
      body = d.errorCode;
    }
  }
  const h = typeof header === 'string' ? header : null;
  if (h !== null && body !== undefined && h !== body) return null;
  return h ?? body ?? null;
}

const answered = new Set<(computer: string) => void>();
/** Tells `fn` every 2xx of a computer's agent, by the computer's key: JSON of [project id, computer id]. */
export function onAgentAnswered(fn: (computer: string) => void): () => void {
  answered.add(fn);
  return () => { answered.delete(fn); };
}

/** Taken when an agent request goes out; noteAgentAnswer reads its answer against it. */
export function agentAnswerMark(): AgentAnswerMark {
  return Object.freeze({ gen: gen(), seq });
}

/** One HTTP answer of an agent call (kit.ts's exchange only): a 2xx ends the computer's hold, a 401 with the code
 *  AUTH_REQUIRED starts one unless it is held already. Every other answer changes nothing. */
export function noteAgentAnswer(t: Target | null | undefined, status: number, code: string | null, mark?: AgentAnswerMark): void {
  const k = keyOf(t);
  if (k === null) return;
  const m = mark ?? agentAnswerMark();
  // Sent before the last generation bump: that context's answers say nothing about this one.
  if (m.gen !== gen()) return;
  if (status >= 200 && status < 300) {
    lastOk.set(k, ++seq);
    for (const l of [...answered]) {
      try { l(k); } catch { /* the listener's own */ }
    }
    const h = holds.get(k);
    if (!h) return;
    holds.delete(k);
    // Still held (its timer armed): the hold ends now, and is told.
    if (h.timer !== null) { clearTimeout(h.timer); emit('cleared'); }
    return;
  }
  if (status !== 401 || code !== AUTH_REQUIRED) return;
  // A 2xx from this computer arrived after this request went out: the refusal is older than that answer.
  if ((lastOk.get(k) ?? 0) > m.seq) return;
  const was = holds.get(k);
  if (heldNow(was)) return;
  if (was && was.timer !== null) clearTimeout(was.timer);
  const steps = Math.min((was && was.gen === m.gen ? was.steps : 0) + 1, HOLD_STEPS_MS.length);
  const ms = HOLD_STEPS_MS[steps - 1] as number;
  const h: Hold = { steps, gen: m.gen, timer: null };
  h.timer = setTimeout(() => {
    if (holds.get(k) !== h) return;
    h.timer = null;
    emit('expired');
  }, ms);
  (h.timer as { unref?: () => void }).unref?.();
  holds.set(k, h);
  emit('held');
}

/** The person gave the Hub this computer's login (computer-login.ts): its hold ends and the steps start again. */
export function endAgentHold(t: Target): void { noteAgentAnswer(t, 200, null); }

/** True while the computer is held: the shell's background readers skip it. */
export function agentHeld(t: Target | null | undefined): boolean {
  const k = keyOf(t);
  return k !== null && heldNow(holds.get(k));
}

/** Tells `fn` every change: 'held', 'cleared' (a 2xx or a generation bump ended a hold), 'expired' (a hold's time ran out). */
export function onAgentBackoff(fn: (kind: AgentBackoffEvent) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

const subscribe = (l: () => void): (() => void) => onAgentBackoff(() => l());
const revNow = (): number => rev;
/** Counts the changes; a reader that asks agentHeld while it renders calls this to render again on each. */
export function useAgentBackoffRev(): number {
  return useSyncExternalStore(subscribe, revNow, revNow);
}

// A new context forgets every hold (the next account, realm or session starts from nothing).
onBump(() => {
  const had = [...holds.values()].some((h) => h.timer !== null);
  for (const h of holds.values()) if (h.timer !== null) clearTimeout(h.timer);
  holds.clear();
  lastOk.clear();
  if (had) emit('cleared');
});
