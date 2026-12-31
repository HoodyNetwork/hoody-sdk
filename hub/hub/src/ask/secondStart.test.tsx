// Two starts from pages right after each other: the second one waits until the page of the first has heard how it went, so the first is not
// reported as uncertain because of it, and then goes out by itself.
import { act, cleanup, render, waitFor } from '@testing-library/react';
// eslint-disable-next-line no-restricted-imports -- a router harness for the panel's links
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bootFixtureCore, chooseComputer, fixtureWorld, queryClient } from '@core';
import { setAskForFixtures, startAgentConversation } from '@kit';
import { dropAskDraft } from '@kit/ask';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { AskPanel } from './AskPanel';
import { AskEngine, type StartOutcome } from './engine';
import { setPanelView } from './panelView';
import { allEngines, resetRegistryForTests } from './registry';

const atlas = fixtureWorld.computers[0]!;
beforeEach(() => { localStorage.clear(); resetApproversForTests(); setAskForFixtures(true); act(() => { setPanelView({ k: 'new' }); }); });
afterEach(() => { cleanup(); dropAskDraft(); vi.restoreAllMocks(); setAskForFixtures(false); resetRegistryForTests(); resetApproversForTests(); });

const other = fixtureWorld.computers.find((c) => c.name === 'borealis')!;
/** The panel on atlas, with one start on its way and one that waits for it. Nothing here reaches an agent. */
async function oneOutOneWaiting() {
  const shell: ShellData = { realms: [], realmId: 'r1', computers: [atlas, other].map((c) => ({ id: c.id, name: c.name, running: true, lifecycle: 'running' })) as ShellData['computers'] };
  bootFixtureCore({});
  act(() => { chooseComputer(atlas); });
  vi.spyOn(AskEngine.prototype as unknown as { pumpStart: () => void }, 'pumpStart').mockImplementation(() => undefined);
  const queued = vi.spyOn(AskEngine.prototype, 'queueStart');
  const router = createRouter({ routeTree: createRootRoute({ component: AskPanel }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => {
    render(<ShellDataProvider value={shell}><QueryClientProvider client={queryClient}><main id="hub-main"><RouterProvider router={router} /></main></QueryClientProvider></ShellDataProvider>);
    await router.load();
  });
  const told: string[] = [];
  const ask = (text: string, computer: typeof atlas) => act(() => { startAgentConversation({ text, source: computer.name, computer, onStart: (o) => told.push(`${text}: ${o}`) }); });
  const went = () => queued.mock.calls.map((c) => c[0]);
  ask('one', atlas);
  await waitFor(() => expect(went()).toEqual(['one']), { timeout: 8000 });
  ask('two', atlas);
  expect(told).toEqual([]);
  return { told, ask, went };
}

it('another computer is chosen while a start waits: its page hears that it was not sent, and the next one there goes', async () => {
  const { told, ask, went } = await oneOutOneWaiting();
  act(() => { chooseComputer(other); });
  await waitFor(() => expect(told).toEqual(['two: notSent']), { timeout: 8000 });
  ask('three', other);
  await waitFor(() => expect(went()).toEqual(['one', 'three']), { timeout: 8000 });
  expect(told).toEqual(['two: notSent']);
}, 30000);

it('a start on another computer is not refused by one that waits for the first', async () => {
  const { told, ask, went } = await oneOutOneWaiting();
  ask('three', other);
  await waitFor(() => expect(went()).toEqual(['one', 'three']), { timeout: 8000 });
  expect(told).toEqual(['two: notSent']);
}, 30000);

it('the second start waits for the first one\'s answer, then goes', async () => {
  const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true, lifecycle: 'running' }] as ShellData['computers'] };
  bootFixtureCore({});
  act(() => { chooseComputer(atlas); });
  const router = createRouter({ routeTree: createRootRoute({ component: AskPanel }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => {
    render(<ShellDataProvider value={shell}><QueryClientProvider client={queryClient}><main id="hub-main"><RouterProvider router={router} /></main></QueryClientProvider></ShellDataProvider>);
    await router.load();
  });
  await waitFor(() => expect(allEngines().some((e) => e.slot.computer === atlas.id)).toBe(true), { timeout: 8000 });
  const eng = allEngines().find((e) => e.slot.computer === atlas.id)!;
  // The engine's own queue, without an agent behind it: what stands here is on its way until the test ends it.
  const inside = eng as unknown as { pumpStart: () => void; endStart: (o: StartOutcome) => void };
  vi.spyOn(inside, 'pumpStart').mockImplementation(() => undefined);
  const queued = vi.spyOn(eng as AskEngine, 'queueStart');
  const told: string[] = [];
  const ask = (text: string) => act(() => { startAgentConversation({ text, source: 'atlas', computer: atlas, onStart: (o) => told.push(`${text}: ${o}`) }); });
  ask('one');
  await waitFor(() => expect(queued).toHaveBeenCalledTimes(1), { timeout: 8000 });
  ask('two');
  expect(queued).toHaveBeenCalledTimes(1);
  expect(told).toEqual([]);
  act(() => inside.endStart('sent'));
  await waitFor(() => expect(queued).toHaveBeenCalledTimes(2));
  expect(told).toEqual(['one: sent']);
  act(() => inside.endStart('sent'));
  expect(told).toEqual(['one: sent', 'two: sent']);
}, 30000);
