// A window that stood still while the agent wrote: pieces of the answer were never sent to it (the agent drops what a slow reader has
// no room for), and event.replay_gap stands in their place. The page reads the saved conversation when the turn ends, as after every
// turn, and the answer is whole. A tab that comes back (a closed laptop, a phone in the pocket) ends in the same read.
import { describe, expect, it } from 'vitest';
import { ConversationStore } from './conversation';
import { HOLED, WHOLE, holedChat } from './fixtures.wholeText';

describe('pieces of the answer never reached the page', () => {
  for (const mark of [true, false]) {
    it(`the answer is whole once the turn ended (${mark ? 'the agent said so' : 'nothing said so'})`, async () => {
      const t = await holedChat(mark);
      expect(t.eng.getSnapshot().gates).toHaveLength(1);
      t.eng.decide('once');
      await t.run(1000);
      expect(t.answer()).toMatchObject({ text: HOLED, streaming: true });
      expect(t.gapSaid()).toBe(false);
      const key = t.answer()!.key, drawn = t.mine().length;
      await t.end();
      expect(t.answer()).toMatchObject({ text: WHOLE, key, final: true });
      expect(t.mine()).toHaveLength(drawn);
      expect(t.gapSaid()).toBe(false);
    });
  }

  it('a mark that names no turn is about the one that runs; one that comes after the receipt still counts', async () => {
    const t = await holedChat(true, { unnamed: true });
    t.eng.decide('once');
    await t.run(1000);
    expect(t.conv().turns.at(-1)!.s.hole).toBe(true);
    await t.end();
    expect(t.answer()?.text).toBe(WHOLE);
    expect(t.gapSaid()).toBe(false);
    const store = new ConversationStore('s1');
    const env = (seq: number, type: string, data: Record<string, unknown>) => ({ session_id: 's1', seq, incarnation: 'inc-1', turn_id: 'turn-1', event: { type, data } });
    const feed = (e: ReturnType<typeof env>) => {
      store.merge({ kind: 'frame', env: e, historical: false });
      store.merge({ kind: 'turn', id: e.turn_id, action: { type: 'frame', name: e.event.type.slice(6), data: e, now: 1 } });
    };
    feed(env(1, 'event.stream_chunk', { text: 'The build ' }));
    store.merge({ kind: 'receipt', id: 'turn-1', body: { turn_id: 'turn-1', state: 'completed' }, now: 1 });
    feed(env(2, 'event.replay_gap', {}));
    expect(store.identified.get('turn-1')?.s).toMatchObject({ hole: true, terminal: { state: 'completed' } });
  });

  it('the agent could not save the turn: its own words stay, and one line says that something is missing', async () => {
    const t = await holedChat(true, { save: 'failed' });
    t.eng.decide('once');
    await t.run(1000);
    expect(t.gapSaid()).toBe(false);
    await t.end();
    expect(t.answer()?.text).toBe(HOLED);
    expect(t.gapSaid()).toBe(true);
  });

  it('a tab that was away while the turn ended, and one that came back before, show the whole answer', async () => {
    for (const back of ['after', 'before'] as const) {
      const t = await holedChat(true);
      t.eng.decide('once');
      await t.run(20);
      t.eng.suspend();
      await t.run(1000);
      if (back === 'before') { t.eng.resume(); await t.run(1000); expect(t.answer()?.text, back).toBe(HOLED); }
      await t.end();
      if (back === 'after') { t.eng.resume(); await t.run(3000); }
      expect(t.answer()?.text, back).toBe(WHOLE);
      expect(t.gapSaid(), back).toBe(false);
    }
  });

  it('each mark asks which approvals wait now, and reads no conversation in the middle of the turn', async () => {
    const t = await holedChat(true);
    const states = () => t.agent.log.filter(([m]) => m === 'state').length;
    t.eng.decide('once');
    // (with the first answer comes the read of the saved conversation that this page still owed)
    await t.run(1000);
    const s0 = states(), r0 = t.reads();
    for (const n of [1, 2, 3]) {
      t.missed();
      await t.run(1000);
      expect(states() - s0, `mark ${n}`).toBe(n);
    }
    // Marks that come together are asked about together.
    for (let i = 0; i < 20; i++) t.missed();
    await t.run(1000);
    expect(states() - s0).toBeLessThanOrEqual(5);
    expect(t.reads()).toBe(r0);
    await t.end();
    expect(t.answer()?.text).toBe(WHOLE);
  });
});
