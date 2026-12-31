// Several Bots in one Feed: while a message to the first goes out, an answer to a question of another waits in a list of its own.
import { expect, test } from 'vitest';
import type { DeckState, Outgoing } from './deck';
import { workOf } from './parse';
import type { Card, Feed, Work } from './types';
import { onTheWay, stillWaits, workNow } from './work';

const item = (id: string) => ({ id, what: 'decided', question: id, value: 'Yes', before: '' });
/** An agent of today: it always says what waits for the other Bots, also when nothing does. */
const sending = (more: Record<string, unknown>) => workOf({ state: 'sending', bot: 'chief', sends_at: null, trouble: '', waiting: [], sent: [], others: [], ...more });
const forScout = (...waiting: Record<string, unknown>[]) => [{ bot: 'scout', state: 'waits', waiting, sent: [] }];

test('an answer that waits for another Bot can still be taken back', () => {
  const work = sending({ others: forScout(item('a')) });
  expect(stillWaits(work, { id: 'a', place: '' })).toBe(true);
  expect(stillWaits(work, { id: 'card', place: 'a' })).toBe(true);
  expect(stillWaits(work, { id: 'b', place: '' })).toBe(false);
});

test('one that has gone out cannot, though an answer for another Bot still waits', () => {
  const work = sending({ state: 'waits', others: forScout(item('a')) });
  expect(stillWaits(work, { id: 'gone', place: '' })).toBe(false);
  expect(stillWaits(work, { id: 'a', place: '' })).toBe(true);
});

const of = (place: string) => ({ card: `card-${place}`, place, question: place, value: 'Yes' });
test.each(['waits', 'sending', 'trouble'])('%s: "Take all" waits under the places of its questions', (state) => {
  const work = sending({ state, waiting: [item('a'), item('b')] });
  expect(stillWaits(work, { id: 'take', place: '', items: [of('a'), of('b')] })).toBe(true);
  expect(stillWaits(work, { id: 'take', place: '', items: [of('c'), of('')] })).toBe(false);
});

test.each(['waits', 'sending', 'trouble'])('%s: a question the Bot asked once more waits under the place of before', (state) => {
  const work = sending({ state, waiting: [{ ...item('old'), asked_again: 'card' }] });
  expect(stillWaits(work, { id: 'card', place: 'new' })).toBe(true);
  expect(stillWaits(work, { id: 'another', place: 'new' })).toBe(false);
});

test('after a failure an answer that was not sent yet can still be taken back', () => {
  const work = sending({ state: 'trouble', trouble: 'The Bot could not be reached.', waiting: [item('a')] });
  expect(stillWaits(work, { id: 'a', place: '' })).toBe(true);
  expect(stillWaits(work, { id: 'b', place: '' })).toBe(false);
});

// Wrong once: an older agent does not name an answer for another Bot, and that answer lost its Undo while it still waited.
test('an older agent says nothing of others: while something waits, an answer it does not name can be taken back', () => {
  const older = (state: string) => sending({ state, others: undefined, waiting: [item('a')] });
  expect(older('waits')).not.toHaveProperty('forOthers');
  expect(stillWaits(older('waits'), { id: 'b', place: '' })).toBe(true);
  expect(stillWaits(older('waits'), undefined)).toBe(false);
  for (const state of ['sending', 'trouble']) {
    expect(stillWaits(older(state), { id: 'a', place: '' })).toBe(true);
    expect(stillWaits(older(state), { id: 'b', place: '' })).toBe(false);
  }
  expect(stillWaits(older('idle'), { id: 'a', place: '' })).toBe(false);
});

test.each([['empty', []], ['null', null], ['a word', 'x'], ['unreadable rows', [null, 5, { bot: 'scout' }, { waiting: 'x' }]]])('others is there and names nothing (%s): that is not an older agent, and nothing breaks', (_, others) => {
  for (const state of ['waits', 'sending']) {
    const work = sending({ state, others });
    expect(work?.forOthers).toEqual([]);
    expect(stillWaits(work, { id: 'a', place: '' })).toBe(false);
  }
});

// ── what is on its way, after an Undo the agent has not answered yet ──────────────

const card = (id: string, more: Partial<Card> = {}): Card => ({ id, kind: 'question', place: '', title: id, items: [], ...more }) as unknown as Card;
const back = (c: Card): Outgoing => ({ type: 'undo', key: `key-${c.id}`, card: c, tries: 0, notBefore: 0 });
const out = (c: Card, kind: 'choice' | 'take_all' = 'choice'): Outgoing => ({ type: 'answer', key: `key-${c.id}`, card: c, press: { kind, value: 'Yes' }, revision: 1, tries: 1, notBefore: 0 });
const after = (work: Work | null, ...outbox: Outgoing[]) => {
  const state: Pick<DeckState, 'feed' | 'outbox'> = { feed: { work } as unknown as Feed, outbox };
  const now = workNow(state)!;
  return { state: now.state, count: onTheWay(now), waiting: now.waiting.map((i) => i.id), forOthers: now.forOthers?.map((i) => i.id) };
};
const take = card('take', { kind: 'take', items: [of('a'), of('b'), of('c')] });

test('Undo of "Take all" of three: the count falls by three at once', () => {
  const work = sending({ state: 'waits', waiting: [item('a'), item('b'), item('c'), item('d')], on_the_way: 5 });
  expect(after(work, back(take))).toEqual({ state: 'waits', count: 2, waiting: ['d'], forOthers: [] });
  const alone = sending({ state: 'waits', waiting: [item('a'), item('b'), item('c')], on_the_way: 3 });
  expect(after(alone, back(take))).toEqual({ state: 'idle', count: 0, waiting: [], forOthers: [] });
});

test('"Take all" that the agent names already is not counted once more', () => {
  const work = sending({ state: 'waits', waiting: [item('a'), item('b'), item('c')], on_the_way: 3 });
  expect(after(work, out(take, 'take_all')).count).toBe(3);
});

test('Undo of a question the Bot asked once more', () => {
  const work = sending({ state: 'waits', waiting: [{ ...item('old'), asked_again: 'again' }, item('b')], on_the_way: 2 });
  expect(after(work, back(card('again', { place: 'new' })))).toEqual({ state: 'waits', count: 1, waiting: ['b'], forOthers: [] });
});

test('Undo of an answer for another Bot; it is not counted once more either while the agent names it', () => {
  const both = sending({ state: 'waits', waiting: [item('a')], others: forScout(item('b')), on_the_way: 2 });
  expect(after(both, out(card('b'))).count).toBe(2);
  expect(after(both, back(card('b')))).toEqual({ state: 'waits', count: 1, waiting: ['a'], forOthers: [] });
  // What waits for the other Bot keeps the state.
  expect(after(both, back(card('a')))).toEqual({ state: 'waits', count: 1, waiting: [], forOthers: ['b'] });
  expect(after(both, back(card('a')), back(card('b')))).toEqual({ state: 'idle', count: 0, waiting: [], forOthers: [] });
});

test('the count never falls below 0', () => {
  const work = sending({ state: 'waits', waiting: [item('a'), item('b'), item('c')], on_the_way: 1 });
  expect(after(work, back(take)).count).toBe(0);
});

test('an older agent: an answer it does not name is not taken off its count', () => {
  const work = sending({ state: 'waits', others: undefined, waiting: [item('a')], on_the_way: 2 });
  expect(after(work, back(card('b')))).toEqual({ state: 'waits', count: 2, waiting: ['a'], forOthers: undefined });
});
