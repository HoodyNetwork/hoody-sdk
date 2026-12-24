// New chat with no computer in the top bar: the shell's no-computer state (shell/ComputerRequired). With computers
// listed it asks for the pick in the pane's own words; with none at all it says so, with Get a computer; while the
// shell's list is not known it never says either.
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness for the view, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { bootFixtureCore, buyerFixtures, queryClient } from '@core';
import type { ShellData } from '@kit';
import type { PageManifest } from '@kit/page';
import type * as Nav from '@kit/nav';
import kitStates from '@kit/states/strings.en.json';
// eslint-disable-next-line no-restricted-imports -- the shell's data and link providers, a test harness, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- the shell's data and link providers, a test harness, not page code
import { PagesProvider } from '@shell/pageLinks';
// eslint-disable-next-line no-restricted-imports -- the shell's own words, to find its state, not page code
import shellStrings from '@shell/strings.en.json';
import { describe, expect, it, vi } from 'vitest';
import { NewChat } from './NewChat';
import paneStrings from '../parts/Pane.strings.en.json';

const go = vi.fn();
vi.mock('@kit/nav', async (orig) => ({ ...(await orig<typeof Nav>()), useGo: () => go }));

const served = (...ids: string[]) => ids.map((id) => ({ id, path: `/${id}`, title: id, strings: {}, status: 'ready' }) as unknown as PageManifest);
const shell = (d: Partial<ShellData>): ShellData => ({ realms: [], realmId: 'all', computers: [], ...d });

async function open(d: Partial<ShellData>, rules: ReturnType<typeof buyerFixtures> = []) {
  bootFixtureCore({ rules, target: null });
  queryClient.clear();
  const router = createRouter({ routeTree: createRootRoute({ component: NewChat }), history: createMemoryHistory({ initialEntries: ['/ai/new'] }) });
  await act(async () => {
    render(
      <PagesProvider pages={served('ai', 'computers')}>
        <ShellDataProvider value={shell(d)}>
          <main id="hub-main"><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></main>
        </ShellDataProvider>
      </PagesProvider>,
    );
    await router.load();
  });
}

describe('New chat with no computer chosen', () => {
  it('computers listed: the pane\'s own pick words', async () => {
    await open({ computers: [{ id: 'c1', name: 'atlas' }] });
    // Once, and as the state's own heading: a hidden card title said it a second time.
    expect(await screen.findAllByRole('heading', { name: paneStrings['noComputer.title'] })).toHaveLength(1);
    expect(screen.getAllByText(paneStrings['noComputer.title'], { selector: 'h1, h2, h3, p, span' })).toHaveLength(1);
    expect(screen.getByText(paneStrings['noComputer.body'])).toBeInTheDocument();
    expect(screen.queryByText(shellStrings['cr.empty.title'])).toBeNull();
  });

  it('no computer at all: "No computers yet" and one Get a computer to the Computers page\'s drawer', async () => {
    go.mockClear();
    await open({});
    expect(await screen.findByText(shellStrings['cr.empty.title'])).toBeInTheDocument();
    expect(screen.queryByText(paneStrings['noComputer.title'])).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: shellStrings['cr.getComputer'] }));
    expect(go).toHaveBeenCalledWith('/computers?get=1');
    // The state names itself here; no hidden heading says what AI needs beside it.
    expect(screen.queryByText(paneStrings['noComputer.needs'])).toBeNull();
  });

  it('no computer and no free plan to have: what AI needs stands once, above the ways to get one', async () => {
    await open({}, buyerFixtures('buyer'));
    expect(await screen.findByText(kitStates['availability.unavailable'])).toBeInTheDocument();
    expect(screen.getAllByText(paneStrings['noComputer.needs'])).toHaveLength(1);
  });

  it('the list still loading: neither words', async () => {
    await open({ computersRead: 'loading' });
    expect(screen.queryByText(shellStrings['cr.empty.title'])).toBeNull();
    expect(screen.queryByText(paneStrings['noComputer.title'])).toBeNull();
  });
});
