// Vitest: DashboardPage fills each incomplete row (useFillRows) in both directions, and a change that arrives while a
// pass is fresh is not dropped. Right to left (Arabic) a row's last item is its leftmost, and the room after it is on
// its left. Layout is jsdom's, so the grid's tracks and each card's place are given here.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DashboardPage } from './Layouts';

/** Where each card sits, by its data-card name: [left, top, width]. */
let place: Record<string, [number, number, number]> = {};
let dir: 'ltr' | 'rtl' = 'ltr';
let frames: FrameRequestCallback[] = [];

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
    if (!(el as HTMLElement).dataset?.flow) return real(el);
    return { gridTemplateColumns: '100px 100px 100px', columnGap: '0px', direction: dir } as unknown as CSSStyleDeclaration;
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  place = {};
  dir = 'ltr';
  frames = [];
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

it('left to right: the row\'s rightmost card widens to the end', async () => {
  place = { a: [0, 0, 100], b: [100, 0, 100] };
  const view = await show(() => <DashboardPage header={{ title: 'Home' }}><div data-card="a" /><div data-card="b" /></DashboardPage>);
  expect(card(view, 'b').style.gridColumn).toBe('2 / -1');
  expect(card(view, 'a').style.gridColumn).toBe('');
});

it('right to left: the row\'s leftmost card (its last) widens to the end; the first is left alone', async () => {
  dir = 'rtl';
  // The row runs from the right edge: a on the right (200..300), b beside it (100..200), the hole on the left.
  place = { a: [200, 0, 100], b: [100, 0, 100] };
  const view = await show(() => <DashboardPage header={{ title: 'Home' }}><div data-card="a" /><div data-card="b" /></DashboardPage>);
  expect(card(view, 'b').style.gridColumn).toBe('2 / -1');
  expect(card(view, 'a').style.gridColumn).toBe('');
});

it('a card added in the frame of the last pass is filled on the next frame', async () => {
  place = { a: [0, 0, 100], b: [100, 0, 100], c: [200, 0, 100], d: [0, 100, 100] };
  let add: () => void = () => {};
  function Page() {
    const [more, setMore] = useState(false);
    add = () => setMore(true);
    return (
      <DashboardPage header={{ title: 'Home' }}>
        <div data-card="a" />
        <div data-card="b" />
        <div data-card="c" />
        {more && <div data-card="d" />}
      </DashboardPage>
    );
  }
  const view = await show(() => <Page />);
  // A full row: nothing to fill.
  expect(card(view, 'c').style.gridColumn).toBe('');
  // The fourth card starts a row of its own before the first pass's frame has run.
  await act(async () => {
    add();
    await Promise.resolve();
  });
  await nextFrame();
  expect(card(view, 'd').style.gridColumn).toBe('1 / -1');
});
