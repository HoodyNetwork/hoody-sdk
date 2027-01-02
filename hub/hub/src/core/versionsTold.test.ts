// drawn: how often a page is drawn while a hundred versions arrive, and that a press holds them back, is only seen on mounted hooks
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { answers, api, bootFixtureCore, computerStatsRoute, projectStatsRoute, queryClient, reply } from './index';
import { personPresses } from './answersTogether';
import { setView } from './ctx';
import { askVersionAgain, FIRST_MS, forgetVersion, knownVersion, laterVersion, pageOpens, PRESS_MS, useKnownVersion, useNewVersion, useNewVersions, useVersionsAtOnce, useVersionsHeard, versionRemembered } from './newVersion';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); queryClient.clear(); vi.useRealTimers(); });

const MANY = Array.from({ length: 100 }, (_, i) => ({ id: `c${String(i).padStart(23, '0')}`, project_id: `d${String(i).padStart(23, '0')}`, status: 'running' }));
const programs = { running_version: '20261224-101112', available_version: '20261228-124500', update_ready: true };
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

/** Every project answers after `ms`, the ones in `silent` never; a new version waits for every computer. */
function hundred(ms: number, silent: readonly number[] = []) {
  const seen = { asked: 0 };
  bootFixtureCore({ rules: [
    reply(projectStatsRoute, async (r) => {
      seen.asked++;
      const c = MANY.find((x) => r.path.includes(x.project_id))!;
      await new Promise<void>((done) => { if (!silent.includes(MANY.indexOf(c))) setTimeout(done, ms); });
      return answers.ok({ data: { stats: [{ id: c.id, hoody_programs: programs }] } });
    }),
    reply(computerStatsRoute, (r) => answers.ok({ data: { id: MANY.find((x) => r.path.includes(x.id))!.id, hoody_programs: programs } })),
  ] });
  return seen;
}
/** The page with all of them: how often it was drawn, how many new versions it names, and whether it still reads. */
function page(rows = MANY) {
  const now = { draws: 0, names: 0, reading: true };
  renderHook(() => { now.draws++; now.names = useNewVersions(rows, 'ready').size; now.reading = useVersionsHeard(rows).reading; });
  return now;
}

it('a round that is over soon is told once, and not before its end', async () => {
  hundred(10);
  const now = page(), before = now.draws;
  for (let i = 0; i < 200 && now.names === 0; i++) await wait(10);
  expect(now).toMatchObject({ names: 100, reading: false });
  await wait(FIRST_MS * 2);
  expect(now.draws).toBe(before + 1);
});

it('a longer one is told after three seconds with those that have answered, and once more at its end', async () => {
  const seen = hundred(200);
  const now = page(), before = now.draws;
  await wait(FIRST_MS - 100);
  expect(seen.asked).toBeGreaterThan(20);
  expect(now).toMatchObject({ draws: before, names: 0 });
  await wait(400);
  expect(now.draws).toBe(before + 1);
  const first = now.names;
  expect(first).toBeGreaterThan(20);
  expect(first).toBeLessThan(100);
  expect(now.reading).toBe(true);
  await wait(10_000);
  expect(now).toMatchObject({ draws: before + 2, names: 100, reading: false });
});

it('a project that never answers keeps the others from nobody, and no computer that has answered is called late', async () => {
  hundred(200, [0]);
  const now = page();
  await wait(FIRST_MS + 500);
  expect(now.names).toBeGreaterThan(20);
  await wait(12_000);
  expect(now).toMatchObject({ names: 99, reading: false });
});

it('a press stops what is not asked yet and holds back the telling for a second, each press anew, but not for good', async () => {
  const seen = hundred(200);
  const now = page(), before = now.draws;
  await wait(FIRST_MS - 300);
  act(() => personPresses());
  await wait(250);
  const asked = seen.asked;
  await wait(PRESS_MS - 400);
  expect(seen.asked).toBe(asked);
  expect(now.draws).toBe(before);
  await wait(600);
  expect(now.draws).toBe(before + 1);
  expect(seen.asked).toBeGreaterThan(asked);
  // Somebody types without a pause.
  for (let i = 0; i < 80; i++) { act(() => personPresses()); await wait(500); }
  expect(now.names).toBe(100);
});

it('between a press on a page and that page nothing is told', async () => {
  hundred(200);
  const now = page(), before = now.draws;
  await wait(FIRST_MS - 500);
  act(() => pageOpens('/called', '/first'));
  await wait(4_000);
  expect(now.draws).toBe(before);
  act(() => { setView('/called'); });
  const stands = now.draws;
  await wait(100);
  expect(now.names).toBe(0);
  await wait(400);
  expect(now.names).toBeGreaterThan(20);
  expect(now.draws).toBeLessThanOrEqual(stands + 1);
  // The page that was called finds all of it in its first drawing.
  act(() => pageOpens('/next', '/called'));
  await wait(1_000);
  act(() => { setView('/next'); });
  let first = -1;
  renderHook(() => { const names = useNewVersions(MANY, 'ready').size; if (first < 0) first = names; });
  expect(first).toBe(MANY.filter((c) => knownVersion(c.id)).length);
});

it('what one computer says on its own page is told at once, and an action goes by it before any page does', async () => {
  hundred(200, MANY.map((_, i) => i));
  const list = page();
  const row = renderHook(() => useKnownVersion(MANY[7]!.id, (f) => f?.programs?.ready === true));
  await act(async () => { void api(computerStatsRoute, { params: { id: MANY[7]!.id } }); await vi.advanceTimersByTimeAsync(20); });
  expect(knownVersion(MANY[7]!.id)?.programs?.ready).toBe(true);
  expect(row.result.current).toBe(false);
  const own = renderHook(() => useNewVersion(MANY[8]!.id, true));
  act(() => personPresses());
  await act(async () => { void api(computerStatsRoute, { params: { id: MANY[8]!.id } }); await vi.advanceTimersByTimeAsync(20); });
  expect(own.result.current.fact?.programs?.ready).toBe(true);
  expect(row.result.current).toBe(true);
  expect(list.names).toBe(2);
});

it('an open question about a restart hears the answer of its project at once, while other projects are still read', async () => {
  hundred(200, [1]);
  const rows = MANY.slice(0, 2), list = page(rows);
  renderHook(() => useVersionsAtOnce([rows[0]!.id]));
  for (let i = 0; i < 300 && !knownVersion(rows[0]!.id); i++) await wait(10);
  expect(knownVersion(rows[0]!.id)?.programs?.ready).toBe(true);
  expect(list).toMatchObject({ names: 1, reading: true });
});

it('computers that answer again one after the other are asked again together: one telling, and what is remembered of them stays', async () => {
  const seen = hundred(10);
  const now = page();
  for (let i = 0; i < 200 && now.names < 100; i++) await wait(10);
  await wait(FIRST_MS * 2);
  const at = Object.keys(localStorage).find((k) => k.includes('versionsReady'))!;
  const before = now.draws, asked = seen.asked, kept = localStorage.getItem(at);
  expect(Object.keys(JSON.parse(kept!) as object)).toHaveLength(100);
  for (let i = 0; i < 20; i++) { act(() => askVersionAgain([MANY[i]!.id])); await wait(10); }
  expect(now.draws).toBe(before);
  expect(localStorage.getItem(at)).toBe(kept);
  expect(now.names).toBe(100);
  for (let i = 0; i < 40; i++) await wait(100);
  expect(seen.asked).toBe(asked + 20);
  expect(localStorage.getItem(at)).toBe(kept);
  // Told that they are asked again, and of their answers.
  expect(now.draws).toBeLessThanOrEqual(before + 2);
  expect(now.names).toBe(100);
});

it('one that stands on its own page is asked again at once', async () => {
  const id = MANY[0]!.id;
  let asked = 0;
  bootFixtureCore({ rules: [reply(computerStatsRoute, () => { asked++; return answers.ok({ data: { id, hoody_programs: programs } }); })] });
  const own = renderHook(() => useNewVersion(id, true));
  await wait(1_000);
  expect(asked).toBe(1);
  act(() => askVersionAgain([id]));
  await wait(50);
  expect(asked).toBe(2);
  expect(own.result.current.since).toBeNull();
});

/** Two computers whose projects say `ready` once the test lets them answer; `boot` opens the Hub again on the same device. */
function visits() {
  const rows = MANY.slice(0, 2), now = { ready: true, asked: 0 }, ends: (() => void)[] = [];
  const answer = async () => { await wait(100); for (const end of ends.splice(0)) end(); await wait(1_500); };
  const boot = (keepStorage: boolean) => bootFixtureCore({ keepStorage, rules: [reply(projectStatsRoute, async (r) => {
    now.asked++;
    const c = MANY.find((x) => r.path.includes(x.project_id))!;
    await new Promise<void>((done) => { ends.push(done); });
    return answers.ok({ data: { stats: [{ id: c.id, hoody_programs: { ...programs, update_ready: now.ready } }] } });
  })] });
  const open = (list: readonly (typeof MANY)[number][] = rows) => renderHook(() => ({ facts: useNewVersions(list, 'ready'), heard: useVersionsHeard(list) })).result;
  return { rows, now, boot, open, answer };
}

it('the next visit names a version that waited before its computer has said it again, and still says that it reads', async () => {
  const { rows, now, boot, open, answer } = visits();
  boot(false);
  const first = open();
  expect(first.current.facts.size).toBe(0);
  await answer();
  expect(first.current.facts.get(rows[0]!.id)).toMatchObject({ programs: { ready: true } });
  expect(first.current.facts.get(rows[0]!.id)?.kept).toBeUndefined();
  cleanup();
  boot(true);
  now.asked = 0;
  const second = open();
  expect(second.current.facts.get(rows[0]!.id)).toMatchObject({ kept: true, programs: { ready: true } });
  expect(second.current.heard.reading).toBe(true);
  expect(knownVersion(rows[0]!.id)).toBeUndefined();
  // "Later" holds for it as for any other.
  act(() => laterVersion(second.current.facts.get(rows[0]!.id)!));
  expect(second.current.facts.get(rows[0]!.id)).toMatchObject({ kept: true, later: true });
  // It is asked all the same, and its answer goes.
  now.ready = false;
  await answer();
  expect(now.asked).toBe(2);
  expect(second.current.facts.get(rows[0]!.id)?.programs?.ready).toBe(false);
  expect(second.current.heard.reading).toBe(false);
  cleanup();
  boot(true);
  expect(open().current.facts.size).toBe(0);
});

it('a restart, a stop and a week end what is remembered', async () => {
  const { rows, boot, open, answer } = visits();
  boot(false);
  open();
  await answer();
  cleanup();
  boot(true);
  const page = open();
  expect(page.current.facts.size).toBe(2);
  act(() => forgetVersion(rows[0]!.id));
  expect([...page.current.facts.keys()]).toEqual([rows[1]!.id]);
  cleanup();
  boot(true);
  open([rows[0]!, { ...rows[1]!, status: 'stopped' }]);
  cleanup();
  boot(true);
  expect(open().current.facts.size).toBe(0);
  await answer();
  cleanup();
  vi.setSystemTime(Date.now() + 7 * 24 * 60 * 60_000);
  boot(true);
  expect(open().current.facts.size).toBe(0);
});

it('what another tab has taken out of the remembered ones is not written back', async () => {
  const { rows, boot, open, answer } = visits();
  boot(false);
  open();
  await answer();
  const at = Object.keys(localStorage).find((k) => k.includes('versionsReady'))!;
  const stored = () => JSON.parse(localStorage.getItem(at)!) as Record<string, unknown>;
  expect(Object.keys(stored()).sort()).toEqual(rows.map((r) => r.id));
  // The other tab has heard that the first one is up to date; this one learns something about the second only.
  localStorage.setItem(at, JSON.stringify({ [rows[1]!.id]: stored()[rows[1]!.id] }));
  act(() => forgetVersion(rows[1]!.id));
  expect(stored()).toEqual({});
});

it('what another tab takes out of the remembered ones is not named in an open tab either, also when this tab wrote before it looked', async () => {
  const { boot, open, answer } = visits(), rows = MANY.slice(0, 3), [own, gone, left] = rows.map((r) => r.id) as [string, string, string];
  boot(false);
  open(rows);
  await answer();
  cleanup();
  boot(true);
  act(() => forgetVersion(own));
  // Their own answers do not come in this tab.
  const page = open(rows);
  expect([...page.current.facts.keys()]).toEqual([gone, left]);
  const at = Object.keys(localStorage).find((k) => k.includes('versionsReady'))!;
  const all = JSON.parse(localStorage.getItem(at)!) as Record<string, unknown>;
  localStorage.setItem(at, JSON.stringify({ [left]: all[left] }));
  act(() => { window.dispatchEvent(new StorageEvent('storage', { key: at, storageArea: localStorage })); });
  await wait(FIRST_MS * 2);
  expect([...page.current.facts.keys()]).toEqual([left]);
  expect(versionRemembered(gone)).toBe(false);
  expect(versionRemembered(left)).toBe(true);
});

it('a page that stays open drops what has been remembered for a week, without any answer', async () => {
  const { rows, boot, open, answer } = visits();
  boot(false);
  open();
  await answer();
  const at = Object.keys(localStorage).find((k) => k.includes('versionsReady'))!;
  const id = rows[0]!.id, [running, newest] = (JSON.parse(localStorage.getItem(at)!) as Record<string, [string, string, number]>)[id]!;
  cleanup();
  // Its week ends in half a minute.
  localStorage.setItem(at, JSON.stringify({ [id]: [running, newest, Date.now() - 7 * 24 * 60 * 60_000 + 30_000] }));
  boot(true);
  const page = renderHook(() => useNewVersions(rows, 'ready')).result;
  expect(page.current.size).toBe(1);
  await wait(25_000);
  expect(page.current.size).toBe(1);
  await wait(6_000);
  expect(page.current.size).toBe(0);
  expect(versionRemembered(id)).toBe(false);
});

it('a few projects are asked along with the first page, but not between a press and the page it calls', async () => {
  const { now, boot, open } = visits();
  boot(false);
  void queryClient.fetchQuery({ queryKey: ['a read of the page'], queryFn: () => new Promise<never>(() => {}) }).catch(() => undefined);
  act(() => pageOpens('/called', '/first'));
  open();
  await wait(1_500);
  expect(now.asked).toBe(0);
  act(() => { setView('/called'); });
  await wait(1_000);
  expect(now.asked).toBe(2);
});
