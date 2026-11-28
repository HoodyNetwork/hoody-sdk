// The alert engine at the edges of its baseline: two notices of the same millisecond (the API orders them by id,
// newest first), and an unread read that answered nothing readable (the baseline must not move).
import { describe, expect, it, vi } from 'vitest';
import { freshNotices, olderThanSeen, type NotificationRow as Notice, type Seen } from '@core/shell';
import { createAlertEngine, type EngineDeps, type Summary, type UnreadRead } from './engine';

const AT = '2026-10-23T08:00:00.000Z';
const n = (id: string, at: string, read = false): Notice => ({ id, title: `T ${id}`, message: 'm', severity: 'INFO', at, read });
const sum = (latest: string, at: string): Summary => ({ uid: 'u1', unread_count: 1, latest_id: latest, latest_created_at: at });
const flush = () => new Promise((r) => setTimeout(r, 0));

function setup(reads: Array<UnreadRead | ((older: (x: Notice) => boolean) => UnreadRead)>) {
  const seen = new Map<string, Seen>();
  const shown = new Map<string, readonly string[]>();
  let summary: Summary | null = null;
  const stops: Notice[][] = [];
  const show = vi.fn();
  const deps: EngineDeps = {
    shownUid: () => 'u1',
    summary: () => summary,
    refresh: vi.fn(),
    readSince: (older) => {
      const next = reads.shift();
      if (!next) throw new Error('unexpected read');
      return Promise.resolve(typeof next === 'function' ? next(older) : next);
    },
    alertsOn: () => true,
    seen: (u) => seen.get(u) ?? null,
    setSeen: (u, s) => seen.set(u, s),
    shown: (u) => shown.get(u) ?? [],
    setShown: (u, ids) => shown.set(u, ids),
    hidden: () => false,
    away: () => true,
    show,
    openInbox: vi.fn(),
    text: { untitled: 'New notice', body: 'b', many: (k) => `${k} new`, manyMore: (k) => `${k}+ new` },
  };
  return { seen, shown, show, stops, engine: createAlertEngine(deps), setSummary: (s: Summary) => { summary = s; } };
}

describe('notices that share the baseline millisecond', () => {
  it('olderThanSeen tells them apart by id (the API order: created_at, then id, newest first)', () => {
    const older = olderThanSeen({ id: 'b0', at: AT });
    expect(older(n('b0', AT))).toBe(true);
    expect(older(n('c1', AT))).toBe(false); // same time, later id: newer
    expect(older(n('a9', AT))).toBe(true); // same time, earlier id: older
    expect(older(n('zz', '2026-10-23T07:59:59.999Z'))).toBe(true);
    expect(older(n('00', '2026-10-23T08:00:00.001Z'))).toBe(false);
    expect(freshNotices([n('c1', AT), n('b0', AT), n('a9', AT)], { id: 'b0', at: AT }, []).map((x) => x.id)).toEqual(['c1']);
  });

  it('a new notice of the same millisecond alerts once, and the read does not stop before it', async () => {
    let stoppedAt: string | null = null;
    const t = setup([
      (older) => {
        const rows = [n('c1', AT), n('b0', AT, true), n('a9', AT)];
        stoppedAt = rows.find((r) => older(r))?.id ?? null;
        return { state: 'ok', rows, capped: false };
      },
    ]);
    t.seen.set('u1', { id: 'b0', at: AT });
    t.setSummary(sum('c1', AT));
    t.engine.start('u1');
    await flush();
    expect(stoppedAt).toBe('b0');
    expect(t.show).toHaveBeenCalledTimes(1);
    expect(t.show.mock.calls[0]?.[0]).toMatchObject({ tag: 'hub-n:c1' });
    expect(t.seen.get('u1')).toEqual({ id: 'c1', at: AT });
    t.engine.handle();
    await flush();
    expect(t.show).toHaveBeenCalledTimes(1);
  });
});

describe('an unreadable unread read', () => {
  it('moves no baseline, and the same summary is read again and alerts once it answers', async () => {
    const t = setup([
      { state: 'error', rows: [], capped: false },
      { state: 'ok', rows: [n('b', '2026-10-23T08:05:00Z'), n('a', AT)], capped: false },
    ]);
    t.seen.set('u1', { id: 'a', at: AT });
    t.setSummary(sum('b', '2026-10-23T08:05:00Z'));
    t.engine.start('u1');
    await flush();
    expect(t.show).not.toHaveBeenCalled();
    expect(t.seen.get('u1')).toEqual({ id: 'a', at: AT });
    t.engine.handle(); // the poller's next answer: the same latest id
    await flush();
    expect(t.show).toHaveBeenCalledTimes(1);
    expect(t.seen.get('u1')).toEqual({ id: 'b', at: '2026-10-23T08:05:00Z' });
  });
});
