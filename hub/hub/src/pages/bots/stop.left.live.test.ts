// Vitest on the live call: what the agent's answer to a stop says about background programs left running.
import { boot, calls, onFetch } from '@core/test/env';
import { beforeEach, expect, it } from 'vitest';
import { registerTargets, stopDelegateCall } from './data';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const KEY = `c1~${R1}~chief`;
const ANSWER = { command_id: 'cmd-1', session_id: 's1', title: 'Read deploy log', state: 'committed', closed: false };
const CLEANUP = 'detached_may_survive';
const TURN = { kind: 'session', id: 's1', outcome: 'stopped' };
const JOB = { kind: 'bash_job', id: 'j1', outcome: 'stopped' };

beforeEach(() => {
  boot({ realm: R1 });
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});

async function left(data: object) {
  onFetch((c) => (c.method === 'POST' ? { status: 200, body: { ...ANSWER, ...data } } : { status: 200, body: {} }));
  const answer = await stopDelegateCall({ botKey: KEY, sessionId: 's1', close: false }, 'idem-1');
  expect(calls.some((c) => c.method === 'POST' && c.url.includes('/delegates/s1/stop'))).toBe(true);
  return answer.programMayRun;
}

// The first answer of this test and of the next are what an agent really answered: a task stopped with a background program
// running; one that only wrote text, and one whose only command had ended.
it('a background program that was stopped may have left something running', async () => {
  expect(await left({ stopped: [{ ...TURN, cleanup: CLEANUP }, { ...JOB, cleanup: CLEANUP }] })).toBe(true);
  expect(await left({ stopped: [TURN, { ...JOB, cleanup: CLEANUP }] })).toBe(true);
});

it('the same word on the task\'s own turn or on the whole answer names no program: a task that ran none gets it too', async () => {
  expect(await left({ stopped: [{ ...TURN, cleanup: CLEANUP }] })).toBe(false);
  expect(await left({ stopped: [TURN], cleanup: CLEANUP })).toBe(false);
  expect(await left({ stopped: [], cleanup: CLEANUP })).toBe(false);
});

it('nothing is said of a background program that ended before, that did not stop, or that left nothing', async () => {
  expect(await left({ stopped: [{ ...JOB, outcome: 'already_done', cleanup: CLEANUP }] })).toBe(false);
  expect(await left({ stopped: [{ ...JOB, outcome: 'failed', cleanup: CLEANUP }] })).toBe(false);
  expect(await left({ stopped: [TURN, JOB] })).toBe(false);
  expect(await left({ stopped: 'none' })).toBe(false);
});
