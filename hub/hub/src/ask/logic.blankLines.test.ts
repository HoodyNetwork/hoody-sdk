// The text before a wait and the text after it are two paragraphs: whether the text so far already ends in a blank line is read in
// one pass over its trailing whitespace, however long a run of blank lines the answer holds (no backtracking search on the UI thread).
import { describe, expect, it } from 'vitest';
import * as L from './logic';

let SEQ = 0;
const run = (s: L.AskState, ...as: L.Action[]) => as.reduce((x, a) => L.reduce(x, a), s);
const started = () => run(L.initial(), { type: 'turn', turnId: 'T1' } as unknown as L.Action);
const chunk = (text: string) => ({ type: 'frame', name: 'stream_chunk', data: { seq: ++SEQ, incarnation: 'i1', turn_id: 'T1', event: { type: 'event.stream_chunk', data: { text } } }, now: 1 }) as unknown as L.Action;
/** The text so far, then a wait resolved (the next text is a new paragraph), then `next`. */
const afterWait = (before: string, next: string) => run({ ...run(started(), chunk(before)), gapNext: true }, chunk(next)).segs.join('');

describe('a paragraph break after a wait', () => {
  it('is added when the text so far does not end in a blank line', () => {
    expect(afterWait('One.', 'Two.')).toBe('One.\n\nTwo.');
    expect(afterWait('One.\n', 'Two.')).toBe('One.\n\n\nTwo.');
    expect(afterWait('One.\n \t', 'Two.')).toBe('One.\n \t\n\nTwo.');
  });
  it('is not added when it already ends in one (blank lines with spaces too), or the next text starts a line', () => {
    expect(afterWait('One.\n\n', 'Two.')).toBe('One.\n\nTwo.');
    expect(afterWait('One.\n  \n  ', 'Two.')).toBe('One.\n  \n  Two.');
    expect(afterWait('One.', '\nTwo.')).toBe('One.\nTwo.');
  });
  it('reads a very long run of blank-looking whitespace in linear time', () => {
    // (whitespace with single newlines far apart and a visible end: a backtracking search for two newlines tries every pair)
    // (16 kB: a backtracking search takes about half a second here and grows with the cube of the run)
    const ws = (' '.repeat(40) + '\n').repeat(400) + ' '.repeat(40) + 'x';
    const t0 = performance.now();
    expect(afterWait(ws, 'Two.')).toBe(ws + '\n\nTwo.');
    expect(performance.now() - t0).toBeLessThan(150);
  });
});
