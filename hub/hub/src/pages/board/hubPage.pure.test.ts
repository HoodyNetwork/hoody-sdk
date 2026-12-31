// A Hub page's address as a Board tile: which places it takes, and the way back from the stored address.
import { describe, expect, it } from 'vitest';
import { pageTileLink } from '@kit/pageBox';
import { hubPageOf, hubPageTile, hubPageUrl } from './hubPage.pure';

const hub = 'https://hub.fixture.invalid';

describe('a Hub page as a tile', () => {
  it('the place comes back from the stored address, without the window that stood open', () => {
    const url = hubPageUrl(hub, '/logs?computer=atlas&sheet=export');
    expect(url).toBe(`${hub}/auth/home#/logs?computer=atlas`);
    expect(hubPageOf(url, hub)).toBe('/logs?computer=atlas');
  });
  it('a Board never stands in a Board', () => {
    for (const path of ['/board', '/board?b=x', '/BOARD/open']) {
      expect(hubPageUrl(hub, path)).toBe('');
    }
    expect(hubPageOf(`${hub}/auth/home#/board`, hub)).toBeNull();
  });
  it('another site, another Hub and what is no place are no page of this one', () => {
    expect(hubPageOf('https://other.fixture.invalid/auth/home#/logs', hub)).toBeNull();
    expect(hubPageOf(`${hub}/docs#/logs`, hub)).toBeNull();
    for (const path of ['', 'logs', '//evil.invalid', '/', 'javascript:alert(1)']) expect(hubPageUrl(hub, path)).toBe('');
  });
  it('the tile keeps the name it is given', () => {
    expect(hubPageTile(hub, '/billing', 'Billing')).toEqual({ url: `${hub}/auth/home#/billing`, name: 'Billing' });
    expect(hubPageTile(hub, '/board', 'Board')).toBeNull();
  });
  it('the way to put a page on the Board carries its place and name', () => {
    expect(pageTileLink('/logs?computer=atlas&sheet=export', 'Logs')).toBe('/board?tile=%2Flogs%3Fcomputer%3Datlas&label=Logs');
  });
});
