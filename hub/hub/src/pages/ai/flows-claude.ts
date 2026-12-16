// Claude Code: turn it on, pick it as the helper's backend, and the guided setup in an owned terminal.
// The setup enters fixed commands with Enter pressed, so they run at once; the sign-in step prints a link the person follows.
// Every state is read back; a lost answer is "not confirmed".
// The command is typed only once the section has drawn the terminal and its frame is attached (typeSetup `ready`,
// waitAttached): a program that prints before any screen is attached prints at the terminal's first size, and a
// narrower screen attached afterwards loses the last character of every row (a sign-in link missing letters).
// The sign-in link is also read from the terminal's own byte output (readSignInLink, claudeLink.ts) so the page can
// show it whole, and the code Claude gives back is typed for the person (sendCode).
import { RUN_BAND } from '@core';
import { isStale, isUnknown, type Api, type TermApi, type TermOwned } from './api';
import { AGY, delegatedOf, parseAcpAgents } from './acp';
import { atCodePrompt, signInLinkIn, sinceCommand } from './claudeLink';
import { COMMANDS, obj } from './logic';
import type { ClaudeCode, Outcome } from './types';

export type ToggleResult = { state: 'saved' | 'not_confirmed' | 'stale' } | { state: 'failed'; err: Outcome };

/** A delegated agent the Hub sets up: Claude Code or Antigravity. */
export type Delegated = 'claude' | 'antigravity';

/** Turns `agent` on or off in `realm` (Claude Code when not named), then reads it back. */
export async function setEnabled(api: Api, realm: string, enabled: boolean, agent: Delegated = 'claude'): Promise<ToggleResult> {
  const r = agent === AGY ? await api.acpAgyEnabled(realm, enabled) : await api.acpEnabled(realm, enabled);
  if (isStale(r)) return { state: 'stale' };
  if (!r.ok && !isUnknown(r)) return { state: 'failed', err: r.err };
  return confirmEnabled(api, realm, enabled, agent);
}

/** Check again: one read, nothing sent. */
export async function confirmEnabled(api: Api, realm: string, enabled: boolean, agent: Delegated = 'claude'): Promise<ToggleResult> {
  const back = await api.acp(realm);
  if (isStale(back)) return { state: 'stale' };
  // GET /acp/agents, parsed (acp.ts): only a readable row of that agent with the asked state confirms.
  const parsed = back.ok ? parseAcpAgents(back.body) : null;
  const row = agent === AGY ? (parsed?.antigravity?.kind === 'row' ? parsed.antigravity.row : null) : parsed?.claude;
  return row && row.enabled === enabled ? { state: 'saved' } : { state: 'not_confirmed' };
}

export async function setBackend(api: Api, realm: string, agent: '' | Delegated): Promise<ToggleResult> {
  const r = await api.acpDefaultPut(realm, agent);
  if (isStale(r)) return { state: 'stale' };
  if (!r.ok && !isUnknown(r)) return { state: 'failed', err: r.err };
  return confirmBackend(api, realm, agent);
}

/** Check again: one read, nothing sent. */
export async function confirmBackend(api: Api, realm: string, agent: '' | Delegated): Promise<ToggleResult> {
  const back = await api.acpDefault(realm);
  if (isStale(back)) return { state: 'stale' };
  // GET /acp/default, parsed (acp.ts delegatedOf): 'claude', 'antigravity', or '' when Hoody's own agent is the default. A missing or unknown
  // value proves nothing: not confirmed, and its hold stays.
  const now = back.ok ? delegatedOf(back.body) : null;
  return now !== null && now === agent ? { state: 'saved' } : { state: 'not_confirmed' };
}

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

/** The terminal list's rows, for a decision that rests on what is NOT listed (as Board's readSessionsChecked): the kit
 *  answers a list, or `{sessions}` / `{items}` (no status, or status 'ok'), and every row is an object naming its
 *  terminal. Anything else (a wrapper with another status, a row with no usable number) is null: unreadable, never
 *  "not listed". */
function sessionsOf(body: unknown): number[] | null {
  const wrapped = obj(body) && (body.status === undefined || body.status === 'ok');
  const list = Array.isArray(body) ? body
    : wrapped && Array.isArray(body.sessions) ? body.sessions
    : wrapped && Array.isArray(body.items) ? body.items
    : null;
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
export async function checkSetupCreate(t: Pick<Api, 'termSessions'>, n: number): Promise<CreateCheck> {
  const r = await t.termSessions();
  if (isStale(r)) return 'stale';
  const list = r.ok ? sessionsOf(r.body) : null;
  if (!list) return 'unknown';
  return list.includes(n) ? 'there' : 'absent';
}

/** A setup terminal is made only in the app-launch band (ids up to 9999); the routes allow its follow-ups there, and in the
 *  old band (15001-19999) for a setup terminal made before (routes.ts `term`). */
const BAND_FIRST = RUN_BAND[0];
const BAND_SIZE = RUN_BAND[1] - RUN_BAND[0] + 1;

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
export async function typeSetup(api: TermApi & Pick<Api, 'termOn'>, step: SetupStep, user: string, owned: TermOwned | null, left: () => boolean = () => false, pending: number | null = null, sending?: (n: number) => void, ready?: (owned: TermOwned) => Promise<void>, command: string | undefined = step === 'logout' ? undefined : COMMANDS[step], may: () => boolean = () => true): Promise<SetupResult> {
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

export async function closeSetup(api: Pick<Api, 'termDelete'>, owned: TermOwned): Promise<void> {
  await api.termDelete(owned);
}

/** The attach wait: one read of the terminal list every ATTACH_MS, at most ATTACH_MAX reads (10 s). */
export const ATTACH_MS = 400;
export const ATTACH_MAX = 25;

/** Whether the terminal list says a screen is attached to terminal `n` and has sized it: its row counts at least one
 *  client and names the size that client gave (the terminal names no size until an attached screen reports one). null:
 *  the list is unreadable, or does not list `n`. */
export function attachedOf(body: unknown, n: number, over = 0): boolean | null {
  const wrapped = obj(body) && (body.status === undefined || body.status === 'ok');
  const list = Array.isArray(body) ? body : wrapped && Array.isArray(body.sessions) ? body.sessions : wrapped && Array.isArray(body.items) ? body.items : null;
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
export async function attachedCount(t: Pick<Api, 'termSessions'>, n: number): Promise<number> {
  const r = await t.termSessions();
  if (!r.ok) return 0;
  const body: unknown = r.body;
  const wrapped = obj(body) && (body.status === undefined || body.status === 'ok');
  const list = Array.isArray(body) ? body : wrapped && Array.isArray(body.sessions) ? body.sessions : wrapped && Array.isArray(body.items) ? body.items : null;
  for (const e of list ?? []) {
    if (listedNumber(e) !== n || !obj(e)) continue;
    return typeof e.client_count === 'number' && Number.isSafeInteger(e.client_count) && e.client_count > 0 ? e.client_count : 0;
  }
  return 0;
}

/** Waits until a screen is attached to terminal `n` (attachedOf), reading the terminal list every ATTACH_MS, at most
 *  ATTACH_MAX times. true: attached. false: not seen attached in that time, the answer went stale, or the person left;
 *  the caller then types anyway (the link is read from the terminal's output whatever its screen). `over`: the screens
 *  already attached before the frame was drawn (attachedCount); the frame is one more. Reads only. */
export async function waitAttached(t: Pick<Api, 'termSessions'>, n: number, sleep: (ms: number) => Promise<void>, left: () => boolean = () => false, over = 0): Promise<boolean> {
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

/** One read of the setup terminal's output for Claude's sign-in link: 'link' with the address (claudeLink.ts: Claude's
 *  own sign-in pages only), 'none' when the output holds none, 'unread' when it could not be read, 'stale'. Only what
 *  the terminal printed since the sign-in command was last typed is read (sinceCommand): the link of an earlier run in
 *  the same terminal is spent, and is never shown as this run's. Reads only. */
export async function readSignInLink(t: Pick<Api, 'termRaw'>, owned: TermOwned, signal?: AbortSignal): Promise<{ state: 'link'; url: string } | { state: 'none' | 'unread' | 'stale' }> {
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
export async function sendCode(t: Pick<Api, 'termWrite' | 'termRaw'>, owned: TermOwned, code: string, sleep: (ms: number) => Promise<void>, left: () => boolean = () => false): Promise<CodeResult> {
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
