// A loop's Run now, Pause, Resume and Delete are sent in the realm of the loop, also while the page shows All realms, where
// core refuses a call that names no realm before it is sent. The real core over a fake fetch.
import { bump, setRealm } from '@core/ctx';
import { boot, calls, onFetch, TARGET } from '@core/test/env';
import { beforeEach, describe, expect, it } from 'vitest';
import { liveAct } from './live-act';
import { loopRow, type RawLoop, type SchedRow } from './logic';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const R2 = 'aaaaaaaaaaaaaaaaaaaaaaa2';
const LOOP: RawLoop = { id: 'loop_1a2b3c4d', session_id: 'sess-1', interval_ms: 1800000, run_count: 7, state: 'running', realm: R1 };
/** The row as the page builds it from the agent's list. */
const listed = (loop: RawLoop): SchedRow => {
  const row = loopRow(loop, { caps: {}, now: Date.parse('2026-10-29T12:00:00Z') });
  return { ...row, ref: { ...row.ref, computer: TARGET.container.id } };
};
const changes = () => calls.filter((c) => c.method !== 'GET').map((c) => {
  const u = new URL(c.url);
  return { method: c.method, path: u.pathname.slice(u.pathname.indexOf('/sessions/')), realm: u.searchParams.get('realm') };
});

const CHANGES = [
  ['Run now', 'loop.run', undefined, 'POST', '/sessions/sess-1/loops/loop_1a2b3c4d/run-now'],
  ['Pause', 'loop.pause', false, 'PATCH', '/sessions/sess-1/loops/loop_1a2b3c4d'],
  ['Resume', 'loop.pause', true, 'PATCH', '/sessions/sess-1/loops/loop_1a2b3c4d'],
  ['Delete', 'loop.del', undefined, 'DELETE', '/sessions/sess-1/loops/loop_1a2b3c4d'],
] as const;

beforeEach(() => {
  boot({ realm: R1 });
  onFetch(() => ({ status: 200, body: { status: 'ok' } }));
});

describe.each([['All realms', 'all'], ['the realm of the loop', R1]])('while the page shows %s', (_shown, realm) => {
  beforeEach(() => { setRealm(realm); bump('switch'); });

  it.each(CHANGES)('%s is sent once, in the realm of the loop', async (_name, act, enabled, method, path) => {
    expect((await liveAct(act, listed(LOOP), enabled)).outcome).toBe('done');
    expect(changes()).toEqual([{ method, path, realm: R1 }]);
  });
});

it('two loops of two realms each go to their own, under All realms', async () => {
  setRealm('all');
  bump('switch');
  await liveAct('loop.run', listed(LOOP));
  await liveAct('loop.run', listed({ ...LOOP, id: 'loop_5e6f7a8b', session_id: 'sess-2', realm: R2 }));
  expect(changes().map((c) => c.realm)).toEqual([R1, R2]);
});
