// The soft-launch band in the real AppShell: the shell's first row, after the skip link and before the sidebar and the
// top bar; its Support link goes to the Support page this load serves (plain text when it serves none); inert behind
// the phone More drawer like the rest of the chrome; drawn on a live page only (fixtures show it on request alone).
import '@app/fixtures';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { definePage, type PageManifest } from '@kit/page';
import { buildRouter } from '../app/router';
import { SOFT_LAUNCH_SEEN_KEY, __softLaunchSeams } from './SoftLaunchNotice';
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

const titled = (name: string) =>
  function Page(): ReactElement {
    return (
      <h1 data-hub-title tabIndex={-1}>
        {name}
      </h1>
    );
  };
const page = (id: string, name: string, order: number): PageManifest =>
  definePage({
    id,
    path: `/${id}`,
    title: 'title',
    layout: 'settings',
    load: async () => ({ default: titled(name) }),
    status: 'ready',
    sensitive: false,
    nav: { group: 'main', order, icon: 'hoody-ai', label: 'nav' },
    strings: { title: name, nav: name },
  });

async function shell(pages: PageManifest[]) {
  const router = buildRouter(pages, { queryClient: new QueryClient(), history: createMemoryHistory({ initialEntries: ['/board'] }) });
  await act(async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
  await screen.findByRole('heading', { level: 1, name: 'Board' });
}

const band = () => document.querySelector<HTMLElement>('[data-hub-softlaunch]');
const shellRoot = () => document.querySelector<HTMLElement>('[data-hub-shell]') as HTMLElement;
/** `a` comes before `b` in document (and so focus) order. */
const before = (a: Node, b: Node) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

beforeEach(() => {
  window.localStorage.removeItem(SOFT_LAUNCH_SEEN_KEY);
});

afterEach(() => {
  cleanup();
  __softLaunchSeams.pretendLive(false);
  vi.unstubAllGlobals();
});

describe('the soft-launch band in the shell', () => {
  it('fixtures: not drawn (no other shell test or shot sees it)', async () => {
    setViewport(1440);
    await shell([page('board', 'Board', 1), page('support', 'Support', 2)]);
    expect(band()).toBeNull();
  });

  it('live: the first row, after the skip link and before the sidebar; Support links to the Support page (hash route)', async () => {
    __softLaunchSeams.pretendLive(true);
    setViewport(1440);
    await shell([page('board', 'Board', 1), page('support', 'Support', 2)]);
    const b = band() as HTMLElement;
    expect(b).not.toBeNull();
    // The band sits in the notice row (notices.tsx NoticeRow), the row in the shell's notice region. Read
    // as focus order (the skip link the first stop, then the notice row, then the sidebar and the top bar), not as the
    // shell element's child indexes, so a shell document that moves the regions keeps the rule.
    const row = b.closest('[data-hub-notice-row]') as HTMLElement;
    const skip = document.querySelector('a[href="#hub-main"]') as HTMLElement;
    const stops = [...shellRoot().querySelectorAll<HTMLElement>('a[href], button, [data-hub-notice-row]')];
    expect(stops[0]).toBe(skip);
    expect(before(skip, row)).toBe(true);
    expect(stops.filter((el) => before(el, row) && !row.contains(el))).toEqual([skip]);
    expect(before(row, shellRoot().querySelector('nav') as HTMLElement)).toBe(true);
    expect(before(row, shellRoot().querySelector('header') as HTMLElement)).toBe(true);
    expect(within(b).getByRole('status')).toHaveTextContent(strings['softLaunch.support']);
    expect(within(b).getByRole('link', { name: strings['softLaunch.support'] })).toHaveAttribute('href', '#/support'); // the Hub's hash route
    expect(window.localStorage.getItem(SOFT_LAUNCH_SEEN_KEY)).toBe('1');
  });

  it('a load that serves no Support page names Support as plain text, no link that lands on Not Found', async () => {
    __softLaunchSeams.pretendLive(true);
    setViewport(1440);
    await shell([page('board', 'Board', 1)]);
    const b = band() as HTMLElement;
    expect(within(b).getByRole('status')).toHaveTextContent(strings['softLaunch.support']);
    expect(within(b).queryByRole('link')).toBeNull();
  });

  it('phone: inert behind the open More drawer, like the top bar', async () => {
    __softLaunchSeams.pretendLive(true);
    setViewport(375);
    await shell([page('board', 'Board', 1), page('support', 'Support', 2)]);
    const row = (band() as HTMLElement).closest('[data-hub-notice-row]')?.parentElement as HTMLElement;
    expect(row).not.toHaveAttribute('inert');
    const more = screen.getByRole('button', { name: strings['bottom.more'] });
    more.focus();
    fireEvent.click(more);
    expect(row).toHaveAttribute('inert');
  });
});
