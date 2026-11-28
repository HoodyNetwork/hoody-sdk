// The bulk payload (bulkPicks) groups picks exactly when the table draws them grouped (flattenItems) and leaves out a
// row the table never draws.
import { describe, expect, it } from 'vitest';
import { bulkPicks, drawnMember } from './DataTableItems';

type R = { id: string; g?: string };
const rows: R[] = [{ id: 'grouped', g: 'a' }, { id: 'loose' }];
const groupBy = (r: R) => r.g;

describe('bulkPicks', () => {
  it('an empty group list draws flat, so the payload keeps the rows as given', () => {
    expect(bulkPicks(rows, { groupBy, groups: [], viewGroups: false }).map((r) => r.id)).toEqual(['grouped', 'loose']);
  });

  it('with groups, rows without one come first, as drawn', () => {
    expect(bulkPicks(rows, { groupBy, groups: [{ id: 'a', label: 'A' }], viewGroups: false }).map((r) => r.id)).toEqual(['loose', 'grouped']);
  });

  it('a row of an unlisted group is not drawn, so it is neither a member nor in the payload', () => {
    const o = { groupBy, groups: [{ id: 'b', label: 'B' }], viewGroups: false };
    expect(rows.filter(drawnMember(o)).map((r) => r.id)).toEqual(['loose']);
    expect(bulkPicks(rows, o).map((r) => r.id)).toEqual(['loose']);
  });

  it('pages come first, then the groups inside each page', () => {
    const order: R[] = [{ id: 'p1b', g: 'b' }, { id: 'p1a', g: 'a' }, { id: 'p2a', g: 'a' }];
    const o = { groupBy, groups: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], viewGroups: false, order, getId: (r: R) => r.id, pageSize: 2 };
    expect(bulkPicks([order[2]!, order[0]!, order[1]!], o).map((r) => r.id)).toEqual(['p1a', 'p1b', 'p2a']);
  });
});
