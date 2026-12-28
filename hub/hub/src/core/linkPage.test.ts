// What a port's window keeps of a link's address (linkPage.ts): path, query and fragment as they are; nothing that carries a key, a
// token, a sign-in, another address or a name that makes a program act.
import { describe, expect, it } from 'vitest';
import { PAGE_MAX, pageOfLink, portPageOk } from './linkPage';

const at = (page: string) => `https://p-c-http-3000.n1.example.com${page}`;

describe('pageOfLink', () => {
  it('keeps path, query and fragment byte for byte', () => {
    for (const page of ['/', '/orders/12', '/orders/12?tab=lines&sort=-date', '/#/orders/12', '/app/?q=a%20b#row-3', '/a/', '/users/%40ada', '/?page=2', '/x?empty=&flag', '/orders/12?q=caf%C3%A9#%C3%A9'])
      expect(pageOfLink(at(page), 3000), page).toBe(page);
    expect(pageOfLink('https://p-c-http-3000.n1.example.com', 3000)).toBe('/');
  });

  it('two pages of one port stay two pages', () => {
    expect(pageOfLink(at('/orders/12'), 3000)).not.toBe(pageOfLink(at('/orders/13'), 3000));
    expect(pageOfLink(at('/orders?id=12'), 3000)).not.toBe(pageOfLink(at('/orders?id=13'), 3000));
    expect(pageOfLink(at('/#/orders/12'), 3000)).not.toBe(pageOfLink(at('/#/orders/13'), 3000));
  });

  it('an address with a key or a token has none, in the query or in the fragment', () => {
    for (const q of ['token=abc', 'access_token=abc', 'accessToken=abc', 'api_key=1', 'apikey=1', 'key=1', 'x-api-key=1', 'client_secret=1', 'password=x', 'pwd=x', 'sig=1', 'X-Amz-Signature=1', 'X-Amz-Credential=a', 'jwt=1', 'auth=1', 'sessionid=1', 'sid=1', 'code=9&state=7', 'TOKEN=abc', 'token[]=abc', 'to%6ben=abc']) {
      expect(pageOfLink(at(`/lab?x=1&${q}`), 3000), q).toBeNull();
      expect(pageOfLink(at(`/lab#${q}`), 3000), '#' + q).toBeNull();
      expect(pageOfLink(at(`/lab#/in?${q}`), 3000), '#/in?' + q).toBeNull();
    }
    const jwt = ['eyJhbGciOiJub25lIn0', 'eyJzdWIiOiJhZGEifQ', 'c2FtcGxlc2FtcGxl'].join('.');
    expect(pageOfLink(at(`/in?t=${jwt}`), 3000)).toBeNull();
    expect(pageOfLink(at(`/in/${jwt}`), 3000)).toBeNull();
  });

  it('an address with one person\'s value has none: by its name, by the word before it in the path, or by its shape', () => {
    const drawn = 'q7Vd3kP0sWm2Zx9LtB4n';
    for (const page of [
      '/?session=example-value', '/x?invite=abc', '/x?email=ada', '/x?ticket=7', '/invite/example-value', '/team/invitations/abc', '/reset-password/abc', '/verify/123', '/share/abc', '/#/invite/abc', '/Invite/abc',
      '/x?to=ada%40mail.example', '/u/ada@mail.example', `/files/${drawn}`, `/x?v=${drawn}`, `/#/open/${drawn}`, `/s/${'0f'.repeat(16)}`,
    ]) expect(pageOfLink(at(page), 3000), page).toBeNull();
  });

  it('ordinary places and the ids of rows are no such value', () => {
    for (const page of [
      '/orders/65f2c0ffee65f2c0ffee65f2', '/orders/1b4e28ba-2fa1-11d2-883f-0016d3cca427?tab=items', '/blog/how-to-build-a-small-site-in-2026', '/invite', '/share/', '/assets/main.4f3c2a1b.js', '/sessions/12', '/tags/internationalization',
    ]) expect(pageOfLink(at(page), 3000), page).toBe(page);
  });

  it('ordinary words are no key', () => {
    for (const q of ['monkey=1', 'keyboard=us', 'design=2', 'author=ada', 'tokens=20', 'state=open', 'code=12', 'passage=3', 'sidebar=1'])
      expect(pageOfLink(at(`/p?${q}`), 3000), q).toBe(`/p?${q}`);
  });

  it('a sign-in, another address or an acting name in it: none, as the marks read it', () => {
    expect(pageOfLink('https://ada:pw@p-c-http-3000.n1.example.com/x', 3000)).toBeNull();
    expect(pageOfLink(at('/go?to=https%3A%2F%2Fevil.example%2F'), 3000)).toBeNull();
    expect(pageOfLink(at('/x?cmd=ls'), 3000)).toBeNull();
    // The terminal's own port has three more.
    expect(pageOfLink(at('/x?reset=1'), 3000)).toBe('/x?reset=1');
    expect(pageOfLink(at('/x?reset=1'), 7681)).toBeNull();
  });

  it('not an address, or too long: none', () => {
    expect(pageOfLink('nothing', 3000)).toBeNull();
    expect(pageOfLink('javascript:alert(1)', 3000)).toBeNull();
    expect(pageOfLink(at('/' + 'x'.repeat(PAGE_MAX)), 3000)).toBeNull();
  });
});

describe('portPageOk', () => {
  it('what pageOfLink answers is good, and joined to an origin it stays on that origin', () => {
    for (const page of ['/', '/a?b=1#c', '/#/orders/12', '/a//b']) expect(portPageOk(page, 80), page).toBe(true);
  });
  it('anything that is not a page below one origin, or not in the browser\'s own spelling, is refused', () => {
    // `//x` is a page of this origin in a whole address and another host in a relative one: refused, so no reader can differ.
    for (const bad of ['', 'a', '//evil.example/x', '/\\evil.example', '/a/../b', '/a b', '/a\n', '/é', '?a=1', '#x', '/a?token=1', '/x?u=https://evil.example', 7, null, undefined])
      expect(portPageOk(bad, 80), String(bad)).toBe(false);
  });
});
