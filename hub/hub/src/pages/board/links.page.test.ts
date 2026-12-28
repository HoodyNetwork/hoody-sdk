// A port's window keeps the page its link named: path, query and fragment, from the mark to the Add link, the stored Board and the
// frame's address. A Hub from before reads the same stored tile and opens the port at its plain path. Switch board_pair: off, no address
// and no tile has a page, and each is what it was.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardComputer } from './computers';
import type { Catalog } from './embed/catalog';
import catalog from './embed/catalog.ui.json';
import { boardAddPath, linkBoardAddPath, parseBoardAdd, parseView, portViewPath, withViewPage } from './links';
import { pageParts } from './links.pure';
import { addTile, freshRealm, isRefusal, portPageOf, type PortTile, type RealmBoards, type Tile } from './model/boards';
import { parseRealmBoards, parseTile, toStored } from './model/persist';
import { parseRealmBoards as oldParse } from './model/persist.v1-frozen';
import { infoFor } from './parts/tileInfo';

const C = '0123456789abcdef01234567';
const P = 'fedcba9876543210fedcba98';
const chat = { id: C, project: P, server: 'n12' };
const mark = (page: string, n = '3000') => ({ href: `https://${P}-${C}-http-${n}.n12.containers.example.com${page}`, label: '', computer: C, project: P, family: 'port' as const, name: 'http', n, path: new URL('https://x.example' + page).pathname });
const query = (path: string) => Object.fromEntries(new URLSearchParams(path.slice(path.indexOf('?') + 1)));
const port = (o: Partial<PortTile> = {}): PortTile => ({ project: P, computer: C, protocol: 'http', port: 3000, ...o });
let n = 0;
const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280);

beforeEach(() => { n = 0; vi.stubGlobal('__HUB_BOARD_PAIR__', true); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('the Add link of a marked port', () => {
  it('carries the whole page, and the plain path beside it where there is one', () => {
    for (const [page, want] of [
      ['/', { cid: C, protocol: 'http', port: 3000 }],
      ['/orders/12', { cid: C, protocol: 'http', port: 3000, path: '/orders/12' }],
      ['/orders/12?tab=lines#row-3', { cid: C, protocol: 'http', port: 3000, path: '/orders/12', page: '/orders/12?tab=lines#row-3' }],
      ['/#/orders/12', { cid: C, protocol: 'http', port: 3000, page: '/#/orders/12' }],
      ['/users/%40ada/', { cid: C, protocol: 'http', port: 3000, page: '/users/%40ada/' }],
    ] as const) {
      const link = linkBoardAddPath(chat, mark(page));
      expect(parseBoardAdd(query(link)), page).toEqual(want);
    }
  });

  it('an address with a key or a personal value has none: not even its path is put on a Board', () => {
    for (const page of ['/lab?token=abc123', '/hello?email=ada%40example.test', '/invite/abc123', '/reset/abc123', '/#id_token=abc123'])
      expect(linkBoardAddPath(chat, mark(page)), page).toBe('');
    const to = { project: { id: P }, container: { id: C, server_name: '' } };
    expect(boardAddPath(to, { kind: 'port', port: 3000, path: '/invite/abc123' })).toBe('');
    expect(parseBoardAdd({ add: 'port-3000', cid: C, path: '/invite/abc123' })).toBeNull();
  });

  it('a port that speaks https itself has none: a Board opens the http page of a port, which is another one', () => {
    const https = { ...mark('/orders'), name: 'https' };
    expect(linkBoardAddPath(chat, https)).toBe('');
    vi.stubGlobal('__HUB_BOARD_PAIR__', false);
    expect(linkBoardAddPath(chat, https)).toBe(`/board?add=port-3000&cid=${C}&path=%2Forders`);
  });

  it('switch off: the link is the one from before, and a page in one is not read', () => {
    vi.stubGlobal('__HUB_BOARD_PAIR__', false);
    expect(linkBoardAddPath(chat, mark('/orders/12?tab=lines#row-3'))).toBe(`/board?add=port-3000&cid=${C}&path=%2Forders%2F12`);
    expect(linkBoardAddPath(chat, mark('/users/%40ada/'))).toBe(`/board?add=port-3000&cid=${C}`);
    expect(linkBoardAddPath(chat, mark('/lab?token=abc123'))).toBe(`/board?add=port-3000&cid=${C}&path=%2Flab`);
    expect(parseBoardAdd({ add: 'port-3000', cid: C, path: '/a', page: '/a?x=1' })).toEqual({ cid: C, protocol: 'http', port: 3000, path: '/a' });
    expect(parseBoardAdd({ add: 'port-3000', cid: C, path: '/invite/abc123' })).toEqual({ cid: C, protocol: 'http', port: 3000, path: '/invite/abc123' });
  });

  it('switch off: a caller that names a page gets the link from before, whatever the page is', () => {
    const to = { project: { id: P }, container: { id: C, server_name: '' } };
    vi.stubGlobal('__HUB_BOARD_PAIR__', false);
    for (const page of ['/orders/12?tab=lines', '/other?x=1', '//evil.example/'])
      expect(boardAddPath(to, { kind: 'port', port: 3000, path: '/orders/12', page }), page).toBe(`/board?add=port-3000&cid=${C}&path=%2Forders%2F12`);
  });

  it('a link whose page is bad, or whose path says another page, adds nothing', () => {
    for (const q of [{ page: '//evil.example/' }, { page: '/a?token=1' }, { page: 7 }, { page: '/a?x=1' /* no path beside it */ }, { page: '/a?x=1', path: '/b' }, { page: '/a', path: '/a' }])
      expect(parseBoardAdd({ add: 'port-3000', cid: C, ...q }), JSON.stringify(q)).toBeNull();
    expect(boardAddPath({ project: { id: P }, container: { id: C, server_name: '' } }, { kind: 'port', port: 3000, path: '/a', page: '//evil' })).toBe('');
    expect(parseBoardAdd({ add: 'terminal-3', cid: C, page: '/a?x=1' })).toEqual({ cid: C, program: 'terminal', session: 3 });
  });
});

describe('the stored tile', () => {
  const tile = port({ path: '/orders/12', page: '/orders/12?tab=lines#row-3', name: 'Order' });
  const realm = (t: Tile): RealmBoards => {
    const s = freshRealm(rand);
    const x = addTile(s.boards[0]!, t, rand);
    if (isRefusal(x)) throw new Error(x.refused);
    return { ...s, boards: [x.board] };
  };
  const first = (s: RealmBoards) => { const b = s.boards[0]!; return b.tiles[b.active]; };

  it('is read back as written, in the same key order (two tabs compare Boards as text)', () => {
    const s = realm(tile);
    const back = parseRealmBoards(JSON.parse(JSON.stringify(toStored(s))), rand, 1).state;
    expect(first(back)).toMatchObject({ page: '/orders/12?tab=lines#row-3', path: '/orders/12', name: 'Order' });
    expect(JSON.stringify(first(back))).toBe(JSON.stringify(first(s)));
  });

  it('a Hub from before keeps the tile and opens its plain path', () => {
    const stored = JSON.stringify(toStored(realm(tile))).replace(/"computer":/g, '"container":');
    const old = oldParse(JSON.parse(stored), rand, 1).state.boards[0]!;
    expect(old.tiles[old.active]).toMatchObject({ protocol: 'http', port: 3000, path: '/orders/12' });
    expect(old.tiles[old.active]).not.toHaveProperty('page');
  });

  it('switch off: read and written as ever, at its plain path', () => {
    const stored: unknown = JSON.parse(JSON.stringify(toStored(realm(tile))));
    vi.stubGlobal('__HUB_BOARD_PAIR__', false);
    const back = parseRealmBoards(stored, rand, 1).state;
    expect(first(back)).toMatchObject({ path: '/orders/12', name: 'Order' });
    expect(JSON.stringify(toStored(back))).not.toContain('page');
  });

  it('a bad page is dropped and the window kept; a script never has one', () => {
    for (const page of ['//evil.example/', '/orders/12?token=1', '/other?x=1', 7])
      expect(parseTile({ ...port({ path: '/orders/12' }), page }), String(page)).toEqual(port({ path: '/orders/12' }));
    expect(parseTile({ ...port({ protocol: 'exec', port: 1, path: '/a' }), page: '/a?x=1' })).toEqual(port({ protocol: 'exec', port: 1, path: '/a' }));
  });
});

describe('one port full size', () => {
  const at = (page?: string) => portViewPath({ handle: 'atlas.0001', protocol: 'http', port: 3000, ...(page === undefined ? {} : pageParts(page)) });
  const read = (path: string) => {
    const view = parseView(path.split('?', 1)[0]!.split('/').slice(2).map(decodeURIComponent))!;
    return withViewPage(view, new URLSearchParams(path.split('?')[1] ?? '').get('page') ?? undefined);
  };

  it('its address names the whole page, and reads back as the same one', () => {
    expect(at()).toBe('/board/open/atlas.0001/port-3000');
    for (const page of ['/orders/12', '/orders/12?tab=lines#row-3', '/#/orders/12', '/users/%40ada/']) {
      const view = read(at(page));
      expect('protocol' in view && portPageOf({ ...port(), ...pageParts(page) }), page).toBe(page);
      expect(view, page).toEqual({ handle: 'atlas.0001', protocol: 'http', port: 3000, ...pageParts(page) });
    }
  });

  it('a page that may not be kept has no view, and one in an address is not taken', () => {
    expect(at('/lab?token=abc123')).toBe('');
    expect(read('/board/open/atlas.0001/port-3000?page=%2Flab%3Ftoken%3Dabc123')).toEqual({ handle: 'atlas.0001', protocol: 'http', port: 3000 });
    expect(read('/board/open/atlas.0001/port-3000?page=%2F%2Fevil.example%2F')).toEqual({ handle: 'atlas.0001', protocol: 'http', port: 3000 });
  });

  it('switch off: the address and the view from before', () => {
    vi.stubGlobal('__HUB_BOARD_PAIR__', false);
    expect(at('/orders/12?tab=lines')).toBe('/board/open/atlas.0001/port-3000');
    expect(read('/board/open/atlas.0001/port-3000?page=%2Forders')).toEqual({ handle: 'atlas.0001', protocol: 'http', port: 3000 });
  });
});

describe('the address a tile is drawn with', () => {
  const atlas = { id: C, name: 'atlas', status: 'running', project_id: P, server_name: 'n12', realm_ids: [] } as unknown as BoardComputer;
  const drawn = (t: Tile) => infoFor('s', t, { computers: [atlas], failed: false, cat: catalog as unknown as Catalog, domain: 'cloud.example', origin: 'https://hub.example', scheme: 'light', t: (k) => k }, { selected: P, rows: null });
  const whole = port({ path: '/orders/12', page: '/orders/12?tab=lines#row-3' });

  it('is its whole page; switch off: its plain path, also for a tile that reached the page with one', () => {
    for (const at of [drawn(whole).url, drawn(whole).shareUrl]) expect(at).toMatch(/\/orders\/12\?tab=lines#row-3$/);
    vi.stubGlobal('__HUB_BOARD_PAIR__', false);
    for (const at of [drawn(whole).url, drawn(whole).shareUrl]) expect(at).toMatch(/[^/]\/orders\/12$/);
  });
});

describe('portPageOf', () => {
  it('is the page a window shows: the whole one, else the plain path, else /', () => {
    expect(portPageOf(port())).toBe('/');
    expect(portPageOf(port({ path: '/a' }))).toBe('/a');
    expect(portPageOf(port({ path: '/a', page: '/a?x=1' }))).toBe('/a?x=1');
  });
});
