// The menu's chat list beside a page that is just being drawn: the first reading of the computers' chats waits for a quiet moment of the
// browser, a list that comes back waits for nothing, and the menu drawn anew around it does not draw it. Real core on the fixture transport.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness for the menu, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bootFixtureCore, chooseComputer, fixtureWorld, queryClient, type FixtureRequest } from '@core';
import type { ShellData } from '@kit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
import '@app/fixtures';
import { ChatsMenu } from '../menu';
import { createParts, GATHER_MS, type Part } from '../parts/AllReads';
import { chatRules, chatWorld } from '../parts/fixtures.chats';
import { setMenuScope } from './menuScope';

// Asked once at each draw of the list.
const counted = vi.hoisted(() => ({ draws: 0 }));
vi.mock('../parts/AllReads', async (load) => {
  const real = await load<typeof import('../parts/AllReads')>();
  return { ...real, useAllChats: (...of: Parameters<typeof real.useAllChats>) => { counted.draws++; return real.useAllChats(...of); } };
});

const atlas = fixtureWorld.computers[0]!;
const borealis = fixtureWorld.computers.find((c) => c.name === 'borealis')!;
const [PERSONAL, ACME] = fixtureWorld.realms.map((r) => r.id) as [string, string];
const computers = [atlas, borealis];
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const HERE = 'Fix the sign-up tests', THERE = 'Add an offline mode';
const data: ShellData = { realms: [], realmId: 'all', computers: computers.map((c) => ({ id: c.id, name: c.name, running: true })) as ShellData['computers'] };
const flags = { has: () => false, toggle: () => {} };

let idle: (() => void)[] = [];
let sent: FixtureRequest[] = [];
let again: () => void = () => {};
const went: string[] = [];

async function show() {
  const Menu = () => {
    const [n, set] = useState(0);
    again = () => set((x) => x + 1);
    // As the menu does it: functions and lists of its own at each draw.
    return <ChatsMenu query="" path="/ai/new" search={{}} go={(href) => went.push(`${n} ${href}`)} follow={() => {}} flags={flags} touch={false} bots={[]} show="all" />;
  };
  const router = createRouter({ routeTree: createRootRoute({ component: Menu }), history: createMemoryHistory({ initialEntries: ['/ai/new'] }) });
  await act(async () => {
    render(<ShellDataProvider value={data}><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></ShellDataProvider>);
    await router.load();
  });
}
const quiet = () => act(async () => { for (const f of idle.splice(0)) f(); });
const chatReads = () => sent.filter((r) => r.path.endsWith('/sessions'));

beforeEach(() => {
  idle = []; sent = []; went.length = 0;
  vi.stubGlobal('requestIdleCallback', (f: () => void) => idle.push(f));
  vi.stubGlobal('cancelIdleCallback', (n: number) => { idle[n - 1] = () => {}; });
  setMenuScope('all');
  bootFixtureCore({
    realm: 'all',
    rules: chatRules({
      world: { ...chatWorld(), gates: [], bots: [], sessions: [{ id: 's-atl', realm: PERSONAL, first_message: HERE, last_request_at: ago(50) }],
        elsewhere: { [borealis.id]: [{ id: 's-bor', realm: ACME, first_message: THERE, last_request_at: ago(90) }] } },
      computersOnly: computers.map((c) => c.name), onSend: (r) => sent.push(r),
    }),
  });
  act(() => chooseComputer(atlas));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('asks for no chat before the browser has a quiet moment, then for all; coming back it asks at once', async () => {
  await show();
  await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
  expect(chatReads()).toEqual([]);
  expect(idle.length).toBeGreaterThan(0);
  await quiet();
  expect(await screen.findByText(HERE)).toBeInTheDocument();
  expect(await screen.findByText(THERE)).toBeInTheDocument();
  expect(chatReads().length).toBeGreaterThanOrEqual(2);
  cleanup();
  idle = [];
  await show();
  await waitFor(() => expect(screen.getByText(HERE)).toBeInTheDocument());
  expect(idle).toEqual([]);
});

it('the menu drawn anew with the same content does not draw the list, and a press calls the latest function', async () => {
  await show();
  await quiet();
  const row = await screen.findByText(HERE);
  await screen.findByText(THERE);
  await act(async () => { await new Promise((r) => setTimeout(r, 3 * GATHER_MS)); });
  counted.draws = 0;
  act(() => again());
  act(() => again());
  expect(counted.draws).toBe(0);
  await userEvent.click(row);
  expect(went.map((x) => x.split(' ')[0])).toEqual(['2']);
});

it('the changes of several computers are told together, the first at once and none is lost', () => {
  vi.useFakeTimers();
  try {
    const parts = createParts();
    let told = 0;
    parts.subscribe(() => { told++; });
    const part = (why: string): Part => ({ feed: { why, live: false } as unknown as Part['feed'], read: null });
    parts.put('a', part('one'));
    expect(told).toBe(1);
    for (const id of ['b', 'c', 'd']) parts.put(id, part('one'));
    expect(told).toBe(1);
    vi.advanceTimersByTime(GATHER_MS);
    expect(told).toBe(2);
    expect(parts.get('d')?.feed.why).toBe('one');
    vi.advanceTimersByTime(5 * GATHER_MS);
    expect(told).toBe(2);
    parts.put('a', part('two'));
    expect(told).toBe(3);
  } finally {
    vi.useRealTimers();
  }
});
