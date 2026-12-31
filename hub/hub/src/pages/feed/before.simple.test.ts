// "Earlier cards" after a reload. Wrong once (29 December): it held the answers of this visit alone, so whoever loaded the page anew found
// "No answer yet" after six answers.
import { describe, expect, it } from 'vitest';
import { beforeOf } from './before';
import type { Card, Place, Work } from './types';

const place = (id: string, more: Partial<Place> = {}): Place => ({ id, area: '', question: `Question ${id}?`, state: 'decided', value: `Answer ${id}`, short: '', bot: '', card: `c-${id}`, at: 10, ...more });
const work = (sent: { at: number; items: { id: string; what?: string; value?: string }[] }[]): Work => ({
  state: 'idle', bot: 'scout', sendsAt: null, trouble: '', waiting: [], onTheWay: 0,
  sent: sent.map(({ at, items }) => ({ id: `n${at}`, at, state: 'answered', reply: null, text: '', items: items.map(({ id, what = 'decided', value = `Told ${id}` }) => ({ id, what, question: `Question ${id}?`, value, before: '' })) })),
});
const card = (id: string, at = ''): Card => ({ id, place: at }) as Card;
const keys = (x: readonly { key: string }[]): string[] => x.map((b) => b.key);

describe('what was answered before this visit', () => {
  it('stands there from the Map, the newest first, and what is still open does not', () => {
    expect(keys(beforeOf([place('a', { at: 5 }), place('b', { at: 9 }), place('c', { state: 'open', value: '' })], null, []))).toEqual(['b', 'a']);
  });
  it('an ignored question stands there without an answer', () => {
    expect(beforeOf([place('a', { state: 'ignored', value: 'x' })], null, [])[0]).toMatchObject({ value: '', place: 'a' });
  });
  it('an answer that has no place on the Map comes from the messages, once, with its last words', () => {
    const got = beforeOf([place('a')], work([{ at: 30, items: [{ id: 'outcome:c9:2', value: 'new' }, { id: 'a' }] }, { at: 20, items: [{ id: 'outcome:c9:2', value: 'old' }] }]), []);
    expect(got.map((b) => [b.key, b.value, b.place, b.card])).toEqual([['outcome:c9:2', 'new', '', 'c9'], ['a', 'Answer a', 'a', 'c-a']]);
  });
  it('words about what is being made, and what was measured, are no answers', () => {
    expect(beforeOf([], work([{ at: 1, items: [{ id: 'x', what: 'words' }, { id: 'y', what: 'measured' }, { id: 'z', value: '' }] }]), [])).toEqual([]);
  });
  it('the goal, the folder and a wish are no cards', () => {
    expect(beforeOf([], work([{ at: 1, items: [{ id: 'goal', what: 'goal' }, { id: 'folder', what: 'folder' }, { id: 'wish:w1', what: 'wish' }] }]), [])).toEqual([]);
  });
  it('an idea that was wanted stands there, though its answer has no words', () => {
    expect(beforeOf([], work([{ at: 1, items: [{ id: 'idea:c7', what: 'wanted', value: '' }] }]), [])[0]).toMatchObject({ key: 'idea:c7', card: 'c7', says: 'card.yes' });
  });
  it('a finished thing that was not for them stands there with or without a reason', () => {
    const got = beforeOf([], work([{ at: 2, items: [{ id: 'outcome:c9:1', what: 'again', value: '' }, { id: 'outcome:c9:2', what: 'again', value: 'Too long' }] }, { at: 1, items: [{ id: 'outcome:c9:1', value: 'old' }] }]), []);
    expect(got.map((b) => [b.key, b.value, b.says])).toEqual([['outcome:c9:1', '', 'card.notForMe'], ['outcome:c9:2', 'Too long', undefined]]);
  });
  it('what is open again, or was answered for the person, does not stand there with the old answer', () => {
    const told = work([{ at: 1, items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd', what: 'for_you' }] }]);
    const waits: Work = { ...told, waiting: [{ id: 'c', what: 'open', question: 'Question c?', value: '', before: 'Told c' }] };
    expect(beforeOf([place('a', { state: 'open', value: '' }), place('b', { state: 'for_you' })], waits, [])).toEqual([]);
  });
  it('what was taken back since does not come back from an older message', () => {
    expect(beforeOf([], work([{ at: 2, items: [{ id: 'idea:c7', what: 'open', value: '' }] }, { at: 1, items: [{ id: 'idea:c7', what: 'wanted', value: '' }] }]), [])).toEqual([]);
  });
  it('a card of this visit stands there itself and never twice', () => {
    expect(beforeOf([place('a'), place('b')], work([{ at: 1, items: [{ id: 'idea:c7' }, { id: 'outcome:c8:1' }] }]), [card('c-a'), card('new', 'b'), card('c7'), card('c8')])).toEqual([]);
  });
  it('an agent that names neither has nothing to show', () => {
    expect(beforeOf(undefined, null, [])).toEqual([]);
  });
});
