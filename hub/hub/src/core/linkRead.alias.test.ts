// Vitest: the addresses the server answers with the Hub, fragment kept, are Hub links too, so the chat's Hub-link rebuild
// (page and selection keys only) covers them: `/auth/home.html` and `/auth/home-legacy.html` on this origin, and all three on a
// realm host of it (one label more), each rebuilt to this origin's `/auth/home`. Hosts that are not this origin or one of its
// realm hosts stay outside.
import { describe, expect, it } from 'vitest';
import { readLink } from './linkRead';

const ENV = { proxy: 'computers.cloud.test', origin: 'https://hub.cloud.test' };
const HUB = 'https://hub.cloud.test/auth/home';
const REALM = 'f'.repeat(24);

describe('Hub aliases', () => {
  it('the .html and retired-Hub addresses on this origin are Hub pages, rebuilt without their actions', () => {
    for (const path of ['/auth/home.html', '/auth/home-legacy.html', '/auth/home.html/', '/auth/%68ome.html']) {
      const r = readLink(`https://hub.cloud.test${path}?hub=1#/board?add=terminal-new&cid=x&b=y`, ENV);
      expect(r, path).toMatchObject({ family: 'hub', host: 'hub.cloud.test', href: `${HUB}#/board?b=y` });
    }
    expect(readLink('https://hub.cloud.test/auth/home.html#/ai?open_realm=all', ENV)?.href).toBe(`${HUB}#/ai`);
    expect(readLink('https://hub.cloud.test/auth/home-legacy.html#/board?connect=ssh', ENV)?.href).toBe(`${HUB}#/board`);
  });
  it('the Hub and its aliases on a realm host are this origin\'s Hub', () => {
    for (const path of ['/auth/home', '/auth/home.html', '/auth/home-legacy.html']) {
      const r = readLink(`https://${REALM}.hub.cloud.test${path}#/board?add=terminal-new&sel=a`, ENV);
      expect(r, path).toMatchObject({ family: 'hub', host: 'hub.cloud.test', href: `${HUB}#/board?sel=a` });
    }
    expect(readLink(`https://${REALM.toUpperCase()}.HUB.cloud.test./auth/home#/ai?open_realm=x`, ENV)?.href).toBe(`${HUB}#/ai`);
  });
  it('not a realm host or not the Hub: unchanged', () => {
    // Two labels more, another scheme or port, a look-alike suffix, another origin.
    for (const u of [
      `https://a.${REALM}.hub.cloud.test/auth/home#/board?add=x`,
      `http://${REALM}.hub.cloud.test/auth/home#/board?add=x`,
      `https://${REALM}.hub.cloud.test:8443/auth/home#/board?add=x`,
      `https://${REALM}hub.cloud.test/auth/home#/board?add=x`,
      'https://hub.cloud.test.evil.org/auth/home.html#/board?add=x',
      'https://evil.org/auth/home.html#/board?add=x',
    ]) expect(readLink(u, ENV)?.family, u).toBe('outside');
    expect(readLink('https://hub.cloud.test/auth/home2.html#/board?add=x', ENV)?.family).toBe('outside');
    expect(readLink('https://hub.cloud.test/auth/login#/board?add=x', ENV)?.family).toBe('outside');
    // Outside a browser there is no origin: nothing is the Hub.
    expect(readLink('https://hub.cloud.test/auth/home.html#/ai', { proxy: ENV.proxy, origin: '' })?.family).toBe('outside');
  });
});
