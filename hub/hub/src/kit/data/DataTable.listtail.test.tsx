// A list row's tail (column meta `list: 'tail'`): a short count after the primary on line 1 (a conversation's emails). It is
// opt-in: only a marked column is one; an empty cell draws no slot; a card does not draw it; the table still has the column.
import { describe, expect, it } from 'vitest';
import { planCards, planList, type ListColumn } from './DataTableLayout';

describe('planList: the tail role', () => {
  const cols = (tail: ListColumn['role']): ListColumn[] => [
    { id: 'from', role: 'primary', priority: 1, pinned: true },
    { id: 'subject', role: 'meta', priority: 1, pinned: false },
    { id: 'count', role: tail, priority: 4, pinned: false },
  ];
  it('a column marked tail is the tail, never a meta field', () => {
    const l = planList(cols('tail'));
    expect(l.tail).toBe('count');
    expect(l.meta).toEqual(['subject']);
    expect(l.primary).toBe('from');
  });
  it('without the mark there is no tail (the old plan)', () => {
    expect(planList(cols(false)).tail).toBeUndefined();
    expect(planList(cols(false)).meta).toEqual(['subject']);
  });
  it('a card plan carries no tail into its body', () => {
    const c = planCards(cols('tail'));
    expect(c.meta).not.toContain('count');
  });
});
