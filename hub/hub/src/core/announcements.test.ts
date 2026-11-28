// announcements.test.ts: the bar store (announcements.ts) over the summary poll: what is drawn, closing here and in
// every tab, the views budget and the seen protocol, refusals that turn server records off, the dismiss retry, the
// end-of-window timer, an older API without bars, and the account boundary.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BAR_SESSION_KEY, DISMISS_RETRY_MS, SEEN_JITTER_MAX_MS, SEEN_JITTER_MIN_MS, __announcementSeams, announcementShown, announcements,
  announcementsSettled, closeAnnouncement, onAnnouncements, resetAnnouncements,
} from './announcements';
import type * as Store from './announcements';
import { notificationSummary, refreshNotificationSummary } from './notifications';
import { onPending, type HubError } from './api';
import { bump } from './ctx';
import { hostEnv } from './host-env';
import { boot, calls, onFetch, type Call, type Reply, UID } from './test/env';

const ACK = `hub_notif:${UID}:bar_ack`;
const SUM = `hub_notif:${UID}:summary`, ATT = `hub_notif:${UID}:attempt`;
const NOW = Date.parse('2026-11-24T12:00:00Z');
const bar = (o: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 'n1', bar_kind: 'notice', display: 'bar', title: 'Words', bar_text: null, dismissible: true, auto_close_after_seconds: null,
  auto_close_after_views: null, link_url: null, link_label: null, bar_rev: 1, bar_views: 0, starts_at: null, expires_at: null,
  created_at: '2026-11-24T10:00:00Z', ...o,
});
const summary = (bars: unknown[] | undefined): Reply => ({
  status: 200,
  body: { data: { unread_count: 0, is_capped: false, latest_id: null, latest_created_at: null, ...(bars === undefined ? {} : { bars }) } },
});
const err = (status: number, code: string | null): Reply => ({ status, body: { statusCode: status, error: code, code, message: 'err' } });
const dismissCalls = () => calls.filter((c) => c.url.includes('/bar/dismiss'));
const seenCalls = () => calls.filter((c) => c.url.includes('/bar/seen'));
const ids = () => announcements().map((a) => a.id);

/** The API: the summary answers `bars`; dismiss and seen answer `side` (default ok). */
let bars: unknown[] | undefined = [];
let side: (c: Call) => Reply | Promise<Reply> = () => ({ status: 200, body: { data: {} } });
function api(): void {
  onFetch((c) => (c.url.includes('/notifications/summary') ? summary(bars) : side(c)));
}
async function flush(): Promise<void> { for (let i = 0; i < 30; i++) await vi.advanceTimersByTimeAsync(0); }
async function start(list: unknown[] | undefined, storage?: Record<string, string>): Promise<void> {
  bars = list;
  boot({ storage });
  api();
  onAnnouncements(() => {});
  await flush();
}
function visibility(v: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  vi.setSystemTime(NOW);
  visibility('visible');
  resetAnnouncements();
  bars = [];
  side = () => ({ status: 200, body: { data: {} } });
  __announcementSeams.setRandom(() => 0);
});
afterEach(() => {
  resetAnnouncements();
  __announcementSeams.setRandom(null);
  vi.useRealTimers();
});

describe('what is drawn', () => {
  it('the summary bars, in the stack order; an older API with no bars is none', async () => {
    await start([bar({ id: 'a' }), bar({ id: 'b', bar_kind: 'incident', dismissible: false })]);
    expect(ids()).toEqual(['b', 'a']);
    resetAnnouncements();
    await start(undefined);
    expect(ids()).toEqual([]);
  });
  it('outside its window is not drawn; a bar ending within the hour leaves at its end without a poll', async () => {
    await start([
      bar({ id: 'later', starts_at: '2026-11-24T13:00:00Z' }),
      bar({ id: 'ended', expires_at: '2026-11-24T11:00:00Z' }),
      bar({ id: 'ending', expires_at: '2026-11-24T12:10:00Z' }),
    ]);
    expect(ids()).toEqual(['ending']);
    // The summary keeps answering the bar: only the timer takes it off.
    await vi.advanceTimersByTimeAsync(10 * 60_000 - 1000);
    expect(ids()).toEqual(['ending']);
    await vi.advanceTimersByTimeAsync(1_100);
    expect(ids()).toEqual([]);
  });
});

describe('hydrating', () => {
  it('the summary the poller already holds (this browser\'s cache, polled recently) draws at once, without a poll', async () => {
    bars = [];
    boot({ storage: {
      [SUM]: JSON.stringify({ user_id: UID, unread_count: 0, is_capped: false, poll_interval_seconds: 300, bars: [bar({ id: 'cached', bar_kind: 'incident', dismissible: false })] }),
      [ATT]: String(NOW - 10_000),
    } });
    api();
    // The shell's other parts start the poller first (LiveShellData reads the summary before the notice row mounts).
    expect(notificationSummary()?.bars.map((a) => a.id)).toEqual(['cached']);
    await flush();
    onAnnouncements(() => {});
    expect(ids()).toEqual(['cached']);
    expect(calls.filter((c) => c.url.includes('/notifications/summary'))).toHaveLength(0);
  });
});

describe('closing', () => {
  it('a close is kept in this browser at once, then sent with the reason and the revision shown; never a read', async () => {
    await start([bar({ id: 'a', bar_rev: 3 })]);
    const a = announcements()[0]!;
    expect(closeAnnouncement(a, 'manual')).toBe(true);
    expect(ids()).toEqual([]);
    expect(JSON.parse(localStorage.getItem(ACK)!)).toMatchObject({ user_id: UID, closed: { a: { rev: 3, why: 'manual' } } });
    await flush();
    expect(dismissCalls()).toHaveLength(1);
    expect(dismissCalls()[0]).toMatchObject({ method: 'PUT', body: { reason: 'manual', rev: 3 } });
    expect(dismissCalls()[0]!.url).toMatch(/\/notifications\/a\/bar\/dismiss$/);
    expect(calls.some((c) => /\/read\b/.test(c.url))).toBe(false);
  });
  it('a bar nobody may close cannot be closed, and an old close record never hides it', async () => {
    await start([bar({ id: 'p', bar_kind: 'incident', dismissible: false })], { [ACK]: JSON.stringify({ user_id: UID, closed: { p: { rev: 9, at: NOW, why: 'manual' } }, views: {} }) });
    expect(ids()).toEqual(['p']);
    expect(closeAnnouncement(announcements()[0]!, 'manual')).toBe(false);
    await flush();
    expect(ids()).toEqual(['p']);
    expect(dismissCalls()).toHaveLength(0);
  });
  it('a new revision (reshow) shows again after a close of the old one', async () => {
    await start([bar({ id: 'a', bar_rev: 1 })]);
    closeAnnouncement(announcements()[0]!, 'manual');
    expect(ids()).toEqual([]);
    bars = [bar({ id: 'a', bar_rev: 2 })];
    await vi.advanceTimersByTimeAsync(61_000);
    refreshNotificationSummary(); await flush();
    expect(ids()).toEqual(['a']);
  });
  it('another tab closed it: gone here through the storage event, nothing sent from this tab', async () => {
    await start([bar({ id: 'a' }), bar({ id: 'b' })]);
    localStorage.setItem(ACK, JSON.stringify({ user_id: UID, closed: { a: { rev: 1, at: NOW, why: 'manual' } }, views: {} }));
    window.dispatchEvent(new StorageEvent('storage', { key: ACK, storageArea: localStorage }));
    expect(ids()).toEqual(['b']);
    await flush();
    expect(dismissCalls()).toHaveLength(0);
  });
  it('a second tab (its own store) closing reaches the first', async () => {
    await start([bar({ id: 'a' })]);
    const spec = './announcements.ts?tab=b';
    const other = (await import(/* @vite-ignore */ spec)) as typeof Store;
    other.resetAnnouncements();
    other.onAnnouncements(() => {});
    // No poll: the summary the poller already holds is read when the store wires up.
    expect(other.announcements().map((a) => a.id)).toEqual(['a']);
    other.closeAnnouncement(other.announcements()[0]!, 'manual');
    window.dispatchEvent(new StorageEvent('storage', { key: ACK, storageArea: localStorage }));
    expect(ids()).toEqual([]);
    other.resetAnnouncements();
  });
  it('a close record naming another account is ignored', async () => {
    await start([bar({ id: 'a' })], { [ACK]: JSON.stringify({ user_id: 'someone-else', closed: { a: { rev: 1, at: NOW, why: 'manual' } }, views: {} }) });
    expect(ids()).toEqual(['a']);
  });
  it('a lost close is sent once more; the bar stays closed here either way', async () => {
    let n = 0;
    side = (c) => (c.url.includes('/bar/dismiss') && ++n === 1 ? err(503, null) : { status: 200, body: { data: {} } });
    await start([bar({ id: 'a' })]);
    closeAnnouncement(announcements()[0]!, 'manual');
    await flush();
    expect(dismissCalls().length).toBeGreaterThanOrEqual(1);
    await vi.advanceTimersByTimeAsync(DISMISS_RETRY_MS + 10); await flush();
    expect(n).toBeGreaterThanOrEqual(2);
    expect(ids()).toEqual([]);
  });
  it('a 403 (a realm session) turns server records off for this page; closes and views stay local', async () => {
    side = () => err(403, 'REALM_FORBIDDEN');
    await start([bar({ id: 'a' }), bar({ id: 'b' })]);
    closeAnnouncement(announcements()[0]!, 'manual');
    await flush();
    expect(__announcementSeams.localOnly()).toBe(true);
    const sent = dismissCalls().length;
    closeAnnouncement(announcements()[0]!, 'manual');
    await flush();
    expect(dismissCalls().length).toBe(sent);
    expect(ids()).toEqual([]);
  });
  it('a close is sent once, however often it is asked for', async () => {
    await start([bar({ id: 'a' })]);
    const a = announcements()[0]!;
    closeAnnouncement(a, 'manual');
    closeAnnouncement(a, 'manual');
    closeAnnouncement(a, 'auto_seconds');
    await flush();
    expect(dismissCalls()).toHaveLength(1);
  });
  it('only a real refusal turns records off: not a network loss, a realm switch, a token refresh elsewhere or a cancel', () => {
    const r = (e: Partial<HubError> & Record<string, unknown>) => __announcementSeams.refuses(e as HubError);
    expect(r({ notSent: true, status: 0, code: 'NETWORK' })).toBe(false);
    expect(r({ notSent: true, stale: true, kind: 'not_sent' })).toBe(false);
    expect(r({ notSent: true, status: 401, superseded: true })).toBe(false);
    expect(r({ cancelled: true, status: 0 })).toBe(false);
    expect(r({ notSent: true, code: 'TIMEOUT' })).toBe(false);
    expect(r({ notSent: true, code: 'TOKEN_SESSION_REFUSED' })).toBe(true);
    expect(r({ notSent: true, code: 'FRAMED_ACTION_REFUSED' })).toBe(true);
    expect(r({ status: 403, code: 'REALM_FORBIDDEN' })).toBe(true);
    expect(r({ status: 403, code: 'BAR_NOT_DISMISSIBLE' })).toBe(false);
    expect(r({ status: 503 })).toBe(false);
  });
  it('a network loss keeps records on', async () => {
    side = (c) => (c.url.includes('/bar/') ? { status: 0, network: true } : { status: 200, body: { data: {} } });
    await start([bar({ id: 'a' })]);
    closeAnnouncement(announcements()[0]!, 'manual');
    await flush();
    await vi.advanceTimersByTimeAsync(DISMISS_RETRY_MS + 10); await flush();
    expect(__announcementSeams.localOnly()).toBe(false);
  });
  it('a realm switch while a close is out: no "may have gone through" notice, no second send', async () => {
    let release!: () => void;
    side = (c) => (c.url.includes('/bar/dismiss') ? new Promise<Reply>((r) => { release = () => r({ status: 200, body: { data: {} } }); }) : { status: 200, body: { data: {} } });
    await start([bar({ id: 'a' })]);
    const notices = vi.fn();
    const off = onPending(notices);
    closeAnnouncement(announcements()[0]!, 'manual');
    await flush();
    bump('switch');
    release();
    await flush();
    await vi.advanceTimersByTimeAsync(DISMISS_RETRY_MS + 10); await flush();
    off();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(notices).not.toHaveBeenCalled();
    expect(dismissCalls()).toHaveLength(1);
  });
  it('a late 403 for an account no longer shown changes nothing', async () => {
    let release!: () => void;
    side = (c) => (c.url.includes('/bar/dismiss') ? new Promise<Reply>((r) => { release = () => r(err(403, 'REALM_FORBIDDEN')); }) : { status: 200, body: { data: {} } });
    await start([bar({ id: 'a' })]);
    closeAnnouncement(announcements()[0]!, 'manual');
    await flush();
    resetAnnouncements(); // the account ends (sign-out, switch): the store forgets it
    release();
    await flush();
    expect(__announcementSeams.localOnly()).toBe(false);
  });
  it('403 BAR_NOT_DISMISSIBLE does not turn records off', async () => {
    side = (c) => (c.url.includes('/bar/dismiss') ? err(403, 'BAR_NOT_DISMISSIBLE') : { status: 200, body: { data: {} } });
    await start([bar({ id: 'a' })]);
    closeAnnouncement(announcements()[0]!, 'manual');
    await flush();
    expect(__announcementSeams.localOnly()).toBe(false);
  });
});

describe('views and seen', () => {
  it('shown: one view counted here and one seen sent, 1 to 8 s later, once per tab session', async () => {
    await start([bar({ id: 'a', bar_rev: 2 })]);
    const a = announcements()[0]!;
    announcementShown(a);
    announcementShown(a);
    expect(JSON.parse(sessionStorage.getItem(BAR_SESSION_KEY)!)).toMatchObject({ user_id: UID, shown: ['a:2'] });
    expect(JSON.parse(localStorage.getItem(ACK)!).views).toEqual({ a: { rev: 2, n: 1 } });
    await vi.advanceTimersByTimeAsync(SEEN_JITTER_MIN_MS - 10); await flush();
    expect(seenCalls()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(20); await flush();
    expect(seenCalls()).toHaveLength(1);
    expect(seenCalls()[0]).toMatchObject({ method: 'POST', body: { rev: 2 } });
    await vi.advanceTimersByTimeAsync(SEEN_JITTER_MAX_MS * 2); await flush();
    expect(seenCalls()).toHaveLength(1);
  });
  it('a tab out of sight counts no view and spends no budget; in sight it does', async () => {
    await start([bar({ id: 'a', auto_close_after_views: 1 })]);
    visibility('hidden');
    announcementShown(announcements()[0]!);
    expect(sessionStorage.getItem(BAR_SESSION_KEY)).toBeNull();
    expect(JSON.parse(localStorage.getItem(ACK) ?? '{"views":{}}').views).toEqual({});
    visibility('visible');
    announcementShown(announcements()[0]!);
    expect(JSON.parse(localStorage.getItem(ACK)!).views).toEqual({ a: { rev: 1, n: 1 } });
  });
  it('this browser counts on from the API\'s views (other devices), not from zero', async () => {
    await start([bar({ id: 'a', auto_close_after_views: 5, bar_views: 2 })]);
    announcementShown(announcements()[0]!);
    expect(JSON.parse(localStorage.getItem(ACK)!).views).toEqual({ a: { rev: 1, n: 3 } });
  });
  it('another tab spending the view budget never takes a bar this tab session is showing; a person\'s close does', async () => {
    await start([bar({ id: 'a', auto_close_after_views: 1 }), bar({ id: 'b', auto_close_after_views: 1 })]);
    for (const x of announcements()) announcementShown(x);
    // Another tab (its own session) found both over budget and closed them as auto_views; then a person closed b there.
    localStorage.setItem(ACK, JSON.stringify({ user_id: UID, views: { a: { rev: 1, n: 1 }, b: { rev: 1, n: 1 } },
      closed: { a: { rev: 1, at: NOW, why: 'auto_views' }, b: { rev: 1, at: NOW, why: 'manual' } } }));
    window.dispatchEvent(new StorageEvent('storage', { key: ACK, storageArea: localStorage }));
    expect(ids()).toEqual(['a']);
  });
  it('a person\'s close after another tab\'s auto_views close of the same revision replaces that record (kept on reload)', async () => {
    await start([bar({ id: 'a', auto_close_after_views: 1 })]);
    announcementShown(announcements()[0]!);
    const rec = JSON.parse(localStorage.getItem(ACK)!);
    localStorage.setItem(ACK, JSON.stringify({ ...rec, closed: { a: { rev: 1, at: NOW, why: 'auto_views' } } }));
    window.dispatchEvent(new StorageEvent('storage', { key: ACK, storageArea: localStorage }));
    expect(ids()).toEqual(['a']);
    closeAnnouncement(announcements()[0]!, 'manual');
    expect(JSON.parse(localStorage.getItem(ACK)!).closed.a).toMatchObject({ rev: 1, why: 'manual' });
    // A reload (this page's memory gone, the tab session kept) does not bring it back.
    resetAnnouncements();
    expect(ids()).toEqual([]);
  });
  it('a tab out of sight never closes a bar over its budget; it does once in sight', async () => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    const b = bar({ id: 'a', auto_close_after_views: 2 });
    // The summary from this browser's cache (a hidden tab polls nothing), with this browser's views over the budget.
    await start([b], {
      [SUM]: JSON.stringify({ user_id: UID, unread_count: 0, is_capped: false, poll_interval_seconds: 300, bars: [b] }),
      [ATT]: String(NOW - 10_000),
      [ACK]: JSON.stringify({ user_id: UID, closed: {}, views: { a: { rev: 1, n: 3 } } }),
    });
    expect(notificationSummary()?.bars.map((x) => x.id)).toEqual(['a']);
    expect(ids()).toEqual([]);
    expect(dismissCalls()).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem(ACK)!).closed).toEqual({});
    visibility('visible');
    await flush();
    expect(dismissCalls()).toHaveLength(1);
    expect(dismissCalls()[0]).toMatchObject({ body: { reason: 'auto_views' } });
  });
  it('closed within the jitter: the seen is not sent (the dismiss counts the view)', async () => {
    await start([bar({ id: 'a' })]);
    const a = announcements()[0]!;
    announcementShown(a);
    await vi.advanceTimersByTimeAsync(SEEN_JITTER_MIN_MS - 500); await flush();
    closeAnnouncement(a, 'manual');
    await vi.advanceTimersByTimeAsync(SEEN_JITTER_MAX_MS * 2); await flush();
    expect(dismissCalls()).toHaveLength(1);
    expect(seenCalls()).toHaveLength(0);
  });
  it('closed in another tab within the jitter: the seen is not sent from this one', async () => {
    await start([bar({ id: 'a' })]);
    announcementShown(announcements()[0]!);
    const rec = JSON.parse(localStorage.getItem(ACK)!);
    localStorage.setItem(ACK, JSON.stringify({ ...rec, closed: { a: { rev: 1, at: NOW, why: 'manual' } } }));
    window.dispatchEvent(new StorageEvent('storage', { key: ACK, storageArea: localStorage }));
    expect(ids()).toEqual([]);
    await vi.advanceTimersByTimeAsync(SEEN_JITTER_MAX_MS * 2); await flush();
    expect(seenCalls()).toHaveLength(0);
  });
  it('the jitter is at most SEEN_JITTER_MAX_MS', async () => {
    __announcementSeams.setRandom(() => 0.999999);
    await start([bar({ id: 'a' })]);
    announcementShown(announcements()[0]!);
    await vi.advanceTimersByTimeAsync(SEEN_JITTER_MAX_MS); await flush();
    expect(seenCalls()).toHaveLength(1);
  });
  it('hidden during the jitter: waits for sight again', async () => {
    await start([bar({ id: 'a' })]);
    announcementShown(announcements()[0]!);
    visibility('hidden');
    await vi.advanceTimersByTimeAsync(SEEN_JITTER_MAX_MS); await flush();
    expect(seenCalls()).toHaveLength(0);
    visibility('visible');
    await vi.advanceTimersByTimeAsync(SEEN_JITTER_MAX_MS); await flush();
    expect(seenCalls()).toHaveLength(1);
  });
  it('first render of a revision over its view budget: not drawn, closed with auto_views', async () => {
    await start([bar({ id: 'a', auto_close_after_views: 3, bar_views: 3 }), bar({ id: 'b', auto_close_after_views: 3, bar_views: 2 })]);
    expect(ids()).toEqual(['b']);
    await flush();
    expect(dismissCalls()).toHaveLength(1);
    expect(dismissCalls()[0]).toMatchObject({ body: { reason: 'auto_views', rev: 1 } });
    expect(dismissCalls()[0]!.url).toContain('/notifications/a/');
  });
  it('this browser\'s own views count when the API has fewer (records off)', async () => {
    await start([bar({ id: 'a', auto_close_after_views: 2, bar_views: 0 })], { [ACK]: JSON.stringify({ user_id: UID, closed: {}, views: { a: { rev: 1, n: 2 } } }) });
    expect(ids()).toEqual([]);
  });
  it('a bar this tab session already showed stays for the session even once the budget is reached', async () => {
    await start([bar({ id: 'a', auto_close_after_views: 1, bar_views: 0 })]);
    announcementShown(announcements()[0]!);
    bars = [bar({ id: 'a', auto_close_after_views: 1, bar_views: 1 })];
    await vi.advanceTimersByTimeAsync(61_000);
    refreshNotificationSummary(); await flush();
    expect(ids()).toEqual(['a']);
  });
});

describe('the account boundary', () => {
  it('reset leaves the storage and visibility listeners alone: wiring again adds none', async () => {
    await start([bar({ id: 'a' })]);
    const env = hostEnv();
    const ext = vi.spyOn(env, 'onExternalChange');
    const vis = vi.spyOn(env, 'onVisibilityChange');
    for (let i = 0; i < 3; i++) {
      resetAnnouncements();
      announcements();
    }
    expect(ext).not.toHaveBeenCalled();
    expect(vis).not.toHaveBeenCalled();
    ext.mockRestore();
    vis.mockRestore();
  });
  it('the bars are settled once the first summary arrives (none or some), and the change is heard', async () => {
    let answer: (r: Reply) => void = () => {};
    boot({});
    onFetch((c) => (c.url.includes('/notifications/summary') ? new Promise<Reply>((r) => { answer = r; }) : side(c)));
    const heard = vi.fn();
    onAnnouncements(heard);
    await flush();
    expect(announcementsSettled()).toBe(false);
    answer(summary([]));
    await flush();
    expect(announcementsSettled()).toBe(true);
    expect(heard).toHaveBeenCalled();
  });
  it('reset forgets the session: no listeners, no pending seen; wiring again reads the poller afresh', async () => {
    await start([bar({ id: 'a' }), bar({ id: 'b' })]);
    const heard = vi.fn();
    onAnnouncements(heard);
    announcementShown(announcements()[0]!);
    resetAnnouncements();
    await vi.advanceTimersByTimeAsync(SEEN_JITTER_MAX_MS * 2); await flush();
    expect(seenCalls()).toHaveLength(0);
    // Still signed in here: wiring again draws what the poller holds; the old listener hears nothing of it.
    expect(ids()).toEqual(['b', 'a']);
    closeAnnouncement(announcements()[0]!, 'manual');
    expect(heard).not.toHaveBeenCalled();
  });
});
