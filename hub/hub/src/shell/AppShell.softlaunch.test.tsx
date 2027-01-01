// The soft-launch welcome in the real AppShell: a toast over the page, never a row above the shell, so the left bar and the page keep
// their place; its Support button only when this load serves that page; shown on a live page only (fixtures show it on request alone).
// drawn: where it stands in the shell shows only in the drawn shell.
import '@app/fixtures';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { definePage, type PageManifest } from '@kit/page';
import { toastQueue } from '@kit/states/Toast.store';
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

/** The welcome, as the kit's toast over the page. */
const note = () => screen.queryByRole('alertdialog');
const row = () => document.querySelector<HTMLElement>('[data-hub-notice-row]') as HTMLElement;

beforeEach(() => {
  window.localStorage.removeItem(SOFT_LAUNCH_SEEN_KEY);
});

afterEach(() => {
  act(() => { for (const x of [...toastQueue().visibleToasts]) toastQueue().close(x.key); });
  cleanup();
  __softLaunchSeams.pretendLive(false);
  vi.unstubAllGlobals();
});

describe('the soft-launch welcome in the shell', () => {
  it('fixtures: not shown (no other shell test or shot sees it)', async () => {
    setViewport(1440);
    await shell([page('board', 'Board', 1), page('support', 'Support', 2)]);
    expect(note()).toBeNull();
  });

  for (const width of [1440, 390]) it(`live: a toast over the page at ${width}, and the notice row above the shell stays without it`, async () => {
    __softLaunchSeams.pretendLive(true);
    setViewport(width);
    await shell([page('board', 'Board', 1), page('support', 'Support', 2)]);
    const n = await screen.findByRole('alertdialog');
    expect(n).toHaveTextContent('Thanks for being here early during our public soft launch!');
    expect(within(n).getByRole('button', { name: strings['softLaunch.support'] })).toBeInTheDocument();
    expect(row().contains(n)).toBe(false);
    expect(row().textContent).toBe('');
    expect(window.localStorage.getItem(SOFT_LAUNCH_SEEN_KEY)).toBe('1');
  });

  it('a load that serves no Support page names Support in the words alone, no button that lands on Not Found', async () => {
    __softLaunchSeams.pretendLive(true);
    setViewport(1440);
    await shell([page('board', 'Board', 1)]);
    const n = await screen.findByRole('alertdialog');
    expect(n).toHaveTextContent(strings['softLaunch.support']);
    expect(within(n).queryByRole('button', { name: strings['softLaunch.support'] })).toBeNull();
  });
});
