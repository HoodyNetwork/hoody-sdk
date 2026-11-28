// Vitest: a token directive that follows a block comment on its own line. Taking the key out for the editor
// keeps the comment syntax (the closing mark is never cut), the key is read from the directive the kit reads, and putting it
// back (or replacing it) writes a file the kit reads with exactly that key and the same comment state.
import { describe, expect, it } from 'vitest';
import { header, splitKey, withKey } from './logic';

const K = 'A'.repeat(43);
const K2 = 'b'.repeat(43);
const CODE = 'export default () => new Response("ok");';
const cases = {
  single: `/* notes */ // @token ${K}\n${CODE}`,
  multi: `/*\n  notes\n*/ // @token ${K}\n${CODE}`,
};

describe('a token after a block comment on its line', () => {
  for (const [name, text] of Object.entries(cases)) {
    it(`${name}: the editor body keeps the comment and has no key; the key is the directive's`, () => {
      const { body, key } = splitKey(text);
      expect(key).toBe(K);
      expect(body).not.toContain(K);
      expect(body).toContain('*/');
      expect(header(body).open).toBe(false);
      expect(body.split('\n').at(-1)).toBe(CODE);
    });

    it(`${name}: saving puts the key back with the comment intact`, () => {
      const { body } = splitKey(text);
      const out = withKey(body, K);
      expect('text' in out).toBe(true);
      if (!('text' in out)) return;
      const h = header(out.text);
      expect(splitKey(out.text).keys).toEqual([K]);
      expect(h.open).toBe(false);
      expect(out.text).toContain('*/');
      expect(out.text.split('\n').at(-1)).toBe(CODE);
    });

    it(`${name}: replacing the key in place keeps the syntax before it`, () => {
      const out = withKey(text, K2);
      expect('text' in out).toBe(true);
      if (!('text' in out)) return;
      expect(splitKey(out.text).keys).toEqual([K2]);
      expect(out.text).toContain(`*/ // @token ${K2}`);
      expect(header(out.text).open).toBe(false);
    });
  }
});

describe('a token on the 30th header line, after a block comment\'s close', () => {
  // 29 lines of block comment, then its close with the token on header line 30: the header holds all 30 lines.
  const full = ['/*', ...Array.from({ length: 28 }, (_, n) => ` * note ${n}`), `*/ // @token ${K}`, CODE].join('\n');
  it('the editor body keeps the close; saving an edit of the code puts the key back where the kit reads it', () => {
    expect(header(full).tokens).toEqual([29]);
    const { body, key } = splitKey(full);
    expect(key).toBe(K);
    expect(body).not.toContain(K);
    const edited = body.replace(CODE, 'export default () => new Response("edited");');
    const out = withKey(edited, K);
    expect('text' in out).toBe(true);
    if (!('text' in out)) return;
    expect(splitKey(out.text).keys).toEqual([K]);
    expect(header(out.text).open).toBe(false);
    expect(header(out.text).tokens).toEqual([29]);
    expect(out.text.split('\n')).toHaveLength(31);
    expect(out.text.split('\n').at(-1)).toBe('export default () => new Response("edited");');
  });
  it('a full header of line comments only still has no place for a key', () => {
    const lines = [...Array.from({ length: 30 }, (_, n) => `// note ${n}`), CODE].join('\n');
    expect(withKey(lines, K)).toEqual({ error: 'unplaceable' });
  });
  it('a close inside a line comment is not a place: the read-back refuses it', () => {
    const lines = [...Array.from({ length: 29 }, (_, n) => `// note ${n}`), '// not a close */', CODE].join('\n');
    expect(withKey(lines, K)).toEqual({ error: 'unplaceable' });
  });
});

describe('a full header whose last line is a line comment ending in */', () => {
  // Header line 29 holds the real close with the token; line 30 is a line comment that only ends in `*/` as text.
  const full = ['/*', ...Array.from({ length: 27 }, (_, n) => ` * note ${n}`), `*/ // @token ${K}`, '// example */', CODE].join('\n');
  it('saving an edit of the code alone puts the key back after the real close, never after the line comment', () => {
    expect(header(full).tokens).toEqual([28]);
    const { body, key } = splitKey(full);
    expect(key).toBe(K);
    const out = withKey(body.replace(CODE, 'export default () => new Response("edited");'), K);
    expect('text' in out).toBe(true);
    if (!('text' in out)) return;
    expect(splitKey(out.text).keys).toEqual([K]);
    expect(out.text).toContain(`*/ // @token ${K}`);
    expect(out.text).toContain('\n// example */\n');
    expect(header(out.text).open).toBe(false);
  });
});
