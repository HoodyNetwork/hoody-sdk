// An install refused because the computer is not in the realm shown: the way on stands right there. Under one realm that is Show all
// realms; under All realms the computer's own realms, one press each. Another refusal offers neither.
import '@app/fixtures';
import { bootFixtureCore, containersRoute, fixtureWorld, queryClient, reply } from '@core';
import type { ShellData } from '@kit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the realm switch
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a test harness for the reads, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import pickWords from '@app/PickRealm.strings.en.json';
import { RealmWay } from './readyParts';
import type { Block } from './run';

const atlas = fixtureWorld.computers[0]!;
const [first, second] = fixtureWorld.realms;

function show(realm: string, b: Block, setRealm?: (id: string) => void) {
  queryClient.clear();
  const rows = fixtureWorld.computers.map((c) => (c.id === atlas.id ? { ...c, realm_ids: [first!.id, second!.id] } : c));
  bootFixtureCore({ realm, rules: [reply(containersRoute, () => ({ status: 200, body: { data: { computers: rows } } }))] });
  const shell: ShellData = { realms: [], realmId: realm, computers: [], ...(setRealm ? { setRealm } : {}) };
  return render(<QueryClientProvider client={queryClient}><ShellDataProvider value={shell}><RealmWay b={b} /></ShellDataProvider></QueryClientProvider>);
}
const REALM: Block = { key: 'realm', act: 'none' };

it('under one realm: one press shows all realms', async () => {
  const setRealm = vi.fn();
  show(first!.id, REALM, setRealm);
  await userEvent.click(await screen.findByRole('button', { name: pickWords.all }));
  expect(setRealm.mock.calls).toEqual([['all']]);
  expect(screen.queryByRole('group', { name: pickWords.pick })).toBeNull();
});

it('under All realms: the computer\'s realms stand there, and a press shows that one', async () => {
  const setRealm = vi.fn();
  show('all', REALM, setRealm);
  const group = await screen.findByRole('group', { name: pickWords.pick });
  await waitFor(() => expect(within(group).getAllByRole('button').map((b) => b.textContent?.trim())).toEqual([first!.name, second!.name]));
  await userEvent.click(within(group).getByRole('button', { name: second!.name }));
  expect(setRealm.mock.calls).toEqual([[second!.id]]);
  expect(screen.queryByRole('button', { name: pickWords.all })).toBeNull();
});

it('where this sign-in cannot switch, and for another refusal, there is nothing to press', () => {
  const fixed = show(first!.id, REALM);
  expect(screen.queryByRole('button')).toBeNull();
  fixed.unmount();
  show(first!.id, { key: 'noAnswer', act: 'retry' }, vi.fn());
  expect(screen.queryByRole('button')).toBeNull();
});
