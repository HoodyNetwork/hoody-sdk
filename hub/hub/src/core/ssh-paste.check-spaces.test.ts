// the behaviour of the Hub's one key check (checkSshKey) and of the box's private-key test (secretLike) for a
// key pasted with full-width (U+3000), non-breaking or tab spaces.
// Characters are built with String.fromCharCode.
import { describe, expect, it } from 'vitest';
import { checkSshKey, secretLike } from './ssh-paste';

const ch = (code: number): string => String.fromCharCode(code);
// A real ed25519 public key line (the classifier reads its body as the wire blob).
const ED = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIIeWgk0NqcsBos3j2bM4U3Xpses/AuBLHQuHNq5lveFW me@laptop';
const [TYPE = '', BODY = ''] = ED.split(' ');

describe('the spaces a paste carries', () => {
  it('a tab or a Unicode space between the parts, runs of them, line ends and a BOM at the ends: the key, one-spaced', () => {
    for (const code of [0x09, 0xa0, 0x1680, 0x2000, 0x2005, 0x200a, 0x202f, 0x205f, 0x3000]) {
      const s = ch(code);
      expect(checkSshKey(`${s}${TYPE}${s}${s}${BODY}${s}me@laptop${s}\r\n`), code.toString(16)).toEqual({ ok: true, key: ED });
    }
    expect(checkSshKey(`${ch(0xfeff)}${ED}\r\n${ch(0xfeff)}`)).toEqual({ ok: true, key: ED });
    expect(checkSshKey(`${TYPE} ${BODY} work${ch(0x3000)}${ch(0x3000)}laptop`)).toEqual({ ok: true, key: `${TYPE} ${BODY} work laptop` });
    expect(checkSshKey(`${TYPE} ${BODY} a  b`)).toEqual({ ok: true, key: `${TYPE} ${BODY} a b` });
  });
});

describe('the API\'s character rule after the spaces', () => {
  it('a character the API refuses anywhere, the comment included, is "notkey"', () => {
    for (const code of [0x00, 0x1b, 0x202e, 0xfeff, 0x200b, 0x7f, 0x85, 0xe9, 0xff21]) {
      const c = ch(code);
      expect(checkSshKey(`${ED}${c}x`), `comment ${code.toString(16)}`).toEqual({ ok: false, why: 'notkey' });
      expect(checkSshKey(`${TYPE} ${BODY} me${c}@laptop`), `inside ${code.toString(16)}`).toEqual({ ok: false, why: 'notkey' });
      expect(checkSshKey(`${TYPE}${c}${BODY} me@laptop`).ok, `between ${code.toString(16)}`).toBe(false);
    }
    for (const code of [0x0b, 0x0c]) expect(checkSshKey(`${ED}${ch(code)}`).ok, code.toString(16)).toBe(false);
  });

  it('the body must decode as a whole key of its type (the API parses it): 68 "A" are no key', () => {
    expect(checkSshKey(`${TYPE} ${'A'.repeat(68)}`)).toEqual({ ok: false, why: 'notkey' });
    expect(checkSshKey(`${TYPE} ${BODY.slice(0, 40)}`)).toEqual({ ok: false, why: 'notkey' });
  });

  it('the API\'s comment bound (256) on the comment as it is sent', () => {
    const at = `${TYPE} ${BODY} ${'a '.repeat(127)}a`; // 255 characters
    expect(checkSshKey(at).ok).toBe(true);
    expect(checkSshKey(`${TYPE} ${BODY} ${'a '.repeat(128)}a`)).toEqual({ ok: false, why: 'notkey' }); // 257
    // A run of spaces counts as one, as the API counts it.
    expect(checkSshKey(`${TYPE} ${BODY} ${'a  '.repeat(127)}a`).ok).toBe(true);
  });
});

describe('as the API reads it', () => {
  const RSA = 'ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABgQC9tdBoEaNbAG4iU3Zi4Tmzx0Zfi1YbVHkoabx84gCGXAPJ+F7uKiA7DgncgmHfwN3sdLzjDAonnnUeMTU8jz1cL/Y+52W0leTQeXflXfcUVZQyZA6gyA8FD3Iq7z8N2TLWGrFMtf8TGguHjdjaSdcUBDQkHt7vybuKBXm5bb0nQOPlz43QILKn6LU2ppyHowjt/LkcNTYLhzX0m1xLiklKADRtRan1aXzeuFmV1OzZx/OpJmKzMLQhRoLVf877BIekPjXkw8umiuRsQxpNw6WdY0yr25RGu76UMaXWT+e8YPwW2kwQQeA/GGGIsJ2ZJGvIKUWdzEK85d0F+ib1odvlaW2NCW8icJJFhugYlIlGHgTEIk9fJ9rB7nRRdyvc/h2jrq4o1qZ9oNy9sfQoTA5Kh0am0NkbUrgFCZN1rXJeJzGJ+pkhU4aM2eIBPKorR3wC0+NnyRoF00Mp8ivVJ1LTVr11xbFrS4xXGgnHsQdjUH8iga5lHyMb9Za7L1LTjh8= me@laptop';
  it('the body is exactly the base64 its blob encodes to: no "=" more, none missing', () => {
    expect(checkSshKey(RSA)).toEqual({ ok: true, key: RSA });
    expect(checkSshKey(`${TYPE} ${BODY}= me@laptop`)).toEqual({ ok: false, why: 'notkey' });
    expect(checkSshKey(`${TYPE} ${BODY}==`)).toEqual({ ok: false, why: 'notkey' });
    expect(checkSshKey(RSA.replace('h8= ', 'h8 '))).toEqual({ ok: false, why: 'notkey' });
    expect(checkSshKey(RSA.replace('h8= ', 'h8== '))).toEqual({ ok: false, why: 'notkey' });
  });

  it('the private key words are read on the text as it would be sent: a run of spaces counts as one', () => {
    for (const sep of ['  ', '\t\t', `${ch(0x3000)}${ch(0x3000)}`, ` ${ch(0xa0)} `]) {
      const text = `${TYPE} ${BODY} PRIVATE${sep}KEY`;
      expect(checkSshKey(text), JSON.stringify(sep)).toEqual({ ok: false, why: 'private' });
      expect(secretLike(text, false), JSON.stringify(sep)).toBe(true);
    }
  });

  it('anything the check takes passes the box\'s private key test, as sent and as typed', () => {
    // A fixed pseudo-random walk over pieces of key lines, spaces and private key words (no Math.random: repeatable).
    const PIECES = [TYPE, BODY, 'me@laptop', 'PRIVATE', 'KEY', 'private', 'key', 'PuTTY-User-Key-File', 'b3BlbnNzaC1rZXktdjE',
      'A'.repeat(40), 'A'.repeat(64), 'no-port-forwarding', '-----BEGIN', '=', 'SHA256:47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU',
      ' ', '  ', '\t', ch(0x3000), ch(0xa0), '\r\n', '\n'];
    let seed = 9173;
    const next = (n: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    let taken = 0;
    for (let i = 0; i < 4000; i++) {
      const parts = [TYPE, ' ', BODY];
      for (let k = next(6); k > 0; k--) parts.push(PIECES[next(PIECES.length)] ?? '');
      const text = parts.join('');
      const r = checkSshKey(text);
      if (!r.ok) continue;
      taken++;
      expect(secretLike(r.key, false), JSON.stringify(text)).toBe(false);
      expect(secretLike(r.key, true), JSON.stringify(text)).toBe(false);
      expect(secretLike(text, false), JSON.stringify(text)).toBe(false);
      expect(checkSshKey(r.key), JSON.stringify(text)).toEqual(r);
    }
    expect(taken).toBeGreaterThan(100);
  });
});

describe('size first', () => {
  it('text over 16384 characters is refused before it is read, even a key with spaces after it; the box keeps none', () => {
    const padded = `${ED}${' '.repeat(20000)}`;
    const t0 = performance.now();
    expect(checkSshKey(padded)).toEqual({ ok: false, why: 'notkey' });
    expect(secretLike(padded, false)).toBe(true);
    expect(performance.now() - t0).toBeLessThan(200);
    // At the bound a padded key is still read.
    expect(checkSshKey(`${ED}${' '.repeat(16384 - ED.length)}`)).toEqual({ ok: true, key: ED });
  });
});
