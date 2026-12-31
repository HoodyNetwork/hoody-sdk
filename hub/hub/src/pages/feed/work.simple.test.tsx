// What the agent says about its Bot (`work`), read as the contract for version 1 writes it, and the one line it becomes.
import { describe, expect, test } from 'vitest';
import type { DeckState, Given } from './deck';
import { workOf } from './parse';
import type { Card, Feed, Work } from './types';
import { goesOut, heardBy, isToldTo, offlineSay, onTheWay, sayOf, takesBack, type Looks } from './work';

/** The example of the contract, letter by letter. */
const EXAMPLE = {
  state: 'waits', bot: 'chief', sends_at: '2026-12-26T20:10:08Z', trouble: '',
  waiting: [{ id: 'price', what: 'decided', question: 'What should one refill cost?', value: '$14', before: '' }],
  sent: [{ id: 'd7', message: 'msg_81', at: '2026-12-26T20:09:31Z', state: 'answered', turn: 'turn_40', reply: 212, text: 'The label is in label.svg ...', items: [{ id: 'scent', what: 'decided', question: 'Which scent comes first?', value: 'Vanilla', before: '' }] }],
};

describe('reading it', () => {
  test('the example of the contract', () => {
    expect(workOf(EXAMPLE)).toEqual({
      state: 'waits', bot: 'chief', sendsAt: Date.parse('2026-12-26T20:10:08Z'), trouble: '', waiting: EXAMPLE.waiting,
      sent: [{ id: 'd7', at: Date.parse('2026-12-26T20:09:31Z'), state: 'answered', reply: 212, text: 'The label is in label.svg ...', items: EXAMPLE.sent[0]!.items }], onTheWay: null,
    });
  });
  test('how many are on their way: the agent’s own number, or counted where it gives none', () => {
    expect(onTheWay(workOf({ ...EXAMPLE, on_the_way: 5 }))).toBe(5);
    expect(onTheWay(workOf(EXAMPLE))).toBe(1);
    expect(onTheWay(workOf({ ...EXAMPLE, sent: [{ ...EXAMPLE.sent[0], state: 'working' }, { ...EXAMPLE.sent[0], id: 'd6', state: 'sent' }] }))).toBe(3);
    expect(onTheWay(null)).toBe(0);
  });
  test.each([['null: the agent reaches no Bots', null], ['an agent of today', undefined], ['a state this page does not know', { ...EXAMPLE, state: 'dreams' }]])('%s: nothing is known', (_, raw) => {
    expect(workOf(raw)).toBeNull();
  });
  test('a message in a state this page does not know is left out, the others stay', () => {
    expect(workOf({ ...EXAMPLE, sent: [{ ...EXAMPLE.sent[0], state: 'napping' }, EXAMPLE.sent[0]] })!.sent).toHaveLength(1);
  });
  test('sends_at counts only while something waits', () => {
    expect(workOf({ ...EXAMPLE, state: 'idle' })!.sendsAt).toBeNull();
  });
});

const card = (id: string, more: Partial<Card> = {}): Card => ({ id, kind: 'question', place: '', title: id, ...more }) as Card;
const given = (c: Card, kind: Given['press']['kind'] = 'choice', stands: Given['stands'] = 'taken'): Given => ({ key: `key-${c.id}`, card: c, press: { kind, value: 'Vanilla' }, stands });
const news = (id: string, state: Work['sent'][number]['state'], ...items: string[]): Work['sent'][number] => ({ id, at: 0, state, reply: state === 'answered' ? 212 : null, text: state === 'answered' ? 'It is done.' : '', items: items.map((x) => ({ id: x, what: 'decided', question: x, value: '', before: '' })) });
const work = (more: Partial<Work> = {}): Work => ({ state: 'idle', bot: 'chief', sendsAt: null, trouble: '', waiting: [], sent: [], onTheWay: null, ...more });
const state = (w: Work | null, all: Given[] = [], takeable: DeckState['takeable'] = null): Pick<DeckState, 'given' | 'feed' | 'takeable'> =>
  ({ given: Object.fromEntries(all.map((g) => [g.card.id, g])), feed: { work: w } as Feed, takeable });

/** No card of the Bot is anywhere, and `fresh` has just ended. */
const looks = (...fresh: string[]): Looks => ({ fresh, cardOf: () => undefined, isAhead: () => false });

/** An agent that says it for the whole message only. By each single answer: outcome.simple.test.tsx. */
describe('the one line', () => {
  const open = card('open');
  test('nothing is known of the Bots: nothing is said', () => expect(sayOf(state(null), open, looks())).toBeNull());
  test('nothing was sent yet', () => expect(sayOf(state(work()), open, looks())).toEqual({ is: 'none' }));
  test.each([
    ['sent', { is: 'sent', undo: null, until: null }], ['working', { is: 'working', since: 0 }], ['answered', { is: 'answered', text: 'It is done.', reply: 212 }], ['over', { is: 'over', why: '', news: 'd1' }],
  ] as const)('the last message is %s', (is, says) => expect(sayOf(state(work({ sent: [news('d1', is, 'a')] })), open, looks())).toEqual(says));
  test('an answer the Bot has just given stands before what it works on now', () => {
    const w = work({ sent: [news('d2', 'working', 'b'), news('d1', 'answered', 'a')] });
    expect(sayOf(state(w), open, looks('d1/a/said'))).toMatchObject({ is: 'answered' });
    expect(sayOf(state(w), open, looks())).toMatchObject({ is: 'working' });
  });
  test('on an answered card it speaks of that answer, by the card or by its place on the Map', () => {
    const a = card('a'), b = card('b', { place: 'scent' });
    const w = work({ sent: [news('d3', 'working', 'c'), news('d2', 'answered', 'scent'), news('d1', 'over', 'a')] });
    const s = state(w, [given(a), given(b)]);
    expect(sayOf(s, a, looks())).toMatchObject({ is: 'over' });
    expect(sayOf(s, b, looks())).toMatchObject({ is: 'answered' });
  });
  test('answered anew: what the Bot said to the first answer is not said of the second', () => {
    const a = card('a');
    const w = work({ state: 'waits', waiting: news('', 'sent', 'a').items, sent: [news('d1', 'answered', 'a')] });
    expect(sayOf(state(w, [given(a)]), a, looks())).toMatchObject({ is: 'sent' });
  });
  describe('words about what was being made', () => {
    /** Told with a message of their own, after an answer that is answered. */
    const words = (is: string, others: string[] = []): Work => workOf({
      state: 'idle', bot: 'chief', waiting: [], sent: [
        { id: 'd2', at: '2026-12-26T20:09:31Z', state: 'working', reply: null, text: '', items: [{ id: 'words:7', what: 'words', question: 'Your slip', value: 'In blue', before: '', point: 15, state: is }, ...others.map((id) => ({ id, what: 'decided', question: id, value: '', before: '', point: 16, state: 'working' }))] },
        { id: 'd1', at: '2026-12-26T20:01:31Z', state: 'answered', reply: 212, text: 'It is done.', items: [{ id: 'a', what: 'decided', question: 'a', value: '', before: '', point: 14, state: 'said' }] },
      ],
    })!;
    test('said: they are no news, and the line does not fall back to them', () => {
      expect(sayOf(state(words('said')), open, looks('d2/words:7/said', 'd2/words:7'))).toEqual({ is: 'answered', text: 'It is done.', reply: 212 });
      expect(sayOf(state(words('said', ['b'])), open, looks())).toMatchObject({ is: 'working' });
    });
    test.each(['sent', 'working', 'question', 'over'])('%s: they are treated like an answer', (is) => {
      const asAnswer = { ...words(is), sent: words(is).sent.map((n) => ({ ...n, items: n.items.map((i) => ({ ...i, what: 'decided' })) })) } as Work;
      expect(sayOf(state(words(is)), open, looks())).toEqual(sayOf(state(asAnswer), open, looks()));
      expect(sayOf(state(words(is)), open, looks())).not.toMatchObject({ is: 'answered', reply: 212 });
    });
    test('they are known by what they say, once more only when they were told again', () => {
      const w = words('sent');
      expect([isToldTo(w, 'In  blue', []), isToldTo(w, 'In red', []), isToldTo(w, 'In blue', ['words:7'])]).toEqual([true, false, false]);
    });
  });
  test('what was said about a whole finished card belongs to that card', () => {
    const c = card('c51', { kind: 'outcome' });
    const w = work({ sent: [news('d2', 'working', 'x'), news('d1', 'answered', 'outcome:c51')] });
    expect(sayOf(state(w, [given(c, 'not_for_me')]), c, looks())).toMatchObject({ is: 'answered' });
  });
  test('trouble, no Bot and "Only ask me" go before all of it', () => {
    const sent = [news('d1', 'working', 'a')];
    const trouble = 'This Bot is not there any more. Put another one into the Feed.';
    expect(sayOf(state(work({ state: 'trouble', trouble, sent })), open, looks())).toEqual({ is: 'trouble', text: trouble });
    expect(sayOf(state(work({ state: 'no_bot', sent })), open, looks())).toEqual({ is: 'no_bot' });
    expect(sayOf(state(work({ state: 'off', sent })), open, looks())).toEqual({ is: 'off' });
  });
  test('Undo stands as long as the agent says that the answer waits, and until when is the agent’s word', () => {
    const a = card('a');
    const w = work({ state: 'waits', sendsAt: 5000 });
    expect(takesBack(state(w, [given(a)], { key: 'key-a', untilSent: true }))).toEqual({ is: 'sent', undo: 'key-a', until: 5000 });
    expect(takesBack(state(w, [given(a)]))).toBeNull();
  });
  // Wrong once (29 December): only "Noted." stood there while the Undo lasted, and nobody saw that the Bot could not be reached.
  test('the Bot cannot be reached: what it is to hear says so beside its Undo, and what stays here does not', () => {
    const a = card('a'), key = { key: 'key-a', untilSent: true };
    const w = work({ state: 'trouble', trouble: 'The Bot could not be reached.' });
    expect(takesBack(state(w, [given(a)], key))).toEqual({ is: 'noted', undo: 'key-a', until: null, trouble: 'The Bot could not be reached.' });
    expect(takesBack(state(w, [given(a, 'ignore')], key))).not.toHaveProperty('trouble');
    expect(takesBack(state(w, [given(card('a', { kind: 'outcome' }), 'good')], key))).not.toHaveProperty('trouble');
    expect(takesBack(state(work(), [given(a)], key))).not.toHaveProperty('trouble');
  });
  test('who hears an answer: the Bot whose own question it was, unless the agent has it among what is for the first', () => {
    const own = card('a', { bot: 'desk', from: 'bot' }), feeds = card('b', { bot: 'desk', from: 'noticed' });
    const item = { id: 'a', what: 'decided', question: 'a', value: 'Vanilla', before: '' };
    expect(heardBy(work(), own, 'chief')).toBe('desk');
    expect(heardBy(work({ forOthers: [{ ...item, id: 'b' }] }), feeds, 'chief')).toBe('desk');
    expect(heardBy(work(), feeds, 'chief')).toBe('chief');
    // An older agent tells the first Bot all of it.
    expect(heardBy(work({ waiting: [item] }), own, 'chief')).toBe('chief');
    expect(heardBy(work({ sent: [news('d1', 'sent', 'a')] }), own, 'chief')).toBe('chief');
    expect(heardBy(null, undefined, 'chief')).toBe('chief');
  });
  test('without a connection it says how many answers are kept here, and gives the last one back', () => {
    const a = given(card('a'));
    const out = (g: Given): DeckState['outbox'][number] => ({ type: 'answer', key: g.key, card: g.card, press: g.press, revision: 1, tries: 0, notBefore: 0 });
    expect(offlineSay({ takeable: null, outbox: [out(given(card('b'), 'skip'))] })).toEqual({ is: 'offline', undo: null, count: 0 });
    expect(offlineSay({ takeable: { key: a.key, untilSent: true }, outbox: [out(a)] })).toEqual({ is: 'offline', undo: 'key-a', count: 1 });
  });
  test('what the Bot does not hear of is not called sent', () => {
    expect(takesBack(state(work(), [given(card('a', { kind: 'outcome' }), 'good')], { key: 'key-a', untilSent: false }))).toMatchObject({ is: 'noted' });
    for (const g of [given(card('a'), 'ignore'), given(card('a', { kind: 'idea' }), 'not_for_me')]) {
      expect(takesBack(state(work(), [g], { key: 'key-a', untilSent: false }))).toMatchObject({ is: 'ignored', undo: 'key-a' });
      // Afterwards the line speaks of the Bot again, also on that card.
      expect(sayOf(state(work(), [g]), g.card, looks())).toEqual({ is: 'none' });
    }
    expect(goesOut({ kind: 'result' }, { kind: 'good' }, work())).toBe(false);
    expect(goesOut({ kind: 'result' }, { kind: 'not_for_me' }, work())).toBe(false);
    expect(goesOut({ kind: 'outcome' }, { kind: 'not_for_me' }, work())).toBe(true);
    expect(goesOut({ kind: 'take' }, { kind: 'take_all' }, work())).toBe(true);
    for (const is of ['paused', 'no_bot', 'off'] as const) expect(goesOut({ kind: 'question' }, { kind: 'choice' }, work({ state: is }))).toBe(false);
    expect(goesOut({ kind: 'question' }, { kind: 'choice' }, null)).toBe(false);
  });
});
