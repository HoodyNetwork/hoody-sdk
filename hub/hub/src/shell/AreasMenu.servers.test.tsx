// The menu's list of computers under their servers: the arrow that leaves a computer goes to its server's head first, also with
// the server's card around the head, and only from there to the strip.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { render } from './menu.testkit';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider, type ShellComputer } from './context';
import { PagesProvider } from './pageLinks';
import { Sidebar } from './Sidebar';

const PAGES = [{ id: 'computers', path: '/computers', title: 'Computers', strings: { Computers: 'Computers' }, load: async () => ({ default: () => null }), status: 'ready',
  nav: { group: 'main', order: 0, icon: 'apps', label: 'Computers' } }] as unknown as PageManifest[];
const on = (id: string, name: string, server: string): ShellComputer =>
  ({ id, name, state: 'running', server: { id: server, name: server, host: server }, serverFacts: { id: server, kind: 'free' } });
const COMPUTERS = [on('a1', 'atlas', 'Swift Otter'), on('b1', 'borealis', 'Bright Lynx')];

beforeEach(() => localStorage.clear());
afterEach(cleanup);

it('arrow left goes from a computer to its server, and from there to the strip', async () => {
  const Component = () => (
    <PagesProvider pages={PAGES}>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: COMPUTERS }}>
        <Sidebar pages={PAGES} collapsed={false} onToggleCollapsed={() => {}} onNavigate={() => {}} />
      </ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/computers'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  const row = (word: string) => [...document.querySelectorAll<HTMLElement>('[data-column="panel"] a[data-row]')].find((x) => x.textContent?.includes(word)) as HTMLElement;
  const left = () => fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowLeft' });
  await waitFor(() => expect(row('borealis')).toBeTruthy());
  act(() => row('borealis').focus());
  left();
  expect(document.activeElement).toBe(row('Bright Lynx'));
  // The head is open: the first press folds it, the next one leaves for the strip.
  left();
  left();
  expect(document.activeElement).toBe(document.querySelector('[data-column="strip"] [data-area="computers"]'));
});
