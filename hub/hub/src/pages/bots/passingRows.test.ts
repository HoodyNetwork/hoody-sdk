// Vitest: a message is one element from the press (or its first word) on: the log's own row takes the passing row's key and place over
// (parts/passingRows.ts).
import { describe, expect, it } from 'vitest';
import type { LogRow } from './data';
import { PASSING_NONE, passing, rowOfSent, type PassingState } from './parts/passingRows';
import type { Leaving } from './parts/Say';

const row = (seq: number, kind: LogRow['kind'], text: string): LogRow => ({ seq, kind, text, at: '2026-12-01T10:00:00Z', raw: null, delegateTitle: null, sender: null });
const out = (o: Partial<Leaving> = {}): Leaving => ({ id: 7, text: 'Hello', after: 2, at: '2026-12-01T10:01:00Z', state: 'out', ...o });
const LOG = [row(1, 'user', 'One'), row(2, 'bot', 'Two')];
const step = (was: PassingState, o: { rows?: LogRow[]; leaving?: Leaving[]; tail?: string | null; done?: boolean }) => {
  const x = passing(was, { rows: o.rows ?? LOG, leaving: o.leaving ?? [], tail: o.tail ?? null, done: o.done ?? false, now: '2026-12-01T10:02:00Z' });
  return { ...x, keys: x.rows.map((r) => x.markOf(r).key) };
};

describe('the person\'s message', () => {
  it('stands at the end from the press on, and its own row keeps the element', () => {
    const a = step(step(PASSING_NONE, {}).next, { leaving: [out()] });
    expect(a.keys).toEqual(['1', '2', 'out:7']);
    expect(a.rows.at(-1)?.text).toBe('Hello');
    const b = step(a.next, { rows: [...LOG, row(3, 'user', 'Hello')], leaving: [out({ state: 'in' })] });
    expect(b.keys).toEqual(['1', '2', 'out:7']);
    // Also when nothing is said of it any more.
    expect(step(b.next, { rows: [...LOG, row(3, 'user', 'Hello'), row(4, 'bot', 'Hi')] }).keys).toEqual(['1', '2', 'out:7', '4']);
  });
  it('one that did not go stays, and no other row is taken for it', () => {
    const a = step(PASSING_NONE, { rows: [...LOG, row(3, 'user', 'Hello')], leaving: [out({ state: 'failed' })] });
    expect(a.keys).toEqual(['1', '2', '3', 'out:7']);
  });
  it('two sent one after the other keep their order and their own rows', () => {
    const two = [out(), out({ id: 8, text: 'And this' })];
    const a = step(PASSING_NONE, { leaving: two });
    expect(a.keys).toEqual(['1', '2', 'out:7', 'out:8']);
    expect(step(a.next, { rows: [...LOG, row(3, 'user', 'Hello'), row(4, 'user', 'And this')], leaving: two }).keys).toEqual(a.keys);
  });
});

describe('the reply being written', () => {
  it('is one row whose record takes it over when it ends', () => {
    const a = step(PASSING_NONE, { tail: 'He' }), b = step(a.next, { tail: 'Hello the' });
    expect(a.keys).toEqual(['1', '2', 'live:1']);
    expect(b.keys).toEqual(a.keys);
    expect(b.markOf(b.rows.at(-1)!).live).toBe('on');
    const c = step(b.next, { rows: [...LOG, row(3, 'bot', 'Hello there')] });
    expect(c.keys).toEqual(a.keys);
    expect(c.markOf(c.rows.at(-1)!).live).toBeUndefined();
  });
  it('whose row is here before its end is told stands there once, in the same element', () => {
    const a = step(PASSING_NONE, { tail: 'Hello there' });
    const rows = [...LOG, row(3, 'bot', 'Hello there')];
    const b = step(a.next, { rows, tail: 'Hello there', done: true });
    expect(b.keys).toEqual(['1', '2', 'live:1']);
    expect(b.rows.at(-1)?.seq).toBe(3);
    // Told once more, then no more: nothing moves. The next reply is an element of its own.
    const c = step(b.next, { rows, tail: 'Hello there', done: true });
    expect(c.keys).toEqual(b.keys);
    expect(step(c.next, { rows }).keys).toEqual(b.keys);
    expect(step(c.next, { rows, tail: 'More' }).keys).toEqual(['1', '2', 'live:1', 'live:2']);
  });
  it('finished and in the log already when the thread is first drawn, it stands there once', () => {
    const a = step(PASSING_NONE, { tail: 'Tw' });
    expect(a.keys).toEqual(['1', '2']);
    const b = step(a.next, { tail: 'Two', done: true });
    expect(b.keys).toEqual(['1', '2']);
    // Another one that begins with the same words shows with the first that differs.
    expect(step(b.next, { tail: 'Two more' }).keys).toEqual(['1', '2', 'live:1']);
  });
  it('known from its start, it is not told again under what the person sends next', () => {
    const a = step(PASSING_NONE, { tail: 'Tw' });
    const b = step(a.next, { tail: 'Two', leaving: [out()] });
    expect(b.keys).toEqual(['1', '2', 'out:7']);
    expect(step(b.next, { rows: [...LOG, row(3, 'user', 'Hello')], leaving: [out({ state: 'in' })], tail: 'Two', done: true }).keys).toEqual(['1', '2', 'out:7']);
  });
  it('a message sent while it is written stands below it, before and after its end', () => {
    const a = step(PASSING_NONE, { tail: 'He' });
    const later = [out({ at: '2026-12-01T10:03:00Z' })];
    const b = step(a.next, { tail: 'Hello the', leaving: later });
    expect(b.keys).toEqual(['1', '2', 'live:1', 'out:7']);
    expect(step(b.next, { rows: [...LOG, row(3, 'bot', 'Hello there')], leaving: later }).keys).toEqual(b.keys);
  });
  it('a message that waits its turn stands below a reply that begins after it was sent', () => {
    const waiting = [out({ state: 'in', queued: true })];
    const a = step(PASSING_NONE, { leaving: waiting });
    expect(step(a.next, { leaving: waiting, tail: 'Still the first' }).keys).toEqual(['1', '2', 'live:1', 'out:7']);
  });
  it('the row of another message is never taken for one that waits', () => {
    const waiting = { text: 'Then write the notes', after: 2 };
    const rows = [...LOG, row(3, 'user', 'Check the build')];
    expect(step(PASSING_NONE, { rows, leaving: [out({ ...waiting, state: 'in' })] }).keys).toEqual(['1', '2', '3', 'out:7']);
    expect(rowOfSent(rows, waiting)).toBeNull();
    // Nor one that only begins alike, nor a message with words for files alone.
    const longer = { text: 'Check the build and deploy', after: 2 };
    expect(step(PASSING_NONE, { rows, leaving: [out({ ...longer, state: 'in' })] }).keys).toEqual(['1', '2', '3', 'out:7']);
    expect(rowOfSent(rows, longer)).toBeNull();
    expect(rowOfSent(rows, { text: '', after: 2 })).toBeNull();
    // Its own is, also with other spaces than it was sent with.
    expect(rowOfSent([...rows, row(4, 'user', 'Then write\n the notes')], waiting)?.seq).toBe(4);
  });
  it('a message from a chat app never takes the place of the person\'s own', () => {
    const other = { ...row(3, 'user', 'Hello'), sender: { who: 'Sam', via: 'telegram' } } as LogRow;
    const a = step(PASSING_NONE, { rows: [...LOG, other], leaving: [out({ state: 'in' })] });
    expect(a.keys).toEqual(['1', '2', '3', 'out:7']);
  });
  it('another reply that begins at once is another element', () => {
    const a = step(PASSING_NONE, { tail: 'The first reply' });
    const b = step(a.next, { rows: [...LOG, row(3, 'bot', 'The first reply')], tail: 'Now the second' });
    expect(b.keys).toEqual(['1', '2', 'live:1', 'live:2']);
  });
});

it('only what came while the thread was on screen is fresh', () => {
  const a = step(step(PASSING_NONE, {}).next, { rows: [...LOG, row(3, 'bot', 'New')] });
  expect(a.rows.map((r) => a.markOf(r).fresh)).toEqual([false, false, true]);
});
