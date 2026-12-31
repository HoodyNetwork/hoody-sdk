import { describe, expect, it } from 'vitest';
import { eachOnce, findSent, nextExample, walkKey, withStarter, type SentRow } from './before.pure';

const row = (id: string, text: string, at: number | null, more: Partial<SentRow> = {}): SentRow => ({ id, text, at, ...more });

describe('the messages sent before', () => {
  it('stand newest first, each text once, one without a time last', () => {
    const rows = eachOnce([row('a', 'run the tests', 10), row('b', 'fix the login', 30), row('c', 'run  the tests', 20), row('d', 'old one', null)]);
    expect(rows.map((r) => r.id)).toEqual(['b', 'c', 'd']);
  });

  it('drop a beginning once the whole message is known, and keep it before', () => {
    const cut = row('a', 'Read this project and…', 10, { cut: true });
    expect(eachOnce([cut]).map((r) => r.id)).toEqual(['a']);
    expect(eachOnce([cut, row('b', 'Read this project and explain it.', 10)]).map((r) => r.id)).toEqual(['b']);
  });

  it('are found by every typed word, also in the title of the chat', () => {
    const rows = [row('a', 'Run the tests', 2, { where: 'API server' }), row('b', 'Run the build', 1)];
    expect(findSent(rows, 'run API').map((r) => r.id)).toEqual(['a']);
    expect(findSent(rows, '  ').map((r) => r.id)).toEqual(['a', 'b']);
    expect(findSent(rows, 'deploy')).toEqual([]);
  });
});

describe('the arrow keys in the box', () => {
  const rows = [row('a', 'newest', 3), row('b', 'middle', 2), row('c', 'oldest', 1)];

  it('go back from the empty box and forward again to what stood there', () => {
    const one = walkKey('ArrowUp', '', null, rows)!;
    expect(one.put).toBe('newest');
    const two = walkKey('ArrowUp', one.put, one.walk, rows)!;
    expect(two.put).toBe('middle');
    const back = walkKey('ArrowDown', two.put, two.walk, rows)!;
    expect(back.put).toBe('newest');
    expect(walkKey('ArrowDown', back.put, back.walk, rows)).toEqual({ walk: null, put: '' });
  });

  it('stay at the oldest one', () => {
    expect(walkKey('ArrowUp', 'oldest', { at: 2, typed: '' }, rows)).toEqual({ walk: { at: 2, typed: '' }, put: 'oldest' });
  });

  it('never replace a text the person is writing', () => {
    expect(walkKey('ArrowUp', 'my own words', null, rows)).toBeNull();
    expect(walkKey('ArrowUp', 'newest, changed', { at: 0, typed: '' }, rows)).toBeNull();
    expect(walkKey('ArrowDown', 'newest, changed', { at: 0, typed: '' }, rows)).toBeNull();
    expect(walkKey('Escape', 'newest, changed', { at: 0, typed: '' }, rows)).toBeNull();
  });

  it('go on from the same message when a newer one was read meanwhile', () => {
    const grown = [row('z', 'just read', 99), ...rows];
    expect(walkKey('ArrowUp', 'newest', { at: 0, typed: '' }, grown)?.put).toBe('middle');
    expect(walkKey('ArrowDown', 'newest', { at: 0, typed: '' }, grown)?.put).toBe('just read');
    expect(walkKey('Escape', 'newest', { at: 0, typed: '' }, grown)).toEqual({ walk: null, put: '' });
  });

  it('give Escape back what stood there', () => {
    expect(walkKey('Escape', 'middle', { at: 1, typed: '' }, rows)).toEqual({ walk: null, put: '' });
    expect(walkKey('Escape', '', null, rows)).toBeNull();
  });

  it('do nothing with no message sent yet', () => {
    expect(walkKey('ArrowUp', '', null, [])).toBeNull();
  });
});

it('puts an example into the box and never takes a person\'s own words away', () => {
  expect(withStarter('', '', 'A')).toBe('A');
  expect(withStarter('A', 'A', 'B')).toBe('B');
  expect(withStarter('my words ', 'A', 'B')).toBe('my words\nB');
  expect(withStarter('my words\nB', 'B', 'B')).toBe('my words\nB');
});

it('goes round the examples, and stays on the only one', () => {
  expect([nextExample(0, 3), nextExample(2, 3), nextExample(0, 1), nextExample(0, 0)]).toEqual([1, 0, 0, 0]);
});
