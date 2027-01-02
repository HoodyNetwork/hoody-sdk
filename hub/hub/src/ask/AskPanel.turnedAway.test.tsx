// A message the agent turned away goes back into the panel's box while that is empty. Beside other words it waits at its row, and a reload
// of the tab finds it behind them. The focus stays where the person is, and nothing is sent.
// drawn: what stands in the panel's box, and that the focus stays where the person is, exists only in a drawn panel
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bootFixtureCore, chooseComputer, CoreQueryProvider, fixtureWorld } from '@core';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { resetQueuedForTests, setQueued } from '@kit/agent/queuedSend';
import { AskPanel } from './AskPanel';
import { heldKey } from './Composer';
import { draftGet, purgeDrafts, reloadForTests } from './drafts';
import { allEngines, resetRegistryForTests, slotKey } from './registry';

const atlas = fixtureWorld.computers[0]!;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };

beforeEach(() => { sessionStorage.clear(); resetApproversForTests(); });
afterEach(() => { cleanup(); purgeDrafts(null); resetRegistryForTests(); resetApproversForTests(); resetQueuedForTests(); });

const box = () => screen.getByRole('textbox') as HTMLTextAreaElement;
/** The panel over an engine that turned these messages away. */
async function panel() {
  bootFixtureCore({});
  act(() => { chooseComputer(atlas); });
  const router = createRouter({ routeTree: createRootRoute({ component: () => <><button type="button">elsewhere</button><AskPanel /></> }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => {
    render(<ShellDataProvider value={shell}><main id="hub-main"><CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider></main></ShellDataProvider>);
    await router.load();
  });
  const eng = allEngines().find((e) => e.slot.computer === atlas.id)! as any;
  const send = vi.spyOn(eng, 'send');
  let waits: { id: string; text: string; fits: boolean }[] = [];
  eng.turnedAway = () => waits;
  eng.takeBack = (id: string) => { const at = waits.find((w) => w.id === id); waits = waits.filter((w) => w !== at); return at?.text ?? null; };
  const away = (...rows: { text: string; fits?: boolean }[]) => act(async () => { waits = rows.map((r, i) => ({ id: 'u' + i, fits: true, ...r })); eng.publish(); await Promise.resolve(); });
  return { eng, send, away, key: slotKey(eng.slot) as string };
}

it('comes into the empty box, in order, without taking the focus or sending', async () => {
  const p = await panel();
  const elsewhere = screen.getByText('elsewhere');
  elsewhere.focus();
  await p.away({ text: 'First' }, { text: 'Second' });
  expect(box().value).toBe('First\nSecond');
  expect(elsewhere).toHaveFocus();
  expect(p.send).not.toHaveBeenCalled();
  reloadForTests();
  expect(draftGet(p.key)).toBe('First\nSecond');
});

it('never beside what is typed there; a reload finds it behind those words', async () => {
  const p = await panel();
  await act(async () => { fireEvent.change(box(), { target: { value: 'Something else' } }); });
  await p.away({ text: 'Keep these words' });
  expect(box().value).toBe('Something else');
  reloadForTests();
  expect(draftGet(p.key)).toBe('Something else\n\nKeep these words');
});

it('while the box holds a message for later, none comes: it would go out by itself', async () => {
  const p = await panel(), q = heldKey(p.eng, p.eng.getSnapshot().conv.sid);
  await act(async () => { setQueued(q, 'on'); });
  await p.away({ text: 'Keep these words' });
  expect(box().value).toBe('');
  await act(async () => { setQueued(q, null); await Promise.resolve(); });
  expect(box().value).toBe('Keep these words');
  expect(p.send).not.toHaveBeenCalled();
});

it('files without room: the row keeps them, the box stays as it is and the engine is not asked', async () => {
  const p = await panel();
  const take = vi.spyOn(p.eng, 'takeBack');
  await p.away({ text: 'Read this', fits: false });
  expect(box().value).toBe('');
  expect(take).not.toHaveBeenCalled();
  reloadForTests();
  expect(draftGet(p.key)).toBe('Read this');
});
