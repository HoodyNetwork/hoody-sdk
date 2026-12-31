// The Hub's general notice "a change may have gone through" beside a folder's own answer: none where git's refusal is proven and the
// page says so, one where a step is unknown or nothing came back.
import { bootFixtureCore, chooseComputer, computerHandle, fixtureWorld, onPending, queryClient, type FixtureAnswer } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness for the page, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a test harness for the page, not page code
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it } from 'vitest';
import { chatRules } from '../parts/fixtures.chats';
import FolderPage from './FolderPage';
import { agentError, folderRules, repoRules, writeRules } from './fixtures';
import { folderKey } from './key';
import strings from './strings.en.json';
import { forgetMessages } from './writes';

const borealis = fixtureWorld.computers.find((c) => c.name === 'borealis')!;
const URL_ = `/ai/f/${folderKey('/home/ada/projects/shop')}?${new URLSearchParams({ computer: computerHandle(borealis), realm: borealis.realm_ids[0]!, tab: 'repository' }).toString()}`;

async function noticesOf(commitPush: FixtureAnswer): Promise<number> {
  let notices = 0;
  bootFixtureCore({ rules: [...folderRules({}), ...chatRules({}), ...repoRules({}), ...writeRules({ commitPush })] });
  const off = onPending(() => { notices++; });
  act(() => chooseComputer(borealis));
  const root = createRootRoute({ component: Outlet });
  const tab = createRoute({ getParentRoute: () => root, path: '/ai/$', component: FolderPage });
  const router = createRouter({ routeTree: root.addChildren([tab]), history: createMemoryHistory({ initialEntries: [URL_] }) });
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  await userEvent.type(await screen.findByRole('textbox', { name: strings['write.message'] }), 'Read the port');
  await userEvent.click(screen.getByRole('button', { name: strings['write.commitPush'] }));
  // The page's own answer stands before the notice is counted.
  await waitFor(() => expect(document.querySelector('[data-outcome]')).not.toBeNull());
  off();
  return notices;
}
afterEach(() => {
  cleanup();
  queryClient.clear();
  forgetMessages();
});

it('git refused the commit: no notice, the page says it', async () => {
  expect(await noticesOf(agentError(502, 'git_command_failed', { committed: false, output: 'pre-commit hook failed' }))).toBe(0);
});
it('committed, the push refused by the other side: no notice', async () => {
  expect(await noticesOf(agentError(502, 'push_failed', { committed: true, output: '! [rejected] main -> main (fetch first)' }))).toBe(0);
});
it('committed, the push ran out of time: the notice', async () => {
  expect(await noticesOf(agentError(503, 'push_failed', { committed: true, timed_out: true }))).toBe(1);
});
it('a 5xx that says nothing of the steps: the notice', async () => {
  expect(await noticesOf({ status: 502, body: { code: 'internal', message: 'x' } } as FixtureAnswer)).toBe(1);
});
