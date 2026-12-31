// Every screen of AI & Bots has one title, which the shell's route focus lands on (data-hub-title), on a phone and beside the menu
// alike: the screen's own. The layout around it adds none, and draws no list of chats: the chats stand in the Hub's menu.
import { bootFixtureCore, chooseComputer, fixtureWorld, queryClient } from '@core';
import type { ShellData } from '@kit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab's routes, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
// The fixture side of core's seam (pageFixtures): New chat reads the computer's realms through it (../data useComputer),
// and this harness renders the tab without app/testing (which loads it), so without this New chat draws FIXTURES_NOT_INSTALLED.
import '@app/fixtures';
import startStrings from '../../bots/start/start.strings.en.json';
import newPageStrings from '../new/start/start.strings.en.json';
import AiTab from '../tab';
import { chatRules } from './fixtures.chats';
import { PANE_MIN_PAGE } from './Pane';
import strings from './Pane.strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const HANDLE = `atlas.${atlas.id.slice(-4)}`;
const PERSONAL = fixtureWorld.realms[0]!.id;
const shell: ShellData = { realms: [], realmId: PERSONAL, computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };
const SLOW = { timeout: 8000 };

async function open(path: string, width: number) {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => width });
  bootFixtureCore({ rules: chatRules({}) });
  act(() => chooseComputer(atlas));
  const router = createRouter({ routeTree: createRootRoute({ component: AiTab }), history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(
      <ShellDataProvider value={shell}>
        <main id="hub-main">
          <QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>
        </main>
      </ShellDataProvider>,
    );
    await router.load();
  });
}
const noList = () => {
  expect(screen.queryByRole('navigation', { name: strings['pane.label'] })).toBeNull();
  expect(screen.queryByRole('heading', { level: 1, name: strings['pane.label'] })).toBeNull();
};

afterEach(() => {
  cleanup();
  queryClient.clear();
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

it.each([
  ['/ai', 390, startStrings.title], ['/ai', PANE_MIN_PAGE - 1, startStrings.title], ['/ai', 1300, startStrings.title],
  ['/ai/new', 390, newPageStrings.title], ['/ai/new', 1300, newPageStrings.title],
])('%s at %i px: one title, its own, and no list of chats', async (path, width, title) => {
  await open(path, width);
  const h1 = await screen.findByRole('heading', { level: 1, name: title }, SLOW);
  expect(h1).toHaveAttribute('data-hub-title');
  expect(h1).toHaveAttribute('tabindex', '-1');
  expect(document.querySelectorAll('h1')).toHaveLength(1);
  noList();
});

it("a chat's own screen on a phone has no title of a list above it", async () => {
  await open(`/ai/c/s-today?computer=${HANDLE}&realm=${PERSONAL}`, 390);
  await screen.findByRole('button', { name: /^All chats/ }, SLOW);
  noList();
});
