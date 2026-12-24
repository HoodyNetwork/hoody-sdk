// <Composed arrangement>: a page's own arrangement in place of the theme's (Home: the theme's with the person's
// Customize order and visibility on it). It is checked against the catalogue: a block that is not the page's, or out
// of its place, is not drawn, even when the page supplies it; a family instance (`home.url-widget:<id>`, per-item
// blocks) is the page's where its anchor may sit. A card whose size comes or goes is redrawn in place (no remount).
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render } from '@testing-library/react';
import { type ReactNode, useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BLOCK_FAMILIES, CURRENT, pageBlockOf } from '../../theme/v3/catalogue';
import { copyJson, type Json } from '../../theme/v3/walk';
import { Widget } from '../Layouts';
import { asTemplateArr, checkedArrangement, fullArrangements, type GivenArr, type TemplateArr } from './arrangement';
import { Composed, type Blocks } from './Composed';
import { ThemeLayoutContext } from './ThemeLayout';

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
  vi.unstubAllGlobals();
});

async function show(ui: () => ReactNode) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <>{ui()}</> }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(<RouterProvider router={router} />);
    await router.load();
  });
  return { view };
}

const mounts: string[] = [];
function Card({ id }: { id: string }) {
  useEffect(() => {
    mounts.push(id);
  }, [id]);
  return (
    <Widget title={id} size="s">
      <p data-block={id}>{id}</p>
    </Widget>
  );
}
const card = (id: string) => ({ node: () => <Card id={id} /> });
const W1 = 'home.url-widget:abcd1234';
const W2 = 'home.url-widget:zz99yy88';
const BLOCKS: Blocks = {
  'home.header': { header: { title: 'Home' } },
  'home.actions': card('home.actions'),
  'home.realms': card('home.realms'),
  [W1]: card(W1),
  [W2]: card(W2),
  // supplied by the page but in no catalogue and no family: never drawn
  'home.made-up': card('home.made-up'),
  'home.url-widget:NOT-AN-ID': card('home.url-widget:NOT-AN-ID'),
};
const order = (c: HTMLElement) => [...c.querySelectorAll('[data-block]')].map((e) => e.getAttribute('data-block'));
const fullDash = (): TemplateArr => asTemplateArr((((fullArrangements().home as O).views as O).main as O).dashboard)!;
const withCards = (cards: { block: string; size?: string }[]): GivenArr => ({
  ...fullDash(),
  slots: { ...fullDash().slots, cards: cards.map((c) => ({ block: c.block, size: (c.size ?? 'default') as never, params: 'default' })) },
});
const screenOf = (arr: GivenArr | null | undefined) => () => <Composed page="home" view="main" screen="dashboard" blocks={BLOCKS} arrangement={arr} />;

describe('the family', () => {
  it('an instance takes its anchor\'s place; an unknown id outside any family, a bad item and a foreign page are refused', () => {
    const anchor = pageBlockOf(CURRENT, 'home.url-widgets')!;
    const inst = pageBlockOf(CURRENT, W1)!;
    expect({ ...inst, id: anchor.id }).toEqual({ ...anchor, required: false });
    expect(pageBlockOf(CURRENT, 'home.made-up')).toBeUndefined();
    expect(pageBlockOf(CURRENT, 'home.url-widget:NOT-AN-ID')).toBeUndefined();
    expect(pageBlockOf(CURRENT, 'home.url-widget:')).toBeUndefined();
    expect(pageBlockOf(CURRENT, 'home.url-widget:abcd12345')).toBeUndefined();
    expect(pageBlockOf(CURRENT, 'programs.url-widget:abcd1234')).toBeUndefined();
  });
  it("Home's widget ids are what the family accepts (pages/home/widgets/model.ts newId)", async () => {
    const { newId } = await import('../../../pages/home/widgets/model');
    const fam = BLOCK_FAMILIES.find((f) => f.anchor === 'home.url-widgets')!;
    for (let i = 0; i < 50; i++) expect(fam.item.test(newId([]))).toBe(true);
  });
  it('checkedArrangement drops the unknown, the out-of-place and the duplicate; an unsized size reads "default"', () => {
    const given = withCards([{ block: 'home.actions' }, { block: 'home.made-up' }, { block: W1, size: 'm' }, { block: 'home.actions' }, { block: 'home.header' }]);
    const got = checkedArrangement('home', 'main/dashboard', { ...given, slots: { ...given.slots, lead: [{ block: W2, size: 'default', params: 'default' }] } });
    expect(got.slots.cards!.map((e) => e.block)).toEqual(['home.actions', W1]);
    expect(got.slots.cards![1]!.size).toBe('m');
    // the widget's anchor sits only in `cards`
    expect(got.slots.lead).toEqual([]);
    expect(checkedArrangement('programs', 'main/dashboard', given).slots.cards).toEqual([]);
  });
});

describe('<Composed arrangement>', () => {
  it('draws the given order; a block the catalogue does not know is not drawn even when the page supplies it', async () => {
    const { view } = await show(screenOf(withCards([{ block: W2 }, { block: 'home.made-up' }, { block: 'home.realms' }, { block: 'home.url-widget:NOT-AN-ID' }, { block: W1 }])));
    expect(order(view.container)).toEqual([W2, 'home.realms', W1]);
  });
  it('null draws FULL\'s; absent reads the theme in force (FULL without one)', async () => {
    const pages = copyJson(fullArrangements()) as O;
    ((((pages.home as O).views as O).main as O).dashboard as O).slots = { ...((((pages.home as O).views as O).main as O).dashboard as O).slots as O, cards: [{ block: 'home.realms', size: 'default', params: 'default' }] };
    const layout = { pages, density: 'default', preview: false };
    const at = (arr: GivenArr | null | undefined) => () => (
      <ThemeLayoutContext.Provider value={layout}>
        <Composed page="home" view="main" screen="dashboard" blocks={BLOCKS} arrangement={arr} />
      </ThemeLayoutContext.Provider>
    );
    const absent = await show(at(undefined));
    expect(order(absent.view.container)).toEqual(['home.realms']);
    cleanup();
    const nul = await show(at(null));
    expect(order(nul.view.container)).toEqual(['home.actions', 'home.realms']);
  });
  it('a size that comes and goes redraws the card in place: no remount', async () => {
    mounts.length = 0;
    let set!: (a: GivenArr) => void;
    function Harness() {
      const [arr, setArr] = useState<GivenArr>(withCards([{ block: 'home.actions' }, { block: W1 }]));
      set = setArr;
      return <Composed page="home" view="main" screen="dashboard" blocks={BLOCKS} arrangement={arr} />;
    }
    const { view } = await show(() => <Harness />);
    expect(mounts.sort()).toEqual(['home.actions', W1].sort());
    await act(async () => set(withCards([{ block: 'home.actions', size: 'm' }, { block: W1 }])));
    expect(view.container.querySelector('[data-block="home.actions"]')!.closest('[data-footprint]')?.getAttribute('data-footprint')).toBe('m');
    await act(async () => set(withCards([{ block: 'home.actions' }, { block: W1 }])));
    expect(view.container.querySelector('[data-block="home.actions"]')!.closest('[data-footprint]')).toBeNull();
    expect(mounts.sort()).toEqual(['home.actions', W1].sort());
  });
});
