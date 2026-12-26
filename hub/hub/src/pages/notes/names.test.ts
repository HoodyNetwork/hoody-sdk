// Vitest: a title the New note form accepts survives as a held create, measured in characters as the form measures it, and
// a Markdown download keeps the note's name in any script.
import { describe, expect, it } from 'vitest';
import { parseKept, type HeldNote } from './holds';
import { checkTitle, fileName } from './logic';

const COMPUTER = 'a1b2c3d4e5f6a7b8c9d0e1f2';
const hold = (name: string): HeldNote | undefined => parseKept({ computer: COMPUTER, holds: { [COMPUTER]: { id: 'n1', parentId: 'p1', name } } }).holds[COMPUTER];

describe('a held new note', () => {
  it.each([['200 letters', 'a'.repeat(200)], ['200 emoji', '\u{1F600}'.repeat(200)]])('a title of %s is accepted and kept', (_what, title) => {
    expect(checkTitle(title)).toEqual({ value: title });
    expect(hold(title)?.name).toBe(title);
  });
  it('one character more is neither', () => {
    const title = '\u{1F600}'.repeat(201);
    expect(checkTitle(title)).toEqual({ err: 'long' });
    expect(hold(title)).toBeUndefined();
  });
});

describe('the name of a downloaded note', () => {
  it.each([
    ['会议记录', '会议记录.md'],
    ['Список покупок', 'Список покупок.md'],
    ['ملاحظات', 'ملاحظات.md'],
    ['हिन्दी टिप्पणी', 'हिन्दी टिप्पणी.md'],
    ['Überblick', 'Überblick.md'],
    ['Plan: a/b?', 'Plan ab.md'],
    ['\u{1F600}', 'note.md'],
  ])('%s is saved as %s', (title, want) => {
    expect(fileName(title)).toBe(want);
  });
});
