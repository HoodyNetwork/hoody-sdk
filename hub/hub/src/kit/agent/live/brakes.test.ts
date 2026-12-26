// The brakes of the live status, each by itself: when no question may be sent, what the book holds, and that broken evidence never
// buys more questions.
import { describe, expect, it } from 'vitest';
import {
  booked, bookOf, EMPTY_BOOK, EMPTY_NOTES, HALF_USED, noted, notesOf, PER_BOT_MS, PER_DAY, QUIET_MAX_MS, QUIET_MS, quieted, READING_FRESH_MS, refusalOf, scored,
  type AskFacts, type Book,
} from './brakes';

const NOW = Date.UTC(2026, 11, 25, 12);
const DAY = '2026-12-25';
const facts = (o: Partial<AskFacts> = {}): AskFacts => ({ on: true, visible: true, onScreen: true, used: { pct: 10, at: NOW - 60_000 }, bot: 'b1', cost: 1, ...o });
const book = (o: Partial<Book> = {}): Book => ({ day: DAY, n: 0, quietUntil: 0, last: {}, ...o });
const verdict = (f: Partial<AskFacts> = {}, b: Partial<Book> = {}) => refusalOf(facts(f), book(b), NOW, DAY);

describe('when a question may be sent', () => {
  it('may be sent with the setting on, the tab and the line in sight, and more than half left', () => {
    expect(verdict()).toBeNull();
    expect(refusalOf(facts(), EMPTY_BOOK, NOW, DAY)).toBeNull();
  });
  it('is not sent with the setting off, in a hidden tab, or for a line that is not on the screen', () => {
    expect(verdict({ on: false })).toBe('off');
    expect(verdict({ visible: false })).toBe('hidden');
    expect(verdict({ onScreen: false })).toBe('offscreen');
  });
  it('is not sent when the allowance was not read, or too long ago', () => {
    expect(verdict({ used: null })).toBe('unread');
    expect(verdict({ used: { pct: 0, at: NOW - READING_FRESH_MS - 1 } })).toBe('unread');
    expect(verdict({ used: { pct: 0, at: NOW - READING_FRESH_MS } })).toBeNull();
    // A reading from the future is a clock that was set back.
    expect(verdict({ used: { pct: 0, at: NOW + READING_FRESH_MS + 1 } })).toBe('unread');
  });
  it('is not sent when less than half of the allowance may be left', () => {
    expect(HALF_USED).toBe(50);
    expect(verdict({ used: { pct: 40, at: NOW } })).toBeNull();
    for (const pct of [50, 60, 100]) expect(verdict({ used: { pct, at: NOW } })).toBe('half');
  });
  it('asks at most once in 30 seconds for one Bot, and lets another Bot ask', () => {
    expect(PER_BOT_MS).toBe(30_000);
    expect(verdict({}, { last: { b1: NOW - 29_999 } })).toBe('soon');
    expect(verdict({}, { last: { b1: NOW - 30_000 } })).toBeNull();
    expect(verdict({ bot: 'b2' }, { last: { b1: NOW - 1 } })).toBeNull();
  });
  it('asks at most 40 questions a day, and a request with the time counts as two', () => {
    expect(PER_DAY).toBe(40);
    expect(verdict({}, { n: 39 })).toBeNull();
    expect(verdict({ cost: 2 }, { n: 39 })).toBe('day');
    expect(verdict({}, { n: 40 })).toBe('day');
    expect(verdict({}, { n: 40, day: '2026-12-24' })).toBeNull();
  });
  it('is quiet for an hour after a limit or an error, longer when the agent names a longer wait, a day at most', () => {
    expect(QUIET_MS).toBe(3_600_000);
    expect(quieted(book(), NOW, null).quietUntil).toBe(NOW + QUIET_MS);
    expect(quieted(book(), NOW, 5_000).quietUntil).toBe(NOW + QUIET_MS);
    expect(quieted(book(), NOW, 3 * QUIET_MS).quietUntil).toBe(NOW + 3 * QUIET_MS);
    expect(quieted(book(), NOW, 1e12).quietUntil).toBe(NOW + QUIET_MAX_MS);
    // A shorter one never ends a longer one.
    expect(quieted(book({ quietUntil: NOW + 5 * QUIET_MS }), NOW, null).quietUntil).toBe(NOW + 5 * QUIET_MS);
    expect(verdict({}, { quietUntil: NOW + 1 })).toBe('quiet');
    expect(verdict({}, { quietUntil: NOW })).toBeNull();
  });
});

describe('the book', () => {
  it('counts per day and keeps only the last question of Bots asked about just now', () => {
    const a = booked(book({ n: 3, last: { old: NOW - PER_BOT_MS, b2: NOW - 5 } }), 'b1', 2, NOW, DAY);
    expect(a).toEqual({ day: DAY, n: 5, quietUntil: 0, last: { b2: NOW - 5, b1: NOW } });
    expect(booked(book({ n: 40, day: '2026-12-24' }), 'b1', 1, NOW, DAY).n).toBe(1);
  });
  it('reads back what it wrote, and an empty store as an empty book', () => {
    const b = booked(EMPTY_BOOK, 'b1', 1, NOW, DAY);
    expect(bookOf(JSON.stringify(b), DAY)).toEqual(b);
    expect(bookOf(null, DAY)).toEqual(EMPTY_BOOK);
  });
  it('a text that does not read is a full day, never an empty one', () => {
    for (const text of ['', '{', '[]', '{"day":"2026-12-25"}', '{"day":"2026-12-25","n":-1,"quietUntil":0}', '{"day":1,"n":0,"quietUntil":0}']) {
      const b = bookOf(text, DAY);
      expect(b.broken, text).toBe(true);
      expect(refusalOf(facts(), b, NOW, DAY), text).toBe('day');
    }
  });
});

describe('the notes', () => {
  it('keep an answer per situation, also "none of these", and drop what does not read', () => {
    const n = noted(noted(EMPTY_NOTES, NOW, { key: 'k1', a: 'writing_code' }, { key: 't1', p: [0, 1, 0, 0, 0] }), NOW + 1, { key: 'k2', a: null }, null);
    expect(notesOf(JSON.stringify(n))).toEqual(n);
    expect(n.said.k2).toEqual({ a: null, at: NOW + 1 });
    expect(notesOf('{"said":{"k":{"a":"make_coffee","at":1}},"time":{"t":{"p":["x"],"at":1}},"score":{"past":{"hits":3,"total":2}}}')).toEqual(EMPTY_NOTES);
    expect(notesOf('nonsense')).toEqual(EMPTY_NOTES);
  });
  it('stay small: the oldest answers go', () => {
    let n = EMPTY_NOTES;
    for (let i = 0; i < 200; i++) n = noted(n, NOW + i, { key: `k${i}`, a: null }, { key: `t${i}`, p: [1, 0, 0, 0, 0] });
    expect(Object.keys(n.said)).toHaveLength(80);
    expect(n.said.k199).toBeDefined();
    expect(n.said.k0).toBeUndefined();
    expect(Object.keys(n.time)).toHaveLength(80);
  });
  it('a score forgets slowly', () => {
    let n = EMPTY_NOTES;
    for (let i = 0; i < 20; i++) n = scored(n, 'steps', false);
    for (let i = 0; i < 20; i++) n = scored(n, 'steps', true);
    const s = n.score.steps!;
    expect(s.total).toBeLessThanOrEqual(20);
    expect(s.hits / s.total).toBeGreaterThan(0.6);
  });
});
