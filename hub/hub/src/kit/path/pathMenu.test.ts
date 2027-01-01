// Vitest: the one menu of a file or folder (pathMenu): which entries stand at first sight and under More, where each leads, what
// Copy link says of who can open it, and names with spaces, #, %, umlauts, ~ and a leading dash. An entry with nowhere to go is left out.
import { describe, expect, it, vi } from 'vitest';
import { computerSel } from '@core';
import { menuSections, type PlainAction } from '../overlays/Menu.model';
import { interpolate, makeT } from '../strings';
import { fileAddress, filesHref, filesShows, whoOf } from './links.pure';
import { keptMenu, pathMenu, type BoardFiles, type KeptThing, type KeptWays, type PathThing, type PathWays } from './pathMenu';
import strings from './path.strings.en.json';

const C = 'b'.repeat(23) + 'f';
const atlas = { id: C, project: 'a'.repeat(24), name: 'atlas', server: 'sg1' };
const t = makeT(strings);
const thing = (path: string, more: Partial<PathThing> = {}): PathThing => ({ computer: atlas, path, folder: false, ...more });
const make = (x: PathThing, more: Partial<PathWays> = {}, all = false) => {
  const hub: string[] = [], tabs: string[] = [], onAll = vi.fn();
  const ways: PathWays = { openHub: (h) => void hub.push(h), openTab: (u) => void tabs.push(u), who: 'open', account: true, runs: true, ...more };
  const items = menuSections(pathMenu(x, ways, t, { all, onAll })).flatMap((s) => s.items.map((i) => i.action)) as PlainAction[];
  const get = (id: string) => items.find((i) => i.id === id);
  return { hub, tabs, onAll, items, ids: items.map((i) => i.id), get, press: (id: string) => get(id)!.onAction() };
};
const boardAdd = vi.fn((at: BoardFiles) => `/board?open=${at.open.view}&at=${at.open.path}`);
/** The files program's own address, read inside a test: the domain is set before each one. */
const root = () => fileAddress(atlas, '/x', true, 'page').slice(0, -2);

describe('what stands where', () => {
  it('a file in a chat: at most seven rows at first sight, the rest once More is pressed, More itself gone', () => {
    const ways = { beside: vi.fn(), boardAdd, message: vi.fn() };
    const first = make(thing('/srv/app/server.js'), ways);
    expect(first.ids).toEqual(['open', 'beside', 'board', 'tab', 'link', 'copy', 'more']);
    expect(first.get('more')!.stays).toBe(true);
    first.press('more');
    expect(first.onAll).toHaveBeenCalledOnce();
    expect(make(thing('/srv/app/server.js'), ways, true).ids).toEqual(['open', 'beside', 'board', 'tab', 'link', 'copy', 'download', 'edit', 'here', 'show', 'message', 'who']);
  });
  it('a folder: a .zip, no editor', () => {
    const m = make(thing('/srv/app', { folder: true }), { boardAdd }, true);
    expect(m.ids).toEqual(['open', 'board', 'tab', 'link', 'copy', 'download', 'here', 'show', 'who']);
    expect(m.get('download')!.label).toBe(strings.zip);
  });
  it('outside a chat the words go to the side chat; a session of shared access gets no link, editor or rules', () => {
    const ask = vi.fn();
    make(thing('/srv/a.txt'), { ask }, true).press('ask');
    expect(ask).toHaveBeenCalledWith('About /srv/a.txt: ');
    expect(make(thing('/srv/a.txt'), { ask, account: false }, true).ids).toEqual(['open', 'tab', 'copy', 'download', 'here', 'show', 'ask']);
  });
  it('a session that may not start programs is offered no terminal', () => {
    expect(make(thing('/srv/a.txt'), { account: false, runs: false }, true).ids).toEqual(['open', 'tab', 'copy', 'download', 'show']);
  });
  it('an archive, a program or an office file: no editor, and its folder goes on the Board', () => {
    for (const path of ['/srv/a.zip', '/srv/a.tar.gz', '/srv/a.docx', '/srv/a.mov']) {
      const m = make(thing(path), { boardAdd }, true);
      expect(m.ids).not.toContain('edit');
      m.press('board');
      expect(boardAdd.mock.lastCall![0].open).toEqual({ view: 'folder', path: '/srv' });
      expect(m.get('board')!.label).toBe(strings['board.folder']);
    }
  });
});

describe('where each entry leads', () => {
  it('Open is the preview at the line, beside gets the line, the terminal opens in the folder', () => {
    const beside = vi.fn();
    const m = make(thing('/srv/app/server.js', { line: 12, written: '/srv/app/server.js:12' }), { beside }, true);
    for (const id of ['open', 'beside', 'here', 'show', 'who']) m.press(id);
    const q = m.hub.map((h) => new URL(h, 'https://hub.invalid'));
    expect(q.map((u) => [u.pathname, u.searchParams.get('path'), u.searchParams.get('select'), u.searchParams.get('open'), u.searchParams.get('line')])).toEqual([
      ['/files', '/srv/app', 'server.js', 'preview', '12'], ['/files', '/srv/app', null, 'here', null], ['/files', '/srv/app', 'server.js', null, null], ['/computers', null, null, null, null],
    ]);
    expect([q[3]!.searchParams.get('sel'), q[3]!.searchParams.get('tab')]).toEqual([computerSel(atlas), 'permissions']);
    expect(beside).toHaveBeenCalledWith({ path: '/srv/app/server.js', folder: false, line: 12 });
    expect((m.get('copy') as { copy?: string }).copy).toBe('/srv/app/server.js:12');
  });
  it('the Board gets a text file in the editor, a folder as a folder, a picture, sound or video as itself; a PDF says its folder goes there', () => {
    make(thing('/srv/a.txt'), { boardAdd }).press('board');
    expect(boardAdd.mock.lastCall![0]).toMatchObject({ computer: atlas.id, project: atlas.project, name: 'files', n: '1', open: { view: 'editor', path: '/srv/a.txt' } });
    make(thing('/srv', { folder: true }), { boardAdd }).press('board');
    expect(boardAdd.mock.lastCall![0].open).toEqual({ view: 'folder', path: '/srv' });
    for (const path of ['/srv/a.png', '/srv/a.mp4', '/srv/a.mp3', '/srv/a.wav', '/srv/a.opus']) {
      const own = make(thing(path), { boardAdd });
      own.press('board');
      expect(boardAdd.mock.lastCall![0].open).toEqual({ view: 'page', path });
      expect(own.get('board')!.label).toBe(strings.board);
    }
    const m = make(thing('/srv/a.PDF'), { boardAdd });
    m.press('board');
    expect(boardAdd.mock.lastCall![0].open).toEqual({ view: 'folder', path: '/srv' });
    expect(m.get('board')!.label).toBe(strings['board.folder']);
    expect(make(thing('/srv/a.txt'), { boardAdd: () => '' }).ids).not.toContain('board');
  });
  it('a new tab shows a picture and a web page as themselves, text on the read-only page, and a web page says its scripts are off', () => {
    const url = (p: string) => { const m = make(thing(p)); m.press('tab'); return m.tabs[0]; };
    expect(url('/srv/a.png')).toBe(`${root()}/srv/a.png`);
    expect(url('/srv/index.html')).toBe(`${root()}/srv/index.html`);
    expect(url('/srv/a.ts')).toBe(`${root()}/srv/a.ts?view`);
    expect(make(thing('/srv/index.html')).get('tab')!.description).toBe(strings['tab.noScripts']);
    expect(make(thing('/srv/a.png')).get('tab')!.description).toBeUndefined();
  });
});

describe('Copy link', () => {
  it('says who can open it today, and is off with the reason where there is no address', () => {
    for (const [who, key] of [['open', 'link.open'], ['rules', 'link.rules'], [null, 'link.unknown']] as const) {
      const link = make(thing('/srv/a.ts'), { who }).get('link') as { copy?: string; description?: string };
      expect([link.copy, link.description]).toEqual([`${root()}/srv/a.ts?view`, interpolate(strings[key], { name: atlas.name })]);
    }
    const none = make({ ...thing('/srv/a.ts'), computer: { id: C, project: atlas.project, name: 'atlas' } }).get('link') as { isDisabled?: boolean; disabledReason?: string };
    expect([none.isDisabled, none.disabledReason]).toEqual([true, strings['link.none']]);
  });
  it('a link to the file alone stands above the ordinary one where the computer can make one: never for a folder or a session of shared access', () => {
    const oneFile = vi.fn();
    const m = make(thing('/srv/a.ts'), { oneFile });
    expect(m.ids).toEqual(['open', 'tab', 'one', 'link', 'copy', 'more']);
    m.press('one');
    expect(oneFile).toHaveBeenCalledExactlyOnceWith('/srv/a.ts');
    expect(make(thing('/srv/a.ts')).ids).not.toContain('one');
    expect(make(thing('/srv', { folder: true }), { oneFile }).ids).not.toContain('one');
    expect(make(thing('/srv/a.ts'), { oneFile, account: false }).ids).not.toContain('one');
  });
  it('whoOf: rules of the computer or its project, none, or not known', () => {
    expect(['computer', 'project', 'both', 'none', 'unknown'].map((s) => whoOf({ proxy_permissions_scope: s, has_proxy_permissions: true }))).toEqual(['rules', 'rules', 'rules', 'open', null]);
    expect([whoOf({ has_proxy_permissions: true }), whoOf({ has_proxy_permissions: false }), whoOf({}), whoOf(null)]).toEqual(['rules', 'open', null, null]);
  });
});

describe('a file that has no path yet', () => {
  const kept = (x: Partial<KeptThing> = {}, more: Partial<KeptWays> = {}) => {
    const w = { openHub: vi.fn(), openTab: vi.fn(), download: vi.fn(), put: vi.fn(), putAndCopy: vi.fn(), beside: vi.fn(), tab: vi.fn(), boardAdd, who: 'rules' as const, account: true, runs: true, copied: null, ...(more as object) };
    const list = keptMenu({ name: 'a.txt', computer: atlas, path: null, to: '/srv/from-the-bot/a.txt', ...x }, w, t);
    const items = menuSections(list).flatMap((s) => s.items.map((i) => i.action)) as PlainAction[];
    return { w, list, ids: items.map((i) => i.id), get: (id: string) => items.find((i) => i.id === id)! };
  };
  const first = interpolate(strings['kept.first'], { name: 'atlas' });
  it('has the entries of a path, says that a copy is saved first, and saves it before it copies or opens', () => {
    const m = kept();
    expect(m.ids).toEqual(['beside', 'tab', 'link', 'show', 'board', 'copy', 'download']);
    expect(JSON.stringify(m.list)).toContain(first);
    expect(m.get('link').copy).toBeUndefined();
    m.get('link').onAction();
    const [id, text] = m.w.putAndCopy.mock.lastCall as ['link', (p: string) => string];
    expect([id, text('/srv/from-the-bot/a-2.txt')]).toEqual(['link', `${root()}/srv/from-the-bot/a-2.txt?view`]);
    m.get('show').onAction();
    expect(m.w.openHub).not.toHaveBeenCalled();
    (m.w.put.mock.lastCall as [(p: string) => void])[0]('/srv/from-the-bot/a-2.txt');
    expect(new URL(m.w.openHub.mock.lastCall![0] as string, 'https://hub.invalid').searchParams.get('select')).toBe('a-2.txt');
  });
  it('once saved, copies at once and says nothing of a copy', () => {
    const m = kept({ path: '/srv/from-the-bot/a.txt' });
    expect(m.get('link').copy).toBe(`${root()}/srv/from-the-bot/a.txt?view`);
    expect(JSON.stringify(m.list)).not.toContain(first);
  });
  it('a link to the file alone saves the copy first, then opens its window with the copy\'s path', () => {
    const oneFile = vi.fn(), m = kept({}, { oneFile });
    m.get('one').onAction();
    expect(oneFile).not.toHaveBeenCalled();
    (m.w.put.mock.lastCall as [(p: string) => void])[0]('/srv/from-the-bot/a-2.txt');
    expect(oneFile).toHaveBeenCalledExactlyOnceWith('/srv/from-the-bot/a-2.txt');
    kept({ path: '/srv/from-the-bot/a.txt' }, { oneFile }).get('one').onAction();
    expect(oneFile).toHaveBeenLastCalledWith('/srv/from-the-bot/a.txt');
    expect(kept().ids).not.toContain('one');
  });
  it('asks before an open link, saved or not', () => {
    for (const path of [null, '/srv/from-the-bot/a.txt']) {
      const askLink = vi.fn(), m = kept({ path }, { who: 'open', askLink });
      expect([m.get('link').copy, m.get('link').caution, m.get('link').opens]).toEqual([undefined, true, true]);
      m.get('link').onAction();
      expect([askLink.mock.calls.length, m.w.putAndCopy.mock.calls.length]).toEqual([1, 0]);
    }
  });
  it('where the computer can not take it: the link says why, the bytes still open and download', () => {
    const m = kept({ why: 'atlas is off.' });
    expect(m.ids).toEqual(['beside', 'tab', 'link', 'download']);
    expect([m.get('link').isDisabled, m.get('link').disabledReason]).toEqual([true, 'atlas is off.']);
  });
});

describe('odd names', () => {
  it.each(['/srv/my notes.txt', '/srv/a#b.txt', '/srv/50% off.txt', '/srv/Größe.txt', '/srv/~backup.txt', '/srv/-rf.txt', '/srv/a?b&c=d.txt'])('%s keeps its exact name in every address', (path) => {
    const back = (u: string) => decodeURIComponent(new URL(u).pathname);
    expect(back(fileAddress(atlas, path, false, 'page'))).toBe(path);
    expect(new URL(fileAddress(atlas, path, false, 'page')).search).toBe('?view');
    expect(back(fileAddress(atlas, path, false, 'download'))).toBe('/api/v1/files' + path);
    const q = new URL(filesHref('atlas', '/srv', { select: path.slice(5) }), 'https://hub.invalid').searchParams;
    expect(q.get('select')).toBe(path.slice(5));
  });
  it('a path the Files page cannot show keeps its new tab, link and path, and loses the entries that lead into Files', () => {
    const odd = '/srv/bell\u0007/j.txt';
    expect([filesShows(odd), filesShows('/\\a/j.txt'), filesShows('/srv/50% off/a\\b.txt'), filesShows('/srv/app')]).toEqual([false, false, true, true]);
    expect(make(thing(odd), { beside: vi.fn() }, true).ids).toEqual(['tab', 'link', 'copy', 'download', 'edit', 'who']);
  });
  it('how deep a path lies changes nothing', () => {
    const deep = '/a/b/c/d/e/f/g/h/i/j.txt';
    expect(filesShows(deep)).toBe(true);
    expect(make(thing(deep), { beside: vi.fn() }, true).ids).toEqual(make(thing('/a/j.txt'), { beside: vi.fn() }, true).ids);
  });
});
