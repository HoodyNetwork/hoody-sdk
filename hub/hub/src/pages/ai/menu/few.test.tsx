// A Bot with many agents in the left menu: at most three stand under it, those that need the person first, and one row leads to all of
// them on the Bot's page Tasks with the number the Bot itself gives.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness for the menu, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { bootFixtureCore, botKeyOf, chooseComputer, fixtureWorld, queryClient } from '@core';
import type { ShellData } from '@kit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
import '@app/fixtures';
import { ChatsMenu } from '../menu';
import { chatRules, manyAgentsWorld } from '../parts/fixtures.chats';
import { crewCounts } from '../parts/sampleAgents';
import { fewOf, KIDS_MAX, type MenuBot, type MenuChat } from './list.logic';

const kid = (id: string, state: 'needs' | 'working' | 'rest', at: number) => ({ id, row: { at, group: state === 'needs' ? 'needs' : 'today', mark: state === 'working' ? 'running' : null } }) as unknown as MenuChat;
const ids = (list: readonly MenuChat[]) => list.map((c) => c.id);

describe('which agents stand under a Bot', () => {
  const crew = [kid('r1', 'rest', 99), kid('w-old', 'working', 10), kid('n-old', 'needs', 1), kid('w-new', 'working', 50), kid('n-new', 'needs', 2), kid('w-mid', 'working', 30)];

  it('those that need the person, then those at work, each newest first, never more than three', () => {
    expect(ids(fewOf(crew, undefined))).toEqual(['n-new', 'n-old', 'w-new']);
    expect(ids(fewOf(crew.filter((c) => c.row.group !== 'needs'), undefined))).toEqual(['w-new', 'w-mid', 'w-old']);
  });

  it('a resting one never stands beside those at work, and the newest ones do where nothing else does', () => {
    expect(ids(fewOf([kid('r1', 'rest', 99), kid('w', 'working', 1)], undefined))).toEqual(['w']);
    expect(ids(fewOf([1, 2, 3, 4].map((n) => kid('r' + n, 'rest', n)), undefined))).toEqual(['r4', 'r3', 'r2']);
    expect(fewOf([], undefined)).toEqual([]);
  });

  it('the open one is always among them, in the last place, and there are still three', () => {
    expect(ids(fewOf(crew, 'r1'))).toEqual(['n-new', 'n-old', 'r1']);
    expect(ids(fewOf(crew, 'n-old'))).toEqual(['n-new', 'n-old', 'w-new']);
    expect(ids(fewOf([kid('w', 'working', 1), kid('r', 'rest', 2)], 'r'))).toEqual(['w', 'r']);
  });

  it('while the pointer is on the list they keep their places, one that is gone too, until another is opened', () => {
    const shown = ['n-old', 'w-old', 'w-mid'].map((id) => crew.find((c) => c.id === id)!);
    expect(fewOf(crew, undefined, shown)).toEqual(shown);
    expect(fewOf(crew.filter((c) => c.id !== 'w-old'), undefined, shown)).toEqual(shown);
    expect(ids(fewOf(crew, 'r1', shown))).toContain('r1');
  });
});

const SLOW = { timeout: 15_000 };
describe('in the menu', { timeout: 30_000 }, () => {
  const atlas = fixtureWorld.computers[0]!, realm = fixtureWorld.realms[0]!.id;
  const bot = (id: string, says: Partial<MenuBot> = {}): MenuBot => ({ key: botKeyOf(atlas.id, realm, id), name: id, href: `/bots?sel=${id}`, computer: atlas.id, computerName: atlas.name, role: '', ask: '', at: 1, waiting: false, running: false, ...says });
  const counts = (id: string) => { const c = crewCounts(id); return { open: c.open_delegates, needs: c.waiting_delegates, tasks: c.working_delegates }; };

  async function show(one: MenuBot) {
    bootFixtureCore({ rules: chatRules({ world: manyAgentsWorld(), computersOnly: [atlas.name] }), realm: 'all' });
    act(() => chooseComputer(atlas));
    const Menu = () => <ChatsMenu query="" path="/bots" search={{ sel: one.key }} go={() => {}} follow={() => {}} flags={{ has: () => false, toggle: () => {} }} touch={false} bots={[one]} show="all" />;
    const router = createRouter({ routeTree: createRootRoute({ component: Menu }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
    const shell = { realms: [], realmId: 'all', computers: [{ id: atlas.id, name: atlas.name, running: true }] } as unknown as ShellData;
    await act(async () => {
      render(<ShellDataProvider value={shell}><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></ShellDataProvider>);
      await router.load();
    });
    // Looked for each time: the Bot goes to another group once its chats are read, and its list is drawn anew there.
    const name = `Tasks of ${one.name}`;
    await screen.findByRole('list', { name }, SLOW);
    return { rows: () => within(screen.getByRole('list', { name })).getAllByRole('link') };
  }
  afterEach(() => { cleanup(); queryClient.clear(); });

  it('30 agents: three rows, then the way to all of them with how many need the person', async () => {
    const { rows } = await show(bot('chief', counts('chief')));
    await waitFor(() => expect(rows()).toHaveLength(KIDS_MAX + 1), SLOW);
    expect(rows().slice(0, 3).every((r) => /Needs you/.test(r.textContent ?? ''))).toBe(true);
    expect(rows()[3]).toHaveTextContent('All 30 tasks');
    expect(rows()[3]).toHaveTextContent('4 need you');
    expect(rows()[3]).toHaveAttribute('href', '/bots?sel=chief&tab=work');
  });

  it('the open Bot has the mark of the open page on its figure, and its agents right under the figures, once', async () => {
    const { rows } = await show(bot('chief', counts('chief')));
    await waitFor(() => expect(rows()).toHaveLength(KIDS_MAX + 1), SLOW);
    expect([...document.querySelectorAll('[aria-current="page"]')]).toEqual([within(screen.getByRole('region', { name: 'Your Bots' })).getByRole('link', { name: /^chief/ })]);
    expect(screen.getAllByRole('list', { name: 'Tasks of chief' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'What is under chief' })).toBeNull();
  });

  it('200 agents: the number is the Bot\'s own, also while the older chats are not read', async () => {
    const { rows } = await show(bot('scout', counts('scout')));
    await waitFor(() => expect(rows().at(-1)).toHaveTextContent('All 200 tasks'), SLOW);
    expect(rows().length).toBeLessThanOrEqual(KIDS_MAX + 1);
    expect(rows().at(-1)).not.toHaveTextContent('need');
  });

  it('a Bot that does not say how many, with chats still to be read: the row names no number', async () => {
    const { rows } = await show(bot('scout'));
    await waitFor(() => expect(rows().at(-1)).toHaveTextContent(/^All tasks$/), SLOW);
  });
});
