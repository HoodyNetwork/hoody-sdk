// Vitest: a path's menu offers more than Copy path only after the path is checked on the conversation's computer (core fileStat, read
// once the menu opens); a folder opens in Files, a file in Files' Preview, and the terminal is Files' own Open terminal here. A `~/`
// path is written against that computer's agent home folder (core agentHome), never the browser's. With no computer, another realm, a
// computer that is off, a home it can't tell, or a check that can't answer (404, 403, a failure), only Copy path shows, with one line
// saying why. The entries themselves: kit/path pathMenu.test.ts.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as CoreMod from '@core';
import { CoreQueryProvider } from '@core';
import { ChatLinkHost, LinkHost, type HostComputer, type LinkHostValue } from './linkHost';
import strings from './LinkMark.strings.en.json';
import words from '../path/path.strings.en.json';
import { Prose } from './Reply';

interface Q { isPending: boolean; isError: boolean; data: unknown; error: unknown }
const core = vi.hoisted(() => ({ stat: vi.fn(), home: vi.fn(), realm: 'global', reading: { rows: null, complete: false, failed: false, retry: () => undefined } }));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof CoreMod>();
  return {
    ...real,
    useCore: () => ({ ...real.useCore(), realm: core.realm }),
    useCan: () => true,
    useCurrentComputer: () => null,
    useComputersAll: () => core.reading,
    fileStat: { ...real.fileStat, use: (...a: unknown[]) => core.stat(...a) },
    agentHome: { ...real.agentHome, use: (...a: unknown[]) => core.home(...a) },
  };
});

const P = 'a'.repeat(24);
const C = 'b'.repeat(23) + 'f';
const atlas: HostComputer = { id: C, project: P, name: 'atlas', server: 'sg1' };
const T = { project: { id: P }, container: { id: C, server_name: 'sg1' } };
const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
const ok = (data: unknown): Q => ({ isPending: false, isError: false, data, error: null });
const pending: Q = { isPending: true, isError: false, data: undefined, error: null };
const failed = (status?: number): Q => ({ isPending: false, isError: true, data: undefined, error: status ? { status } : new Error('x') });

// The realm's whole list, holding atlas alone: the one case a handle can name atlas for sure.
const WHOLE = { rows: [{ id: C, name: 'atlas' }], complete: true, failed: false };
let opened: string[] = [];
let unmount: (() => void) | null = null;
const draw = (text: string, more: Partial<LinkHostValue> = {}) => {
  const host: LinkHostValue = { realm: 'global', lives: atlas, runs: atlas, computers: WHOLE, want: () => undefined, openHub: (p) => void opened.push(p), ...more } as LinkHostValue;
  const r = render(<LinkHost value={host}><Prose text={text} marks /></LinkHost>, { wrapper: CoreQueryProvider });
  unmount = r.unmount;
};
const openMenu = async (target: string) => {
  await userEvent.click(screen.getByRole('button', { name: target }));
  return screen.findByRole('menu');
};
// Each item's own label (its slot), not the line under it.
const names = (m: HTMLElement) => within(m).getAllByRole('menuitem').map((i) => i.querySelector('[slot="label"]')?.textContent?.replace(/…$/, ''));
const item = (m: HTMLElement, label: string) => within(m).getAllByRole('menuitem').find((i) => i.querySelector('[slot="label"]')?.textContent?.replace(/…$/, '') === label)!;
const FIRST = [words.open, words.tab, words.link, words.path, words.more];
const handle = `atlas.${C.slice(-4)}`;

beforeEach(() => {
  opened = [];
  core.realm = 'global';
  core.stat.mockReturnValue(pending);
  core.home.mockReturnValue(pending);
});
afterEach(() => {
  unmount?.();
  unmount = null;
  core.stat.mockReset();
  core.home.mockReset();
});

describe("a path's menu on the conversation's computer", () => {
  it('reads nothing until the menu opens, then stats the path there (an absolute path never reads the home)', async () => {
    const want = vi.fn();
    draw('See /srv/app/server.js:12 now.', { want });
    expect(core.stat).not.toHaveBeenCalled();
    expect(want).not.toHaveBeenCalled();
    const m = await openMenu('/srv/app/server.js:12');
    expect(want).toHaveBeenCalled();
    expect(core.stat).toHaveBeenLastCalledWith({ target: T, path: '/srv/app/server.js' }, { enabled: true });
    expect(core.home.mock.calls.every((c) => (c[1] as { enabled: boolean }).enabled === false)).toBe(true);
    // While it checks: Copy path only, with the line that says so.
    expect(names(m)).toEqual([words.path]);
    expect(m).toHaveTextContent(fill(strings['path.checking'], { name: 'atlas' }));
  });

  it('a folder: Open is Files at it; More keeps the menu open and shows the rest, a terminal and its place in Files', async () => {
    core.stat.mockReturnValue(ok('folder'));
    draw('Look in /srv/app please.');
    const m = await openMenu('/srv/app');
    expect(names(m)).toEqual(FIRST);
    await userEvent.click(item(m, words.open));
    for (const label of [words.show, words.terminal]) {
      const again = await openMenu('/srv/app');
      expect(names(again)).toEqual(FIRST);
      await userEvent.click(item(again, words.more));
      expect(names(screen.getByRole('menu'))).toEqual([words.open, words.tab, words.link, words.path, words.zip, words.terminal, words.show, words.who]);
      await userEvent.click(item(screen.getByRole('menu'), label));
    }
    expect(opened).toEqual([
      `/files?computer=${handle}&cid=${C}&path=%2Fsrv%2Fapp`,
      `/files?computer=${handle}&cid=${C}&path=%2Fsrv&select=app`,
      `/files?computer=${handle}&cid=${C}&path=%2Fsrv%2Fapp&open=here`,
    ]);
  });

  it("a file: Open is Files' Preview of it at its line; Copy keeps :line", async () => {
    core.stat.mockReturnValue(ok('file'));
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    draw('Edit /srv/app/server.js:12 next.');
    await userEvent.click(item(await openMenu('/srv/app/server.js:12'), words.open));
    expect(opened).toEqual([`/files?computer=${handle}&cid=${C}&path=%2Fsrv%2Fapp&select=server.js&open=preview&line=12`]);
    await userEvent.click(item(await openMenu('/srv/app/server.js:12'), words.path));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('/srv/app/server.js:12'));
    vi.unstubAllGlobals();
  });

  it('a right-click opens the same menu, and the path says it can be pressed', async () => {
    core.stat.mockReturnValue(ok('folder'));
    draw('Look in /srv/app please.');
    const b = screen.getByRole('button', { name: '/srv/app' });
    expect(b.closest('[title]')).toHaveAttribute('title', words.hint);
    fireEvent.contextMenu(b);
    expect(names(await screen.findByRole('menu'))).toEqual(FIRST);
  });

  it('a check that cannot answer leaves Copy path only, saying why: no such path, refused, failed, not a file or folder', async () => {
    for (const [answer, key] of [[failed(404), 'missing'], [failed(403), 'refused'], [failed(500), 'failed'], [failed(), 'failed'], [ok('other'), 'other']] as const) {
      core.stat.mockReturnValue(answer);
      draw('See /srv/app/x.sock here.');
      const m = await openMenu('/srv/app/x.sock');
      expect(names(m)).toEqual([words.path]);
      expect(m).toHaveTextContent(fill(strings[`path.why.${key}`], { name: 'atlas' }));
      unmount?.();
      unmount = null;
    }
    expect(opened).toEqual([]);
  });
});

describe('a ~/ path', () => {
  it("is written against the computer's agent home, read in the chat's realm", async () => {
    core.home.mockReturnValue(ok('/home/ada'));
    core.stat.mockReturnValue(ok('file'));
    draw('See ~/.config/app.toml today.');
    const m = await openMenu('~/.config/app.toml');
    expect(core.home).toHaveBeenLastCalledWith({ target: T, realm: 'global' }, { enabled: true });
    expect(core.stat).toHaveBeenLastCalledWith({ target: T, path: '/home/ada/.config/app.toml' }, { enabled: true });
    await userEvent.click(item(m, words.open));
    expect(opened).toEqual([`/files?computer=${handle}&cid=${C}&path=%2Fhome%2Fada%2F.config&select=app.toml&open=preview`]);
  });

  it("a home it can't tell (failed, or none named) leaves Copy path only, and stats nothing", async () => {
    for (const answer of [failed(500), ok(null)]) {
      core.home.mockReturnValue(answer);
      core.stat.mockClear();
      draw('See ~/.bashrc today.');
      const m = await openMenu('~/.bashrc');
      expect(names(m)).toEqual([words.path]);
      expect(m).toHaveTextContent(strings['path.why.home']);
      expect(core.stat.mock.calls.every((c) => (c[1] as { enabled: boolean }).enabled === false)).toBe(true);
      unmount?.();
      unmount = null;
    }
  });
});

describe('a check belongs to one opening of the menu', () => {
  it('an answer from an earlier opening is never shown: reopened, the menu checks again before offering anything', async () => {
    core.stat.mockReturnValue(ok('folder'));
    draw('Look in /srv/app please.');
    let m = await openMenu('/srv/app');
    expect(names(m)).toEqual(FIRST);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    // The path is gone now; the new check has not answered yet.
    core.stat.mockReturnValue(pending);
    m = await openMenu('/srv/app');
    expect(names(m)).toEqual([words.path]);
    expect(m).toHaveTextContent(fill(strings['path.checking'], { name: 'atlas' }));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    core.stat.mockReturnValue(failed(404));
    m = await openMenu('/srv/app');
    await waitFor(() => expect(within(m).getByRole('menuitem')).toHaveTextContent(fill(strings['path.why.missing'], { name: 'atlas' })));
    expect(names(m)).toEqual([words.path]);
  });
});

describe('Copy path pressed while the check still runs', () => {
  it('says Copied until the menu closes, whatever the check answers meanwhile; the next opening has the whole list', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: vi.fn(() => Promise.resolve()) } });
    const list = (rows: { id: string; name: string }[]) => ({ realm: 'global', lives: atlas, runs: atlas, computers: { ...WHOLE, rows }, want: () => undefined, openHub: (p: string) => void opened.push(p) }) as unknown as LinkHostValue;
    const r = render(<LinkHost value={list([{ id: C, name: 'atlas' }])}><Prose text="Look in /srv/app please." marks /></LinkHost>, { wrapper: CoreQueryProvider });
    unmount = r.unmount;
    const m = await openMenu('/srv/app');
    await userEvent.click(item(m, words.path));
    await waitFor(() => expect(names(m)).toHaveLength(1));
    const said = names(m);
    expect(said).not.toEqual([words.path]);
    core.stat.mockReturnValue(ok('folder'));
    r.rerender(<LinkHost value={list([{ id: C, name: 'atlas' }])}><Prose text="Look in /srv/app please." marks /></LinkHost>);
    expect(names(screen.getByRole('menu'))).toEqual(said);
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull(), { timeout: 4000 });
    expect(names(await openMenu('/srv/app'))).toEqual(FIRST);
    vi.unstubAllGlobals();
  });
});

describe('work that runs on another computer than its conversation', () => {
  const cinder: HostComputer = { id: 'c'.repeat(24), project: P, name: 'cinder', server: 'sg2' };
  const talk = (runs: HostComputer | null | undefined) => {
    const r = render(<ChatLinkHost value={{ chat: atlas, ...(runs === undefined ? {} : { runs }), realm: 'global', openHub: (p) => void opened.push(p) }}><Prose text="Look in /srv/app please." marks /></ChatLinkHost>, { wrapper: CoreQueryProvider });
    unmount = r.unmount;
  };
  it('its paths are checked and opened there; not known where: Copy path only, nothing checked; left out: the conversation\'s own', async () => {
    core.stat.mockReturnValue(ok('folder'));
    talk(cinder);
    await userEvent.click(item(await openMenu('/srv/app'), words.open));
    expect(core.stat).toHaveBeenLastCalledWith({ target: { project: { id: P }, container: { id: cinder.id, server_name: 'sg2' } }, path: '/srv/app' }, { enabled: true });
    expect(opened).toEqual([`/files?computer=cinder.cccc&cid=${cinder.id}&path=%2Fsrv%2Fapp`]);
    unmount?.();
    core.stat.mockClear();
    talk(null);
    expect(names(await openMenu('/srv/app'))).toEqual([words.path]);
    expect(core.stat).not.toHaveBeenCalled();
    unmount?.();
    talk(undefined);
    expect(names(await openMenu('/srv/app'))).toEqual(FIRST);
    expect(core.stat).toHaveBeenLastCalledWith({ target: T, path: '/srv/app' }, { enabled: true });
  });
});

describe("the chat's list of computers is a hint", () => {
  it('a list not read yet, read in part, or showing a twin with the same handle still offers Files: the link names the exact computer and Files proves it when it opens', async () => {
    const twin = { rows: [{ id: C, name: 'atlas' }, { id: 'c'.repeat(20) + C.slice(-4), name: 'atlas' }], complete: true, failed: false };
    for (const computers of [null, { rows: [{ id: C, name: 'atlas' }], complete: false, failed: false }, twin]) {
      core.stat.mockReturnValue(ok('folder'));
      draw('Look in /srv/app please.', { computers });
      expect(names(await openMenu('/srv/app'))).toEqual(FIRST);
      unmount?.();
      unmount = null;
    }
  });
  it('a computer the list says is off: Copy path only, saying so, nothing checked; the link says who can open it', async () => {
    core.stat.mockReturnValue(ok('folder'));
    draw('Look in /srv/app please.', { computers: { ...WHOLE, rows: [{ id: C, name: 'atlas', status: 'stopped' }] } });
    const off = await openMenu('/srv/app');
    expect(names(off)).toEqual([words.path]);
    expect(off).toHaveTextContent(fill(words['why.off'], { name: 'atlas' }));
    expect(core.stat).not.toHaveBeenCalled();
    unmount?.();
    // Rows kept from before a failed read: the computer may be on again, so the path is checked.
    draw('Look in /srv/app please.', { computers: { ...WHOLE, failed: true, rows: [{ id: C, name: 'atlas', status: 'stopped' }] } });
    expect(names(await openMenu('/srv/app'))).toEqual(FIRST);
    unmount?.();
    draw('Look in /srv/app please.', { computers: { ...WHOLE, rows: [{ id: C, name: 'atlas', status: 'running', who: 'rules' }] } });
    expect(await openMenu('/srv/app')).toHaveTextContent(words['link.rules']);
  });
});

describe('while the page shows All realms', () => {
  it("a chat of any realm offers Files and the terminal, and reads the home folder in the chat's realm", async () => {
    core.realm = 'all';
    core.home.mockReturnValue(ok('/home/ada'));
    core.stat.mockReturnValue(ok('folder'));
    for (const realm of ['global', 'd'.repeat(24)]) {
      draw('Look in ~/app please.', { realm });
      expect(names(await openMenu('~/app'))).toEqual(FIRST);
      expect(core.home).toHaveBeenLastCalledWith({ target: T, realm }, { enabled: true });
      unmount?.();
      unmount = null;
    }
  });
});

describe('without a computer to check on', () => {
  it('no computer, one with no known server, or a chat in another realm: Copy path only, saying why, nothing read', async () => {
    const cases: [Partial<LinkHostValue>, string, string][] = [
      [{ runs: null }, 'noComputer', 'global'],
      [{ runs: { id: C, project: P, name: 'atlas' } }, 'noComputer', 'global'],
      [{ realm: 'd'.repeat(24) }, 'otherRealm', 'global'],
    ];
    for (const [more, key, realm] of cases) {
      core.realm = realm;
      core.stat.mockClear();
      core.home.mockClear();
      draw('See /srv/app now.', more);
      const m = await openMenu('/srv/app');
      expect(names(m)).toEqual([words.path]);
      expect(m).toHaveTextContent(fill(strings[`path.why.${key}` as 'path.why.home'], { name: 'atlas' }));
      expect([...core.stat.mock.calls, ...core.home.mock.calls]).toEqual([]);
      unmount?.();
      unmount = null;
    }
  });
  it('a chat whose computer is no longer asked for by itself: Check again asks, and the menu stays open', async () => {
    const again = vi.fn();
    draw('See /srv/app now.', { runs: null, again });
    const m = await openMenu('/srv/app');
    expect(names(m)).toEqual([words.path, strings['local.again']]);
    await userEvent.click(within(m).getByRole('menuitem', { name: strings['local.again'] }));
    expect(again).toHaveBeenCalledOnce();
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });
});
