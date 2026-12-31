// A message refused because another client's turn is in its way (409 turn_in_flight): when the refusal says that this turn waits for
// the person (details.pending_gate), the words say what to do, and what waits is read so that it stands there. Without that field
// the words stay "busy with another task". The terminal's words: busyWaits.term.test.tsx.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bootFixtureCore, chooseComputer, CoreQueryProvider, fixtureWorld } from '@core';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { AskPanel } from './AskPanel';
import type { AgentIO } from './data';
import { AskEngine, resetSignHoldsForTests, type Slot, type Snapshot } from './engine';
import { FakeAgent, manualClock } from './fake';
import * as L from './logic';
import { allEngines, resetRegistryForTests } from './registry';
import { reachLine } from './source';
import strings from './strings.en.json';

const GATE = { type: 'question', question: 'Which port?', options: ['80', '443'], question_id: 3 };
const refusal = (extra: Record<string, unknown> = {}) => ({ status: 409, code: 'turn_in_flight', ...extra });
const WAITS = strings['ask.busyWaits'], BUSY = strings['ask.busy'];

describe('which words a refusal gets', () => {
  it.each([
    ['a question', { details: { pending_gate: GATE } }],
    ['an approval, by its id', { details: { pending_gate: { id: 'gate-7', generation: 1, type: 'confirm' } } }],
    ['the details inside data', { data: { details: { pending_gate: GATE } } }],
  ])('%s: answer it first', (_name, extra) => {
    expect(L.errorView(refusal(extra))).toEqual({ key: 'ask.busyWaits' });
  });
  it.each<[string, Record<string, unknown>]>([
    ['no details (an older agent)', {}],
    ['details without it', { details: { turn_id: 'T1' } }],
    ['null', { details: { pending_gate: null } }],
    ['no object', { details: { pending_gate: 'gate-7' } }],
    ['true', { details: { pending_gate: true } }],
    ['a list', { details: { pending_gate: [GATE] } }],
    ['an empty object', { details: { pending_gate: {} } }],
    ['details that are no object', { details: 'pending_gate' }],
  ])('%s: busy, as before', (_name, extra) => {
    expect(L.errorView(refusal(extra))).toEqual({ key: 'ask.busy' });
  });
  it('another refusal with the field keeps its own words', () => {
    expect(L.errorView({ status: 409, code: 'gate_parked', details: { pending_gate: GATE } })).toEqual({ key: 'ask.busy' });
    expect(L.errorView({ status: 503, code: 'turn_in_flight', details: { pending_gate: GATE } })).toEqual({ key: 'ask.unknown', unknown: true });
  });
});

describe('the conversation', () => {
  const ACCOUNT = '64f0ada00000000000000001', REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
  const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
  beforeEach(() => { resetSignHoldsForTests(); });

  /** One finished turn, then a message refused with `e`, while the session's state names a question this page never saw. */
  async function refused(e: unknown) {
    const clock = manualClock();
    const agent = new FakeAgent({ account: ACCOUNT, pace: 10, realms: [REALM] }, clock);
    const io: AgentIO = agent;
    const eng = new AskEngine(slot, io, { read: () => ({ v: 1, a: {} }), write: () => undefined }, clock);
    const flush = async (ms: number): Promise<void> => {
      for (let left = ms; left >= 0; left -= 10) { clock.run(10); for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } }
    };
    eng.open();
    await flush(10);
    eng.send('hi');
    await flush(2000);
    expect(eng.getSnapshot().status).toBeNull();
    const state = agent.state.bind(agent);
    let states = 0;
    io.state = async (sid, realm) => {
      states += 1;
      return { ...(await state(sid) as Record<string, unknown>), ...(realm ? {} : {}), state: 'parked', current_turn_id: 'turn-other', pending_gate: GATE, pending_gate_ref: { id: 'gate-9', generation: 1, type: 'question' } };
    };
    io.turn = () => Promise.reject(e);
    eng.send('and the ports?');
    await flush(200);
    const s = eng.getSnapshot();
    const row = Object.values(s.conv.users).find((u) => u.text === 'and the ports?');
    return { s, row, states, flush, eng };
  }

  it('waits for the person: the row and the band say so, the text stays, and the question is read and stands there', async () => {
    const t = await refused(refusal({ details: { pending_gate: GATE } }));
    // One sentence for a question and an approval, with no word of where it stands: the dock shows it under the card, the AI tab over it.
    expect(WAITS).toBe('Answer your agent first, or press Stop.');
    expect(t.row).toMatchObject({ state: 'notSent', reason: 'ask.busyWaits', text: 'and the ports?' });
    expect(t.s.band).toEqual({ k: 'busy', waits: true });
    expect(reachLine(t.s, 'atlas')).toMatchObject({ text: WAITS, tone: 'info' });
    expect(t.states).toBeGreaterThan(0);
    expect(t.s.gates.map((g) => g.gate.id)).toEqual(['gate-9']);
    await t.flush(10_000);
    expect(t.eng.getSnapshot().band).toBeNull();
    t.eng.end();
  });

  it('without the field nothing changes: busy, and no read of its own', async () => {
    const t = await refused(refusal());
    expect(t.row).toMatchObject({ state: 'notSent', reason: 'ask.busy', text: 'and the ports?' });
    expect(t.s.band).toEqual({ k: 'busy' });
    expect(reachLine(t.s, 'atlas')).toMatchObject({ text: BUSY, tone: 'info' });
    expect(t.states).toBe(0);
    t.eng.end();
  });
});

describe('the dock', () => {
  const atlas = fixtureWorld.computers[0]!;
  const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };
  beforeEach(() => { resetApproversForTests(); });
  afterEach(() => { cleanup(); resetRegistryForTests(); resetApproversForTests(); });

  it.each([
    [{ k: 'busy', waits: true }, WAITS, BUSY],
    [{ k: 'busy' }, BUSY, WAITS],
  ] as [Snapshot['band'], string, string][])('%j', async (band, says, never) => {
    bootFixtureCore({});
    act(() => { chooseComputer(atlas); });
    const router = createRouter({ routeTree: createRootRoute({ component: AskPanel }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
    await act(async () => {
      render(<ShellDataProvider value={shell}><main id="hub-main"><CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider></main></ShellDataProvider>);
      await router.load();
    });
    const eng = allEngines().find((e) => e.slot.computer === atlas.id)!;
    act(() => { (eng as unknown as { set: (p: Snapshot['phase'], o: Partial<Snapshot>) => void }).set('ready', { band, blocked: null }); });
    expect(screen.getByText(says)).toBeInTheDocument();
    expect(screen.queryByText(never)).toBeNull();
  });
});
