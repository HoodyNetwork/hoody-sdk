import { describe, expect, it } from 'vitest';
import { clearProved, unreadableOf } from './unreadable';

const A = 'a'.repeat(32), B = 'b'.repeat(32);
describe('records of unsent files that can not be read', () => {
  it('reads the list, and says when a row is not one', () => {
    expect(unreadableOf({ data: [{ id: A, reason: 'damaged', size: 12 }, { id: B, reason: 'unreadable' }] })).toEqual({ listed: true, complete: true, items: [{ id: A, reason: 'damaged', size: 12 }, { id: B, reason: 'unreadable', size: null }] });
    expect(unreadableOf({ data: [{ id: 'x', reason: 'damaged' }] })).toEqual({ listed: true, complete: false, items: [] });
    expect(unreadableOf({})).toMatchObject({ listed: false });
  });
  it('proves a delete only by a whole list of the same computer', () => {
    const l = (items: unknown[], complete = true, computer = 'c1') => [[{ listed: true, complete, items, computer }]];
    const id = { computer: 'c1', record: A };
    expect(clearProved(id, l([]))).toBe('applied');
    expect(clearProved(id, l([{ id: A }]))).toBeUndefined();
    expect(clearProved(id, l([], false))).toBeUndefined();
    expect(clearProved(id, l([], true, 'c2'))).toBeUndefined();
  });
});
