// Whether every running computer has said its version, beside the reading itself: only then may a page say that nothing waits.
import { act, cleanup, render, renderHook, waitFor } from '@testing-library/react';
import { Activity, createElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { answers, api, bootFixtureCore, computerStatsRoute, projectStatsRoute, queryClient, reply } from './index';
import { setView } from './ctx';
import { AGAIN_MS, AT_ONCE, FIRST_MS, OPENING_MS, pageOpens, READS_MS, ROUND_MS, TURN_MS, useKnownVersion, useNewVersions, useVersionsHeard } from './newVersion';
import { PATIENCE, usePatience } from './patience';

// The cache too: a read left open there would hold back the versions of the next test, on another clock.
afterEach(() => { cleanup(); queryClient.clear(); vi.useRealTimers(); vi.restoreAllMocks(); });

const row = (n: string, status = 'running', project = 'a') => ({ id: n.repeat(24), project_id: project.repeat(24), status });
const beside = (rows: Parameters<typeof useNewVersions>[0], asked = true) => renderHook(() => { useNewVersions(rows); return useVersionsHeard(rows, asked); }).result;

it('a list that is not there yet is still being read; without a running computer there is nothing to wait for', () => {
  bootFixtureCore();
  expect(beside(undefined).current).toMatchObject({ reading: true, unread: [] });
  expect(beside([]).current).toMatchObject({ reading: false, unread: [] });
  expect(beside([row('4', 'stopped')]).current).toMatchObject({ reading: false, unread: [] });
});

it('reads until the answer is there, and names the computers of an answer that failed', async () => {
  let fail!: () => void;
  const gate = new Promise<void>((done) => { fail = done; });
  bootFixtureCore({ rules: [reply(projectStatsRoute, async () => { await gate; return answers.refused(500, 'BROKEN'); })] });
  const rows = [row('1'), row('2'), row('3', 'stopped')];
  const now = beside(rows);
  expect(now.current).toMatchObject({ reading: true, unread: [] });
  fail();
  await waitFor(() => expect(now.current).toMatchObject({ reading: false, unread: [rows[0]!.id, rows[1]!.id] }), { timeout: 15_000 });
}, 20_000);

it('a read that never answers is waited for ten seconds; then it is late, and names no computer: any of them may answer well', async () => {
  vi.useFakeTimers();
  let answer!: () => void;
  const gate = new Promise<void>((done) => { answer = done; });
  bootFixtureCore({ rules: [reply(projectStatsRoute, async () => { await gate; return answers.ok({ data: { stats: [] } }); })] });
  const rows = [row('1'), row('2', 'running', 'b')];
  const now = beside(rows);
  await act(() => vi.advanceTimersByTimeAsync(PATIENCE - 500));
  expect(now.current).toMatchObject({ reading: true, unread: [] });
  await act(() => vi.advanceTimersByTimeAsync(1_000));
  expect(now.current).toMatchObject({ reading: false, unread: [], late: true });
  answer();
  await act(() => vi.advanceTimersByTimeAsync(1_000));
  expect(now.current).toMatchObject({ reading: false, unread: [], late: false });
});

it('another read that never answers does not hold back the versions of every computer', async () => {
  vi.useFakeTimers();
  const asked: number[] = [];
  bootFixtureCore({ rules: [reply(projectStatsRoute, () => { asked.push(1); return answers.ok({ data: { stats: [] } }); })] });
  let end!: () => void;
  const silent = queryClient.fetchQuery({ queryKey: ['a-silent-computer'], queryFn: () => new Promise<boolean>((done) => { end = () => done(true); }) });
  const now = beside(['a', 'b', 'c', 'd'].map((project, i) => row(String(i + 1), 'running', project)));
  await act(() => vi.advanceTimersByTimeAsync(TURN_MS - 500));
  expect(asked).toHaveLength(0);
  await act(() => vi.advanceTimersByTimeAsync(1_500));
  expect(asked).toHaveLength(4);
  expect(now.current).toMatchObject({ reading: false, unread: [] });
  end();
  await silent;
});

/** A hundred running computers, each in a project of its own. */
const MANY = Array.from({ length: 100 }, (_, i) => ({ id: `c${String(i).padStart(23, '0')}`, project_id: `d${String(i).padStart(23, '0')}`, status: 'running' }));
const programs = (ready: boolean) => ({ running_version: '20261224-101112', available_version: '20261228-124500', update_ready: ready });
/** Their projects answer at the next step of `pass`; `open` and `most`: how many are asked now, and were at the same time. `ready`: the ones a
 *  new version waits for. One computer asked by itself has one, too. */
function hundred(ready: readonly number[] = []) {
  const seen = { asked: 0, open: 0, most: 0 }, ends: (() => void)[] = [];
  const pass = async (ms: number) => {
    for (let at = 0; at < ms; at += 100) await act(async () => { for (const end of ends.splice(0)) end(); await vi.advanceTimersByTimeAsync(100); });
  };
  bootFixtureCore({ rules: [reply(projectStatsRoute, async (r) => {
    const c = MANY.find((x) => r.path.includes(x.project_id))!;
    seen.asked++; seen.open++; seen.most = Math.max(seen.most, seen.open);
    await new Promise<void>((done) => { ends.push(done); });
    seen.open--;
    return answers.ok({ data: { stats: [{ id: c.id, hoody_programs: programs(ready.includes(MANY.indexOf(c))) }] } });
  }), reply(computerStatsRoute, (r) => answers.ok({ data: { id: MANY.find((x) => r.path.includes(x.id))!.id, hoody_programs: programs(true) } }))] });
  return { seen, pass };
}

it('a hundred computers: a few asked at a time, and a page is drawn again only for what it shows', async () => {
  vi.useFakeTimers();
  const { seen, pass } = hundred([40]);
  let wide = 0, row = 0;
  const page = renderHook(() => { wide++; const facts = useNewVersions(MANY, 'ready'); return { facts, heard: useVersionsHeard(MANY) }; });
  renderHook(() => { row++; return useKnownVersion(MANY[7]!.id, (f) => f?.programs?.ready === true); });
  const before = { wide, row };
  // In the first ten seconds only the one new version, and that all have answered, is drawn.
  await pass(PATIENCE - 200);
  expect(seen.asked).toBeGreaterThan(60);
  expect(wide - before.wide).toBeLessThanOrEqual(2);
  await pass(PATIENCE);
  expect(seen).toMatchObject({ asked: 100, open: 0 });
  expect(seen.most).toBe(AT_ONCE);
  expect(page.result.current.heard).toMatchObject({ reading: false, unread: [], late: false });
  expect(page.result.current.facts.get(MANY[40]!.id)?.programs?.ready).toBe(true);
  // The one new version, and that all have said theirs.
  expect(wide - before.wide).toBeLessThanOrEqual(4);
  expect(row).toBe(before.row);
});

it('a hundred computers: nothing is asked while the page reads, nor in the first two seconds of another page', async () => {
  vi.useFakeTimers();
  const { seen, pass } = hundred();
  const reads = (n: number) => {
    let end = () => {};
    void queryClient.fetchQuery({ queryKey: ['page', n], queryFn: () => new Promise<boolean>((done) => { end = () => done(true); }) });
    return () => end();
  };
  let last = reads(0);
  renderHook(() => useNewVersions(MANY));
  // One young read after the other, for longer than a silent one is waited for.
  for (let i = 1; i <= 6; i++) { await pass(800); const next = reads(i); last(); last = next; }
  expect(seen.asked).toBe(0);
  last();
  await pass(500);
  expect(seen.asked).toBeGreaterThan(0);
  // From the press on, also while the page called takes long to come; then until it has stood for two seconds.
  pageOpens('/another', '/first');
  const then = seen.asked;
  await pass(OPENING_MS + 2_000);
  expect(seen.asked).toBe(then);
  setView('/another');
  await pass(OPENING_MS - 200);
  expect(seen.asked).toBe(then);
  await pass(700);
  expect(seen.asked).toBeGreaterThan(then);
  // A page that was loaded already stands before the shell says that it was called: no longer quiet than two seconds.
  setView('/loaded');
  pageOpens('/loaded', '/another');
  const now = seen.asked;
  await pass(OPENING_MS + 300);
  expect(seen.asked).toBeGreaterThan(now);
  // Nor when somebody goes back before the page they called has come: no page moves then.
  pageOpens('/slow', '/loaded');
  await pass(500);
  pageOpens('/loaded', '/slow');
  const back = seen.asked;
  expect(back).toBeLessThan(100);
  await pass(OPENING_MS + 300);
  expect(seen.asked).toBeGreaterThan(back);
  await pass(PATIENCE);
  expect(seen).toMatchObject({ asked: 100, open: 0 });
});

it.each([[4, READS_MS], [100, READS_MS]])('reads that follow one another without a gap hold %i computers back for a while, then all are read', async (count, most) => {
  vi.useFakeTimers();
  const { seen, pass } = hundred();
  let end = () => {};
  const next = (n: number) => {
    const before = end;
    void queryClient.fetchQuery({ queryKey: ['slow page', count, n], queryFn: () => new Promise<boolean>((done) => { end = () => done(true); }) });
    before();
  };
  next(0);
  const rows = MANY.slice(0, count);
  renderHook(() => useNewVersions(rows));
  let n = 0;
  const seconds = async (many: number) => { for (let i = 0; i < many; i++) { await pass(1_000); next(++n); } };
  await seconds(most / 1_000 - 1);
  expect(seen.asked).toBe(0);
  await seconds(8);
  expect(seen).toMatchObject({ asked: count, open: 0 });
  end();
  await pass(100);
});

it('pages pressed one after the other for a minute hold the versions back so long, not for good', async () => {
  vi.useFakeTimers();
  const { seen, pass } = hundred();
  renderHook(() => useNewVersions(MANY));
  await pass(500);
  expect(seen.asked).toBeGreaterThan(0);
  let at = '/first';
  for (let i = 0; i < 40; i++) { pageOpens(`/page${i}`, at); await pass(700); setView(at = `/page${i}`); await pass(800); }
  expect(seen.asked).toBeLessThan(100);
  await pass(OPENING_MS + 5_000);
  expect(seen).toMatchObject({ asked: 100, open: 0 });
});

it('a line that is never quiet for longer than a moment holds a whole round back for so long, not at every project anew', async () => {
  vi.useFakeTimers();
  const { seen, pass } = hundred();
  renderHook(() => useNewVersions(MANY));
  for (let at = 0, n = 0; at < READS_MS + ROUND_MS + 15_000; at += 4_000, n++) {
    let end = () => {};
    void queryClient.fetchQuery({ queryKey: ['busy line', n], queryFn: () => new Promise<boolean>((done) => { end = () => done(true); }) });
    await pass(3_800);
    end();
    await pass(200);
    // At first they do wait.
    if (at === 8_000) expect(seen.asked).toBeLessThan(20);
  }
  expect(seen).toMatchObject({ asked: 100, open: 0 });
});

it('a page that stays open and in sight asks again after half an hour, as calmly as the first time, and shows a version that came out meanwhile', async () => {
  vi.useFakeTimers();
  const ready: number[] = [];
  const { seen, pass } = hundred(ready);
  let draws = 0;
  const page = renderHook(() => { draws++; return useNewVersions(MANY, 'ready'); });
  const later = async (ms: number) => { await act(() => vi.advanceTimersByTimeAsync(ms)); await pass(10_000); };
  await pass(10_000);
  expect(seen.asked).toBe(100);
  ready.push(40);
  const before = draws;
  await act(() => vi.advanceTimersByTimeAsync(AGAIN_MS - 60_000));
  expect(seen.asked).toBe(100);
  await later(3 * 60_000);
  expect(seen).toMatchObject({ asked: 200, open: 0, most: AT_ONCE });
  expect(page.result.current.get(MANY[40]!.id)?.programs?.ready).toBe(true);
  expect(draws).toBe(before + 1);
  // Behind another window nothing is asked, and once on the way back.
  const sight = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await later(3 * AGAIN_MS);
  expect(seen.asked).toBe(200);
  sight.mockReturnValue('visible');
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await pass(10_000);
  expect(seen.asked).toBe(300);
});

it('on a page that stays open a sign stands after its minute, and one that comes up later is shown', async () => {
  vi.useFakeTimers();
  const { pass } = hundred([40]);
  const page = renderHook(() => useNewVersions(MANY, 'ready'));
  await pass(5_000);
  const waits = () => MANY.filter((c) => page.result.current.get(c.id)?.programs?.ready);
  expect(waits()).toEqual([MANY[40]]);
  await act(() => vi.advanceTimersByTimeAsync(70_000));
  expect(waits()).toEqual([MANY[40]]);
  // Another part of the page reads one computer, and its version has become old meanwhile.
  await act(async () => { void api(computerStatsRoute, { params: { id: MANY[7]!.id } }); await vi.advanceTimersByTimeAsync(500); });
  expect(waits()).toEqual([MANY[7], MANY[40]]);
});

it('a project that does not answer holds one place, also over a pause and on the next page', async () => {
  vi.useFakeTimers();
  let open = 0, most = 0;
  const asked = new Set<string>();
  bootFixtureCore({ rules: [reply(projectStatsRoute, async (r) => {
    const c = MANY.find((x) => r.path.includes(x.project_id))!;
    asked.add(c.id);
    most = Math.max(most, ++open);
    if (c === MANY[0]) await new Promise<never>(() => {});
    await Promise.resolve();
    open--;
    return answers.ok({ data: { stats: [{ id: c.id, hoody_programs: programs(false) }] } });
  })] });
  const first = renderHook(() => useNewVersions(MANY.slice(0, 5)));
  await act(() => vi.advanceTimersByTimeAsync(500));
  expect(asked.size).toBe(5);
  first.unmount();
  renderHook(() => useNewVersions(MANY.slice(5, 20)));
  await act(() => vi.advanceTimersByTimeAsync(1_000));
  expect(asked.size).toBe(20);
  expect(most).toBeLessThanOrEqual(AT_ONCE);
});

it('an end that changes nothing does not lose the wait after it', async () => {
  vi.useFakeTimers();
  let draws = 0;
  const page = renderHook(({ ids }: { ids: string[] }) => { draws++; return usePatience(ids, (ended) => ended.includes('c')); }, { initialProps: { ids: ['a'] } });
  await act(() => vi.advanceTimersByTimeAsync(250));
  page.rerender({ ids: ['a', 'b'] });
  await act(() => vi.advanceTimersByTimeAsync(5));
  page.rerender({ ids: ['a', 'b', 'c'] });
  const before = draws;
  await act(() => vi.advanceTimersByTimeAsync(PATIENCE + 500));
  expect(draws).toBe(before + 1);
  expect(page.result.current('c')).toBe(true);
});

it('a wait that ends between a drawing and its effects is told', async () => {
  vi.useFakeTimers();
  let slow = 0;
  const page = renderHook(() => {
    const over = usePatience(['a']);
    const says = over('a') ? 'late' : 'waits';
    // The drawing itself takes this long.
    vi.setSystemTime(Date.now() + slow);
    return says;
  });
  await act(() => vi.advanceTimersByTimeAsync(PATIENCE - 1));
  slow = 6;
  page.rerender();
  slow = 0;
  expect(page.result.current).toBe('waits');
  await act(() => vi.advanceTimersByTimeAsync(100));
  expect(page.result.current).toBe('late');
});

it('a wait that ends while its page is kept behind another one is told when the page comes back', async () => {
  vi.useFakeTimers();
  let mode: 'visible' | 'hidden' = 'visible', over: (id: string) => boolean = () => false, says = '';
  const Page = () => { over = usePatience(['a']); says = over('a') ? 'late' : 'waits'; return null; };
  const children = createElement(Page);
  const page = render(createElement(Activity, { mode, children }));
  const turn = async (to: typeof mode, ms: number) => {
    mode = to;
    page.rerender(createElement(Activity, { mode, children }));
    await act(() => vi.advanceTimersByTimeAsync(ms));
  };
  await turn('visible', 1_000);
  await turn('hidden', PATIENCE + 1_000);
  await turn('visible', 100);
  expect(says).toBe('late');
  // Also when it was drawn again meanwhile, behind the other page, before the wait was over.
  page.unmount();
  says = '';
  mode = 'visible';
  let drawn = 0;
  const Lively = ({ n }: { n: number }) => { drawn = n; const late = usePatience(['a']); says = late('a') ? 'late' : 'waits'; return null; };
  const at = (n: number) => createElement(Activity, { mode, children: createElement(Lively, { n }) });
  const lively = render(at(0));
  await act(() => vi.advanceTimersByTimeAsync(1_000));
  mode = 'hidden';
  lively.rerender(at(0));
  await act(() => vi.advanceTimersByTimeAsync(1_000));
  lively.rerender(at(1));
  await act(() => vi.advanceTimersByTimeAsync(PATIENCE));
  expect([drawn, says]).toEqual([1, 'waits']);
  mode = 'visible';
  lively.rerender(at(1));
  await act(() => vi.advanceTimersByTimeAsync(100));
  expect(says).toBe('late');
});

it('the late one answers while a younger one is still waited for: nothing is late any more', async () => {
  vi.useFakeTimers();
  const [a, b] = [MANY[0]!, MANY[1]!];
  bootFixtureCore({ rules: [
    reply(projectStatsRoute, () => new Promise<never>(() => {})),
    reply(computerStatsRoute, answers.ok({ data: { id: a.id, hoody_programs: programs(false) } })),
  ] });
  const page = renderHook(({ rows }: { rows: typeof MANY }) => { useNewVersions(rows, 'ready'); return useVersionsHeard(rows); }, { initialProps: { rows: [a] } });
  await act(() => vi.advanceTimersByTimeAsync(PATIENCE / 2));
  page.rerender({ rows: [a, b] });
  await act(() => vi.advanceTimersByTimeAsync(PATIENCE / 2 + 500));
  expect(page.result.current).toMatchObject({ reading: true, late: true });
  await act(async () => { void api(computerStatsRoute, { params: { id: a.id } }); await vi.advanceTimersByTimeAsync(1_000); });
  expect(page.result.current).toMatchObject({ reading: true, late: false });
});

it('one that is late and one that is still waited for are told apart when the second answers', async () => {
  vi.useFakeTimers();
  const [a, b] = [MANY[0]!, MANY[1]!];
  bootFixtureCore({ rules: [
    reply(projectStatsRoute, () => new Promise<never>(() => {})),
    reply(computerStatsRoute, answers.ok({ data: { id: b.id, hoody_programs: programs(false) } })),
  ] });
  const page = renderHook(({ rows }: { rows: typeof MANY }) => { useNewVersions(rows, 'ready'); return useVersionsHeard(rows); }, { initialProps: { rows: [a] } });
  await act(() => vi.advanceTimersByTimeAsync(PATIENCE + 500));
  expect(page.result.current).toMatchObject({ reading: false, late: true });
  page.rerender({ rows: [a, b] });
  await act(() => vi.advanceTimersByTimeAsync(100));
  page.rerender({ rows: [a, b] });
  expect(page.result.current).toMatchObject({ reading: true, late: true });
  // Told with the round that goes on.
  await act(async () => { void api(computerStatsRoute, { params: { id: b.id } }); await vi.advanceTimersByTimeAsync(FIRST_MS + 500); });
  expect(page.result.current).toMatchObject({ reading: false, late: true });
});

it('waits that end close to each other end in one drawing, and none is drawn that changes nothing', async () => {
  vi.useFakeTimers();
  let draws = 0;
  const page = renderHook(({ ids, tells }: { ids: string[]; tells: boolean }) => { draws++; return usePatience(ids, () => tells); }, { initialProps: { ids: ['a'], tells: true } });
  await act(() => vi.advanceTimersByTimeAsync(100));
  page.rerender({ ids: ['a', 'b'], tells: true });
  await act(() => vi.advanceTimersByTimeAsync(100));
  page.rerender({ ids: ['a', 'b', 'c'], tells: true });
  const before = draws;
  await act(() => vi.advanceTimersByTimeAsync(PATIENCE + 500));
  expect(draws).toBe(before + 1);
  expect(['a', 'b', 'c'].every(page.result.current)).toBe(true);
  page.rerender({ ids: ['d'], tells: false });
  const quiet = draws;
  await act(() => vi.advanceTimersByTimeAsync(PATIENCE + 500));
  expect(draws).toBe(quiet);
});

it('no wait begins before anything is asked for, nor behind another window; a list that does not come ends it too', async () => {
  vi.useFakeTimers();
  bootFixtureCore();
  const early = beside(undefined, false);
  const seen = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  const hidden = beside(undefined);
  await act(() => vi.advanceTimersByTimeAsync(PATIENCE * 2));
  expect(early.current).toMatchObject({ reading: true, listLate: false });
  expect(hidden.current).toMatchObject({ reading: true, listLate: false });
  seen.mockReturnValue('visible');
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await act(() => vi.advanceTimersByTimeAsync(PATIENCE + 100));
  expect(hidden.current).toMatchObject({ reading: false, listLate: true });
});
