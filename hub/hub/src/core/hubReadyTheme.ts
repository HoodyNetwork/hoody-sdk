// hubReadyTheme.ts: the account's ready-made Hub theme as GET /users/auth/me reports it, read without trusting the
// answer, the highest revision seen per account, and the one projection both boot paths call.
//
// Contract, in plain words:
//   - /auth/me answers { statusCode, message, data }. `data.hub_ready_theme` (text: 'full' | 'simple', the list may
//     grow) and `data.hub_ready_theme_rev` (a whole number, 0 or more, that only rises) come TOGETHER, for every caller
//     that may read the account: a sign-in, HTTP Basic, an auth token holding resources.read_account (one limited to
//     realms too, on its realm host). Both are left out together for a token without account read: that is `absent`,
//     and the page shows Full or its own page-only pick.
//   - parseReadyTheme(meBody) reads only those two fields, as own properties. Both well formed: `value`. Both missing
//     (no own property of either name): `absent`. Anything else (one without the other, a present field holding a
//     wrong type or undefined, a negative or fractional rev, no `data` object, a property read that throws):
//     `invalid`, which a caller treats as no read at all. A theme this Hub does not know (a newer server) reads as
//     Full with its rev kept, marked `unknown`. It never throws and never touches identity (the token refresh is a theme-only read: no
//     setIdentity).
//   - The seen-revision keeper holds, per account id, the highest rev accepted. A rev below it is `stale` and changes
//     nothing; an equal rev is accepted (a re-read). Memory only: nothing is stored or shared with another tab.
//   - projectReadyTheme(account, meBody) is what both boot paths call (core/lifecycle.ts: the sign-in boot's /auth/me
//     read and the token boot's me()). It parses, checks the rev against the keeper, records an accepted rev, tells the
//     listeners (onReadyTheme) of a `value` or an `absent`, and returns the outcome. It never throws: a listener that
//     throws is skipped, so a theme can never fail a boot. Without an account id nothing is recorded (`invalid`).
//   - forgetReadyThemes() drops every seen rev (a sign-out); the wiring that calls it belongs to the shell.
import { isPlainRecord } from './shape';

/** The ready-made themes this Hub draws, in menu order. Anything else reads as READY_THEME_DEFAULT. */
export const READY_THEMES = ['full', 'simple'] as const;
export type ReadyTheme = (typeof READY_THEMES)[number];
export const READY_THEME_DEFAULT: ReadyTheme = 'full';

/** The two /auth/me fields (in `data`). */
export const READY_THEME_FIELD = 'hub_ready_theme';
export const READY_THEME_REV_FIELD = 'hub_ready_theme_rev';

export type ReadyThemeRead =
  | ReadyThemeValue
  | { kind: 'absent' }
  | { kind: 'invalid' };
/** `unknown`: the account holds a theme this Hub does not know (a newer server); Full stands in for it, and picking
 *  Full is a change of the account's value, not a repeat of it. */
export interface ReadyThemeValue {
  kind: 'value'; ready: ReadyTheme; rev: number; unknown?: true;
  /** One of the person's own themes is on: its id in their vault (hubThemes.ts). `ready` is then Full, which stands in
   *  for it until its document is read. */
  own?: string;
  /** The value is the vault list's, not the API's: `only`, this API has no such field; `first`, it has one that was
   *  never written (rev 0), so the next pick goes to the API. */
  kept?: 'only' | 'first';
}

/** What can be on: a ready-made theme, or one of the person's own (`own:<id>`, the word the API and the vault hold). */
export type ThemeWord = ReadyTheme | `own:${string}`;
const OWN_WORD = /^own:([a-z0-9]{8})$/;
export const ownIdOf = (word: string | null | undefined): string | null => OWN_WORD.exec(word ?? '')?.[1] ?? null;
/** The value's word; null: a theme this Hub does not know. */
export const themeWordOf = (v: ReadyThemeValue): ThemeWord | null => (v.own !== undefined ? `own:${v.own}` : v.unknown ? null : v.ready);
/** A stored word as a value: an own theme only in a Hub that draws them (__HUB_DESIGNER__). */
export function themeValue(word: string, rev: number): ReadyThemeValue {
  if (isReadyTheme(word)) return { kind: 'value', ready: word, rev };
  const own = __HUB_DESIGNER__ ? ownIdOf(word) : null;
  return own === null ? { kind: 'value', ready: READY_THEME_DEFAULT, rev, unknown: true } : { kind: 'value', ready: READY_THEME_DEFAULT, rev, own };
}

export type ReadyThemeProjection = ReadyThemeRead | { kind: 'stale'; rev: number; seenRev: number };

const isReadyTheme = (v: string): v is ReadyTheme => (READY_THEMES as readonly string[]).includes(v);

const hasOwn = (o: object, key: string): boolean => Object.prototype.hasOwnProperty.call(o, key);

/** The parse itself; may throw on a hostile object (a throwing getter or proxy trap), which the caller catches. */
function readFields(meBody: unknown): ReadyThemeRead {
  if (!isPlainRecord(meBody)) return { kind: 'invalid' };
  const data = meBody.data;
  if (!isPlainRecord(data)) return { kind: 'invalid' };
  // Presence is the own property, whatever it holds: missing is `absent`; a present field holding
  // undefined (never the case in parsed JSON) is malformed, as any other wrong value.
  const hasReady = hasOwn(data, READY_THEME_FIELD);
  const hasRev = hasOwn(data, READY_THEME_REV_FIELD);
  if (!hasReady && !hasRev) return { kind: 'absent' };
  if (!hasReady || !hasRev) return { kind: 'invalid' };
  const ready: unknown = data[READY_THEME_FIELD];
  const rev: unknown = data[READY_THEME_REV_FIELD];
  if (typeof ready !== 'string' || typeof rev !== 'number' || !Number.isSafeInteger(rev) || rev < 0) return { kind: 'invalid' };
  return themeValue(ready, rev);
}

/** Reads the ready-made theme out of a GET /users/auth/me body. Never throws: a read that throws is `invalid`. */
export function parseReadyTheme(meBody: unknown): ReadyThemeRead {
  try {
    return readFields(meBody);
  } catch {
    return { kind: 'invalid' };
  }
}

export interface SeenRevKeeper {
  /** The highest rev accepted for this account, or null when none was. */
  seen(account: string): number | null;
  /** True (and recorded) when rev is not below the account's seen rev; false for a stale rev. */
  offer(account: string, rev: number): boolean;
  /** Forgets one account, or every account when none is named. */
  forget(account?: string): void;
}

export function createSeenRevKeeper(): SeenRevKeeper {
  const seen = new Map<string, number>();
  return {
    seen: (account) => seen.get(account) ?? null,
    offer: (account, rev) => {
      const had = seen.get(account);
      if (had !== undefined && rev < had) return false;
      seen.set(account, rev);
      return true;
    },
    forget: (account) => { if (account === undefined) seen.clear(); else seen.delete(account); },
  };
}

export interface ReadyThemeEvent { account: string; read: ReadyThemeValue | { kind: 'absent' } }
type Listener = (e: ReadyThemeEvent) => void;

const keeper = createSeenRevKeeper();
const listeners = new Set<Listener>();

/** Tells fn every accepted `value` and every `absent` a projection produced. Returns the unsubscribe. */
export function onReadyTheme(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** The account's highest seen rev (the Hub's seenRev), or null. */
export function seenReadyThemeRev(account: string): number | null {
  return keeper.seen(account);
}

/** Drops every seen rev (a sign-out). */
export function forgetReadyThemes(): void {
  keeper.forget();
}

/**
 * The projection both boot paths call with the account id they hold and the raw /auth/me body. Never throws.
 * `keeperFor` exists for tests; the boot paths use the module's keeper.
 */
export function projectReadyTheme(account: string | null | undefined, meBody: unknown, keeperFor: SeenRevKeeper = keeper): ReadyThemeProjection {
  // A Hub built without ready-made themes (__HUB_READY_THEMES__ off) never reads the account's: nobody is told, so the
  // shell draws FULL and the account menu has no Theme rows, as a Hub that never had them.
  if (!__HUB_READY_THEMES__) return { kind: 'absent' };
  if (typeof account !== 'string' || account === '') return { kind: 'invalid' };
  const read = parseReadyTheme(meBody);
  if (read.kind === 'invalid') return read;
  if (read.kind === 'value') {
    try {
      const seenRev = keeperFor.seen(account);
      if (!keeperFor.offer(account, read.rev)) return { kind: 'stale', rev: read.rev, seenRev: seenRev ?? read.rev };
    } catch {
      return { kind: 'invalid' }; // a keeper that throws (a test seam) never fails a boot; nobody is told
    }
  }
  for (const fn of [...listeners]) {
    try { fn({ account, read }); } catch { /* a listener never fails a boot */ }
  }
  return read;
}
