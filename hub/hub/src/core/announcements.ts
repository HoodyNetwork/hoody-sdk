// announcements.ts: the announcement bars the shell draws at the top of the Hub (shell/notices.tsx NoticeRow).
//
// Contract, in plain words:
//   - Source: the bars of the notification summary (notifications.ts; one poll, no request of its own), for the shown
//     account. No summary (signed out, a token session, an older API) is no bars. Order and parsing:
//     announcements.pure.ts.
//   - announcements() is what the shell draws now: the summary's bars that are inside their window at this moment, not
//     closed in this browser (a bar nobody may close always shows), and not over their view budget. A bar whose window
//     ends within the hour is taken off at its end by a timer, not at the next poll.
//   - Closing (closeAnnouncement: the person's close, or the seconds run out): written at once to this browser's record
//     (hub_notif:<uid>:bar_ack, registered, purged at sign-out), so every tab of this browser drops it through the
//     storage event, then sent to the API (PUT /notifications/:id/bar/dismiss, with the reason and the revision shown).
//     A send that fails for the network or a 5xx is tried once more; the record keeps the bar closed here either way.
//     A refusal that means this session cannot record it (a 403 other than BAR_NOT_DISMISSIBLE: a realm session; or a
//     refusal before sending: a token session, a framed page) turns server records off for this page load: closing and
//     views stay in this browser only. A send this tab dropped itself (a realm switch, another tab's token refresh) or
//     an answer for an account no longer shown changes nothing. Each close is sent once. Closing never marks the notice
//     read.
//   - Views (auto_close_after_views): the first time a bar's revision is drawn in sight in a tab session (sessionStorage
//     hub_bar_session_v1), announcementShown() counts a view here and sends POST /notifications/:id/bar/seen once,
//     1 to 8 s later and only while the tab is in sight. A bar whose revision this tab session has not shown yet and
//     whose views (the API's, or this browser's own when larger) already reach its budget is not drawn: it is closed
//     with the reason auto_views. Once a tab session has shown it, it stays for the rest of that session.
//   - Every bar shown is reported as seen (the "shown" count), whether or not it has a view budget.
//   - Cross-tab: the summary cache (notifications.ts) and the close record, both through the storage event.
//   - Storage goes through hostEnv only (the terminal reaches none of this: its shell draws no bars).
import { useSyncExternalStore } from 'react';
import { api, type HubError } from './api';
import { alive, capture, shownId, tokenSession, type Ctx } from './ctx';
import { hostEnv, localStore, registrationGroup, sessionStore } from './host-env';
import { notificationSummary, onNotificationSummary, type NotificationSummary } from './notifications';
import { defineRoute } from './routes';
import { storageEntry } from './session';
import { isoTime } from './shape';
import { liveAt, type Announcement } from './announcements.pure';

export {
  ANNOUNCEMENT_HUB_PATHS, ANNOUNCEMENT_SDK_REPOSITORY_URL, ANNOUNCEMENT_WEB_HOSTS, BAR_KINDS, MAX_BARS, barRank, isAnnouncementSdkRepositoryLink, liveAt, parseBar, parseBars,
  safeAnnouncementLink, sortAnnouncements,
  type Announcement, type AnnouncementLink, type BarDisplay, type BarKind,
} from './announcements.pure';

/** Why a bar closed: the person's close, its seconds ran out, or its view budget was used up. */
export type CloseReason = 'manual' | 'auto_seconds' | 'auto_views';

export const barDismissRoute = defineRoute<unknown, { reason: CloseReason; rev: number }>({
  method: 'PUT', path: '/notifications/:id/bar/dismiss', scope: 'base', body: ['reason', 'rev'],
});
export const barSeenRoute = defineRoute<unknown, { rev: number }>({
  method: 'POST', path: '/notifications/:id/bar/seen', scope: 'base', body: ['rev'],
});

/** The session key: the bars (id:rev) this tab session has shown. */
export const BAR_SESSION_KEY = 'hub_bar_session_v1';
const ACK_PREFIX = 'hub_notif:';
/** Closed bars kept in this browser's record (the newest). */
const ACK_KEEP = 50;
/** Revisions kept in the tab session's record. */
const SESSION_KEEP = 100;
export const SEEN_JITTER_MIN_MS = 1_000;
export const SEEN_JITTER_MAX_MS = 8_000;
/** A close the network lost is sent once more after this long. */
export const DISMISS_RETRY_MS = 4_000;
/** A bar that ends within this long is taken off at its end by a timer. */
const EXPIRY_WATCH_MS = 3_600_000;
const REQUEST_TIMEOUT_MS = 20_000;

interface Closed { rev: number; at: number; why: CloseReason }
interface AckRecord { closed: Record<string, Closed>; views: Record<string, { rev: number; n: number }> }

const EMPTY: readonly Announcement[] = Object.freeze([]);

// ---- state ----
let uid: string | null = null;
let source: readonly Announcement[] = EMPTY;
let shown: readonly Announcement[] = EMPTY;
let wired = false;
/** The poller has handed a summary for the shown account (its bars are known, none or some). */
let known = false;
/** The storage and visibility listeners: registered once per process (the host env outlives a session). */
let envWired = false;
let offSummary: (() => void) | null = null;
/** Server records off for this page load (a realm or token session, a framed page): this browser only. */
let localOnly = false;
let expiryTimer: ReturnType<typeof setTimeout> | null = null;
/** id:rev keys shown this tab session when sessionStorage cannot hold them. */
const memorySession = new Set<string>();
/** Closes this page made (id → revision), for a browser whose storage refused the record. */
const memoryClosed = new Map<string, number>();
/** Seen sends waiting for their jitter or for the tab to come into sight, by id:rev. */
const seenWaiting = new Map<string, { bar: Announcement; owner: string; timer: ReturnType<typeof setTimeout> | null }>();
const listeners = new Set<() => void>();

let nowFn: () => number = () => Date.now();
let randomFn: () => number = () => Math.random();

const keyOf = (a: Pick<Announcement, 'id' | 'rev'>): string => `${a.id}:${a.rev}`;
const ackKey = (): string | null => (uid ? `${ACK_PREFIX}${uid}:bar_ack` : null);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const whole = (v: unknown, min: number): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= min;

// ---- this browser's record ----
function readAck(): AckRecord {
  const k = ackKey();
  const out: AckRecord = { closed: {}, views: {} };
  if (!k) return out;
  try {
    const p = JSON.parse(localStore().getItem(k) || 'null') as unknown;
    if (!isObj(p) || p.user_id !== uid) return out;
    if (isObj(p.closed))
      for (const [id, c] of Object.entries(p.closed))
        if (isObj(c) && whole(c.rev, 1) && whole(c.at, 0) && (c.why === 'manual' || c.why === 'auto_seconds' || c.why === 'auto_views')) out.closed[id] = { rev: c.rev, at: c.at, why: c.why };
    if (isObj(p.views)) for (const [id, v] of Object.entries(p.views)) if (isObj(v) && whole(v.rev, 1) && whole(v.n, 0)) out.views[id] = { rev: v.rev, n: v.n };
  } catch {
    /* unreadable: as empty */
  }
  return out;
}

function writeAck(r: AckRecord): void {
  const k = ackKey();
  if (!k || !storageEntry('local', k)) return;
  // The newest closes only; views only for bars still in the summary or closed here (the rest have ended).
  const closed = Object.fromEntries(Object.entries(r.closed).sort((a, b) => b[1].at - a[1].at).slice(0, ACK_KEEP));
  const live = new Set([...source.map((a) => a.id), ...Object.keys(closed)]);
  const views = Object.fromEntries(Object.entries(r.views).filter(([id]) => live.has(id)));
  try {
    localStore().setItem(k, JSON.stringify({ user_id: uid, closed, views }));
  } catch {
    /* storage unavailable: closed for this page only */
  }
}

// ---- this tab session's record ----
function readSession(): Set<string> {
  const out = new Set(memorySession);
  try {
    const p = JSON.parse(sessionStore().getItem(BAR_SESSION_KEY) || 'null') as unknown;
    if (isObj(p) && p.user_id === uid && Array.isArray(p.shown)) for (const k of p.shown) if (typeof k === 'string' && k.length <= 80) out.add(k);
  } catch {
    /* unreadable: as empty */
  }
  return out;
}

function addSession(key: string): void {
  memorySession.add(key);
  if (!storageEntry('session', BAR_SESSION_KEY)) return;
  const all = [...readSession()].filter((k) => k !== key);
  all.push(key);
  try {
    sessionStore().setItem(BAR_SESSION_KEY, JSON.stringify({ user_id: uid, shown: all.slice(-SESSION_KEEP) }));
  } catch {
    /* storage unavailable: the memory copy holds it for this page */
  }
}

// ---- what is drawn ----
function sameList(a: readonly Announcement[], b: readonly Announcement[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

function scheduleExpiry(list: readonly Announcement[], now: number): void {
  if (expiryTimer !== null) clearTimeout(expiryTimer);
  expiryTimer = null;
  let next = Infinity;
  for (const a of list) {
    const end = a.expiresAt === null ? undefined : isoTime(a.expiresAt);
    if (end !== undefined && end > now && end - now <= EXPIRY_WATCH_MS) next = Math.min(next, end);
  }
  if (next !== Infinity) expiryTimer = setTimeout(() => { expiryTimer = null; recompute(); }, Math.max(0, next - nowFn()) + 50);
}

function recompute(): void {
  const now = nowFn();
  const rec = readAck();
  const session = readSession();
  const out: Announcement[] = [];
  const spent: Announcement[] = [];
  for (const a of source) {
    if (!liveAt(a, now)) continue;
    // A bar nobody may close always shows: a close kept from an earlier revision or a tampered record never hides it.
    // A bar this tab session already showed stays for the session when another tab spent its view budget (auto_views):
    // only a person's close or its seconds running out take it away here.
    const inSession = session.has(keyOf(a));
    const kept = rec.closed[a.id];
    const keptCloses = !!kept && kept.rev >= a.rev && !(kept.why === 'auto_views' && inSession);
    if (a.dismissible && (keptCloses || (memoryClosed.get(a.id) ?? 0) >= a.rev)) continue;
    if (a.autoCloseViews !== null && !inSession) {
      const own = rec.views[a.id]?.rev === a.rev ? rec.views[a.id]!.n : 0;
      if (Math.max(a.views, own) >= a.autoCloseViews) {
        spent.push(a);
        continue;
      }
    }
    out.push(a);
  }
  scheduleExpiry(out, now);
  // A seen waiting for a bar no longer drawn (closed in another tab, ended) is not sent.
  const live = new Set(out.map(keyOf));
  for (const k of [...seenWaiting.keys()]) if (!live.has(k)) dropSeen(k);
  const next = out.length === 0 ? EMPTY : Object.freeze(out);
  const changed = !sameList(next, shown);
  shown = next;
  // Over its view budget: closed here and on the API (auto_views); already left out of what is drawn. Only a tab in
  // sight records it (a background tab's storage event must not close a bar another tab is showing); it does so when it
  // comes into sight.
  if (spent.length > 0 && inSight()) for (const a of spent) recordClose(a, 'auto_views');
  if (changed) notify();
}

function dropSeen(key: string): void {
  const w = seenWaiting.get(key);
  if (!w) return;
  if (w.timer !== null) clearTimeout(w.timer);
  seenWaiting.delete(key);
}

function notify(): void {
  for (const l of [...listeners]) { try { l(); } catch { /* the listener's own */ } }
}

function forgetSends(): void {
  for (const w of seenWaiting.values()) if (w.timer !== null) clearTimeout(w.timer);
  seenWaiting.clear();
}

function onSummary(s: NotificationSummary | null): void {
  const owner = s ? s.uid : null;
  if (owner !== uid) {
    // Another account (or none): nothing of the last one stays.
    uid = owner;
    localOnly = false;
    memorySession.clear();
    memoryClosed.clear();
    forgetSends();
  }
  source = s ? s.bars : EMPTY;
  const was = known;
  known = s !== null;
  recompute();
  if (was !== known) notify();
}

function wire(): void {
  if (wired) return;
  wired = true;
  offSummary = onNotificationSummary(onSummary);
  // The poller may already hold a summary (another part of the shell started it, from this browser's cache): a listener
  // added late is not called for it, so it is read here.
  const now = notificationSummary();
  if (now) onSummary(now);
  if (envWired) return;
  envWired = true;
  try {
    registrationGroup(() => {
      hostEnv().onExternalChange((area, key) => {
        if (area === 'local' && (key === null || key === ackKey())) recompute();
      });
      hostEnv().onVisibilityChange(() => {
        if (!hostEnv().visible()) return;
        for (const [k, w] of seenWaiting) if (w.timer === null) armSeen(k);
        recompute();
      });
    }, () => { /* no document: tests without a DOM */ });
  } catch { /* no document */ }
}

function inSight(): boolean {
  try { return hostEnv().visible(); } catch { return true; /* no document: as in sight */ }
}

// ---- the API ----
function ownCtx(owner: string): Ctx | null {
  const ctx = capture(null);
  if (!(uid === owner && ctx.account === owner && shownId() === owner && alive(ctx))) return null;
  // Account-wide bookkeeping in the background: a realm switch while it is out is no change of the person's that "may
  // have gone through", so core shows no notice for it (as copyStore's copyCtx).
  ctx.pendingShown = true;
  return ctx;
}

/** Refusals before sending that say this session can never send these (a token session, a framed page). */
const SESSION_REFUSALS: readonly string[] = ['TOKEN_SESSION_REFUSED', 'TOKEN_LACKS', 'FRAMED_ACTION_REFUSED', 'BAD_API_BASE'];

/** A refusal that says this session cannot keep bar records on the API (see the contract). A send dropped for this
 *  tab's own reasons (a realm switch, another tab's token refresh, a cancel) or one the network lost says nothing. */
function recordsRefused(e: HubError | null | undefined): boolean {
  if (!e || typeof e !== 'object') return false;
  if (e.stale || e.superseded || e.cancelled) return false;
  if (e.notSent) return typeof e.code === 'string' && SESSION_REFUSALS.includes(e.code);
  return e.status === 403 && e.code !== 'BAR_NOT_DISMISSIBLE';
}
const worthAgain = (e: HubError | null | undefined): boolean => {
  const st = e && typeof e.status === 'number' ? e.status : 0;
  return !!e && (e.pending === true || st === 0 || st === 429 || st >= 500 || e.code === 'TIMEOUT');
};

function sendDismiss(a: Announcement, reason: CloseReason, owner: string, again: boolean): void {
  if (localOnly) return;
  const ctx = ownCtx(owner);
  if (!ctx) return;
  api(barDismissRoute, { ctx, params: { id: a.id }, body: { reason, rev: a.rev }, recovers: true, timeoutMs: REQUEST_TIMEOUT_MS }).catch((e: HubError) => {
    // An answer for an account no longer shown says nothing about this one.
    if (owner !== uid) return;
    if (recordsRefused(e)) { localOnly = true; return; }
    // Not again when only a realm switch ended its context (the answer may well have arrived): the record stands here.
    if (again && alive(ctx) && worthAgain(e)) setTimeout(() => sendDismiss(a, reason, owner, false), DISMISS_RETRY_MS);
  });
}

function sendSeen(a: Announcement, owner: string): void {
  if (localOnly) return;
  const ctx = ownCtx(owner);
  if (!ctx) return;
  api(barSeenRoute, { ctx, params: { id: a.id }, body: { rev: a.rev }, recovers: true, timeoutMs: REQUEST_TIMEOUT_MS }).catch((e: HubError) => {
    if (owner === uid && recordsRefused(e)) localOnly = true;
  });
}

function armSeen(key: string): void {
  const w = seenWaiting.get(key);
  if (!w || w.timer !== null) return;
  let visible = true;
  try { visible = hostEnv().visible(); } catch { /* no document: as visible */ }
  if (!visible) return;
  const wait = SEEN_JITTER_MIN_MS + Math.floor(randomFn() * (SEEN_JITTER_MAX_MS - SEEN_JITTER_MIN_MS));
  w.timer = setTimeout(() => {
    w.timer = null;
    let still = true;
    try { still = hostEnv().visible(); } catch { /* as visible */ }
    // Hidden meanwhile: waits for the tab to come into sight again (onVisibilityChange arms it).
    if (!still) return;
    seenWaiting.delete(key);
    if (w.owner === uid) sendSeen(w.bar, w.owner);
  }, wait);
}

// ---- public ----

/** The bars the shell draws now, in the stack's order. */
export function announcements(): readonly Announcement[] {
  wire();
  return shown;
}

/** Whether the bars are known: the shown account's summary has arrived, or there is nothing to wait for (no account, a
 *  token session). The shell holds the soft-launch band until then, so a bar arriving with the first poll never
 *  replaces a band that already counted as seen. */
export function announcementsSettled(): boolean {
  wire();
  return known || !shownId() || tokenSession();
}

/** l() on every change of announcements() or announcementsSettled(); returns the removal. */
export function onAnnouncements(l: () => void): () => void {
  wire();
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** The bars, for a component (re-renders on every change). */
export function useAnnouncements(): readonly Announcement[] {
  return useSyncExternalStore(onAnnouncements, announcements, () => EMPTY);
}

/** Closes a bar for this account: here at once, in every tab of this browser, then on the API. False for a bar nobody
 *  may close (nothing changes). */
export function closeAnnouncement(a: Announcement, reason: CloseReason): boolean {
  if (!a.dismissible || !uid) return false;
  recordClose(a, reason);
  recompute();
  return true;
}

/** Writes a close to this browser's record (and this page's memory, should storage refuse it), then sends it. */
function recordClose(a: Announcement, reason: CloseReason): void {
  if (!a.dismissible || !uid) return;
  const owner = uid;
  // This page already closed this revision: recorded and sent once, never twice.
  if ((memoryClosed.get(a.id) ?? 0) >= a.rev) return;
  const rec = readAck();
  const had = rec.closed[a.id];
  // A person's close (or its seconds) replaces another tab's auto_views record of the same revision: that record does
  // not hide the bar from a tab session that already showed it, this one does, here and after a reload.
  if (!had || had.rev < a.rev || (had.rev === a.rev && had.why === 'auto_views' && reason !== 'auto_views')) {
    rec.closed[a.id] = { rev: a.rev, at: nowFn(), why: reason };
    writeAck(rec);
  }
  memoryClosed.set(a.id, a.rev);
  // Closed: a seen still waiting for its jitter is not sent (the dismiss counts the view).
  dropSeen(keyOf(a));
  sendDismiss(a, reason, owner, true);
}

/** The shell drew this bar's revision on screen, in sight: the first time in this tab session it counts a view here and
 *  sends one seen (jittered, in sight only); later calls do nothing. A tab out of sight counts nothing (the shell calls
 *  again when it comes into sight). */
export function announcementShown(a: Announcement): void {
  if (!uid) return;
  let visible = true;
  try { visible = hostEnv().visible(); } catch { /* no document: as visible */ }
  if (!visible) return;
  const key = keyOf(a);
  if (readSession().has(key)) return;
  addSession(key);
  const rec = readAck();
  const own = rec.views[a.id];
  // From the larger of the API's count (other devices) and this browser's own.
  rec.views[a.id] = { rev: a.rev, n: Math.max(a.views, own && own.rev === a.rev ? own.n : 0) + 1 };
  writeAck(rec);
  if (!seenWaiting.has(key)) seenWaiting.set(key, { bar: a, owner: uid, timer: null });
  armSeen(key);
}

/** Test seams: the clock and the jitter. */
export const __announcementSeams = {
  setNow(fn: (() => number) | null): void { nowFn = fn ?? (() => Date.now()); },
  setRandom(fn: (() => number) | null): void { randomFn = fn ?? (() => Math.random()); },
  /** Whether server records are off for this page load. */
  localOnly: (): boolean => localOnly,
  /** Whether an API rejection turns server records off (recordsRefused). */
  refuses: (e: HubError): boolean => recordsRefused(e),
  recompute: (): void => recompute(),
};

/** The session reset (dispose.ts) and tests: forgets everything (listeners, timers, the account), keeps storage. The
 *  storage and visibility listeners stay (registered once per process, like notifications.ts's): they read the state
 *  this resets. */
export function resetAnnouncements(): void {
  offSummary?.();
  offSummary = null;
  wired = false;
  uid = null;
  source = EMPTY;
  shown = EMPTY;
  known = false;
  localOnly = false;
  if (expiryTimer !== null) clearTimeout(expiryTimer);
  expiryTimer = null;
  memorySession.clear();
  memoryClosed.clear();
  forgetSends();
  listeners.clear();
}
