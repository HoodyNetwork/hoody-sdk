// A question that was skipped comes back by itself, when no other waits, and it brings its own answers.
import { describe, expect, it } from 'vitest';
import { MARK_MS, mapNow, type OwnCard } from './deck';
import { placesOf } from './parse';
import type { Card } from './types';
import { flush, pressFirst, rig, type Rig } from './testRig';

type Open = Extract<OwnCard, { kind: 'open' }>;

const openNow = (r: Rig): Open | null => {
  const { shown } = r.deck.state();
  return shown?.type === 'own' && shown.own.kind === 'open' ? shown.own : null;
};
/** Skips all there is, without a connection so that no new question comes, until the page speaks of an open one by itself. */
async function untilOpen(r: Rig, first: (r: Rig) => void = (x) => x.deck.next()): Promise<{ open: Open; skipped: Card[] }> {
  r.deck.setOnline(false);
  const skipped: Card[] = [];
  for (let i = 0; i < 40; i++) {
    const open = openNow(r);
    if (open) return { open, skipped };
    const { shown } = r.deck.state();
    if (shown?.type === 'card') skipped.push(shown.card);
    if (i === 0) first(r);
    else r.deck.next();
    await flush();
  }
  throw new Error('the page never spoke of an open question');
}

describe('a skipped question', () => {
  it('comes back as it was, with its answers', async () => {
    const { open, skipped } = await untilOpen(rig());
    const card = skipped.find((c) => c.place === open.place.id);
    expect(card?.choices.length).toBeGreaterThan(0);
    expect(open.card).toEqual(card);
  });

  it('has no answers to press when this visit never saw it', async () => {
    const r = rig();
    const { open } = await untilOpen(r);
    const again = r.again({ v: 1, revision: 0, shown: null, stock: [], outbox: [] });
    again.setFacts({ places: placesOf(r.engine.map(r.feed)), made: [] });
    again.setOnline(false);
    for (let i = 0; i < 4 && !(again.state().shown?.type === 'own'); i++) again.next();
    expect(open.card).toBeDefined();
    const { shown } = again.state();
    expect(shown?.type === 'own' && shown.own.kind === 'open' ? shown.own.card : undefined).toBeUndefined();
  });

  it('is never one that was answered', async () => {
    const r = rig();
    const answered = r.current().place;
    const { open } = await untilOpen(r, pressFirst);
    expect(open.place.id).not.toBe(answered);
  });

  it('decided there: its place holds the answer at once, the next card comes, and the press before cannot be taken back', async () => {
    const r = rig();
    const { open } = await untilOpen(r);
    const id = open.place.id;
    const key = r.deck.state().seen.at(-1)?.key ?? null;
    const before = r.deck.state().shown;
    r.deck.decidedHere(id, 'The burning candle');
    const s = r.deck.state();
    expect(s.shown).not.toBe(before);
    expect(s.line).toBeNull();
    expect(mapNow([open.place], s.marks)[0]).toMatchObject({ state: 'decided', value: 'The burning candle' });
    expect(s.seen.at(-1)).toMatchObject({ press: { kind: 'choice', value: 'The burning candle' } });
    expect(r.deck.canUndo(key)).toBe(false);
    // By then the Map was read again and says the same.
    await r.clock.pass(MARK_MS);
    expect(r.deck.state().marks.filter((m) => m.place === id)).toEqual([]);
  });

  it('decided while somebody went on already: nothing moves under them', async () => {
    const r = rig();
    const { open } = await untilOpen(r);
    r.deck.next();
    const { shown } = r.deck.state();
    r.deck.decidedHere(open.place.id, 'The burning candle');
    expect(r.deck.state().shown).toBe(shown);
    expect(mapNow([open.place], r.deck.state().marks)[0]?.state).toBe('decided');
  });
});
