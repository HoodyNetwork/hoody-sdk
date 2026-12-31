// Vitest: the computer a task's files and local addresses are on (useTaskComputer): the Bot's own when the task names none or that one,
// the one it names otherwise, and none at all while that one is not known. Never the Bot's in place of another.
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { registerTargets, useTaskComputer } from './data';

const home = { id: 'c1', project: 'p1', name: 'atlas', server: 'sv1' };
const at = (id: string, own: typeof home | null = home) => renderHook(() => useTaskComputer(id, own)).result.current;

describe('useTaskComputer', () => {
  beforeEach(() => registerTargets([{ id: 'c1', name: 'atlas', project_id: 'p1', server_name: 'sv1' }, { id: 'c2', name: 'cinder', project_id: 'p2', server_name: 'sv2' }]));
  it("the Bot's own, named or not", () => {
    expect(at('')).toBe(home);
    expect(at('c1')).toBe(home);
  });
  it('another computer: that one, the same object as long as nothing about it changes', () => {
    expect(at('c2')).toEqual({ id: 'c2', project: 'p2', name: 'cinder', server: 'sv2' });
    const r = renderHook(() => useTaskComputer('c2', home));
    const first = r.result.current;
    r.rerender();
    expect(r.result.current).toBe(first);
  });
  it("one that is not listed, or has no address: none, never the Bot's", () => {
    expect(at('c9')).toBeNull();
    registerTargets([{ id: 'c2', name: 'cinder', project_id: 'p2' }]);
    expect(at('c2')).toBeNull();
    expect(at('', null)).toBeNull();
  });
});
