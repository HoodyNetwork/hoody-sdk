// "Ask an agent" for browsers of two realms, possible only under All realms: the window says which ones the agent can't reach, and one press
// leaves them out of the task.
import { answers, bootFixtureCore, containersRoute, fixtureWorld, queryClient, reply } from '@core';
import { provideActiveConversations, type StartState, type Starter } from '@kit';
// eslint-disable-next-line no-restricted-imports -- a router harness for the window's links, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it } from 'vitest';
import { newChatRules } from '../../ai/new/fixtures';
import { machine, selection, type Item } from '../logic';
import { GiveTask } from './GiveTask';
import { outsideOf } from './realm';
import strings from './strings.en.json';

const [A, B] = fixtureWorld.realms.map((r) => r.id) as [string, string];
const atlas = fixtureWorld.computer('atlas'), granite = fixtureWorld.computer('granite');
const item = (row: typeof atlas, index: number): Item => {
  const computer = machine(row)[0]!;
  return { computer, index, id: selection({ computer, index }), host: { ...row } as unknown as Item['host'], country: null, entry: undefined, available: true, tone: 'on', rank: 0, state: '', site: '', time: '', board: undefined };
};
const rows = [item(atlas, 1), item(granite, 1), item(granite, 2)];
const said = strings.outside_other.replace('{{count}}', '2').replace('{{computers}}', 'granite').replace('{{computer}}', 'atlas');

const READY: StartState = { door: { ok: true }, phase: { k: 'none' } };
const starts: string[] = [];
async function open(realm: string, graniteIn: string[]) {
  bootFixtureCore({ realm, rules: [reply(containersRoute, () => answers.ok({ data: { computers: [{ ...atlas, realm_ids: [A] }, { ...granite, realm_ids: graniteIn }] } })), ...newChatRules({})] });
  provideActiveConversations({ open: () => null, starter: () => ({
    state: () => READY, subscribe: () => () => undefined, start: (text) => { starts.push(text); return true; },
    check: () => undefined, settle: () => true, release: () => undefined,
  } satisfies Starter) });
  const router = createRouter({ routeTree: createRootRoute({ component: () => <GiveTask rows={rows} close={() => undefined} /> }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
}

afterEach(() => { cleanup(); provideActiveConversations(null); queryClient.clear(); starts.length = 0; });

it('a computer counts as outside only when its realms are known and the chat\'s is not among them', () => {
  const of = (realm: string, ...ids: string[]) => outsideOf(rows, realm, [{ ...atlas, realm_ids: [A] }, { ...granite, realm_ids: ids }]).map((r) => r.computer.name);
  expect(of(A, B)).toEqual(['granite', 'granite']);
  expect(of(A)).toEqual(['granite', 'granite']);
  expect(of(A, A, B)).toEqual([]);
  expect(of('', B)).toEqual([]);
  expect(outsideOf(rows, A, [{ ...atlas, realm_ids: [A] }])).toEqual([]);
  expect(outsideOf(rows, A, undefined)).toEqual([]);
});

it('names them before the start, and one press leaves them out', async () => {
  await open('all', [B]);
  const user = userEvent.setup();
  expect(await screen.findByText(said, { exact: false })).toBeVisible();
  await user.click(screen.getByRole('button', { name: strings.leaveOut_other }));
  expect(screen.queryByText(said, { exact: false })).toBeNull();
  await user.type(screen.getByRole('textbox', { name: strings.box }), 'Look for dead links{Enter}');
  await waitFor(() => expect(starts).toHaveLength(1));
  expect(starts[0]).toContain('browser number 1 on atlas');
  expect(starts[0]).not.toContain('granite');
});

it('says nothing when the agent reaches them all', async () => {
  await open('all', [A, B]);
  expect(await screen.findByRole('textbox', { name: strings.box })).toBeVisible();
  expect(screen.queryByRole('button', { name: strings.leaveOut_other })).toBeNull();
});
