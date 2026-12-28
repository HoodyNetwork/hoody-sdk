// When a turn failed on the plan's sign-in, as the chat's view tells its host: a sign-in done since is its cure, one done before is not.
// The agent says when a turn ended by the computer's own clock, which may not be this browser's.
import { beforeEach, describe, expect, it } from 'vitest';
import * as C from './conv';
import { AskEngine, resetSignHoldsForTests, type Slot, type Snapshot, type StoreIO } from './engine';
import { FakeAgent, manualClock } from './fake';
import type { AskStore } from './logic';
import { convSnapshot } from './source';

beforeEach(() => { resetSignHoldsForTests(); });

const ACCOUNT = '64f0ada00000000000000001', REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
const TAKEN = '2026-12-27T07:00:00.055295801Z', ENDED = '2026-12-27T07:00:05.055295801Z';
type Wire = Record<string, unknown>;

/** The failure's line in the view of this chat. */
function line(s: Snapshot): Wire {
  const b = convSnapshot(s, { computer: 'atlas', realm: 'Personal' }, 0).blocks.filter((x) => x.k === 'line' && x.signIn);
  expect(b).toHaveLength(1);
  return b[0] as unknown as Wire;
}
/** One message sent on this page at 1000 (this browser's clock), whose turn failed with this receipt. */
function sent(body: Wire, turn: Partial<C.TurnBlock> = {}): Snapshot {
  let c = C.addUser(C.emptyConv('s1'), { id: 'u1', text: 'Check the disk', at: 1, key: 'k1', via: 'turn', state: 'sent', turnId: 'T1', commandId: null, reason: '' });
  c = C.addTurn(c, { turnId: 'T1', user: 'u1', now: 1000 });
  c = { ...c, turns: c.turns.map((t) => ({ ...t, ...turn })) };
  c = C.onTurn(c, { type: 'receipt', body: { turn_id: 'T1', state: 'failed', outcome: 'failed', error_code: 'auth', ...body } }, 900_000);
  return { phase: 'ready', conv: c, status: null, gates: [], gate: null, decision: { pending: false, unknown: false }, dormant: false, att: { items: [], refused: [], dropped: '', reading: false }, auto: { cap: false, on: null, busy: false, err: '', note: '' } } as unknown as Snapshot;
}

describe('when a turn failed on the sign-in', () => {
  it('began on this page: as long after its start here as the computer says it ran, whatever that clock shows', () => {
    expect(line(sent({ accepted_at: TAKEN, terminal_at: ENDED })).failedAt).toBe(6000);
  });

  it.each<[string, Partial<C.TurnBlock>]>([
    ['its start is not known here', { startedAt: null }],
    ['only its end was read here', { recovered: true }],
  ])('%s: the time the computer says', (_, turn) => {
    expect(line(sent({ accepted_at: TAKEN, terminal_at: ENDED }, turn)).failedAt).toBe(Date.parse('2026-12-27T07:00:05.055Z'));
  });

  it.each<[string, Wire]>([
    ['an older agent says nothing', { accepted_at: TAKEN }],
    ['the time cannot be read', { accepted_at: TAKEN, terminal_at: 'just now' }],
  ])('%s: no time, never the message\'s', (_, body) => {
    expect(line(sent(body)).failedAt).toBeUndefined();
  });

  it('the page was closed while it ran and is opened later: the time the computer says, not the time of opening', async () => {
    let st: AskStore = { v: 1, a: {} };
    const store: StoreIO = { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
    const clock = manualClock();
    const agent = new FakeAgent({ account: ACCOUNT, pace: 400, realms: [REALM], script: [[{ k: 'text', text: 'Yes.' }], [{ k: 'fail', code: 'auth' }]] }, clock);
    const receipt = agent.receipt.bind(agent);
    agent.receipt = (sid: string, id: string) => receipt(sid, id).then((r) => (r.state === 'failed' ? { ...r, accepted_at: TAKEN, terminal_at: ENDED } : r)) as ReturnType<FakeAgent['receipt']>;
    const flush = async (ms: number) => {
      const drain = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } };
      await drain();
      for (let left = ms; left > 0; left -= 10) { clock.run(Math.min(10, left)); await drain(); }
    };
    const tab = () => { const e = new AskEngine(slot, agent, store, clock); e.open(); return e; };
    const here = tab();
    await flush(100);
    here.send('Are you there?');
    await flush(9000);
    here.send('Check the disk');
    await flush(100);
    expect(convSnapshot(here.getSnapshot(), { computer: 'atlas', realm: 'Personal' }, 0).blocks.some((b) => b.k === 'line' && b.signIn), 'it still runs').toBe(false);
    here.end();
    await flush(9000);
    const later = tab();
    await flush(5000);
    expect(line(later.getSnapshot()).failedAt).toBe(Date.parse('2026-12-27T07:00:05.055Z'));
  });
});
