// A link names computer B while the top bar shows A. Whatever is pressed on the page the link opened goes to B's full id, the
// computer the page itself shows, never to A and never to one looked up again by its name. One table for every page that has it:
//
// | Page | Pressed | Read here |
// |---|---|---|
// | Schedules | Delete, asked and confirmed | the computer the change is sent to |
// | Scripts | Run now, asked and confirmed | the script's computer and the one the run is bound to |
// | Files | New folder | the computer the request goes to |
// | Logs | nothing there changes a computer | the computer whose logs the page shows |
//
// With two computers that fit the link, none of the four draws anything to press (LinkedComputer.test.tsx, files/longlist.test.tsx,
// schedules/link.computer.test.tsx). Computers itself: pages/computers/twins.test.tsx.
import { answers, chooseComputer, computerHandle, computerSel,containersRoute, CoreQueryProvider, fixtureWorld, reply, useCurrentComputer } from '@core';
import { act, renderHook, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import files from '../pages/files/page';
import { mkdirRoute } from '../pages/files/routes';
import filesStrings from '../pages/files/strings.en.json';
import logs from '../pages/logs/page';
import type * as SchedulesData from '../pages/schedules/data';
import schedulesFixtures from '../pages/schedules/fixtures';
import type { RawSchedules } from '../pages/schedules/logic';
import { opsStore } from '../pages/schedules/parts/ops';
import schedules from '../pages/schedules/page';
import schedulesStrings from '../pages/schedules/strings.en.json';
import type * as ScriptsData from '../pages/scripts/data';
import scripts from '../pages/scripts/page';
import scriptsStrings from '../pages/scripts/strings.en.json';

const [A, B] = fixtureWorld.computers as unknown as [typeof fixtureWorld.current, typeof fixtureWorld.current];
const raw = (schedulesFixtures.states.many.schedules as { data: RawSchedules }).data;
const w = vi.hoisted(() => ({ to: [] as (string | undefined)[] }));

vi.mock('../pages/schedules/data', async (orig) => {
  const real = await orig<typeof SchedulesData>();
  return {
    ...real,
    // Every computer has the same rows: only where a press goes tells them apart.
    useSchedules: () => ({ data: raw, isPending: false, error: null, refetch: async () => ({ data: raw }) }),
    useAct: () => { const to = real.useComputerKey(); return async () => { w.to.push(to); return { outcome: 'done' }; }; },
  };
});
vi.mock('../pages/scripts/data', async (orig) => {
  const real = await orig<typeof ScriptsData>();
  return {
    ...real,
    useTrigger: () => ({ ...real.useTrigger(), mutateAsync: async (v: { compId: string; target?: { container: { id: string } } }) => { w.to.push(v.compId, v.target?.container.id); return { outcome: 'done' }; } }),
  };
});

const LONG = { timeout: 12_000 };
const rules = [
  reply(containersRoute, answers.ok({ data: { computers: [A, B], pagination: { totalPages: 1 } } }), { when: (r) => r.query.include_expired !== 'true' }),
  reply(mkdirRoute, (r) => { w.to.push(r.target?.container.id); return { status: 201, body: { message: 'Directory created' } }; }),
];
const links = [['an older link', `${B.name}.${B.id.slice(-4)}`], ['a link of now', computerSel(B)]] as const;
const shown = () => renderHook(() => useCurrentComputer()?.container.id, { wrapper: CoreQueryProvider }).result.current;

beforeEach(() => { w.to.length = 0; opsStore.reset(); act(() => void chooseComputer(A)); });
afterEach(() => { act(() => void chooseComputer(A)); });

describe.each(links)('%s to B while the top bar shows A', (_what, link) => {
  const at = (path: string) => `${path}${path.includes('?') ? '&' : '?'}computer=${encodeURIComponent(link)}`;

  it('Schedules: Delete goes to B', async () => {
    await renderPage(schedules, { realm: 'all', rules, path: at('/schedules?sel=cron%3Auser%2Fa3') });
    await userEvent.click((await screen.findAllByRole('button', { name: /More actions/ }, LONG))[0]!);
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(schedulesStrings['action.delete']) }));
    await screen.findByText('Delete sync-assets?');
    await userEvent.click(screen.getAllByRole('button', { name: schedulesStrings['action.delete'] }).at(-1)!);
    await waitFor(() => expect(w.to).toEqual([B.id]), LONG);
    expect(shown()).toBe(B.id);
  }, 40_000);

  it('Files: a new folder is made on B, and the pane names B', async () => {
    await renderPage(files, { realm: 'all', rules, path: at('/files?path=%2Fsrv') });
    const pane = await screen.findByRole('region', { name: filesStrings['pane.a'] }, LONG);
    // With one folder shown its buttons stand in the page's head, beside the name of the place.
    await userEvent.click(await screen.findByRole('button', { name: filesStrings['action.newFolder'] }, LONG));
    const dialog = await screen.findByRole('dialog').catch(() => screen.findByRole('alertdialog'));
    await userEvent.type(within(dialog).getByRole('textbox', { name: filesStrings['name.label'] }), 'made');
    await userEvent.click(within(dialog).getByRole('button', { name: filesStrings['action.create'] }));
    await waitFor(() => expect(w.to).toEqual([B.id]), LONG);
    expect(pane.textContent).toContain(B.name);
  }, 40_000);

  it('Logs: the page shows B\'s logs', async () => {
    const r = await renderPage(logs, { realm: 'all', rules, path: at('/logs') });
    await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('computer'), LONG);
    expect(shown()).toBe(B.id);
  }, 40_000);
});

describe('Scripts, a script of B while the top bar shows A', () => {
  const at = (computer: string) => `/scripts?sel=${encodeURIComponent(`${computerHandle(B)}~daily-digest.ts`)}&tab=overview&computer=${encodeURIComponent(computer)}`;

  it('opened by a link that names B: Run now goes to B', async () => {
    await renderPage(scripts, { realm: 'all', rules, path: at(computerSel(B)) });
    await userEvent.click(await screen.findByRole('button', { name: scriptsStrings['menu.run'] }, LONG));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: scriptsStrings['menu.run'] }));
    await waitFor(() => expect(w.to).toEqual([B.id, B.id]), LONG);
    expect(shown()).toBe(B.id);
  }, 40_000);

  it('opened from the list filtered to B (a handle in the address is the list\'s own filter): Run now is held back, nothing is sent', async () => {
    await renderPage(scripts, { realm: 'all', rules, path: at(computerHandle(B)) });
    const run = await screen.findByRole('button', { name: scriptsStrings['menu.run'] }, LONG);
    expect(run).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(run);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(w.to).toEqual([]);
    expect(shown()).toBe(A.id);
  }, 40_000);
});
