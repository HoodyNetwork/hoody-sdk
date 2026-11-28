// The one attempt store the page's three stores share (ops, edits, removals): a new snapshot per change,
// listeners told, patch only of what is there, and every store emptied when the session ends.
import { describe, expect, it, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { runAuthPurge } from '@core/realm';
import { makeAttemptStore, useAttempts } from './attemptStore';
import { editStore } from './edit';
import { opsStore } from './ops';
import { removeStore } from './remove';

describe('makeAttemptStore', () => {
  it('keeps immutable snapshots and tells its listeners', () => {
    const s = makeAttemptStore<{ n: number; x?: string }>();
    const l = vi.fn();
    const off = s.subscribe(l);
    const empty = s.snapshot();
    s.set('a', { n: 1 });
    const one = s.snapshot();
    expect(one).not.toBe(empty);
    expect(empty.size).toBe(0);
    s.patch('a', { x: 'y' });
    expect(s.get('a')).toEqual({ n: 1, x: 'y' });
    expect(one.get('a')).toEqual({ n: 1 });
    s.patch('missing', { n: 2 });
    expect(s.get('missing')).toBeUndefined();
    s.clear('missing');
    expect(l).toHaveBeenCalledTimes(2);
    s.clear('a');
    expect(s.get('a')).toBeUndefined();
    off();
    s.set('b', { n: 3 });
    expect(l).toHaveBeenCalledTimes(3);
  });

  it('re-renders a reader on each change', () => {
    const s = makeAttemptStore<{ n: number }>();
    const h = renderHook(() => useAttempts(s));
    act(() => s.set('a', { n: 1 }));
    expect(h.result.current.get('a')).toEqual({ n: 1 });
  });

  it('every page store ends with the session', () => {
    const target = { project: { id: 'p' }, container: { id: 'c' } } as never;
    opsStore.set('k', { act: 'start', target, port: null, status: 'unknown', press: {} as never });
    editStore.set('k', { id: '7', name: 'web', fields: 'name', mark: 'm', target, status: 'unknown' });
    removeStore.set('k', { id: '7', name: 'web', target, status: 'unknown' });
    runAuthPurge();
    expect(opsStore.snapshot().size).toBe(0);
    expect(editStore.snapshot().size).toBe(0);
    expect(removeStore.snapshot().size).toBe(0);
  });
});
