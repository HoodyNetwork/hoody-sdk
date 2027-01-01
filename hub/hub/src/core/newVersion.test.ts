// drawn: when a version is read again hangs on hooks mounting, a row stopping and the document coming back to the front
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answers, api, bootFixtureCore, computerStatsRoute, projectStatsRoute, queryClient, reply } from './index';
import { exactStart, forgetVersion, knownVersion, LATER_MS, laterVersion, useNewVersion, useNewVersions, versionPrograms } from './newVersion';

const id = '1'.repeat(24);
const other = '2'.repeat(24);
const project = 'a'.repeat(24);
const programs = { running_version: '20261224-101112', available_version: '20261228-124500', update_ready: true };
const started_at = '2024-12-24T10:12:00Z';
const stats = { hoody_programs: programs, started_at, started_at_exact: true };
const read = () => api(computerStatsRoute, { params: { id } });
const front = () => act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('what the server knows', () => {
  it('requires a complete program reading and a real boolean, without comparing the versions', () => {
    for (const v of [undefined, null, {}, [], { ...programs, running_version: null }, { ...programs, available_version: 'bad' }, { ...programs, update_ready: 1 }, { ...programs, update_ready: null }]) {
      expect(versionPrograms(v)).toBeNull();
    }
    expect(versionPrograms({ ...programs, update_ready: false })?.ready).toBe(false);
  });

  it('an approximate, missing or invalid start is silent even with a known version', () => {
    for (const v of [{}, { started_at }, { ...stats, started_at_exact: false }, { ...stats, started_at_exact: 1 }, { ...stats, started_at: null }, { ...stats, started_at: '2024-02-31T10:12:00Z' }]) {
      expect(exactStart(v)).toBeNull();
    }
    expect(exactStart({ ...stats, hoody_programs: null })).toBe(started_at);
  });

  it('learns from an existing usage read and remembers Later only for that computer and version across a reload', async () => {
    let newest = programs.available_version;
    let calls = 0;
    const rules = [reply(computerStatsRoute, () => {
      calls++;
      return answers.ok({ data: { ...stats, hoody_programs: { ...programs, available_version: newest } } });
    })];
    bootFixtureCore({ rules });
    await read();
    const first = renderHook(() => useNewVersion(id, true));
    expect(first.result.current.fact?.started).toBe(started_at);
    act(() => laterVersion(first.result.current.fact!));
    expect(first.result.current.fact?.later).toBe(true);
    first.unmount();
    expect(calls).toBe(1);
    bootFixtureCore({ rules, keepStorage: true });
    await read();
    const second = renderHook(() => useNewVersion(id, true));
    expect(second.result.current.fact?.later).toBe(true);
    await act(async () => { await api(computerStatsRoute, { params: { id: other } }); });
    const neighbour = renderHook(() => useNewVersion(other, true));
    expect(neighbour.result.current.fact?.later).toBe(false);
    newest = '20261229-101010';
    act(() => forgetVersion(id));
    await waitFor(() => expect(second.result.current.fact?.programs?.newest).toBe(newest));
    expect(second.result.current.fact?.later).toBe(false);
    expect(second.result.current.since).toBeNull();
  });

  it('Later holds for a day, then the words come back by themselves on a page that stayed open', async () => {
    bootFixtureCore({ rules: [reply(computerStatsRoute, answers.ok({ data: stats }))] });
    await read();
    // Only now: the sample answers wait on a timer of their own.
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    try {
      const page = renderHook(() => useNewVersion(id, true));
      act(() => laterVersion(page.result.current.fact!));
      expect(page.result.current.fact?.later).toBe(true);
      act(() => { vi.advanceTimersByTime(LATER_MS - 1); });
      expect(page.result.current.fact?.later).toBe(true);
      act(() => { vi.advanceTimersByTime(100); });
      expect(page.result.current.fact?.later).toBe(false);
      // Put away again, and this device's clock is set back by two days: a moment still to come puts nothing away.
      act(() => laterVersion(page.result.current.fact!));
      expect(page.result.current.fact?.later).toBe(true);
      vi.setSystemTime(Date.now() - 2 * LATER_MS);
      page.rerender();
      expect(page.result.current.fact?.later).toBe(false);
    } finally { vi.useRealTimers(); }
  });

  it('only fresh, exact stats after a restart can say when the computer became current', async () => {
    const current = { ...stats, hoody_programs: { ...programs, running_version: programs.available_version, update_ready: false } };
    let data: unknown = current;
    bootFixtureCore({ rules: [reply(computerStatsRoute, () => answers.ok({ data }))] });
    await read();
    const page = renderHook(() => useNewVersion(id, true));
    expect(page.result.current.since).toBeNull();
    data = { ...current, started_at_exact: false };
    act(() => forgetVersion(id));
    await waitFor(() => expect(page.result.current.fact?.programs?.ready).toBe(false));
    expect(page.result.current.since).toBeNull();
    data = current;
    await act(async () => { await read(); });
    expect(page.result.current.since).toBe(started_at);
    page.unmount();
    const reopened = renderHook(() => useNewVersion(id, true));
    expect(reopened.result.current.since).toBeNull();
    data = { hoody_programs: null, started_at };
    await act(async () => { await read(); });
    expect(reopened.result.current.fact).toMatchObject({ programs: null, started: null });
  });

  it('a failed refresh keeps the last fact', async () => {
    let calls = 0;
    bootFixtureCore({ rules: [reply(computerStatsRoute, () => ++calls === 1 ? answers.ok({ data: stats }) : answers.refused(500, 'SERVER_ERROR'))] });
    await read();
    const fact = knownVersion(id);
    expect(fact?.programs?.ready).toBe(true);
    await expect(read()).rejects.toBeDefined();
    expect(knownVersion(id)).toBe(fact);
  });

  it.each(['success', 'failure'])('an aborted read ending in %s neither changes the fact nor delays a refresh on mount', async (outcome) => {
    const controller = new AbortController();
    let calls = 0;
    bootFixtureCore({ rules: [reply(computerStatsRoute, () => {
      if (++calls === 2) {
        controller.abort();
        return outcome === 'success' ? answers.ok({ data: {} }) : answers.refused(500, 'SERVER_ERROR');
      }
      return answers.ok({ data: stats });
    })] });
    vi.useFakeTimers({ toFake: ['Date'] });
    await read();
    const fact = knownVersion(id);
    expect(fact?.programs?.ready).toBe(true);
    vi.setSystemTime(Date.now() + 61_000);
    await api(computerStatsRoute, { params: { id }, signal: controller.signal }).catch(() => undefined);
    expect(controller.signal.aborted).toBe(true);
    expect(knownVersion(id)).toBe(fact);
    const { result } = renderHook(() => useNewVersion(id, true));
    await waitFor(() => expect(result.current.fact?.at).toBe(Date.now()));
    expect(calls).toBe(3);
  });

  it('forgets a running row’s fact as soon as it is seen stopped', async () => {
    bootFixtureCore({ rules: [reply(computerStatsRoute, answers.ok({ data: stats }))] });
    await read();
    const page = renderHook((status: string) => useNewVersions([{ id, project_id: project, status }]), { initialProps: 'running' });
    expect(page.result.current.get(id)?.programs?.ready).toBe(true);
    page.rerender('stopped');
    expect(knownVersion(id)).toBeUndefined();
  });

  it('an answer that was on its way when the row stopped is not taken for the version after it', async () => {
    let answer = () => {};
    const gate = new Promise<void>((done) => { answer = done; });
    let asked = false;
    bootFixtureCore({ rules: [reply(projectStatsRoute, async () => { asked = true; await gate; return answers.ok({ data: { stats: [stats] } }); })] });
    const page = renderHook((status: string) => useNewVersions([{ id, project_id: project, status }]), { initialProps: 'running' });
    await waitFor(() => expect(asked).toBe(true));
    page.rerender('stopped');
    await act(async () => { answer(); await gate; });
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(knownVersion(id)).toBeUndefined();
  });
});

it('waits for the page and visibility, groups running computers by project, and refreshes ready answers after a minute', async () => {
  const rows = [
    { id, project_id: project, status: 'running' },
    { id: other, project_id: project, status: 'running' },
    { id: '3'.repeat(24), project_id: 'b'.repeat(24), status: 'running' },
    { id: '4'.repeat(24), project_id: 'c'.repeat(24), status: 'stopped' },
    { id: '5'.repeat(24), project_id: 'd'.repeat(24), status: 'paused' },
  ];
  const calls: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  bootFixtureCore({ rules: [
    reply(computerStatsRoute, () => { calls.push('single'); return answers.ok({ data: stats }); }),
    reply(projectStatsRoute, async (r) => {
      const pid = r.path.split('/').at(-2)!;
      calls.push(pid);
      await gate;
      return answers.ok({ data: { stats: rows.filter((c) => c.project_id === pid).map((c) => ({ id: c.id, ...stats })) } });
    }),
  ] });
  vi.useFakeTimers({ toFake: ['Date'] });
  const visible = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  const { result } = renderHook(() => useNewVersions(rows));
  renderHook(() => useNewVersion(rows[3]!.id, false));
  await front();
  expect(calls).toEqual([]);
  let done!: () => void;
  const page = queryClient.fetchQuery({ queryKey: ['version-test'], queryFn: () => new Promise<boolean>((resolve) => { done = () => resolve(true); }) });
  visible.mockReturnValue('visible');
  await front();
  // So few projects are asked along with the page's own reads, the first time.
  await waitFor(() => expect(calls).toEqual([project, 'b'.repeat(24)]));
  await act(async () => { release(); });
  await waitFor(() => expect(result.current.size).toBe(3));
  expect(calls).toEqual([project, 'b'.repeat(24)]);
  vi.setSystemTime(Date.now() + 59_999);
  const single = renderHook(() => useNewVersion(other, true));
  expect(single.result.current.fact?.programs?.ready).toBe(true);
  await front();
  single.unmount();
  expect(calls).toHaveLength(2);
  vi.setSystemTime(Date.now() + 1);
  await front();
  // Known already: the page's reads go first.
  expect(calls).toHaveLength(2);
  await act(async () => { done(); await page; });
  await waitFor(() => expect(calls).toHaveLength(4));
  expect(calls.slice(2)).toEqual(calls.slice(0, 2));
});
