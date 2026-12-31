// An action never goes to another computer than the one the person means. Each case proves it for a link that does
// not name its computer, with only a name and four characters in it, and a press.
//
// | Page | How the wrong computer came in | Must |
// |---|---|---|
// | Schedules | a kept link to B, opened while the top bar shows A | Run now, Pause and Delete go to B |
// | Logs | the same link | the page shows B, not A |
// | Computers | two computers with one name and the same last four characters | ticking one and Stop goes to that one alone (a press opens the one pressed: pages/computers/twins.test.tsx) |
import { answers, chooseComputer, containersRoute, CoreQueryProvider, fixtureWorld, reply, useCurrentComputer } from '@core';
import { act, renderHook, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computers as sample } from '../pages/computers/fixtures';
import computers from '../pages/computers/page';
import allStrings from '../pages/computers/parts/inside/all/strings.en.json';
import type * as OpsModule from '../pages/computers/parts/ops';
import computersStrings from '../pages/computers/strings.en.json';
import type { Computer } from '../pages/computers/types';
import logs from '../pages/logs/page';
import type * as SchedulesData from '../pages/schedules/data';
import schedulesFixtures from '../pages/schedules/fixtures';
import type { RawSchedules } from '../pages/schedules/logic';
import { opsStore } from '../pages/schedules/parts/ops';
import schedules from '../pages/schedules/page';
import strings from '../pages/schedules/strings.en.json';

const raw = (schedulesFixtures.states.many.schedules as { data: RawSchedules }).data;
const w = vi.hoisted(() => ({ to: [] as string[], stops: [] as string[] }));
vi.mock('../pages/schedules/data', async (orig) => {
  const real = await orig<typeof SchedulesData>();
  return {
    ...real,
    // Every computer has the same rows: only where a press goes tells them apart.
    useSchedules: () => ({ data: raw, isPending: false, error: null, refetch: async () => ({ data: raw }) }),
    useAct: () => { const to = real.useComputerKey(); return async () => { w.to.push(to); return { outcome: 'done' }; }; },
  };
});
vi.mock('../pages/computers/parts/ops', async (orig) => {
  const m = await orig<typeof OpsModule>();
  return {
    ...m,
    useLifecycleOps: (reload: () => Promise<unknown>) => {
      const o = m.useLifecycleOps(reload);
      return { ...o, run: (c: Computer, op: Parameters<typeof o.run>[1]) => { w.stops.push(`${op} ${c.id}`); return o.run(c, op); } };
    },
  };
});

const [A, B] = fixtureWorld.computers as unknown as [typeof fixtureWorld.current, typeof fixtureWorld.current];
const LONG = { timeout: 20_000 };
const list = (rows: readonly unknown[]) => [reply(containersRoute, answers.ok({ data: { computers: [...rows], pagination: { totalPages: 1 } } }), { when: (r) => r.query.include_expired !== 'true' })];
const toB = `computer=${encodeURIComponent(`${B.name}.${B.id.slice(-4)}`)}`;
const shown = () => renderHook(() => useCurrentComputer()?.container.id, { wrapper: CoreQueryProvider }).result;

beforeEach(() => { w.to.length = 0; w.stops.length = 0; opsStore.reset(); act(() => void chooseComputer(A)); });
afterEach(() => { act(() => void chooseComputer(A)); });

describe('a kept link to B while the top bar shows A', () => {
  const press: Record<string, () => Promise<void>> = {
    'Run now': async () => { await userEvent.click((await screen.findAllByRole('button', { name: strings['action.runNow'] }, LONG)).at(-1)!); },
    Pause: async () => { await userEvent.click(await within(await screen.findByRole('region', { name: 'Details' }, LONG)).findByRole('switch', {}, LONG)); },
    Delete: async () => {
      await userEvent.click((await screen.findAllByRole('button', { name: /More actions/ }, LONG))[0]!);
      await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(strings['action.delete']) }));
      await screen.findByText('Delete sync-assets?');
      await userEvent.click(screen.getAllByRole('button', { name: strings['action.delete'] }).at(-1)!);
    },
  };
  it.each(Object.keys(press))('Schedules: %s goes to B', async (what) => {
    await renderPage(schedules, { realm: 'all', rules: list([A, B]), path: `/schedules?${toB}&sel=cron%3Auser%2Fa3` });
    await press[what]!();
    await waitFor(() => expect(w.to).toHaveLength(1), LONG);
    expect(w.to).toEqual([B.id]);
  }, 60_000);

  it('Logs: the page shows B', async () => {
    await renderPage(logs, { realm: 'all', rules: list([A, B]), path: `/logs?${toB}` });
    // The hook is drawn once, before waitFor: drawn inside it, it changes the document and makes waitFor look again at once, without end.
    const now = shown();
    await waitFor(() => expect(now.current).toBe(B.id), { timeout: 8000 });
  }, 60_000);
});

describe('Computers: two with one name and the same last four characters', () => {
  const ONE = sample.find((c) => c.name === 'borealis')!;
  const TWO: Computer = { ...ONE, id: `${'d'.repeat(20)}${ONE.id.slice(-4)}` };
  // By their place in the list, whatever a row calls itself.
  const rows = () => [...document.querySelectorAll<HTMLElement>('tr[data-row-id]')].filter((r) => within(r).queryAllByText(ONE.name).length > 0);
  async function openList() {
    await renderPage(computers, { path: '/computers', rules: list([ONE, TWO]) });
    await screen.findAllByText(ONE.name, {}, LONG);
    await userEvent.click(screen.getByRole('radio', { name: /^List$/i }));
    await waitFor(() => expect(rows()).toHaveLength(2), LONG);
  }

  it('ticking one and Stop goes to one computer, the ticked one', async () => {
    await openList();
    // The boxes come with "Select computers".
    await userEvent.click(screen.getByRole('button', { name: allStrings.more }));
    await userEvent.click(await screen.findByRole('menuitem', { name: allStrings.pick }));
    await userEvent.click(within(rows()[1]!).getByRole('checkbox'));
    expect(rows().map((r) => within(r).getByRole<HTMLInputElement>('checkbox').checked)).toEqual([false, true]);
    await userEvent.click(await screen.findByRole('button', { name: computersStrings['bulk.stop'] }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: computersStrings['menu.stop'] }));
    expect(w.stops).toHaveLength(1);
  }, 60_000);
});
