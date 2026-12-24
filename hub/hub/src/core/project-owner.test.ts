// project-owner.ts: a project is the account's own only when GET /projects/:pid answers that very project with this
// account as its owner; everything else (another owner, a failed or odd answer, no id, no account) is not own; null only
// while the read is out. One read per account, generation and project, shared by every caller.
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Query from './query';

const ME = 'a'.repeat(24);
const OTHER = 'b'.repeat(24);
const P1 = 'c'.repeat(24);
const P2 = 'd'.repeat(24);

const m = vi.hoisted(() => ({
  account: null as string | null,
  gen: 0,
  reads: [] as string[],
  answer: (_pid: string): Promise<unknown> => Promise.reject(new Error('unset')),
}));
vi.mock('./query', async (orig) => {
  const q = await orig<typeof Query>();
  return {
    ...q,
    // Only what the hook reads of the snapshot (the real one needs shared.js loaded).
    useCore: () => ({ account: m.account, gen: m.gen }) as unknown as ReturnType<typeof q.useCore>,
    defineQuery: ((route: unknown, o: unknown) => {
      const real = (q.defineQuery as unknown as (r: unknown, x: unknown) => Record<string, unknown>)(route, o);
      return (route as { path?: string }).path === '/projects/:pid'
        ? { ...real, fetch: (pid: string) => { m.reads.push(pid); return m.answer(pid); } }
        : real;
    }) as unknown as typeof q.defineQuery,
  };
});

const { projectOwnerOf, projectOwnersOf, useOwnProject } = await import('./project-owner');
const core = await import('./index');

const project = (owner: string, id = P1) => ({ data: { id, user_id: owner } });
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

beforeEach(() => {
  m.account = ME;
  // A new generation per test: what one test read never answers another.
  m.gen += 1;
  m.reads = [];
});

// useOthersProject itself, over a page's reads: pages/programs/portstab.addresses.test.tsx.
it('the owners of a project list: a row that names none is left out, an odd answer names nobody', () => {
  expect([...projectOwnersOf({ data: { projects: [{ id: P1, user_id: OTHER }, { id: P2 }, null, { id: 'x', user_id: '' }] } })]).toEqual([[P1, OTHER]]);
  for (const odd of [null, {}, { data: [] }, { data: { projects: 'x' } }]) expect(projectOwnersOf(odd).size).toBe(0);
});

describe('useOwnProject', () => {
  it('the barrel exports the very hook', () => {
    expect(core.useOwnProject).toBe(useOwnProject);
    expect(core.projectOwnerOf).toBe(projectOwnerOf);
  });

  it('null while the read is out, then true for the account\'s own project', async () => {
    let answer: (v: unknown) => void = () => undefined;
    m.answer = () => new Promise((r) => { answer = r; });
    const h = renderHook(() => useOwnProject(P1));
    await settle();
    expect(h.result.current).toBeNull();
    await act(async () => { answer(project(ME)); await new Promise((r) => setTimeout(r, 0)); });
    expect(h.result.current).toBe(true);
    expect(m.reads).toEqual([P1]);
  });

  it.each<[string, () => Promise<unknown>]>([
    ['another account\'s project (shared with this one)', async () => project(OTHER)],
    ['a failed read', async () => { throw new Error('refused'); }],
    ['an answer about another project', async () => project(ME, P2)],
    ['an answer with no owner', async () => ({ data: { id: P1 } })],
    ['an answer that is not a project', async () => ({ data: [P1] })],
    ['no answer body', async () => null],
  ])('%s: false', async (_, answer) => {
    m.answer = answer;
    const h = renderHook(() => useOwnProject(P1));
    await settle();
    expect(h.result.current).toBe(false);
  });

  it('no account or no project id: false at once, nothing read', () => {
    m.account = null;
    expect(renderHook(() => useOwnProject(P1)).result.current).toBe(false);
    m.account = ME;
    expect(renderHook(() => useOwnProject('')).result.current).toBe(false);
    expect(m.reads).toEqual([]);
  });

  it('every caller of one project shares one read, also after it answered; a failed read is not sent again', async () => {
    m.answer = async (pid) => (pid === P1 ? project(ME) : Promise.reject(new Error('refused')));
    const a = renderHook(() => useOwnProject(P1));
    const b = renderHook(() => useOwnProject(P1));
    const c = renderHook(() => useOwnProject(P2));
    await settle();
    expect([a.result.current, b.result.current, c.result.current]).toEqual([true, true, false]);
    const later = renderHook(() => useOwnProject(P1));
    const again = renderHook(() => useOwnProject(P2));
    expect([later.result.current, again.result.current]).toEqual([true, false]);
    await settle();
    expect(m.reads).toEqual([P1, P2]);
  });

  it('another account, or a new generation, reads again (an answer for one account never answers another)', async () => {
    m.answer = async () => project(ME);
    const mine = renderHook(() => useOwnProject(P1));
    await settle();
    expect(mine.result.current).toBe(true);
    m.account = OTHER;
    const theirs = renderHook(() => useOwnProject(P1));
    await settle();
    expect(theirs.result.current).toBe(false);
    expect(m.reads).toEqual([P1, P1]);
  });
});
