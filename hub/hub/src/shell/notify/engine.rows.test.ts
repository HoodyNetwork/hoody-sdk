// The alert engine over core's real unread read: a page holding a row that cannot be told apart or ordered (no id,
// no readable time, not marked unread) is unreadable, so the baseline does not move past a notice nobody read, and the
// same summary read again delivers that notice exactly once.
import { describe, expect, it, vi } from 'vitest';
import { capture } from '@core/ctx';
import { readUnreadSince, type Seen } from '@core/shell';
import { boot, onFetch, settle, UID } from '@core/test/env';
import { createAlertEngine, type EngineDeps, type Summary } from './engine';

const AT = '2026-10-23T08:00:00.000Z', NEW = '2026-10-23T08:05:00.000Z';
const good = { id: 'n2', title: 'Disk almost full', message: 'm', severity: 'WARNING', created_at: NEW, is_read: false };
const old = { id: 'n1', title: 'Old', message: 'm', severity: 'INFO', created_at: AT, is_read: false };
const page = (data: unknown[]) => ({ status: 200, body: { data, pagination: { total: data.length, totalPages: 1 } } });
async function flush(): Promise<void> { for (let i = 0; i < 20; i++) await settle(); }

function setup() {
  const seen = new Map<string, Seen>([[UID, { id: 'n1', at: AT }]]);
  const shown = new Map<string, readonly string[]>();
  const show = vi.fn();
  const summary: Summary = { uid: UID, unread_count: 2, latest_id: 'n2', latest_created_at: NEW };
  const deps: EngineDeps = {
    shownUid: () => UID,
    summary: () => summary,
    refresh: vi.fn(),
    readSince: (older) => readUnreadSince(older, capture()),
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
  return { seen, show, engine: createAlertEngine(deps) };
}

const MALFORMED: ReadonlyArray<readonly [string, unknown]> = [
  ['an empty object', {}],
  ['no id', { ...good, id: undefined }],
  ['an empty id', { ...good, id: '' }],
  ['a number id', { ...good, id: 7 }],
  ['no time', { ...good, created_at: undefined }],
  ['an unreadable time', { ...good, created_at: 'soon' }],
  ['a bare year (Date.parse reads it)', { ...good, created_at: '2000' }],
  ['a date without a time', { ...good, created_at: '2026-10-23' }],
  ['a time without a zone', { ...good, created_at: '2026-10-23T08:05:00' }],
  ['an impossible date-time', { ...good, created_at: '2026-13-45T99:99:00Z' }],
  ['a rolled-over calendar date (Date.parse reads Feb 30 as March 2)', { ...good, created_at: '2026-02-30T08:05:00Z' }],
  ['April 31 (rolled over too)', { ...good, created_at: '2026-04-31T08:05:00.123Z' }],
  ['no unread flag', { ...good, is_read: undefined }],
  ['marked read in the unread list', { ...good, is_read: true }],
  ['not an object', 'n2'],
];

describe('an unread page with a row that does not check', () => {
  it.each(MALFORMED)('%s: no baseline move, and the next read of the same summary alerts once', async (_n, bad) => {
    boot();
    onFetch(() => page([bad, old]));
    const t = setup();
    t.engine.start(UID);
    await flush();
    expect(t.seen.get(UID)).toEqual({ id: 'n1', at: AT });
    expect(t.show).not.toHaveBeenCalled();
    onFetch(() => page([good, old]));
    t.engine.handle();
    await flush();
    expect(t.show).toHaveBeenCalledTimes(1);
    expect(t.show.mock.calls[0]?.[0]).toMatchObject({ tag: 'hub-n:n2' });
    expect(t.seen.get(UID)).toEqual({ id: 'n2', at: NEW });
    t.engine.handle();
    await flush();
    expect(t.show).toHaveBeenCalledTimes(1);
    t.engine.stop();
  });
  it('the same row, readable, is taken at once', async () => {
    boot();
    onFetch(() => page([good, old]));
    const t = setup();
    t.engine.start(UID);
    await flush();
    expect(t.show).toHaveBeenCalledTimes(1);
    t.engine.stop();
  });
});
