// Switching the account's ready-made theme (Full, Simple). The server holds the value; this page keeps no journal.
// - A session that can write (a signed-in account page) sends PUT /users/me/hub-ready-theme {ready, via, expected_rev}
//   in its own context with the pending notice already counted as shown and `recovers` (it reads an unknown outcome
//   back itself), so neither a realm switch nor a sign-out while it is out raises a pending notice for it. Nothing is
//   drawn or stored before the answer; the rows say "Switching…" meanwhile.
// - Every answer that carries the account's value goes through projectReadyTheme (the seen-rev keeper: a rev below the
//   seen one changes nothing), and readyTheme.ts draws it at the next quiet moment.
// - Outcomes:
//   200 with rev = expected_rev + 1: this tab produced that revision, so it may undo it (the Undo row). Any other 200
//   applies without Undo. A 409 HUB_THEME_CHANGED whose value is the pick is "already so": applied, no Undo. A 409 with
//   another value draws the account's value and offers "Use X" again. No answer, or offline: read back (GET) when online;
//   the pick there applies, else "Couldn't confirm · Check again" (or "Reconnect to switch" while offline). A ban or
//   suspension shows its own screen, nothing here. Any other refusal changes nothing and offers "Use X on this page only".
// - Undo is a conditional PUT back with expected_rev = the rev this tab produced (via "undo"); its 409 reads "Changed on
//   another device" and never reverses someone else's change. Valid until the next switch, a teardown or a reload.
// - A session that cannot write (a token session) never sends the PUT nor the GET: its choice is page-only, in memory,
//   undone in memory. A page-only choice is dropped on this tab's own successful switch, its Undo, a teardown, a ban or
//   an account change, and kept when a read brings the account's value.
// - Signed-in pages read the value back (GET) on focus and when the network returns: one read in flight, at least
//   READ_GAP_MS apart. Token pages re-read through /auth/me (core/lifecycle.ts rereadReadyTheme).
// - With __HUB_DESIGNER__ a pick can also be one of the person's own themes (`own:<id>`). Where the API holds no theme at
//   all (the value is the vault list's, `kept: 'only'`), a signed-in page writes the pick to that list (core/hubThemes.ts)
//   and reads it back there: the same rows, the same outcomes. A token session writes neither.
import { useSyncExternalStore } from 'react';
import { hubThemes, onHubThemes, refreshHubThemes, startUsingTheme, switchKeptTheme } from '@core/hubThemes';
import { api, type HubError } from '@core/api';
import { capture, tokenSession, type Ctx } from '@core/ctx';
import { defineRoute } from '@core/routes';
import { hostEnv } from '@core/host-env';
import { onReadyTheme, ownIdOf, parseReadyTheme, projectReadyTheme, seenReadyThemeRev, themeWordOf, type ReadyThemeEvent, type ReadyThemeValue, type ThemeWord } from '@core/hubReadyTheme';
import { onTeardown } from '@core/shell';
import { pageOnlyReadyTheme, recordedReadyTheme, setPageOnlyReadyTheme } from './readyTheme';
import { endResetLoad, isResetLoad } from './resetLoad';

export type SwitchVia = 'settings' | 'welcome' | 'undo' | 'designer';
type Answer = { data?: { ready?: unknown; rev?: unknown } };
type PutBody = { ready: ThemeWord; via: SwitchVia; expected_rev: number };

export const readyThemeRoute = defineRoute<Answer>({ method: 'GET', path: '/users/me/hub-ready-theme', scope: 'base' });
export const readyThemePutRoute = defineRoute<Answer, PutBody>({
  method: 'PUT',
  path: '/users/me/hub-ready-theme',
  scope: 'base',
  body: ['ready', 'via', 'expected_rev'],
  codes: ['HUB_THEME_CHANGED'],
  keepDataOn: { HUB_THEME_CHANGED: { ready: 'word', rev: 'count' } },
});

/** The status row under the Theme rows (the only theme feedback; no toasts). */
export type SwitchRow =
  | { kind: 'undo'; to: ThemeWord; rev: number } // "Undo theme change": back to `to` (rev: the one this tab produced)
  | { kind: 'undoKept'; to: ThemeWord; from: ThemeWord } // the same for a pick in the vault's list (`from`: that pick)
  | { kind: 'undoLocal'; to: ThemeWord | null } // the same for a page-only choice (null: no page-only choice before)
  | { kind: 'changed'; want: ThemeWord } // "Changed on another device · Use X"
  | { kind: 'reconnect'; want: ThemeWord } // "Reconnect to switch"
  | { kind: 'unconfirmed'; want: ThemeWord } // "Couldn't confirm · Check again"
  | { kind: 'pageOnlyOffer'; want: ThemeWord }; // "Use X on this page only"

export interface SwitchState {
  /** A PUT (or its read back) is out: "Switching…", the Theme rows disabled. */
  readonly busy: boolean;
  readonly row: SwitchRow | null;
}

const IDLE: SwitchState = Object.freeze({ busy: false, row: null });
let state: SwitchState = IDLE;
// Bumped by every new switch, Undo, check and teardown: an answer for an older one changes no row.
let op = 0;
const listeners = new Set<() => void>();
function set(next: Partial<SwitchState>) {
  state = Object.freeze({ ...state, ...next });
  for (const l of [...listeners]) l();
}

export const switchState = (): SwitchState => state;
export function useThemeSwitch(): SwitchState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => state,
    () => IDLE,
  );
}

const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/**
 * Whether this page may change the account's value (else every choice is page-only): a signed-in account page whose
 * /auth/me carried the value. An answer without it is an API that has no ready-made theme yet: nothing is sent to it.
 */
export function canWriteReadyTheme(): boolean {
  return mayWrite((v) => v.kept !== 'only');
}
/** Whether a pick goes to the vault's list: the API holds no theme, and the list can be written. */
export function canKeepPick(): boolean {
  return __HUB_DESIGNER__ && mayWrite((v) => v.kept === 'only') && ['none', 'ready', 'failed'].includes(hubThemes().s);
}
/** Whether a pick holds on all the person's devices (else it is this page's only). */
const picksEverywhere = (): boolean => canWriteReadyTheme() || canKeepPick();
function mayWrite(where: (v: ReadyThemeValue) => boolean): boolean {
  const e = recordedReadyTheme();
  if (!e || e.read.kind !== 'value' || !where(e.read)) return false;
  try {
    const account = capture(null).account;
    return !tokenSession() && !!account && e.account === account;
  } catch {
    return false; // no session to read (a page before its boot): nothing to write with
  }
}

/** The account's value this page knows: the recorded projection's, else Full. `holds`: the theme the account really
 *  holds (null: one this Hub does not know, drawn as Full). */
function accountValue(): { account: string | null; ready: ThemeWord; holds: ThemeWord | null; rev: number } {
  const e = recordedReadyTheme();
  const v = e?.read.kind === 'value' ? e.read : null;
  const account = e?.account ?? capture(null).account ?? null;
  const seen = account ? seenReadyThemeRev(account) : null;
  const holds = v ? themeWordOf(v) : 'full';
  return { account, ready: holds ?? 'full', holds, rev: seen ?? (v ? v.rev : 0) };
}

/** What this page draws now (page-only first). */
export const drawnReady = (): ThemeWord => pageOnlyReadyTheme() ?? accountValue().ready;

// The context the theme's own calls run in: account-wide bookkeeping whose unknown outcome this module reads back, so
// core never shows the pending notice for it (not at a realm switch, not at sign-out).
function themeCtx(): Ctx {
  const ctx = capture(null);
  ctx.pendingShown = true;
  return ctx;
}

/** Feeds an answer's {ready, rev} to the projection (and so the keeper and the drawing): 'taken', 'older' when a newer
 *  revision was read meanwhile (nothing changed), or null when malformed. Read by the boot's own parser
 *  (hubReadyTheme.ts), so a theme this Hub does not know draws Full with its revision here too. */
function project(account: string, ready: unknown, rev: unknown): 'taken' | 'older' | null {
  const body = { data: { hub_ready_theme: ready, hub_ready_theme_rev: rev } };
  if (parseReadyTheme(body).kind !== 'value') return null;
  return projectReadyTheme(account, body).kind === 'stale' ? 'older' : 'taken';
}

const BANNED = new Set(['ACCOUNT_BANNED', 'ACCOUNT_SUSPENDED']);
type Failure = 'gone' | 'banned' | 'unknown' | 'refused';
function failureOf(e: unknown, account: string): Failure {
  const x = (e && typeof e === 'object' ? e : {}) as HubError;
  if (typeof x.code === 'string' && BANNED.has(x.code)) return 'banned';
  // Another account (or none) on this page now: nothing of this switch is shown any more.
  if (capture(null).account !== account) return 'gone';
  if (x.cancelled || x.superseded) return 'gone';
  // Sent, its outcome unknown (lost, a 5xx, or answered after its context ended, as at a realm switch): read it back.
  if (x.kind === 'pending' || x.pending || x.stale) return 'unknown';
  if (x.kind === 'not_sent' || x.notSent) return typeof x.code === 'string' && x.code !== '' ? 'refused' : 'unknown';
  const st = typeof x.status === 'number' ? x.status : 0;
  if (st === 0 || st >= 500) return 'unknown';
  return 'refused';
}

let shared: Promise<boolean> | null = null;
const endShare = () => {
  shared = null;
};
/**
 * Reads the account's value back (GET), in a fresh context of its own. True when accountValue() now holds what was read
 * (a rev below the seen one projects nothing); false when there was no usable answer, or the page shows another account
 * now. Signed-in pages only. A waiting switch and the refresh on focus or online share one read; a PUT
 * and a teardown end the sharing (endShare), so an unknown outcome is always read after its PUT.
 */
function readBack(account: string): Promise<boolean> {
  if (__HUB_DESIGNER__ && canKeepPick()) return refreshHubThemes().then(() => ['none', 'ready'].includes(hubThemes().s));
  if (shared) return shared;
  const mine = readValue(account).finally(() => {
    if (shared === mine) endShare();
  });
  return (shared = mine);
}
async function readValue(account: string): Promise<boolean> {
  const ctx = themeCtx();
  if (ctx.account !== account) return false;
  try {
    const a = await api(readyThemeRoute, { ctx });
    const d = a && typeof a === 'object' ? a.data : undefined;
    return !!d && project(account, d.ready, d.rev) !== null;
  } catch {
    return false;
  }
}

let onlineWait: (() => void) | null = null;
function whenOnline(fn: () => void) {
  onlineWait?.();
  const offOnline = hostEnv().onLifecycle('online', () => {
    onlineWait?.();
    fn();
  });
  onlineWait = () => {
    offOnline();
    onlineWait = null;
  };
}

/** After an unknown outcome: read back now (or when the network returns); the pick there applies. A read that gave no
 *  answer is tried again each time the network returns. */
async function settleUnknown(n: number, account: string, want: ThemeWord): Promise<void> {
  const again = () =>
    whenOnline(() => {
      if (n === op) void settleUnknown(n, account, want);
    });
  if (offline()) {
    set({ busy: false, row: { kind: 'reconnect', want } });
    again();
    return;
  }
  const got = await readBack(account);
  if (n !== op) return;
  if (got && accountValue().holds === want) {
    setPageOnlyReadyTheme(null);
    set({ busy: false, row: null });
    return;
  }
  set({ busy: false, row: offline() ? { kind: 'reconnect', want } : { kind: 'unconfirmed', want } });
  if (!got) again();
}

/** One conditional PUT. `undoTo`: the account's value before it, offered by the Undo row (null: no Undo row). */
async function put(want: ThemeWord, via: SwitchVia, expected: number, undoTo: ThemeWord | null): Promise<void> {
  const ctx = themeCtx();
  const account = ctx.account;
  if (!account) return;
  const n = ++op;
  onlineWait?.();
  set({ busy: true, row: null });
  let answer: Answer;
  try {
    answer = await api(readyThemePutRoute, { ctx, body: { ready: want, via, expected_rev: expected }, recovers: true });
  } catch (e) {
    endShare(); // a read begun before this outcome may not hold it
    if (n !== op) return;
    const x = e as HubError;
    if (x && x.status === 409 && x.code === 'HUB_THEME_CHANGED' && capture(null).account === account) {
      const kept = x.refusalData;
      const ready = kept?.ready?.[0];
      const rev = kept?.rev?.[0] !== undefined ? Number(kept.rev[0]) : NaN;
      if (project(account, ready, rev)) return conflict(want);
      // The answer did not carry a value this page can use: read it.
      const got = await readBack(account);
      if (n !== op) return;
      return got ? conflict(want) : settleUnknown(n, account, want);
    }
    switch (failureOf(e, account)) {
      case 'gone':
      case 'banned':
        set({ busy: false, row: null });
        return;
      case 'unknown':
        return settleUnknown(n, account, want);
      default:
        set({ busy: false, row: { kind: 'pageOnlyOffer', want } });
        return;
    }
  }
  if (n !== op) return;
  const d = answer && typeof answer === 'object' ? answer.data : undefined;
  const taken = d ? project(account, d.ready, d.rev) : null;
  if (!d || !taken) {
    endShare();
    return settleUnknown(n, account, want);
  }
  // Another device changed it again before this answer came: the newer value stays, and there is nothing to undo.
  if (taken === 'older') return conflict(want);
  setPageOnlyReadyTheme(null);
  // Undo only for the revision this tab produced, as the server acknowledged it: rev = expected_rev + 1.
  const owned = d.rev === expected + 1 && d.ready === want && undoTo !== null && undoTo !== want;
  set({ busy: false, row: owned ? { kind: 'undo', to: undoTo, rev: d.rev as number } : null });
}

/** One pick in the vault's list. It is laid on the list as it is by then, so another device's change of other themes is
 *  no conflict. `undoTo`: as put()'s. Every caller names __HUB_DESIGNER__ itself, or a Hub without it would carry the
 *  vault's writer along (kit/theme/designer/bundle.test.ts). */
async function putKept(want: ThemeWord, undoTo: ThemeWord | null): Promise<void> {
  const account = capture(null).account;
  if (!account) return;
  const n = ++op;
  onlineWait?.();
  set({ busy: true, row: null });
  const id = ownIdOf(want);
  const r = await (id === null ? switchKeptTheme(want === 'simple' ? 'simple' : 'full') : startUsingTheme(id));
  if (n !== op) return;
  if (r.ok) {
    setPageOnlyReadyTheme(null);
    set({ busy: false, row: undoTo !== null && undoTo !== want ? { kind: 'undoKept', to: undoTo, from: want } : null });
    return;
  }
  if (r.why === 'unknown') return settleUnknown(n, account, want);
  // The list was moved again and again by another device.
  set({ busy: false, row: r.why === 'changed' ? { kind: 'changed', want } : { kind: 'pageOnlyOffer', want } });
}

/** The account's value is another device's: the pick is there already, or "Changed on another device · Use X". */
function conflict(want: ThemeWord) {
  if (accountValue().holds === want) {
    // Already so: success, with no Undo (this tab did not produce it).
    setPageOnlyReadyTheme(null);
    set({ busy: false, row: null });
    return;
  }
  set({ busy: false, row: { kind: 'changed', want } });
}

/** The person picks a theme (the Theme rows, Welcome's confirm, the designer). */
export function switchReadyTheme(want: ThemeWord, via: Exclude<SwitchVia, 'undo'> = 'settings'): Promise<void> {
  if (state.busy) return Promise.resolve();
  const kept = canKeepPick();
  if (!kept && !canWriteReadyTheme()) {
    choosePageOnly(want);
    return Promise.resolve();
  }
  // Full ("Keep it" too) leaves a reset load as it is: a save that fails must not bring the theme back on this page.
  if (want !== 'full') endResetLoad();
  const from = accountValue();
  // The page-only choice is what the person sees; picking what the account already holds only drops it.
  if (want === from.holds) {
    ++op;
    setPageOnlyReadyTheme(null);
    set({ busy: false, row: null });
    return Promise.resolve();
  }
  // No Undo back to a theme this Hub does not know.
  return __HUB_DESIGNER__ && kept ? putKept(want, from.holds) : put(want, via, from.rev, from.holds);
}

/** "Use X on this page only" (and every choice of a session that cannot write): memory only, undone in memory. */
export function choosePageOnly(want: ThemeWord): void {
  ++op;
  // On a reset load the page draws Full, so that is what Undo goes back to.
  const before = isResetLoad() ? 'full' : pageOnlyReadyTheme();
  if (want !== 'full') endResetLoad();
  setPageOnlyReadyTheme(want === accountValue().ready && picksEverywhere() ? null : want);
  set({ busy: false, row: before === want ? null : { kind: 'undoLocal', to: before } });
}

/** The Undo row. */
export function undoThemeChange(): Promise<void> {
  const r = state.row;
  if (state.busy || !r) return Promise.resolve();
  if (r.kind === 'undoLocal') {
    ++op;
    setPageOnlyReadyTheme(r.to);
    set({ busy: false, row: null });
    return Promise.resolve();
  }
  if (__HUB_DESIGNER__ && r.kind === 'undoKept') return putKept(r.to, null);
  if (r.kind !== 'undo') return Promise.resolve();
  return put(r.to, 'undo', r.rev, null);
}

/** "Check again" ("Couldn't confirm"): reads the account's value back; the pick there clears the row. */
export function checkAgain(): Promise<void> {
  const r = state.row;
  if (state.busy || !r || (r.kind !== 'unconfirmed' && r.kind !== 'reconnect')) return Promise.resolve();
  const account = capture(null).account;
  if (!account) return Promise.resolve();
  const n = ++op;
  set({ busy: true });
  return settleUnknown(n, account, r.want);
}

/** "Use X" after another device changed it: a new switch against the value now known. */
export function switchAgain(): Promise<void> {
  const r = state.row;
  if (state.busy || !r || r.kind !== 'changed') return Promise.resolve();
  return switchReadyTheme(r.want);
}

/** Closes the row (Escape, the row's own close). */
export function dismissThemeRow(): void {
  if (state.busy) return;
  ++op;
  onlineWait?.();
  set({ row: null });
}

// ---- reading back on focus and online (signed-in pages) ----
export const READ_GAP_MS = 15_000;
let reading: Promise<void> | null = null;
let readAt = Number.NEGATIVE_INFINITY;
/** A signed-in page's read of the account's value (focus, online). Null when not read (token page, too soon, in flight). */
export function refreshReadyTheme(now: number = Date.now()): Promise<void> | null {
  if (reading) return reading;
  if (!canWriteReadyTheme() || state.busy) return null;
  if (now - readAt < READ_GAP_MS) return null;
  const account = capture(null).account;
  if (!account) return null;
  readAt = now;
  reading = readBack(account)
    .then(() => undefined)
    .finally(() => {
      reading = null;
    });
  return reading;
}

/** A value read for any reason keeps the row true: an Undo of a revision that is no longer the account's goes, and so
 *  does "Couldn't confirm" or "Reconnect to switch" once the pick is there. */
function rowFollows(e: ReadyThemeEvent): void {
  const r = state.row;
  if (state.busy || !r || e.read.kind !== 'value') return;
  if (r.kind === 'undo' && e.read.rev !== r.rev) {
    ++op;
    set({ row: null });
  } else if ((r.kind === 'unconfirmed' || r.kind === 'reconnect') && themeWordOf(e.read) === r.want) {
    ++op;
    onlineWait?.();
    setPageOnlyReadyTheme(null);
    set({ row: null });
  }
}

/** The same for the vault's list. */
function rowFollowsKept(): void {
  const r = state.row;
  const e = recordedReadyTheme();
  if (state.busy || !r || e?.read.kind !== 'value' || e.read.kept !== 'only') return;
  if (r.kind === 'undoKept' && themeWordOf(e.read) !== r.from) {
    ++op;
    set({ row: null });
  } else rowFollows(e);
}

let stop: (() => void) | null = null;
/** Wires the reads and the teardown (app/main.tsx, once). Returns the stop. */
export function startThemeSwitch(): () => void {
  if (!stop) {
    const offs = [
      onReadyTheme(rowFollows),
      ...(__HUB_DESIGNER__ ? [onHubThemes(rowFollowsKept)] : []),
      hostEnv().onLifecycle('focus', () => void refreshReadyTheme()),
      hostEnv().onLifecycle('online', () => void refreshReadyTheme()),
      // A teardown ends the rows and a waiting read back (the page-only choice goes in readyTheme.ts). A realm switch
      // keeps a switch that is out going: the value is the account's, whatever realm the page shows; its answer then
      // arrives after its context ended and is read back.
      onTeardown((reason) => {
        endShare();
        if (reason === 'switch' && state.busy) return;
        ++op;
        onlineWait?.();
        set({ busy: false, row: null });
      }),
    ];
    stop = () => {
      for (const o of offs) o();
    };
  }
  return () => {
    stop?.();
    stop = null;
    onlineWait?.();
    ++op;
    endShare();
    reading = null;
    readAt = Number.NEGATIVE_INFINITY;
    state = IDLE;
  };
}
