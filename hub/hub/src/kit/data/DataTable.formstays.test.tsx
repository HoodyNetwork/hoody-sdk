// Vitest: a table that picks its form by its width (auto, with rail rows as its list) keeps the form it picked. The table
// keeps room for its scroll bar and the rail list keeps none: measured with that difference, some widths have room for a
// table only while the list is drawn, and the two forms change places without end (Web addresses at 1024 px, 31 Dec 2026).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createColumnHelper } from '@tanstack/react-table';
import { DataTable } from './DataTable';

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

interface Row {
  id: string;
  name: string;
  state: string;
  note: string;
}
const col = createColumnHelper<Row>();
const COLUMNS = [
  col.accessor('name', { header: 'Name', meta: { pinned: true, list: 'primary' } }),
  col.accessor('state', { header: 'State', meta: { width: '160px', list: 'status' } }),
  col.accessor('note', { header: 'Note', meta: { width: '400px', priority: 1 } }),
];
const ROWS: Row[] = [{ id: 'a', name: 'Alpha', state: 'ok', note: 'first' }];
const BAR = 7;

const watching = new Set<() => void>();
let boxWidth = 0;
const real = window.getComputedStyle.bind(window);

beforeEach(() => {
  watching.clear();
  vi.stubGlobal('ResizeObserver', class {
    private run: () => void;
    constructor(cb: (entries: { target: Element | undefined; contentRect: { width: number } }[]) => void) {
      this.run = () => cb([{ target: this.el, contentRect: { width: boxWidth } }]);
    }
    private el: Element | undefined;
    observe(el: Element) {
      this.el = el;
      watching.add(this.run);
    }
    unobserve() {}
    disconnect() {
      watching.delete(this.run);
    }
  });
  // The rules of DataTable.module.css for the two rooms, as a browser answers them.
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
    if (!(el instanceof HTMLElement) || !el.hasAttribute('data-scroll-box')) return real(el, pseudo);
    const wrap = el.parentElement!;
    const rooms: Record<string, string> = {
      '--keep-room': wrap.hasAttribute('data-rail') ? '0px' : `${BAR}px`,
      '--plan-room': wrap.hasAttribute('data-form-auto') ? `${BAR}px` : '0px',
    };
    return { width: `${boxWidth}px`, getPropertyValue: (v: string) => rooms[v] ?? '' } as unknown as CSSStyleDeclaration;
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const measure = () => act(() => { for (const run of [...watching]) run(); });
const form = () => (document.querySelectorAll('thead th').length > 1 ? 'table' : 'list');

it('keeps its form when the same box is measured again, at every width', () => {
  render(<DataTable label="Things" data={ROWS} columns={COLUMNS} getRowId={(r) => r.id} fill railLayout={{ standalone: true }} />);
  const seen = new Set<string>();
  const turns: number[] = [];
  for (boxWidth = 600; boxWidth <= 1000; boxWidth++) {
    measure();
    const first = form();
    seen.add(first);
    for (let i = 0; i < 3; i++) {
      measure();
      if (form() !== first) turns.push(boxWidth);
    }
  }
  expect([...seen].sort()).toEqual(['list', 'table']);
  expect(turns).toEqual([]);
});

it('the list asks for the room of the table in the style sheet', () => {
  const css = readFileSync(join(import.meta.dirname, 'DataTable.module.css'), 'utf8');
  expect(css).toMatch(/\.wrap\[data-form-auto\]\[data-fill\] > \.scroll \{\s*--plan-room: var\(--table-room, var\(--bar-room\)\);/);
});
