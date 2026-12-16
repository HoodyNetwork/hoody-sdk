// Vitest: a 'fit' column is measured in the type its cell draws. `meta.fitType` ('strong' for a MarkCell
// weight="strong" price, 'group' for a name in --t-group) sizes the column to its words as drawn, so a semibold
// "$119 for 30 days" is never cut to "$119 for 30 da…" (Billing › Bare metal, List). CELL_TYPE stays in step with
// tokens.css and cells.module.css.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createColumnHelper } from '@tanstack/react-table';
import { DataTable } from './DataTable';
import { CELL_FONT, CELL_TYPE, cellMetrics, fitWidth } from './DataTableLayout';
import type * as Reads from './browserReads.web';

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));
// jsdom has no canvas: a weight-aware stand-in, so a semibold run is wider than the same run at the regular weight.
vi.mock('./browserReads.web', async (load) => ({
  ...(await load<typeof Reads>()),
  measuringCanvas: () => {
    const ctx = { font: '', measureText: (text: string) => {
      const [, weight = '400', size = '13'] = /^(\d+) ([\d.]+)px/.exec(ctx.font) ?? [];
      return { width: text.length * Number(size) * (Number(weight) >= 600 ? 0.6 : 0.55) };
    } };
    return ctx as unknown as CanvasRenderingContext2D;
  },
}));

const strip = (f: string) => readFileSync(join(import.meta.dirname, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip('../tokens.css');
const cells = strip('cells.module.css');
/** A token's value from tokens.css, var() chains resolved. */
const token = (name: string): string => {
  const m = new RegExp(`${name}:\\s*([^;]+);`).exec(tokens);
  if (!m?.[1]) throw new Error(`no ${name} in tokens.css`);
  return m[1].trim().replace(/var\((--[\w-]+)\)/g, (_, n: string) => token(n));
};
/** Weight and px size of a font shorthand token ("600 14px/20px …"). */
const face = (name: string) => {
  const m = /^(\d+) (\d+)px/.exec(token(name));
  if (!m) throw new Error(`${name} is not "<weight> <size>px …"`);
  return { weight: Number(m[1]), size: Number(m[2]) };
};

describe('cell types', () => {
  it('say what tokens.css and cells.module.css draw', () => {
    expect(CELL_TYPE.body).toEqual(face('--t-body'));
    expect(CELL_TYPE.group).toEqual(face('--t-group'));
    // MarkCell weight="strong": the cell's own size, .markedStrong's weight.
    const strong = /\.markedStrong\s*\{[^}]*font-weight:\s*([^;]+);/.exec(cells)?.[1];
    expect(strong).toBeDefined();
    expect(CELL_TYPE.strong).toEqual({ weight: Number(token(strong?.match(/--[\w-]+/)?.[0] ?? '')), size: face('--t-body').size });
  });

  it('body is the plain cell font, and the default of fitWidth', () => {
    expect(cellMetrics().font).toBe(CELL_FONT.sans);
    expect(fitWidth(['$119 for 30 days'], { type: 'body' })).toBe(fitWidth(['$119 for 30 days']));
    expect(cellMetrics('strong').font).toMatch(/^600 13px "Geist"/);
    expect(cellMetrics('group').font).toMatch(/^600 14px "Geist"/);
  });

  it('a semibold or larger run measures wider than the plain cell; mono wins over the type', () => {
    const price = ['$119 for 30 days'];
    expect(fitWidth(price, { type: 'strong' })).toBeGreaterThan(fitWidth(price));
    expect(fitWidth(price, { type: 'group' })).toBeGreaterThan(fitWidth(price, { type: 'strong' }));
    expect(fitWidth(price, { type: 'strong', mono: true })).toBe(fitWidth(price, { mono: true }));
  });
});

interface Row {
  id: string;
  cpu: string;
  disk: string;
  price: string;
}
const col = createColumnHelper<Row>();
const ROWS: Row[] = [
  { id: 'a', cpu: 'AMD Ryzen 9 5950X', disk: '2 × 512 GB NVMe', price: '$69 for 30 days' },
  { id: 'b', cpu: 'Intel Xeon Gold 6226R', disk: '1 TB NVMe', price: '$119 for 30 days' },
];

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

describe('DataTable: a fit column drawn heavier than the cell font', () => {
  const columns = (typed: boolean) => [
    col.accessor('cpu', { header: 'Processor', meta: { pinned: true, size: 'fit', wraps: true, minWidth: 40, ...(typed ? { fitType: 'group' as const } : {}) } }),
    col.accessor('disk', { header: 'Disk', meta: { size: 'fill', minWidth: 60 } }),
    col.accessor('price', { header: 'From', meta: { align: 'end', size: 'fit', cut: 'never', minWidth: 40, ...(typed ? { fitType: 'strong' as const } : {}) } }),
  ];

  it('is as wide as its words in that type, where the plain measure would cut them', () => {
    render(<DataTable label="Servers" data={ROWS} columns={columns(true)} getRowId={(r) => r.id} />);
    width(900);
    const [cpu, , price] = cols();
    const prices = ROWS.map((r) => r.price);
    expect(price).toBeGreaterThanOrEqual(fitWidth(prices, { type: 'strong' }));
    expect(fitWidth(prices, { type: 'strong' })).toBeGreaterThan(fitWidth(prices));
    // Room to spare: the model is one line, measured in --t-group.
    expect(cpu).toBeGreaterThanOrEqual(fitWidth(ROWS.map((r) => r.cpu), { type: 'group' }));
  });

  it('without fitType it takes the plain measure, too narrow for the semibold words (the cut it guards)', () => {
    render(<DataTable label="Servers" data={ROWS} columns={columns(false)} getRowId={(r) => r.id} />);
    width(900);
    const prices = ROWS.map((r) => r.price);
    expect(cols()[2]).toBeGreaterThanOrEqual(fitWidth(prices));
    expect(cols()[2]).toBeLessThan(fitWidth(prices, { type: 'strong' }));
  });
});
