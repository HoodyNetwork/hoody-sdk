// agent-backoff.test.ts: the hold a computer gets while its agent asks for a password: its steps, what starts, keeps and
// ends it, what a late answer can do, and the code a refusal carries.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTH_REQUIRED, HOLD_STEPS_MS, agentAnswerMark, agentErrorCode, agentHeld, noteAgentAnswer, onAgentBackoff, type AgentBackoffEvent } from './agent-backoff';
import { bump, type Target } from './ctx';

const MIN = 60_000;
const t1: Target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } };
const t2: Target = { project: { id: 'p1' }, container: { id: 'c2', server_name: 'sv1' } };
const refuse = (t: Target = t1, mark = agentAnswerMark()) => noteAgentAnswer(t, 401, AUTH_REQUIRED, mark);
const answer = (t: Target = t1, status = 200) => noteAgentAnswer(t, status, null, agentAnswerMark());
let events: AgentBackoffEvent[] = [];
let off: () => void = () => {};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  bump('test');
  events = [];
  off = onAgentBackoff((k) => { events.push(k); });
});
afterEach(() => { off(); bump('test'); vi.useRealTimers(); });

/** The hold that starts now lasts exactly `ms`: held 1 ms before, free at `ms`. A hold that never ends fails here at once. */
function expectHold(ms: number): void {
  refuse();
  expect(agentHeld(t1), 'held at once').toBe(true);
  vi.advanceTimersByTime(ms - 1);
  expect(agentHeld(t1), `held at ${ms - 1} ms`).toBe(true);
  vi.advanceTimersByTime(1);
  expect(agentHeld(t1), `free at ${ms} ms`).toBe(false);
}

describe('the steps', () => {
  it('5, 10, 20 minutes, then 30 for every later refusal', () => {
    expect(HOLD_STEPS_MS).toEqual([5 * MIN, 10 * MIN, 20 * MIN, 30 * MIN]);
    for (const m of [5, 10, 20, 30, 30]) expectHold(m * MIN);
  });
  it('held to the millisecond; its end is told once (expired)', () => {
    refuse();
    expect(events).toEqual(['held']);
    vi.advanceTimersByTime(5 * MIN - 1);
    expect(agentHeld(t1)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(agentHeld(t1)).toBe(false);
    expect(events).toEqual(['held', 'expired']);
  });
  it('a refusal during a hold neither lengthens it nor counts as a step', () => {
    refuse();
    vi.advanceTimersByTime(4 * MIN);
    refuse();
    refuse();
    expect(events).toEqual(['held']);
    vi.advanceTimersByTime(MIN);
    expect(agentHeld(t1)).toBe(false);
    expectHold(10 * MIN);
  });
});

describe('the hold\'s own timer alone ends it (the wall clock is never read)', () => {
  it('a wall clock set back during the hold: it still ends when its timer does (expired)', () => {
    refuse();
    vi.setSystemTime(Date.now() - 60 * MIN);
    vi.advanceTimersByTime(5 * MIN);
    expect(agentHeld(t1)).toBe(false);
    expect(events).toEqual(['held', 'expired']);
  });
  it('a wall clock that jumps past the end before the timer fires (a laptop asleep): still held; a 2xx ends it (cleared)', () => {
    refuse();
    vi.setSystemTime(Date.now() + 6 * MIN);
    expect(agentHeld(t1)).toBe(true);
    answer(t1);
    expect(agentHeld(t1)).toBe(false);
    expect(events).toEqual(['held', 'cleared']);
  });
});

describe('what ends a hold', () => {
  it('a 2xx from that computer ends it at once (cleared) and starts the steps again; another computer stays held', () => {
    refuse(t1);
    refuse(t2);
    vi.advanceTimersByTime(MIN);
    answer(t1, 204);
    expect(agentHeld(t1)).toBe(false);
    expect(agentHeld(t2)).toBe(true);
    expect(events).toEqual(['held', 'held', 'cleared']);
    expectHold(5 * MIN);
  });
  it('a 2xx after a hold ran out starts the steps again too', () => {
    expectHold(5 * MIN);
    answer(t1);
    expectHold(5 * MIN);
  });
  it('a generation bump forgets every hold and its steps (cleared)', () => {
    refuse(t1);
    refuse(t2);
    bump('switch');
    expect(agentHeld(t1)).toBe(false);
    expect(agentHeld(t2)).toBe(false);
    expect(events).toEqual(['held', 'held', 'cleared']);
    expectHold(5 * MIN);
  });
});

describe('what never holds', () => {
  it('only a 401 whose code is AUTH_REQUIRED', () => {
    for (const [status, code] of [[401, null], [401, 'ACCESS_DENIED'], [401, 'auth_required'], [403, AUTH_REQUIRED], [407, AUTH_REQUIRED], [500, AUTH_REQUIRED], [404, null], [302, AUTH_REQUIRED], [0, AUTH_REQUIRED]] as const) {
      noteAgentAnswer(t1, status, code, agentAnswerMark());
      expect(agentHeld(t1), `${status} ${code}`).toBe(false);
    }
    expect(events).toEqual([]);
  });
  it('an answer to a request sent before a generation bump', () => {
    const before = agentAnswerMark();
    bump('switch');
    refuse(t1, before);
    expect(agentHeld(t1)).toBe(false);
    expect(events, 'nothing told').toEqual([]);
    refuse(t1);
    expect(agentHeld(t1)).toBe(true);
    expect(events).toEqual(['held']);
  });
  it('a refusal to a request sent before the computer\'s last 2xx (an answer to a newer request)', () => {
    const before = agentAnswerMark();
    answer(t1);
    refuse(t1, before);
    expect(agentHeld(t1)).toBe(false);
    // Another computer's 2xx does not make an older refusal of this one stale.
    const old = agentAnswerMark();
    answer(t2);
    refuse(t1, old);
    expect(agentHeld(t1)).toBe(true);
  });
  it('a target that names no computer (both ids, non-empty strings)', () => {
    for (const t of [null, undefined, {}, { project: { id: 'p1' } }, { project: { id: '' }, container: { id: 'c1' } }, { project: { id: 'p1' }, container: { id: 7 } }] as unknown[]) {
      noteAgentAnswer(t as Target, 401, AUTH_REQUIRED);
      expect(agentHeld(t as Target)).toBe(false);
    }
    expect(events).toEqual([]);
  });
  it('the computer is the project and the computer id: the same computer id in another project is another computer', () => {
    refuse(t1);
    expect(agentHeld({ project: { id: 'p2' }, container: { id: 'c1', server_name: 'sv1' } })).toBe(false);
    expect(agentHeld({ project: { id: 'p1' }, container: { id: 'c1' } })).toBe(true);
  });
});

describe('agentErrorCode: the refusal\'s code', () => {
  const edge = JSON.stringify({ error: 'Authentication required.', errorCode: AUTH_REQUIRED });
  it.each([
    ['the header and the body agree', AUTH_REQUIRED, edge, AUTH_REQUIRED],
    ['the header alone (a body that is not JSON)', AUTH_REQUIRED, '<html></html>', AUTH_REQUIRED],
    ['the header alone (no body)', AUTH_REQUIRED, '', AUTH_REQUIRED],
    ['the body alone (the header not exposed)', null, edge, AUTH_REQUIRED],
    ['the two disagree', 'ACCESS_DENIED', edge, null],
    ['the two disagree (an empty header)', '', edge, null],
    ['two header values joined', 'AUTH_REQUIRED, AUTH_REQUIRED', edge, null],
    ['errorCode that is not text', null, JSON.stringify({ errorCode: 401 }), null],
    ['errorCode null beside a header', AUTH_REQUIRED, JSON.stringify({ errorCode: null }), null],
    ['only `code` or `error` in the body (not read)', null, JSON.stringify({ code: AUTH_REQUIRED, error: AUTH_REQUIRED }), null],
    ['a body that is a list', null, JSON.stringify([{ errorCode: AUTH_REQUIRED }]), null],
    ['nothing at all', null, null, null],
  ] as const)('%s', (_why, header, text, want) => {
    expect(agentErrorCode(header, text)).toBe(want);
  });
});
