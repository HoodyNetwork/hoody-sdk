// The dock's line over a chat it cannot read: an agent that answered, but not for this conversation (404), is never "Can't reach
// the agent"; the line speaks of the chat. Try again stands beside both. Through the real AskPanel on the fixture core.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bootFixtureCore, chooseComputer, CoreQueryProvider, fixtureWorld } from '@core';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { AskPanel } from './AskPanel';
import type { Snapshot } from './engine';
import { allEngines, resetRegistryForTests } from './registry';
import strings from './strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };
const AGENT = strings['ask.unreachable'].replace('{{computer}}', 'atlas');
const CHAT = strings['ask.goneOrUnreachable'];

beforeEach(() => { resetApproversForTests(); });
afterEach(() => { cleanup(); resetRegistryForTests(); resetApproversForTests(); });

it.each([
  ['the agent answers, but not for this chat', { k: 'unreachable', chat: true }, CHAT, AGENT],
  ['the agent does not answer', { k: 'unreachable' }, AGENT, CHAT],
] as [string, Snapshot['band'], string, string][])('%s: the line says that, with Try again', async (_name, band, says, never) => {
  bootFixtureCore({});
  act(() => { chooseComputer(atlas); });
  const router = createRouter({ routeTree: createRootRoute({ component: AskPanel }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => {
    render(<ShellDataProvider value={shell}><main id="hub-main"><CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider></main></ShellDataProvider>);
    await router.load();
  });
  const eng = allEngines().find((e) => e.slot.computer === atlas.id)!;
  const opens = vi.spyOn(eng, 'open').mockImplementation(() => undefined);
  act(() => { (eng as unknown as { set: (p: Snapshot['phase'], o: Partial<Snapshot>) => void }).set('ready', { band, blocked: null }); });
  expect(screen.getByText(says)).toBeInTheDocument();
  expect(screen.queryByText(never)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: strings['ask.tryAgain'] }));
  expect(opens).toHaveBeenCalledTimes(1);
});
