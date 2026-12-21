// Vitest: typing in the Code tab runs no line diff. The editor's state carries no diff statistics, error-line set or key
// flag (nothing reads them: CodeTab and Detail take the changes and the verdict), so a keystroke never runs the capped
// Myers diff over the whole file.
import { act, renderHook } from '@app/testing';
import { describe, expect, it, vi } from 'vitest';
import type * as DataModule from '../data';
import type * as LogicModule from '../logic';

const spy = vi.hoisted(() => ({ diffs: 0 }));
vi.mock('../logic', async (orig) => {
  const real = await orig<typeof LogicModule>();
  return { ...real, diff: (...a: Parameters<typeof real.diff>) => { spy.diffs += 1; return real.diff(...a); } };
});

const PATH = 'default/1/a.ts';
const A = { container: { id: 'c1' }, project: { id: 'p1' } };
const file = { revision: 'r1', content: 'export default 1;\n' };
const mut = () => ({ pending: false, isPending: false, mutateAsync: async () => ({ outcome: 'done' }), held: () => [] as never, readBack: async () => false, complete: async () => true, discard: async () => true, settle: async () => true, dismissHeld: async () => true });
vi.mock('../data', async (orig) => {
  const real = await orig<typeof DataModule>();
  return {
    settleAnswerFor: real.settleAnswerFor,
    sameComputer: real.sameComputer,
    useScriptsTarget: () => A,
    useFile: () => ({ data: file, isPending: false, isError: false, refetch: async () => ({ isError: false, data: {} }) }),
    useVersions: () => ({ refetch: async () => undefined, data: undefined }),
    useValidate: () => ({ mutateAsync: async () => ({ data: { verdict: 'ready' } }) }),
    useWrite: () => mut(),
    useRestore: () => mut(),
    useSettle: () => ({ mutateAsync: async () => ({ data: null }), holdOf: async () => undefined, readBack: async () => true }),
  };
});

import { useEditor } from './useEditor';

const item = { id: 'atlas.00a1~a.ts', compId: 'c1', compName: 'atlas', compHandle: 'atlas.00a1', path: PATH, name: 'a', route: '/a', description: '', managed: false } as never;
const comp = { id: 'c1', caps: { revisions: true, history: false }, instances: [] } as never;
const t = ((k: string) => k) as never;

describe('the Code tab: typing runs no line diff', () => {
  it('a changed draft computes no diff per keystroke', async () => {
    const { result } = renderHook(() => useEditor(item, comp, () => undefined, t));
    for (const n of [2, 3, 4, 5]) await act(async () => { result.current.setText(`export default ${n};\n`); });
    expect(result.current.dirty).toBe(true);
    expect(spy.diffs).toBe(0);
    expect('stat' in result.current || 'errorLines' in result.current || 'hasKey' in result.current).toBe(false);
  });
});
