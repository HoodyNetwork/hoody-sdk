// <Composed> with the detail and table templates: a list-detail's detail nest drawn from its blocks (header, banner,
// notice, main or tabs, aside, footer, questions), tabs as blocks in the arrangement's order, the `plain` variant (no
// facts rail: the aside under the content), the pane's footer standing in for the detail's own, the nest's density for
// its tables; a table screen from its blocks (header, notice, stats, table, questions). Under FULL each draws what the
// page would draw by hand.
import { createColumnHelper } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataTable } from '../../data/DataTable';
import { copyJson, type Json } from '../../theme/v3/walk';
import { fullArrangements } from './arrangement';
import { Composed, type Blocks } from './Composed';
import { ThemeLayoutContext, type ThemeLayout } from './ThemeLayout';

type O = Record<string, Json>;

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

async function show(ui: () => ReactNode, at = '/') {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <>{ui()}</> }), history: createMemoryHistory({ initialEntries: [at] }) });
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(<RouterProvider router={router} />);
    await router.load();
  });
  return view;
}

const line = (id: string) => ({ node: () => <p data-block={id}>{id}</p> });
const order = (c: HTMLElement) => [...c.querySelectorAll('[data-block]')].map((e) => e.getAttribute('data-block'));
const themed = (pages: O | null, more: Partial<ThemeLayout> = {}): ThemeLayout => ({ pages, density: 'default', preview: false, ...more });
/** FULL's pages with `edit` applied to the arrangement at page/view/screen (and its nest). */
function theme(page: string, view: string, scr: string, edit: (arr: O) => void): O {
  const pages = copyJson(fullArrangements()) as O;
  edit((((pages[page] as O).views as O)[view] as O)[scr] as O);
  return pages;
}
const nest = (arr: O, n = 'detail') => (arr.nested as O)[n] as O;

const PROGRAMS: Blocks = {
  'programs.header': { header: { title: 'Programs' } },
  'programs.running-list': line('programs.running-list'),
  'programs.program-header': { header: { title: 'atlas', context: 'never drawn in a detail' } },
  'programs.program-problem': line('programs.program-problem'),
  'programs.program-wait': line('programs.program-wait'),
  'programs.program-main': line('programs.program-main'),
  'programs.program-actions': line('programs.program-actions'),
};
const running = (blocks: Blocks, pages: O | null = null) => (
  <ThemeLayoutContext.Provider value={themed(pages)}>
    <Composed page="programs" view="running" screen="main" blocks={blocks} listDetail={{ detailOpen: true, selected: 'p1' }} nests={{ detail: <p data-block="own">own</p> }} />
  </ThemeLayoutContext.Provider>
);

describe('the detail nest', () => {
  it('FULL: drawn from its blocks in the pane, in the template order; the header is the pane header', async () => {
    const v = await show(() => running(PROGRAMS));
    expect(order(v.container)).toEqual(['programs.running-list', 'programs.program-wait', 'programs.program-problem', 'programs.program-main', 'programs.program-actions']);
    expect(screen.getByRole('heading', { name: 'atlas' })).toBeTruthy();
    expect(screen.queryByText('never drawn in a detail')).toBeNull();
  });

  it("the pane's footer stands in for the detail's own", async () => {
    const v = await show(() => running({ ...PROGRAMS, 'programs.program-footer': line('programs.program-footer') }));
    expect(order(v.container)).toContain('programs.program-footer');
    expect(order(v.container)).not.toContain('programs.program-actions');
  });

  it("a theme's nest arrangement reorders and leaves out", async () => {
    const pages = theme('programs', 'running', 'main', (arr) => {
      // The two lines move out of the body to the banner and the notice; the detail's own footer is left out.
      const slots = nest(arr).slots as O;
      const main = slots.main as O[];
      slots.banner = main.filter((x) => x.block === 'programs.program-problem');
      slots.notice = main.filter((x) => x.block === 'programs.program-wait');
      slots.main = main.filter((x) => x.block === 'programs.program-main');
      slots.footer = [];
    });
    const v = await show(() => running(PROGRAMS, pages));
    expect(order(v.container)).toEqual(['programs.running-list', 'programs.program-problem', 'programs.program-wait', 'programs.program-main']);
  });

  it('no detail header block handed over: the page draws its detail itself (nests)', async () => {
    const { 'programs.program-header': _h, ...rest } = PROGRAMS;
    const v = await show(() => running(rest));
    expect(order(v.container)).toEqual(['programs.running-list', 'own']);
  });
});

const tab = (id: string, label: string) => ({ tab: { id, label, content: <p data-block={`computers.tab-${id}`}>{label} body</p> } });
const COMPUTERS: Blocks = {
  'computers.header': { header: { title: 'Computers' } },
  'computers.list': line('computers.list'),
  'computers.detail-header': { header: { title: 'boreal-1' } },
  'computers.tab-overview': tab('overview', 'Overview'),
  'computers.tab-connect': tab('connect', 'Connect'),
  'computers.tab-ports': tab('ports', 'Ports'),
  'computers.facts': line('computers.facts'),
};
const item = (pages: O | null, more: Partial<ThemeLayout> = {}, blocks: Blocks = COMPUTERS) => (
  <ThemeLayoutContext.Provider value={themed(pages, more)}>
    <Composed page="computers" view="computers" screen="item" blocks={blocks} listDetail={{ detailOpen: true, selected: 'c1' }} />
  </ThemeLayoutContext.Provider>
);
const tabNames = () => screen.getAllByRole('tab').map((t) => t.textContent);

describe('tabs as blocks', () => {
  it('FULL: the tabs the page hands over, in catalogue order', async () => {
    await show(() => item(null));
    expect(tabNames()).toEqual(['Overview', 'Connect', 'Ports']);
  });
  it("a theme's order, a tab left out", async () => {
    const pages = theme('computers', 'computers', 'item', (arr) => {
      const slots = nest(arr).slots as O;
      const tabs = slots.tabs as O[];
      const by = (b: string) => tabs.find((t) => t.block === b)!;
      slots.tabs = [by('computers.tab-ports'), by('computers.tab-overview')];
    });
    await show(() => item(pages));
    expect(tabNames()).toEqual(['Ports', 'Overview']);
  });
});

describe('the detail variant', () => {
  const withAside = (variant: string) => theme('computers', 'computers', 'item', (arr) => {
    const n = nest(arr);
    n.variant = variant;
    (n.slots as O).aside = [{ block: 'computers.facts', size: 'default', params: 'default' }];
  });
  it('aside: the facts rail', async () => {
    const v = await show(() => item(withAside('aside')));
    expect(v.container.querySelector('aside [data-block="computers.facts"]')).not.toBeNull();
  });
  it('plain: no rail; the aside under the open tab', async () => {
    const v = await show(() => item(withAside('plain')));
    expect(v.container.querySelector('aside')).toBeNull();
    const panel = screen.getByRole('tabpanel');
    expect([...panel.querySelectorAll('[data-block]')].map((e) => e.getAttribute('data-block'))).toEqual(['computers.tab-overview', 'computers.facts']);
  });
});

describe('density in the nest', () => {
  type Row = { id: string; name: string };
  const col = createColumnHelper<Row>();
  const blocks: Blocks = {
    ...COMPUTERS,
    'computers.list': { node: () => <DataTable label="List" data={[{ id: 'a', name: 'alpha' }]} columns={[col.accessor('name', { header: 'Name' })]} getRowId={(r) => r.id} presentation="table" /> },
    'computers.tab-overview': { tab: { id: 'overview', label: 'Overview', content: <DataTable label="Inner" data={[{ id: 'b', name: 'bravo' }]} columns={[col.accessor('name', { header: 'Name' })]} getRowId={(r) => r.id} presentation="table" /> } },
  };
  const densities = () => [...document.querySelectorAll('[data-density]')].map((e) => e.getAttribute('data-density'));
  it("the nest's own density for its tables; the list keeps the screen's", async () => {
    const pages = theme('computers', 'computers', 'item', (arr) => {
      arr.density = 'normal';
      nest(arr).density = 'compact';
    });
    await show(() => item(pages, { density: 'normal' }, blocks));
    expect(densities()).toEqual(['normal', 'compact']);
  });
  it("a nest at 'default' takes the screen's, then the theme's", async () => {
    await show(() => item(theme('computers', 'computers', 'item', (arr) => void (arr.density = 'compact')), {}, blocks));
    expect(densities()).toEqual(['compact', 'compact']);
    cleanup();
    await show(() => item(null, { density: 'compact' }, blocks));
    expect(densities()).toEqual(['compact', 'compact']);
  });
});

describe('the table screen', () => {
  const TABLE: Blocks = {
    'computers.header': { header: { title: 'Computers' } },
    'computers.held': line('computers.held'),
    'computers.stats': line('computers.stats'),
    'computers.table': line('computers.table'),
    'computers.faq': { faq: { items: [{ id: 'q', q: 'Where are they?', a: 'Here.' }] } as never },
  };
  const table = (pages: O | null) => (
    <ThemeLayoutContext.Provider value={themed(pages)}>
      <Composed page="computers" view="computers" screen="table" blocks={TABLE} />
    </ThemeLayoutContext.Provider>
  );
  it('FULL: header, notice, stats, table, questions', async () => {
    const v = await show(() => table(null));
    expect(screen.getByRole('heading', { level: 1, name: 'Computers' })).toBeTruthy();
    expect(order(v.container)).toEqual(['computers.held', 'computers.stats', 'computers.table']);
    // The questions stand behind the "?" of the head.
    await userEvent.click(await screen.findByRole('button', { name: 'Questions' }));
    expect(await screen.findByText('Where are they?')).toBeTruthy();
  });
  it('a theme leaves the stats out', async () => {
    const v = await show(() => table(theme('computers', 'computers', 'table', (arr) => void ((arr.slots as O).stats = []))));
    expect(order(v.container)).toEqual(['computers.held', 'computers.table']);
    expect(v.container.querySelector('[class*="statsWrap"]')).toBeNull();
  });
});
