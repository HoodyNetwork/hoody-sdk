// Vitest: a realm with more computers than one page of the list (100). A tile from before (a conversation link with the computer's
// name and last four characters) opens on its computer once the further pages are read; only a real second match asks for a new
// pick. The pages are read once for the whole Board, and not at all while page 1 decides every tile.
import { answers, containersRoute, FIXTURE_REALM, fixtureWorld, reply, type FixtureRule } from '@core';
import { cryptIdleForTests, writeSealedForTests } from '@core/cryptStore';
import { act, renderPage, screen, waitFor } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardComputer } from './computers';
import { BOARDS_KEY, resetBoardsForTests } from './data';
import type { Catalog } from './embed/catalog';
import catalog from './embed/catalog.ui.json';
import { resetFixtureSessions } from './fixtures';
import { convTileUrl } from './links';
import { addTile, freshRealm, isRefusal, onActive, type Board, type RealmBoards, type Refusal, type Tile } from './model/boards';
import { toStored } from './model/persist';
import page from './page';
import { infoFor, wantsRest, type InfoCtx } from './parts/tileInfo';
import strings from './strings.en.json';

const S = strings as Record<string, string>;
const t = (k: string, v: Record<string, unknown> = {}) => (S[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(v[x]));
const base = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const LATE = { ...base, id: 'ab0000000000000000009f31', name: 'late' };
const TWIN = { ...base, id: 'cd0000000000001000009f31', name: 'late' };
const bulk = Array.from({ length: 100 }, (_, i) => ({ ...base, id: (i + 1).toString(16).padStart(24, 'e'), name: `bulk-${i + 1}` }));
const old = (c: { id: string; name: string }, sid = 's1', idEnd?: string): Tile => ({ url: convTileUrl(window.location.origin, { computer: `${c.name}.${c.id.slice(-4)}`, realm: 'global', sid, ...(idEnd ? { idEnd } : {}) }), name: `Chat ${sid}` });

const srv = { first: bulk as readonly unknown[], second: [LATE] as readonly unknown[], seen: [] as number[], fail: false };
const paged: FixtureRule = reply(containersRoute, (r) => {
  const n = Number(r.query.page ?? 1);
  srv.seen.push(n);
  if (n === 2 && srv.fail) return answers.refused(500, 'SERVER_ERROR');
  return answers.ok({ data: { computers: n === 2 ? srv.second : srv.first, pagination: { totalPages: 2, total: 101 } } });
}, { when: (r) => r.query.include_expired !== 'true' });

let n = 0;
const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
function withTiles(...tiles: Tile[]): RealmBoards {
  let s = freshRealm(rand);
  for (const x of tiles) {
    const next = onActive(s, (b): Board | Refusal => { const r = addTile(b, x, rand); return isRefusal(r) ? r : r.board; });
    if (isRefusal(next)) throw new Error('refused ' + next.refused);
    s = next;
  }
  return s;
}
async function open(...tiles: Tile[]) {
  await renderPage(page, { rules: [paged] });
  await screen.findByRole('group', { name: 'Board tiles' }, { timeout: 12_000 });
  await act(async () => {
    await cryptIdleForTests();
    await writeSealedForTests(BOARDS_KEY, FIXTURE_REALM, toStored(withTiles(...tiles)));
    // eslint-disable-next-line no-restricted-globals -- the storage event another tab's write raises names its area
    window.dispatchEvent(new StorageEvent('storage', { key: BOARDS_KEY, storageArea: localStorage }));
    await cryptIdleForTests();
  });
}
const tile = (name: RegExp) => screen.getAllByRole('group').find((g) => name.test(g.getAttribute('aria-label') ?? ''));

beforeEach(() => {
  resetBoardsForTests();
  resetFixtureSessions();
  Object.assign(srv, { first: bulk, second: [LATE], seen: [], fail: false });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => 1280);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => 800);
});
afterEach(() => { vi.restoreAllMocks(); });

describe('Board with more than one page of computers', () => {
  it('a tile from before opens on its computer, found on the second page; two such tiles read that page once', async () => {
    await open(old(LATE), old(LATE, 's2'));
    await waitFor(() => expect(tile(/Chat s1 · late/)).toBeTruthy(), { timeout: 12_000 });
    expect(tile(/Chat s2 · late/)).toBeTruthy();
    expect(screen.queryByText(S['tile.unsureTitle']!)).toBeNull();
    expect(srv.seen.filter((x) => x === 2)).toHaveLength(1);
  }, 40_000);

  it('a second match on the second page: the tile asks for a new pick', async () => {
    srv.first = [TWIN, ...bulk.slice(1)];
    await open(old(LATE));
    expect(await screen.findByText(S['tile.unsureTitle']!, undefined, { timeout: 12_000 })).toBeInTheDocument();
  }, 40_000);

  it('page 1 decides every tile: no further page is read', async () => {
    srv.first = [LATE, ...bulk.slice(1)];
    await open(old(LATE, 's1', LATE.id.slice(-12)));
    await waitFor(() => expect(tile(/Chat s1 · late/)).toBeTruthy(), { timeout: 12_000 });
    expect(srv.seen).not.toContain(2);
  }, 40_000);
});

describe('what a tile from before shows while the further pages are read', () => {
  const pc = (c: { id: string; name: string }) => ({ id: c.id, name: c.name, status: 'running', project_id: 'p1', server_name: 'n12', realm_ids: [] }) as unknown as BoardComputer;
  const ctx = (rest: InfoCtx['rest'], ...computers: BoardComputer[]): InfoCtx => ({ computers, failed: false, complete: false, ...(rest ? { rest } : {}), cat: catalog as unknown as Catalog, domain: 'cloud.example', origin: window.location.origin, scheme: 'light', t });
  const one = { selected: '0123456789abcdef01234567', rows: null };

  it.each([
    ['reading', 'loading', undefined, null],
    ['failed', 'unknown', undefined, null],
    ['read', 'live', undefined, LATE.id],
    [undefined, 'gone', 'unsure', null],
  ] as const)('one match and the pages are %s: %s', (rest, state, why, id) => {
    const i = infoFor('s', old(LATE), ctx(rest, pc(LATE)), one);
    expect(i.state).toBe(state);
    expect(i.why).toBe(why);
    expect(i.computer?.id ?? null).toBe(id);
  });
  it('two matches ask at once, however far the pages are read', () => {
    for (const rest of ['reading', 'failed', 'read', undefined] as const) expect(infoFor('s', old(LATE), ctx(rest, pc(LATE), pc(TWIN)), one)).toMatchObject({ why: 'unsure', computer: null });
  });
  it('a program tile whose computer is on a later page waits, then lives; absent from every page read it stays unknown, never gone', () => {
    const program = { project: 'p1', computer: LATE.id, program: 'terminal' as const, session: 1 };
    expect(infoFor('s', program, ctx('reading'), one).state).toBe('loading');
    expect(infoFor('s', program, ctx('read', pc(LATE)), one).state).toBe('live');
    expect(infoFor('s', program, ctx('read'), one).state).toBe('unknown');
  });
  it('the further pages are asked for only while a tile needs them', () => {
    const rows = [pc(LATE)];
    expect(wantsRest(old(LATE), rows)).toBe(true);
    expect(wantsRest(old(LATE), [pc(LATE), pc(TWIN)])).toBe(false);
    expect(wantsRest(old(LATE, 's1', LATE.id.slice(-12)), rows)).toBe(false);
    expect(wantsRest(old(LATE, 's1', TWIN.id.slice(-12)), rows)).toBe(true);
    expect(wantsRest({ project: 'p1', computer: LATE.id, program: 'terminal', session: 1 }, rows)).toBe(false);
    expect(wantsRest({ project: 'p1', computer: TWIN.id, program: 'terminal', session: 1 }, rows)).toBe(true);
    expect(wantsRest(null, rows)).toBe(false);
  });
});
