// Vitest: rows that are there when the table is mounted (coming back to a page) are drawn once on a phone: as the list
// they stay, not first as a table for an unknown width that is thrown away when the box is measured.
// drawn: it counts how often a row is made between the first drawing and the measured one, which only a drawn table does
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEffect } from 'react';
import { createColumnHelper } from '@tanstack/react-table';
import { DataTable } from './DataTable';
import s from './DataTable.module.css';

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

interface Row {
  id: string;
  name: string;
  state: string;
  note: string;
}
let mounts = 0;
function Name({ value }: { value: string }) {
  useEffect(() => {
    mounts++;
  }, []);
  return <span>{value}</span>;
}
const col = createColumnHelper<Row>();
const COLUMNS = [
  col.accessor('name', { header: 'Name', cell: (c) => <Name value={c.getValue()} />, meta: { pinned: true, list: 'primary' } }),
  col.accessor('state', { header: 'State', meta: { width: '160px', list: 'status' } }),
  col.accessor('note', { header: 'Note', meta: { width: '400px', priority: 1 } }),
];
const ROWS: Row[] = [
  { id: 'a', name: 'Alpha', state: 'ok', note: 'first' },
  { id: 'b', name: 'Beta', state: 'ok', note: 'second' },
];

type Cb = (entries: { target: Element; contentRect: { width: number } }[]) => void;
const observers: { cb: Cb; el?: Element }[] = [];
const windowWidth = window.innerWidth;

/** A window this wide: its media queries on the width and its innerWidth. */
function windowOf(px: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: px });
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q === '(width < 600px)' && px < 600,
    media: q,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

beforeEach(() => {
  mounts = 0;
  observers.length = 0;
  vi.stubGlobal('ResizeObserver', class {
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
  });
});
afterEach(() => {
  cleanup();
  sheet?.remove();
  sheet = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: windowWidth });
});

function measure(w: number) {
  act(() => {
    for (const o of observers) if (o.el) o.cb([{ target: o.el, contentRect: { width: w } }]);
  });
}
/** Gives every table's scroll box this width, as a style sheet does. */
let sheet: HTMLStyleElement | undefined;
function boxOf(width: string, more = '') {
  sheet ??= document.head.appendChild(document.createElement('style'));
  sheet.textContent = `.${CSS.escape(s.scroll!)} { width: ${width}; ${more} }`;
}
const draw = () => render(<DataTable label="Things" data={ROWS} columns={COLUMNS} getRowId={(r) => r.id} />);
const box = () => document.querySelector('table')!.parentElement as HTMLElement;
const heads = () => document.querySelectorAll('thead th').length;

describe('DataTable: the first drawing', () => {
  it('draws the rows of a phone once, as the list they stay', () => {
    windowOf(375);
    draw();
    expect(heads()).toBeLessThanOrEqual(1);
    expect(mounts).toBe(ROWS.length);
    measure(343);
    expect(heads()).toBeLessThanOrEqual(1);
    expect(mounts).toBe(ROWS.length);
  });

  it('names a width only once the box is measured', () => {
    windowOf(375);
    draw();
    expect(box()).not.toHaveAttribute('data-plan-width');
    measure(343);
    expect(box()).toHaveAttribute('data-plan-width', '343');
  });

  it('starts as a table in a wide window, and follows the box when that is narrow', () => {
    windowOf(1440);
    draw();
    expect(heads()).toBeGreaterThan(1);
    measure(300);
    expect(heads()).toBeLessThanOrEqual(1);
  });

  it('knows a narrow box in a wide window before its observer answers', () => {
    windowOf(1440);
    boxOf('300px');
    draw();
    expect(box()).toHaveAttribute('data-plan-width', '300');
    expect(heads()).toBeLessThanOrEqual(1);
  });

  it('has the new form as soon as its observer has answered: a phone that turns, a panel that opens', () => {
    windowOf(1440);
    boxOf('1100px');
    draw();
    expect(heads()).toBeGreaterThan(1);
    // No act(): it would wait for the drawing. The browser paints right after the observer's answer.
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const was = env.IS_REACT_ACT_ENVIRONMENT;
    env.IS_REACT_ACT_ENVIRONMENT = false;
    try {
      const answer = (w: number) => { boxOf(`${w}px`); for (const o of observers) if (o.el) o.cb([{ target: o.el, contentRect: { width: w } }]); };
      answer(300);
      expect(heads()).toBeLessThanOrEqual(1);
      answer(1100);
      expect(heads()).toBeGreaterThan(1);
    } finally {
      env.IS_REACT_ACT_ENVIRONMENT = was;
    }
  });

  it('knows a wide box the same way, whatever size it is drawn at while its dialog opens', () => {
    windowOf(1440);
    // It keeps the room of a bar, as a table with a height of its own does.
    boxOf('1100px', '--keep-room: 12px;');
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, top: 0, left: 0, right: 220, bottom: 100, width: 220, height: 100, toJSON: () => ({}) });
    draw();
    expect(box()).toHaveAttribute('data-plan-width', '1088');
    expect(heads()).toBeGreaterThan(1);
    measure(1088);
    expect(box(), 'its observer says the same').toHaveAttribute('data-plan-width', '1088');
    expect(heads()).toBeGreaterThan(1);
  });
});
