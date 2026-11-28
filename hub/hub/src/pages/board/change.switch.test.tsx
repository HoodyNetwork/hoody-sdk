// Vitest: the tile's Change dialog is bound to the Board and the tile it opened for. A web address the dialog sends to
// the computer's own browser answers late; when the shown Board has changed meanwhile (another tab deleted it), the
// dialog is gone and the answer changes no tile of the Board shown now. While the same Board shows, the answer changes the tile it was asked for.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { FIXTURE_REALM, fixtureWorld } from '@core';
import { cryptIdleForTests, storedForTests, writeSealedForTests } from '@core/cryptStore';
import { BOARDS_KEY, resetBoardsForTests } from './data';
import { addTile, createBoard, deleteBoard, freshRealm, isRefusal, onActive, setActiveBoard, type Board, type RealmBoards, type Refusal, type Tile, type TileRef } from './model/boards';
import { toStored } from './model/persist';
import page from './page';
import { resetFixtureSessions } from './fixtures';
import type { OutsideResult } from './parts/outside';
import S from './strings.en.json';

const outside = vi.hoisted(() => ({ answer: null as null | ((r: OutsideResult) => void) }));
vi.mock('./parts/outside', async (orig) => ({
  ...(await orig<object>()),
  openOutside: () => new Promise<OutsideResult>((r) => { outside.answer = r; }),
}));

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const tileOf = (program: TileRef['program']): TileRef => ({ project: atlas.project_id, computer: atlas.id, program, session: 1, ...(program === 'files' ? { view: 'root' } : {}) });
let n = 0;
const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
function must<T extends object>(x: T | Refusal): Exclude<T, Refusal> {
  if (isRefusal(x)) throw new Error('refused ' + x.refused);
  return x as Exclude<T, Refusal>;
}
const put = (s: RealmBoards, t: TileRef) => must(onActive(s, (b): Board | Refusal => { const r = addTile(b, t, rand); return isRefusal(r) ? r : r.board; }));
// Board one holds a terminal, board two (made second) a files tile; board one shows.
function twoBoards(): { s: RealmBoards; one: string; two: string } {
  const a = put(freshRealm(rand), tileOf('terminal'));
  const one = a.active;
  const b = put(must(createBoard(a, rand, 'Second')), tileOf('files'));
  return { s: must(setActiveBoard(b, one)), one, two: b.active };
}
async function write(s: RealmBoards) {
  await act(async () => {
    await cryptIdleForTests();
    await writeSealedForTests(BOARDS_KEY, FIXTURE_REALM, toStored(s));
    // eslint-disable-next-line no-restricted-globals -- the storage event another tab's write raises names its area
    window.dispatchEvent(new StorageEvent('storage', { key: BOARDS_KEY, storageArea: localStorage }));
    await cryptIdleForTests();
  });
}
const tilesOf = async (id: string) => Object.values(((await storedForTests(BOARDS_KEY, FIXTURE_REALM)) as RealmBoards | null)?.boards.find((b) => b.id === id)?.tiles ?? {}).filter((x): x is Tile => x !== null);
const tileGroup = (name: RegExp) => screen.getAllByRole('group').find((g) => name.test(g.getAttribute('aria-label') ?? ''))!;

beforeEach(() => {
  resetFixtureSessions();
  resetBoardsForTests();
  outside.answer = null;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => 1280);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => 800);
});
afterEach(() => { vi.restoreAllMocks(); });

/** Opens the terminal tile's Change program and sends a web address to atlas's own browser (its answer held). */
async function sendAddress() {
  const user = userEvent.setup();
  const { s, one, two } = twoBoards();
  await renderPage(page);
  await screen.findByRole('group', { name: 'Board tiles' });
  await write(s);
  await screen.findByTitle('terminal-1 on atlas');
  await user.click(within(tileGroup(/terminal-1/)).getByRole('button', { name: /Tile menu/ }));
  await user.click(await screen.findByRole('menuitem', { name: new RegExp('^' + S['tile.changeProgram']) }));
  const dialog = await screen.findByRole('dialog', { name: S['tile.changeProgram'] });
  // The Addresses kind: searched by its name, from the program step the dialog opens on.
  await user.type(await within(dialog).findByRole('searchbox'), S['picker.web']);
  await user.click(await within(dialog).findByRole('row', { name: new RegExp(S['picker.web']) }));
  await user.type(await within(dialog).findByLabelText(new RegExp(S['picker.urlLabel'])), 'https://example.com/page');
  await user.keyboard('{Enter}');
  await waitFor(() => expect(outside.answer).not.toBeNull());
  return { s, one, two };
}

describe('the Change dialog and a Board switch', () => {
  it('a late answer after the shown Board changed changes no tile on the Board shown now', async () => {
    const { s, one, two } = await sendAddress();
    // Another tab deletes the shown Board: this tab shows the other one.
    await write(must(deleteBoard(s, one, rand)));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: S['tile.changeProgram'] })).toBeNull());
    await act(async () => { outside.answer!('opened'); await Promise.resolve(); });
    await act(async () => { await cryptIdleForTests(); });
    expect((await tilesOf(two)).map((x) => 'program' in x && x.program)).toEqual(['files']);
    expect(await tilesOf(one)).toEqual([]);
  });

  it('while the same Board shows, the answer changes the tile it was asked for', async () => {
    const { one } = await sendAddress();
    await act(async () => { outside.answer!('opened'); await Promise.resolve(); });
    await waitFor(async () => expect((await tilesOf(one)).map((x) => 'program' in x && x.program)).toEqual(['browser']));
  });
});
