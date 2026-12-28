// Vitest: the controller's edge cases: the held Live buffer, the side
// sources' cap, paging and duplicates, the program inventory on Retry, an initial program link, the
// shared Changes/account parser, Jump to newest after a held window, a page of rows none of which can be read, Live
// wanted while the list is read, and the program inventory going empty.
import { describe, expect, it } from 'vitest';
import type { LogsApi } from './api';
import { createLogs, type Computer, type Logs, type Snapshot } from './controller';
import type { CoreStream } from './live';
import { DEFAULT_VIEW, isData, type Tx, type ViewState } from './logic';
import type { Clock } from './rules';
import { fixtureApi, type World } from './world';

const computer: Computer = { id: 'c0a7150000000000000000a1', projectId: '6a0000000000000000000001', name: 'atlas', running: true };
const t: Tx = (key) => key;
const store = () => { let p = {}; return { read: () => p, write: (n: object) => { p = n; return true; } }; };
const MIN = 60_000;

function kitRows(n: number): World['kit'] {
  const now = Date.now();
  return Array.from({ length: n }, (_, i) => ({
    id: i + 1, tsMs: now - 50 * MIN + Math.round((i * 45 * MIN) / n), level: 'info', status: 200, source: 'edge', kind: 'request', serviceName: 'web',
    method: 'GET', url: '/page/' + (i + 1), durationMs: 12, traceId: (i + 1).toString(16).padStart(32, '0'), clientIp: '93.184.216.7',
  }));
}

/** A clock whose short waits pass at once (the read scheduler's pacing would make 20 pages take minutes); a long one
 * (Live's 10-minute idle stop) keeps its real length, so it never fires in a test. */
function fastClock(): Clock {
  let skew = 0;
  return {
    now: () => Date.now() + skew,
    setTimeout: (f, ms) => { if (ms >= 60_000) return setTimeout(f, ms); skew += ms; return setTimeout(f, 0); },
    clearTimeout: (id) => clearTimeout(id as number),
  };
}
function open(api: LogsApi, initial: ViewState, clock?: Clock): Logs {
  const l = createLogs({ api, computer, initial, prefs: store(), t, visible: () => true, online: () => true, ...(clock ? { clock } : {}) });
  l.setView(initial);
  return l;
}
async function until(l: Logs, ok: (s: Snapshot) => boolean): Promise<Snapshot> {
  for (let i = 0; i < 500; i++) {
    const s = l.get();
    if (ok(s)) return s;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error('timed out waiting for the snapshot');
}
async function olderUntil(l: Logs, ok: (s: Snapshot) => boolean, max = 30): Promise<Snapshot> {
  for (let i = 0; i < max; i++) {
    const s = l.get();
    if (ok(s) || !s.moreOlder) return s;
    l.older();
    await until(l, (x) => !x.olderBusy);
  }
  return l.get();
}

/** A stream the test drives: every open is kept; rows go out as row frames. */
function drivenStream() {
  const opens: Parameters<CoreStream>[1][] = [];
  const stream: CoreStream = (_path, h) => {
    opens.push(h);
    queueMicrotask(() => h.onState({ state: 'open', status: 200 }));
    return { close: () => {} };
  };
  const send = (row: Record<string, unknown>) => { const h = opens[opens.length - 1]; h?.onEvent('row', JSON.stringify(row), String(row.id)); };
  return { opens, stream, send };
}
const liveRow = (id: number) => ({ id, tsMs: Date.now(), level: 'info', status: 200, source: 'edge', kind: 'request', serviceName: 'web', method: 'GET', url: '/live/' + id, durationMs: 3, traceId: id.toString(16).padStart(32, '0') });
const visits: ViewState = { ...DEFAULT_VIEW, source: 'visits' };

describe('Live: the held buffer', () => {
  it('rows the held buffer had no room for leave a gap divider, never a silent hole', async () => {
    const s = drivenStream();
    const api = { ...fixtureApi({ kit: kitRows(30), delayMs: 0 }), stream: s.stream };
    const l = open(api, visits);
    await until(l, (x) => !x.loading && x.rows === 30);
    l.setReading(true);
    l.startLive();
    await until(l, () => s.opens.length > 0);
    for (let id = 31; id <= 630; id++) s.send(liveRow(id));
    expect(l.get().newCount).toBe(500);
    l.setReading(false);
    const snap = l.get();
    expect(snap.rows).toBe(530);
    const gap = snap.items.findIndex((x) => x.kind === 'div' && x.div === 'gap');
    expect(gap).toBeGreaterThan(0);
    // The divider stands between the kept live rows (131..630) and the rows shown before (1..30).
    const before = snap.items[gap - 1], after = snap.items[gap + 1];
    expect(before && isData(before) && before.id).toBe(131);
    expect(after && isData(after) && after.id).toBe(30);
    l.dispose();
  });
});

describe('side sources at the list cap', () => {
  it('AI helper: paging stops at 2,000 entries and the list says older ones are left out', async () => {
    const now = Date.now();
    const helper = Array.from({ length: 2300 }, (_, i) => ({ seq: 2300 - i, time: new Date(now - 50 * MIN + (2300 - i) * 1000).toISOString(), level: 'info', component: 'tools', message: 'turn finished' }));
    const l = open(fixtureApi({ kit: [], helper, delayMs: 0 }), { ...DEFAULT_VIEW, source: 'helper' });
    await until(l, (x) => !x.loading && x.rows > 0);
    const s = await olderUntil(l, (x) => x.rows >= 2000);
    expect(s.rows).toBe(2000);
    expect(s.moreOlder).toBe(false);
    expect(s.items[s.items.length - 1]).toMatchObject({ kind: 'div', div: 'cap' });
    l.dispose();
  });

  it('Scripts: paging stops at 2,000 runs with the cap line; an overlapping page never shows a run twice', async () => {
    const now = Date.now();
    const runs = Array.from({ length: 2300 }, (_, i) => ({ executionId: 'run' + String(i + 1).padStart(5, '0'), receivedAt: new Date(now - i * 1000).toISOString(), method: 'POST', path: 'deploy-site.sh', status: 200, outcome: 'ok', durationMs: 5 }));
    const view: ViewState = { ...DEFAULT_VIEW, source: 'scripts', script: 'deploy-site.sh' };
    const l = open(fixtureApi({ kit: [], runs: { 'deploy-site.sh': runs }, delayMs: 0 }), view, fastClock());
    await until(l, (x) => !x.loading && x.rows > 0);
    const s = await olderUntil(l, (x) => x.rows >= 2000);
    expect(s.rows).toBe(2000);
    expect(s.moreOlder).toBe(false);
    expect(s.items[s.items.length - 1]).toMatchObject({ kind: 'div', div: 'cap' });
    l.dispose();

    // Page 2 starts with page 1's last run: it is listed once.
    const base = fixtureApi({ kit: [], delayMs: 0 });
    const page = (from: number, n: number, next: string | null) => ({ data: { executions: runs.slice(from, from + n), next } });
    const api: LogsApi = { ...base, kit: (k, path, o) => (k === 'exec' ? Promise.resolve(/[?&]before=/.test(path) ? page(99, 100, null) : page(0, 100, runs[99]!.executionId)) : base.kit(k, path, o)) };
    const d = open(api, view);
    await until(d, (x) => !x.loading && x.rows === 100);
    d.older();
    const s2 = await until(d, (x) => !x.olderBusy && !x.moreOlder);
    const keys = s2.items.filter(isData).map((x) => x.k);
    expect(keys.length).toBe(199);
    expect(new Set(keys).size).toBe(199);
    d.dispose();
  });
});

describe('Program logs', () => {
  it('Retry reads the program inventory again: one installed after an empty answer is found', async () => {
    const base = fixtureApi({ kit: [], delayMs: 0, programs: [{ id: 1, name: 'web' }], programLogs: { '1:stdout': 'up\n' } });
    let reads = 0;
    const api: LogsApi = { ...base, kit: (k, path, o) => (k === 'daemon' && path === '/api/v1/daemon/programs' ? (reads++ === 0 ? Promise.resolve({ programs: [] }) : base.kit(k, path, o)) : base.kit(k, path, o)) };
    const l = open(api, { ...DEFAULT_VIEW, source: 'programs' });
    await until(l, (x) => x.err?.code === 'noPrograms');
    l.refresh();
    const s = await until(l, (x) => !x.loading && !!x.programs?.current);
    expect(reads).toBe(2);
    expect(s.err).toBe(null);
    expect(s.programs!.current!.id).toBe('1');
    l.dispose();
  });

  it('a link to a program that is gone says so instead of showing another program silently', async () => {
    const api = fixtureApi({ kit: [], delayMs: 0, programs: [{ id: 1, name: 'web' }], programLogs: { '1:stdout': 'up\n' } });
    const gone = open(api, { ...DEFAULT_VIEW, source: 'programs', program: '99' });
    const s = await until(gone, (x) => !x.loading && !!x.programs?.current);
    expect(s.note).toBe('prog.gone');
    gone.dispose();
    const ok = open(api, { ...DEFAULT_VIEW, source: 'programs', program: '1' });
    const s2 = await until(ok, (x) => !x.loading && !!x.programs?.current);
    expect(s2.note).toBe(null);
    ok.dispose();
  });
});

describe('Changes and account activity: one parser', () => {
  it('account activity in its contract shape lists; another envelope is a failed read, never an empty list', async () => {
    const now = Date.now();
    const rows = [{ id: 'a1', created_at: new Date(now - MIN).toISOString(), method: 'GET', path: '/x', status_code: 200 }];
    const base = fixtureApi({ kit: [], delayMs: 0, account: rows });
    const ok = open(base, { ...DEFAULT_VIEW, source: 'account' });
    const s = await until(ok, (x) => !x.loading);
    expect(s.err).toBe(null);
    expect(s.rows).toBe(1);
    ok.dispose();
    const api: LogsApi = { ...base, side: () => Promise.resolve({ data: { activities: rows } }) };
    const bad = open(api, { ...DEFAULT_VIEW, source: 'account' });
    const s2 = await until(bad, (x) => !x.loading);
    expect(s2.err?.code).toBe('failed');
    bad.dispose();
  });
});

describe('Show newer', () => {
  it('says it is loading from the press to the answer, and a second press meanwhile asks nothing', async () => {
    const base = fixtureApi({ kit: kitRows(2300), delayMs: 0 });
    let asked = 0;
    let answer = () => {};
    const api: LogsApi = {
      ...base,
      kit: (k, path, o) => {
        if (k !== 'logs' || !/[?&]afterId=/.test(path)) return base.kit(k, path, o);
        asked++;
        return new Promise<void>((r) => { answer = r; }).then(() => base.kit(k, path, o));
      },
    };
    const l = open(api, visits, fastClock());
    await until(l, (x) => !x.loading && x.rows === 200);
    await olderUntil(l, (x) => x.moreNewer);
    const first = l.get().items.find(isData)?.k;
    l.newer();
    expect(l.get().newerBusy).toBe(true);
    l.newer();
    await new Promise((r) => setTimeout(r, 20));
    expect(asked).toBe(1);
    expect(l.get().items.find(isData)?.k).toBe(first);
    answer();
    await until(l, (x) => !x.newerBusy);
    expect(l.get().items.find(isData)?.k).not.toBe(first);
    l.dispose();
  });
});

describe('Jump to newest after a held window', () => {
  it('Live restarts from the reloaded list: a live row is never wiped by the late initial answer', async () => {
    const s = drivenStream();
    const base = fixtureApi({ kit: kitRows(2300), delayMs: 0 });
    let gate: Promise<void> | null = null;
    let open1 = () => {};
    const api: LogsApi = {
      ...base,
      stream: s.stream,
      kit: (k, path, o) => {
        const cursorless = k === 'logs' && path.startsWith('/_logs?') && !/[?&](beforeId|afterId)=/.test(path);
        return cursorless && gate ? gate.then(() => base.kit(k, path, o)) : base.kit(k, path, o);
      },
    };
    const l = open(api, visits, fastClock());
    await until(l, (x) => !x.loading && x.rows === 200);
    await olderUntil(l, (x) => x.moreNewer);
    expect(l.get().moreNewer).toBe(true);
    l.startLive();
    await until(l, (x) => x.held);
    gate = new Promise<void>((r) => { open1 = r; });
    const opensBefore = s.opens.length;
    const jump0 = l.get().jump;
    l.jumpToNewest();
    expect(l.get().jump).toBe(jump0 + 1);
    await new Promise((r) => setTimeout(r, 20));
    // No stream is opened before the list has answered (its rows would be reset away).
    expect(s.opens.length).toBe(opensBefore);
    s.send(liveRow(2301)); // a frame on the stale stream is not this query's
    gate = null;
    open1();
    await until(l, () => s.opens.length > opensBefore);
    s.send(liveRow(2302));
    const snap = await until(l, (x) => x.items.some((i) => isData(i) && i.id === 2302));
    expect(snap.liveOn).toBe(true);
    l.dispose();
  });
});

describe('Show older needs an anchor', () => {
  it('a full first page with no valid row offers no Older and never asks for beforeId=null', async () => {
    const base = fixtureApi({ kit: [], delayMs: 0 });
    const paths: string[] = [];
    const api: LogsApi = {
      ...base,
      kit: (k, path, o) => {
        if (k === 'logs') paths.push(path);
        if (k === 'logs' && path.startsWith('/_logs?')) return Promise.resolve({ entries: Array.from({ length: 200 }, () => ({ id: 'x' })), total: 5000 });
        return base.kit(k, path, o);
      },
    };
    const l = open(api, visits);
    const s = await until(l, (x) => !x.loading);
    expect(s.rows).toBe(0);
    expect(s.moreOlder).toBe(false);
    // Rows were reported and none could be read: an incomplete read with Retry, never the empty state.
    expect(s.err).toEqual({ code: 'failed' });
    expect(s.items).toEqual([]);
    l.older();
    await until(l, (x) => !x.olderBusy);
    expect(paths.some((p) => /beforeId=/.test(p))).toBe(false);
    l.dispose();
  });
});

describe('A logs list answer that is not a readable list', () => {
  const withList = (reply: unknown, changes?: World['changes']): { api: LogsApi; paths: string[] } => {
    const base = fixtureApi({ kit: [], ...(changes ? { changes } : {}), delayMs: 0 });
    const paths: string[] = [];
    return { paths, api: { ...base, kit: (k, path, o) => {
      if (k === 'logs') paths.push(path);
      return k === 'logs' && path.startsWith('/_logs?') ? Promise.resolve(reply) : base.kit(k, path, o);
    } } };
  };
  for (const [name, reply] of [['no entries list', {}], ['entries that are not a list', { entries: 'none', total: 0 }], ['null', null], ['a total with no rows', { entries: [], total: 1 }]] as const) {
    it(`${name}: a failed read with Retry, never an empty range, and Live does not start`, async () => {
      const s = drivenStream();
      const { api } = withList(reply);
      const l = open({ ...api, stream: s.stream }, visits);
      l.startLive();
      const snap = await until(l, (x) => !x.loading);
      expect(snap.err).toEqual({ code: 'failed' });
      expect(snap.items).toEqual([]);
      expect(snap.liveOn).toBe(false);
      expect(s.opens).toHaveLength(0);
      l.dispose();
    });
  }

  it('an empty list with no total, or a total of 0, is an empty range', async () => {
    for (const reply of [{ entries: [] }, { entries: [], total: 0 }]) {
      const l = open(withList(reply).api, visits);
      const snap = await until(l, (x) => !x.loading);
      expect(snap.err).toBeNull();
      expect(snap.items).toEqual([]);
      l.dispose();
    }
  });

  it('Everything: Changes rows beside an unreadable logs page keep the failure (the page then says some could not be read)', async () => {
    const now = Date.now();
    const changes = [{ id: 1, action: 'container.start', resource_type: 'container', resource_id: computer.id, created_at: new Date(now - 5 * MIN).toISOString() }];
    const { api } = withList({ entries: Array.from({ length: 200 }, () => ({ id: 'x' })), total: 5000 }, changes);
    const l = open(api, { ...DEFAULT_VIEW, source: 'everything' });
    const snap = await until(l, (x) => !x.loading && x.items.some((i) => i.kind !== 'div'));
    expect(snap.err).toEqual({ code: 'failed' });
    expect(snap.chgFailed).toBe(false);
    l.dispose();
  });

  it('an older page that is not a list is a failed read: the rows stay and Older stays offered', async () => {
    const base = fixtureApi({ kit: kitRows(450), delayMs: 0 });
    let broken = false;
    const api: LogsApi = { ...base, kit: (k, path, o) => (broken && k === 'logs' && /beforeId=/.test(path) ? Promise.resolve({ total: 450 }) : base.kit(k, path, o)) };
    const l = open(api, visits);
    const first = await until(l, (x) => !x.loading && x.rows > 0);
    expect(first.moreOlder).toBe(true);
    broken = true;
    l.older();
    const snap = await until(l, (x) => !x.olderBusy && x.err !== null);
    // A generic failure, carrying the rejection's checked facts for the notice's reason and Details.
    expect(snap.err).toEqual({ code: 'failed', readError: expect.objectContaining({ outcome: expect.any(String) }) });
    expect(snap.rows).toBe(first.rows);
    expect(snap.moreOlder).toBe(true);
    l.dispose();
  });
});

describe('Export: Everything only where it is offered', () => {
  it('an "all" choice kept from another source exports only account activity there', async () => {
    const now = Date.now();
    const account = [{ id: 'a1', created_at: new Date(now - MIN).toISOString(), method: 'GET', path: '/x', status_code: 200 }];
    const base = fixtureApi({ kit: kitRows(5), delayMs: 0, account, changes: [] });
    const reads: string[] = [];
    const api: LogsApi = {
      ...base,
      kit: (k, path, o) => { reads.push('kit:' + k); return base.kit(k, path, o); },
      side: (scope, path, o) => { reads.push('side:' + scope); return base.side(scope, path, o); },
    };
    const l = open(api, { ...DEFAULT_VIEW, source: 'account' });
    await until(l, (x) => !x.loading);
    reads.length = 0;
    l.startExport({ format: 'txt', all: true, ips: false });
    await until(l, (x) => x.exporting.status !== 'working');
    expect(l.get().exporting.status).toBe('done');
    expect(reads.length).toBeGreaterThan(0);
    expect(reads.every((r) => r === 'side:base')).toBe(true);
    l.dispose();
  });
});

describe('Program logs: the last program removed', () => {
  it('Refresh on an empty inventory clears the program and its output', async () => {
    const base = fixtureApi({ kit: [], delayMs: 0, programs: [{ id: 1, name: 'web' }], programLogs: { '1:stdout': 'up\n' } });
    let gone = false;
    const api: LogsApi = { ...base, kit: (k, path, o) => (k === 'daemon' && path === '/api/v1/daemon/programs' && gone ? Promise.resolve({ programs: [] }) : base.kit(k, path, o)) };
    const l = open(api, { ...DEFAULT_VIEW, source: 'programs' });
    const s0 = await until(l, (x) => !x.loading && !!x.programs?.snap && 'text' in x.programs.snap);
    expect(s0.programs!.current!.id).toBe('1');
    gone = true;
    l.refresh();
    const s = await until(l, (x) => !x.loading && x.err?.code === 'noPrograms');
    expect(s.programs).toBe(null);
    l.dispose();
  });

  it('Refresh on an answer that is not an inventory is a failed read: the program and its output stay', async () => {
    const base = fixtureApi({ kit: [], delayMs: 0, programs: [{ id: 1, name: 'web' }], programLogs: { '1:stdout': 'up\n' } });
    let bad: unknown = null;
    const api: LogsApi = { ...base, kit: (k, path, o) => (k === 'daemon' && path === '/api/v1/daemon/programs' && bad !== null ? Promise.resolve(bad) : base.kit(k, path, o)) };
    const l = open(api, { ...DEFAULT_VIEW, source: 'programs' });
    await until(l, (x) => !x.loading && !!x.programs?.snap && 'text' in x.programs.snap);
    for (const answer of [{}, { programs: 'web' }, { programs: [{ name: 'no id' }, null] }]) {
      bad = answer;
      l.refresh();
      const s = await until(l, (x) => !x.loading && x.err !== null);
      expect(s.err?.code).toBe('failed');
      expect(s.programs?.current?.id).toBe('1');
    }
    l.dispose();
  });
});

describe('Live wanted while the list is read', () => {
  function gated(rows: number) {
    const s = drivenStream();
    const base = fixtureApi({ kit: kitRows(rows), delayMs: 0 });
    const paths: string[] = [];
    const g = { gate: null as Promise<void> | null, release: () => {} };
    const api: LogsApi = {
      ...base,
      stream: s.stream,
      kit: (k, path, o) => {
        if (k === 'logs') paths.push(path);
        const cursorless = k === 'logs' && path.startsWith('/_logs?') && !/[?&](beforeId|afterId)=/.test(path);
        return cursorless && g.gate ? g.gate.then(() => base.kit(k, path, o)) : base.kit(k, path, o);
      },
    };
    const hold = () => { g.gate = new Promise<void>((r) => { g.release = () => { g.gate = null; r(); }; }); };
    return { s, api, paths, g, hold };
  }

  it('Live turned on during the read starts once the rows are in, from the newest of them', async () => {
    const x = gated(30);
    x.hold();
    const l = open(x.api, visits);
    l.toggleLive();
    expect(l.get().liveOn).toBe(true);
    await new Promise((r) => setTimeout(r, 20));
    expect(x.s.opens.length).toBe(0);
    expect(x.paths.some((p) => /afterId=/.test(p))).toBe(false);
    x.g.release();
    await until(l, () => x.s.opens.length > 0);
    expect(x.paths.some((p) => /[?&]afterId=30(&|$)/.test(p))).toBe(true);
    expect(l.get().liveOn).toBe(true);
    l.dispose();
  });

  it('Jump to newest from held Live while offline: Live is not shown on and no stream opens', async () => {
    const s = drivenStream();
    let online = true;
    const api: LogsApi = { ...fixtureApi({ kit: kitRows(2300), delayMs: 0 }), stream: s.stream };
    const l = createLogs({ api, computer, initial: visits, prefs: store(), t, visible: () => true, online: () => online, clock: fastClock() });
    l.setView(visits);
    await until(l, (x) => !x.loading && x.rows === 200);
    await olderUntil(l, (x) => x.moreNewer);
    l.startLive();
    await until(l, (x) => x.held);
    online = false;
    const opensBefore = s.opens.length;
    l.jumpToNewest();
    expect(l.get().err?.code).toBe('offline');
    expect(l.get().liveOn).toBe(false);
    await new Promise((r) => setTimeout(r, 20));
    expect(s.opens.length).toBe(opensBefore);
    expect(l.get().liveOn).toBe(false);
    l.dispose();
  });

  it('Live turned off while a Jump to newest restart waits for the list stays off', async () => {
    const x = gated(2300);
    const l = open(x.api, visits, fastClock());
    await until(l, (s) => !s.loading && s.rows === 200);
    await olderUntil(l, (s) => s.moreNewer);
    l.startLive();
    await until(l, (s) => s.held);
    x.hold();
    const opensBefore = x.s.opens.length;
    l.jumpToNewest();
    expect(l.get().liveOn).toBe(true);
    l.toggleLive();
    expect(l.get().liveOn).toBe(false);
    x.g.release();
    await until(l, (s) => !s.loading);
    await new Promise((r) => setTimeout(r, 20));
    expect(x.s.opens.length).toBe(opensBefore);
    expect(l.get().liveOn).toBe(false);
    l.dispose();
  });
});

describe('Live: the held buffer over an empty window', () => {
  it('the gap divider still shows, below the oldest live row kept', async () => {
    const s = drivenStream();
    const api = { ...fixtureApi({ kit: [], delayMs: 0 }), stream: s.stream };
    const l = open(api, visits);
    await until(l, (x) => !x.loading);
    l.setReading(true);
    l.startLive();
    await until(l, () => s.opens.length > 0);
    for (let id = 1; id <= 600; id++) s.send(liveRow(id));
    expect(l.get().newCount).toBe(500);
    l.setReading(false);
    const snap = l.get();
    expect(snap.rows).toBe(500);
    const gaps = snap.items.filter((x) => x.kind === 'div' && x.div === 'gap');
    expect(gaps.length).toBe(1);
    const last = snap.items[snap.items.length - 1], before = snap.items[snap.items.length - 2];
    expect(last).toMatchObject({ kind: 'div', div: 'gap' });
    expect(before && isData(before) && before.id).toBe(101);
    l.dispose();
  });
});

describe('AI helper: overlapping pages', () => {
  it('an entry two pages both carry is listed once: unique seq ids and row keys', async () => {
    const now = Date.now();
    const entry = (seq: number) => ({ seq, time: new Date(now - 50 * MIN + seq * 1000).toISOString(), level: 'info', component: 'tools', message: 'turn ' + seq });
    const base = fixtureApi({ kit: [], delayMs: 0 });
    const range = (hi: number, lo: number) => Array.from({ length: hi - lo + 1 }, (_, i) => entry(hi - i));
    const api: LogsApi = {
      ...base,
      // Page 2 starts ten entries above page 1's last one and repeats one of its own.
      helper: (path) => Promise.resolve({ entries: /[?&]before_seq=/.test(path) ? [...range(210, 21), entry(150)] : range(400, 201) }),
    };
    const l = open(api, { ...DEFAULT_VIEW, source: 'helper' });
    await until(l, (x) => !x.loading && x.rows === 200);
    l.older();
    const s = await until(l, (x) => !x.olderBusy && !x.moreOlder);
    const data = s.items.filter(isData);
    expect(data.length).toBe(380);
    expect(new Set(data.map((x) => x.id)).size).toBe(380);
    expect(new Set(data.map((x) => x.k)).size).toBe(380);
    l.dispose();
  });
});
