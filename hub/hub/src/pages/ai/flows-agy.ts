// Antigravity's sign-in in the setup terminal (agyLink.ts reads what it printed). The terminal, its attach wait and the
// typed command are Claude Code's own machinery (flows-claude.ts typeSetup with the agent's checked command); this file
// adds the two steps Antigravity's sign-in has of its own: reading its marker lines, and typing the pasted code once the
// sign-in waits for it. Nothing here keeps or logs the address or the code.
import { isStale, isUnknown, type Api, type TermOwned } from './api';
import { agyCodeOf, agyLoginOf, agyLogoutOf, type AgyLogin } from './agyLink';
import { ENTER_PAUSE_MS, type CodeResult } from './flows-claude';

/** One read of the setup terminal's output for the sign-in of `command` (agyLoginOf): 'read' with what it printed,
 *  'unread' when it could not be read, 'stale'. Reads only. */
export async function readAgyLogin(t: Pick<Api, 'termRaw'>, owned: TermOwned, command: string, signal?: AbortSignal): Promise<{ state: 'read'; login: AgyLogin } | { state: 'unread' | 'stale' }> {
  const r = await (signal ? t.termRaw(owned, signal) : t.termRaw(owned));
  if (isStale(r)) return { state: 'stale' };
  if (!r.ok || typeof r.body !== 'string') return { state: 'unread' };
  return { state: 'read', login: agyLoginOf(r.body, command) };
}

/** sendAgyCode's answer: flows-claude.ts CodeResult, plus 'ended': the code was typed, then the sign-in stopped asking for
 *  it before Enter (its timeout, or ^C), so Enter was not pressed; and 'unread': the code was typed, then the terminal could
 *  not be read before Enter, so Enter was not pressed and nothing says whether the sign-in still asks (never "press Enter":
 *  at a shell prompt that would run the code); and 'spent': the run at the paste prompt already had a code (nothing typed). */
export type AgyCodeResult = CodeResult | 'ended' | 'unread' | 'spent';

/** The sign-in run a read saw, as a short key: a hash of its sign-in address (the address itself is never kept), or
 *  'none' while no address is shown. Each run prints a new address. */
export function agyRunKey(url: string | null): string {
  if (url === null) return 'none';
  let h = 0x811c9dc5;
  for (let i = 0; i < url.length; i += 1) {
    h ^= url.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `r${h.toString(16)}:${url.length}`;
}

/** The run each terminal's last code reached (agyRunKey), kept beside the terminal, not the assist: a remounted assist
 *  keeps Send closed for that run. Only the short key is kept, never the address. */
export const agySpent = new WeakMap<TermOwned, string>();

/** Types the pasted code (or callback address) into the setup terminal, then presses Enter: each written once, to the
 *  terminal this section owns, and only while the sign-in's last line is its paste prompt (else 'noPrompt', nothing
 *  typed: at a shell prompt the code would run as a command and stay in the shell's history). A value that is not a
 *  code's or the callback's shape is 'failed' before anything is read or typed. `run`: the run the first read saw
 *  (agyRunKey), the one the code is for. Once the code is written it is never 'noPrompt' (that answer keeps the code for a
 *  resend, which would type it twice): a read before Enter that fails is 'unread', and a prompt gone by then, or another
 *  run's, is 'ended' (Enter not pressed either way). One code per run: the run a code already reached in this terminal
 *  (agySpent) types nothing ('spent'), whatever the page shows; the run is claimed there before the code is written, and
 *  given back only on a definite refusal of that write, so an assist gone mid-send (remounted) still finds it. Other
 *  results as flows-claude.ts sendCode. */
export async function sendAgyCode(t: Pick<Api, 'termWrite' | 'termRaw'>, owned: TermOwned, command: string, text: string, sleep: (ms: number) => Promise<void>, left: () => boolean = () => false): Promise<{ r: AgyCodeResult; run: string | null }> {
  const code = agyCodeOf(text);
  if (code === null) return { r: 'failed', run: null };
  if (left()) return { r: 'stale', run: null };
  const at = await t.termRaw(owned);
  if (isStale(at)) return { r: 'stale', run: null };
  if (!at.ok || typeof at.body !== 'string') return { r: 'noPrompt', run: null };
  const first = agyLoginOf(at.body, command);
  if (!first.atPaste) return { r: 'noPrompt', run: null };
  const run = agyRunKey(first.url);
  const spent = agySpent.get(owned);
  if (spent !== undefined && run === spent) return { r: 'spent', run: null };
  if (left()) return { r: 'stale', run: null };
  agySpent.set(owned, run);
  const w = await t.termWrite(owned, code, false);
  if (isStale(w)) return { r: 'stale', run };
  if (isUnknown(w)) return { r: 'unknown', run };
  if (!w.ok) {
    if (agySpent.get(owned) === run) {
      if (spent === undefined) agySpent.delete(owned);
      else agySpent.set(owned, spent);
    }
    return { r: 'failed', run: null };
  }
  await sleep(ENTER_PAUSE_MS);
  if (left()) return { r: 'stale', run };
  // The sign-in may have ended while the code was typed (its timeout, or ^C): Enter only at the same run's paste prompt
  // still, never at a shell prompt, where the code would run as a command and stay in its history.
  const before = await t.termRaw(owned);
  if (isStale(before)) return { r: 'stale', run };
  if (!before.ok || typeof before.body !== 'string') return { r: 'unread', run };
  const now = agyLoginOf(before.body, command);
  if (!now.atPaste || agyRunKey(now.url) !== run) return { r: 'ended', run };
  if (left()) return { r: 'stale', run };
  const e = await t.termWrite(owned, '\r', false);
  if (isStale(e)) return { r: 'stale', run };
  return { r: e.ok ? 'sent' : isUnknown(e) ? 'unknown' : 'typed', run };
}

/** Whether Send may type a code now: one code per sign-in run. `spent`: the run (agyRunKey) a code last reached (typed,
 *  sent, ended, unread or unknown), undefined while none has. Only a different run opens Send again. */
export function agySendOpen(spent: string | undefined, url: string | null): boolean {
  return spent === undefined || spent !== agyRunKey(url);
}

/** The results after which a code reached the terminal (or may have): Send stays closed for that run (agySendOpen). */
export function agyCodeSpent(r: AgyCodeResult): boolean {
  return r === 'sent' || r === 'typed' || r === 'ended' || r === 'unread' || r === 'unknown';
}

/** One read of the sign-out run's outcome (agyLogoutOf): 'read' with it (null: none yet), 'unread', 'stale'. Reads only. */
export async function readAgyLogout(t: Pick<Api, 'termRaw'>, owned: TermOwned, command: string, signal?: AbortSignal): Promise<{ state: 'read'; outcome: 'ok' | 'failed' | null } | { state: 'unread' | 'stale' }> {
  const r = await (signal ? t.termRaw(owned, signal) : t.termRaw(owned));
  if (isStale(r)) return { state: 'stale' };
  if (!r.ok || typeof r.body !== 'string') return { state: 'unread' };
  return { state: 'read', outcome: agyLogoutOf(r.body, command) };
}
