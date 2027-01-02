// Vitest: the Board's Download as HTML action, through the real router on core's fixture world: one row in the Boards
// menu, a dialog bound to the open Board, and the file the browser is handed (boardHtml.ts builds it; its own tests
// cover the document).
import { Activity, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { pressOffline } from '@app/testing.offline';
import { answers, FIXTURE_REALM, fixtureWorld, portAddress, reply, type FixtureRule } from '@core';
import { cryptIdleForTests, writeSealedForTests } from '@core/cryptStore';
import { setProxyDomain } from '@core/hosts';
import { privateRules } from '../computers/fixtures.links';
import { BOARDS_KEY, resetBoardsForTests } from './data';
import { fileAddresses } from './parts/fileOpens';
import { addTile, createBoard, freshRealm, isRefusal, onActive, setActiveBoard, type Board, type RealmBoards, type Refusal, type Tile, type TileRef } from './model/boards';
import { toStored } from './model/persist';
import page from './page';
import { resetFixtureSessions } from './fixtures';
import strings from './strings.en.json';

let phone = false;
vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  return { ...kit, showToast: () => 'toast-1', useIsPhone: () => phone };
});

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const tileOf = (session: number): TileRef => ({ project: atlas.project_id, computer: atlas.id, program: 'terminal', session });
let n = 0;
const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
function must<T extends object>(x: T | Refusal): Exclude<T, Refusal> {
  if (isRefusal(x)) throw new Error('refused ' + x.refused);
  return x as Exclude<T, Refusal>;
}
/** Main with `tiles` terminals, then the named Boards after it (empty); `open` the index of the open Board. */
function realm(tiles: number, names: readonly string[] = [], open = 0): RealmBoards {
  let s = freshRealm(rand);
  for (let i = 1; i <= tiles; i++) s = must(onActive(s, (b): Board | Refusal => { const r = addTile(b, tileOf(i), rand); return isRefusal(r) ? r : r.board; }));
  for (const name of names) s = must(createBoard(s, rand, name));
  return must(setActiveBoard(s, (s.boards[open] as Board).id));
}
async function open(s: RealmBoards, rules: readonly FixtureRule[] = [], shown: typeof page = page) {
  await renderPage(shown, { rules: [...rules] });
  await screen.findAllByRole('heading', { level: 1 }, { timeout: 15_000 }); // the account is open once the page is drawn
  await act(async () => {
    await cryptIdleForTests();
    await writeSealedForTests(BOARDS_KEY, FIXTURE_REALM, toStored(s));
    // eslint-disable-next-line no-restricted-globals -- the storage event another tab's write raises names its area
    window.dispatchEvent(new StorageEvent('storage', { key: BOARDS_KEY, storageArea: localStorage }));
    await cryptIdleForTests();
  });
}
const rows = () => [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
const row = (name: RegExp) => rows().find((r) => name.test(r.textContent ?? '')) ?? null;
const boardsButton = () => screen.findByRole('button', { name: strings.boards });

let size = { w: 1280, h: 800 };
beforeEach(() => {
  resetFixtureSessions();
  resetBoardsForTests();
  phone = false;
  size = { w: 1280, h: 800 };
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => size.w);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => size.h);
});
afterEach(() => { vi.restoreAllMocks(); });


/** What the browser was asked to save, every time: the file's name and its text (null: saved without one made here). */
const saved: Array<{ name: string; blob: Blob | null }> = [];
beforeEach(() => {
  saved.length = 0;
  let last: Blob | null = null;
  URL.createObjectURL = (b: Blob | MediaSource) => { last = b as Blob; return 'blob:test'; };
  URL.revokeObjectURL = () => undefined;
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { if (this.download) saved.push({ name: this.download, blob: last }); });
});

describe('Download as HTML', () => {
  it('is one row of the Boards menu, after Export Board; a tab\'s own menu has none', async () => {
    await open(realm(1, ['Ops Wall'], 0));
    await userEvent.click(await boardsButton());
    await waitFor(() => expect(row(/Download as HTML/)).not.toBeNull());
    const labels = rows().map((r) => r.textContent ?? '');
    expect(labels.filter((l) => l.includes(strings['board.html'])).length).toBe(1);
    expect(labels.findIndex((l) => l.includes(strings['board.html']))).toBe(labels.findIndex((l) => l.includes(strings['board.export'])) + 1);
  });
  it('asks first, naming the open Board and saying what the file is; Cancel saves nothing', async () => {
    await open(realm(1, ['Ops Wall'], 0));
    await userEvent.click(await boardsButton());
    await waitFor(() => expect(row(/Download as HTML/)).not.toBeNull());
    await userEvent.click(row(/Download as HTML/)!);
    const dialog = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'));
    expect(within(dialog).getByText(`Download ${strings['board.main']} as HTML`)).toBeInTheDocument();
    expect(within(dialog).getByText(strings['html.body'])).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByText(`Download ${strings['board.main']} as HTML`)).toBeNull());
    expect(saved).toEqual([]);
  });
  it('is disabled on a Board with no tile and says why; pressing it opens nothing and saves nothing', async () => {
    await open(realm(1, ['Ops Wall'], 1));
    await userEvent.click(await boardsButton());
    await waitFor(() => expect(row(/Download as HTML/)).not.toBeNull());
    const r = row(/Download as HTML/)!;
    expect(r.getAttribute('aria-disabled')).toBe('true');
    expect(r.textContent).toContain(strings['html.empty']);
    await userEvent.click(r);
    expect(screen.queryByText('Download Ops Wall as HTML')).toBeNull();
    expect(saved).toEqual([]);
  });
  it('Download saves that Board as one page named for its realm, itself and the day, with no id and no request', async () => {
    await open(realm(1, ['Ops Wall'], 0));
    const fetched = vi.spyOn(globalThis, 'fetch');
    await userEvent.click(await boardsButton());
    await waitFor(() => expect(row(/Download as HTML/)).not.toBeNull());
    await userEvent.click(row(/Download as HTML/)!);
    const dialog = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'));
    expect(within(dialog).getByText(`Download ${strings['board.main']} as HTML`)).toBeInTheDocument();
    const before = fetched.mock.calls.length;
    await userEvent.click(within(dialog).getByRole('button', { name: strings['html.download'] }));
    await waitFor(() => expect(saved.length).toBe(1));
    expect(fetched.mock.calls.length).toBe(before);
    expect(saved[0]!.name).toMatch(/^hoody-board_[a-z0-9-]+_main_\d{4}-\d\d-\d\d\.html$/);
    const html = await saved[0]!.blob!.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(doc.querySelector('h1')?.textContent).toBe(strings['board.main']);
    expect(doc.querySelectorAll('section').length).toBe(1);
    expect(doc.querySelector('section h2')?.textContent).toContain('terminal-1');
    // A program is a frame on its own address, with its link beside it; the file holds no script.
    expect(doc.querySelectorAll('script').length).toBe(0);
    expect(doc.querySelector('iframe')?.getAttribute('src')).toBe(doc.querySelector('section a')?.getAttribute('href'));
    // The computer's ids are in the file only where the tile's own address holds them (its frame and its Open in a new tab link),
    const link = doc.querySelector('section a')?.getAttribute('href') ?? '';
    expect(link).toMatch(/^https:\/\/[^/]*terminal-1\./);
    expect(link).not.toMatch(/theme|hide-toolbar|parent_/);
    // ...and its origin in the policy's frame-src, which is what lets the frame load.
    const rest = html.split(link.replace(/&/g, '&amp;')).join('').split(new URL(link).origin).join('');
    expect(rest).not.toContain(atlas.project_id);
    expect(rest).not.toContain(atlas.id);
    expect(html).not.toContain('hdy_');
    await waitFor(() => expect(screen.queryByText(`Download ${strings['board.main']} as HTML`)).toBeNull());
  });
});

// A Board saved as a file can hold addresses that open a computer: both files say it before they are made, where the
// computer lets anyone in, and say nothing of a private one or of a page elsewhere on the web.
describe('a Board as a file: the addresses in it', () => {
  const at = (port: number, program?: string) => portAddress({ id: atlas.project_id }, { id: atlas.id, server_name: atlas.server_name }, port, program);
  const FILE = `${at(1, 'files')}/home/user/plan.png`;
  const OPENS = 'Addresses in this file open programs on atlas for anyone who has the file.';
  const MAY = 'This file holds addresses of atlas. Anyone who has the file can open them, unless access rules say no.';
  const browser = (shows: string): Tile => ({ ...tileOf(1), program: 'browser', view: 'display', params: { iframe_url: shows } });

  async function choose(name: string) {
    await userEvent.click(await boardsButton());
    const found = () => rows().find((r) => r.textContent?.includes(name));
    await waitFor(() => expect(found()).toBeDefined());
    await userEvent.click(found()!);
  }
  async function press(tile: Tile, name: string, rules: readonly FixtureRule[] = [], shown: typeof page = page) {
    await open(must(onActive(freshRealm(rand), (b): Board | Refusal => { const r = addTile(b, tile, rand); return isRefusal(r) ? r : r.board; })), rules, shown);
    await choose(name);
  }
  /** The same rules, whose answers wait until `go` is called. */
  function held(rules: readonly FixtureRule[]) {
    let go!: () => void;
    const gate = new Promise<void>((done) => { go = done; });
    return { go, rules: rules.map((r) => reply(r.route, async (req) => { await gate; return typeof r.answer === 'function' ? r.answer(req) : r.answer; }, { when: r.when })) };
  }
  const pass = (ms: number) => act(async () => { await new Promise((done) => setTimeout(done, ms)); });
  const question = () => screen.findByRole('alertdialog', undefined, { timeout: 10_000 });

  it('finds a computer’s addresses once each, and no other page', () => {
    expect(fileAddresses([FILE, at(1, 'files'), at(3000), at(8443, 'https'), at(1, 'terminal'), 'https://docs.example/a', 'dark', null, 7])).toEqual([
      { key: `${atlas.id} kit`, computer: atlas.id, to: 'kit', carries: false },
      { key: `${atlas.id} http 3000`, computer: atlas.id, to: 3000, carries: false },
      { key: `${atlas.id} https 8443`, computer: atlas.id, to: { https: 8443 }, carries: false },
    ]);
  });

  it('an address under the sister domain opens the same computer', () => {
    setProxyDomain('containers.cloud.example');
    try {
      const own = `https://${atlas.project_id}-${atlas.id}-files-1.n12.containers.cloud.example/a.png`;
      const found = [{ key: `${atlas.id} kit`, computer: atlas.id, to: 'kit', carries: false }];
      expect(fileAddresses([own])).toEqual(found);
      expect(fileAddresses([own.replace('.containers.', '.computers.')])).toEqual(found);
      expect(fileAddresses([own.replace('.containers.', '.elsewhere.')])).toEqual([]);
    } finally { setProxyDomain(null); }
  });

  it('the address inside a browser tile’s address is found too, with its key', () => {
    const other = `https://${atlas.project_id}-${'b'.repeat(24)}-http-3000.n12.containers.cloud.example/?hub_key=abc`;
    setProxyDomain('containers.cloud.example');
    try {
      const own = `https://${atlas.project_id}-${atlas.id}-browser-1.n12.containers.cloud.example/?iframe_url=${encodeURIComponent(other)}`;
      expect(fileAddresses([own]).map((a) => [a.computer, a.to, a.carries])).toEqual([[atlas.id, 'kit', false], ['b'.repeat(24), 3000, true]]);
    } finally { setProxyDomain(null); }
  });

  it.each([['a key link', `${FILE}?hub_key=abc`], ['a name and password in the address', FILE.replace('https://', 'https://ana:secret@')]])('%s to a private computer is asked about all the same', async (_name, url) => {
    await press({ url }, strings['board.export'], privateRules);
    const d = await question();
    await waitFor(() => expect(d).toHaveTextContent(MAY));
    expect(saved).toEqual([]);
  }, 60000);

  it('a page opened in a browser tile counts too: the exported Board holds its address', async () => {
    await press(browser(at(3000)), strings['board.export']);
    await waitFor(async () => expect(await question()).toHaveTextContent(OPENS));
    expect(saved).toEqual([]);
  }, 60000);

  it('rules that take long: it asks with what is sure, and saves once on the press', async () => {
    const late = held(privateRules);
    await press({ url: FILE }, strings['board.export'], late.rules);
    expect(saved).toEqual([]);
    const d = await question();
    expect(d).toHaveTextContent('unless access rules say no');
    await userEvent.click(within(d).getByRole('button', { name: strings['board.export'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(saved).toHaveLength(1);
    late.go(); // the answer comes after the press: no second file
    await pass(300);
    expect(saved).toHaveLength(1);
  }, 60000);

  it.each([['while the rules are read', false], ['with the question open', true]])('a Board that stays loaded, left %s: back on it, nothing is asked and nothing is saved', async (_name, asked) => {
    let show: (on: boolean) => void = () => undefined;
    const { default: Page } = await page.load();
    function Kept() {
      const [on, setOn] = useState(true);
      show = setOn;
      return <Activity mode={on ? 'visible' : 'hidden'}><Page /></Activity>;
    }
    const late = held(privateRules);
    await press({ url: FILE }, strings['board.export'], late.rules, { ...page, load: async () => ({ default: Kept }) });
    if (asked) await question(); else expect(screen.queryByRole('alertdialog')).toBeNull();
    act(() => show(false));
    act(() => show(true));
    await pass(1800); // longer than the time after which a waiting export asks
    expect(screen.queryByRole('alertdialog')).toBeNull();
    late.go();
    await pass(300);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(saved).toEqual([]);
  }, 60000);

  it('the rules were read before and can’t be read now: it asks, and does not go by the old answer', async () => {
    let down = false;
    const rules = privateRules.map((r) => reply(r.route, (req) => (down ? answers.refused(500, 'SERVER_ERROR') : typeof r.answer === 'function' ? r.answer(req) : r.answer), { when: r.when }));
    await press({ url: FILE }, strings['board.export'], rules);
    await waitFor(() => expect(saved).toHaveLength(1), { timeout: 10_000 });
    down = true;
    await choose(strings['board.export']);
    expect(await question()).toHaveTextContent('unless access rules say no');
    expect(saved).toHaveLength(1);
  }, 60000);

  it('the rules were read before and there is no connection now: it asks, and does not go by the old answer', async () => {
    await press({ url: FILE }, strings['board.export'], privateRules);
    await waitFor(() => expect(saved).toHaveLength(1), { timeout: 10_000 });
    const seen = await pressOffline(() => choose(strings['board.export']), () => ({ says: screen.queryByRole('alertdialog')?.textContent ?? '', files: saved.length }));
    expect(seen).toEqual({ says: expect.stringContaining('unless access rules say no'), files: 1 });
    expect(saved).toHaveLength(1);
  }, 60000);

  it('Download as HTML: a browser tile on a private computer that shows a key link is asked about', async () => {
    await press(browser(`${at(3000)}?hub_key=abc`), strings['board.html'], privateRules);
    const d = await question();
    await waitFor(() => expect(d).toHaveTextContent(MAY));
  }, 60000);

  it('Download as HTML says that its addresses open an open computer', async () => {
    await press(tileOf(1), strings['board.html']);
    const d = await question();
    await waitFor(() => expect(d).toHaveTextContent(OPENS));
  }, 60000);

  it('Download as HTML says nothing of a private computer', async () => {
    await press(tileOf(1), strings['board.html'], privateRules);
    const d = await question();
    await waitFor(() => expect(d.textContent).not.toMatch(/anyone who has the file/i), { timeout: 10_000 });
  }, 60000);

  it('Export Board asks first when a file on an open computer is on the Board; only the press saves', async () => {
    await press({ url: FILE }, strings['board.export']);
    const d = await question();
    await waitFor(() => expect(d).toHaveTextContent(OPENS));
    expect(saved).toEqual([]);
    await userEvent.click(within(d).getByRole('button', { name: strings['board.export'] }));
    await waitFor(() => expect(saved).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  }, 60000);

  it.each([
    ['a program, which the file holds without an address', tileOf(1), []],
    ['a page elsewhere', { url: 'https://docs.example/a' }, []],
    ['a file on a private computer', { url: FILE }, privateRules],
  ] as [string, Tile, readonly FixtureRule[]][])('Export Board saves at once with %s', async (_name, tile, rules) => {
    await press(tile, strings['board.export'], rules);
    await waitFor(() => expect(saved).toHaveLength(1), { timeout: 10_000 });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  }, 60000);

  it('the help no longer says that the file gives no access', () => {
    expect(strings['faq.share.a']).not.toMatch(/gives no access/);
  });
});
