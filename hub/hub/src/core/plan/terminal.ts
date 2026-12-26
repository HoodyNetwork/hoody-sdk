// The computer's terminal as a plan's sign-in uses it: the routes, the pinned calls, opening a terminal the Hub owns,
// typing one fixed command into it, reading the sign-in link from its output and typing the pasted code once.
// The setup enters fixed commands with Enter pressed, so they run at once; the sign-in step prints a link the person follows.
// Every state is read back; a lost answer is "not confirmed".
// The command is typed only once the caller has drawn the terminal and its frame is attached (typeSetup `ready`,
// waitAttached): a program that prints before any screen is attached prints at the terminal's first size, and a
// narrower screen attached afterwards loses the last character of every row (a sign-in link missing letters).
// The sign-in link is also read from the terminal's own byte output (readSignInLink, claudeLink.ts) so the page can
// show it whole, and the code Claude gives back is typed for the person (sendCode).
import { agentRoutes } from '../agent/routes';
import { outcomeOf } from '../api';
import { capture } from '../ctx';
import { download } from '../kit-io';
import { GONE, isStale, isUnknown } from '../providers/api';
import { call } from '../providers/call';
import { obj } from '../providers/catalogue';
import type { Settled } from '../providers/types';
import { defineRoute, type CallInput, type Route } from '../routes';
import { BAND, inBand, inHeld } from '../run-open/index';
import { agyCodeOf, agyLoginOf, agyLogoutOf, type AgyLogin } from './agyLink';
import { atCodePrompt, signInLinkIn, sinceCommand } from './claudeLink';
import { COMMANDS, type ClaudeCode } from './read';

// ── the routes ────────────────────────────────────────────────────────────────────────────

const T = '/api/v1/terminal';
// Follow-ups reach a setup terminal in the launch band, or in the old band (15001-19999) one made before; a create
// only in the band (terminal and display ids up to 9999).
const term = (n: number) => n === 0 || inHeld(n);

/** Every request a plan's sign-in sends. */
export const planRoutes = {
  acp: agentRoutes.acp,
  acpEnabled: defineRoute({ method: 'PUT', path: '/acp/agents/claude/enabled', scope: 'agent', realm: 'realm', body: ['enabled'] }),
  acpAgyEnabled: defineRoute({ method: 'PUT', path: '/acp/agents/antigravity/enabled', scope: 'agent', realm: 'realm', body: ['enabled'] }),
  termCaps: defineRoute({ method: 'GET', path: `${T}/capabilities`, scope: 'kit', kit: 'terminal', index: 0 }),
  termSessions: defineRoute({ method: 'GET', path: `${T}/sessions`, scope: 'kit', kit: 'terminal', index: 0 }),
  termCreate: defineRoute({ method: 'POST', path: `${T}/create`, scope: 'kit', kit: 'terminal', index: (n: number) => inBand(n), query: ['terminal_id'], body: ['terminal_id', 'exclusive', 'user', 'wait_until_display'] }),
  termWait: defineRoute({ method: 'POST', path: `${T}/wait`, scope: 'kit', kit: 'terminal', index: term, body: ['mode', 'debounce_ms', 'timeout_ms'] }),
  termWrite: defineRoute({ method: 'POST', path: `${T}/write`, scope: 'kit', kit: 'terminal', index: term, body: ['input', 'enter'] }),
  // The terminal's own byte output (the sign-in link is read from it): a read, at most RAW_TAIL lines from its end.
  termRaw: defineRoute({ method: 'GET', path: `${T}/raw`, scope: 'kit', kit: 'terminal', index: term, query: ['terminal_id', 'format', 'tail'] }),
  termDelete: defineRoute({ method: 'DELETE', path: `${T}/:n`, scope: 'kit', kit: 'terminal', index: term, query: ['incarnation'] }),
} as const;

// ── the calls ─────────────────────────────────────────────────────────────────────────────

export interface TermOwned {
  n: number;
  inc: string;
}
export type TermTarget = NonNullable<CallInput['target']>;

/** The computer's terminal program, as a sign-in uses it. Every call settles and never rejects. */
export interface TermApi {
  termCaps(): Promise<Settled<unknown>>;
  termSessions(): Promise<Settled<unknown>>;
  termCreate(n: number, user: string): Promise<Settled<unknown>>;
  termWait(owned: TermOwned): Promise<Settled<unknown>>;
  /** Types `input` and presses Enter after it; with `enter` false only `input` is typed (a carriage return is a key). */
  termWrite(owned: TermOwned, input: string, enter?: boolean): Promise<Settled<unknown>>;
  /** The end of the terminal's own byte output as text (escape sequences included), whatever its screen shows. A read.
   *  `signal`: the reader's own stop (the link watch aborts its read when the step goes). */
  termRaw(owned: TermOwned, signal?: AbortSignal): Promise<Settled<string>>;
  termDelete(owned: TermOwned): Promise<Settled<unknown>>;
}
/** The calls with the pin: `termOn(target)` sends every call to that computer (without one, the computer shown at this call). */
export type TermOn = { termOn?(target?: TermTarget | null): TermApi };

// Index 0 of the terminal routes: the computer's own terminal program, read from without a setup terminal.
const IDX = 0;
/** The terminal's output read: its last RAW_TAIL lines, at most RAW_BYTES (a longer answer is not read). */
export const RAW_TAIL = 400;
export const RAW_BYTES = 1 << 20;

/** A raw read that did not answer, as a settled refusal. A context that ended is stale whether the read had left or
 *  not (core files one that had not as not sent, with `stale` set): the link watch stops on it. */
export function rawFailure(e: unknown): Settled<string> {
  const x = (e && typeof e === 'object' ? e : {}) as Record<string, unknown>;
  const kind = outcomeOf(e, false);
  if (kind === 'stale' || x.stale === true) return { ok: false, err: GONE };
  return { ok: false, err: { kind, code: typeof x.code === 'string' ? x.code.toLowerCase() : '', status: typeof x.status === 'number' ? x.status : 0, retryAfter: null, details: {} } };
}

/** The terminal's own byte output as text. The terminal answers bytes, not JSON, so the read goes through core's
 *  download leg (the same admission, a byte bound) and settles like every other call: never rejects, stale is GONE. */
async function rawText(route: Route, input: CallInput): Promise<Settled<string>> {
  try {
    const d = await download(route, { ...(input as CallInput<never>), maxBytes: RAW_BYTES });
    return { ok: true, body: await new Blob(d.parts).text() };
  } catch (e) {
    return rawFailure(e);
  }
}

/** The terminal calls. With `target` each goes to that computer; without, to the one core shows when it is sent. `recovers`:
 *  the caller reads back what a lost answer did and says so itself, so the Hub shows no notice for it. */
export function termApi(target?: CallInput['target'], recovers = false): TermApi {
  const on = (input: CallInput): CallInput => ({ ...input, ...(target ? { target } : {}), ...(recovers ? { recovers: true } : {}) });
  const at = (o: TermOwned) => ({ index: o.n });
  return {
    termCaps: () => call(planRoutes.termCaps, on({ index: IDX })),
    termSessions: () => call(planRoutes.termSessions, on({ index: IDX })),
    termCreate: (n, user) => call(planRoutes.termCreate, on({ index: n, query: { terminal_id: n }, body: { terminal_id: n, exclusive: true, user, wait_until_display: false } }), true),
    termWait: (o) => call(planRoutes.termWait, on({ ...at(o), body: { mode: 'stable', debounce_ms: 500, timeout_ms: 8000 } }), true),
    termWrite: (o, input, enter = true) => call(planRoutes.termWrite, on({ ...at(o), body: { input, enter } }), true),
    termRaw: (o, signal) => rawText(planRoutes.termRaw, on({ ...at(o), query: { terminal_id: o.n, format: 'text', tail: RAW_TAIL }, ...(signal ? { signal } : {}) })),
    termDelete: (o) => call(planRoutes.termDelete, on({ ...at(o), params: { n: o.n }, query: { incarnation: o.inc } }), true),
  };
}
/** The pinned calls of the computer named, or of the one shown now. */
export const termOn = (target?: TermTarget | null): TermApi => termApi(target ?? capture().target ?? undefined);

// ── one setup step ────────────────────────────────────────────────────────────────────────

/** A setup step typed into a terminal. 'logout' is Antigravity's sign-out only (Claude Code's section never offers it). */
export type SetupStep = 'install' | 'login' | 'logout';

/** Whether a fresh read of Claude Code (claudeOf) says the typed step is done: a sign-in once it reads signed in; a sign-out
 *  once it reads signed out; an install or update once it reads installed and current, whatever its sign-in. Unknown,
 *  failed or not yet done reads are not. */
export function setupDone(step: SetupStep, cc: ClaudeCode): boolean {
  if (step === 'login') return cc.state === 'signed_in';
  if (step === 'logout') return cc.state === 'signed_out';
  return cc.state === 'signed_in' || cc.state === 'signed_out' || cc.state === 'sign_in_unknown';
}
/** `unknown`: the create's answer was lost or is not the kit's receipt for terminal `n`, so `n` may exist (its incarnation, the
 *  ownership proof, is not known). The caller keeps the attempt under the computer and `n`, and only Check again
 *  (checkSetupCreate, a read) settles it; nothing is written to or closed on `n` without its receipt. */
export type SetupResult = { state: 'typed'; owned: TermOwned } | { state: 'unknown'; n: number } | { state: 'unsupported' | 'failed' | 'stale' };

/** The kit's create receipt for terminal `n`: `{status: 'ok', terminal_id: n, incarnation}` gives the ownership proof; `{status:
 *  'error'}` is a definite refusal (a display timeout is a 200 with status 'error'); anything else (another terminal's id, no
 *  status, no incarnation) is not a receipt for `n`: null, which proves nothing either way. */
export function createReceipt(body: unknown, n: number): { inc: string } | 'error' | null {
  if (!obj(body)) return null;
  if (body.status === 'error') return 'error';
  if (body.status !== 'ok') return null;
  const id = body.terminal_id;
  if (!((typeof id === 'string' || typeof id === 'number') && String(id) === String(n))) return null;
  return typeof body.incarnation === 'string' && body.incarnation !== '' ? { inc: body.incarnation } : null;
}

/** What one read of the computer's terminal list says of a create whose answer was lost: 'there' (terminal `n` is listed: it
 *  may be the setup's, or another program's in the same band; its owner is not proven, so nothing is written to it), 'absent'
 *  (not listed), 'unknown' (the list could not be read). */
export type CreateCheck = 'there' | 'absent' | 'unknown' | 'stale';

/** A row's terminal number as the terminal writes it (an integer, or a decimal without leading zeros), or null. */
function listedNumber(e: unknown): number | null {
  if (!obj(e)) return null;
  const v = e.terminal_id ?? e.id;
  if (typeof v === 'number') return Number.isSafeInteger(v) && v >= 0 ? v : null;
  return typeof v === 'string' && /^(0|[1-9][0-9]{0,15})$/.test(v) ? Number(v) : null;
}

/** The list a terminal read answers: a list, or `{sessions}` / `{items}` (no status, or status 'ok'); null for anything else. */
function listOf(body: unknown): unknown[] | null {
  const wrapped = obj(body) && (body.status === undefined || body.status === 'ok');
  return Array.isArray(body) ? body
    : wrapped && Array.isArray(body.sessions) ? body.sessions
    : wrapped && Array.isArray(body.items) ? body.items
    : null;
}

/** The terminal list's rows, for a decision that rests on what is NOT listed (as Board's readSessionsChecked): every row is an
 *  object naming its terminal. Anything else (a wrapper with another status, a row with no usable number) is null:
 *  unreadable, never "not listed". */
function sessionsOf(body: unknown): number[] | null {
  const list = listOf(body);
  if (!list) return null;
  const ns: number[] = [];
  for (const e of list) {
    const k = listedNumber(e);
    if (k === null) return null;
    ns.push(k);
  }
  return ns;
}

/** Check again for a lost create: one read of the terminal list on the computer the create went to, nothing sent. */
export async function checkSetupCreate(t: Pick<TermApi, 'termSessions'>, n: number): Promise<CreateCheck> {
  const r = await t.termSessions();
  if (isStale(r)) return 'stale';
  const list = r.ok ? sessionsOf(r.body) : null;
  if (!list) return 'unknown';
  return list.includes(n) ? 'there' : 'absent';
}

/** A setup terminal is made only in the app-launch band (ids up to 9999); the routes allow its follow-ups there, and in the
 *  old band (15001-19999) for a setup terminal made before (planRoutes `term`). */
const BAND_FIRST = BAND[0];
const BAND_SIZE = BAND[1] - BAND[0] + 1;

/** Opens (or reuses) an owned terminal and enters the step's command (Enter included). The command is
 *  written once per call: a write whose answer may have gone through counts as typed, is never written again, and the
 *  section's read-back watch proves the result. A terminal made and then refused is closed again.
 *  `left` says the person has left this attempt (the section closed, or shows another computer or realm). It is asked after
 *  every answer and before the command is written: from then on nothing is written, a terminal this call made is closed
 *  again (also when the write was already on its way), and the call ends quietly.
 *  Every call of one press goes to the computer shown when it began (api.termOn), also the closing of a terminal it made
 *  after the person moved to another computer. A stale answer once a terminal was made closes that terminal too. */
/** `sending(n)` is told the terminal number just before the create goes out, so the computer's record names it while
 *  the create is out (a second press, from any section, then waits for it). */
/** `ready(owned)` is awaited once the terminal exists (made now, or the one handed in) and before the command is
 *  written: the section draws the terminal there and waits for its frame to attach (waitAttached), so the program
 *  prints at the size the person sees. It never rejects; after it `left` is asked again. */
/** `may()` (optional) is asked synchronously right before the create and right before the write, with nothing awaited
 *  between: false sends neither (a terminal made here is closed, 'stale'). Never asked after the write. */
/** `command`: what is typed (Claude Code's fixed command for the step when not given; Antigravity passes its own, checked
 *  by agyLink.ts agyCommandsOf). A step with no fixed command ('logout') and no `command` types nothing: 'failed'. */
export async function typeSetup(api: TermApi & TermOn, step: SetupStep, user: string, owned: TermOwned | null, left: () => boolean = () => false, pending: number | null = null, sending?: (n: number) => void, ready?: (owned: TermOwned) => Promise<void>, command: string | undefined = step === 'logout' ? undefined : COMMANDS[step], may: () => boolean = () => true): Promise<SetupResult> {
  if (command === undefined || command === '') return { state: 'failed' };
  const t: TermApi = api.termOn ? api.termOn() : api;
  let o = owned;
  let made = false;
  const quit = async (): Promise<SetupResult> => {
    if (made && o) await closeSetup(t, o);
    return { state: 'stale' };
  };
  if (!o) {
    const caps = await t.termCaps();
    if (isStale(caps)) return { state: 'stale' };
    if (left()) return quit();
    if (!caps.ok) return { state: 'unsupported' };
    // A create whose answer was lost, and a read then did not find it, is asked again under its own number (exclusive), never a new one.
    const n = pending ?? BAND_FIRST + Math.floor(Math.random() * BAND_SIZE);
    if (!may()) return { state: 'stale' };
    sending?.(n);
    const c = await t.termCreate(n, user);
    if (isStale(c)) return { state: 'stale' };
    const rc = c.ok ? createReceipt(c.body, n) : null;
    // The answer was lost, or a 200 that is not the kit's receipt for n: terminal n may have been made, without its proof.
    if (isUnknown(c) || (c.ok && rc === null)) return { state: 'unknown', n };
    // A refusal of the number asked again: n exists now, maybe made by the first create's late arrival; still unresolved.
    if (!c.ok && pending !== null) return { state: 'unknown', n };
    if (!c.ok || rc === null || rc === 'error') return { state: 'failed' };
    o = { n, inc: rc.inc };
    made = true;
    if (left()) return quit();
    const w = await t.termWait(o);
    if (isStale(w) || left()) return quit();
    if (!w.ok) {
      await closeSetup(t, o);
      return { state: 'failed' };
    }
  }
  if (left()) return quit();
  if (ready) {
    await ready(o);
    if (left()) return quit();
  }
  if (!may()) return quit();
  const w = await t.termWrite(o, command);
  if (isStale(w) || left()) return quit();
  if (w.ok || isUnknown(w)) return { state: 'typed', owned: o };
  if (made) await closeSetup(t, o);
  return { state: 'failed' };
}

export async function closeSetup(api: Pick<TermApi, 'termDelete'>, owned: TermOwned): Promise<void> {
  await api.termDelete(owned);
}

// ── the frame's attach ────────────────────────────────────────────────────────────────────

/** The attach wait: one read of the terminal list every ATTACH_MS, at most ATTACH_MAX reads (10 s). */
export const ATTACH_MS = 400;
export const ATTACH_MAX = 25;

/** Whether the terminal list says a screen is attached to terminal `n` and has sized it: its row counts at least one
 *  client and names the size that client gave (the terminal names no size until an attached screen reports one). null:
 *  the list is unreadable, or does not list `n`. */
export function attachedOf(body: unknown, n: number, over = 0): boolean | null {
  const list = listOf(body);
  if (!list) return null;
  for (const e of list) {
    if (listedNumber(e) !== n || !obj(e)) continue;
    const whole = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
    return whole(e.client_count) && (e.client_count as number) > over && whole(e.cols) && whole(e.rows);
  }
  return null;
}

/** How many screens are attached to terminal `n` now (one read of the terminal list); 0 when it is not listed or the
 *  read failed. Asked before a terminal that already exists is drawn again: its new frame is then one screen MORE than
 *  this (another tab on it, or the frame of the step before still closing, is not the frame the command waits for). */
export async function attachedCount(t: Pick<TermApi, 'termSessions'>, n: number): Promise<number> {
  const r = await t.termSessions();
  if (!r.ok) return 0;
  for (const e of listOf(r.body) ?? []) {
    if (listedNumber(e) !== n || !obj(e)) continue;
    return typeof e.client_count === 'number' && Number.isSafeInteger(e.client_count) && e.client_count > 0 ? e.client_count : 0;
  }
  return 0;
}

/** Waits until a screen is attached to terminal `n` (attachedOf), reading the terminal list every ATTACH_MS, at most
 *  ATTACH_MAX times. true: attached. false: not seen attached in that time, the answer went stale, or the person left;
 *  the caller then types anyway (the link is read from the terminal's output whatever its screen). `over`: the screens
 *  already attached before the frame was drawn (attachedCount); the frame is one more. Reads only. */
export async function waitAttached(t: Pick<TermApi, 'termSessions'>, n: number, sleep: (ms: number) => Promise<void>, left: () => boolean = () => false, over = 0): Promise<boolean> {
  // The screens that were there may leave while the frame attaches (the frame of the step before, closing): the bar
  // follows the count down, so one screen fewer and then one more is the frame, not a 10 s wait.
  let floor = over;
  for (let i = 0; i < ATTACH_MAX; i += 1) {
    if (i > 0) await sleep(ATTACH_MS);
    if (left()) return false;
    const r = await t.termSessions();
    if (isStale(r) || left()) return false;
    if (!r.ok) continue;
    if (attachedOf(r.body, n, floor) === true) return true;
    if (floor > 0 && attachedOf(r.body, n) !== null) {
      // Listed, and not over the bar: how many are on it now (0 when none or unsized).
      let now = 0;
      while (now < floor && attachedOf(r.body, n, now) === true) now += 1;
      floor = Math.min(floor, now);
    }
  }
  return false;
}

// ── Claude's link and code ────────────────────────────────────────────────────────────────

/** One read of the setup terminal's output for Claude's sign-in link: 'link' with the address (claudeLink.ts: Claude's
 *  own sign-in pages only), 'none' when the output holds none, 'unread' when it could not be read, 'stale'. Only what
 *  the terminal printed since the sign-in command was last typed is read (sinceCommand): the link of an earlier run in
 *  the same terminal is spent, and is never shown as this run's. Reads only. */
export async function readSignInLink(t: Pick<TermApi, 'termRaw'>, owned: TermOwned, signal?: AbortSignal): Promise<{ state: 'link'; url: string } | { state: 'none' | 'unread' | 'stale' }> {
  const r = await (signal ? t.termRaw(owned, signal) : t.termRaw(owned));
  if (isStale(r)) return { state: 'stale' };
  if (!r.ok || typeof r.body !== 'string') return { state: 'unread' };
  const url = signInLinkIn(sinceCommand(r.body, COMMANDS.login));
  return url ? { state: 'link', url } : { state: 'none' };
}

/** The code Claude's sign-in page gives: 20 to 1024 characters, letters, digits and `-._~` with at most one `#` between
 *  two parts, no space. The check is what keeps anything else on the clipboard out of the computer's terminal. */
const CODE = /^[A-Za-z0-9._~-]{8,}(?:#[A-Za-z0-9._~-]{8,})?$/;
/** What an API key or an access token starts with: pasted here by mistake (the key field is next door), it is never
 *  typed into a terminal, where it would stay in the output. */
const KEY_LIKE = /^(?:sk-|pk-|rk-|sk_|pk_|ghp_|gho_|ghu_|ghs_|github_pat_|glpat-|xox[a-z]-|AKIA|hf_)/i;
/** Whether the pasted text is an API key or a token, not a sign-in's code (said as that; it is never typed). */
export const looksLikeKey = (text: string): boolean => KEY_LIKE.test(text.trim());
export const CODE_MIN = 20;
export const CODE_MAX = 1024;

/** The pasted code without the spaces around it, or null when it is not a code's shape. */
export function signInCodeOf(text: string): string | null {
  const c = typeof text === 'string' ? text.trim() : '';
  return c.length >= CODE_MIN && c.length <= CODE_MAX && CODE.test(c) && !KEY_LIKE.test(c) ? c : null;
}

/** The pause between the code and Enter: the program reads the code as one paste, then Enter as a key of its own. */
export const ENTER_PAUSE_MS = 250;

/** 'sent': the code and Enter both went in. 'typed': the code went in and Enter was refused (the person presses it in
 *  the terminal). 'unknown': a write's answer was lost, so the code, or its Enter, may have gone in (the unknown-outcome
 *  rule: never written again by itself). 'failed': the code was refused, nothing went in. 'noPrompt': the terminal is not at Claude's
 *  prompt for the code (or its output could not be read), so nothing was typed. 'stale': the person left. */
export type CodeResult = 'sent' | 'typed' | 'unknown' | 'failed' | 'noPrompt' | 'stale';

/** Types the sign-in code into the setup terminal, then presses Enter: each written once, to the terminal this section
 *  owns. First one read of the terminal's output: the code is typed only when its last line is Claude's prompt for it
 *  (atCodePrompt). Typed at a shell prompt, the code would run as a command and stay in the shell's history. The code
 *  is the caller's to forget: nothing here keeps or logs it. */
export async function sendCode(t: Pick<TermApi, 'termWrite' | 'termRaw'>, owned: TermOwned, code: string, sleep: (ms: number) => Promise<void>, left: () => boolean = () => false): Promise<CodeResult> {
  if (left()) return 'stale';
  const at = await t.termRaw(owned);
  if (isStale(at)) return 'stale';
  if (!at.ok || typeof at.body !== 'string' || !atCodePrompt(at.body)) return 'noPrompt';
  if (left()) return 'stale';
  const w = await t.termWrite(owned, code, false);
  if (isStale(w)) return 'stale';
  if (isUnknown(w)) return 'unknown';
  if (!w.ok) return 'failed';
  await sleep(ENTER_PAUSE_MS);
  // Left after the code went in: its Enter is not pressed for a section that no longer shows it.
  if (left()) return 'stale';
  const e = await t.termWrite(owned, '\r', false);
  if (isStale(e)) return 'stale';
  return e.ok ? 'sent' : isUnknown(e) ? 'unknown' : 'typed';
}

// ── Google's link and code ────────────────────────────────────────────────────────────────
// Antigravity's sign-in has two steps of its own: reading its marker lines (agyLink.ts), and typing the pasted code once
// the sign-in waits for it. Nothing here keeps or logs the address or the code.

/** One read of the setup terminal's output for the sign-in of `command` (agyLoginOf): 'read' with what it printed,
 *  'unread' when it could not be read, 'stale'. Reads only. */
export async function readAgyLogin(t: Pick<TermApi, 'termRaw'>, owned: TermOwned, command: string, signal?: AbortSignal): Promise<{ state: 'read'; login: AgyLogin } | { state: 'unread' | 'stale' }> {
  const r = await (signal ? t.termRaw(owned, signal) : t.termRaw(owned));
  if (isStale(r)) return { state: 'stale' };
  if (!r.ok || typeof r.body !== 'string') return { state: 'unread' };
  return { state: 'read', login: agyLoginOf(r.body, command) };
}

/** sendAgyCode's answer: CodeResult, plus 'ended': the code was typed, then the sign-in stopped asking for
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
 *  results as sendCode. */
export async function sendAgyCode(t: Pick<TermApi, 'termWrite' | 'termRaw'>, owned: TermOwned, command: string, text: string, sleep: (ms: number) => Promise<void>, left: () => boolean = () => false): Promise<{ r: AgyCodeResult; run: string | null }> {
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
export async function readAgyLogout(t: Pick<TermApi, 'termRaw'>, owned: TermOwned, command: string, signal?: AbortSignal): Promise<{ state: 'read'; outcome: 'ok' | 'failed' | null } | { state: 'unread' | 'stale' }> {
  const r = await (signal ? t.termRaw(owned, signal) : t.termRaw(owned));
  if (isStale(r)) return { state: 'stale' };
  if (!r.ok || typeof r.body !== 'string') return { state: 'unread' };
  return { state: 'read', outcome: agyLogoutOf(r.body, command) };
}
