// The first sentence of an empty panel says whether the agent asks before it acts, so it must say what the switch below it
// shows: Allow everything is on from the start, and a person can switch it at any time. While that is not known it promises
// neither.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bootFixtureCore, chooseComputer, fixtureWorld } from '@core';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { AskPanel } from './AskPanel';
import type { AskEngine } from './engine';
import { allEngines, resetRegistryForTests } from './registry';
import strings from './strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };

beforeEach(() => { localStorage.clear(); resetApproversForTests(); });
afterEach(() => { cleanup(); resetRegistryForTests(); resetApproversForTests(); });

async function open(): Promise<AskEngine> {
  bootFixtureCore({});
  act(() => { chooseComputer(atlas); });
  const router = createRouter({ routeTree: createRootRoute({ component: AskPanel }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => {
    render(<ShellDataProvider value={shell}><main id="hub-main"><RouterProvider router={router} /></main></ShellDataProvider>);
    await router.load();
  });
  return allEngines().find((e) => e.slot.computer === atlas.id)!;
}
const greeting = () => screen.getByRole('heading', { name: strings['ask.firstTitle'].replace('{{computer}}', 'atlas') }).nextElementSibling?.textContent ?? '';
const ASKS = /asks before/;
const NEVER = /without asking/;
const toggle = () => screen.findByRole('switch', { name: 'Allow everything' });

describe('the greeting and Allow everything', () => {
  it('on from the start: says it works without asking, and never that it asks', async () => {
    await open();
    expect(await toggle()).toBeChecked();
    expect(greeting()).toMatch(NEVER);
    expect(greeting()).not.toMatch(ASKS);
  });

  it('changes with the switch, both ways', async () => {
    await open();
    await userEvent.click(await toggle());
    await waitFor(async () => expect(await toggle()).not.toBeChecked());
    expect(greeting()).toMatch(ASKS);
    expect(greeting()).not.toMatch(NEVER);
    // On asks once more; until it is confirmed the agent still asks, and the sentence says so.
    await userEvent.click(await toggle());
    const dialog = await screen.findByRole('alertdialog');
    expect(greeting()).toMatch(ASKS);
    await userEvent.click(within(dialog).getByRole('button', { name: strings['ask.autoConfirmGo'] }));
    await waitFor(async () => expect(await toggle()).toBeChecked());
    expect(greeting()).toMatch(NEVER);
    expect(greeting()).not.toMatch(ASKS);
  });

  it('not known: promises neither', async () => {
    const eng = await open();
    await toggle();
    eng.autoShown = () => null;
    await act(async () => { (eng as unknown as { publish(): void }).publish(); await Promise.resolve(); });
    expect(greeting()).toMatch(/builds, runs and fixes things/);
    expect(greeting()).not.toMatch(ASKS);
    expect(greeting()).not.toMatch(NEVER);
  });
});
