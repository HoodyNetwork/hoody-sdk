// notifications: a read made in another tab wins over this tab's older poll, and an unread read that
// answers without a list is an error, never an empty inbox.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { capture } from './ctx';
import { noteAllNotificationsRead, noteNotificationsRead, notificationPollerState, notificationSummary, onNotificationSummary, readUnreadSince, refreshNotificationSummary } from './notifications';
import type * as Notifications from './notifications';
import { boot, calls, onFetch, settle, UID } from './test/env';

type Tab = typeof Notifications;
const opened: Tab[] = [];
/** Another tab of the same session: its own copy of the poller module (its own state), the same storage and session. */
async function otherTab(name: string): Promise<Tab> {
  const spec = './notifications.ts?tab=' + name;
  const t = (await import(/* @vite-ignore */ spec)) as Tab;
  t.resetNotifications();
  opened.push(t);
  return t;
}

const SUM = `hub_notif:${UID}:summary`, ACK = `hub_notif:${UID}:ack`;
const answer = (n: number) => ({ status: 200, body: { data: { unread_count: n, is_capped: false, latest_id: 'n' + n, latest_created_at: '2026-10-23T08:00:00Z' } } });
async function flush(): Promise<void> { for (let i = 0; i < 20; i++) await settle(); }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
  vi.setSystemTime(Date.parse('2026-10-23T09:00:00Z'));
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
});
afterEach(() => { for (const t of opened.splice(0)) t.resetNotifications(); vi.useRealTimers(); });

/** The read record a tab publishes (noteNotificationsRead / noteAllNotificationsRead); `after` null: it had no count. */
const ackRecord = (mark: string, after: number | null, delta: number | 'all' = 'all') => JSON.stringify({
  mark, user_id: UID, delta, after: after === null ? null : { unread_count: after, is_capped: false, unread_cap: null, latest_id: 'n5', latest_created_at: null },
});
/** What another tab's noteAllNotificationsRead() leaves in the shared cache. */
function otherTabReadAll(ack: string): void {
  localStorage.setItem(ACK, ackRecord(ack, 0));
  localStorage.setItem(SUM, JSON.stringify({ user_id: UID, unread_count: 0, is_capped: false, latest_id: 'n5', poll_interval_seconds: 300, ack }));
}

describe('a read made in another tab', () => {
  it('drops this tab\'s older poll answer even when the storage event has not arrived yet', async () => {
    boot();
    onFetch(() => answer(5));
    onNotificationSummary(() => {});
    await flush();
    let release!: () => void;
    onFetch(() => new Promise((r) => { release = () => r(answer(5)); }));
    refreshNotificationSummary(); await flush();
    otherTabReadAll('b-ack-1'); // no storage event delivered yet
    release(); await flush();
    expect(JSON.parse(localStorage.getItem(SUM)!)).toMatchObject({ unread_count: 0, ack: 'b-ack-1' });
  });
  it('after the storage event, both tabs keep zero and a later poll keeps the mark', async () => {
    boot();
    onFetch(() => answer(5));
    onNotificationSummary(() => {});
    await flush();
    let release!: () => void;
    onFetch(() => new Promise((r) => { release = () => r(answer(5)); }));
    refreshNotificationSummary(); await flush();
    otherTabReadAll('b-ack-2');
    window.dispatchEvent(new StorageEvent('storage', { key: SUM }));
    expect(notificationSummary()?.unread_count).toBe(0);
    release(); await flush();
    expect(notificationSummary()?.unread_count).toBe(0);
    expect(JSON.parse(localStorage.getItem(SUM)!).unread_count).toBe(0);
    // A poll issued after the read paints and keeps the mark.
    onFetch(() => answer(1));
    refreshNotificationSummary(); await flush();
    expect(notificationSummary()?.unread_count).toBe(1);
    expect(JSON.parse(localStorage.getItem(SUM)!)).toMatchObject({ unread_count: 1, ack: 'b-ack-2' });
  });
});

describe('the read mark is published by every read and never undone by a poll', () => {
  it('a read made before this tab has any summary still publishes its mark', async () => {
    boot();
    let release!: () => void;
    onFetch(() => new Promise((r) => { release = () => r(answer(5)); }));
    onNotificationSummary(() => {});
    await flush();
    expect(notificationSummary()).toBeNull();
    noteAllNotificationsRead();
    const mark = JSON.parse(localStorage.getItem(ACK)!).mark;
    expect(mark).toMatch(/^[\w.-]{1,64}$/);
    release(); await flush();
    // The answer issued before the read is dropped here; the cache never shows a count from before it.
    const cached = localStorage.getItem(SUM);
    if (cached) expect(JSON.parse(cached).ack).toBe(mark);
  });
  it('another tab with a painted count drops its older poll once a summary-less read publishes the mark', async () => {
    boot();
    onFetch(() => answer(5));
    onNotificationSummary(() => {});
    await flush();
    expect(notificationSummary()?.unread_count).toBe(5);
    let release!: () => void;
    onFetch(() => new Promise((r) => { release = () => r(answer(5)); }));
    refreshNotificationSummary(); await flush();
    localStorage.setItem(ACK, ackRecord('b-ack-3', null, 2)); // the reading tab had no summary: its mark and the read only
    release(); await flush();
    expect(JSON.parse(localStorage.getItem(SUM)!).ack).not.toBe('b-ack-3');
    expect(JSON.parse(localStorage.getItem(ACK)!).mark).toBe('b-ack-3');
    // This tab lowered its own count by the read (5 - 2) instead of keeping the count from before it.
    expect(notificationSummary()?.unread_count).toBe(3);
    // The poll issued after the mark paints and names it.
    onFetch(() => answer(2));
    refreshNotificationSummary(); await flush();
    expect(JSON.parse(localStorage.getItem(SUM)!)).toMatchObject({ unread_count: 2, ack: 'b-ack-3' });
  });
  it('a read another tab makes between the poll\'s last check and its write stands', async () => {
    boot();
    onFetch(() => answer(5));
    onNotificationSummary(() => {});
    await flush();
    onFetch(() => answer(7));
    noteNotificationsRead(0); // this tab's own mark, then the summary poll
    // The other tab's read lands just before this tab's poll write reaches storage.
    const real = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;
    const store = localStorage;
    let raced = false;
    const racing = new Proxy(store, {
      get(o, k) {
        if (k === 'setItem') return (key: string, v: string) => {
          if (!raced && key === SUM && JSON.parse(v).unread_count === 7) { raced = true; otherTabReadAll('b-ack-4'); }
          o.setItem(key, v);
        };
        const x = Reflect.get(o, k, o) as unknown;
        return typeof x === 'function' ? (x as (...a: unknown[]) => unknown).bind(o) : x;
      },
    });
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => racing });
    try { await flush(); } finally { Object.defineProperty(globalThis, 'localStorage', real); }
    expect(raced).toBe(true);
    expect(JSON.parse(localStorage.getItem(ACK)!).mark).toBe('b-ack-4');
    expect(notificationSummary()?.unread_count).toBe(0);
    // The summary the poll wrote names the older mark: no tab paints it; it reads back as the read's own count.
    window.dispatchEvent(new StorageEvent('storage', { key: SUM }));
    expect(notificationSummary()?.unread_count).toBe(0);
  });
});

describe('two tabs through the real read and poll handlers', () => {
  it('a read as the first call is bound to the shown account and publishes its mark there', async () => {
    boot();
    onFetch(() => answer(0));
    noteAllNotificationsRead(); // nothing read or subscribed before
    const rec = JSON.parse(localStorage.getItem(ACK)!);
    expect(rec).toMatchObject({ user_id: UID, delta: 'all', after: null });
    expect(rec.mark).toMatch(/^[\w.-]{1,64}$/);
    expect(notificationPollerState()).toMatchObject({ uid: UID, armed: true });
    await flush();
    expect(JSON.parse(localStorage.getItem(SUM)!)).toMatchObject({ unread_count: 0, ack: rec.mark });
  });
  it('another tab on a count adopts a first-call read at once', async () => {
    boot();
    onFetch(() => answer(4));
    onNotificationSummary(() => {});
    await flush();
    expect(notificationSummary()?.unread_count).toBe(4);
    const b = await otherTab('first-read');
    const held: Array<() => void> = [];
    onFetch(() => new Promise((r) => { held.push(() => r(answer(0))); }));
    b.noteNotificationsRead(3); // tab B's first call
    window.dispatchEvent(new StorageEvent('storage', { key: ACK }));
    expect(notificationSummary()?.unread_count).toBe(1); // 4 lowered by the read, before any poll answers
    for (const r of held) r();
    await flush();
  });
  it('a poll that loses the race to a read leaves no tab on its count, before another poll answers', async () => {
    boot();
    onFetch(() => answer(7));
    onNotificationSummary(() => {});
    await flush();
    const a = await otherTab('reader');
    a.onNotificationSummary(() => {});
    await flush();
    expect(a.notificationSummary()?.unread_count).toBe(7);
    expect(notificationSummary()?.unread_count).toBe(7);
    // This tab's poll is out; every poll after it is held, so nothing but the read can lower the count.
    let release!: () => void;
    const held: Array<() => void> = [];
    let first = true;
    onFetch(() => new Promise((r) => {
      if (first) { first = false; release = () => r(answer(7)); } else held.push(() => r(answer(0)));
    }));
    refreshNotificationSummary(); await flush();
    // Tab A's read lands between this poll's last check and its write.
    const store = localStorage, real = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;
    let raced = false;
    const racing = new Proxy(store, {
      get(o, k) {
        if (k === 'setItem') return (key: string, v: string) => {
          if (!raced && key === SUM && JSON.parse(v).unread_count === 7) { raced = true; a.noteAllNotificationsRead(); }
          o.setItem(key, v);
        };
        const x = Reflect.get(o, k, o) as unknown;
        return typeof x === 'function' ? (x as (...a: unknown[]) => unknown).bind(o) : x;
      },
    });
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => racing });
    try { release(); await flush(); } finally { Object.defineProperty(globalThis, 'localStorage', real); }
    expect(raced).toBe(true);
    // The losing write reached the summary key, naming the older mark.
    expect(JSON.parse(localStorage.getItem(SUM)!)).toMatchObject({ unread_count: 7 });
    expect(held.length).toBeGreaterThan(0); // tab A's own poll after the read has not answered
    expect(notificationSummary()?.unread_count).toBe(0);
    window.dispatchEvent(new StorageEvent('storage', { key: SUM })); // both tabs see the losing write
    expect(notificationSummary()?.unread_count).toBe(0);
    expect(a.notificationSummary()?.unread_count).toBe(0);
    // A third tab opening now hydrates the read's count, not the losing write.
    const c = await otherTab('late');
    c.onNotificationSummary(() => {});
    expect(c.notificationSummary()?.unread_count).toBe(0);
    for (const r of held.splice(0)) r();
    await flush();
  });
});

describe('readUnreadSince: an answer without a list', () => {
  it.each([[{}], [{ data: null }], [{ data: {} }], [{ data: 'x' }]])('%j is an error, not an empty inbox', async (body) => {
    boot();
    onFetch(() => ({ status: 200, body }));
    expect(await readUnreadSince(() => false, capture())).toEqual({ state: 'error', rows: [], capped: false });
    expect(calls.filter((c) => c.url.includes('/notifications?'))).toHaveLength(1);
  });
});
