// The agent sign-in box with no realm chosen: the realms of its computer stand in the box, one press each; where this sign-in cannot
// switch, the box says where to choose.
import './fixtures';
import { bootFixtureCore, containersRoute, fixtureWorld, queryClient, reply } from '@core';
import type { ShellData } from '@kit';
import { ShellDataProvider } from '@shell/context';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { AgentSignIn, type AgentSignInState } from './AgentSignIn';
import words from './agentSignIn.strings.en.json';
import pickWords from './PickRealm.strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const [first, second] = fixtureWorld.realms;
const state = { box: 'offer', offered: true, checked: true, busy: false, canPress: false, shown: null, press: async () => {}, check: async () => {}, setChecked: () => {} } as unknown as AgentSignInState;
const comp = { id: atlas.id, name: atlas.name, agentRealm: null, agent: { writer: false, writerWhy: 'login', signIn: 'offer' as const } };

function show(setRealm?: (id: string) => void) {
  const shell: ShellData = { realms: [], realmId: 'all', computers: [], ...(setRealm ? { setRealm } : {}) };
  render(<QueryClientProvider client={queryClient}><ShellDataProvider value={shell}><AgentSignIn comp={comp} state={state} place="own" /></ShellDataProvider></QueryClientProvider>);
}

beforeEach(() => {
  queryClient.clear();
  const rows = fixtureWorld.computers.map((c) => (c.id === atlas.id ? { ...c, realm_ids: [first!.id, second!.id] } : c));
  bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, () => ({ status: 200, body: { data: { computers: rows } } }))] });
});

it('the realms of the computer stand in the box; a press shows that realm', async () => {
  const setRealm = vi.fn();
  show(setRealm);
  const group = await screen.findByRole('group', { name: pickWords.pick });
  await waitFor(() => expect(within(group).getAllByRole('button').map((b) => b.textContent?.trim())).toEqual([first!.name, second!.name]));
  expect(screen.getByText(pickWords.signIn)).toBeInTheDocument();
  expect(screen.queryByText(words['signin.pickRealm.own'])).toBeNull();
  await userEvent.click(within(group).getByRole('button', { name: second!.name }));
  expect(setRealm.mock.calls).toEqual([[second!.id]]);
});

it('without a realm switch the box says where to choose, and has nothing to press for it', async () => {
  show();
  expect(await screen.findByText(words['signin.pickRealm.own'])).toBeInTheDocument();
  expect(screen.queryByRole('group', { name: pickWords.pick })).toBeNull();
});
