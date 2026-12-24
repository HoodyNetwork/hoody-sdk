// Vitest: a text search the logs service ended early (`incomplete` with `continueId`) is never the end of the log. The
// window, Show older, the export walk, the live catch-up, the counts and the header line all go on or say so; a logs
// service that never sends those fields is read as before.
import { describe, expect, it } from 'vitest';
import { createLogs, type Computer, type Logs, type Snapshot } from './controller';
import { fakeClock, fakeLogsDb, query, rowsEvery, T0, type Row as FakeRow } from './fake-kit';
import { createLive } from './live';
import { DEFAULT_VIEW, sentence, type StatsView, type Tx } from './logic';
import { createScheduler, createWindow, drainKit, entriesOf, groups, predicate, unfinishedAt, type Predicate, type Row } from './rules';
import strings from './strings.en.json';
import { fixtureApi, type World } from './world';

const table = strings as Record<string, string>;
const row = (id: number, extra: Partial<FakeRow> = {}): Row => ({ id, tsMs: T0 - 1000, level: 'info', status: 200, source: 'edge', kind: 'request', serviceName: 'files', url: '/f/' + id, ...extra });
const ids = (rows: readonly Row[]): unknown[] => rows.map((r) => r.id);
/** n rows a second apart; the rows named in `at` have the address the tests search for. */
const haystack = (n: number, endMs: number, at: number[], extra: Partial<FakeRow> = {}): FakeRow[] =>
  rowsEvery(n, endMs).map((r) => (at.includes(r.id) ? { ...r, url: '/needle/' + r.id, ...extra } : r));
function P(view: Parameters<typeof predicate>[0], now = T0): Predicate {
  const r = predicate(view, now);
  if (!r.ok) throw new Error('predicate refused: ' + r.code);
  return r.P;
}

describe('the answer of an unfinished search', () => {
  it('names where it goes on; without that it is no readable answer', () => {
    expect(unfinishedAt({ entries: [], incomplete: true, continueId: 7 })).toBe(7);
    expect(unfinishedAt({ entries: [], continueId: 7 })).toBeNull();
    expect(unfinishedAt({ entries: [] })).toBeNull();
    expect(entriesOf({ entries: [], incomplete: true, continueId: 7 })).toEqual([]);
    expect(entriesOf({ entries: [], incomplete: true })).toBeNull();
    expect(entriesOf({ entries: [], incomplete: true, continueId: '7' })).toBeNull();
  });

  it('problem groups of an unfinished search are never exact', () => {
    const p = P({ source: 'visits', severity: 'problems', search: '/needle' });
    const reply = { entries: [row(9, { status: 500 })], total: 1 };
    expect(groups({ ...reply, incomplete: true, continueId: 9 }, p)).toMatchObject({ read: 1, exact: false, unfinished: true });
    const whole = groups(reply, p);
    expect(whole.exact).toBe(true);
    expect('unfinished' in whole).toBe(false);
  });
});

describe('the window', () => {
  it('goes on from where the search stopped, through short and empty pages', () => {
    const w = createWindow();
    w.reset([], { limit: 200, total: 900, goOn: 700 });
    expect(w.state()).toMatchObject({ moreOlder: true, unfinished: true, rows: 0 });
    expect([w.beforeId(), w.olderFrom()]).toEqual([null, 700]);
    w.older([row(650)], { limit: 200, anchor: null, goOn: 600 });
    expect(w.state()).toMatchObject({ moreOlder: true, unfinished: true, rows: 1 });
    expect([w.beforeId(), w.olderFrom()]).toEqual([650, 600]);
    w.older([], { limit: 200, anchor: 650 });
    expect(w.state()).toMatchObject({ moreOlder: false, unfinished: false, rows: 1 });
    expect(w.olderFrom()).toBe(650);
  });

  it('newer pages go on the same way', () => {
    const w = createWindow();
    w.reset([row(10)], { limit: 200, total: 1 });
    w.newer([], { limit: 200, anchor: 10, goOn: 90 });
    expect(w.state().moreNewer).toBe(true);
    expect([w.afterId(), w.newerFrom()]).toEqual([10, 90]);
    w.newer([row(95)], { limit: 200, anchor: 10 });
    expect(w.state().moreNewer).toBe(false);
    expect(w.newerFrom()).toBe(95);
  });

  it('rows evicted at an end are read again from the last kept row, not from where the search stopped', () => {
    const w = createWindow();
    w.reset([row(10)], { limit: 200, total: 1, goOn: 5 });
    w.newer(rowsEvery(1500, T0, 11), { limit: 1500, anchor: 10 });
    expect(w.olderFrom()).toBe(5);
    w.newer(rowsEvery(1000, T0, 1511), { limit: 1000, anchor: 1510 });
    expect(w.state()).toMatchObject({ moreOlder: true, unfinished: false });
    expect(w.beforeId()).toBeGreaterThan(10);
    expect(w.olderFrom()).toBe(w.beforeId());
  });
});

describe('the export walk', () => {
  const drain = async (get: (path: string) => unknown) => {
    const got: Row[] = [], sends: string[] = [];
    const res = await drainKit({
      P: P({ source: 'visits', search: '/needle' }), nowMs: T0,
      get: (path) => { sends.push(path as string); return Promise.resolve(get(path as string)); },
      sink: (rows) => { got.push(...rows); return true; },
    });
    return { res, got, sends };
  };

  it('reads through unfinished pages, empty ones too, to the newest entry', async () => {
    const db = fakeLogsDb(haystack(1200, T0 - 1000, [100, 1100]), undefined, 300);
    const { res, got, sends } = await drain((p) => db.answer(p));
    expect(ids(got)).toEqual([100, 1100]);
    expect(res).toMatchObject({ stop: 'done', partial: false, gap: false, rows: 2 });
    expect(sends.slice(1).map((s) => query(s).afterId)).toEqual(['0', '300', '600', '900']);
    expect('dataOmitted' in res).toBe(false);
  });

  it('a logs service without the bound: one page, as before', async () => {
    const db = fakeLogsDb(haystack(1200, T0 - 1000, [100, 1100]));
    const { res, got, sends } = await drain((p) => db.answer(p));
    expect(ids(got)).toEqual([100, 1100]);
    expect(res.stop).toBe('done');
    expect(sends).toHaveLength(2);
  });

  it('an unfinished page that names no later place fails the walk; it neither ends nor loops', async () => {
    const db = fakeLogsDb(haystack(1200, T0 - 1000, [100]));
    for (const continueId of [undefined, 0]) {
      const { res, sends } = await drain((p) => ({ ...db.answer(p), incomplete: true, ...(continueId === undefined ? {} : { continueId }) }));
      expect(res).toMatchObject({ stop: 'failed', partial: true });
      expect(sends).toHaveLength(2);
    }
  });

  it('says that rows came without their details', async () => {
    const db = fakeLogsDb(haystack(50, T0 - 1000, [10]));
    expect((await drain((p) => ({ ...db.answer(p), dataOmitted: true }))).res.dataOmitted).toBe(true);
  });
});

describe('the live catch-up', () => {
  const open = async (replies: unknown[]) => {
    const gets: string[] = [], streams: string[] = [], got: unknown[] = [], events: string[] = [];
    const live = createLive({
      P: P({ source: 'visits', search: '/needle' }), dbId: 100, clock: fakeClock(),
      get: (path: string) => { gets.push(path); return Promise.resolve(replies[gets.length - 1] as { entries?: unknown }); },
      stream: (path) => { streams.push(path); return { close() {} }; },
      rows: (r) => { got.push(...ids(r)); },
      event: (e) => events.push(e),
    });
    await live.start();
    return { after: gets.map((g) => query(g).afterId), stream: query(streams[0]).afterId, got, events };
  };
  const cut = (continueId: number, entries: Row[] = []) => ({ entries, incomplete: true, continueId });

  it('reads on where the search stopped before the stream opens', async () => {
    const t = await open([cut(400), { entries: [row(450, { url: '/needle' })] }]);
    expect(t).toEqual({ after: ['100', '400'], stream: '450', got: [450], events: ['open'] });
  });

  it('a search that does not finish in a few reads is a gap', async () => {
    const t = await open([cut(400), cut(500), cut(600), cut(700)]);
    expect(t).toEqual({ after: ['100', '400', '500'], stream: undefined, got: [], events: ['gap', 'open'] });
  });

  it('shows every row the server chose, also without the part the filter looks at; stream frames are still checked', async () => {
    const bot = 'bu_' + '0'.repeat(24);
    for (const [view, chosen] of [
      [{ source: 'bots', botUrl: bot }, { source: 'bots', serviceName: 'bots', url: '/x' }], // its details were left out
      [{ source: 'visits', search: '/needle' }, { url: '/a-cut-address' }], // the match is past the returned part
    ] as const) {
      const got: unknown[] = [];
      let frame: ((id: number) => void) | undefined;
      const live = createLive({
        P: P(view), dbId: 100, clock: fakeClock(),
        get: () => Promise.resolve({ entries: [row(150, chosen)] }),
        stream: (_path, on) => { frame = (id) => on.frame({ id: String(id), data: JSON.stringify(row(id, chosen)) } as Parameters<typeof on.frame>[0]); return { close() {} }; },
        rows: (r) => { got.push(...ids(r)); }, event: () => {},
      });
      await live.start();
      expect(got).toEqual([150]);
      frame!(151);
      expect(got).toEqual([150]);
      live.stop();
    }
  });
});

const computer: Computer = { id: 'c0a7150000000000000000a1', projectId: '6a0000000000000000000001', name: 'atlas', running: true };
const t: Tx = (key) => key;
async function until(l: Logs, ok: (s: Snapshot) => boolean): Promise<Snapshot> {
  for (let i = 0; i < 400; i++) {
    const s = l.get();
    if (ok(s)) return s;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('timed out waiting for the snapshot');
}
function openLogs(world: Partial<World>, mark: Record<string, unknown> = {}): Logs {
  const api = fixtureApi({ kit: [], delayMs: 0, ...world });
  const kit: typeof api.kit = async (k, path, o) => {
    const r = await api.kit(k, path, o);
    return k === 'logs' && !path.startsWith('/_logs/stats') ? { ...(r as object), ...mark } : r;
  };
  const view = { ...DEFAULT_VIEW, source: 'visits' as const, search: '/needle' };
  const l = createLogs({ api: { ...api, kit }, computer, initial: view, prefs: { read: () => ({}), write: () => true }, t, visible: () => true, online: () => true });
  l.setView(view);
  return l;
}
const shown = (s: Snapshot): unknown[] => s.items.flatMap((i) => (i.kind === 'div' ? [] : [i.id]));

describe('the page state', () => {
  it('an empty unfinished answer is neither an error nor the end: Show older searches on to the oldest entry', async () => {
    const l = openLogs({ kit: haystack(1000, Date.now() - 1000, [100, 500], { status: 500 }), searchRows: 300 });
    const first = await until(l, (s) => !s.loading && !!s.stats);
    expect(first.err).toBeNull();
    expect(first).toMatchObject({ rows: 0, moreOlder: true, moreRows: true, unfinished: true });
    expect(first.stats).toMatchObject({ total: 0, atLeast: true });
    const seen: unknown[][] = [];
    for (let i = 0; i < 3; i++) {
      l.older();
      seen.push(shown(await until(l, (s) => !s.olderBusy)));
    }
    expect(seen).toEqual([[500], [500], [500, 100]]);
    expect(l.get()).toMatchObject({ err: null, moreOlder: false, moreRows: false, unfinished: false });
    l.dispose();
  });

  it('counts of the newest entries only make no spike', async () => {
    const burst = Array.from({ length: 40 }, (_, i) => 961 + i);
    const world = { kit: haystack(1000, Date.now() - 1000, burst, { status: 500 }) };
    const whole = openLogs(world);
    expect((await until(whole, (s) => !!s.stats)).spike).not.toBeNull();
    whole.dispose();
    const part = openLogs({ ...world, searchRows: 300 });
    const s = await until(part, (x) => !!x.stats);
    expect(s.stats).toMatchObject({ failed: 40, atLeast: true });
    expect(s.spike).toBeNull();
    part.dispose();
  });

  it('rows without their details are named on the page and after an export', async () => {
    const kit = haystack(50, Date.now() - 1000, [10, 20]);
    const l = openLogs({ kit }, { dataOmitted: true });
    expect((await until(l, (s) => !s.loading)).dataOmitted).toBe(true);
    l.startExport({ format: 'jsonl', all: false, ips: false });
    const s = await until(l, (x) => x.exporting.status !== 'working' && x.exporting.status !== 'idle');
    expect(s.exporting).toMatchObject({ status: 'done' });
    expect((s.exporting as { lines: { key: string }[] }).lines.map((x) => x.key)).toContain('done.noDetails');
    l.dispose();
  });

  it('a logs service that sends none of these fields: one read, exact counts, no note', async () => {
    const l = openLogs({ kit: haystack(1000, Date.now() - 1000, [100, 500]) });
    const s = await until(l, (x) => !x.loading && !!x.stats);
    expect(shown(s)).toEqual([500, 100]);
    expect(s).toMatchObject({ moreOlder: false, unfinished: false, dataOmitted: false });
    expect('atLeast' in s.stats!).toBe(false);
    l.dispose();
  });
});

describe('a read told to slow down (429 with Retry-After) while a search goes on', () => {
  const slow = { status: 429, code: 'rate_limited', retryAfterMs: 5000 };
  /** Reads through the page's scheduler; the reads numbered in `refused` are answered 429. */
  const paced = (refused: number[], answer: (path: string) => unknown) => {
    const clock = fakeClock(), scheduler = createScheduler({ clock }), at: number[] = [];
    const get = (path: string | null) => scheduler.run('c|logs', 'export', () => {
      at.push(clock.now() - T0);
      return refused.includes(at.length) ? Promise.reject(slow) : Promise.resolve(answer(path as string));
    });
    return { clock, get, at };
  };

  it('the export waits that long and goes on; refused again, it stops as incomplete', async () => {
    const db = fakeLogsDb(haystack(1200, T0 - 1000, [100, 1100]), undefined, 300);
    const run = async (refused: number[]) => {
      const p = paced(refused, (path) => db.answer(path)), got: Row[] = [];
      const res = await p.clock.drive(drainKit({ P: P({ source: 'visits', search: '/needle' }), nowMs: T0, get: p.get, sink: (rows) => { got.push(...rows); return true; } }));
      return { res, got: ids(got), at: p.at };
    };
    const once = await run([3]);
    expect(once.got).toEqual([100, 1100]);
    expect(once.res).toMatchObject({ stop: 'done', partial: false });
    expect((once.at[3] as number) - (once.at[2] as number)).toBeGreaterThanOrEqual(5000);
    const twice = await run([3, 4]);
    expect(twice.got).toEqual([100]);
    expect(twice.res).toMatchObject({ stop: 'failed', partial: true, error: { code: 'rate_limited' } });
  });

  it('the live catch-up is tried again from where it was, before any stream opens', async () => {
    const clock = fakeClock(), after: unknown[] = [], streams: string[] = [], got: unknown[] = [];
    const replies = [{ entries: [], incomplete: true, continueId: 400 }, slow, { entries: [row(450, { url: '/needle' })] }];
    const live = createLive({
      P: P({ source: 'visits', search: '/needle' }), dbId: 100, clock,
      get: (path: string) => { after.push(query(path).afterId); const r = replies[after.length - 1]; return r === slow ? Promise.reject(slow) : Promise.resolve(r as { entries?: unknown }); },
      stream: (path) => { streams.push(path); return { close() {} }; },
      rows: (r) => { got.push(...ids(r)); }, event: () => {},
    });
    await live.start();
    expect(streams).toEqual([]);
    await clock.advance(1000);
    expect(after).toEqual(['100', '400', '400']);
    expect(got).toEqual([450]);
    expect(streams).toHaveLength(1);
    live.stop();
  });

  it('Show older refused twice: the page says so, keeps its rows and still offers older entries', async () => {
    let refuse = false;
    const api = fixtureApi({ kit: haystack(1000, Date.now() - 1000, [950, 100]), delayMs: 0, searchRows: 300 });
    const view = { ...DEFAULT_VIEW, source: 'visits' as const, search: '/needle' };
    const l = createLogs({
      api: { ...api, kit: (...a: Parameters<typeof api.kit>) => (refuse ? Promise.reject({ ...slow, retryAfterMs: 0 }) : api.kit(...a)) },
      computer: { ...computer, id: 'c0a7150000000000000000b2' }, initial: view, prefs: { read: () => ({}), write: () => true }, t, visible: () => true, online: () => true,
    });
    l.setView(view);
    await until(l, (s) => !s.loading && !!s.stats);
    refuse = true;
    l.older();
    const s = await until(l, (x) => !!x.err);
    expect(s.err).toMatchObject({ code: 'rate_limited' });
    expect(shown(s)).toEqual([950]);
    expect(s).toMatchObject({ moreOlder: true, unfinished: true, olderBusy: false });
    // The next one works: the page no longer says that the read failed.
    refuse = false;
    l.older();
    expect((await until(l, (x) => !x.olderBusy)).err).toBeNull();
    l.dispose();
  });

  it('refused with nothing found yet: the search goes on from where it stopped, and the error goes', async () => {
    let refuse = false;
    const asked: (string | undefined)[] = [];
    const api = fixtureApi({ kit: haystack(1000, Date.now() - 1000, [200]), delayMs: 0, searchRows: 300 });
    const view = { ...DEFAULT_VIEW, source: 'visits' as const, search: '/needle' };
    const l = createLogs({
      api: { ...api, kit: (...a: Parameters<typeof api.kit>) => { if (a[1].startsWith('/_logs?')) asked.push(query(a[1]).beforeId); return refuse ? Promise.reject({ ...slow, retryAfterMs: 0 }) : api.kit(...a); } },
      computer: { ...computer, id: 'c0a7150000000000000000c3' }, initial: view, prefs: { read: () => ({}), write: () => true }, t, visible: () => true, online: () => true,
    });
    l.setView(view);
    await until(l, (s) => !s.loading && !!s.stats);
    refuse = true;
    l.older();
    expect(await until(l, (x) => !!x.err)).toMatchObject({ rows: 0, unfinished: true, err: { code: 'rate_limited' } });
    refuse = false;
    asked.length = 0;
    l.older();
    expect((await until(l, (x) => !x.olderBusy)).err).toBeNull();
    l.older();
    expect(shown(await until(l, (x) => !x.olderBusy))).toEqual([200]);
    expect(asked).toEqual(['701', '401']);
    l.dispose();
  });
});

describe('Show newer', () => {
  it('an answer that does not get further is a failed read on the page, not an error nobody sees', async () => {
    const api = fixtureApi({ kit: haystack(20, Date.now() - 1000, [10]), delayMs: 0 });
    const view = { ...DEFAULT_VIEW, source: 'visits' as const, search: '/needle' };
    const kit: typeof api.kit = (k, path, o) => (path.startsWith('/_logs?') && query(path).afterId !== undefined ? Promise.resolve({ entries: [], incomplete: true, continueId: 1 }) : api.kit(k, path, o));
    const l = createLogs({
      api: { ...api, kit }, computer: { ...computer, id: 'c0a7150000000000000000d4' }, initial: view, prefs: { read: () => ({}), write: () => true }, t, visible: () => true, online: () => true,
    });
    l.setView(view);
    await until(l, (s) => !s.loading && !!s.stats);
    l.newer();
    const s = await until(l, (x) => !!x.err);
    expect(s.err).toMatchObject({ code: 'failed' });
    expect(shown(s)).toEqual([10]);
    l.dispose();
  });
});

describe('the header line', () => {
  const words: Tx = (k, o) => (table[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String((o as Record<string, unknown> | undefined)?.[x] ?? ''));
  const say = (stats: StatsView | null, o: { rows?: number; moreRows?: boolean; unfinished?: boolean } = {}): string =>
    sentence({ v: { ...DEFAULT_VIEW, source: 'visits', search: '/needle' }, err: false, loading: false, stats, kinds: 2, rows: 1, moreRows: true, unfinished: true, t: words, clock: () => '', ...o });

  it('counts of an unfinished search are "at least", never "all fine" and never "none"', () => {
    expect(say({ total: 5, failed: 0, problems: 0, atLeast: true })).toMatch(/^At least 5 /);
    expect(say({ total: 5, failed: 2, problems: 2, atLeast: true })).toMatch(/^At least 2 .*failed/);
    expect(say({ total: 5, failed: 2, problems: 4, atLeast: true })).toMatch(/^At least 2 .*failed.*at least 4 /);
    expect(say({ total: 5, failed: 0, problems: 4, atLeast: true })).toMatch(/^At least 5 .*at least 4 /);
    expect(say({ total: 0, failed: 0, problems: 0, atLeast: true }, { rows: 0 })).toMatch(/found so far/);
    expect(say(null, { rows: 0 })).toMatch(/found so far/);
  });

  it('a list that has searched further than the counts gives its own number', () => {
    expect(say({ total: 5, failed: 0, problems: 0, atLeast: true }, { rows: 9 })).toMatch(/\b9\+ /);
    expect(say({ total: 5, failed: 0, problems: 0, atLeast: true }, { rows: 5, moreRows: false, unfinished: false })).not.toMatch(/at least/i);
  });

  it('finished counts read as before', () => {
    expect(say({ total: 5, failed: 0, problems: 0 }, { moreRows: false, unfinished: false })).not.toMatch(/at least/i);
  });
});
