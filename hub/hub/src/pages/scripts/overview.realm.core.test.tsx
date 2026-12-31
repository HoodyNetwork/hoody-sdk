// Vitest: the live Scripts overview lists the scripts of every running computer of the shown realm, over core's real request path.
// The shown computer comes first and in full; each other one comes in by itself (a slow or broken one holds up nobody), costs one
// read when it has no script and three when it has, and offers nothing that changes a script: its owner is not read. At most
// OTHERS_AT_ONCE unanswered lists are out at a time. No change's read-back counts another computer's answers.
import { CoreQueryProvider, queryClient, useCurrentComputer, type Target } from '@core';
import { setTarget } from '@core/ctx';
import { act, renderHook, waitFor } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boot, calls, onFetch, R1, TARGET, type Reply } from '@core/test/env';

vi.mock('@core', async (orig) => ({ ...(await orig<Record<string, unknown>>()), fixtureModeActive: () => false }));

import { OTHERS_AT_ONCE, sourceTable, useOverview } from './data';
import { writable } from './logic';

const row = (id: string, name: string, status = 'running', realm = R1) => ({ id, project_id: 'p1', name, status, server_name: 'sv1', realm_ids: [realm] });
const PATH = 'default/1/health.ts';
/** What each computer's script list answers: its paths, a refusal, or nothing for as long as the test runs. */
let lists: Record<string, string[] | 'broken' | 'silent'> = {};
let rows: ReturnType<typeof row>[] = [];
const of = (url: string): string => /-(c\d+)-exec-1\./.exec(url)?.[1] ?? '';
const listReads = () => calls.filter((c) => c.url.includes('/exec/scripts/list')).map((c) => of(c.url));
const readsOf = (id: string) => calls.filter((c) => c.url.includes(`-${id}-`)).length;

beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  setTarget(TARGET as Target);
  onFetch((c): Reply | Promise<Reply> => {
    const path = new URL(c.url).pathname;
    if (path.endsWith('/computers')) return { status: 200, body: { data: { computers: rows, pagination: { totalPages: 1 } } } };
    if (path.endsWith('/scripts/list')) {
      const l = lists[of(c.url)] ?? [];
      if (l === 'silent') return new Promise<Reply>(() => {});
      if (l === 'broken') return { status: 403, body: { code: 'FORBIDDEN' } };
      return { status: 200, body: { scripts: l.map((p) => ({ path: p })) } };
    }
    if (path.endsWith('/exec/health')) return { status: 200, body: { data: { status: 'ok' } } };
    return { status: 200, body: { data: {} } };
  });
});

const open = () => renderHook(() => ({ o: useOverview(), at: useCurrentComputer()?.container.id }), { wrapper: CoreQueryProvider });

describe('the live Scripts overview of a realm', () => {
  it('lists the shown computer first, then the others as they answer; a silent one is still being read', async () => {
    rows = [row('c3', 'cedar'), row('c1', 'atlas'), row('c2', 'borealis'), row('c4', 'delta', 'stopped'), row('c5', 'ember')];
    lists = { c1: [PATH], c2: 'silent', c3: [PATH], c5: 'broken' };
    const r = open();
    await waitFor(() => expect(r.result.current.o.items?.map((i) => i.compId).sort()).toEqual(['c1', 'c3']), { timeout: 8000 });
    await waitFor(() => expect(r.result.current.o.data?.computers.find((c) => c.id === 'c5')?.err).not.toBeNull(), { timeout: 8000 });
    const comps = r.result.current.o.data!.computers;
    expect(comps.map((c) => c.id)).toEqual(['c1', 'c2', 'c3', 'c4', 'c5']);
    expect(comps.map((c) => c.brief ?? false)).toEqual([false, true, true, true, true]);
    expect(comps.find((c) => c.id === 'c2')).toMatchObject({ reading: true, err: null, rows: [] });
    expect(comps.find((c) => c.id === 'c4')).toMatchObject({ state: 'off' });
    expect(listReads()).not.toContain('c4');
  });

  it('a script of another computer offers no change before the shell shows that computer', async () => {
    rows = [row('c1', 'atlas'), row('c2', 'borealis')];
    lists = { c1: [], c2: [PATH] };
    const r = open();
    await waitFor(() => expect(r.result.current.o.items).toHaveLength(1), { timeout: 8000 });
    const c2 = r.result.current.o.data!.computers.find((c) => c.id === 'c2')!;
    expect(writable(r.result.current.o.items![0]!, { ...(c2.caps as object), revisions: true } as never)).toBe('unknown');
    act(() => r.result.current.o.turnTo('c2'));
    await waitFor(() => expect(r.result.current.at).toBe('c2'));
    await waitFor(() => expect(r.result.current.o.data?.computers.find((c) => c.id === 'c2')?.brief).toBeUndefined(), { timeout: 8000 });
    expect(r.result.current.o.data!.computers.find((c) => c.id === 'c1')?.brief).toBe(true);
  });

  it('costs one read for a computer without scripts and three for one with some', async () => {
    rows = [row('c1', 'atlas'), row('c2', 'borealis'), row('c3', 'cedar')];
    lists = { c1: [PATH], c2: [], c3: [PATH] };
    const r = open();
    await waitFor(() => expect(r.result.current.o.items).toHaveLength(2), { timeout: 8000 });
    await waitFor(() => expect(readsOf('c3')).toBe(3));
    expect(readsOf('c2')).toBe(1);
  });

  it('sixty silent computers: no more than the limit is asked, and the shown one is listed', async () => {
    rows = [row('c1', 'atlas'), ...Array.from({ length: 60 }, (_, i) => row(`c${i + 10}`, `m${i + 10}`))];
    lists = { c1: [PATH], ...Object.fromEntries(rows.slice(1).map((c) => [c.id, 'silent' as const])) };
    const r = open();
    await waitFor(() => expect(r.result.current.o.items).toHaveLength(1), { timeout: 8000 });
    expect(listReads().filter((id) => id !== 'c1')).toHaveLength(OTHERS_AT_ONCE);
  });

  it('sixty computers that answer are all read, one of them silent', async () => {
    rows = [row('c1', 'atlas'), ...Array.from({ length: 60 }, (_, i) => row(`c${i + 10}`, `m${i + 10}`))];
    lists = { c1: [PATH], ...Object.fromEntries(rows.slice(1).map((c) => [c.id, c.id === 'c10' ? 'silent' as const : [PATH]])) };
    const r = open();
    await waitFor(() => expect(r.result.current.o.items).toHaveLength(60), { timeout: 20000 });
    expect(r.result.current.o.data!.computers.filter((c) => c.reading).map((c) => c.id)).toEqual(['c10']);
  }, 40000);

  it('no change is proved by another computer\'s answers', () => {
    const others = Object.keys(sourceTable.reads).filter((k) => k.startsWith('other'));
    expect(others).toHaveLength(3);
    for (const c of Object.values(sourceTable.changes) as { reads?: readonly string[] }[]) for (const k of c.reads ?? []) expect(others).not.toContain(k);
  });
});
