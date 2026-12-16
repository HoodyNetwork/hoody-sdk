// Vitest: a Select draws at most SELECT_MAX_ROWS rows unless the field passes its own row count (maxRows); a cap of one
// row or less still shows the picked row and never cuts the list from its end.
import { describe, expect, it } from 'vitest';
import { SELECT_MAX_ROWS, selectSections } from './more.pure';

describe('a long closed list', () => {
  const rows = Array.from({ length: 249 }, (_, i) => ({ value: `C${i}`, label: `Country ${i}` }));
  const values = (v: ReturnType<typeof selectSections>) => v.sections.flatMap((s) => s.rows.map((r) => r.value));

  it('is held to the default rows when the field asks for nothing', () => {
    const view = selectSections(rows, '', undefined);
    expect(view.shown).toBe(SELECT_MAX_ROWS);
    expect(view.total).toBe(249);
  });

  it('draws every row when the field passes its own length', () => {
    const view = selectSections(rows, '', undefined, rows.length);
    expect(view.shown).toBe(249);
    expect(view.total).toBe(249);
  });

  it('a cap of one with a picked value shows the picked row alone', () => {
    const view = selectSections(rows, '', 'C200', 1);
    expect(values(view)).toEqual(['C200']);
    expect(view.total).toBe(249);
  });

  it('a cap of zero or below never cuts from the end: the picked row alone, or nothing', () => {
    expect(values(selectSections(rows.slice(0, 20), '', 'C3', 0))).toEqual(['C3']);
    expect(values(selectSections(rows.slice(0, 20), '', 'C3', -5))).toEqual(['C3']);
    expect(values(selectSections(rows.slice(0, 20), '', undefined, 0))).toEqual([]);
    expect(values(selectSections(rows.slice(0, 20), '', undefined, -1))).toEqual([]);
  });
});
