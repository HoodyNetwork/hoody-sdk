// What the last press led to: in English the agent's own sentence, in other languages the page's for the same parts, before
// the answer is in the short line; never two of them, and never other words for the same thing.
import { describe, expect, it } from 'vitest';
import type { Translate } from '@kit';
import { behindAnswer, ledLine, type Pressed } from './led';
import type { Card, Led } from './types';
import strings from './strings.en.json';

const texts: Record<string, string | undefined> = strings;
const t: Translate<typeof strings> = (key, values) => {
  const v: Record<string, unknown> = { ...values };
  const text = texts[key] ?? texts[`${key}_${v.count === 1 ? 'one' : 'other'}`] ?? `missing: ${key}`;
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(v[name]));
};
const led = (what: Led['what'], title = '', count = 0): Led[] => [{ what, title, count }];
const pressed = (more: Partial<Pressed> = {}): Pressed => ({ press: { kind: 'choice', choice: 'a', value: 'Vanilla' }, cardKind: 'question', items: [], led: [], onlySuggested: '', said: '', value: 'Vanilla', ...more });
const line = (more: Partial<Pressed>, english = true): string => {
  const { strong, text } = ledLine(pressed(more), t, english);
  return [strong, text].filter(Boolean).join(' ');
};
const item = (value: string) => ({ card: '', place: value, question: '', value });

describe('the line about the last press', () => {
  it('in English: the agent’s sentence whole, with everything it names; the answer is the bold part and stands once', () => {
    const said = 'Vanilla. Refill page is being written for it. One question fell away with it. Price list is out of date now. From now on, answers about the look are only suggested, not given for you.';
    expect(ledLine(pressed({ said, led: led('started', 'Refill page') }), t, true)).toEqual({ strong: 'Vanilla.', text: said.slice('Vanilla. '.length) });
    expect(ledLine(pressed({ said: 'Vanilla. It is on the map now.', led: led('on_map') }), t, true)).toEqual({ strong: 'Vanilla.', text: 'It is on the map now.' });
    // One that does not begin with the answer stands as it is.
    expect(ledLine(pressed({ said: 'Noted.' }), t, true)).toEqual({ strong: '', text: 'Noted.' });
  });
  it.each<[string, Partial<Pressed>, string]>([
    ['skip, a question', { press: { kind: 'skip' }, value: '' }, 'Skipped, still open on the Map.'],
    ['skip, a finished draft', { press: { kind: 'skip' }, cardKind: 'result', value: '' }, 'Skipped, it stays a draft.'],
    ['skip, an idea', { press: { kind: 'skip' }, cardKind: 'idea', value: '' }, 'Skipped, nothing is made of it.'],
    ['skip, several at once', { press: { kind: 'skip' }, cardKind: 'take', value: '' }, 'Skipped, what it asked is still open on the Map.'],
    ['skip, five answers', { press: { kind: 'skip' }, cardKind: 'for_you', value: '' }, 'Skipped. Nothing more is answered for you until you have looked.'],
    ['one by one', { press: { kind: 'one_by_one' }, cardKind: 'take', value: '' }, 'The questions come back one by one.'],
    ['all fine', { press: { kind: 'all_fine' }, cardKind: 'for_you', value: '' }, 'Good. They stay marked as answered for you.'],
    ['an answer', {}, 'Vanilla. It is on the Map now.'],
    ['three at once', { press: { kind: 'take_all' }, cardKind: 'take', items: [item('Vanilla'), item('8 €'), item('Keep it. Fill it again.')], value: '' }, 'Vanilla; 8 €; Keep it. Fill it again. All three are on the Map now.'],
    ['good, a draft', { press: { kind: 'good' }, cardKind: 'result', value: '' }, 'Good. It stays a draft until you put it in.'],
    ['good, an idea', { press: { kind: 'good' }, cardKind: 'idea', value: '' }, 'Good. Refill page is being written.'],
    ['not for me, a draft', { press: { kind: 'not_for_me' }, cardKind: 'result', value: '' }, 'Not for you. A new version is being written.'],
    ['not for me, an idea', { press: { kind: 'not_for_me' }, cardKind: 'idea', value: '' }, 'Not for you. Nothing is made of it.'],
  ])('the words that stand at once stay when the agent’s answer comes: %s', (_, more, said) => {
    const before = line(more);
    expect(before).not.toBe('');
    expect(said.startsWith(before)).toBe(true);
    expect(line({ ...more, said })).toBe(said);
  });
  it.each<[Led[], string]>([
    [led('started', 'Refill page', 1), 'Vanilla. “Refill page” is being made now.'],
    [led('started'), 'Vanilla. Something is being made now.'],
    [led('waits', 'Refill page', 1), 'Vanilla. “Refill page” still has to wait.'],
    [led('waits', 'Refill page', 2), 'Vanilla. 2 things still have to wait.'],
    [led('fell_away', '', 1), 'Vanilla. 1 question is no longer needed.'],
    [led('fell_away', '', 3), 'Vanilla. 3 questions are no longer needed.'],
    [led('out_of_date', 'Refill page', 1), 'Vanilla. “Refill page” was made before this answer.'],
    [led('out_of_date', '', 2), 'Vanilla. 2 things were made before this answer.'],
    [led('on_map'), 'Vanilla. It is on the Map now.'],
    [led('for_you'), 'Vanilla.'],
  ])('in another language, and from an agent without a sentence: the page’s own for the part (%o)', (parts, want) => {
    expect(line({ led: parts, said: 'Vanilla. Something else.' }, false)).toBe(want);
    expect(line({ led: parts })).toBe(want);
  });
  it('in another language: a skip is said once, several answers stand on the Map, and no English comes through', () => {
    for (const [cardKind, what, want] of [['question', 'skipped', 'Skipped, still open on the Map.'], ['result', 'draft', 'Skipped, it stays a draft.'], ['idea', 'nothing', 'Skipped, nothing is made of it.']] as [Card['kind'], Led['what'], string][]) {
      expect(line({ press: { kind: 'skip' }, cardKind, value: '', led: led(what), said: 'English.' }, false)).toBe(want);
    }
    const take = (n: number) => line({ press: { kind: 'take_all' }, cardKind: 'take', items: ['a', 'b', 'c'].slice(0, n).map(item), value: '', led: led('on_map'), said: 'English.' }, false);
    expect(take(3)).toBe('a; b; c. All three are on the Map now.');
    expect(take(2)).toBe('a; b. 2 answers are on the Map now.');
    expect(line({ said: 'Vanilla. It is on the map now.' }, false)).toBe('Vanilla.');
  });
  it('in another language: everything the answer led to is named, in the agent’s order, and its note', () => {
    const all = [...led('started', 'Refill page'), ...led('fell_away', '', 1), ...led('out_of_date', 'Price list', 1)];
    expect(line({ led: all, onlySuggested: 'look', said: 'English.' }, false)).toBe('Vanilla. “Refill page” is being made now. 1 question is no longer needed. “Price list” was made before this answer. From now on, answers about the look are only suggested, not given for you.');
    // Several answers are on the Map whatever else they led to.
    const take: Partial<Pressed> = { press: { kind: 'take_all' }, cardKind: 'take', items: ['a', 'b', 'c'].map(item), value: '' };
    expect(line({ ...take, led: led('started', 'Refill page') }, false)).toBe('a; b; c. All three are on the Map now. “Refill page” is being made now.');
    expect(line(take, false)).toBe('a; b; c.');
    // A topic this page has no words for, and the note after a skip.
    expect(line({ press: { kind: 'skip' }, value: '', led: led('skipped'), onlySuggested: 'scope' }, false)).toBe('Skipped, still open on the Map. From now on, answers like this one are only suggested, not given for you.');
  });
  it('an answer that brings its own full stop, or a question mark, gets no second one', () => {
    const own = 'Keep your glass. Fill it again.';
    expect(line({ press: { kind: 'own', text: own }, value: own, led: led('on_map') })).toBe(`${own} It is on the Map now.`);
    expect(line({ press: { kind: 'own', text: 'Why not both?' }, value: 'Why not both?', led: led('on_map') })).toBe('Why not both? It is on the Map now.');
    expect(line({ press: { kind: 'own', text: 'Mal sehen…' }, value: 'Mal sehen…' })).toBe('Mal sehen…');
    // The agent's own sentence, whether it ends the answer once or twice.
    for (const said of [`${own} It is on the map now.`, `${own}. It is on the map now.`]) expect(ledLine(pressed({ press: { kind: 'own', text: own }, value: own, said }), t, true)).toEqual({ strong: own, text: 'It is on the map now.' });
  });
});

describe('what the agent says behind an answer', () => {
  it.each([
    ['Vanilla. It is on the map now.', 'Vanilla', 'It is on the map now.'],
    ['Why not both? It is on the map now.', 'Why not both?', 'It is on the map now.'],
    ['At 8 a.m. It is on the map now.', 'At 8 a.m.', 'It is on the map now.'],
    ['Two words. It is on the map now.', ' Two\n words. ', 'It is on the map now.'],
    ['We tell them first and… It is on the map now.', 'We tell them first and then we ask everybody else', 'It is on the map now.'],
    ['Vanilla.', 'Vanilla', ''],
  ])('%s', (said, answer, want) => {
    expect(behindAnswer(said, [undefined, '', answer])).toBe(want);
  });
  it('another beginning, or a longer word that begins the same: not cut', () => {
    expect(behindAnswer('Noted.', ['Vanilla'])).toBeNull();
    expect(behindAnswer('Vanilla milk. It is on the map now.', ['Vanilla'])).toBeNull();
  });
});
