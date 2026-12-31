// The web shell reads each page's menu count once: the sidebar and the phone bar's More show the same totals,
// from one set of count readers (NavTotalsProvider), at a desktop width and on a phone alike. A reader's own observers
// are registered once: Support's re-read on window focus (support/data.ts useCountPages) runs once per focus, never once
// per menu.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useEffect, type ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hostEnv } from '@core';
import { definePage, type NavCount, type PageManifest } from '@kit/page';
import '../app/fixtures'; // the shell reads the sample data
import { buildRouter } from '../app/router';
import strings from './strings.en.json';

vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useOpenGates: () => new Set<string>(),
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

function setViewport(w: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: w });
  vi.stubGlobal('matchMedia', (q: string) => {
    const m = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
    return {
      matches: m ? (m[1] === '<' ? w < Number(m[2]) : w >= Number(m[2])) : false,
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    };
  });
}

// What the count reader did: how many observers it has now, and how many re-reads one window focus started.
const seen = { observers: 0, rereads: 0 };

/** A count reader shaped as Support's: each observer re-reads on window focus (hostEnv's lifecycle 'focus'). */
function useCount(): NavCount | null {
  useEffect(() => {
    seen.observers++;
    const off = hostEnv().onLifecycle('focus', () => { seen.rereads++; });
    return () => { seen.observers--; off(); };
  }, []);
  return { total: 4 };
}

const titled = (name: string) =>
  function Page(): ReactElement {
    return (
      <h1 data-hub-title tabIndex={-1}>
        {name}
      </h1>
    );
  };
const page = (id: string, name: string, order: number, counted = false): PageManifest =>
  definePage({
    id,
    path: `/${id}`,
    title: 'title',
    layout: 'settings',
    load: async () => ({ default: titled(name) }),
    status: 'ready',
    sensitive: false,
    nav: { group: 'main', order, icon: 'hoody-ai', label: 'nav' },
    strings: { title: name, nav: name, 'n.label_one': '{{name}}, {{count}} reply', 'n.label_other': '{{name}}, {{count}} replies', 'n.tip_one': '{{count}} reply', 'n.tip_other': '{{count}} replies' },
    ...(counted ? { navCount: { load: async () => ({ default: useCount }), label: 'n.label', tip: 'n.tip', unread: true } } : {}),
  });

/** Support stands in Account & help; its sign says how many unread items wait there. */
const COUNTED = 'Account & help, 4 unread';
const menu = () => screen.getByRole('navigation', { name: strings['nav.label'] });

const bar = () => screen.getByRole('navigation', { name: strings['bottom.label'], hidden: true });

/** `drawer`: a phone's width, where the menu is the More drawer, drawn with the press that opens it (regions.tsx
 *  useDrawerDue); 'closed' leaves it so. */
async function shell(drawer: boolean | 'closed') {
  const router = buildRouter([page('home', 'Home', 1), page('support', 'Support', 2, true)], {
    queryClient: new QueryClient(),
    history: createMemoryHistory({ initialEntries: ['/home'] }),
  });
  await act(async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
  await screen.findByRole('heading', { level: 1, name: 'Home' });
  if (drawer === 'closed') return;
  if (drawer) fireEvent.click(within(bar()).getByRole('button'));
  // The menu's sign of Support's area names the count once the reader answered. Beside the page it is a link; in the phone's
  // drawer it is a button that shows the area's places.
  await within(menu()).findByRole(drawer ? 'button' : 'link', { name: COUNTED });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  seen.observers = 0;
  seen.rereads = 0;
});

describe('one set of count readers for the web shell', () => {
  it.each([
    ['at a desktop width', 1280],
    ['on a phone (the bar shows; the sidebar is the More drawer)', 390],
  ] as const)('%s: one observer, and one re-read per window focus', async (_, w) => {
    setViewport(w);
    await shell(w < 768);
    expect(seen.observers).toBe(1);
    act(() => { window.dispatchEvent(new Event('focus')); });
    expect(seen.rereads).toBe(1);
  });

  it('on a phone the one set lights More by itself, before the closed menu is drawn', async () => {
    setViewport(390);
    await shell('closed');
    const more = await within(bar()).findByRole('button', { name: COUNTED });
    expect(screen.queryByRole('navigation', { name: strings['nav.label'], hidden: true })).toBeNull();
    expect(more).toHaveTextContent(/^4\s*More$/);
  });
});
