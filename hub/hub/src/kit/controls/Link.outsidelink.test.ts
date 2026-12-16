// outsideLink: which outside addresses a terminal link button also writes as a terminal hyperlink. The hyperlink is
// written before any press and stays in the terminal's stream, so an address that could grant access is never linked.
import { describe, expect, it } from 'vitest';
import { outsideLink } from './Link.pure';

describe('outsideLink', () => {
  it('links a plain outside address, with a harmless query too', () => {
    for (const href of ['https://docs.example.com/guide', 'https://github.com/HoodyNetwork/hoody-sdk', 'https://notes.example.com/a?b=1', 'https://example.com/pricing?plan=plus&lang=fr', 'HTTPS://example.com/a']) {
      expect({ href, link: outsideLink(href) }).toEqual({ href, link: href });
    }
  });

  it('never links an address with a credential in its query, whatever the name\'s case or prefix', () => {
    for (const q of ['token=abc', 'access_token=abc', 'api_key=abc', 'apiKey=abc', 'k=1&Key=abc', 'code=123456', 'sig=abc', 'X-Amz-Signature=abc', 'secret=abc', 'auth=abc', 'password=abc', 'session=abc', 'jwt=abc', 'invite=abc']) {
      expect({ q, link: outsideLink(`https://board.example.com/open?${q}`) }).toEqual({ q, link: undefined });
    }
  });

  it('a credential word is matched as a whole word of the name: ordinary names keep their link', () => {
    for (const q of ['keyword=maps', 'postcode=1234', 'monkey=1', 'q=session+notes']) expect({ q, link: outsideLink(`https://example.com/search?${q}`) }).toEqual({ q, link: `https://example.com/search?${q}` });
    for (const q of ['authtoken=abc', 'clientSecret=abc', 'client_secret=abc', 'sid=abc']) expect({ q, link: outsideLink(`https://example.com/open?${q}`) }).toEqual({ q, link: undefined });
  });

  it('never links an address whose query holds another address with a credential, encoded or not', () => {
    expect(outsideLink('https://example.com/login?next=%2Fopen%3Ftoken%3Dexample')).toBeUndefined();
    expect(outsideLink('https://example.com/login?next=%252Fopen%253Ftoken%253Dexample')).toBeUndefined();
    expect(outsideLink('https://example.com/login?next=/open?token=example')).toBeUndefined();
    expect(outsideLink('https://example.com/login?next=%2Fdocs%3Fpage%3D2')).toBe('https://example.com/login?next=%2Fdocs%3Fpage%3D2');
  });

  it('never links a long Base64 value, padded or not', () => {
    expect(outsideLink('https://example.com/a?ref=QWxhZGRpbjpvcGVuIHNlc2FtZQ%3D%3D')).toBeUndefined();
    expect(outsideLink('https://example.com/a?ref=QWxhZGRpbjpvcGVuIHNlc2FtZQ==')).toBeUndefined();
    expect(outsideLink('https://example.com/a?ref=QWxhZGRpbjpvcGVu%2BHNlc2FtZQ%2Fab')).toBeUndefined();
  });

  it('never links a long opaque value under any name', () => {
    expect(outsideLink('https://pay.example.com/checkout?id=cs_live_a1B2c3D4e5F6g7H8i9J0')).toBeUndefined();
    expect(outsideLink('https://example.com/a?ref=short')).toBe('https://example.com/a?ref=short');
  });

  it('never links one the caller marks secret, one with a name or password before its host, or one whose fragment carries pairs', () => {
    expect(outsideLink('https://pay.example.com/c/pay/session', true)).toBeUndefined();
    expect(outsideLink('https://user:pw@example.com/')).toBeUndefined();
    expect(outsideLink('https://user@example.com/')).toBeUndefined();
    expect(outsideLink('https://example.com/app#access_token=abc')).toBeUndefined();
    // A fragment that is only a route grants nothing.
    expect(outsideLink('https://hub.example.com/auth/home#/billing')).toBe('https://hub.example.com/auth/home#/billing');
  });

  it('never links an address that holds an id, a Hub path, or anything that is not an http(s) address', () => {
    expect(outsideLink(`https://${'a1'.repeat(12)}-${'b2'.repeat(12)}-notes-1.node-1.computers.example.com/`)).toBeUndefined();
    for (const href of ['/computers', 'computers', 'javascript:alert(1)', '//example.com/a', ' https://example.com', '']) expect({ href, link: outsideLink(href) }).toEqual({ href, link: undefined });
  });
});
