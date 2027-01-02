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
    timer: () => Promise.reject({ status: 404 }),
    conf: () => Promise.reject({ status: 404 }),
  };
  return { call: (name) => { asked.push(name); return base[name](); }, asked };
}

describe('loadSchedules: the info read', () => {
  it('keeps early features out of a refused timer list and waits for scripts', async () => {
    let refuse!: () => void;
    const health = new Promise<never>((_, reject) => { refuse = () => reject({ status: 403 }); });
    let finish!: () => void;
    const scripts = new Promise<void>((resolve) => { finish = resolve; });
    const w = world(() => health);
    let given = false;
    const load = loadSchedules((name) => {
      const answer = w.call(name);
      return name === 'execList' ? scripts.then(() => answer) : answer;
    }, ver).then((raw) => { given = true; return raw; });
    await new Promise((done) => setTimeout(done, 0));
    expect(w.asked).toEqual(['overview', 'health', 'info', 'execList']);
    refuse();
    await new Promise((done) => setTimeout(done, 0));
    expect(given).toBe(false);
    finish();
    expect((await load).cron).toMatchObject({ state: 'private', items: [] });
    expect(w.asked).toHaveLength(4);
  });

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

it('starts independent sources together and waits for the overview before asking programs', async () => {
  let release!: () => void;
  const overview = new Promise<void>((resolve) => { release = resolve; });
  const w = world(() => ok({}));
  const load = loadSchedules((name) => {
    const result = w.call(name);
    return name === 'overview' ? overview.then(() => ({ programs: [{ name: 'hoody-agent', status: 'running' }, { name: 'hoody-curl', status: 'running' }] })) : result;
  }, ver);
  expect(w.asked).toEqual(['overview', 'health', 'info', 'execList']);
  await new Promise((done) => setTimeout(done, 0));
  expect(w.asked.slice(4).sort()).toEqual(['entries', 'runs']);
  release();
  await load;
  expect(w.asked.slice(6).sort()).toEqual(['curlList', 'loops']);
});

it('ignores an early info refusal for a private timer service', async () => {
  const w = world(() => Promise.reject({ status: 403 }));
  const r = await loadSchedules((name) => name === 'info' ? Promise.reject({ status: 500 }) : w.call(name), ver);
  expect(r.cron.state).toBe('private');
  expect(w.asked).not.toContain('entries');
});

it.each(['health', 'info', 'overview', 'execList'] as const)('drops the whole load on a stale %s answer', async (read) => {
  const w = world(() => ok({}));
  const gone = { stale: true };
  await expect(loadSchedules((name) => name === read ? Promise.reject(gone) : w.call(name), ver)).rejects.toBe(gone);
});

it('drops stale info even when health cannot authorize timer reads', async () => {
  const w = world(() => Promise.reject({ status: 403 }));
  const gone = { kind: 'stale' };
  await expect(loadSchedules((name) => name === 'info' ? Promise.reject(gone) : w.call(name), ver)).rejects.toBe(gone);
});

it('waits for timer features and health even with the other sources in hand', async () => {
  let release!: (v: unknown) => void;
  const info = new Promise<unknown>((resolve) => { release = resolve; });
  const w = world(() => ok({}));
  let given = false;
  const load = loadSchedules((name) => name === 'info' ? info : w.call(name), ver).then((r) => { given = true; return r; });
  await new Promise((done) => setTimeout(done, 0));
  expect(given).toBe(false);
  expect(w.asked).toEqual(['overview', 'health', 'execList']);
  release({ features: ['entries_all'] });
  expect((await load).cron.state).toBe('ok');
  expect(w.asked.slice(3).sort()).toEqual(['entries', 'runs']);
});
