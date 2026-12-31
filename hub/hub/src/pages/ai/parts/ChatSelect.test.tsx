// drawn: that the menu says what Select is for, and that ticked rows open one export window, shows only on the drawn list. In the
// browser the list with its rows stands on a folder's page (folders/FolderPage.tsx); this draws it as that page does.
import { bootFixtureCore, chooseComputer, fixtureWorld, queryClient } from '@core';
// eslint-disable-next-line no-restricted-imports -- a router harness for the list, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the list, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it } from 'vitest';
import '@app/fixtures';
import { ChatList } from './ChatList';
import { useChats, useChatsAt, type ChatsAt } from './data';
import { chatRules, chatWorld } from './fixtures.chats';

const atlas = fixtureWorld.computers[0]!;
const FOLDER = '/home/user/models';

function List({ at }: { at: ChatsAt }) {
  return <ChatList at={at} chats={useChats(at)} handle={`atlas.${atlas.id.slice(-4)}`} computerName="atlas" folder={FOLDER} />;
}
function Harness() {
  const at = useChatsAt();
  return at ? <List at={at} /> : null;
}
async function show() {
  const now = new Date().toISOString();
  const world = { ...chatWorld(), gates: [], bots: [], elsewhere: {}, sessions: [
    { id: 'one', first_message: 'Train a small model', cwd: FOLDER, last_request_at: now },
    { id: 'two', first_message: 'Compare two tokenizers', cwd: FOLDER, last_request_at: now },
  ] };
  bootFixtureCore({ rules: chatRules({ world }), realm: fixtureWorld.realms[0]!.id });
  act(() => chooseComputer(atlas));
  const router = createRouter({ routeTree: createRootRoute({ component: Harness }), history: createMemoryHistory({ initialEntries: ['/ai'] }) });
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  await screen.findByText('Train a small model', undefined, { timeout: 5000 });
}
beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1300 });
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});
const boxes = () => screen.queryAllByRole<HTMLInputElement>('checkbox', { name: 'Select row' });

it('selecting two rows opens one export window for both chats', async () => {
  await show();
  expect(boxes()).toHaveLength(0);
  await userEvent.click(await screen.findByRole('button', { name: 'View options' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Select chats to export' }));
  await waitFor(() => expect(boxes()).toHaveLength(2));
  for (const box of boxes()) await userEvent.click(box);
  // The picks' bar stands alone in the narrow pane (kit DataTable bulkAlone).
  expect(document.querySelector('[data-bulk-alone]')).not.toBeNull();
  await userEvent.click(await screen.findByRole('button', { name: 'Export' }));
  expect(await screen.findByRole('dialog', { name: 'Export 2 chats' })).toBeInTheDocument();
  expect(await screen.findByText('One ZIP with a file for each chat.')).toBeInTheDocument();
}, 30000);

it('a chat is selected and exported with the keyboard alone', async () => {
  await show();
  const tabTo = async (there: () => boolean) => {
    for (let i = 0; i < 60 && !there(); i++) await userEvent.tab();
    expect(there()).toBe(true);
  };
  await tabTo(() => document.activeElement === screen.getByRole('button', { name: 'View options' }));
  await userEvent.keyboard('{Enter}');
  const line = await screen.findByRole('menuitem', { name: 'Select chats to export' });
  // jsdom leaves the focus on the menu's frame; a browser has it on the first line already.
  if (!line.closest('[role="menu"]')!.contains(document.activeElement)) await userEvent.tab();
  for (let i = 0; i < 20 && document.activeElement !== line; i++) await userEvent.keyboard('{ArrowDown}');
  expect(line).toHaveFocus();
  await userEvent.keyboard('{Enter}');
  await waitFor(() => expect(boxes()).toHaveLength(2));
  // The menu's button has left with the menu: the focus is on the bar that took its place, not lost.
  await waitFor(() => expect(document.activeElement?.closest('[data-bulk-alone]')).not.toBeNull());
  await tabTo(() => !!document.activeElement?.closest('tr[data-row-id]'));
  await userEvent.keyboard(' ');
  await waitFor(() => expect(boxes().filter(x => x.checked)).toHaveLength(1));
  const open = screen.getByRole('button', { name: 'Export' });
  for (let i = 0; i < 20 && document.activeElement !== open; i++) await userEvent.tab({ shift: true });
  expect(open).toHaveFocus();
  await userEvent.keyboard('{Enter}');
  // The window that reads gives its place to the one with the choices.
  expect(await screen.findByRole('button', { name: 'Save file' })).toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: 'Export 1 chat' })).toBeInTheDocument();
}, 30000);
