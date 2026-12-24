// FULL's density "default" draws the tables exactly as without a theme (the same markup, the same storage, for every
// stored start), and a person's own density choice survives any theme density.
import { createColumnHelper } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataTable } from '../../data/DataTable';
import { blockIds, CURRENT } from '../../theme/v3/catalogue';
import { buildFull } from '../../theme/v3/documents';
import { normalize, resolve } from '../../theme/v3/read';
import type { Json } from '../../theme/v3/walk';
import { Widget } from '../Layouts';
import { Composed, type Blocks } from './Composed';
import { ThemeLayoutContext, type ThemeLayout } from './ThemeLayout';

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const KEY = 'hub.v3.table.full-density';
const SERVED = { pages: new Set(CURRENT.pageIds), destinations: new Set(CURRENT.destinationIds), blocks: blockIds(CURRENT) };
const layoutOf = (doc: Json): ThemeLayout => {
  const r = resolve(normalize(doc, 2), normalize(buildFull(), 2), SERVED, CURRENT, 'desktop', {});
  return { pages: r.pages, asFull: r.asFull, density: r.density, preview: false };
};

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
    unobserve() {}
  });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function show(ui: ReactNode) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <>{ui}</> }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(<RouterProvider router={router} />);
    await router.load();
  });
  return view;
}

type Row = { id: string; name: string };
const col = createColumnHelper<Row>();
const blocks = (density?: 'normal' | 'compact'): Blocks => ({
  'home.header': { header: { title: 'Home' } },
  'home.actions': {
    node: () => (
      <Widget title="Things" size="s">
        <DataTable label="Things" data={[{ id: 'a', name: 'alpha' }]} columns={[col.accessor('name', { header: 'Name' })]} getRowId={(r) => r.id} storageKey="full-density" presentation="table" density={density} />
      </Widget>
    ),
  },
});
const page = (layout: ThemeLayout | null, density?: 'normal' | 'compact') => {
  const c = <Composed page="home" view="main" screen="dashboard" blocks={blocks(density)} />;
  return layout ? <ThemeLayoutContext.Provider value={layout}>{c}</ThemeLayoutContext.Provider> : c;
};
const drawn = () => document.querySelector('[data-density]')?.getAttribute('data-density');

const STARTS: [string, string | null][] = [
  ['nothing stored', null],
  ['an unmarked compact (written before the mark existed)', JSON.stringify({ density: 'compact' })],
  ['an unmarked normal', JSON.stringify({ density: 'normal' })],
  ['a chosen compact', JSON.stringify({ density: 'compact', chosen: { density: true } })],
];

describe("FULL's density is the Hub without a theme", () => {
  it('FULL says density "default" globally and on every template', () => {
    const full = buildFull() as O;
    expect(full.layout.density).toBe('default');
    expect(JSON.stringify(full.layout.pages)).not.toMatch(/"density":"(normal|compact)"/);
  });
  for (const [name, stored] of STARTS)
    for (const density of [undefined, 'normal', 'compact'] as const)
      it(`${name}, page density ${density ?? 'none'}: the same markup and the same storage`, async () => {
        const run = async (layout: ThemeLayout | null) => {
          localStorage.clear();
          if (stored) localStorage.setItem(KEY, stored);
          const v = await show(page(layout, density));
          // react-aria's generated ids count up over the whole run; everything else must match byte for byte.
          const html = v.container.innerHTML.replace(/react-aria-_r_[0-9a-z]+_/g, 'react-aria-id');
          const out = { html, density: drawn(), saved: localStorage.getItem(KEY) };
          cleanup();
          return out;
        };
        const without = await run(null);
        const full = await run(layoutOf(buildFull()));
        expect(full).toEqual(without);
        expect(without.saved).toBe(stored);
      });
});

describe("a person's compact choice survives", () => {
  const themed = (edit: (d: O) => void) => {
    const d = JSON.parse(JSON.stringify(buildFull())) as O;
    edit(d);
    return layoutOf(d);
  };
  for (const [name, layout] of [
    ['FULL', () => layoutOf(buildFull())],
    ['a theme density normal', () => themed((d) => void (d.layout.density = 'normal'))],
    ['a template density normal', () => themed((d) => void (d.layout.pages.home.views.main.dashboard.density = 'normal'))],
  ] as const)
    it(`under ${name}`, async () => {
      localStorage.setItem(KEY, JSON.stringify({ density: 'compact', chosen: { density: true } }));
      await show(page(layout(), 'normal'));
      expect(drawn()).toBe('compact');
      expect(localStorage.getItem(KEY)).toBe(JSON.stringify({ density: 'compact', chosen: { density: true } }));
    });
  it('an unmarked compact gives way to a theme density (it was a mount write, not a choice), and nothing is written', async () => {
    localStorage.setItem(KEY, JSON.stringify({ density: 'compact' }));
    await show(page(themed((d) => void (d.layout.density = 'normal'))));
    expect(drawn()).toBe('normal');
    expect(localStorage.getItem(KEY)).toBe(JSON.stringify({ density: 'compact' }));
  });
});
