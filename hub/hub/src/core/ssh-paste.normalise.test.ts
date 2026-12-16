// normalizeSshKeyText, the one whitespace rule of the Hub's key boxes (the API's own list): a tab or a Unicode
// space (Zs) becomes one ASCII space, line ends and a BOM go at either end only, and nothing else is dropped or folded
// (a zero-width space, a BOM inside, VT, FF, NEL, a direction override or a full-width letter stays for the check and
// the API to refuse). Linear: a long run answers at once. isBlankSshKeyText: "no key" is only spaces and line breaks
//, as the API reads a blank key. This file tests these helpers only; the behaviour of the check is in
// ssh-paste.check-spaces.test.ts. Characters are built with String.fromCharCode.
import { describe, expect, it } from 'vitest';
import { SSH_KEY_TEXT_MAX, isBlankSshKeyText, normalizeSshKeyText } from './ssh-paste';

const ch = (code: number): string => String.fromCharCode(code);
const SPACES = [0x09, 0x20, 0xa0, 0x1680, 0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a, 0x202f, 0x205f, 0x3000];

describe('normalizeSshKeyText', () => {
  it('maps every listed space to one ASCII space and drops the listed spaces and line ends at the ends', () => {
    for (const code of SPACES) {
      const s = ch(code);
      expect(normalizeSshKeyText(`${s}\r\n${s}a${s}b${s}\n`), code.toString(16)).toBe('a b');
    }
    expect(normalizeSshKeyText(`${ch(0x2028)}a b${ch(0x2029)}`)).toBe('a b');
  });

  it('keeps every other character, line ends inside included', () => {
    for (const code of [0x200b, 0x200c, 0x200d, 0x0b, 0x0c, 0x85, 0x180e, 0x202e, 0x2066, 0xff21]) {
      const c = ch(code);
      expect(normalizeSshKeyText(`${c}a${c}b${c}`), code.toString(16)).toBe(`${c}a${c}b${c}`);
    }
    expect(normalizeSshKeyText('a\nb\r\nc')).toBe('a\nb\r\nc');
  });

  it('drops a BOM at either end only (a .pub file Windows Notepad saved); inside it stays', () => {
    const bom = ch(0xfeff);
    expect(normalizeSshKeyText(`${bom}a${bom}b${bom}`)).toBe(`a${bom}b`);
    expect(normalizeSshKeyText(`${bom} ${ch(0x3000)}a b\r\n${bom}`)).toBe('a b');
  });

  it('answers a long run at once', () => {
    const t0 = performance.now();
    expect(normalizeSshKeyText(`${ch(0x3000).repeat(200_000)}x${ch(0x3000).repeat(200_000)}`)).toBe('x');
    expect(performance.now() - t0).toBeLessThan(500);
  });
});

describe('isBlankSshKeyText', () => {
  it('blank = only the spaces and line breaks the key boxes drop, within the size', () => {
    for (const text of ['', ' ', '\t', '\r\n', `${ch(0x3000)}${ch(0xa0)}${ch(0x2028)}${ch(0x2029)}`, ' '.repeat(SSH_KEY_TEXT_MAX)]) expect(isBlankSshKeyText(text), JSON.stringify(text)).toBe(true);
    for (const text of [ch(0xfeff), ch(0x0b), ch(0x0c), ch(0x200b), ch(0x85), `${ch(0x3000)}x`, ' '.repeat(SSH_KEY_TEXT_MAX + 1)]) expect(isBlankSshKeyText(text), JSON.stringify(text.slice(0, 8))).toBe(false);
  });
});
