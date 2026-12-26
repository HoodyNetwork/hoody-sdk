// Vitest: a healthy computer is never called troubled. The Hub, the CLI and agents ask Hoody's own programs all day and get a "no"
// they deal with (a deleted note: 404, comments not there yet: 409), and a page that is left cancels its reads (499). None of these is a
// problem: not in the header's count, the "Problems jumped" line, the kinds of problem, the filter Problems or an export of it.
// Every 5xx, every 401, 403 and 429, and every 4xx of a person's own app or script counts as before.
import { describe, expect, it } from 'vitest';
import { createLogs, type Computer, type Logs, type Snapshot } from './controller';
import type { Row } from './fake-kit';
import { DEFAULT_VIEW, isData, outcomeOf, sentence, titleOf, type DataItem, type Tx, type ViewState } from './logic';
import { leavesOutAnswered } from './rules';
import en from './strings.en.json';
import { fixtureApi } from './world';

const computer: Computer = { id: 'c0a7150000000000000000a1', projectId: '6a0000000000000000000001', name: 'atlas', running: true };
const table = en as Record<string, string>;
const t: Tx = (key, v) => {
  const n = v && typeof v.count === 'number' ? (v.count === 1 ? '_one' : '_other') : '';
  return (table[key + n] ?? table[key] ?? key).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String((v as Record<string, unknown> | undefined)?.[x] ?? ''));
};
const HOST = 'https://6a0000000000000000000001-c0a7150000000000000000a1';
const MIN = 60_000;

type Visit = [status: number, serviceName: string, url: string, minutesAgo: number];
const kitOf = (visits: readonly Visit[]): Row[] => {
  const now = Date.now();
  return visits.map(([status, serviceName, url, ago]) => ({ id: 0, tsMs: now - Math.round(ago * MIN), level: status >= 500 ? 'error' : 'info', status, source: 'edge', kind: 'request', serviceName, method: 'GET', url, durationMs: 6 }))
    .sort((a, b) => a.tsMs - b.tsMs).map((r, i) => ({ ...r, id: i + 1 }));
};
const NOTES = `${HOST}-notes-1.n12.fixture.invalid/api/v1/notes/notebooks/8f0ba984/nodes/01a2a7d1`;
/** What a healthy computer had in one hour: fine visits, and a burst of answered refusals five minutes ago. */
const HEALTHY: Visit[] = [
  ...Array.from({ length: 40 }, (_, i): Visit => [200, 'notes', `${HOST}-notes-1.n12.fixture.invalid/api/v1/notes/notebooks`, 50 - i]),
  ...Array.from({ length: 7 }, (_, i): Visit => [409, 'notes', `${NOTES}/comment-anchors`, 5 + i / 100]),
  [404, 'notes', NOTES, 5.2],
  [499, 'agent', `${HOST}-agent-1.n12.fixture.invalid/api/v1/agent/acp/agents`, 5.3],
  [499, 'http-3000', `${HOST}-http-3000.n12.fixture.invalid/checkout`, 5.4],
];

function open(visits: readonly Visit[], view: Partial<ViewState> = {}, fault?: string): Logs {
  const initial = { ...DEFAULT_VIEW, ...view };
  let p = {};
  const api = fixtureApi({ kit: kitOf(visits), delayMs: 0 });
  const kit: typeof api.kit = (k, path, o) => (fault && path.startsWith(fault) && /[?&]limit=1000\b/.test(path) ? Promise.reject({ status: 500, code: 'internal_error' }) : api.kit(k, path, o));
  const l = createLogs({ api: { ...api, kit }, computer, initial, prefs: { read: () => p, write: (n: object) => { p = n; return true; } }, t, visible: () => true, online: () => true });
  l.setView(initial);
  return l;
}
async function until(l: Logs, ok: (s: Snapshot) => boolean): Promise<Snapshot> {
  for (let i = 0; i < 400; i++) {
    const s = l.get();
    if (ok(s)) return s;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('timed out waiting for the snapshot');
}
const line = (s: Snapshot, view: Partial<ViewState> = {}): string => sentence({
  v: { ...DEFAULT_VIEW, ...view }, err: !!s.err, loading: s.loading, stats: s.stats, kinds: s.groups ? s.groups.groups.length : null, rows: s.rows, moreRows: s.moreRows, unfinished: s.unfinished, t, clock: () => '',
});
const shown = (s: Snapshot): DataItem[] => s.items.filter(isData);
const counted = (s: Snapshot): boolean => !s.loading && !!s.stats;

describe('a healthy computer', () => {
  it('is all fine: no problem counted, no jump, no kind of problem', async () => {
    const l = open(HEALTHY);
    const s = await until(l, counted);
    expect(s.stats).toMatchObject({ total: 50, failed: 0, problems: 0 });
    expect(s.spike).toBeNull();
    expect(s.groups?.groups ?? []).toEqual([]);
    expect(line(s)).toBe('50 events in the last hour, all fine.');
    l.dispose();
  });

  it('is never called troubled on the way there', async () => {
    const l = open(HEALTHY);
    const seen: number[] = [];
    const off = l.subscribe(() => { const x = l.get(); if (x.stats) seen.push(x.stats.problems); if (x.spike) seen.push(-1); });
    await until(l, counted);
    off();
    expect(seen.length).toBeGreaterThan(0);
    expect(new Set(seen)).toEqual(new Set([0]));
    l.dispose();
  });

  it('keeps the visits in the list, worded as tried and with no warning word', async () => {
    const l = open(HEALTHY);
    const s = await until(l, counted);
    const refused = shown(s).filter((i) => Number(i.row.status) >= 400);
    expect(refused).toHaveLength(10);
    expect(new Set(refused.map(outcomeOf))).toEqual(new Set(['neutral']));
    expect(new Set(refused.map((i) => titleOf(i, t)))).toEqual(new Set(['Notes: tried to open', 'Agent: tried to open', 'Http-3000: tried to open']));
    l.dispose();
  });

  it('has nothing under Problems', async () => {
    const l = open(HEALTHY, { severity: 'problems' });
    const s = await until(l, counted);
    expect(shown(s)).toEqual([]);
    expect(s.unfinished).toBe(false);
    expect(line(s, { severity: 'problems' })).toBe('No matching events in the last hour.');
    l.dispose();
  });
});

it('the filter says so where it is so: visits, and neither Bot calls nor the account', () => {
  const says = ['everything', 'visits', 'execVisits', 'bots', 'decisions', 'changes', 'scripts', 'programs', 'account', 'helper', 'constructor'].filter(leavesOutAnswered);
  expect(says).toEqual(['everything', 'visits', 'execVisits']);
});

describe('what stays a problem', () => {
  const REAL: Visit[] = [
    [404, 'http-3000', `${HOST}-http-3000.n12.fixture.invalid/missing.css`, 20],
    // An app of the person's own may use the same address shape: it is not the Hoody program of that name.
    [409, 'http-3000', `${HOST}-http-3000.n12.fixture.invalid/api/v1/notes/1`, 21],
    [400, 'exec', `${HOST}-exec-1.n12.fixture.invalid/hooks/order`, 22],
    [401, 'files', `${HOST}-files-1.n12.fixture.invalid/api/v1/files/list`, 23],
    [403, 'files', `${HOST}-files-1.n12.fixture.invalid/api/v1/files/list`, 24],
    [429, 'agent', `${HOST}-agent-1.n12.fixture.invalid/api/v1/agent/completions`, 25],
    [502, 'notes', NOTES, 26],
  ];

  it('counts, groups and lists every one of them, and only them', async () => {
    const l = open([...HEALTHY, ...REAL]);
    const s = await until(l, (x) => counted(x) && !!x.groups);
    expect(s.stats).toMatchObject({ total: 57, failed: 1, problems: 7 });
    expect(s.stats?.atLeast).toBeUndefined();
    expect(s.groups!.groups.reduce((n, g) => n + g.count, 0)).toBe(7);
    l.dispose();
    const only = open([...HEALTHY, ...REAL], { severity: 'problems' });
    const p = await until(only, counted);
    expect(shown(p).map((i) => i.row.status)).toEqual([404, 409, 400, 401, 403, 429, 502]);
    expect(p.stats).toMatchObject({ total: 7, failed: 1, problems: 7 });
    only.dispose();
  });

  it('still reports a jump of an app\'s own refusals, with their number alone', async () => {
    const burst = Array.from({ length: 9 }, (_, i): Visit => [404, 'http-3000', `${HOST}-http-3000.n12.fixture.invalid/missing.css`, 5.1 + i / 1000]);
    const l = open([...HEALTHY, ...burst]);
    const s = await until(l, counted);
    expect(s.stats!.problems).toBe(9);
    expect(s.spike).not.toBeNull();
    expect(s.spike!.count).toBeLessThanOrEqual(9);
    l.dispose();
  });
});

describe('when the problem rows do not tell everything', () => {
  it('says at least, never all fine, when they could not be read', async () => {
    const l = open([...HEALTHY, [502, 'notes', NOTES, 26]], {}, '/_logs?');
    const s = await until(l, counted);
    expect(s.stats).toMatchObject({ failed: 1, problems: 1, atLeast: true });
    expect(s.spike).toBeNull();
    expect(line(s)).not.toContain('all fine');
    l.dispose();
  });

  it('a first page of answered refusals only is not the end: older problems wait', async () => {
    const many = Array.from({ length: 1200 }, (_, i): Visit => [409, 'notes', `${NOTES}/comment-anchors`, 5 + i / 100]);
    const l = open([...many, [404, 'http-3000', `${HOST}-http-3000.n12.fixture.invalid/missing.css`, 40]], { severity: 'problems' });
    const s = await until(l, counted);
    expect(shown(s)).toEqual([]);
    expect(s.unfinished).toBe(true);
    expect(s.stats).toMatchObject({ problems: 0, atLeast: true });
    expect(line(s, { severity: 'problems' })).toBe('No matching events found so far in the last hour.');
    l.dispose();
  });
});
