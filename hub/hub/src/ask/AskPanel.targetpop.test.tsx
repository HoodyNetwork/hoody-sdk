// The card behind the panel's title says where the agent works, with a link to each page: following one closes the card (it stood over
// the page it had just opened), and a panel drawn as a phone's full-screen sheet closes too (the new page stayed hidden under it).
// Beside the page (not a phone) the panel stays open.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { RouterProvider as Links } from 'react-aria-components';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootFixtureCore } from '@core';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { PagesProvider } from '../shell/pageLinks';
import { Header, type HeaderProps } from './AskPanel';
import { AskEngine, resetSignHoldsForTests, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock } from './fake';
import strings from './strings.en.json';

beforeEach(() => { bootFixtureCore({ realm: 'all' }); });
afterEach(() => { cleanup(); resetSignHoldsForTests(); });

const WAYS = ['ask.openComputer', 'ask.openAgents', 'ask.welcomeLink'] as const;
const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: '64f0ada00000000000000001', project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
const pg = (id: string) => ({ id, path: `/${id}`, title: id, strings: {}, status: 'ready' }) as unknown as PageManifest;
const t = ((k: string) => (strings as Record<string, string>)[k] ?? k) as unknown as HeaderProps['t'];

async function mount(phone: boolean) {
  const onClose = vi.fn();
  const store: StoreIO = { read: () => ({ v: 1, a: {} }), write: () => {} };
  const eng = new AskEngine(slot, new FakeAgent({ account: slot.account, realms: [REALM] }, manualClock()), store, manualClock());
  const data: ShellData = { realms: [], realmId: REALM, computers: [] };
  const el = <Header t={t} phone={phone} onClose={onClose} realmName="Personal" computer="atlas" computerHref="/computers?sel=atlas.ab12" eng={eng} snap={eng.getSnapshot()} />;
  // A pressed link goes through the router, as app/pageRouter.tsx wires it: the sheet closes once the page changed.
  const Component = (): ReactElement => <Links navigate={(href) => { void router.navigate({ href } as never); }}><PagesProvider pages={[pg('home'), pg('computers'), pg('ai'), pg('guide')]}><ShellDataProvider value={data}>{el}</ShellDataProvider></PagesProvider></Links>;
  const router = createRouter({ routeTree: createRootRoute({ component: Component, notFoundComponent: Component }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  const title = () => screen.getByRole('button', { name: /Where it runs/ });
  await act(async () => { fireEvent.click(title()); });
  await waitFor(() => expect(title()).toHaveAttribute('aria-expanded', 'true'));
  return { router, onClose, title };
}

describe('the page links of the card behind the title', () => {
  // Each stands on its own beside a fact: the nav look, which has the 44 px touch box (kit Link.module.css).
  it('are nav links, never inline ones', async () => {
    await mount(false);
    for (const key of WAYS) {
      const link = screen.getByRole('link', { name: strings[key] });
      expect(link.className, key).toMatch(/\bnav\b/);
      expect(link.className, key).not.toMatch(/\binline\b/);
    }
  });
});

describe('a page link followed inside the card', () => {
  it.each(WAYS)('%s: closes the card and leaves a panel beside the page open', async (key) => {
    const { router, onClose, title } = await mount(false);
    await act(async () => { fireEvent.click(screen.getByRole('link', { name: strings[key] })); });
    await waitFor(() => expect(router.state.location.pathname).not.toBe('/home'));
    expect(title()).toHaveAttribute('aria-expanded', 'false');
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each(WAYS)('%s: on a phone closes the sheet too, so the page it opened shows', async (key) => {
    const { onClose } = await mount(true);
    await act(async () => { fireEvent.click(screen.getByRole('link', { name: strings[key] })); });
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it('closing the card by its title leaves the panel alone', async () => {
    const { onClose, title } = await mount(true);
    await act(async () => { fireEvent.click(title()); });
    await waitFor(() => expect(title()).toHaveAttribute('aria-expanded', 'false'));
    expect(onClose).not.toHaveBeenCalled();
  });
});
