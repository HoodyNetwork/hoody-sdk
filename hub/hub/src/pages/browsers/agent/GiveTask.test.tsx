// "Ask an agent" for several browsers, one agent each, when a start in the middle does not go through: those that started keep their agent,
// the reason is said, and the next press starts only the rest. A browser never gets a second agent. The window is the real one; only the
// start itself is played by hand.
import { bootFixtureCore, chooseComputer, fixtureWorld, queryClient } from '@core';
import { provideActiveConversations, type StartOpts, type StartPhase, type StartState, type Starter } from '@kit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a router harness for the window's links, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newChatRules } from '../../ai/new/fixtures';
import { selection, type Item, type Machine } from '../logic';
import { GiveTask } from './GiveTask';
import strings from './strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const REALM = fixtureWorld.realms[0]!.id;
const machine: Machine = { id: atlas.id, name: 'atlas', project_id: atlas.project_id, server_name: atlas.server_name ?? '', status: 'running' };
const item = (index: number): Item => ({
  computer: machine, index, id: selection({ computer: machine, index }), host: { ...atlas } as unknown as Item['host'], country: null, entry: undefined,
  available: true, tone: 'on', rank: 0, state: '', site: '', time: '', board: undefined,
});

function handStarter() {
  const subs = new Set<() => void>();
  let state: StartState = { door: { ok: true }, phase: { k: 'none' } };
  const starts: { text: string; opts: StartOpts }[] = [];
  const set = (phase: StartPhase) => { state = { ...state, phase }; for (const f of [...subs]) f(); };
  const starter: Starter = {
    state: () => state,
    subscribe: (f) => { subs.add(f); return () => { subs.delete(f); }; },
    start: (text, opts) => {
      if (state.phase.k !== 'none' && state.phase.k !== 'notSent') return false;
      starts.push({ text, opts });
      set({ k: 'starting' });
      return true;
    },
    check: () => undefined,
    settle: (shown) => { if (shown !== state.phase) return false; set({ k: 'none' }); return true; },
    release: () => undefined,
  };
  provideActiveConversations({ open: () => null, starter: () => starter });
  return { starts, phase: (p: StartPhase) => act(() => set(p)) };
}

const opened = (sid: string): StartPhase => ({ k: 'opened', ref: { computer: `atlas.${atlas.id.slice(-4)}`, realm: REALM, sid } });
/** The browser numbers a start's message names. */
const numbers = (text: string) => [...text.matchAll(/browser number (\d+)/gu)].map((m) => Number(m[1]));

async function open() {
  bootFixtureCore({ rules: newChatRules({}) });
  act(() => chooseComputer(atlas));
  const hand = handStarter();
  const close = vi.fn(), given = vi.fn();
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <GiveTask rows={[item(1), item(2), item(3)]} close={close} given={given} /> }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await act(async () => {
    render(
      <ShellDataProvider value={{ realms: [], realmId: REALM, computers: [{ id: atlas.id, name: 'atlas', running: true }] } as never}>
        <QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>
      </ShellDataProvider>,
    );
    await router.load();
  });
  await userEvent.click(await screen.findByText(strings['how.each']));
  const box = screen.getByRole('textbox', { name: strings.box });
  await userEvent.type(box, 'Look for dead links');
  await userEvent.type(box, '{Enter}');
  await waitFor(() => expect(hand.starts).toHaveLength(1));
  expect(numbers(hand.starts[0]!.text)).toEqual([1]);
  hand.phase(opened('s-1'));
  await waitFor(() => expect(hand.starts).toHaveLength(2));
  expect(numbers(hand.starts[1]!.text)).toEqual([2]);
  return { hand, box, close, given };
}

async function finish({ hand, close, given }: Awaited<ReturnType<typeof open>>) {
  await waitFor(() => expect(hand.starts).toHaveLength(3));
  expect(numbers(hand.starts[2]!.text)).toEqual([2]);
  hand.phase(opened('s-2'));
  await waitFor(() => expect(hand.starts).toHaveLength(4));
  expect(numbers(hand.starts[3]!.text)).toEqual([3]);
  expect(close).not.toHaveBeenCalled();
  hand.phase(opened('s-3'));
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
  expect(given).toHaveBeenCalledTimes(1);
  expect(hand.starts).toHaveLength(4);
}

afterEach(() => { cleanup(); provideActiveConversations(null); queryClient.clear(); localStorage.clear(); });

describe('One agent for each browser, and the second start fails', () => {
  it('says the reason and how many started; "Try again" starts only the rest', async () => {
    const w = await open();
    w.hand.phase({ k: 'notSent', why: 'The plan is used up.' });
    expect(await screen.findByText(strings.notSentWhy.replace('{{why}}', 'The plan is used up.'))).toBeVisible();
    expect(screen.getByText('1 of 3 agents started')).toBeVisible();
    expect(w.hand.starts).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: strings.again }));
    await finish(w);
  });

  it('leaves out the one that started, also when the words were changed before the next press', async () => {
    const w = await open();
    w.hand.phase({ k: 'notSent', why: 'The plan is used up.' });
    await userEvent.type(w.box, ' and list them');
    await userEvent.type(w.box, '{Enter}');
    await finish(w);
    expect(w.hand.starts[2]!.text).toContain('Look for dead links and list them');
  });

  it('leaves it out too after a lost answer was let go', async () => {
    const w = await open();
    w.hand.phase({ k: 'unknown' });
    await userEvent.click(await screen.findByRole('button', { name: strings.stop }));
    expect(w.hand.starts).toHaveLength(2);
    await userEvent.type(w.box, '{Enter}');
    await finish(w);
  });
});
