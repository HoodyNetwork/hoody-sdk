// A suggestion of an empty panel never takes what the person typed: it goes after it, on a new line. Another suggestion pressed
// right after it takes the first one's place, not the person's words.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bootFixtureCore, chooseComputer, fixtureWorld } from '@core';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { AskPanel } from './AskPanel';
import { resetRegistryForTests } from './registry';
import strings from './strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };

beforeEach(() => { localStorage.clear(); resetApproversForTests(); });
afterEach(() => { cleanup(); resetRegistryForTests(); resetApproversForTests(); });

async function open(): Promise<HTMLTextAreaElement> {
  bootFixtureCore({});
  act(() => { chooseComputer(atlas); });
  const router = createRouter({ routeTree: createRootRoute({ component: AskPanel }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => {
    render(<ShellDataProvider value={shell}><main id="hub-main"><RouterProvider router={router} /></main></ShellDataProvider>);
    await router.load();
  });
  return screen.getByRole<HTMLTextAreaElement>('textbox');
}
const press = async (label: string) => userEvent.click(await screen.findByText(label));

describe('a suggestion of an empty panel', () => {
  it('goes after what was typed; the next one takes its place, never the typed words', async () => {
    const box = await open();
    fireEvent.change(box, { target: { value: 'Only the web server, please' } });
    await press(strings['ask.s.running.l']);
    expect(box).toHaveValue(`Only the web server, please\n${strings['ask.s.running.p']}`);
    await press(strings['ask.s.space.l']);
    expect(box).toHaveValue(`Only the web server, please\n${strings['ask.s.space.p']}`);
  });

  it('fills an empty box alone', async () => {
    const box = await open();
    await press(strings['ask.s.running.l']);
    expect(box).toHaveValue(strings['ask.s.running.p']);
  });
});
