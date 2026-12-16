// Vitest: a pinned name column never breaks a short word and fits its tag. A wrapping 'fit' column's floor is its
// longest word and its whole Tag (meta.fitTag), past `minWidth` and `maxWidth`, with the row's lead (a group's indent)
// when it is the first column, in a tight room as in a wide one. Domains › Prices' ".studio" and "Lowest first year".
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createColumnHelper } from '@tanstack/react-table';
import { DataTable } from './DataTable';
import { CELL_PAD, type ColumnSpec, columnFloor, fitWidth, planColumns, tableFits, textWidth } from './DataTableLayout';
import { tagMetrics } from './pillMetrics';

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

describe('planColumns: unbreakable words floor a column', () => {
  const name: ColumnSpec = { id: 'name', priority: 1, pinned: true, size: 'fit', minWidth: 72, content: 100, words: 150 };
  const rest: ColumnSpec[] = [
    { id: 'price', priority: 1, pinned: false, minWidth: 190, grow: 1 },
    { id: 'more', priority: 3, pinned: false, minWidth: 150, grow: 1 },
  ];

  it('the floor is the words, past minWidth and the capped content', () => {
    expect(columnFloor(name)).toBe(150);
    for (const room of [360, 500, 900]) expect(planColumns([name, ...rest], room).widths.name).toBeGreaterThanOrEqual(150);
  });

  it('the first column adds the row lead to its words, and the plan keeps the room exact', () => {
    const edges = { lead: 24 };
    for (const room of [400, 700, 1100]) {
      const p = planColumns([name, ...rest], room, edges);
      expect(p.widths.name).toBeGreaterThanOrEqual(150 + 24);
      expect(Object.values(p.widths).reduce((n, w) => n + w, 0)).toBe(room);
    }
  });

  it('other columns drop (and the table turns to a list) before the words would break', () => {
    const p = planColumns([name, ...rest], 150 + 24 + 190 + 10, { lead: 24 });
    expect(p.dropped).toEqual(['more']);
    expect(p.widths.name).toBeGreaterThanOrEqual(174);
    expect(tableFits([name, ...rest], 150 + 24 + 190 - 1, undefined, { lead: 24 })).toBe(false);
    expect(tableFits([name, ...rest], 150 + 24 + 190, undefined, { lead: 24 })).toBe(true);
  });
});

interface Row {
  id: string;
  tld: string;
  price: string;
}
const col = createColumnHelper<Row>();
const ROWS: Row[] = ['com', 'studio', 'ai'].map((tld) => ({ id: tld, tld: `.${tld}`, price: '$2.99 Normally $39.99 · Offer ends Jan 24, 2027' }));
const TAG = 'Lowest first year';

type Cb = (entries: { target: Element; contentRect: { width: number } }[]) => void;
const observers: { cb: Cb; el?: Element }[] = [];
beforeEach(() => {
  observers.length = 0;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    private o: { cb: Cb; el?: Element };
    constructor(cb: Cb) {
      this.o = { cb };
      observers.push(this.o);
    }
    observe(el: Element) {
      this.o.el = el;
    }
    unobserve() {}
    disconnect() {
      this.o.el = undefined;
    }
  };
});
afterEach(() => cleanup());

function width(w: number) {
  act(() => {
    for (const o of observers) if (o.el) o.cb([{ target: o.el, contentRect: { width: w } }]);
  });
}
const cols = () => [...document.querySelectorAll('colgroup col')].map((c) => Number.parseFloat((c as HTMLElement).style.width));

describe('DataTable: a pinned wrapping fit column', () => {
  const columns = (tag: boolean) => [
    col.accessor('tld', { header: 'Ending', meta: { pinned: true, size: 'fit', minWidth: 40, maxWidth: 50, wraps: true, ...(tag ? { fitTag: () => TAG } : {}) } }),
    col.accessor('price', { header: 'Register', meta: { priority: 1, minWidth: 190, grow: 1, wraps: true } }),
  ];

  it('never goes below its longest word, whatever minWidth and maxWidth say', () => {
    render(<DataTable label="Prices" data={ROWS} columns={columns(false)} getRowId={(r) => r.id} />);
    width(420);
    expect(cols()[0]).toBeGreaterThanOrEqual(fitWidth(['.studio']));
  });

  it('fits its whole tag, measured as the kit Tag draws it', () => {
    render(<DataTable label="Prices" data={ROWS} columns={columns(true)} getRowId={(r) => r.id} />);
    const tag = textWidth([TAG], { ...tagMetrics(), pad: (tagMetrics().pad ?? 0) + CELL_PAD });
    for (const room of [420, 900]) {
      width(room);
      expect(cols()[0]).toBeGreaterThanOrEqual(tag);
    }
    // The tag is wider than the name, so it is what sets the column.
    expect(tag).toBeGreaterThan(fitWidth(['.studio']));
  });
});
