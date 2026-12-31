// The first sentence of an empty panel says when the agent does not ask before it acts, so it must say what the control in the message
// box shows: Allow everything is on from the start, and a person can change it at any time. Once it asks, and while that is not known,
// the sentence promises nothing.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bootFixtureCore, chooseComputer, CoreQueryProvider, fixtureWorld } from '@core';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { AskPanel } from './AskPanel';
import type { AskEngine } from './engine';
import { allEngines, resetRegistryForTests } from './registry';
import modes from '@kit/agent/ApprovalMode.strings.en.json';
import strings from './panel.strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };

beforeEach(() => { localStorage.clear(); resetApproversForTests(); });
afterEach(() => { cleanup(); resetRegistryForTests(); resetApproversForTests(); });

async function open(): Promise<AskEngine> {
  bootFixtureCore({});
  act(() => { chooseComputer(atlas); });
  const router = createRouter({ routeTree: createRootRoute({ component: AskPanel }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => {
    render(<ShellDataProvider value={shell}><main id="hub-main"><CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider></main></ShellDataProvider>);
    await router.load();
  });
  return allEngines().find((e) => e.slot.computer === atlas.id)!;
}
const greeting = () => screen.getByRole('heading', { name: strings['empty.title'] }).nextElementSibling?.textContent ?? '';
const WORKS = strings['empty.line'].replace('{{computer}}', 'atlas');
const NEVER = strings['empty.auto'];
const mode = (state: string) => screen.findByRole('button', { name: `Approvals: ${state}` });
const choose = async (from: string, to: string) => { fireEvent.click(await mode(from)); fireEvent.click(await screen.findByRole('menuitemradio', { name: new RegExp(`^${to}`) })); };
const EVERYTHING = modes['am.state.everything'], NEEDED = modes['am.state.default'];

describe('the greeting and Allow everything', () => {
  it('on from the start: says that it does not ask first', async () => {
    await open();
    expect(await mode(EVERYTHING)).toBeInTheDocument();
    expect(greeting()).toBe(`${WORKS} ${NEVER}`);
  });

  it('changes with the control, both ways', async () => {
    await open();
    await choose(EVERYTHING, NEEDED);
    expect(await mode(NEEDED)).toBeInTheDocument();
    expect(greeting()).toBe(WORKS);
    // On asks once more; until it is confirmed the agent still asks, and the sentence promises nothing.
    await choose(NEEDED, EVERYTHING);
    const dialog = await screen.findByRole('alertdialog');
    expect(greeting()).toBe(WORKS);
    fireEvent.click(within(dialog).getByRole('button', { name: /^Allow everything/ }));
    await waitFor(() => expect(greeting()).toBe(`${WORKS} ${NEVER}`));
    expect(await mode(EVERYTHING)).toBeInTheDocument();
  });

  it('not known: promises nothing', async () => {
    const eng = await open();
    await mode(EVERYTHING);
    eng.autoShown = () => null;
    await act(async () => { (eng as unknown as { publish(): void }).publish(); await Promise.resolve(); });
    expect(greeting()).toBe(WORKS);
  });
});
