// The phone bar's count cases (app/conformance/protectedRoots.ts BAR_FIXTURES), rendered with the bar itself: each case
// draws the mark it is there to judge, on the tab it names as current. How many Bots wait stands on the bar of the menu
// with areas (AreasBar), where AI and Bots are one tab with one sign: what waits takes it, else what works.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NavCount, PageManifest } from '@kit/page';
import { BAR_FIXTURES, type BarFixture } from '../app/conformance/protectedRoots';
import { AreasBar } from './AreasStrip';
import { BottomNav } from './BottomNav';
import { ShellDataProvider } from './context';
import { render as renderInHub } from './menu.testkit';
import { PagesProvider } from './pageLinks';

const ask = vi.hoisted(() => ({ waiting: false, running: 0 }));
vi.mock('../ask', () => ({
  useAskWaiting: () => ask.waiting,
  useAskActivityLabel: () => (ask.running ? { activity: { running: ask.running, waiting: 0, by: {}, now: Array.from({ length: ask.running }, (_, i) => `global/s${i}`) }, label: `${ask.running} running` } : { activity: null, label: '' }),
}));

const page = (id: string) => ({ id, path: `/${id}`, title: id, strings: { [id]: id }, status: 'ready' }) as unknown as PageManifest;
const counted = (id: string, count: NavCount) =>
  ({
    ...page(id),
    strings: { [id]: id, l_one: '{{name}}, {{count}} item', l_other: '{{name}}, {{count}} items', t_one: '{{count}} item', t_other: '{{count}} items' },
    navCount: { load: async () => ({ default: () => count }), label: 'l', tip: 't', unread: true },
  }) as unknown as PageManifest;

/** What the bar draws for a case, read from the rendered bar. */
async function drawn(f: BarFixture) {
  ask.waiting = f.askWaiting;
  ask.running = f.aiRunning;
  const pages = [page('home'), page('ai'), page('computers'), page('bots'), counted('mail', { total: f.moreUnread })];
  const path = f.current === 'more' ? '/mail' : `/${f.current}`;
  const Component = () => (
    <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], botsWaiting: f.botsWaiting }}>
      <BottomNav pages={pages} onMore={() => undefined} moreOpen={false} />
    </ShellDataProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: [path] }) });
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(<RouterProvider router={router} />);
    await router.load();
  });
  // The navigation counts load on their own: let them settle.
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  const tab = (id: string) => view.container.querySelector<HTMLElement>(`a[href="/${id}"]`)!;
  const more = view.container.querySelector<HTMLElement>('button[aria-expanded]')!;
  const cls = (el: Element | null, name: string) => !!el && [...el.classList].some((c) => c === name || c.startsWith(`${name}_`) || c.startsWith(`_${name}_`) || c.endsWith(`_${name}`));
  const has = (el: HTMLElement, name: string) => [...el.querySelectorAll('*')].some((x) => cls(x, name));
  const marks = new Set<BarFixture['expects']>();
  if (has(tab('bots'), 'count')) marks.add('bots-count');
  if (has(tab('ai'), 'count')) marks.add('ai-count');
  if (has(tab('ai'), 'dot')) marks.add('ai-dot');
  if (has(more, 'dotCount')) marks.add('more-dot');
  const current = f.current === 'more' ? cls(more, 'current') : cls(tab(f.current), 'current');
  return { marks, current };
}

/** What the tab AI & Bots of the menu with areas draws for a case: its state signs with their numbers, and whether it is current. */
async function drawnAreas(f: Omit<BarFixture, 'id' | 'expects'>) {
  ask.waiting = f.askWaiting;
  ask.running = f.aiRunning;
  const pages = [page('home'), page('ai'), page('computers'), page('bots'), counted('mail', { total: f.moreUnread })];
  const Component = () => (
    <PagesProvider pages={pages}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], botsWaiting: f.botsWaiting }}>
        <AreasBar pages={pages} open={false} onOpen={() => undefined} />
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: [f.current === 'more' ? '/mail' : `/${f.current}`] }) });
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = renderInHub(<RouterProvider router={router} />);
    await router.load();
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  const tab = view.container.querySelector<HTMLElement>('a[data-area="work"]')!;
  return {
    lamps: Array.from(tab.querySelectorAll('[data-state]'), (el) => [el.getAttribute('data-state'), el.textContent]),
    current: tab.getAttribute('aria-current') === 'page',
  };
}

afterEach(() => {
  cleanup();
  ask.waiting = false;
  ask.running = 0;
});

describe('the bottom bar count cases, rendered', () => {
  it('the running count and the waiting dot each have cases of their own, current and at rest, the dot with nothing running', () => {
    const dot = BAR_FIXTURES.filter((f) => f.expects === 'ai-dot');
    expect(BAR_FIXTURES.some((f) => f.expects === 'ai-count' && f.current === 'ai')).toBe(true);
    expect(new Set(dot.map((f) => f.current === 'ai'))).toEqual(new Set([true, false]));
    for (const f of dot) expect(f.aiRunning, f.id).toBe(0);
    expect(new Set(BAR_FIXTURES.filter((f) => f.expects === 'more-dot').map((f) => f.current === 'more'))).toEqual(new Set([true, false]));
  });
  for (const f of BAR_FIXTURES)
    it(`${f.id}: draws ${f.expects} with ${f.current} current`, async () => {
      if (f.expects === 'bots-count') {
        expect(await drawnAreas(f)).toEqual({ lamps: [['needs', String(f.botsWaiting)]], current: true });
        return;
      }
      const { marks, current } = await drawn(f);
      expect([...marks]).toContain(f.expects);
      expect(current).toBe(true);
      if (f.expects === 'ai-dot') expect(marks.has('ai-count')).toBe(false);
      if (f.expects === 'ai-count') expect(marks.has('ai-dot')).toBe(false);
    });
  it('something waits while something runs: one sign, for what waits; the running count stands there only while nothing waits', async () => {
    const both = { current: 'ai', botsWaiting: 0, aiRunning: 1, askWaiting: true, moreUnread: 0 } as const;
    expect((await drawnAreas(both)).lamps).toEqual([['needs', '']]);
    cleanup();
    expect((await drawnAreas({ ...both, askWaiting: false })).lamps).toEqual([['working', '1']]);
  });
});
