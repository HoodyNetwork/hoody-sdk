// The web shell reads each page's menu count once: the sidebar and the phone bar's More show the same totals,
// from one set of count readers (NavTotalsProvider), at a desktop width and on a phone alike. A reader's own observers
// are registered once: Support's re-read on window focus (support/data.ts useCountPages) runs once per focus, never once
// per menu.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useEffect, type ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hostEnv } from '@core';
import { definePage, type NavCount, type PageManifest } from '@kit/page';
import { buildRouter } from '../app/router';
import strings from './strings.en.json';

vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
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

async function shell() {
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
  // The sidebar's Support item names its count once the reader answered.
  await screen.findByRole('link', { name: 'Support, 4 replies' });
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
    await shell();
    expect(seen.observers).toBe(1);
    act(() => { window.dispatchEvent(new Event('focus')); });
    expect(seen.rereads).toBe(1);
  });

  it('on a phone the one set still lights More, as the sidebar shows the count', async () => {
    setViewport(390);
    await shell();
    expect(screen.getByRole('button', { name: strings['bottom.moreUnread'] })).toBeInTheDocument();
  });
});
