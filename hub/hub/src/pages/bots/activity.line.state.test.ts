// Vitest: the Bot chat's one activity line (activityState.ts: what it says; activityTiming.ts: when). Measured live
// before it: three "working" signals at once, Working, Idle, Working within 0.9 s between two turns, a queue line that
// outlived its queue. These pin the order of what the line says (the Bot itself first, then its tasks), what the tasks add to its
// words, the timing that keeps it steady, and that a false claim never waits out a timer.
import { describe, expect, it } from 'vitest';
import type { Delegate } from './data';
import { lineKey, lineOf, stopPlace, type ActivityFacts, type LineKind, type LineTarget } from './activityState';
import { BUSY_DELAY_MS, drawnLine, LINE_HOLD_MS, LINE_NONE, LINE_SETTLE_MS, stepLine, type LineState } from './activityTiming';
import { lineWords } from './parts/ActivityTab';
import S from './strings.en.json';

const idle: ActivityFacts = { conn: 'ok', turnRunning: false, writing: false, gate: false, stopping: false, queued: 0, tasksBusy: false };
const f = (o: Partial<ActivityFacts>): ActivityFacts => ({ ...idle, ...o });

describe('what the line says (lineOf)', () => {
  it('nothing in flight: no line', () => {
    expect(lineOf(idle)).toBeNull();
  });

  it("the order: connection, stopping, the Bot's own card, writing, working, queued", () => {
    const all = f({ conn: 'offline', gate: true, turnRunning: true, writing: true, stopping: true, queued: 2, tasksBusy: true });
    expect(lineOf(all)?.k).toBe('offline');
    expect(lineOf({ ...all, conn: 'unreachable' })?.k).toBe('unreachable');
    expect(lineOf({ ...all, conn: 'reconnecting' })?.k).toBe('reconnecting');
    expect(lineOf({ ...all, conn: 'ok' })?.k).toBe('stopping');
    expect(lineOf({ ...all, conn: 'ok', stopping: false })?.k).toBe('waiting');
    const ok = { ...all, conn: 'ok' as const, gate: false };
    expect(lineOf(ok)?.k).toBe('stopping');
    expect(lineOf({ ...ok, stopping: false })?.k).toBe('writing');
    expect(lineOf({ ...ok, stopping: false, writing: false })?.k).toBe('working');
    expect(lineOf({ ...ok, stopping: false, writing: false, turnRunning: false })).toEqual({ k: 'tasks', tone: 'busy', queued: 2 });
    expect(lineOf({ ...ok, stopping: false, writing: false, turnRunning: false, tasksBusy: false })).toEqual({ k: 'queued', tone: 'wait', count: 2 });
  });

  it('offline and unreachable say whether work may still run there', () => {
    expect(lineOf(f({ conn: 'offline' }))).toEqual({ k: 'offline', tone: 'warn', work: false });
    expect(lineOf(f({ conn: 'unreachable', turnRunning: true }))).toEqual({ k: 'unreachable', tone: 'warn', work: true });
    expect(lineOf(f({ conn: 'offline', tasksBusy: true }))?.work).toBe(true);
  });

  it("the Bot's tasks alone are said on the same line; tasks that all wait on the person stand still", () => {
    expect(lineOf(f({ tasksBusy: true }))).toEqual({ k: 'tasks', tone: 'busy' });
    expect(lineOf(f({ tasksBusy: true, tasksWait: true }))).toEqual({ k: 'tasks', tone: 'wait' });
    expect(lineOf(f({ tasksBusy: true, turnRunning: true }))).toEqual({ k: 'working', tone: 'busy' });
  });

  it('the Bot at work says its queue as a fact', () => {
    expect(lineOf(f({ writing: true }))).toEqual({ k: 'writing', tone: 'busy' });
    const working = lineOf(f({ turnRunning: true, queued: 2 }));
    expect(working).toEqual({ k: 'working', tone: 'busy', queued: 2 });
    const t = ((k: string) => S[k as keyof typeof S] ?? k) as unknown as Parameters<typeof lineWords>[0];
    expect(lineWords(t, working!)).toMatchObject({ words: S['line.working'], meta: ['line.metaQueued'] });
    expect(lineWords(t, { k: 'working', tone: 'busy' }).meta).toBeNull();
  });

  describe('what the tasks add to the words (lineWords)', () => {
    const t = ((k: string, v: Record<string, unknown> = {}) => Object.entries(v).reduce((x, [n, y]) => x.replace(`{{${n}}}`, String(y)), S[(k in S ? k : `${k}_${v.count === 1 ? 'one' : 'other'}`) as keyof typeof S] ?? k)) as unknown as Parameters<typeof lineWords>[0];
    const task = (sessionId: string, o: Partial<Delegate> = {}): Delegate => ({ sessionId, title: `Job ${sessionId}`, state: 'working', computerId: 'c', model: 'm', waitingOn: null, startedAt: '2026-12-25T06:00:00Z', ...o });
    const wait = task('w', { state: 'waiting', asks: [{ id: 'g', kind: 'approval', summary: 'bash: ls' }] } as Partial<Delegate>);
    const at = Date.parse('2026-12-25T06:00:00Z');

    it('one task at work is named with its own time, also while the Bot works itself', () => {
      for (const k of ['tasks', 'working'] as const) expect(lineWords(t, { k, tone: 'busy' }, { tasks: [task('a')], turnAt: 5 })).toMatchObject({ words: 'Working on: Job a', name: 'Job a', since: at, more: '' });
      expect(lineWords(t, { k: 'writing', tone: 'busy' }, { tasks: [task('a')], turnAt: 5 })).toMatchObject({ words: S['line.writing'], since: 5, more: '1 task' });
    });

    it('several are counted beside the words, since the first of them began', () => {
      const two = [task('a', { startedAt: '2026-12-25T06:05:00Z' }), task('b')];
      expect(lineWords(t, { k: 'tasks', tone: 'busy' }, { tasks: two })).toMatchObject({ words: S['line.working'], since: at, more: '2 tasks' });
    });

    it('a task that waits is said beside the words, never a second "working"', () => {
      expect(lineWords(t, { k: 'working', tone: 'busy' }, { tasks: [task('a'), task('b'), wait], turnAt: 5 })).toMatchObject({ words: S['line.working'], more: '1 task needs approval' });
      expect(lineWords(t, { k: 'tasks', tone: 'busy' }, { tasks: [task('a'), wait] })).toMatchObject({ words: '1 task needs approval · 1 working', since: null, more: '' });
      expect(lineWords(t, { k: 'tasks', tone: 'wait' }, { tasks: [wait] })).toMatchObject({ words: '1 task needs approval', since: null });
    });

    it("until the list is read, the Bot's own count", () => {
      expect(lineWords(t, { k: 'tasks', tone: 'busy' }, { busyCount: 2 })).toMatchObject({ words: '2 active tasks', since: null, more: '' });
    });
  });

  it("under the Bot's own card the line says only that it waits, at once and never a second working", () => {
    const waits = lineOf(f({ gate: true, turnRunning: true, queued: 1, tasksBusy: true }));
    expect(waits).toEqual({ k: 'waiting', tone: 'wait' });
    const t = ((k: string) => S[k as keyof typeof S] ?? k) as unknown as Parameters<typeof lineWords>[0];
    expect(lineWords(t, waits!, { turnAt: 5 })).toEqual({ words: S['status.waiting'], name: null, meta: null, more: '', since: null });
    expect(stepLine(LINE_NONE, waits, 0).s.drawn).toBe(true);
  });

  it('a new count is the same line; offline with and without work are two', () => {
    const a: LineTarget = { k: 'queued', tone: 'wait', count: 1 };
    expect(lineKey(a)).toBe(lineKey({ ...a, count: 3 }));
    expect(lineKey({ k: 'offline', tone: 'warn', work: true })).not.toBe(lineKey({ k: 'offline', tone: 'warn', work: false }));
  });
});

describe('where Stop is (stopPlace)', () => {
  // Every kind of line there is, and none (its words wait, or a reply just ended).
  const KINDS: Record<LineKind, 'line' | 'header'> = { working: 'line', writing: 'line', tasks: 'line', waiting: 'line', queued: 'line', stopping: 'header', reconnecting: 'header', unreachable: 'header', offline: 'header' };
  const run1 = { online: true, turn: true, messages: true, stopping: false };

  it('a running turn on the Messages tab: the line has it for its own words and with none, the header for every other', () => {
    expect(stopPlace({ ...run1, line: null })).toBe('line');
    for (const [k, at] of Object.entries(KINDS)) expect(stopPlace({ ...run1, line: k as LineKind }), k).toBe(at);
  });

  it('another tab, a Stop on its way: always the header, whatever the line says', () => {
    for (const line of [null, ...(Object.keys(KINDS) as LineKind[])])
      for (const o of [{ messages: false }, { stopping: true }]) expect(stopPlace({ ...run1, ...o, line }), `${line}`).toBe('header');
  });

  it('nowhere with no turn to name, or offline', () => {
    for (const line of [null, ...(Object.keys(KINDS) as LineKind[])])
      for (const o of [{ turn: false }, { online: false }]) expect(stopPlace({ ...run1, ...o, line })).toBeNull();
  });
});

/** Steps the timing over a list of [time, target] and returns what is drawn at each. */
function run(steps: readonly [number, LineTarget | null][]) {
  let s: LineState = LINE_NONE;
  return steps.map(([at, target]) => {
    const r = stepLine(s, target, at);
    s = r.s;
    return { at, line: drawnLine(s, target)?.k ?? null, wake: r.wake };
  });
}
const W: LineTarget = { k: 'working', tone: 'busy' };
const WR: LineTarget = { k: 'writing', tone: 'busy' };
const OFF: LineTarget = { k: 'offline', tone: 'warn', work: false };
const Q: LineTarget = { k: 'queued', tone: 'wait', count: 1 };

describe('when the line says it (stepLine)', () => {
  it('a routine busy line waits BUSY_DELAY_MS: work done sooner shows no loader at all', () => {
    const r = run([[0, W], [BUSY_DELAY_MS - 50, null], [BUSY_DELAY_MS + 10, null]]);
    expect(r.map((x) => x.line)).toEqual([null, null, null]);
    expect(r[0]!.wake).toBe(BUSY_DELAY_MS);
  });

  it('words hold LINE_HOLD_MS, then jump to the newest (never through every step in between)', () => {
    const r = run([[0, W], [400, W], [500, WR], [550, W], [580, WR], [LINE_HOLD_MS + 400, WR]]);
    expect(r.map((x) => x.line)).toEqual([null, 'working', 'working', 'working', 'working', 'writing']);
  });

  it('when the work ends, the line goes empty at once; after LINE_SETTLE_MS new work waits out the delay again', () => {
    const r = run([[0, W], [400, W], [1100, null], [1100 + LINE_SETTLE_MS - 10, null], [1100 + LINE_SETTLE_MS, null], [1200 + LINE_SETTLE_MS, W]]);
    expect(r.map((x) => x.line)).toEqual([null, 'working', null, null, null, null]);
  });

  it('work that ends right after its line showed goes at once too: no "Working…" under a reply that landed', () => {
    const r = run([[0, W], [300, W], [350, null]]);
    expect(r.map((x) => x.line)).toEqual([null, 'working', null]);
    expect(r[2]!.wake).toBe(350 + LINE_SETTLE_MS);
  });

  it('a held line never brings back an old count: only its words are held (measured: "2 queued" came back)', () => {
    // Working with two queued; the same words without the queue; then the work ends.
    let s = stepLine(LINE_NONE, { k: 'working', tone: 'busy', queued: 2 }, 0).s;
    s = stepLine(s, { k: 'working', tone: 'busy', queued: 2 }, BUSY_DELAY_MS).s;
    const now: LineTarget = { k: 'working', tone: 'busy' };
    s = stepLine(s, now, 370).s;
    expect(drawnLine(s, now)).toEqual(now);
    s = stepLine(s, null, 400).s;
    expect(drawnLine(s, null)).toBeNull();
    // A change that waits (the same subject, the reply): the held words, with the current line's facts.
    let h = stepLine(LINE_NONE, W, 0).s;
    h = stepLine(h, W, BUSY_DELAY_MS).s;
    const writing: LineTarget = { k: 'writing', tone: 'busy', queued: 1 };
    h = stepLine(h, writing, BUSY_DELAY_MS + 10).s;
    expect(drawnLine(h, writing)).toEqual({ k: 'working', tone: 'busy', queued: 1 });
  });

  it("a change of subject shows at once: the reply's words never stay after the connection went, nor the connection's after it came back", () => {
    const back: LineTarget = { k: 'reconnecting', tone: 'busy' };
    let h = stepLine(LINE_NONE, WR, 0).s;
    h = stepLine(h, WR, BUSY_DELAY_MS).s;
    h = stepLine(h, back, 400).s;
    expect(drawnLine(h, back)).toEqual(back);
    h = stepLine(h, W, 450).s;
    expect(drawnLine(h, W)).toEqual(W);
  });

  it('the same words with a new target object are the same state (no render loop)', () => {
    const s = stepLine(stepLine(LINE_NONE, { ...W }, 0).s, { ...W }, BUSY_DELAY_MS).s;
    expect(stepLine(s, { ...W }, BUSY_DELAY_MS + 10).s).toBe(s);
  });

  it('the measured gap between two turns (0.5-1.5 s) keeps one run: the next work shows at once', () => {
    const end = 1000;
    const r = run([[0, W], [300, W], [end, null], [end + 900, W]]);
    expect(r[3]!.line).toBe('working');
  });

  it('something to see shows at once and goes at once: offline, a queue, a wait', () => {
    expect(run([[0, OFF]])[0]!.line).toBe('offline');
    const r = run([[0, Q], [100, null]]);
    expect(r.map((x) => x.line)).toEqual(['queued', null]);
  });

  it('a warning interrupts a held busy line at once, and the busy line comes back at once after it', () => {
    const r = run([[0, W], [300, W], [350, OFF], [400, W]]);
    expect(r.map((x) => x.line)).toEqual([null, 'working', 'offline', 'working']);
  });

  it('the current target is drawn while it says the drawn words (its newest count)', () => {
    const s = stepLine(LINE_NONE, Q, 0).s;
    const next: LineTarget = { ...Q, count: 2 };
    expect(drawnLine(stepLine(s, next, 10).s, next)).toEqual(next);
  });

  it('a step that changes nothing returns the same state (no render loop)', () => {
    const s = stepLine(LINE_NONE, W, 0).s;
    expect(stepLine(s, W, 100).s).toBe(s);
    const shown = stepLine(s, W, BUSY_DELAY_MS).s;
    expect(stepLine(shown, W, BUSY_DELAY_MS + 50).s).toBe(shown);
    expect(stepLine(LINE_NONE, null, 0).s).toBe(LINE_NONE);
  });
});
