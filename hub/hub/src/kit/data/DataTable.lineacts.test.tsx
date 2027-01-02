// Vitest: a list row's word button that moves to the second line once the width is known is told on that line (data-line-acts). The style that hides an empty second line goes by it and never looks for a button itself: Firefox kept such a
// line hidden after a fresh page load, with its buttons in it, until the next resize.
// drawn: where the button stands follows from the measured width of a drawn table, and the mark must move with it in the same draw
import { act, cleanup, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createColumnHelper } from '@tanstack/react-table';
import { ListPaneContext } from '../layouts/pane';
import { DataTable } from './DataTable';

vi.mock('../nav', () => ({
  useSearchParam: () => [undefined, () => undefined],
}));

interface Row {
  id: string;
  name: string;
}
const col = createColumnHelper<Row>();
const COLUMNS = [col.accessor('name', { header: 'Name', meta: { pinned: true, list: 'primary', listWraps: true } })];
const ROWS: Row[] = [
  { id: 'plain', name: 'You (Ann)' },
  { id: 'asks', name: 'Trial group 2' },
];
const noop = () => undefined;
const more = { id: 'rename', label: 'Rename', onAction: noop };
const ACTIONS = (r: Row) => (r.id === 'asks' ? [{ id: 'decide', label: 'Decide', inline: true, onAction: noop }, more] : [more]);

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

const width = (w: number) => act(() => {
  for (const o of observers) if (o.el) o.cb([{ target: o.el, contentRect: { width: w } }]);
});
const lines = () => [...document.querySelectorAll<HTMLElement>('[class*="listLine2"]')];
const told = () => lines().map((l) => l.hasAttribute('data-line-acts'));
const decides = (at: ParentNode) => [...at.querySelectorAll('[data-row-actions] button')].filter((b) => b.textContent?.includes('Decide')).length;
/** Of each row: how many "Decide" and how many "…" stand on its second line, and how many in the whole row. */
const stands = () => lines().map((l) => {
  const row = l.closest('tr')!;
  return { line: [decides(l), l.querySelectorAll('[data-row-menu] button').length], row: [decides(row), row.querySelectorAll('[data-row-menu] button').length] };
});
const beside = [{ line: [0, 0], row: [0, 1] }, { line: [0, 0], row: [1, 1] }];

describe('DataTable: a button on a list row\'s second line', () => {
  it('is told on its line as soon as the width moves it there, and no longer when it leaves', () => {
    render(<DataTable label="Chats" data={ROWS} columns={COLUMNS} getRowId={(r) => r.id} presentation="list" actions={ACTIONS} />);
    expect(stands()).toEqual(beside);
    expect(told()).toEqual([false, false]);
    width(526);
    expect(stands()).toEqual([{ line: [0, 0], row: [0, 1] }, { line: [1, 1], row: [1, 1] }]);
    expect(told()).toEqual([false, true]);
    width(900);
    expect(stands()).toEqual(beside);
    expect(told()).toEqual([false, false]);
  });

  it('is told in a rail at every width', () => {
    render(
      <ListPaneContext.Provider value={{ list: true, rail: true }}>
        <DataTable label="Chats" data={ROWS} columns={COLUMNS} getRowId={(r) => r.id} presentation="list" actions={ACTIONS} />
      </ListPaneContext.Provider>,
    );
    for (const w of [300, 900]) {
      width(w);
      expect(stands()).toEqual([{ line: [0, 0], row: [0, 1] }, { line: [1, 0], row: [1, 1] }]);
      expect(told()).toEqual([false, true]);
    }
  });

  it('is never looked for by a style that hides the line', () => {
    const css = readFileSync(join(__dirname, 'DataTable.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const hiding = [...css.matchAll(/([^{}]+)\{[^{}]*display:\s*none[^{}]*\}/g)].map((m) => m[1]!.trim()).filter((sel) => /\.listLine2\S*$/.test(sel.replace(/\([^()]*(?:\([^()]*(?:\([^()]*\)[^()]*)*\)[^()]*)*\)/g, '')));
    expect(hiding).toHaveLength(2);
    for (const sel of hiding) {
      expect(sel).not.toContain('data-row-actions');
      expect(sel).toMatch(/\.listLine2:not\(\[data-line-acts\]/);
    }
  });
});
