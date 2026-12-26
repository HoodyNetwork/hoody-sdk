// A card one went back to: its place on the Map decides what is said about it and which answer stands pressed.
import { describe, expect, it } from 'vitest';
import { pressNow, sinceThen } from './back';
import type { Press } from './deck';
import type { Card, Place } from './types';

const card: Pick<Card, 'kind' | 'choices'> = { kind: 'question', choices: [{ id: 'a', text: '8 €', sub: '' }, { id: 'b', text: '9 €', sub: '' }] };
const place = (state: Place['state'], value = ''): Place => ({ id: 'price', area: 'Refills', question: 'Price of a refill', state, value, short: '', bot: '', card: 'c1', at: 0 });
const eight: Press = { kind: 'choice', choice: 'a', value: '8 €' };
const wrote = (text: string): Press => ({ kind: 'own', text, value: text.trim() });
const seen = (press: Press | null, p: Place | undefined, isLast = false) => {
  const since = sinceThen(card, press, p, isLast);
  return [since, pressNow(card, press, p, since)?.choice ?? pressNow(card, press, p, since)?.kind ?? null];
};

describe('the place decides', () => {
  it('pressed 8, and the Map still says 8: nothing changed', () => {
    expect(seen(eight, place('decided', '8 €'))).toEqual(['same', 'a']);
  });
  it('pressed 8, and the Map says 9 by now: decided, and 9 stands pressed', () => {
    expect(seen(eight, place('decided', '9 €'))).toEqual(['decided', 'b']);
  });
  it('pressed 8, and the Map says something that is no answer of the card: decided, and none stands pressed', () => {
    expect(seen(eight, place('decided', '7,50 € in January'))).toEqual(['decided', null]);
  });
  it('skipped, and decided since by Take all or on the Map', () => {
    expect(seen({ kind: 'skip' }, place('decided', '9 €'))).toEqual(['decided', 'b']);
  });
  it('gone past, and answered for the person since', () => {
    expect(seen(null, place('for_you', '9 €'))).toEqual(['decided', 'b']);
  });
  it('taken back on the Map since: open, and none stands pressed', () => {
    expect(seen(eight, place('open'))).toEqual(['open', null]);
  });
  it('the last press, and the Map has not heard of it yet: what was pressed', () => {
    expect(seen(eight, place('open'), true)).toEqual(['same', 'a']);
  });
  it('one’s own words, whole or cut by the agent, are the same answer', () => {
    expect(seen(wrote('Nine, but only in January'), place('decided', 'Nine, but only in January'))).toEqual(['same', 'own']);
    expect(seen(wrote('Nine, but only in January'), place('decided', 'Nine, but only…'))).toEqual(['same', 'own']);
    expect(seen(wrote('Nine'), place('decided', '9 €'))).toEqual(['decided', 'b']);
  });
  it('a card that is no question, or has no place on the Map, keeps what was pressed', () => {
    expect(sinceThen({ kind: 'result' }, { kind: 'good' }, place('decided', '9 €'), false)).toBe('same');
    expect(seen(eight, undefined)).toEqual(['same', 'a']);
  });
});
