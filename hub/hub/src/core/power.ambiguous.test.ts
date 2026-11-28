// power.ambiguous.test.ts: an ambiguous fresh list proves no lifecycle change. A status that is not a
// string, or rows of the same computer that disagree, leave the hold pending; a consistent target status frees it.
import { describe, expect, it } from 'vitest';
import { lifecycleProves, lifecycleVerdict, type ComputerWire } from './power';

const C = 'c'.repeat(24);
const rows = (...r: unknown[]) => r as ComputerWire[];

describe('lifecycleVerdict on an ambiguous list', () => {
  it.each<[string, unknown[]]>([
    ['an array status', [{ id: C, status: ['stopped'] }]],
    ['a number status', [{ id: C, status: 0 }]],
    ['no status', [{ id: C }]],
    ['duplicate rows, the target first', [{ id: C, status: 'stopped' }, { id: C, status: 'running' }]],
    ['duplicate rows, the target last', [{ id: C, status: 'running' }, { id: C, status: 'STOPPED' }]],
    ['duplicate rows, one unreadable', [{ id: C, status: 'stopped' }, { id: C, status: null }]],
  ])('%s: unknown', (_name, list) => {
    expect(lifecycleVerdict({ computer: C, op: 'stop' }, rows(...list))).toBeUndefined();
    expect(lifecycleProves({ computer: C, op: 'stop' }, [[list]])).toBeUndefined();
  });
  it('a consistent target status is applied, duplicates that agree included', () => {
    expect(lifecycleVerdict({ computer: C, op: 'stop' }, rows({ id: C, status: 'Stopped' }))).toBe('applied');
    expect(lifecycleVerdict({ computer: C, op: 'stop' }, rows({ id: C, status: 'stopped' }, { id: C, status: 'stopped' }, null, 'x'))).toBe('applied');
    expect(lifecycleVerdict({ computer: C, op: 'start' }, rows({ id: C, status: 'stopped' }))).toBeUndefined();
  });
});
