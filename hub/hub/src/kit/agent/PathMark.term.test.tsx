// PathMark in the terminal: a finished reply lists its paths on a line under it, each with the web's one menu (kit/path/pathMenu.ts),
// checked on the chat's computer once it opens. More keeps the menu open and the keyboard in it. While a reply is unfinished, and
// without a computer, nothing is listed.
import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { act, getByRole, queryAllByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { bootFixtureCore } from '../../core/fixture-boot';
import { fileStat } from '../../core/pathProbe';
import { installTransport } from '../../core/transport';
import { beginTermSession, type TermSession } from '../../term/env/session';
import { setProxyDomain } from '../../core/hosts';
import words from '../path/path.strings.en.json';
import { LinkHost, type HostComputer, type LinkHostValue } from './linkHost';
import { Prose } from './Reply';

const C = 'b'.repeat(23) + 'f';
const atlas: HostComputer = { id: C, project: 'a'.repeat(24), name: 'atlas', server: 'sg1' };
const TEXT = 'See /srv/app/server.js:12 now.';
let t: TestTerm | null = null;
let stat: ReturnType<typeof spyOn> | null = null;
let opened: string[] = [];
const answer = (data: unknown, error?: unknown) => {
  stat = spyOn(fileStat as { use: (...a: unknown[]) => unknown }, 'use').mockImplementation(() => ({ isPending: false, isError: error !== undefined, data, error: error ?? null }));
};
let s: TermSession | null = null;
beforeEach(() => { s = beginTermSession(); bootFixtureCore({ rules: [], realm: 'all' }); setProxyDomain('computers.cloud.test'); opened = []; });
afterEach(() => { t?.renderer.destroy(); t = null; stat?.mockRestore(); stat = null; setProxyDomain(null); installTransport(null); s?.end(); s = null; });

const draw = async (o: { text?: string; caret?: boolean; status?: string } & Partial<LinkHostValue> = {}): Promise<string> => {
  const { text = TEXT, caret, status = 'running', ...more } = o;
  const host: LinkHostValue = { realm: 'global', lives: atlas, runs: atlas, computers: { rows: [{ id: C, name: 'atlas', status, who: 'open' }], complete: true, failed: false }, openHub: (p) => void opened.push(p), ...more };
  t = await drawTest(<QueryClientProvider client={new QueryClient()}><FocusRoot><OverlayHost><LinkHost value={host}><Box dir="column" width={90}><Prose text={text} marks caret={caret} /></Box></LinkHost></OverlayHost></FocusRoot></QueryClientProvider>, { width: 90, height: 40 });
  return t.settle();
};
const sem = () => semanticsOf(t!.renderer as unknown as SemRoot);
/** A menu row's name holds its line too, so a row is found by how it starts. */
const press = async (role: 'button' | 'menuitem', name: string) => { act(getByRole(sem(), role, { name: role === 'button' ? name : new RegExp(`^${name}(?! (in|on|here))`) }), 'press'); return t!.settle(); };
const items = () => queryAllByRole(sem(), 'menuitem').map((i) => i.name);
const start = (names: readonly string[]) => names.map((x) => expect.stringMatching(new RegExp(`^${x}`)));

test('a finished reply lists its paths; a press opens the menu with the web\'s first rows, More shows the rest and keeps it open', async () => {
  answer('file');
  expect(await draw()).toContain(words.paths);
  await press('button', '/srv/app/server.js:12');
  await t!.settle();
  expect(items()).toEqual(start([words.open, words.tab, words.link, words.path, words.more]));
  const down = async (n: number) => { for (let i = 0; i < n; i++) { t!.mockInput.pressArrow('down'); await t!.settle(); } };
  await down(4);
  t!.mockInput.pressEnter();
  await t!.settle();
  expect(items()).toEqual(start([words.open, words.tab, words.link, words.path, words.download, words.edit, words.terminal, words.show, words.who]));
  // The keyboard is on the row that took More's place, Download: two steps down is the terminal.
  await down(2);
  t!.mockInput.pressEnter();
  await t!.settle();
  expect(opened).toEqual([`/files?computer=atlas.${C.slice(-4)}&cid=${C}&path=%2Fsrv%2Fapp&open=here`]);
}, 60_000);

test('Open is the preview at the line', async () => {
  answer('file');
  await draw();
  await press('button', '/srv/app/server.js:12');
  await t!.settle();
  await press('menuitem', words.open);
  expect(opened).toEqual([`/files?computer=atlas.${C.slice(-4)}&cid=${C}&path=%2Fsrv%2Fapp&select=server.js&open=preview&line=12`]);
}, 60_000);

test('gone, or the computer off: Copy path alone, saying why', async () => {
  answer(undefined, { status: 404 });
  await draw();
  await press('button', '/srv/app/server.js:12');
  await t!.settle();
  expect(items()).toEqual(start([words.path]));
  t!.renderer.destroy();
  await draw({ status: 'stopped' });
  const f = await press('button', '/srv/app/server.js:12');
  expect(items()).toEqual(start([words.path]));
  expect(f).toContain('atlas is off.');
}, 60_000);

test('nothing is listed while the reply is unfinished, without a computer, or without a path', async () => {
  answer('file');
  expect(await draw({ caret: true })).not.toContain(words.paths);
  t!.renderer.destroy();
  expect(await draw({ runs: null })).not.toContain(words.paths);
  t!.renderer.destroy();
  expect(await draw({ text: 'Nothing here.' })).not.toContain(words.paths);
}, 60_000);
