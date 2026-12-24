// Vitest: DashboardPage's row fill (useFillRows) in footprint mode (a card carries data-footprint, footprint.ts) reads
// the rows through a display: contents group (Home's cards, under the group that holds their keyboard handler): a hole
// after an m is filled, and a card added inside the group is filled on the next pass. Without a footprint nothing
// changes: the group is neither walked nor filled, exactly as before (the default Home, every other dashboard).
// Layout is jsdom's, so the grid's tracks and each card's place are given here (as Dashboard.fillrows).
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DashboardPage } from './Layouts';

let place: Record<string, [number, number, number]> = {};
let frames: FrameRequestCallback[] = [];
/** Every element getComputedStyle was asked about (a group walk asks about the group's children). */
let asked: Element[] = [];

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
  });
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  const of = (el: HTMLElement) => place[el.dataset.card ?? ''];
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) { return of(this)?.[0] ?? 0; });
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) { return of(this)?.[1] ?? 0; });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return of(this)?.[2] ?? 0; });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.dataset.flow ? 300 : 0; });
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element) => {
    asked.push(el);
    const h = el as HTMLElement;
    if (h.dataset?.group) return { display: 'contents' } as unknown as CSSStyleDeclaration;
    if (!h.dataset?.flow) return real(el);
    return { gridTemplateColumns: '100px 100px 100px', columnGap: '0px', direction: 'ltr' } as unknown as CSSStyleDeclaration;
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  place = {};
  frames = [];
  asked = [];
});

async function show(ui: () => ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component: ui }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(<RouterProvider router={router} />);
    await router.load();
  });
  return view;
}
const card = (view: ReturnType<typeof render>, name: string) => view.container.querySelector<HTMLElement>(`[data-card="${name}"]`)!;
const nextFrame = () => act(() => { const due = frames; frames = []; due.forEach((f) => f(0)); });

it('footprint mode: a card in a display: contents group is filled to the row end; the group itself never is', async () => {
  // An m (two tracks) with nothing beside it, then two s: both short rows are filled.
  place = { a: [0, 0, 200], b: [0, 100, 100], c: [100, 100, 100] };
  const view = await show(() => (
    <DashboardPage header={{ title: 'Home' }}>
      <div data-group="1"><div data-card="a" data-footprint="m" /><div data-card="b" data-footprint="s" /><div data-card="c" data-footprint="s" /></div>
    </DashboardPage>
  ));
  expect(card(view, 'a').style.gridColumn).toBe('1 / -1');
  expect(card(view, 'c').style.gridColumn).toBe('2 / -1');
  expect(card(view, 'b').style.gridColumn).toBe('');
  expect(view.container.querySelector<HTMLElement>('[data-group]')!.style.gridColumn).toBe('');
});

it('footprint mode: a card added inside the group is filled on the next pass', async () => {
  place = { a: [0, 0, 100], b: [100, 0, 100], c: [200, 0, 100], d: [0, 100, 100] };
  let add: () => void = () => {};
  function Page() {
    const [more, setMore] = useState(false);
    add = () => setMore(true);
    return (
      <DashboardPage header={{ title: 'Home' }}>
        <div data-group="1">
          <div data-card="a" data-footprint="s" />
          <div data-card="b" data-footprint="s" />
          <div data-card="c" data-footprint="s" />
          {more && <div data-card="d" data-footprint="s" />}
        </div>
      </DashboardPage>
    );
  }
  const view = await show(() => <Page />);
  expect(card(view, 'c').style.gridColumn).toBe('');
  await act(async () => {
    add();
    await Promise.resolve();
  });
  await nextFrame();
  await nextFrame();
  expect(card(view, 'd').style.gridColumn).toBe('1 / -1');
});

it('no footprint (the default Home): the group is neither walked nor filled, as before', async () => {
  place = { a: [0, 0, 200], b: [0, 100, 100], c: [100, 100, 100] };
  const view = await show(() => (
    <DashboardPage header={{ title: 'Home' }}>
      <div data-group="1"><div data-card="a" /><div data-card="b" /><div data-card="c" /></div>
    </DashboardPage>
  ));
  for (const name of ['a', 'b', 'c']) {
    expect(card(view, name).style.gridColumn, name).toBe('');
    expect(card(view, name).dataset.hubFill, name).toBeUndefined();
  }
  // Nothing inside the group was looked at (no walk): only the grid's own children count, as before.
  const group = view.container.querySelector('[data-group]')!;
  expect(asked.filter((el) => group.contains(el) && el !== group)).toEqual([]);
});
