// The dock's status word follows the gate book, as the cards and the saved phase do: "Waiting for you" only while a gate
// that is the person's to answer (a lead gate, not a helper's) is open. A helper's approval opens on the turn's own state
// too (logic.ts keeps it there for its signatures), so the status reads the book, never that state alone.
import { beforeEach, describe, expect, it } from 'vitest';
import { AskEngine, resetSignHoldsForTests, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock, type Beat } from './fake';
import type { AskStore } from './logic';

const ACCOUNT = '64f0ada00000000000000001';
const REALM = 'global';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };

function memStore(): StoreIO {
  let st: AskStore = { v: 1, a: {} };
  return { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
}

async function running(script: Beat[][]) {
  const clock = manualClock();
  const agent = new FakeAgent({ account: ACCOUNT, pace: 10, realms: [REALM], script }, clock);
  const run = async (ms: number) => {
    for (let left = ms; left > 0; left -= 10) {
      for (let i = 0; i < 10; i++) { await Promise.resolve(); clock.run(0); }
      clock.run(Math.min(10, left));
    }
    for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); }
  };
  const eng = new AskEngine(slot, agent, memStore(), clock);
  eng.open();
  await run(50);
  eng.setAuto(false);
  await run(50);
  eng.send('hello');
  await run(3000);
  return eng;
}

describe('the status word reads the gate book', () => {
  beforeEach(() => resetSignHoldsForTests());

  it('a helper\'s open approval while the turn runs: Working, not Waiting for you', async () => {
    const eng = await running([[{ k: 'text', text: 'Looking. ' }, { k: 'helper', tool: 'edit_file', params: { path: '/home/ada/x' }, lifeMs: 60_000 }, { k: 'hold' }]]);
    const snap = eng.getSnapshot();
    expect(snap.gates.length).toBeGreaterThan(0);
    expect(snap.gates.every((g) => g.helper)).toBe(true);
    expect(snap.status).toBe('working');
  });

  it('the turn\'s own gate: Waiting for you', async () => {
    const eng = await running([[{ k: 'text', text: 'Looking. ' }, { k: 'confirm', tool: 'edit_file', params: { path: '/home/ada/x' } }, { k: 'text', text: 'Done.' }]]);
    const snap = eng.getSnapshot();
    expect(snap.gates.some((g) => !g.helper)).toBe(true);
    expect(snap.status).toBe('waiting');
  });
});
