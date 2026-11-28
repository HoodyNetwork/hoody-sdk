// Vitest: a save's busy state and outcome belong to the editor that sent it. A's save still out, or A's create whose
// baseline read ends after a computer switch, never leaves another editor busy or shows A's outcome there.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import defaultFixtures from './fixtures';
import type { RawSchedules } from './logic';
import { opsStore } from './parts/ops';
import page from './page';
import type * as Data from './data';
import strings from './strings.en.json';
import { pickRuns } from './testRuns';

const raw = (defaultFixtures.states.many.schedules as { data: RawSchedules }).data;

const w = vi.hoisted(() => ({
  computer: 'c-a',
  saveGate: null as Promise<void> | null,
  readGate: null as Promise<void> | null,
  saves: [] as Array<{ schedule: string; name: string }>,
}));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  const schedules = {
    data: undefined as RawSchedules | undefined, isPending: false, error: null,
    refetch: async () => {
      if (w.readGate) await w.readGate;
      return { data: schedules.data };
    },
  };
  return {
    ...real,
    useComputerKey: () => w.computer,
    useSchedules: () => schedules,
    useAct: () => async () => ({ outcome: 'done' }),
    useSave: () => async (a: { schedule: string; name: string }) => {
      w.saves.push({ schedule: a.schedule, name: a.name });
      if (w.saveGate) await w.saveGate;
      return { outcome: 'done' };
    },
    holdAct: async () => undefined,
    holdSave: async () => undefined,
    settleAct: () => undefined,
    settleSave: () => undefined,
    __schedules: schedules,
  };
});

beforeEach(async () => {
  opsStore.reset();
  Object.assign(w, { computer: 'c-a', saveGate: null, readGate: null, saves: [] });
  const data = (await import('./data')) as unknown as { __schedules: { data: RawSchedules } };
  data.__schedules.data = raw;
});

const saveButtonIn = (d: HTMLElement) => within(d).getByRole('button', { name: strings['ed.save'] });

describe('schedules: a save is shown only by its own editor', () => {
  it("A's save still out: B opens, is not busy, keeps its edits when A answers, and saves", async () => {
    const r = await renderPage(page, { path: '/schedules?edit=curl%3Ac1' });
    await pickRuns('weekdays');
    let release!: () => void;
    w.saveGate = new Promise((res) => { release = res; });
    await userEvent.click(screen.getByRole('button', { name: strings['ed.save'] }));
    await waitFor(() => expect(w.saves).toHaveLength(1));

    await act(async () => { r.router.history.push('/schedules?edit=cron%3Auser%2Fa1'); });
    const b = await screen.findByRole('dialog', { name: /Nightly backup/ });
    const name = within(b).getByLabelText(strings['e.name']);
    // A's save is still out: B's form is not busy.
    expect(b.querySelector('[data-busy]')).toBeNull();
    await userEvent.type(name, ' 2');

    await act(async () => { release(); await w.saveGate; });
    const still = screen.getByRole('dialog', { name: /Nightly backup/ });
    expect(within(still).getByLabelText(strings['e.name'])).toHaveValue('Nightly backup 2');
    w.saveGate = null;
    await userEvent.click(saveButtonIn(still));
    await waitFor(() => expect(w.saves).toHaveLength(2));
    expect(w.saves[1]?.name).toBe('Nightly backup 2');
  });

  it('the same row closed and opened again before its save answers: the answer never closes the new opening', async () => {
    const r = await renderPage(page, { path: '/schedules?edit=cron%3Auser%2Fa1' });
    const first = await screen.findByRole('dialog', { name: /Nightly backup/ });
    await userEvent.type(within(first).getByLabelText(strings['e.name']), ' 1');
    let release!: () => void;
    w.saveGate = new Promise((res) => { release = res; });
    await userEvent.click(saveButtonIn(first));
    await waitFor(() => expect(w.saves).toHaveLength(1));

    // Leave the editor, then open the same row again while the first save is still out.
    await act(async () => { r.router.history.push('/schedules'); });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Nightly backup/ })).toBeNull());
    await act(async () => { r.router.history.push('/schedules?edit=cron%3Auser%2Fa1'); });
    await screen.findByRole('dialog', { name: /Nightly backup/ });

    // The first save answers done: the opening shown now stays open (and is no longer busy), and its edits are its own.
    await act(async () => { release(); await w.saveGate; });
    const still = screen.getByRole('dialog', { name: /Nightly backup/ });
    expect(still.querySelector('[data-busy]')).toBeNull();
    await userEvent.type(within(still).getByLabelText(strings['e.name']), ' 2');
    expect(within(screen.getByRole('dialog', { name: /Nightly backup/ })).getByLabelText(strings['e.name'])).toHaveValue('Nightly backup 2');
  });

  it("a create whose baseline read ends after a computer switch shows nothing in the next computer's editor", async () => {
    const r = await renderPage(page, { path: '/schedules?edit=new' });
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(strings['new.cmd']) }));
    await userEvent.type(screen.getByLabelText(strings['e.name']), 'cleanup');
    await userEvent.type(screen.getByLabelText(strings['e.cmd']), '/usr/local/bin/cleanup.sh');
    let release!: () => void;
    w.readGate = new Promise((res) => { release = res; });
    await userEvent.click(screen.getByRole('button', { name: strings['ed.create'] }));

    // Another computer, and its own new schedule, while A's baseline read is out.
    w.computer = 'c-b';
    await act(async () => { r.router.history.push('/schedules?edit=new&x=1'); });
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(strings['new.cmd']) }));
    const nameB = screen.getByLabelText(strings['e.name']);
    await userEvent.type(nameB, 'other');

    await act(async () => { release(); await w.readGate; });
    expect(w.saves).toEqual([]);
    expect(document.querySelector('[data-outcome="not_sent"]')).toBeNull();
    expect(document.querySelector('form [data-busy], [data-busy]')).toBeNull();
    expect(screen.getByLabelText(strings['e.name'])).toHaveValue('other');
  });
});
