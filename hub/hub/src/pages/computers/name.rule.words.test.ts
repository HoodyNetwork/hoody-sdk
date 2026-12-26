// Vitest: the words beside a computer's Name box say the rule the page and the API apply. The copy forms (Copy, Get a
// computer's "A copy of one of yours", New computer from a snapshot) take 3 to 100 letters, digits, dashes and underscores
// (logic.ts validName; the API's POST /computers/:id/copy name: 3-100, ^[a-zA-Z0-9-_]+$), but the help said "Letters,
// numbers and dashes, 3 to 40 characters": a 41 to 100 character name, or one with an underscore, was taken though the
// help said it was not. Rename takes the same names (logic.ts cleanRename; the API's PUT /computers/:id refuses any other
// with 400), but its help promised "1 to 100 characters" and the page sent "my new laptop", which was then refused.
import { describe, expect, it } from 'vitest';
import { cleanRename, validName } from './logic';
import strings from './strings.en.json';

describe('the name rule in words matches the name rule in code', () => {
  it('copy: the help names underscores and the 3 to 100 range the check takes', () => {
    expect(validName('a'.repeat(100))).toBe(true);
    expect(validName('a'.repeat(101))).toBe(false);
    expect(validName('ab')).toBe(false);
    expect(validName('my_copy-2')).toBe(true);
    expect(validName('my copy')).toBe(false);
    const rule = strings['field.nameRule'];
    expect(rule).toMatch(/\b3 to 100\b/);
    expect(rule).not.toMatch(/\b40\b/);
    expect(rule).toMatch(/underscores/);
    expect(rule).toMatch(/dashes/);
  });

  it('rename: the same rule, in the check and in the help, after the spaces around the name are dropped', () => {
    expect(cleanRename('  my_box-2 ')).toBe('my_box-2');
    expect(cleanRename('a'.repeat(100))).not.toBeNull();
    for (const name of ['my new laptop', 'ab', 'Büro', 'a'.repeat(101), '   ']) expect(cleanRename(name), name).toBeNull();
    expect(strings['rename.help'].startsWith(strings['field.nameRule'])).toBe(true);
  });
});
