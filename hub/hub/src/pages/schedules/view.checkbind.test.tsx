// Vitest: a save's Check again that ends after its editor was left never closes the editor shown then. Check again on
// A's held save, switch to B's editor and type there while A's read is out, then let the read prove A's save: B stays
// open with its edits (the held save of A is still settled and cleared).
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
  read: null as unknown,
  gate: null as Promise<void> | null,
  savesSettled: [] as (string | undefined)[],
}));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  const schedules = {
    data: undefined as RawSchedules | undefined, isPending: false, error: null,
    refetch: async () => {
      if (w.gate) await w.gate;
      return { data: w.read as RawSchedules };
    },
  };
  return {
    ...real,
    useSchedules: () => schedules,
    useAct: () => async () => ({ outcome: 'pending' }),
    // The read shows what the save sent (curl c1 at the schedule sent), so Check again proves it.
    useSave: () => async (a: { schedule: string }) => {
      w.read = { ...raw, curl: { ...raw.curl, items: raw.curl.items.map((c) => (c.id === 'c1' ? { ...c, cron: a.schedule } : c)) } };
      return { outcome: 'pending', hold: 'h1' };
    },
    holdAct: async () => undefined,
    holdSave: async () => undefined,
    settleAct: () => undefined,
    settleSave: (_a: unknown, hold?: string) => { w.savesSettled.push(hold); },
    __schedules: schedules,
  };
});

beforeEach(() => {
  opsStore.reset();
  Object.assign(w, { read: raw, gate: null, savesSettled: [] });
});

describe('schedules: a late Check again is bound to its own editor', () => {
  it('proving A\'s save after B\'s editor opened leaves B open with its edits', async () => {
    const data = (await import('./data')) as unknown as { __schedules: { data: RawSchedules } };
    data.__schedules.data = raw;
    const r = await renderPage(page, { path: '/schedules?edit=curl%3Ac1' });
    await pickRuns('weekdays');
    await userEvent.click(screen.getByRole('button', { name: strings['ed.save'] }));
    await waitFor(() => expect(document.querySelector('[data-outcome="pending"]')).not.toBeNull());

    let release!: () => void;
    w.gate = new Promise((res) => { release = res; });
    await userEvent.click(screen.getAllByRole('button', { name: /Check again/ })[0] as HTMLElement);

    // A is left for B while A's read is out.
    await act(async () => {
      r.router.history.push('/schedules?edit=cron%3Auser%2Fa1');
    });
    const b = await screen.findByRole('dialog', { name: /Nightly backup/ });
    const name = within(b).getByLabelText(strings['e.name']);
    await userEvent.type(name, ' 2');
    expect(name).toHaveValue('Nightly backup 2');

    await act(async () => {
      release();
      await w.gate;
    });
    await waitFor(() => expect(w.savesSettled).toEqual(['h1']));
    expect([...opsStore.snapshot().keys()].some((k) => k.endsWith('save:curl:c1'))).toBe(false);
    expect(screen.getByRole('dialog', { name: /Nightly backup/ })).toBeInTheDocument();
    expect(within(screen.getByRole('dialog', { name: /Nightly backup/ })).getByLabelText(strings['e.name'])).toHaveValue('Nightly backup 2');
  });
});
