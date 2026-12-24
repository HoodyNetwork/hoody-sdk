// Vitest: DashboardPage's row fill (useFillRows) leaving footprint mode on one mount. A fill set inside a display:
// contents group while a card had a footprint is cleared once no card has one (the default Home's cards are never left
// widened), and a footprint added or dropped as an attribute alone (no child added or removed) also calls for a pass.
// Layout is jsdom's, so the grid's tracks and each card's place are given here (as Dashboard.fillrows.footprint).
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DashboardPage } from './Layouts';

let place: Record<string, [number, number, number]> = {};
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
/** Let the observers' callbacks run, then two frames (a pass during a fresh one is run on the next). */
const settle = async () => {
  await act(async () => { await Promise.resolve(); });
  await nextFrame();
  await nextFrame();
};

it('leaving footprint mode clears a fill set inside the group', async () => {
  place = { a: [0, 0, 200], b: [0, 100, 100], c: [100, 100, 100] };
  let off: () => void = () => {};
  function Page() {
    const [fp, setFp] = useState(true);
    off = () => setFp(false);
    return (
      <DashboardPage header={{ title: 'Home' }}>
        <div data-group="1">
          <div data-card="a" data-footprint={fp ? 'm' : undefined} />
          <div data-card="b" />
          {!fp && <div data-card="c" />}
        </div>
      </DashboardPage>
    );
  }
  const view = await show(() => <Page />);
  expect(card(view, 'b').style.gridColumn).toBe('1 / -1');
  await act(async () => { off(); await Promise.resolve(); });
  await settle();
  expect(view.container.querySelector('[data-footprint]')).toBeNull();
  // Default mode now: b has c beside it and keeps no fill from the footprint pass.
  for (const name of ['a', 'b', 'c']) {
    expect(card(view, name).style.gridColumn, name).toBe('');
    expect(card(view, name).dataset.hubFill, name).toBeUndefined();
  }
});

it('a footprint set or dropped as an attribute alone calls for a pass', async () => {
  // One s card in the group; footprint mode reads through the group and fills the row's hole after it.
  place = { a: [0, 0, 100] };
  let set: (on: boolean) => void = () => {};
  function Page() {
    const [fp, setFp] = useState(false);
    set = setFp;
    return (
      <DashboardPage header={{ title: 'Home' }}>
        <div data-group="1"><div data-card="a" data-footprint={fp ? 's' : undefined} /></div>
      </DashboardPage>
    );
  }
  const view = await show(() => <Page />);
  expect(card(view, 'a').style.gridColumn).toBe('');
  await act(async () => { set(true); await Promise.resolve(); });
  await settle();
  expect(card(view, 'a').style.gridColumn).toBe('1 / -1');
  await act(async () => { set(false); await Promise.resolve(); });
  await settle();
  expect(card(view, 'a').style.gridColumn).toBe('');
  expect(card(view, 'a').dataset.hubFill).toBeUndefined();
});
