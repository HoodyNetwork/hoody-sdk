// Another page opens at its top, also one the person was on before: never at the offset of the page left, nor where that page once
// stood. Only a step back returns to the old place (shell/way/scroll.ts). A navigation inside one page (its search, its subroute)
// leaves the scroll alone.
import '@app/fixtures';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { definePage, type PageManifest } from '@kit/page';
import { buildRouter } from '../app/router';

const strings = { title: 'Page', nav: 'Page' } as const;
const plain = (id: string, name: string, order: number): PageManifest =>
  definePage({
    id,
    path: `/${id}`,
    title: 'title',
    layout: 'settings',
    load: async () => ({
      default: function View(): ReactElement {
        return (
          <h1 data-hub-title tabIndex={-1}>
            {name}
          </h1>
        );
      },
    }),
    status: 'ready',
    sensitive: false,
    strings: { ...strings, nav: name },
    nav: { group: 'main', order, icon: 'apps', label: 'nav' },
  });

async function open(pages: PageManifest[], path: string) {
  const router = buildRouter(pages, { queryClient: new QueryClient(), shell: true, history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
  await screen.findByRole('heading', { level: 1 });
  const go = async (href: string) => {
    await act(async () => {
      await router.navigate({ href } as never);
    });
  };
  return { router, go };
}
const main = () => document.getElementById('hub-main') as HTMLElement;
/** The person scrolls the content area to `y` with the wheel (happy-dom fires no scroll event for a scrollTop write). */
const scrollTo = (y: number) => {
  fireEvent.wheel(main());
  main().scrollTop = y;
  fireEvent.scroll(main());
};

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

describe('where a page opens', () => {
  it('at its top, the first time and again', async () => {
    const { go } = await open([plain('one', 'One', 10), plain('two', 'Two', 20)], '/one');
    scrollTo(300);
    await go('/two');
    expect(await screen.findByRole('heading', { name: 'Two' })).toBeInTheDocument();
    expect(main().scrollTop).toBe(0);
    scrollTo(40);
    await go('/one');
    expect(await screen.findByRole('heading', { name: 'One' })).toBeInTheDocument();
    expect(main().scrollTop).toBe(0);
  });

  it('a step back returns to the place it was left at', async () => {
    const { router, go } = await open([plain('one', 'One', 10), plain('two', 'Two', 20)], '/one');
    // The way back notes only a box that can scroll.
    Object.defineProperty(main(), 'scrollHeight', { configurable: true, value: 2000 });
    scrollTo(300);
    await go('/two');
    expect(await screen.findByRole('heading', { name: 'Two' })).toBeInTheDocument();
    expect(main().scrollTop).toBe(0);
    await act(async () => { router.history.back(); await Promise.resolve(); });
    expect(await screen.findByRole('heading', { name: 'One' })).toBeInTheDocument();
    await waitFor(() => expect(main().scrollTop).toBe(300));
  });

  it('a navigation inside the page shown (its search) leaves the scroll where it is', async () => {
    const { go } = await open([plain('one', 'One', 10), plain('two', 'Two', 20)], '/one');
    scrollTo(250);
    await go('/one?q=abc');
    expect(main().scrollTop).toBe(250);
  });
});
