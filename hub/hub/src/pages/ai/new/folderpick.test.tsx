// Vitest: the folder choice of New chat, "Work in a folder" and the folder rules (FolderField): the Hub's folder chooser over the whole
// computer, with the "@" picker's reads (usePathReads: one hook, its fence kept). It opens at home, or at the top where home is not
// known; a folder is chosen from the list or by its typed path, and only with the chooser's button or Enter, never per keystroke. A
// computer that cannot be read leaves the path to type. What is chosen is always an absolute path.
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, userEvent, waitFor, within } from '@app/testing';
import words from '@kit/pick/folder.strings.en.json';
import type * as LinksModule from '../../files/links';
import { folderOfKey } from '../folders/key';
import type { FoldersRead } from './data';
import { FolderField } from './FolderField';
import { typedFolder } from './logic';
import { FolderDialog } from './Options';
import strings from './NewChat.strings.en.json';

/** Each folder the field reads, by absolute path: a listing (the files program's entries). */
let tree: Record<string, unknown[]> = {};
const asked: string[] = [];
vi.mock('../../files/links', async (orig) => ({
  ...(await orig<typeof LinksModule>()),
  useFolder: vi.fn((_c: unknown, path: string) => ({
    data: undefined, dataUpdatedAt: 0, isPending: false, isError: false, isFetching: false, fetchStatus: 'idle',
    refetch: stable(path),
  })),
}));
const fns = new Map<string, () => Promise<unknown>>();
function stable(path: string) {
  if (!fns.has(path)) fns.set(path, () => {
    asked.push(path);
    const r = tree[path];
    return Promise.resolve(r ? { isSuccess: true, data: { entries: r }, dataUpdatedAt: Date.now() } : { isSuccess: false, data: undefined, dataUpdatedAt: 0 });
  });
  return fns.get(path)!;
}
const dirE = (name: string, type = 'dir') => ({ name, dir: true, lossy: false, type });
const fileE = (name: string) => ({ name, dir: false, lossy: false, type: 'file' });

const TARGET = { project: { id: 'p1' }, container: { id: 'c-123456', server_name: 'node-a' } } as unknown as NonNullable<FoldersRead['target']>;
const read = (home: string | null, target: FoldersRead['target'] = TARGET): FoldersRead => ({ folders: [], state: 'ok', retry: null, home, target });

let chosen: Array<string | null> = [];
function Host({ home, target, initial = null }: { home: string | null; target?: FoldersRead['target']; initial?: string | null }) {
  const [v, setV] = useState<string | null>(initial);
  return <FolderField computer="atlas" folders={read(home, target)} value={v} onChange={(x) => { chosen.push(x); setV(x); }} noHome />;
}
const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
const field = () => screen.getByRole('button', { name: new RegExp(`${strings['folder.legend']}$`) });
const box = () => screen.findByRole('combobox', { name: /search, or type a path/i });
const row = (name: string) => screen.findByRole('option', { name });
const rows = () => screen.queryAllByRole('option').map((o) => o.textContent);
/** The chooser's own button: it says the path it would choose. */
const choose = () => screen.getAllByRole('button', { name: new RegExp(`^${words.choose}`) }).at(-1)!;
const places = () => within(screen.getByRole('navigation', { name: words.places }));
const closed = () => waitFor(() => expect(screen.queryByRole('combobox')).toBeNull());
const settle = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 120)); }); };
async function open(home: string | null, o: { target?: FoldersRead['target']; initial?: string | null } = {}) {
  const r = render(<Host home={home} {...o} />);
  await userEvent.click(field());
  return { ...r, input: await box() };
}

beforeEach(() => {
  localStorage.clear();
  tree = {
    '/': [dirE('home'), dirE('srv'), dirE('bin', 'symlink')], '/home': [dirE('ada')], '/srv': [dirE('data')], '/srv/data': [],
    '/home/ada': [dirE('shop'), fileE('notes.md'), dirE('link', 'symlink'), dirE('.config')], '/home/ada/shop': [dirE('api')], '/home/ada/shop/api': [],
  };
  asked.length = 0;
  fns.clear();
  chosen = [];
});
afterEach(cleanup);

describe('the typed folder', () => {
  it('relative under home, absolute as typed; "~", "..", or relative with home unknown name none', () => {
    expect(typedFolder('shop', '/home/ada')).toBe('/home/ada/shop');
    expect(typedFolder('shop/api/', '/home/ada/')).toBe('/home/ada/shop/api');
    expect(typedFolder('/srv/data/', '/home/ada')).toBe('/srv/data');
    expect(typedFolder('/', '/home/ada')).toBe('/');
    expect(typedFolder('/srv/x', null)).toBe('/srv/x');
    expect(typedFolder('shop', null)).toBeNull();
    expect(typedFolder('~/shop', '/home/ada')).toBeNull();
    expect(typedFolder('shop/../..', '/home/ada')).toBeNull();
    expect(typedFolder('', '/home/ada'), 'nothing typed names no folder').toBeNull();
    expect(typedFolder('a\u0007b', '/home/ada')).toBeNull();
  });
});

describe('a folder from the list', () => {
  it('opens at home with home\'s folders (no file, no link, hidden ones last); the one pressed is chosen with the button, by its whole path', async () => {
    await open('/home/ada');
    await row('shop');
    expect(rows()).toEqual(['shop', '.config']);
    await userEvent.click(await row('shop'));
    expect(chosen, 'a press on a row marks it, no more').toEqual([]);
    expect(choose()).toHaveTextContent('/home/ada/shop');
    await userEvent.click(choose());
    await closed();
    expect(chosen).toEqual(['/home/ada/shop']);
    expect(field()).toHaveTextContent('/home/ada/shop');
    // Proven from the top down, each folder read once.
    expect(asked).toEqual(['/', '/home', '/home/ada']);
  });

  it('with nothing pressed the button chooses home itself', async () => {
    await open('/home/ada');
    await row('shop');
    await userEvent.click(choose());
    await closed();
    expect(chosen).toEqual(['/home/ada']);
  });

  it('closed without the button, nothing is chosen', async () => {
    const { input } = await open('/home/ada');
    await userEvent.click(await row('shop'));
    await userEvent.type(input, '{Escape}');
    await closed();
    expect(chosen).toEqual([]);
  });

  it('reaches the whole computer: its disk and the home folder are places, and a folder outside home is chosen by its absolute path', async () => {
    await open('/home/ada');
    await row('shop');
    expect(places().getAllByRole('button').map((b) => b.textContent)).toEqual([words.home, fill(words.disk, { name: 'atlas' })]);
    await userEvent.click(places().getByRole('button', { name: fill(words.disk, { name: 'atlas' }) }));
    await row('srv');
    expect(rows(), 'a link is not offered').toEqual(['home', 'srv']);
    await userEvent.click(await row('srv'));
    await userEvent.click(choose());
    await closed();
    expect(chosen).toEqual(['/srv']);
    expect(asked.some((p) => p.startsWith('/bin'))).toBe(false);
  });

  it('the top of the disk is chosen as "/"', async () => {
    await open('/home/ada');
    await row('shop');
    await userEvent.click(places().getByRole('button', { name: fill(words.disk, { name: 'atlas' }) }));
    await row('srv');
    await userEvent.click(choose());
    await closed();
    expect(chosen).toEqual(['/']);
  });

  it('home not known: it opens at the top of the disk, and no home folder is offered', async () => {
    await open(null);
    await row('home');
    expect(rows()).toEqual(['home', 'srv']);
    expect(screen.queryByRole('button', { name: words.home })).toBeNull();
    await userEvent.click(await row('srv'));
    await userEvent.click(choose());
    await closed();
    expect(chosen).toEqual(['/srv']);
  });
});

describe('a typed path', () => {
  it('words look in the folder shown; an absolute path is listed from the top down, and Enter chooses what it marks', async () => {
    const { input } = await open('/home/ada');
    await row('shop');
    await userEvent.type(input, 'sh');
    expect(rows()).toEqual(['shop']);
    await userEvent.clear(input);
    await userEvent.type(input, '/srv/da');
    await row('data');
    expect(rows()[0]).toBe('data');
    expect(chosen, 'typing chooses nothing').toEqual([]);
    await userEvent.keyboard('{Enter}');
    await closed();
    expect(chosen).toEqual(['/srv/data']);
  });

  it('".." goes up and "~" is home', async () => {
    const { input } = await open('/home/ada');
    await row('shop');
    await userEvent.type(input, '../');
    await row('ada');
    await userEvent.type(input, '~/sh');
    await row('shop');
    await userEvent.keyboard('{Enter}');
    await closed();
    expect(chosen).toEqual(['/home/ada/shop']);
  });

  it('one that is not there is asked for first, said, and can be used all the same (the agent makes it)', async () => {
    const { input } = await open('/home/ada');
    await row('shop');
    await userEvent.type(input, '/srv/new{Enter}');
    expect(await screen.findByText(fill(words['path.unsure'], { path: '/srv/new' }))).toBeInTheDocument();
    expect(chosen).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: words.anyway }));
    await closed();
    expect(chosen).toEqual(['/srv/new']);
  });

  it('a folder behind a link is never read, and can be used by its path', async () => {
    const { input } = await open('/home/ada');
    await row('shop');
    await userEvent.type(input, '/home/ada/link{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: words.anyway }));
    await closed();
    expect(chosen).toEqual(['/home/ada/link']);
    expect(asked.some((p) => p.startsWith('/home/ada/link'))).toBe(false);
  });

  it('a folder below a link is not read either, and can be used', async () => {
    const { input } = await open('/home/ada');
    await row('shop');
    await userEvent.type(input, '/bin/tools{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: words.anyway }));
    await closed();
    expect(chosen).toEqual(['/bin/tools']);
    expect(asked.some((p) => p.startsWith('/bin'))).toBe(false);
  });
});

describe('a computer that cannot be read', () => {
  it('reads nothing, says why under the field, and takes the whole path as typed', async () => {
    const { input } = await open(null, { target: null });
    expect(screen.getByText(fill(strings['folder.pathHelpOff'], { computer: 'atlas' }))).toBeInTheDocument();
    expect(screen.getByText(words.typeOnly)).toBeInTheDocument();
    await userEvent.type(input, '/srv/data');
    expect(chosen).toEqual([]);
    await userEvent.click(choose());
    await closed();
    expect(chosen).toEqual(['/srv/data']);
    expect(asked).toEqual([]);
  });
});

describe('what is chosen stays chosen', () => {
  it('a home folder that changes never moves it, and never chooses by itself', async () => {
    const r = render(<Host home="/home/ada" initial="/home/ada/shop" />);
    expect(field()).toHaveTextContent('/home/ada/shop');
    r.rerender(<Host home="/home/other" initial="/home/ada/shop" />);
    await settle();
    expect(chosen).toEqual([]);
    expect(field()).toHaveTextContent('/home/ada/shop');
  });

  it('a home folder that arrives while a path is being typed chooses nothing and keeps the words', async () => {
    const { rerender, input } = await open(null);
    await row('srv');
    await userEvent.type(input, 'sr');
    rerender(<Host home="/home/ada" />);
    await settle();
    expect(chosen).toEqual([]);
    expect(input).toHaveValue('sr');
  });
});

describe('Work in a folder', () => {
  it('a folder typed under home opens its page; Escape in the chooser does not close the window', async () => {
    const opened: string[] = [];
    render(<FolderDialog isOpen onOpenChange={() => {}} computer="atlas" handle="atlas" realm="aaaaaaaaaaaaaaaaaaaaaaa1" realmName="Work" folders={read('/home/ada')} onOpen={(h) => opened.push(h)} />);
    await userEvent.click(field());
    await userEvent.type(await box(), '{Escape}');
    await closed();
    expect(screen.getByRole('dialog', { name: strings['pickFolder.title'] })).toBeInTheDocument();
    await userEvent.click(field());
    await row('shop');
    await userEvent.type(await box(), 'shop{Enter}');
    await closed();
    await userEvent.click(screen.getByRole('button', { name: strings['pickFolder.open'] }));
    expect(opened).toHaveLength(1);
    expect(folderOfKey(opened[0]!.slice('/ai/f/'.length).split('?')[0]!)).toBe('/home/ada/shop');
  });
});
