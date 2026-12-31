// A question in the search that names a computer goes to that computer, not to the one in use.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { resetAskForTests, setAskForFixtures, useAskDock } from '@kit/ask';
import { CommandPalette } from './CommandPalette';
import { ShellDataProvider } from './context';

vi.mock('./search/deep', () => ({ loadDeep: () => Promise.resolve([]) }));
// What the window reads of the account's Bots, chats and files while it is open.
vi.mock('./bar/find/Things', async (load) => ({ ...(await load<object>()), HeldProbe: () => null, PageProbes: () => null }));

beforeEach(() => setAskForFixtures(true));
afterEach(() => resetAskForTests());

async function pressAsk(words: string, addressed: string) {
  const setComputer = vi.fn();
  const computers = [{ id: 'aaaaaaaaaaaaaaaaaaaa1111', name: 'atlas' }, { id: 'bbbbbbbbbbbbbbbbbbbb2222', name: 'borealis' }];
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <ShellDataProvider value={{ realms: [], realmId: 'all', computers, computerId: computers[0]!.id, setComputer }}>
          <CommandPalette pages={[]} isOpen onOpenChange={() => {}} />
        </ShellDataProvider>
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/home'] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  await userEvent.type(screen.getByRole('searchbox'), words);
  const row = screen.getAllByRole('menuitem').find((e) => e.textContent?.includes(`agent on ${addressed}`));
  expect(row, `a question to ${addressed}`).toBeDefined();
  const key = () => (router.history.location.state as { __TSR_key?: string }).__TSR_key;
  const before = key();
  await userEvent.click(row!);
  // The page with the computer from before keeps its own step on the way back.
  if (setComputer.mock.calls.length > 0) await vi.waitFor(() => expect(key()).not.toBe(before));
  // The words wait in the panel: for the computer they name, else for whichever is in use.
  let draft: ReturnType<ReturnType<typeof useAskDock>['takeDraft']>;
  const { result } = renderHook(() => useAskDock());
  await vi.waitFor(() => { draft = result.current.takeDraft(); expect(draft).toBeDefined(); });
  expect(draft!.text).toBe(words);
  return { chosen: setComputer.mock.calls.map(([id]) => id as string), boundTo: draft!.computer };
}

it('names another computer: that one is chosen, then asked', async () => {
  expect(await pressAsk('why is borealis slow', 'borealis')).toEqual({ chosen: ['bbbbbbbbbbbbbbbbbbbb2222'], boundTo: 'bbbbbbbbbbbbbbbbbbbb2222' });
});

it.each([['why is it slow', undefined], ['is atlas slow', 'aaaaaaaaaaaaaaaaaaaa1111'], ['atlas or borealis', undefined]])('"%s" stays with the one in use', async (words, boundTo) => {
  expect(await pressAsk(words, 'atlas')).toEqual({ chosen: [], boundTo });
});
