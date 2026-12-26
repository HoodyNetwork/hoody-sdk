// Vitest: the pill "3 new · Jump to newest" counts the rows a press will show, no others. Live's catch-up read brings what the log
// calls a problem (every status from 400 on); the filter Problems leaves the answered refusals of Hoody's own programs out of the
// list (rules.ts answered), so the pill leaves them out too. A row that waits is counted once, however often Live reads it.
import { describe, expect, it } from 'vitest';
import { createLogs, type Computer, type Logs, type Snapshot } from './controller';
import type { Row } from './fake-kit';
import type { CoreStream } from './live';
import { DEFAULT_VIEW, isData, type Tx, type ViewState } from './logic';
import { fixtureApi } from './world';

const computer: Computer = { id: 'c0a7150000000000000000a1', projectId: '6a0000000000000000000001', name: 'atlas', running: true };
const t: Tx = (key) => key;
const HOST = 'https://6a0000000000000000000001-c0a7150000000000000000a1';
const visit = (id: number, status: number, serviceName: string, path: string): Row => ({
  id, tsMs: Date.now() - 60_000 + id, level: 'info', status, source: 'edge', kind: 'request', serviceName, method: 'GET', url: `${HOST}-${serviceName}.n12.fixture.invalid${path}`, durationMs: 6,
});
/** A deleted note: the Notes program told the Hub no. */
const refused = (id: number): Row => visit(id, 404, 'notes', '/api/v1/notes/notebooks/8f0ba984/nodes/01a2a7d1');
/** A page the person's own app does not have. */
const missing = (id: number): Row => visit(id, 404, 'http-3000', '/missing.css');

async function until(l: Logs, ok: (s: Snapshot) => boolean): Promise<Snapshot> {
  for (let i = 0; i < 400; i++) {
    const s = l.get();
    if (ok(s)) return s;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('timed out waiting for the snapshot');
}
/** The page scrolled down over two problems, and `later` in the log by the time Live reads on. */
async function scrolledDown(later: readonly Row[], view: Partial<ViewState> = { severity: 'problems' }): Promise<{ l: Logs; opened: () => number }> {
  const api = fixtureApi({ kit: [missing(1), missing(2)], delayMs: 0 });
  let opens = 0;
  const stream: CoreStream = (_path, h) => { opens++; queueMicrotask(() => h.onState({ state: 'open', status: 200 })); return { close: () => {} }; };
  const kit: typeof api.kit = (k, path, o) => {
    const after = /[?&]afterId=(\d+)/.exec(path);
    return after ? Promise.resolve({ entries: later.filter((r) => r.id > Number(after[1])) }) : api.kit(k, path, o);
  };
  const initial = { ...DEFAULT_VIEW, ...view };
  const l = createLogs({ api: { ...api, kit, stream }, computer, initial, prefs: { read: () => ({}), write: () => true }, t, visible: () => true, online: () => true });
  l.setView(initial);
  await until(l, (s) => !s.loading && s.rows === 2);
  l.setReading(true);
  l.startLive();
  await until(l, () => opens === 1);
  return { l, opened: () => opens };
}
const ids = (s: Snapshot): unknown[] => s.items.filter(isData).map((x) => x.id);

describe('the pill over a list that is scrolled down', () => {
  it('says nothing for entries the filter hides', async () => {
    const { l } = await scrolledDown([refused(3), refused(4), refused(5)]);
    expect(l.get().newCount).toBe(0);
    l.jumpToNewest();
    expect(ids(l.get())).toEqual([2, 1]);
    l.dispose();
  });

  it('counts the ones that will show, and the press shows as many', async () => {
    const { l } = await scrolledDown([refused(3), missing(4), refused(5), missing(6)]);
    expect(l.get().newCount).toBe(2);
    l.jumpToNewest();
    expect(ids(l.get())).toEqual([6, 4, 2, 1]);
    expect(l.get().newCount).toBe(0);
    l.dispose();
  });

  it('counts every entry where the filter hides none', async () => {
    const { l } = await scrolledDown([refused(3), missing(4), refused(5)], { severity: 'all' });
    expect(l.get().newCount).toBe(3);
    l.jumpToNewest();
    expect(ids(l.get())).toEqual([5, 4, 3, 2, 1]);
    l.dispose();
  });

  it('counts a waiting entry once when Live is turned off and on again', async () => {
    const { l, opened } = await scrolledDown([missing(3), missing(4)]);
    expect(l.get().newCount).toBe(2);
    l.stopLive();
    l.startLive();
    await until(l, () => opened() === 2);
    expect(l.get().newCount).toBe(2);
    l.jumpToNewest();
    expect(ids(l.get())).toEqual([4, 3, 2, 1]);
    l.dispose();
  });
});
