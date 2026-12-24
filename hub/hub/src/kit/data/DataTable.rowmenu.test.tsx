// Every data row uses a frameless menu button at the density's target size.
import { createColumnHelper } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { ListPaneContext } from '../layouts/pane';
import { DataTable } from './DataTable';

interface Row {
  id: string;
  name: string;
  state: string;
}
const col = createColumnHelper<Row>();
const COLUMNS = [col.accessor('name', { header: 'Name', meta: { pinned: true } }), col.accessor('state', { header: 'State' })];
const DATA: Row[] = [
  { id: 'a', name: 'atlas', state: 'up' },
  { id: 'b', name: 'borealis', state: 'down' },
];
const noop = () => undefined;
const ACTIONS = () => [
  { id: 'rename', label: 'Rename', onAction: noop },
  { id: 'delete', label: 'Delete', tone: 'danger' as const, onAction: noop },
];

async function mount(el: ReactNode) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => el }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}
const classesOf = (b: HTMLElement) => b.className.split(/\s+/);
const has = (b: HTMLElement, name: string) => classesOf(b).some((c) => c === name || c.startsWith(`${name}_`) || c.startsWith(`_${name}_`));

describe('DataTable: the row "…" look', () => {
  afterEach(cleanup);

  it('list rows beside a detail: the plain ghost dots (no plate, no three-dot plate class), one per row', async () => {
    await mount(
      <ListPaneContext.Provider value={{ list: true, presentation: 'list' }}>
        <DataTable label="Keys" columns={COLUMNS} data={DATA} getRowId={(r) => r.id} actions={ACTIONS} />
      </ListPaneContext.Provider>,
    );
    const dots = screen.getAllByRole('button', { name: 'Row actions' });
    expect(dots).toHaveLength(DATA.length);
    for (const b of dots) {
      expect(has(b, 'ghost'), b.className).toBe(true);
      expect(has(b, 'secondary'), b.className).toBe(false);
      expect(has(b, 'more'), b.className).toBe(false);
      expect(b.getAttribute('aria-haspopup')).toBe('true');
    }
  });

  it('rail list rows: the plain ghost dots too', async () => {
    await mount(
      <ListPaneContext.Provider value={{ list: true, rail: true }}>
        <DataTable label="Keys" presentation="list" columns={COLUMNS} data={DATA} getRowId={(r) => r.id} actions={ACTIONS} />
      </ListPaneContext.Provider>,
    );
    const dots = screen.getAllByRole('button', { name: 'Row actions' });
    expect(dots).toHaveLength(DATA.length);
    for (const b of dots) expect(has(b, 'more'), b.className).toBe(false);
  });

  it('a whole-page list uses the same menu target as a rail', async () => {
    await mount(<DataTable label="Keys" presentation="list" columns={COLUMNS} data={DATA} getRowId={(r) => r.id} actions={ACTIONS} />);
    const dots = screen.getAllByRole('button', { name: 'Row actions' });
    expect(dots).toHaveLength(DATA.length);
    for (const b of dots) {
      expect(has(b, 'ghost'), b.className).toBe(true);
      expect(has(b, 'secondary'), b.className).toBe(false);
      expect(has(b, 'more'), b.className).toBe(false);
      expect(b.getAttribute('aria-haspopup')).toBe('true');
    }
  });

  it('centres a list menu beside both lines and reserves no menu column on a row without actions', async () => {
    await mount(<DataTable label="Keys" presentation="list" columns={COLUMNS} data={DATA} getRowId={(r) => r.id} actions={(r) => (r.id === 'a' ? [] : ACTIONS())} />);
    const menu = screen.getByRole('button', { name: 'Row actions' });
    const grid = menu.closest('[class*="listGridRows"]');
    expect(grid).toContainElement(screen.getByText('borealis'));
    expect(menu.closest('[class*="rowActionsWrap"]')?.parentElement).toBe(grid);
    expect(menu.closest('[class*="listLine2"]')).toBeNull();
    expect(screen.getByText('atlas').closest('tr')?.querySelector('[class*="rowActionsWrap"]')).toBeNull();
  });

  it('menuRoom: a list row without a menu keeps its place free, after its word button, while another row has one', async () => {
    const word = { id: 'open', label: 'Open', inline: true, onAction: noop };
    const room = (name: string) => screen.getByText(name).closest('tr')!.querySelector('[data-menu-room]');
    await mount(<DataTable label="Keys" presentation="list" menuRoom columns={COLUMNS} data={DATA} getRowId={(r) => r.id} actions={(r) => (r.id === 'a' ? [word] : [word, ...ACTIONS()])} />);
    expect(room('atlas')).toHaveAttribute('aria-hidden', 'true');
    expect(room('atlas')?.previousElementSibling).toContainElement(screen.getAllByRole('button', { name: 'Open' })[0]!);
    expect(room('borealis')).toBeNull();
    cleanup();
    await mount(<DataTable label="Keys" presentation="list" menuRoom columns={COLUMNS} data={DATA} getRowId={(r) => r.id} actions={() => [word]} />);
    expect(room('atlas')).toBeNull();
  });

  it('onPoint: a list row keeps the place of its word, which only the pointer or the keyboard focus shows; the menu still lists it', async () => {
    const quick = () => ACTIONS().map((a) => (a.id === 'rename' ? { ...a, onPoint: true } : a));
    await mount(<DataTable label="Keys" presentation="list" columns={COLUMNS} data={DATA} getRowId={(r) => r.id} actions={quick} />);
    const words = document.querySelectorAll<HTMLElement>('[data-point-word]');
    expect(words).toHaveLength(DATA.length);
    for (const w of words) {
      expect(w).toHaveAttribute('aria-hidden', 'true');
      expect(w.querySelector('button')).toHaveAttribute('tabindex', '-1');
      expect(w).toHaveTextContent('Rename');
    }
    await act(async () => { screen.getAllByRole('button', { name: 'Row actions' })[0]!.click(); });
    expect(await screen.findByRole('menuitem', { name: /Rename/ })).toBeInTheDocument();
    cleanup();
    await mount(<DataTable label="Keys" presentation="table" columns={COLUMNS} data={DATA} getRowId={(r) => r.id} actions={quick} />);
    expect(document.querySelector('[data-point-word]')).toBeNull();

    const css = readFileSync(join(__dirname, 'DataTable.module.css'), 'utf8');
    expect(css).toMatch(/\.rowActionsWrap > \.pointWord \{\s*visibility: hidden;/);
    expect(css).toMatch(/\.tr:hover \.pointWord/);
    expect(css).toMatch(/\.tr:focus-visible \.pointWord/);
    expect(css).toMatch(/\(pointer: coarse\), \(hover: none\) \{\s*\.tr \.pointWord,\s*\.rowActionsWrap > \.pointWord\[data-point-word\] \{\s*display: none;/);
    // An action that is off: its rule stands after the ones that show the word, and outweighs them.
    expect(css.indexOf(".tr .pointWord:has(button:is(:disabled, [aria-disabled='true'])) {\n  visibility: hidden;")).toBeGreaterThan(css.indexOf('.tr:has(:focus-visible) .pointWord {'));
  });

  it('table rows keep a frameless menu at both densities', async () => {
    await mount(<DataTable label="Keys" presentation="table" columns={COLUMNS} data={DATA} getRowId={(r) => r.id} actions={ACTIONS} />);
    const dots = screen.getAllByRole('button', { name: 'Row actions' });
    expect(dots.length).toBeGreaterThan(0);
    for (const b of dots) {
      expect(has(b, 'ghost'), b.className).toBe(true);
      expect(has(b, 'secondary'), b.className).toBe(false);
      expect(has(b, 'more'), b.className).toBe(false);
      expect(b.getAttribute('aria-haspopup')).toBe('true');
    }
  });

  it('no table CSS paints a box back on a list row\'s ⋯ (rail at rest, selection, hover)', () => {
    const css = readFileSync(join(__dirname, 'DataTable.module.css'), 'utf8');
    const rules = css.split('}').filter((r) => /\.rowMore/.test(r));
    expect(rules.filter((r) => /--plate|border|background|box-shadow/.test(r))).toEqual([]);
  });

  it('a ghost icon button is never under --icon-hit (44 px on a coarse pointer)', () => {
    const css = readFileSync(join(__dirname, '../controls/Button.module.css'), 'utf8');
    expect(css).toMatch(/\.iconOnly\s*\{[^}]*inline-size:\s*max\(var\(--plate-h\),\s*var\(--icon-hit\)\)[^}]*block-size:\s*max\(var\(--plate-h\),\s*var\(--icon-hit\)\)/);
  });
});
