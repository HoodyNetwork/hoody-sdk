// Vitest: Run now reads the open schedule's history again when it ends, even when the list read after it shows the same
// summary (a run the list does not show yet). Another row's Run now does not read the open one again.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import defaultFixtures from './fixtures';
import type { RawSchedules, SchedRow } from './logic';
import { opsStore } from './parts/ops';
import page from './page';
import type * as Data from './data';
import strings from './strings.en.json';

const raw = (defaultFixtures.states.many.schedules as { data: RawSchedules }).data;

const w = vi.hoisted(() => ({ ticks: [] as Array<{ key: string; tick: number }>, runs: [] as string[] }));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  // The same list every read: the summary never changes after Run now.
  const schedules = { data: undefined as RawSchedules | undefined, isPending: false, error: null, refetch: async () => ({ data: schedules.data }) };
  return {
    ...real,
    useSchedules: () => schedules,
    useAct: () => async (a: { row: SchedRow }) => {
      w.runs.push(a.row.key);
      return { outcome: 'done' };
    },
    useHistory: (row: SchedRow, tick = 0) => {
      w.ticks.push({ key: row.key, tick });
      return { data: { runs: [] }, isPending: false, error: null, refetch: () => undefined };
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
  w.ticks.length = 0;
  w.runs.length = 0;
  const data = (await import('./data')) as unknown as { __schedules: { data: RawSchedules } };
  data.__schedules.data = raw;
});

const lastTick = (key: string) => w.ticks.filter((x) => x.key === key).at(-1)?.tick;

describe('schedules: Run now reads the history again', () => {
  it('the open schedule\'s Run now advances its history read with an unchanged list', async () => {
    await renderPage(page, { path: '/schedules?sel=cron%3Auser%2Fa1' });
    await waitFor(() => expect(lastTick('cron:user/a1')).toBe(0));
    const detail = (await screen.findAllByRole('button', { name: strings['action.runNow'] })).at(-1) as HTMLElement;
    await userEvent.click(detail);
    await waitFor(() => expect(w.runs).toEqual(['cron:user/a1']));
    await waitFor(() => expect(lastTick('cron:user/a1')).toBe(1));
  });

  it('a Run now of one row does not advance another row\'s history read', async () => {
    const r = await renderPage(page, { path: '/schedules?sel=cron%3Auser%2Fa1' });
    await waitFor(() => expect(lastTick('cron:user/a1')).toBe(0));
    await userEvent.click((await screen.findAllByRole('button', { name: strings['action.runNow'] })).at(-1) as HTMLElement);
    await waitFor(() => expect(w.runs).toEqual(['cron:user/a1']));
    await act(async () => { r.router.history.push('/schedules?sel=cron%3Auser%2Fa3'); });
    await waitFor(() => expect(lastTick('cron:user/a3')).toBe(0));
  });
});
