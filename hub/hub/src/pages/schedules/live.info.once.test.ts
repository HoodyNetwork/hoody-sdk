// Vitest: one load reads the cron kit's info once; its answer gives both the features and the computer's UTC offset. When
// the cron kit's health read fails (no features read), the info is still read once, for the offset.
import { describe, expect, it } from 'vitest';
import { type Call, type ReadName, loadSchedules } from './live';

const ok = (v: unknown) => Promise.resolve(v);
const ver = () => Promise.resolve({ supported: [] as string[] });

function world(health: () => Promise<unknown>): { call: Call; asked: ReadName[] } {
  const asked: ReadName[] = [];
  const base: Record<ReadName, () => Promise<unknown>> = {
    overview: () => ok({ programs: [] }),
    health,
    info: () => ok({ features: ['entries_all', 'run_now'], utc_offset_seconds: 28800 }),
    entries: () => ok({ total: 0, entries: [] }),
    userEntries: () => ok({ total: 0, entries: [] }),
    runs: () => ok({ runs: [] }),
    execList: () => ok({ schedules: [] }),
    curlList: () => ok({ items: [] }),
    curlSaved: () => ok({ entries: [] }),
    loops: () => ok({ items: [], meta: { total: 0 } }),
    once: () => Promise.reject({ status: 404 }),
  };
  return { call: (name) => { asked.push(name); return base[name](); }, asked };
}

describe('loadSchedules: the info read', () => {
  it('is sent once per load, and gives the features and the offset', async () => {
    const w = world(() => ok({}));
    const r = await loadSchedules(w.call, ver, () => 1);
    expect(w.asked.filter((n) => n === 'info')).toHaveLength(1);
    expect(r.cron.caps).toMatchObject({ run_now: true });
    expect(r.utcOffset).toBe(28800);
  });

  it('a cron kit whose health read fails still gets the offset, from one info read', async () => {
    const w = world(() => Promise.reject({ status: 502 }));
    const r = await loadSchedules(w.call, ver, () => 1);
    expect(r.cron.state).toBe('down');
    expect(w.asked.filter((n) => n === 'info')).toHaveLength(1);
    expect(r.utcOffset).toBe(28800);
  });
});
