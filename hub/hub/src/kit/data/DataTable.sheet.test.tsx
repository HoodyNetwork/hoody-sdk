// Vitest: a table read as one sheet (`sheet`, Compare plans). The first column is a third of the table and the others
// share the rest equally; a header may hold a button, which stays mounted when the page draws the columns anew; groups are
// plain headings; a cell may stand for the columns after it, in the table and as cards. Without `sheet` nothing of this
// is drawn.
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createColumnHelper } from '@tanstack/react-table';
import { DataTable } from './DataTable';
import { sheetWidths } from './DataTableLayout';

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

interface Row {
  id: string;
  part: string;
  one: string;
  two: string;
  three: string;
}
const ROWS: Row[] = [
  { id: 'size', part: 'space', one: '1', two: '2', three: '3' },
  { id: 'place', part: 'space', one: 'Oslo', two: 'Oslo', three: 'Rome' },
  { id: 'name', part: 'people', one: 'a', two: 'b', three: 'c' },
];
const GROUPS = [{ id: 'space', label: 'Room to work' }, { id: 'people', label: 'People' }];
const col = createColumnHelper<Row>();
/** Built anew at each call, as a page that builds its columns in render does. As cards no header is drawn, so the first
 *  column's is its name alone there. */
const columns = (presentation: 'table' | 'cards') => [
  col.accessor('id', { header: 'What', enableSorting: false, meta: { pinned: true, list: 'primary' } }),
  col.accessor('one', { header: presentation === 'cards' ? 'One' : () => <button type="button">Choose One</button>, enableSorting: false, meta: { label: 'One', listLabel: true, priority: 1 } }),
  col.accessor('two', { header: 'Two', enableSorting: false, meta: { label: 'Two', listLabel: true, priority: 1 } }),
  col.accessor('three', { header: 'Three', enableSorting: false, meta: { label: 'Three', listLabel: true, priority: 1 } }),
];
const span = (r: Row, id: string) => (r.id === 'place' && id === 'one' ? 2 : 1);
const table = (sheet: boolean, presentation: 'table' | 'cards' = 'table') => (
  <DataTable label="Things" bare fill={false} data={ROWS} columns={columns(presentation)} getRowId={(r) => r.id} groupBy={(r) => r.part} groups={GROUPS} presentation={presentation} {...(sheet ? { sheet: { spanOf: span } } : {})} />
);
const rowOf = (id: string) => document.querySelector<HTMLElement>(`tr[data-row-id="${id}"]`)!;

afterEach(cleanup);

describe('sheetWidths', () => {
  it('the first column is the first of three tiles with hairlines between them, the others are equal, and they fill the room', () => {
    for (const [ids, room] of [[['l', 'a', 'b', 'c'], 1143], [['l', 'a', 'b', 'c', 'd'], 1648], [['l', 'a'], 900]] as const) {
      const w = sheetWidths(ids, room);
      const [first, ...rest] = ids.map((id) => w[id]!);
      expect(first).toBeCloseTo((room - 2) / 3, 6);
      for (const x of rest) expect(x).toBeCloseTo(rest[0]!, 6);
      expect(first! + rest.reduce((n, x) => n + x, 0)).toBeCloseTo(room, 6);
    }
  });
  it('one column takes it all, and no width is made before the table is measured', () => {
    expect(sheetWidths(['l'], 500)).toEqual({ l: 500 });
    expect(sheetWidths(['l', 'a'], Infinity)).toEqual({});
    expect(sheetWidths([], 500)).toEqual({});
  });
});

describe('DataTable: sheet', () => {
  it('its groups are headings over their rows: nothing to fold, no count', () => {
    render(table(true));
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Room to work', 'People']);
    expect(document.querySelector('[aria-expanded]')).toBeNull();
    expect(document.querySelectorAll('[data-group-indent]')).toHaveLength(0);
  });

  it('a cell stands for the columns it reaches over, and the ones it covers are not drawn', () => {
    render(table(true));
    const cells = [...rowOf('place').querySelectorAll('td')];
    expect(cells.map((c) => c.textContent)).toEqual(['place', 'Oslo', 'Rome']);
    expect(cells.map((c) => c.colSpan)).toEqual([1, 2, 1]);
    expect([...rowOf('size').querySelectorAll('td')].map((c) => c.textContent)).toEqual(['size', '1', '2', '3']);
  });

  it('as cards the joined cell names every column it stands for; each other value names its own', () => {
    render(table(true, 'cards'));
    const place = rowOf('place').textContent ?? '';
    expect(place.match(/Oslo/g)).toHaveLength(1);
    expect(place).toMatch(/One, Two.*Oslo.*Three.*Rome/);
    expect(rowOf('size').textContent).toMatch(/One.*1.*Two.*2.*Three.*3/);
    expect(rowOf('size')).not.toHaveAttribute('data-card-cut');
  });

  it('a header keeps its button mounted when the page draws its columns anew, and is read by its label', () => {
    const { rerender } = render(table(true));
    const button = screen.getByRole('button', { name: 'Choose One' });
    button.focus();
    rerender(table(true));
    expect(screen.getByRole('button', { name: 'Choose One' })).toBe(button);
    expect(button).toHaveFocus();
    expect(button.closest('th')).toHaveAttribute('abbr', 'One');
  });
});

describe('DataTable: without sheet', () => {
  it('groups fold and count, every cell is its own, no header is given a short name', () => {
    render(table(false));
    const heads = [...document.querySelectorAll<HTMLElement>('tbody [aria-expanded="true"]')];
    expect(heads.map((h) => h.textContent)).toEqual(['Room to work2', 'People1']);
    expect([...rowOf('place').querySelectorAll('td')].map((c) => c.textContent)).toEqual(['place', 'Oslo', 'Oslo', 'Rome']);
    expect(document.querySelector('td[colspan="2"], th[abbr]')).toBeNull();
    expect(rowOf('size').querySelector('[data-group-indent]')).not.toBeNull();
    expect(within(rowOf('size')).queryByRole('heading')).toBeNull();
  });
  it('a card keeps its corner', () => {
    render(table(false, 'cards'));
    expect(rowOf('size')).toHaveAttribute('data-card-cut');
  });
});
