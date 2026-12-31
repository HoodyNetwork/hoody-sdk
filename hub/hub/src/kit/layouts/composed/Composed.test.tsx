// <Composed>: a screen drawn from its blocks by the arrangement in force.
// FULL (no provider) draws every block at its catalogue place with the page's own props; a theme's arrangement reorders,
// leaves out, sizes (footprints), sets the variant, columns, detail place and density; a crash in a theme's arrangement
// draws FULL's; a theme switch redraws in place (no remount).
import { createColumnHelper } from '@tanstack/react-table';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Component, type ReactNode, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataTable } from '../../data/DataTable';
import { buildSimple } from '../../theme/v3/documents';
import { canonicalText, readReadyMade, resolve } from '../../theme/v3/read';
import { CURRENT } from '../../theme/v3/catalogue';
import { copyJson, type Json } from '../../theme/v3/walk';
import { openQuestions } from '../faq.testkit';
import { Widget } from '../Layouts';
import { fullArrangements } from './arrangement';
import { Composed, type Blocks } from './Composed';
import { ThemeLayoutContext, usePageThemeView, type ThemeLayout } from './ThemeLayout';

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

async function show(ui: () => ReactNode) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <>{ui()}</> }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(<RouterProvider router={router} />);
    await router.load();
  });
  return view;
}

const card = (id: string, title: string) => ({ node: () => <Widget title={title} size="s"><p data-block={id}>{title}</p></Widget> });
const line = (id: string) => ({ node: () => <p data-block={id}>{id}</p> });
const HOME: Blocks = {
  'home.header': { header: { title: 'Home' } },
  'home.bands': line('home.bands'),
  'home.chooser': line('home.chooser'),
  'home.needs-you': line('home.needs-you'),
  'home.welcome': line('home.welcome'),
  'home.actions': card('home.actions', 'Quick actions'),
  'home.realms': card('home.realms', 'Realms'),
  'home.keys': card('home.keys', 'Shortcuts'),
  'home.faq': { faq: { items: [{ id: 'q1', q: 'What is it?', a: 'A test.' }] } as never },
};
const order = (c: HTMLElement) => [...c.querySelectorAll('[data-block]')].map((e) => e.getAttribute('data-block'));

/** FULL's pages with `edit` applied to home's dashboard screen. */
function homeTheme(edit: (dash: O) => void): O {
  const pages = copyJson(fullArrangements()) as O;
  const dash = (((pages.home as O).views as O).main as O).dashboard as O;
  edit(dash);
  return pages;
}
const themed = (pages: O | null, more: Partial<ThemeLayout> = {}): ThemeLayout => ({ pages, density: 'default', preview: false, ...more });
const homeScreen = () => <Composed page="home" view="main" screen="dashboard" blocks={HOME} dashboard={{ flow: 'ordered', centered: true }} />;

describe('FULL (no provider)', () => {
  it('draws the blocks at their catalogue places: header, notice, lead in order, cards, questions', async () => {
    const v = await show(homeScreen);
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeTruthy();
    expect(order(v.container)).toEqual(['home.bands', 'home.chooser', 'home.needs-you', 'home.welcome', 'home.actions', 'home.realms', 'home.keys']);
    const grid = v.container.querySelector('[data-flow]')!;
    expect(grid.getAttribute('data-flow')).toBe('ordered');
    expect(grid.hasAttribute('data-columns')).toBe(false);
    // The lead blocks are not grid items; the cards are, with no footprint (drawn as the page sizes them).
    expect(grid.querySelector('[data-block="home.chooser"]')).toBeNull();
    expect(grid.querySelectorAll('[data-footprint]')).toHaveLength(0);
    // The questions stand behind the "?" of the head.
    expect(openQuestions(v.container).textContent).toContain('What is it?');
  });

  it('a block the page does not supply is skipped (the catalogue has more than the page draws)', async () => {
    const v = await show(() => <Composed page="home" view="main" screen="dashboard" blocks={{ 'home.actions': HOME['home.actions']! }} />);
    expect(order(v.container)).toEqual(['home.actions']);
    expect(v.container.querySelector('h1')).toBeNull();
  });
});

describe("a theme's arrangement", () => {
  it('reorders, leaves out and sizes the cards, and sets columns and the variant', async () => {
    const pages = homeTheme((d) => {
      d.variant = 'grid';
      d.columns = 2;
      const slots = d.slots as O;
      const cards = slots.cards as O[];
      const pick = (id: string, size: string) => ({ ...cards.find((c) => c.block === id)!, size });
      slots.cards = [pick('home.realms', 'm'), pick('home.actions', 'xs')];
      slots.lead = (slots.lead as O[]).filter((e) => e.block !== 'home.welcome');
    });
    const v = await show(() => <ThemeLayoutContext.Provider value={themed(pages)}>{homeScreen()}</ThemeLayoutContext.Provider>);
    expect(order(v.container)).toEqual(['home.bands', 'home.chooser', 'home.needs-you', 'home.realms', 'home.actions']);
    const grid = v.container.querySelector('[data-flow]')!;
    expect(grid.getAttribute('data-flow')).toBe('dense');
    expect(grid.getAttribute('data-columns')).toBe('2');
    expect([...grid.querySelectorAll('[data-footprint]')].map((e) => e.getAttribute('data-footprint'))).toEqual(['m', 'xs']);
    // variant grid: not centred (the page asked for centred; the theme's variant wins).
    expect(v.container.firstElementChild?.className).not.toMatch(/centered/);
  });

  it('a variant "default" keeps the page props', async () => {
    const v = await show(() => <ThemeLayoutContext.Provider value={themed(homeTheme(() => undefined))}>{homeScreen()}</ThemeLayoutContext.Provider>);
    expect(v.container.querySelector('[data-flow]')!.getAttribute('data-flow')).toBe('ordered');
    expect(v.container.querySelector('[class*="centered"]')).not.toBeNull();
  });

  it('SIMPLE, read and resolved, draws its Home cards only', async () => {
    const r = readReadyMade(canonicalText(buildSimple()));
    if (!r.ok) throw new Error(r.code);
    const served = { pages: new Set(CURRENT.pageIds), destinations: new Set(CURRENT.destinationIds), blocks: new Set(Object.values(CURRENT.blocksByPage).flat().map((b) => b.id)) };
    const res = resolve(r.value, r.value, served, CURRENT, 'desktop', {});
    const blocks: Blocks = { ...HOME, 'home.w-bots-bots': card('home.w-bots-bots', 'Bots') };
    const v = await show(() => (
      <ThemeLayoutContext.Provider value={themed(res.pages, { density: res.density })}>
        <Composed page="home" view="main" screen="dashboard" blocks={blocks} dashboard={{ flow: 'ordered' }} />
      </ThemeLayoutContext.Provider>
    ));
    expect(order(v.container).filter((b) => b!.startsWith('home.w-') ||['home.actions', 'home.realms', 'home.keys'].includes(b!))).toEqual(['home.w-bots-bots']);
    expect(v.container.querySelector('[class*="centered"]')).not.toBeNull();
  });

  it('a theme switch redraws in place: block state survives', async () => {
    function Counter() {
      const [n, setN] = useState(0);
      return <button type="button" onClick={() => setN(n + 1)}>{`count ${n}`}</button>;
    }
    const blocks: Blocks = { ...HOME, 'home.actions': { node: () => <Widget title="Quick actions"><Counter /></Widget> } };
    let setLayout!: (l: ThemeLayout) => void;
    function Host() {
      const [l, set] = useState<ThemeLayout>(themed(null));
      setLayout = set;
      return <ThemeLayoutContext.Provider value={l}><Composed page="home" view="main" screen="dashboard" blocks={blocks} /></ThemeLayoutContext.Provider>;
    }
    await show(() => <Host />);
    await userEvent.click(screen.getByRole('button', { name: 'count 0' }));
    act(() => setLayout(themed(homeTheme((d) => void (d.columns = 3)))));
    expect(screen.getByRole('button', { name: 'count 1' })).toBeTruthy();
    act(() => setLayout(themed(null)));
    expect(screen.getByRole('button', { name: 'count 1' })).toBeTruthy();
  });
});

describe('density (layout.density, the template density, DataTable)', () => {
  type Row = { id: string; name: string };
  const col = createColumnHelper<Row>();
  const table: Blocks = {
    ...HOME,
    'home.actions': { node: () => <DataTable label="Things" data={[{ id: 'a', name: 'alpha' }]} columns={[col.accessor('name', { header: 'Name' })]} getRowId={(r) => r.id} storageKey="composed-density" presentation="table" /> },
  };
  const drawWith = (l: ThemeLayout | null) => show(() => (l ? <ThemeLayoutContext.Provider value={l}><Composed page="home" view="main" screen="dashboard" blocks={table} /></ThemeLayoutContext.Provider> : <Composed page="home" view="main" screen="dashboard" blocks={table} />));
  const drawn = () => document.querySelector('[data-density]')?.getAttribute('data-density');

  it('FULL: the table as today', async () => {
    await drawWith(null);
    expect(drawn()).toBe('normal');
  });
  it("the theme's layout.density is the default", async () => {
    await drawWith(themed(null, { density: 'compact' }));
    expect(drawn()).toBe('compact');
  });
  it("the template's own density beats layout.density", async () => {
    await drawWith(themed(homeTheme((d) => void (d.density = 'normal')), { density: 'compact' }));
    expect(drawn()).toBe('normal');
  });
  it('neither writes anything; a preview writes nothing even on a menu choice', async () => {
    await drawWith(themed(null, { density: 'compact', preview: true }));
    await userEvent.click(screen.getByRole('button', { name: 'View options' }));
    const menu = await screen.findByRole('menu', { name: 'View options' });
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Comfortable' }));
    expect(drawn()).toBe('normal');
    expect(localStorage.getItem('hub.v3.table.composed-density')).toBeNull();
  });
});

describe('the composed boundary', () => {
  class Outer extends Component<{ children: ReactNode }, { error: boolean }> {
    override state = { error: false };
    static getDerivedStateFromError() {
      return { error: true };
    }
    override render() {
      return this.state.error ? <p>page failed</p> : this.props.children;
    }
  }
  it("a crash in a theme's arrangement draws FULL's for the screen", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const blocks: Blocks = {
      ...HOME,
      'home.realms': { node: (at) => { if (at.size !== 'default') throw new Error('no room'); return <p data-block="home.realms">Realms</p>; } },
    };
    const pages = homeTheme((d) => {
      const cards = (d.slots as O).cards as O[];
      for (const c of cards) if (c.block === 'home.realms') c.size = 'xs';
    });
    const v = await show(() => <Outer><ThemeLayoutContext.Provider value={themed(pages)}><Composed page="home" view="main" screen="dashboard" blocks={blocks} /></ThemeLayoutContext.Provider></Outer>);
    expect(screen.queryByText('page failed')).toBeNull();
    expect(order(v.container)).toContain('home.realms');
    expect(v.container.querySelectorAll('[data-footprint]')).toHaveLength(0);
  });
  it("a crash in FULL's goes on to the page's boundary", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const blocks: Blocks = { ...HOME, 'home.realms': { node: () => { throw new Error('broken'); } } };
    await show(() => <Outer><Composed page="home" view="main" screen="dashboard" blocks={blocks} /></Outer>);
    expect(screen.getByText('page failed')).toBeTruthy();
  });
});

describe('list-detail', () => {
  const PROGRAMS: Blocks = {
    'programs.header': { header: { title: 'Programs' } },
    'programs.running-list': line('programs.running-list'),
    'programs.program-footer': line('programs.program-footer'),
  };
  const running = (open: boolean, pages: O | null = null) => (
    <ThemeLayoutContext.Provider value={themed(pages)}>
      <Composed page="programs" view="running" screen="main" blocks={PROGRAMS} listDetail={{ detailOpen: open, selected: open ? 'p1' : undefined }} nests={{ detail: <p data-block="detail">the detail</p> }} />
    </ThemeLayoutContext.Provider>
  );
  it('closed: the list only; open: the nest (the page node: no detail header block handed over) and the pane footer', async () => {
    let v = await show(() => running(false));
    expect(order(v.container)).toEqual(['programs.running-list']);
    cleanup();
    v = await show(() => running(true));
    expect(order(v.container)).toEqual(['programs.running-list', 'detail', 'programs.program-footer']);
    expect(v.container.querySelector('[data-detail-at]')).toBeNull();
  });
  it('detail: replace and variant side reach the ListDetailPage', async () => {
    const pages = copyJson(fullArrangements()) as O;
    const arr = (((pages.programs as O).views as O).running as O).main as O;
    arr.detail = 'replace';
    arr.variant = 'side';
    const v = await show(() => running(true, pages));
    const root = v.container.querySelector('[data-detail-at="replace"]')!;
    expect(root).not.toBeNull();
    expect(root.className).toMatch(/side/);
  });
});

describe('usePageThemeView', () => {
  function View({ page }: { page: string }) {
    return <output>{usePageThemeView(page)}</output>;
  }
  it("the theme's view, else the page's own", () => {
    const pages = copyJson(fullArrangements()) as O;
    (pages.programs as O).view = 'apps';
    render(<ThemeLayoutContext.Provider value={themed(pages)}><View page="programs" /></ThemeLayoutContext.Provider>);
    expect(screen.getByRole('status').textContent).toBe('apps');
    cleanup();
    render(<View page="programs" />);
    expect(screen.getByRole('status').textContent).toBe('running');
    cleanup();
    (pages.programs as O).view = 'nowhere';
    render(<ThemeLayoutContext.Provider value={themed(pages)}><View page="programs" /></ThemeLayoutContext.Provider>);
    expect(screen.getByRole('status').textContent).toBe('running');
  });
});
