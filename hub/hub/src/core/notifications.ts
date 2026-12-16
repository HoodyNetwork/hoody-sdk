// notifications.ts: the account-notification summary poller and the bounded unread read behind the browser alerts.
//
// Contract, in plain words:
//   - One question on a timer: "is there anything new?" GET /notifications/summary (base host) answers a count and a
//     position; the list is never polled. notificationSummary() is the last answer for the shown account, or null;
//     onNotificationSummary(l) tells l on every change; refreshNotificationSummary() polls now (still under backoff).
//     The poller starts when the first listener subscribes or someone reads the summary, for the shown account.
//   - Four cost bounds: a hidden tab sends nothing; one shared "attempt" clock per account in
//     localStorage, so N tabs cost one poll per period (any visible tab polls when it is due: no leader); the period is
//     the server's poll_interval_seconds, clamped to 1 min..1 h (default 5 min); failures back off exponentially in
//     30 s ticks (5xx, 429, network, a malformed answer: up to 20 ticks; 404: 20 ticks at once; 401,
//     after the session's own refresh: up to 10 ticks, then retried there so it heals). Any other 4xx stops it.
//   - The same answer carries the account's live announcement bars (`data.bars`, parsed at the boundary by
//     announcements.pure.ts parseBars; an older API that sends none is no bars). They ride the summary everywhere it
//     goes (the cache other tabs read, the read marks), and announcements.ts draws them.
//   - Account namespacing is a security property: keys are hub_notif:<uid>:summary / :attempt (registered, purged at
//     sign-out), the cached summary names its own uid and is re-checked on read; another account's leftovers are
//     removed at start. Each poll is bound to the shown account (api() with a captured ctx): when storage names
//     another session, nothing is sent or written and the poller stops. An account change clears the painted
//     summary at once; sign-out (teardown) stops it and forgets it. A realm switch does not touch it. A token
//     (shared-access) session keeps it inert, and a call refused before sending stops it (never retried on a timer).
//   - The writing tab paints from its own answer; other tabs repaint from the storage event; a new tab hydrates from
//     the cache synchronously. Visibility and a bfcache restore check at once (not forced).
//   - noteNotificationsRead(n) / noteAllNotificationsRead() apply a read the user just made (this tab and, through the
//     cache, every tab) and poll again; an answer issued before that read is dropped, never painted over it. Every
//     read publishes a fresh mark under its own key (hub_notif:<uid>:ack), whether or not this tab has a summary yet,
//     and a poll never writes that key, so every tab drops its own answer issued before a read made in ANOTHER tab
//     too: a tab adopts a new mark from the storage event, and re-reads the mark just before it writes a poll answer
//     (the event may not have arrived yet). A cached summary names the mark it was answered under (`ack`); one that
//     names another mark than the current one predates a newer read and is never painted, so a poll write that loses
//     the race to another tab's read never undoes it (the reading tab polls again). The mark is published as one record
//     with the read itself (how many, or all) and the reading tab's count after it: a tab that adopts the mark paints
//     that count at once (or its own count lowered by the read), and a summary key a losing poll overwrote reads back
//     as the record's count, so no tab is left on a count from before the read. A read is bound to the shown account
//     before it publishes, even as the module's first call.
//   - notificationRow reads one notice of the list: its own link and a second one (each through safeAnnouncementLink;
//     the second only beside a first, never the same destination, its words at most 40 code points as stored), and its
//     picture (noticeImageOf: all or none, by the API's write rule, nothing repaired). A bar-only row (display 'bar')
//     has neither. A row without those fields (an older API) reads exactly as before.
//   - readUnreadSince(older, ctx) reads unread notices newest first, 20 a page, until older(row) is true (every row
//     after it is older) or 5 pages; `capped` says it stopped at the limit with unread notices left. A dead ctx is
//     'stale' (nothing to show), a failed read, an answer without a list or a page with a row that does not check
//     (no id, no readable time, not marked unread) 'error': the caller's baseline never moves past a notice it could
//     not read. It touches no poller state.
import { api, type HubError } from './api';
import { hostEnv, localStore, registrationGroup } from './host-env';
import { alive, capture, shownId, subscribe, tokenSession, type Ctx } from './ctx';
import { onTeardown } from './realm';
import { defineRoute } from './routes';
import { realmDomain, storageEntry } from './session';
import { isoTime, stringOrEmpty as str } from './shape';
import { storedAnnouncementText } from './announcementText.pure';
import { LINK_LABEL_MAX, announcementWebHosts, barWire, oneLineText, parseBars, safeAnnouncementLink, type Announcement, type AnnouncementLink } from './announcements.pure';

export interface NotificationSummary {
  readonly uid: string;
  readonly unread_count: number;
  readonly is_capped: boolean;
  readonly unread_cap: number | null;
  readonly latest_id: string | null;
  readonly latest_created_at: string | null;
  /** The live announcement bars of this answer, in the stack's order (none from an older API). */
  readonly bars: readonly Announcement[];
}

export type NoticeSeverity = 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';
export type NoticeType = 'MAINTENANCE' | 'ANNOUNCEMENT' | 'STATUS_UPDATE' | 'BILLING';
export interface NotificationRow {
  readonly id: string;
  readonly title: string;
  readonly message: string;
  readonly severity: NoticeSeverity;
  readonly type?: NoticeType;
  /** ISO time, or null. */
  readonly at: string | null;
  readonly read: boolean;
  /** Written for every account (news and maintenance), not about this account alone. Absent otherwise. */
  readonly global?: true;
  /** The notice's own link, when it carries one the Hub may open (safeAnnouncementLink: a Hub page or an allowed https
   *  address), and its words (one line) or null for the page's own. Absent when the notice has none, or its link does
   *  not pass: the notice then shows its words alone. */
  readonly link?: { readonly to: AnnouncementLink; readonly label: string | null };
  /** A second place the notice leads to (its quieter button), checked as its own link is. Only beside a link, and
   *  never the same place. Absent otherwise. Its label is the stored one only when the API's write path would store
   *  it unchanged (storedAnnouncementText), else null and the button keeps its place with words of its own. */
  readonly secondaryLink?: { readonly to: AnnouncementLink; readonly label: string | null };
  /** The notice's picture, shown above its words in the detail (never in a list row, the bar or the terminal). Absent
   *  unless every field checks (noticeImageOf). */
  readonly image?: NotificationImage;
}
/** A notice's picture as the Hub draws it: the stored picture's id (the light one), the dark variant's id when there
 *  is one (the same size), the words that stand for it, and its size in pixels (the box is kept before it loads). */
export interface NotificationImage {
  readonly id: string;
  readonly darkId?: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
}
export type UnreadSince =
  | { readonly state: 'ok'; readonly rows: readonly NotificationRow[]; readonly total: number; readonly capped: boolean }
  | { readonly state: 'stale' | 'error'; readonly rows: readonly NotificationRow[]; readonly capped: false };

interface SummaryWire { unread_count?: unknown; is_capped?: unknown; unread_cap?: unknown; latest_id?: unknown; latest_created_at?: unknown; poll_interval_seconds?: unknown; bars?: unknown }
export const notificationSummaryRoute = defineRoute<{ data?: SummaryWire }>({ method: 'GET', path: '/notifications/summary', scope: 'base' });
export const notificationListRoute = defineRoute<{ data?: unknown[]; pagination?: { total?: unknown; totalPages?: unknown } }>({
  method: 'GET', path: '/notifications', scope: 'base', query: ['unread_only', 'read_only', 'limit', 'page'],
});

const PREFIX = 'hub_notif:';
export const NOTIFY_TICK_MS = 30_000;
const DEFAULT_PERIOD_MS = 300_000, MIN_PERIOD_MS = 60_000, MAX_PERIOD_MS = 3_600_000;
const MAX_BACKOFF_TICKS = 20, AUTH_MAX_BACKOFF_TICKS = 10;
const REQUEST_TIMEOUT_MS = 20_000;
export const SINCE_SIZE = 20, SINCE_PAGES = 5;

// ---- state ----
let uid: string | null = null;
let summary: NotificationSummary | null = null;
let periodMs = DEFAULT_PERIOD_MS;
let timer: ReturnType<typeof setInterval> | null = null;
let stopped = false;
let inFlight = false;
let backoffTicks = 0, backoffLevel = 0;
let pendingRefresh = false;
let ackRevision = 0;
// The newest read mark (`ack` in the cached summary) this tab has seen; another tab's new mark bumps ackRevision.
let seenAck: string | null = null;
let generation = 0;
let wired = false;
// Armed by the first public call; a test reset or a sign-out disarms it, so following the identity starts nothing.
let armed = false;
const listeners = new Set<(s: NotificationSummary | null) => void>();

const keyFor = (kind: 'summary' | 'attempt' | 'ack'): string | null => (uid ? PREFIX + uid + ':' + kind : null);
function lsGet(k: string): string | null { try { return localStore().getItem(k); } catch { return null; } }
function lsSet(k: string, v: string): void {
  if (!storageEntry('local', k)) return; // never an unregistered key
  try { localStore().setItem(k, v); } catch { /* storage unavailable: per-tab polling */ }
}
const clampPeriod = (s: unknown): number | null => (typeof s === 'number' && Number.isFinite(s) && s > 0 ? Math.min(MAX_PERIOD_MS, Math.max(MIN_PERIOD_MS, s * 1000)) : null);
const strOrNull = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

/** The web hosts a bar's link may open on this page's platform: its realm API domain (api.<platform>) names it. */
function barHosts(): readonly string[] {
  let d = '';
  try { d = realmDomain(); } catch { d = ''; }
  return announcementWebHosts(d.toLowerCase().replace(/^api\./, ''));
}

/** An address written inside a notice's text, as the Hub may open it: the rule a notice's own link goes by
 *  (safeAnnouncementLink: this platform's hosts and the public SDK repository). Its href, or null for any other
 *  address, which the page then shows as plain text. */
export function noticeTextLink(url: string): string | null {
  const to = safeAnnouncementLink(url, barHosts());
  return to && to.kind === 'web' ? to.href : null;
}

function fromWire(d: SummaryWire, owner: string): NotificationSummary | null {
  if (typeof d.unread_count !== 'number' || !Number.isFinite(d.unread_count)) return null;
  return Object.freeze({
    uid: owner,
    unread_count: Math.max(0, Math.floor(d.unread_count)),
    is_capped: d.is_capped === true,
    unread_cap: typeof d.unread_cap === 'number' && Number.isFinite(d.unread_cap) ? d.unread_cap : null,
    latest_id: strOrNull(d.latest_id),
    latest_created_at: strOrNull(d.latest_created_at),
    bars: parseBars(d.bars, barHosts()),
  });
}

function readCache(): NotificationSummary | null {
  const k = keyFor('summary');
  if (!k || !uid) return null;
  const ack = readAck();
  try {
    const p = JSON.parse(lsGet(k) || 'null') as (SummaryWire & { user_id?: unknown; ack?: unknown }) | null;
    // Names its own owner, and the newest read's mark (one naming another was answered before a newer read).
    if (p && typeof p === 'object' && p.user_id === uid && (typeof p.ack === 'string' && p.ack ? p.ack : null) === (ack ? ack.mark : null)) {
      const s = fromWire(p, uid);
      if (s) {
        const per = clampPeriod(p.poll_interval_seconds);
        if (per) periodMs = per;
        return s;
      }
    }
  } catch { /* unreadable: as missing */ }
  // Missing, unreadable, or overwritten by a poll that lost the race to the newest read: that read's own count.
  return ack ? ack.after : null;
}
const wireOf = (s: NotificationSummary) => ({
  unread_count: s.unread_count, is_capped: s.is_capped, unread_cap: s.unread_cap, latest_id: s.latest_id, latest_created_at: s.latest_created_at,
  bars: s.bars.map(barWire),
});
function writeCache(s: NotificationSummary): void {
  const k = keyFor('summary');
  if (!k) return;
  lsSet(k, JSON.stringify({
    user_id: s.uid, ...wireOf(s),
    poll_interval_seconds: Math.round(periodMs / 1000), fetched_at: Date.now(),
    ...(seenAck ? { ack: seenAck } : {}),
  }));
}
/** A read: n notices, or all of them. */
type ReadDelta = number | 'all';
/** This account's newest read (any tab's): its mark, the read, and the reading tab's count after it (null: it had none). */
interface AckRecord { readonly mark: string; readonly delta: ReadDelta; readonly after: NotificationSummary | null }
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
function readAck(): AckRecord | null {
  const k = keyFor('ack');
  if (!k || !uid) return null;
  try {
    const p = JSON.parse(lsGet(k) || 'null') as unknown;
    if (!isObj(p) || p.user_id !== uid || typeof p.mark !== 'string' || !/^[\w.-]{1,64}$/.test(p.mark)) return null;
    const delta = p.delta === 'all' ? 'all' : typeof p.delta === 'number' && Number.isInteger(p.delta) && p.delta >= 0 ? p.delta : null;
    if (delta === null) return null;
    if (p.after !== null && !isObj(p.after)) return null;
    const after = p.after === null ? null : fromWire(p.after as SummaryWire, uid);
    if (p.after !== null && !after) return null;
    return { mark: p.mark, delta, after };
  } catch { return null; }
}
/** This account's newest read mark (any tab's), or null. */
function cachedAck(): string | null { const a = readAck(); return a ? a.mark : null; }
function afterRead(s: NotificationSummary, d: ReadDelta): NotificationSummary {
  return Object.freeze(d === 'all' ? { ...s, unread_count: 0, is_capped: false } : { ...s, unread_count: Math.max(0, s.unread_count - d) });
}
/**
 * Adopts a read mark another tab wrote; true when there was one (every answer issued before that mark is stale).
 * The read's count is painted at once: the reading tab's count after it, else this tab's count lowered by the read.
 */
function observeAck(): boolean {
  const a = readAck();
  if (!a || a.mark === seenAck) return false;
  seenAck = a.mark;
  ackRevision++;
  const next = a.after ?? (summary && summary.uid === uid ? afterRead(summary, a.delta) : null);
  if (next) setSummary(next);
  return true;
}
let ackSeq = 0;
/** Publishes a read (mark, read and count after it in one record no poll writes), then lowers the count here. */
function markRead(d: ReadDelta): void {
  ackRevision++;
  seenAck = Date.now().toString(36) + '.' + (++ackSeq).toString(36) + '.' + Math.random().toString(36).slice(2, 8);
  const after = summary && uid && summary.uid === uid ? afterRead(summary, d) : null;
  const k = keyFor('ack');
  // published with or without a summary in this tab
  if (k) lsSet(k, JSON.stringify({ mark: seenAck, user_id: uid, delta: d, after: after ? wireOf(after) : null }));
  if (after) { writeCache(after); setSummary(after); }
}
function lastAttempt(): number {
  const k = keyFor('attempt');
  if (!k) return 0;
  const n = parseInt(lsGet(k) || '0', 10);
  if (!Number.isFinite(n) || n < 0 || n > Date.now() + MAX_PERIOD_MS) return 0; // a future stamp is corrupt
  return n;
}
function noteAttempt(): void { const k = keyFor('attempt'); if (k) lsSet(k, String(Date.now())); }

function setSummary(s: NotificationSummary | null): void {
  summary = s;
  for (const l of [...listeners]) { try { l(summary); } catch { /* the listener's own */ } }
}

function transient(): void { backoffLevel = Math.min(MAX_BACKOFF_TICKS, backoffLevel ? backoffLevel * 2 : 1); backoffTicks = backoffLevel; }
function authRefused(): void { backoffLevel = Math.min(AUTH_MAX_BACKOFF_TICKS, backoffLevel ? backoffLevel * 2 : 1); backoffTicks = backoffLevel; }

// ---- poll ----
function ownCtx(): Ctx | null {
  const ctx = capture(null);
  return uid && ctx.account === uid && alive(ctx) ? ctx : null;
}

function poll(): void {
  if (stopped || inFlight || !uid) return;
  const ctx = ownCtx();
  if (!ctx) { stop(); return; }
  inFlight = true;
  noteAttempt();
  observeAck();
  const gen = generation, issuedAt = ackRevision, owner = uid;
  const stale = () => gen !== generation || stopped;
  api(notificationSummaryRoute, { ctx, timeoutMs: REQUEST_TIMEOUT_MS }).then((r) => {
    if (stale()) return;
    if (!alive(ctx)) { if (shownId() !== owner) stop(); return; } // storage changed hands, or a realm switch mid-flight
    const s = r && r.data && typeof r.data === 'object' ? fromWire(r.data, owner) : null;
    if (!s) { transient(); return; }
    backoffTicks = 0; backoffLevel = 0;
    if (issuedAt !== ackRevision) return; // a read the user made after this was issued wins
    if (observeAck()) return; // ...in another tab too, even before its storage event reached this one
    const per = clampPeriod(r.data && r.data.poll_interval_seconds);
    if (per) periodMs = per;
    writeCache(s);
    // A read another tab made between that check and this write: its mark stands (this write names the older one, so
    // no tab paints it) and this answer is not painted either.
    if (observeAck()) return;
    setSummary(s);
  }, (e: unknown) => {
    if (stale()) return;
    const x = (e || {}) as HubError;
    if (x.cancelled || !alive(ctx)) { if (shownId() !== owner) stop(); return; }
    // A refresh raced by another tab of this same session (it rotated the token; this page's session still holds, as
    // alive(ctx) just said): a failed poll, not a refusal. A real account or session change took the branch above.
    if (x.superseded) { transient(); return; }
    // The token refresh reached no verdict (the API or the network is down; the session is kept): it also sent
    // nothing, but it is an outage, not a refusal, so it backs off like a failed poll. So does a refresh the API refused
    // for maintenance (API_MAINTENANCE, unsent): the poll comes back once the work is done.
    if (x.code === 'REFRESH_UNAVAILABLE' || x.code === 'API_MAINTENANCE') { transient(); return; }
    // Refused before sending (not allowed here): never retried on a timer. The call's TIMEOUT bound reached while the
    // token refresh ran also sent nothing, but it is a slow network, not a refusal: it backs off below like a failed poll.
    if (x.notSent && x.code !== 'TIMEOUT') { stopped = true; return; }
    const st = typeof x.status === 'number' ? x.status : 0;
    if (st === 401) authRefused();
    else if (st === 404) { backoffLevel = MAX_BACKOFF_TICKS; backoffTicks = MAX_BACKOFF_TICKS; }
    else if (st === 0 || st === 429 || st >= 500) transient();
    else stopped = true; // another 4xx (a 403 from a permission change): terminal
  }).finally(() => {
    if (gen !== generation) return; // start/stop already reset the latch
    inFlight = false;
    if (pendingRefresh && !stopped) { pendingRefresh = false; tick(true); }
  });
}

function hidden(): boolean { try { return !hostEnv().visible(); } catch { return false; } }

function tick(force: boolean): void {
  if (stopped || !uid || hidden()) return;
  if (backoffTicks > 0) { backoffTicks--; return; }
  if (!force && Date.now() - lastAttempt() < periodMs) return;
  poll();
}

function schedule(): void {
  if (timer) clearInterval(timer);
  timer = setInterval(() => { tick(false); }, NOTIFY_TICK_MS);
}

function cleanupOrphans(current: string): void {
  try {
    const rm: string[] = [];
    for (let i = 0; i < localStore().length; i++) {
      const k = localStore().key(i);
      if (!k || k.indexOf(PREFIX) !== 0) continue;
      const rest = k.slice(PREFIX.length), sep = rest.indexOf(':');
      if (sep < 0 || rest.slice(0, sep) !== current) rm.push(k);
    }
    for (const k of rm) { try { localStore().removeItem(k); } catch { /* storage unavailable */ } }
  } catch { /* storage unavailable */ }
}

function start(next: string): void {
  if (uid === next && timer && !stopped) return;
  const wasStopped = stopped;
  const switched = uid !== null && uid !== next;
  uid = next;
  stopped = false;
  generation++;
  backoffTicks = 0; backoffLevel = 0;
  ackRevision++;
  seenAck = null;
  inFlight = false;
  pendingRefresh = false;
  if (switched || summary?.uid !== next) { periodMs = DEFAULT_PERIOD_MS; if (summary) setSummary(null); }
  cleanupOrphans(next);
  seenAck = cachedAck();
  const cached = readCache();
  if (cached) setSummary(cached);
  tick(wasStopped);
  schedule();
}

function stop(): void {
  stopped = true;
  pendingRefresh = false;
  generation++;
  inFlight = false;
  if (timer) { clearInterval(timer); timer = null; }
}

function forget(): void {
  stop();
  uid = null;
  periodMs = DEFAULT_PERIOD_MS;
  if (summary) setSummary(null);
}

// Follows the shown account: a new account restarts (painted count cleared at once), none stops and forgets.
function follow(): void {
  const id = shownId();
  // A shared-access (token) session has no account notifications: inert, no poll, no cache read or write.
  if (!id || tokenSession()) { if (uid) forget(); return; }
  if (id !== uid) start(id);
}

function wire(): void {
  if (!armed) { armed = true; if (wired) follow(); }
  if (wired) return;
  wired = true;
  subscribe(() => { if (armed && uid !== shownId()) follow(); });
  onTeardown((reason) => { if (reason !== 'switch') { armed = false; forget(); } });
  try {
    registrationGroup(() => {
      hostEnv().onVisibilityChange(() => { if (!hidden()) tick(false); });
      hostEnv().onExternalChange((_area, key) => {
        if (!uid) return;
        if ((key === 'access_token' || key === null) && !stopped && !ownCtx()) { stop(); return; }
        if (key !== keyFor('summary') && key !== keyFor('ack')) return;
        observeAck();
        const c = readCache();
        if (c) setSummary(c);
      });
      hostEnv().onLifecycle('pageshow', (e) => {
        if (e.persisted && !stopped && uid) { observeAck(); const c = readCache(); if (c) setSummary(c); tick(false); schedule(); }
      });
    }, () => { /* no document: tests without a DOM */ });
  } catch { /* no document: tests without a DOM */ }
  follow();
}

// ---- public ----

/** The last summary for the shown account, or null (starts the poller). */
export function notificationSummary(): NotificationSummary | null {
  wire();
  return summary && summary.uid === shownId() ? summary : null;
}

/** l(summary) on every change; returns the unsubscribe. Starts the poller. */
export function onNotificationSummary(l: (s: NotificationSummary | null) => void): () => void {
  listeners.add(l);
  wire();
  return () => { listeners.delete(l); };
}

/** Poll now (backoff still applies). One in flight: poll again when it settles (its answer predates the ask). */
export function refreshNotificationSummary(): void {
  wire();
  // A poller that stopped terminally (a 4xx, storage changed hands) restarts on an explicit ask for the same account.
  if (stopped && uid && shownId() === uid && !tokenSession()) { start(uid); return; }
  if (inFlight) { pendingRefresh = true; return; }
  tick(true);
}

/** The user just read n notices: lower the count here and in every tab, then poll. */
export function noteNotificationsRead(n: number): void {
  bindShown();
  markRead(Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
  refreshNotificationSummary();
}

/** The user marked every notice read. */
export function noteAllNotificationsRead(): void {
  bindShown();
  markRead('all');
  refreshNotificationSummary();
}

// A read may be the module's first call, or come before the identity event: it is bound to the shown account first, so
// its mark goes to that account's key (none for a token session or no account).
function bindShown(): void {
  wire();
  if (armed && uid !== shownId()) follow();
}

// ---- rows and the bounded unread read ----
const SEV = new Set(['INFO', 'SUCCESS', 'WARNING', 'ERROR']);
const TYPES = new Set(['MAINTENANCE', 'ANNOUNCEMENT', 'STATUS_UPDATE', 'BILLING']);

/** A picture's stored id: the sha256 of its bytes, lower-case hex. */
const IMAGE_ID_RE = /^[0-9a-f]{64}$/;
const IMAGE_W = [600, 2400] as const;
const IMAGE_H = [150, 1200] as const;
const within = (v: unknown, [lo, hi]: readonly [number, number]): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

/**
 * A row's `image` as the Hub draws it, all or none, by the API's own write rule: `id` a picture id, `dark_id` absent,
 * null or another picture id, the width and height whole pixels within the API's bounds and shape (3:2 to 4:1), `alt`
 * exactly as the API's write path would store it (storedAnnouncementText: one line, 1..200 code points, nothing to
 * clean or refuse). Anything else, a dark id equal to the light
 * one included, is no picture at all (the notice keeps its words); nothing is repaired.
 */
export function noticeImageOf(v: unknown): NotificationImage | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const x = v as Record<string, unknown>;
  if (typeof x.id !== 'string' || !IMAGE_ID_RE.test(x.id)) return null;
  const dark = x.dark_id;
  if (dark !== undefined && dark !== null && (typeof dark !== 'string' || !IMAGE_ID_RE.test(dark) || dark === x.id)) return null;
  if (!within(x.width, IMAGE_W) || !within(x.height, IMAGE_H)) return null;
  // Its shape as the API takes it: 1.5 <= width/height <= 4, in whole numbers (2w >= 3h and w <= 4h).
  if (2 * x.width < 3 * x.height || x.width > 4 * x.height) return null;
  const alt = storedAnnouncementText(x.alt, 'alt');
  if (alt === null) return null;
  return Object.freeze({ id: x.id, ...(typeof dark === 'string' ? { darkId: dark } : {}), alt, width: x.width, height: x.height });
}

const sameLink = (a: AnnouncementLink, b: AnnouncementLink): boolean => (a.kind === 'hub' ? b.kind === 'hub' && a.path === b.path : b.kind === 'web' && a.href === b.href);

/** One notice as the Hub shows it ; unknown severities read as INFO. `hosts`: the web hosts its link may open
 *  (default: this page's platform). */
export function notificationRow(n: unknown, hosts?: readonly string[]): NotificationRow {
  const x = (n && typeof n === 'object' ? n : {}) as Record<string, unknown>;
  const type = typeof x.type === 'string' && TYPES.has(x.type) ? (x.type as NoticeType) : undefined;
  // A link is read only when the row carries one (an older API sends none): checked as a bar's link is.
  const to = typeof x.link_url === 'string' && x.link_url !== '' ? safeAnnouncementLink(x.link_url, hosts ?? barHosts()) : null;
  // A bar-only row (display 'bar') is never in the inbox: it carries neither a picture nor a second link.
  const inbox = x.display !== 'bar';
  // The second link is read only beside a first one that passed, and never when it goes to the same place (compared
  // as the browser reads both: scheme and host in lower case, no default port, an empty path is "/").
  const to2 = inbox && to && typeof x.secondary_link_url === 'string' && x.secondary_link_url !== '' ? safeAnnouncementLink(x.secondary_link_url, hosts ?? barHosts()) : null;
  const second = to && to2 && !sameLink(to, to2) ? to2 : null;
  const image = !inbox || x.image === undefined || x.image === null ? null : noticeImageOf(x.image);
  return Object.freeze({
    id: str(x.id), title: str(x.title), message: str(x.message),
    severity: (typeof x.severity === 'string' && SEV.has(x.severity) ? x.severity : 'INFO') as NoticeSeverity,
    ...(type ? { type } : {}),
    at: str(x.created_at) || null,
    read: x.is_read === true,
    ...(x.is_global === true ? { global: true as const } : {}),
    ...(to ? { link: Object.freeze({ to, label: oneLineText(x.link_label, LINK_LABEL_MAX) }) } : {}),
    ...(second ? { secondaryLink: Object.freeze({ to: second, label: storedAnnouncementText(x.secondary_link_label, 'label') }) } : {}),
    ...(image ? { image } : {}),
  });
}

// The API's date-time (core/shape isoTime: ISO 8601 with a time and a zone, a real calendar date). A bare year or date
// ("2000") parses too, and Date.parse rolls February 30 over to March 2: neither orders anything.
const apiDateTime = (v: unknown): v is string => isoTime(v) !== undefined;

/** Whether a row of the unread list can be told apart and ordered: an id, an API date-time and is_read false. */
function unreadRowOk(n: unknown): boolean {
  if (!n || typeof n !== 'object') return false;
  const x = n as Record<string, unknown>;
  return typeof x.id === 'string' && x.id !== '' && apiDateTime(x.created_at) && x.is_read === false;
}

/** Unread notices newest first until older(row) or SINCE_PAGES pages (see the contract). */
export async function readUnreadSince(older: (row: NotificationRow) => boolean, ctx: Ctx): Promise<UnreadSince> {
  if (!alive(ctx) || tokenSession()) return { state: 'stale', rows: [], capped: false };
  const rows: NotificationRow[] = [];
  const ids = new Set<string>();
  let hit = false;
  try {
    for (let p = 1; ; p++) {
      const r = await api(notificationListRoute, { ctx, query: { unread_only: 'true', limit: SINCE_SIZE, page: p } });
      if (!alive(ctx)) return { state: 'stale', rows: [], capped: false };
      // A 200 without a list is not an empty inbox: it is unreadable, and the caller's baseline must not move.
      if (!r || !Array.isArray(r.data)) return { state: 'error', rows: [], capped: false };
      const raw = r.data;
      if (!raw.every(unreadRowOk)) return { state: 'error', rows: [], capped: false };
      for (const n of raw) {
        const x = notificationRow(n);
        if (ids.has(x.id)) continue; // a notice that arrived between pages moves the rest down one place
        ids.add(x.id);
        rows.push(x);
        if (!hit) { try { if (older(x)) hit = true; } catch { /* the caller's own */ } }
      }
      const pg = (r && r.pagination) || {};
      const pages = typeof pg.totalPages === 'number' ? pg.totalPages : 1;
      if (!hit && p < pages && p < SINCE_PAGES && raw.length) continue;
      return { state: 'ok', rows, total: typeof pg.total === 'number' ? pg.total : rows.length, capped: !hit && p < pages };
    }
  } catch (e) {
    if (!alive(ctx) || (e as HubError | null)?.cancelled) return { state: 'stale', rows: [], capped: false };
    return { state: 'error', rows: [], capped: false };
  }
}

/** Stops the poller and forgets everything, listeners too (session disposal, dispose.ts; tests). */
export function resetNotifications(): void {
  armed = false;
  forget();
  stopped = false;
  ackRevision = 0;
  seenAck = null;
  listeners.clear();
}

/** Test seam: the poller's internals. */
export function notificationPollerState() {
  return { uid, periodMs, stopped, inFlight, backoffTicks, backoffLevel, pendingRefresh, ackRevision, armed, timer: timer !== null };
}
