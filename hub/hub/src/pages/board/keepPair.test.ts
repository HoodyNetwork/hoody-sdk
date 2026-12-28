// Keep on made-up Boards: a new Board with the chat and the window, the pair's own Board after that, nine Boards, a full Board, no
// address twice, and every other Board exactly as it was. Then what a chat's links open (pairLinks.ts).
import { fixtureWorld } from '@core';
import { describe, expect, it, vi } from 'vitest';
import { boardNameOf, keepOnBoard, onSaved, saveWindow, type ApplyLocked, type KeepAsk } from './keepPair';
import { activeBoard, boardSlots, createBoard, freshRealm, isRefusal, isPortTile, MAX_BOARDS, MAX_SLOTS, NAME_MAX, type RealmBoards, type Tile } from './model/boards';
import { target } from './model/pair';
import { pairFileOf, pairPath, pairTargetOf, parsePairPath, type PairChat, type PairLink } from './pairLinks';

vi.mock('./computers', () => ({ computersDomain: () => 'computers.example.test' }));

const atlas = fixtureWorld.computers[0]!;
const rand = (() => { let n = 7; return () => { n = (n * 48271) % 2147483647; return n / 2147483647; }; })();
const none: ReadonlySet<string> = new Set();
const port = (n: number, page = '/') => target({ project: atlas.project_id, computer: atlas.id, protocol: 'http', port: n, ...(page === '/' ? {} : { page }) } as Tile, `https://port-${n}.example.test${page}`);
const chatTile: Tile = { url: 'https://hub.example.test/auth/home#/ai/c/s1?computer=atlas.0001&realm=global', name: 'Shop' };
const ask = (o: Partial<KeepAsk> = {}): KeepAsk => ({ board: null, chat: chatTile, win: port(3000), name: 'Shop', ...o });
const done = (s: RealmBoards, o: Partial<KeepAsk> = {}) => {
  const r = keepOnBoard(s, ask(o), rand, none);
  if (isRefusal(r)) throw new Error(r.refused);
  return r;
};

describe('Keep', () => {
  it('makes a new Board with the chat and the window, and leaves the active Board active', () => {
    const s = freshRealm(rand);
    const r = done(s);
    expect(r.boards.boards).toHaveLength(2);
    expect(r.boards.active).toBe(s.active);
    expect(r.boards.boards[0]).toBe(s.boards[0]);
    const made = r.boards.boards.find((b) => b.id === r.board)!;
    expect(made.name).toBe('Shop');
    expect(boardSlots(made).map((x) => { const t = made.tiles[x]; return isPortTile(t) ? t.port : t && 'url' in t ? 'chat' : null; })).toEqual(['chat', 3000]);
  });

  it('puts the next window on the same Board, and the same address there only once', () => {
    const one = done(freshRealm(rand));
    const two = done(one.boards, { board: one.board, win: port(3000, '/orders/12?tab=a#top') });
    expect(two.board).toBe(one.board);
    expect(two.boards.boards).toHaveLength(2);
    expect(boardSlots(two.boards.boards[1]!)).toHaveLength(3);
    // A second try changes nothing, but is a value of its own: it is written, for the first may never have reached the store.
    const again = done(two.boards, { board: one.board, win: port(3000, '/orders/12?tab=a#top') });
    expect(again.boards).toEqual(two.boards);
    expect(again.boards).not.toBe(two.boards);
  });

  it('a Board that was closed since: a new one again', () => {
    const r = done(freshRealm(rand), { board: 'gone' });
    expect(r.boards.boards).toHaveLength(2);
    expect(r.board).not.toBe('gone');
  });

  it('nine Boards: refused, and so is a ninth window of one Board', () => {
    let s: RealmBoards = freshRealm(rand);
    while (s.boards.length < MAX_BOARDS) s = createBoard(s, rand) as RealmBoards;
    expect(keepOnBoard(s, ask(), rand, none)).toEqual({ refused: 'BOARDS_FULL' });
    let r = done(freshRealm(rand));
    for (let n = 1; boardSlots(r.boards.boards.find((b) => b.id === r.board)!).length < MAX_SLOTS; n++) r = done(r.boards, { board: r.board, win: port(4000 + n) });
    expect(keepOnBoard(r.boards, ask({ board: r.board, win: port(5000) }), rand, none)).toEqual({ refused: 'BOARD_FULL' });
    expect(activeBoard(r.boards).id).toBe(r.boards.boards[0]!.id);
  });

  it("a Board's name from a chat's title: cut whole, never a character in two", () => {
    expect(boardNameOf('  Build   the shop ')).toBe('Build the shop');
    expect(boardNameOf(null)).toBe('');
    const long = boardNameOf('Build the shop and then the whole back office of it');
    expect(long.length).toBeLessThanOrEqual(NAME_MAX);
    expect(long.endsWith('…')).toBe(true);
    expect(boardNameOf('\u{1F600}'.repeat(40))).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  });
});

/** A store in memory: `end` is how its write ends. What this page shows is kept as data.ts keeps it: back to what it was on a refusal. */
type End = 'stored' | 'page' | 'unknown' | 'refused' | 'throws';
function storeOf(start: RealmBoards) {
  const at = { page: start, stored: start, writes: 0 };
  const apply = (end: End): ApplyLocked => async (op, o) => {
    const next = op(at.page, rand, none);
    if (isRefusal(next)) { o.onEnd(false); return next; }
    if (next === at.page) { o.onEnd(false); return null; }
    if (end === 'throws') throw new Error('made up');
    if (end === 'refused') { o.onEnd(false); return { refused: 'NOT_ADDED' }; }
    at.writes += 1;
    at.page = next;
    if (end === 'stored') at.stored = next;
    o.onEnd(end === 'stored');
    return end === 'unknown' ? { refused: 'NOT_KNOWN' } : null;
  };
  return { at, apply };
}

describe('what is said of a save', () => {
  it('saved only when the store has it; held by this page alone is not saved', async () => {
    const s = storeOf(freshRealm(rand));
    const page = await saveWindow(s.apply('page'), ask());
    expect(page).toMatchObject({ k: 'unsaved' });
    expect(s.at.stored.boards).toHaveLength(1);
    // Again: the same Board, written this time, never a second one.
    const board = page.k === 'refused' ? null : page.board;
    expect(await saveWindow(s.apply('stored'), ask({ board }))).toEqual({ k: 'saved', board, name: 'Shop' });
    expect(s.at.stored.boards).toHaveLength(2);
    expect(onSaved(s.at.stored, board!, port(3000))?.name).toBe('Shop');
  });

  it('an end nobody saw is unknown, and the next try goes on with that Board', async () => {
    const s = storeOf(freshRealm(rand));
    const first = await saveWindow(s.apply('unknown'), ask());
    expect(first.k).toBe('unknown');
    const board = first.k === 'refused' ? null : first.board;
    expect(await saveWindow(s.apply('stored'), ask({ board }))).toMatchObject({ k: 'saved', board });
    expect(s.at.page.boards).toHaveLength(2);
  });

  it('a refusal, a full place and a failure change nothing and say which it was', async () => {
    let full: RealmBoards = freshRealm(rand);
    while (full.boards.length < MAX_BOARDS) full = createBoard(full, rand) as RealmBoards;
    const s = storeOf(full);
    expect(await saveWindow(s.apply('stored'), ask())).toEqual({ k: 'refused', why: 'boards' });
    const one = storeOf(freshRealm(rand));
    expect(await saveWindow(one.apply('refused'), ask())).toEqual({ k: 'refused', why: 'no' });
    expect(await saveWindow(one.apply('throws'), ask())).toEqual({ k: 'refused', why: 'no' });
    expect(s.at.writes + one.at.writes).toBe(0);
    expect(one.at.page.boards).toHaveLength(1);
  });

  it('a Board closed since, or the window taken off it: the mark goes, and saving makes a Board again', async () => {
    const s = storeOf(freshRealm(rand));
    const first = await saveWindow(s.apply('stored'), ask());
    if (first.k !== 'saved') throw new Error(first.k);
    const made = s.at.page.boards.find((b) => b.id === first.board)!;
    const slot = boardSlots(made).find((x) => isPortTile(made.tiles[x]!))!;
    const off = { ...s.at.page, boards: s.at.page.boards.map((b) => (b.id === made.id ? { ...b, tiles: { ...b.tiles, [slot]: null } } : b)) };
    expect(onSaved(off, first.board, port(3000))).toBeNull();
    s.at.page = { ...s.at.page, boards: s.at.page.boards.filter((b) => b.id !== first.board) };
    expect(onSaved(s.at.page, first.board, port(3000))).toBeNull();
    const again = await saveWindow(s.apply('stored'), ask({ board: first.board }));
    expect(again).toMatchObject({ k: 'saved' });
    expect(s.at.stored.boards).toHaveLength(2);
  });
});

const chat: PairChat = { id: atlas.id, project: atlas.project_id, name: 'atlas', server: 'node-1', realm: 'global', sid: 's1' };
const link = (o: Partial<PairLink>): PairLink => ({ href: '', project: atlas.project_id, computer: atlas.id, family: 'port', name: 'http', n: '3000', ...o });

describe('what a link of the chat opens', () => {
  it('a port with its whole page: /orders/12 is not /orders/13, and a query or a fragment is a page of its own', () => {
    const open = (page: string) => pairTargetOf(chat, link({ href: `https://x-http-3000.example.test${page}` }))!;
    expect(open('/orders/12').tile).toEqual({ project: atlas.project_id, computer: atlas.id, protocol: 'http', port: 3000, path: '/orders/12' });
    expect(open('/').tile).toEqual({ project: atlas.project_id, computer: atlas.id, protocol: 'http', port: 3000 });
    expect(open('/orders/12?tab=a#top').tile).toMatchObject({ path: '/orders/12', page: '/orders/12?tab=a#top' });
    expect(new Set(['/', '/orders/12', '/orders/13', '/orders/12?tab=a', '/orders/12?tab=b', '/orders/12#top'].map((p) => open(p).key)).size).toBe(6);
  });

  it('no window for an address with a key in it, another computer, or an https port', () => {
    expect(pairTargetOf(chat, link({ href: 'https://x-http-3000.example.test/?access_token=made-up' }))).toBeNull();
    expect(pairTargetOf(chat, link({ href: 'https://x-http-3000.example.test/', computer: fixtureWorld.computers[1]!.id }))).toBeNull();
    expect(pairTargetOf(chat, link({ href: 'https://x-https-3000.example.test/', name: 'https' }))).toBeNull();
  });

  it('a program at its start page, a path in Files; options and other places stay a new tab', () => {
    const p = (name: string, n: string, page: string) => pairTargetOf(chat, link({ family: 'program', name, n, href: `https://x-${name}-${n}.example.test${page}` }));
    expect(p('terminal', '3', '/')?.tile).toMatchObject({ program: 'terminal', session: 3 });
    // Its address says a folder only with a "/" at its end; else the window looks first, and keeps the address the chat wrote.
    expect(p('files', '1', '/home/user/shop%20plan.md')).toMatchObject({ ask: '/home/user/shop plan.md', href: 'https://x-files-1.example.test/home/user/shop%20plan.md' });
    expect(p('files', '1', '/home/user/shop/')?.tile).toMatchObject({ program: 'files', session: 1, view: 'folder', params: { path: '/home/user/shop' } });
    expect(p('terminal', '3', '/?theme=dark')).toBeNull();
    expect(p('code', '1', '/some/page')).toBeNull();
    expect(p('files', '1', '/a%2Fb')).toBeNull();
    expect(p('cron', '1', '/')).toBeNull();
  });

  it('a file by its path has an address of its own, without a key', () => {
    const f = pairFileOf(chat, { path: '/home/user/shop.ts', folder: false });
    expect(f?.tile).toMatchObject({ program: 'files', view: 'editor', params: { path: '/home/user/shop.ts' } });
    expect(new URL(f!.href).pathname).toBe('/home/user/shop.ts');
    expect(pairFileOf(chat, { path: 'shop.ts', folder: false })).toBeNull();
  });

  it("a pair's route names its chat as the chat's link does, and nothing else reads as one", () => {
    const r = { computer: 'atlas.0001', realm: 'global', sid: 's1', idEnd: '0123456789ab' };
    expect(parsePairPath(pairPath(r).split('/').slice(2).map(decodeURIComponent))).toEqual(r);
    expect(pairPath({ ...r, realm: 'x' })).toBe('');
    for (const parts of [['chat'], ['chat', 'a', 'global'], ['open', 'a', 'global', 's1'], ['chat', 'a b', 'global', 's1'], ['chat', 'a', 'global', 's1', 'zz']]) expect(parsePairPath(parts)).toBeNull();
  });
});
