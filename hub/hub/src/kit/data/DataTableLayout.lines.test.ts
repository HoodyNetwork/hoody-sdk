// A second line that becomes a column where there is room (ColumnMeta.lineOf, planWithLines).
import { describe, expect, it } from 'vitest';
import { type ColumnSpec, planColumns, planWithLines } from './DataTableLayout';

const NAME: ColumnSpec = { id: 'name', priority: 1, pinned: true, minWidth: 200, content: 300 };
const KIND: ColumnSpec = { id: 'kind', priority: 2, pinned: false, size: 'fit', content: 180, lineOf: 'name' };
const STATE: ColumnSpec = { id: 'state', priority: 1, pinned: false, width: '120px' };
const PORT: ColumnSpec = { id: 'port', priority: 2, pinned: false, size: 'fit', content: 150, lineOf: 'state' };
const ALL = [NAME, KIND, STATE, PORT];

describe('planWithLines', () => {
  it('with room every second line stands in its own place, whole, beside names that stay whole', () => {
    const plan = planWithLines(ALL, 1000);
    expect(plan.lines).toEqual(['kind', 'port']);
    expect(plan.visible).toEqual(['name', 'kind', 'state', 'port']);
    expect(plan.widths.kind).toBeGreaterThanOrEqual(180);
    expect(plan.widths.name).toBeGreaterThanOrEqual(300);
  });

  it('all of them or none: from the width where the last one fits, never one alone', () => {
    // 300 + 180 + 120 + 150
    expect(planWithLines(ALL, 750).lines).toEqual(['kind', 'port']);
    for (const room of [749, 650, 600, 400]) expect(planWithLines(ALL, room).lines, String(room)).toEqual([]);
  });

  it('without room the table is planned as if they were not there', () => {
    const plan = planWithLines(ALL, 600), before = planColumns([NAME, STATE], 600);
    expect(plan.visible).toEqual(before.visible);
    expect(plan.widths).toEqual(before.widths);
    expect(plan.dropped).toEqual(['kind', 'port']);
  });

  it('a table without second lines is planned as ever', () => {
    for (const room of [250, 600, 2000]) expect(planWithLines([NAME, STATE], room)).toEqual({ ...planColumns([NAME, STATE], room), lines: [] });
  });
});
