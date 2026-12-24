// Vitest: DashboardPage's theme props: `lead` draws full width between the notices and
// the grid, outside it (no row fill, no card order); `columns` marks the grid (the CSS caps its tracks and clamps spans:
// dashcolumns.spec.ts) and a change of it runs the row fill again although the grid did not resize; without a header
// the page starts with what follows. Unset, all as before. Layout is jsdom's, so tracks and places are given here.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DashboardPage } from './Layouts';

let place: Record<string, [number, number, number]> = {};
let tracks = '100px 100px 100px';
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
    return { gridTemplateColumns: tracks, columnGap: '0px', direction: 'ltr' } as unknown as CSSStyleDeclaration;
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  place = {};
  tracks = '100px 100px 100px';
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
const grid = (view: ReturnType<typeof render>) => view.container.querySelector<HTMLElement>('[data-flow]')!;

it('lead: drawn between the notices and the grid, in order, and never a grid item', async () => {
  const view = await show(() => (
    <DashboardPage header={{ title: 'Home' }} notice={<p data-n="notice">n</p>} lead={<><p data-n="a">a</p><p data-n="b">b</p></>}>
      <div data-card="c" data-n="card" />
    </DashboardPage>
  ));
  expect([...view.container.querySelectorAll('[data-n]')].map((e) => e.getAttribute('data-n'))).toEqual(['notice', 'a', 'b', 'card']);
  expect(grid(view).querySelector('[data-n="a"]')).toBeNull();
});

it('no lead, no columns: no lead box and no data-columns (as before)', async () => {
  const view = await show(() => <DashboardPage header={{ title: 'Home' }}><div data-card="c" /></DashboardPage>);
  expect(grid(view).hasAttribute('data-columns')).toBe(false);
  expect(grid(view).previousElementSibling?.tagName).not.toBe('DIV');
});

it('no header: no page header is drawn', async () => {
  const view = await show(() => <DashboardPage><div data-card="c" /></DashboardPage>);
  expect(view.container.querySelector('h1')).toBeNull();
  expect(grid(view)).not.toBeNull();
});

it('columns: marked on the grid; a change runs the row fill again (no resize happened)', async () => {
  place = { a: [0, 0, 100], b: [100, 0, 100] };
  let setCols: (n: 2 | 3) => void = () => {};
  function Page() {
    const [cols, set] = useState<2 | 3>(3);
    setCols = set;
    return <DashboardPage header={{ title: 'Home' }} columns={cols}><div data-card="a" /><div data-card="b" /></DashboardPage>;
  }
  const view = await show(() => <Page />);
  expect(grid(view).getAttribute('data-columns')).toBe('3');
  const b = view.container.querySelector<HTMLElement>('[data-card="b"]')!;
  // 3 tracks, two cards: the second widens to the end.
  expect(b.style.gridColumn).toBe('2 / -1');
  // The theme asks for 2 columns: the CSS now draws two tracks, where both cards fill the row.
  tracks = '150px 150px';
  place = { a: [0, 0, 150], b: [150, 0, 150] };
  act(() => frames.splice(0).forEach((f) => f(0)));
  await act(async () => setCols(2));
  expect(grid(view).getAttribute('data-columns')).toBe('2');
  expect(b.style.gridColumn).toBe('');
});
