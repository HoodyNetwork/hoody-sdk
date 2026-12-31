// Whatever Files opens as a folder, makes or fills leads to its files: a mounted storage, one just mounted, a folder another
// computer shares, a finished extract, download and upload. Only where the files are known to be there: anywhere else stands
// one sentence, and no button.
// drawn: which row has the button, and which folder its press shows in which pane, is only known to the page as it is drawn
import { answers, computerHandle, containersRoute, CoreQueryProvider, fixtureSession, fixtureWorld, queryClient, reply, type FixtureRequest, type FixtureRule } from '@core';
import { act, isOff, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import pickStrings from '@app/PickRealm.strings.en.json';
import { RouterContextProvider } from '@tanstack/react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HeldBand } from '../changes';
import { dropExtractResult, keepExtractResult } from '../data';
import { addDir, addFile, exists, removeItem, resetFiles, seen, uploadFaults } from '../fixtures';
import { FilePlaces } from '../menu';
import page from '../page';
import { fileLink } from '../ro.pure';
import { realpathRoute } from '../routes';
import { CEDAR_ID, incomingWire, listAnswer, shareRules, shareWire } from '../shares/fixtures';
import { shareRoutes } from '../shares/routes';
import { receiverOf, showsFiles } from '../shares/section';
import { storageRules, type StorageFixture, type StorageOpts } from '../storage/fixtures';
import { storageRoutes } from '../storage/routes';
import { mountFound, mountMade, ownLabel, rowTitles, shortPath, type Mount } from '../storage/logic';
import { UploadDialog } from '../Upload';
import { resetUploads } from '../uploadRun';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the realm switch
import { ShellDataProvider } from '@shell/context';
import { ResultBand } from './reach';
import { browseHref, computerWhy, folderAt, mountWhy, paneFor, pathWhy, showsFolder } from './reach.pure';

const ATLAS = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const CEDAR = fixtureWorld.computers.find((c) => c.name === 'cedar')!;
const HANDLE = computerHandle(ATLAS);
const C = { id: ATLAS.id, name: 'atlas', project_id: ATLAS.project_id, server_name: ATLAS.server_name!, status: 'running', rules: 'open' as const };
const ADA = `${fixtureWorld.account.email} on MEGA`;
/** The Storage tab as the page before the places list shows it: the same component stands on the computer's own page. */
const storageTab = `/files?files=old&a=${HANDLE}&tab=storage`;
const LONG = 30_000;

const MEGA = '5e'.repeat(8);
const OPEN = '/hoody/mounts/permanent';
const FIRST = `${OPEN}/ada-example-com-on-mega-9a9ec6c91b241b55`;
const SECOND = `${OPEN}/ada-example-com-on-mega-60a58d626ed4ab50`;
const IDLE = { auto_deliver: true, pending_uploads: { count: 0, bytes: 0 }, uploads: { state: 'idle', dirty: 0, open_handles: 0 } };
type FixtureMount = StorageFixture['mounts'][number];
const mega = (id = MEGA, o: Partial<StorageFixture['backends'][number]> = {}) => ({ id, backend_type: 'mega', server: 'mega:generic', user: fixtureWorld.account.email, connected: true, created_at: '2026-11-26T09:00:00Z', mount_paths: [], ...o });
const folder = (n: string, path: string, o: Partial<FixtureMount> = {}): FixtureMount => ({ id: `mount_${n.repeat(16)}`, backend_id: MEGA, mount_path: path, label: ADA, status: 'active', ...IDLE, ...o });

/** The files program says where a path resolves only when it has it. */
const pathOf = (r: FixtureRequest): string => '/' + (r.path.split('?')[0] ?? '').split('/').slice(5).filter(Boolean).map(decodeURIComponent).join('/');
const resolves: FixtureRule = reply(realpathRoute, (r: FixtureRequest) => (exists(pathOf(r)) ? answers.ok({ path: pathOf(r), real_path: pathOf(r) }) : answers.refused(404, 'NOT_FOUND')));
/** atlas with this storage; what is open is in its tree, each folder with a file of its own. */
const withStorage = (seed: Partial<StorageFixture>, o: StorageOpts = {}): FixtureRule[] => [resolves, ...storageRules({ seed, ...o })];
const mkdirs = (path: string) => { path.split('/').slice(1).reduce((at, name) => { const p = `${at}/${name}`; if (!exists(p)) addDir(p); return p; }, ''); };

beforeEach(() => {
  resetFiles();
  resetUploads();
  [FIRST, SECOND].forEach(mkdirs);
  addFile(`${FIRST}/budget.xlsx`, 48_220);
  addFile(`${SECOND}/passport-scan.pdf`, 1_204_511);
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const op of ['op-1', 'op-2']) dropExtractResult(ATLAS.realm_ids![0]!, ATLAS.id, op);
});

/** Until nothing is being read any more. An answer may lead to the next read: once more until the step after it finds none. */
const quiet = async () => {
  do {
    await waitFor(() => expect(queryClient.isFetching()).toBe(0), { timeout: 5000 });
    await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
  } while (queryClient.isFetching() > 0);
};

type Page = Awaited<ReturnType<typeof renderPage>>;
const search = (r: Page) => r.router.state.location.search as Record<string, string>;
const show = (rules: readonly FixtureRule[], o: { path?: string; state?: string } = {}) => renderPage(page, { state: o.state ?? 'many', path: o.path ?? storageTab, rules });
const rowOf = async (name: string | RegExp) => (await screen.findByText(name)).closest<HTMLElement>('tr, li')!;
const openMenu = async (row: HTMLElement) => { await userEvent.click(within(row).getByRole('button', { name: /actions/i })); return screen.findByRole('menu'); };
const browseIn = (row: HTMLElement) => within(row).queryByRole('button', { name: /^Browse files/ });
const outsideIn = (row: HTMLElement) => within(row).queryByRole('button', { name: /^Open in Hoody Files/ });
const says = (el: HTMLElement, words: string) => el.textContent!.replace(/[\u2066-\u2069]/g, '').includes(words);

describe('a mounted storage opens its files', () => {
  it('by a press on its row, on this computer, in that folder', async () => {
    const r = await show(withStorage({ backends: [mega()], mounts: [folder('9a', FIRST)] }));
    const row = await rowOf(ADA);
    await waitFor(() => expect(browseIn(row)).not.toBeNull());
    await userEvent.click(within(row).getByText(ADA));
    await waitFor(() => expect(search(r)).toMatchObject({ a: HANDLE, acid: ATLAS.id, ap: FIRST }));
    expect(search(r).tab).toBeUndefined();
    expect(await screen.findByText('budget.xlsx')).toBeInTheDocument();
  }, LONG);

  it('by its button, and the other pane keeps its folder', async () => {
    const r = await show(withStorage({ backends: [mega()], mounts: [folder('9a', FIRST)] }), { path: `${storageTab}&b=${HANDLE}&bp=%2Fsrv` });
    const row = await rowOf(ADA);
    await userEvent.click(await within(row).findByRole('button', { name: `Browse files: ${ADA}` }));
    await waitFor(() => expect(search(r)).toMatchObject({ ap: FIRST, b: HANDLE, bp: '/srv' }));
  }, LONG);

  it('and in the computer’s own files program, in a new tab', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    await show(withStorage({ backends: [mega()], mounts: [folder('9a', FIRST)] }));
    const row = await rowOf(ADA);
    await waitFor(() => expect(outsideIn(row)).not.toBeNull());
    await userEvent.click(outsideIn(row)!);
    await waitFor(() => expect(open).toHaveBeenCalled());
    const url = new URL(String(open.mock.calls.at(-1)![0]));
    expect(url.host).toMatch(new RegExp(`^${ATLAS.project_id}-${ATLAS.id}-files-1\\.`));
    expect(url.pathname).toBe(FIRST);
  }, LONG);

  it('which is not offered to a session of shared access: it opens with a sign-in of the computer’s own', async () => {
    await show([fixtureSession({ kind: 'token', caps: ['computers.read'] }), ...withStorage({ backends: [mega()], mounts: [folder('9a', FIRST)] })]);
    const row = await rowOf(ADA);
    await waitFor(() => expect(browseIn(row)).not.toBeNull());
    expect(outsideIn(row)).toBeNull();
  }, LONG);

  it('shows its path once, shortened, and copies it whole', async () => {
    await show(withStorage({ backends: [mega()], mounts: [folder('9a', FIRST)] }));
    const row = await rowOf(ADA);
    expect(says(document.body, FIRST)).toBe(false);
    expect(document.body.textContent!.split(shortPath(FIRST)).length - 1).toBe(1);
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    await userEvent.click(within(await openMenu(row)).getByRole('menuitem', { name: 'Copy path' }));
    await waitFor(() => expect(write).toHaveBeenCalledWith(FIRST));
  }, LONG);

  it('two folders of one storage have two names, and each leads to its own', async () => {
    const r = await show(withStorage({ backends: [mega()], mounts: [folder('60', SECOND, { label: `${ADA} 2` }), folder('9a', FIRST)] }));
    const second = await rowOf(`${ADA} 2`);
    expect(await rowOf(ADA)).not.toBe(second);
    await waitFor(() => expect(browseIn(second)).not.toBeNull());
    await userEvent.click(browseIn(second)!);
    await waitFor(() => expect(search(r).ap).toBe(SECOND));
    expect(await screen.findByText('passport-scan.pdf')).toBeInTheDocument();
  }, LONG);

  it('two connections of one name are told apart, also in the form, and no date is called theirs', async () => {
    const other = '7c'.repeat(8);
    await show(withStorage({ backends: [mega(other, { created_at: '2026-12-02T09:00:00Z' }), mega()], mounts: [] }));
    const one = `${ADA} (ID ends in ${MEGA.slice(-6)})`;
    const row = await rowOf(one);
    const twin = await rowOf(`${ADA} (ID ends in ${other.slice(-6)})`);
    expect(twin).not.toBe(row);
    for (const x of [row, twin]) expect(x.textContent).not.toMatch(/connected|connection|Nov|Dec/i);
    await userEvent.click(within(row).getByRole('button', { name: /^Open as folder/ }));
    expect(says(await screen.findByRole('dialog'), one)).toBe(true);
  }, LONG);
});

describe('where its files can’t be opened stands why, and no button', () => {
  const S3 = 'a3'.repeat(8);
  const deep = `/srv/${'x/'.repeat(12)}end`;
  it.each<[string, Partial<StorageFixture>, string]>([
    ['its folder is opening', { backends: [mega()], mounts: [folder('9a', FIRST, { status: 'mounting' })] }, 'The folder is still opening.'],
    ['its folder failed', { backends: [mega()], mounts: [folder('9a', FIRST, { status: 'error' })] }, 'This folder isn\'t working.'],
    ['its folder is closing', { backends: [mega()], mounts: [folder('9a', FIRST, { status: 'unmounting' })] }, 'The folder is closing.'],
    ['its folder is closed', { backends: [mega()], mounts: [folder('9a', FIRST, { status: 'unmounted' })] }, 'The folder is closed.'],
    ['its state is one the Hub doesn’t know', { backends: [mega()], mounts: [folder('9a', FIRST, { status: 'mounted' })] }, 'The computer didn\'t say whether this folder is open.'],
    ['its state is missing', { backends: [mega()], mounts: [folder('9a', FIRST, { status: undefined as unknown as string })] }, 'The computer didn\'t say whether this folder is open.'],
    ['it is found by a bucket’s name', { backends: [mega(S3, { backend_type: 's3', user: 'AKIA' })], mounts: [folder('9a', FIRST, { backend_id: S3 })] }, 'a bucket\'s name, which the Hub doesn\'t know.'],
    ['its storage isn’t listed', { backends: [], mounts: [folder('9a', FIRST, { backend_id: S3 })] }, 'Its storage isn\'t listed'],
    ['it has an empty path', { backends: [mega()], mounts: [folder('9a', '')] }, 'The computer gave no path for this folder that the Hub can go to.'],
    ['its path is no whole one', { backends: [mega()], mounts: [folder('9a', 'srv/media')] }, 'The computer gave no path for this folder that the Hub can go to.'],
    ['the Hub can’t send its name', { backends: [mega()], mounts: [folder('9a', '/srv/odd%dir')] }, 'This folder\'s name has characters the Hub can\'t send yet.'],
    ['the files program reads its name as a command', { backends: [mega()], mounts: [folder('9a', '/stat/media')] }, 'the files program reads its name as a command.'],
    ['it lies too deep', { backends: [mega()], mounts: [folder('9a', deep)] }, 'levels deep can\'t be opened here yet.'],
    ['the files program has no such path', { backends: [mega()], mounts: [folder('9a', '/elsewhere/media')] }, 'The computer\'s files program doesn\'t have this folder at its path.'],
  ])('%s', async (_, seed, why) => {
    const r = await show(withStorage(seed));
    // The one row there is.
    const row = await waitFor(() => {
      const rows = document.querySelectorAll<HTMLElement>('#storage [data-row-id]');
      expect(rows).toHaveLength(1);
      return rows[0]!;
    });
    await waitFor(() => expect(says(row, why)).toBe(true));
    expect(browseIn(row)).toBeNull();
    expect(outsideIn(row)).toBeNull();
    expect(within(await openMenu(row)).queryByRole('menuitem', { name: /Browse files/ })).toBeNull();
    expect(search(r).tab).toBe('storage');
  }, LONG);

  it('the program serves another folder as its top one: the same path there is another place', async () => {
    const shifted = reply(realpathRoute, (r: FixtureRequest) => answers.ok({ path: pathOf(r), real_path: `/srv${pathOf(r)}` }));
    await show([shifted, ...withStorage({ backends: [mega()], mounts: [folder('9a', FIRST)] })]);
    const row = await rowOf(ADA);
    await waitFor(() => expect(says(row, 'doesn\'t have this folder at its path')).toBe(true));
    expect(browseIn(row)).toBeNull();
  }, LONG);

  it('a list that can’t be read again proves nothing any more', async () => {
    let broken = false;
    const r = await show(withStorage({ backends: [mega()], mounts: [folder('9a', FIRST)] }, { lists: () => (broken ? 'fail' : 'ok') }));
    await rowOf(ADA);
    const row = () => screen.getByText(ADA).closest<HTMLElement>('tr, li')!;
    await waitFor(() => expect(browseIn(row())).not.toBeNull());
    broken = true;
    await act(async () => { await r.queryClient.refetchQueries({ predicate: (q) => q.queryKey.includes('mounts') }); });
    await waitFor(() => expect(browseIn(row())).toBeNull());
    expect(says(row(), 'The list of folders couldn\'t be read again')).toBe(true);
  }, LONG);

  it('a folder only its storage tells of shows its path, to copy whole', async () => {
    const told = reply(storageRoutes.backends, answers.ok({ backends: [mega(MEGA, { mount_paths: [FIRST] })], count: 1 }));
    await show([told, ...withStorage({ backends: [mega()], mounts: [] })]);
    const row = await rowOf(ADA);
    await waitFor(() => expect(says(row, 'The computer\'s list of folders doesn\'t have this one.')).toBe(true));
    expect(browseIn(row)).toBeNull();
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    await userEvent.click(within(await openMenu(row)).getByRole('menuitem', { name: 'Copy path' }));
    await waitFor(() => expect(write).toHaveBeenCalledWith(FIRST));
  }, LONG);
});

describe('after mounting', () => {
  const openIt = async (row: HTMLElement) => {
    await userEvent.click(within(await openMenu(row)).getByRole('menuitem', { name: /^Open as folder/ }));
    const drawer = await screen.findByRole('dialog');
    await userEvent.click(within(drawer).getByRole('button', { name: 'Open as folder' }));
    return drawer;
  };
  /** The new folder is in the computer's tree, with a file that is only there. */
  const made: string[] = [];
  const onSend = (r: FixtureRequest) => {
    const path = `/mnt/hoody/${String((r.body as { mount_path?: string } | undefined)?.mount_path ?? '')}`;
    if (r.method !== 'POST') return;
    made.push(path);
    mkdirs(path);
    addFile(`${path}/only-here.txt`, 3);
  };
  beforeEach(() => { made.length = 0; });

  it('the message is about that very folder: it leads to it, and ends when the folder is closed', async () => {
    const r = await show(withStorage({ backends: [mega()], mounts: [folder('9a', FIRST)] }, { onSend }));
    await openIt(await rowOf(ADA));
    const said = await screen.findByText(/is open as a folder/);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(says(said, `${ADA} 2 is open as a folder.`)).toBe(true);
    const row = await waitFor(() => {
      const found = [...document.querySelectorAll<HTMLElement>('#storage [data-row-id]')].find((x) => says(x, `${ADA} 2`));
      expect(found).toBeDefined();
      return found!;
    });
    // Closed from its row: the message goes with it, and nothing of its list is kept.
    await userEvent.click(within(await openMenu(row)).getByRole('menuitem', { name: /^Close folder/ }));
    const ask = await screen.findByRole('alertdialog');
    await userEvent.click(within(ask).getAllByRole('button').at(-1)!);
    await waitFor(() => expect(screen.queryByText(/is open as a folder/)).toBeNull());
    expect(search(r).tab).toBe('storage');
  }, LONG);

  it('its button opens it', async () => {
    const r = await show(withStorage({ backends: [mega()], mounts: [folder('9a', FIRST)] }, { onSend }));
    await openIt(await rowOf(ADA));
    const band = (await screen.findByText(/is open as a folder/)).closest<HTMLElement>('[role="status"]')!;
    await userEvent.click(await within(band).findByRole('button', { name: /^Browse files/ }));
    await waitFor(() => expect(search(r).ap).toBe(made[0]));
    expect(await screen.findByText('only-here.txt')).toBeInTheDocument();
  }, LONG);

  it('a lost answer that a fresh list proves closes the form, and says the same', async () => {
    await show(withStorage({ backends: [mega()], mounts: [folder('9a', FIRST)] }, { onSend, appliedThenLost: true }));
    const drawer = await openIt(await rowOf(ADA));
    await userEvent.click(await within(drawer).findByRole('button', { name: /^Check again/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 5000 });
    expect(says(await screen.findByText(/is open as a folder/), `${ADA} 2 is open as a folder.`)).toBe(true);
  }, LONG);

  it.each<[string, (ms: FixtureMount[]) => FixtureMount[]]>([
    ['is gone from the list', (ms) => ms.filter((m) => m.label !== `${ADA} 2`)],
    ['is closed', (ms) => ms.map((m) => (m.label === `${ADA} 2` ? { ...m, status: 'unmounted' } : m))],
    ['failed', (ms) => ms.map((m) => (m.label === `${ADA} 2` ? { ...m, status: 'error' } : m))],
  ])('once a read says the folder %s, the message is over for good', async (_, change) => {
    let elsewhere = false;
    let before: FixtureMount[] | null = null;
    const r = await show(withStorage({ backends: [mega()], mounts: [folder('9a', FIRST)] }, {
      onSend,
      meanwhile: (st) => {
        if (elsewhere && !before) { before = st.mounts; st.mounts = change(st.mounts); }
        if (!elsewhere && before) { st.mounts = before; before = null; }
      },
    }));
    await openIt(await rowOf(ADA));
    await screen.findByText(/is open as a folder/);
    const readAgain = () => act(async () => { await r.queryClient.refetchQueries({ predicate: (q) => q.queryKey.includes('mounts') }); });
    elsewhere = true;
    await readAgain();
    await waitFor(() => expect(screen.queryByText(/is open as a folder/)).toBeNull());
    // Every message drawn from now on, however short it shows.
    const drawn: string[] = [];
    const watch = new MutationObserver(() => { const m = /is (open|opening) as a folder/.exec(document.body.textContent ?? ''); if (m) drawn.push(m[0]); });
    watch.observe(document.body, { childList: true, subtree: true, characterData: true });
    await readAgain();
    await readAgain();
    // Also when a later read has it open again: that is not what the person did here.
    elsewhere = false;
    await readAgain();
    await screen.findByText(`${ADA} 2`);
    await quiet();
    watch.disconnect();
    expect(drawn).toEqual([]);
  }, LONG);

  it('while it is being opened its name can’t be changed, and a refusal leaves the name as typed', async () => {
    const refused = reply(storageRoutes.mount, () => ({ ...answers.refused(409, 'MOUNT_EXISTS'), delayMs: 700 }));
    await show([refused, ...withStorage({ backends: [mega()], mounts: [folder('9a', FIRST)] })]);
    await userEvent.click(within(await openMenu(await rowOf(ADA))).getByRole('menuitem', { name: /^Open as folder/ }));
    const drawer = await screen.findByRole('dialog');
    const name = () => within(drawer).getByRole<HTMLInputElement>('textbox');
    await userEvent.clear(name());
    await userEvent.type(name(), 'Holiday');
    await userEvent.click(within(drawer).getByRole('button', { name: 'Open as folder' }));
    await waitFor(() => expect(name().disabled || name().readOnly).toBe(true));
    await userEvent.type(name(), ' pictures');
    expect(name()).toHaveValue('Holiday');
    await waitFor(() => expect(name().disabled || name().readOnly).toBe(false), { timeout: 5000 });
    expect(name()).toHaveValue('Holiday');
    await userEvent.type(name(), ' 2');
    expect(name()).toHaveValue('Holiday 2');
  }, LONG);

  it('the answer names the folder; without one, only a list with just one it can be', () => {
    const id = `mount_${'9a'.repeat(16)}`;
    expect(mountMade({ data: folder('9a', FIRST) })).toEqual({ id, path: FIRST });
    expect(mountMade({ data: {} })).toBeNull();
    expect(mountMade(null)).toBeNull();
    const m = (n: string, path: string, status = 'active') => ({ id: `mount_${n.repeat(16)}`, backend: MEGA, path, label: '', status }) as unknown as Mount;
    const leaf = FIRST.split('/').at(-1)!;
    expect(mountFound([m('9a', FIRST), m('60', SECOND)], { backend: MEGA, leaf })).toEqual({ id, path: FIRST });
    expect(mountFound([m('9a', FIRST), m('60', `/other/${leaf}`)], { backend: MEGA, leaf })).toBeNull();
    expect(mountFound([m('9a', FIRST, 'mounting')], { backend: MEGA, leaf })).toBeNull();
    expect(mountFound([m('9a', FIRST)], { backend: MEGA, leaf: '' })).toBeNull();
  });
});

/** The files program can't answer for these paths while they are in `out`; `asked`: every path it was asked for. */
const checks = () => {
  const out = new Set<string>();
  const asked: string[] = [];
  const rule = reply(realpathRoute, (r: FixtureRequest) => {
    const p = pathOf(r);
    asked.push(p);
    return out.has(p) ? answers.refused(500, 'BROKEN') : answers.ok({ path: p, real_path: p });
  });
  return { out, asked, rule };
};

describe('a folder that couldn’t be checked', () => {
  const UNSURE = 'The Hub couldn\'t check whether this folder opens.';
  const seed = { backends: [mega()], mounts: [folder('60', SECOND, { label: `${ADA} 2` }), folder('9a', FIRST)] };

  it('is checked again by its "Check again", and no other folder is', async () => {
    const { out, asked, rule } = checks();
    out.add(FIRST);
    await show([rule, ...withStorage(seed)]);
    const row = () => screen.getByText(ADA).closest<HTMLElement>('tr, li')!;
    await screen.findByText(ADA);
    await waitFor(() => expect(says(row(), UNSURE)).toBe(true));
    // Still down: it says so again, and the press is there again.
    asked.length = 0;
    await userEvent.click(within(row()).getByRole('button', { name: /^Check again/ }));
    await waitFor(() => expect(asked).toEqual([FIRST]));
    await waitFor(() => expect(says(row(), UNSURE)).toBe(true));
    await quiet();
    expect(asked).toEqual([FIRST]);
    out.clear();
    await userEvent.click(within(row()).getByRole('button', { name: /^Check again/ }));
    await waitFor(() => expect(browseIn(row())).not.toBeNull());
    expect(says(row(), UNSURE)).toBe(false);
    expect(within(row()).queryByRole('button', { name: /^Check again/ })).toBeNull();
    expect(asked).toEqual([FIRST, FIRST]);
  }, LONG);

  it('is checked again with each refresh of the list a person asks for, and by nothing else', async () => {
    const { out, asked, rule } = checks();
    out.add(FIRST);
    let broken = false;
    const r = await show([rule, ...withStorage(seed, { lists: () => (broken ? 'fail' : 'ok') })]);
    const row = () => screen.getByText(ADA).closest<HTMLElement>('tr, li')!;
    await screen.findByText(ADA);
    await waitFor(() => expect(says(row(), UNSURE)).toBe(true));
    out.clear();
    asked.length = 0;
    // The page's own read of the list, as every half minute: nothing is sent again by itself.
    const byItself = () => act(async () => { await r.queryClient.refetchQueries({ predicate: (q) => q.queryKey.includes('mounts') }); });
    await byItself();
    await quiet();
    expect(asked).toEqual([]);
    broken = true;
    await byItself();
    await waitFor(() => expect(says(row(), 'The list of folders couldn\'t be read again')).toBe(true));
    broken = false;
    await userEvent.click((await screen.findAllByRole('button', { name: /^(Check again|Try again|Retry)/ }))[0]!);
    await waitFor(() => expect(browseIn(row())).not.toBeNull());
    expect(asked).toEqual([FIRST]);
  }, LONG);
});

describe('a folder another computer shares', () => {
  const HERE = '/hoody/shares/site-5b6c7d8e';
  const share = (o: Record<string, unknown> = {}) => shareWire({ id: 'sh_0201', source_computer_id: CEDAR_ID, source_path: '/srv/site', mount_path: HERE, target_computer_id: ATLAS.id, ...o });
  const computers = (o: Partial<Record<'atlas' | 'cedar', string>> = {}) => reply(containersRoute, answers.ok({ data: { computers: fixtureWorld.computers.map((c) => ({ ...c, status: c.name === 'cedar' ? (o.cedar ?? 'running') : c.name === 'atlas' ? (o.atlas ?? c.status) : c.status, has_proxy_permissions: false, proxy_permissions_scope: 'none' })) } }));
  const received = async () => (await screen.findByText('/srv/site')).closest<HTMLElement>('li')!;
  beforeEach(() => { mkdirs(HERE); addFile(`${HERE}/index.html`, 640); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('that works opens where it appears on this computer, both ways', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const r = await show([computers(), resolves, ...shareRules({ shares: [share()] })]);
    const row = await received();
    await waitFor(() => expect(browseIn(row)).not.toBeNull());
    expect(outsideIn(row)).toBeNull();
    const menu = within(await openMenu(row));
    // The press on the share opens it, so the menu does not offer that again.
    expect(menu.queryByRole('menuitem', { name: /^(Browse files|Open folder)/ })).toBeNull();
    await userEvent.click(menu.getByRole('menuitem', { name: /^Open in Hoody Files/ }));
    await waitFor(() => expect(open).toHaveBeenCalled());
    expect(new URL(String(open.mock.calls.at(-1)![0])).pathname).toBe(HERE);
    await userEvent.click(browseIn(row)!);
    await waitFor(() => expect(search(r)).toMatchObject({ a: HANDLE, acid: ATLAS.id, ap: HERE }));
    expect(await screen.findByText('index.html')).toBeInTheDocument();
  }, LONG);

  it('on a phone shows Browse files, with Stop sharing in the menu', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: /width|coarse/.test(q), media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }));
    const r = await show([computers(), resolves, ...shareRules({ shares: [share()] })]);
    const row = await received();
    await waitFor(() => expect(browseIn(row)).not.toBeNull());
    // The folder itself is the press, first in the row and only once.
    const names = within(row).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '');
    expect(names[0]).toBe('Browse files: /srv/site');
    expect(names.filter((n) => n.startsWith('Browse files'))).toHaveLength(1);
    const menu = within(await openMenu(row));
    expect(menu.getByRole('menuitem', { name: /^Stop sharing/ })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(browseIn(row)!);
    await waitFor(() => expect(search(r)).toMatchObject({ a: HANDLE, ap: HERE }));
  }, LONG);

  it('and couldn’t be checked is checked again by its "Check again"', async () => {
    const { out, asked, rule } = checks();
    out.add(HERE);
    await show([computers(), rule, ...shareRules({ shares: [share()] })]);
    await received();
    const row = () => screen.getByText('/srv/site').closest<HTMLElement>('li')!;
    await waitFor(() => expect(says(row(), 'The Hub couldn\'t check whether this folder opens.')).toBe(true));
    out.clear();
    asked.length = 0;
    await userEvent.click(within(row()).getByRole('button', { name: /^Check again/ }));
    await waitFor(() => expect(browseIn(row())).not.toBeNull());
    await quiet();
    expect(asked).toEqual([HERE]);
  }, LONG);

  it('copies the path it has here, and says whose that is', async () => {
    await show([computers(), resolves, ...shareRules({ shares: [share()] })]);
    const row = await received();
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    await userEvent.click(within(await openMenu(row)).getByRole('menuitem', { name: /^Copy where it appears on .*atlas/ }));
    await waitFor(() => expect(write).toHaveBeenCalledWith(HERE));
  }, LONG);

  it.each<[string, () => readonly FixtureRule[], RegExp]>([
    ['the one that gives it is stopped', () => [computers({ cedar: 'stopped' }), resolves, ...shareRules({ shares: [share()] })], /cedar\W* is stopped/],
    ['it is shared with a whole project, and this computer is stopped', () => [computers({ atlas: 'stopped' }), resolves, reply(shareRoutes.incoming, answers.ok(listAnswer(incomingWire(share({ target_type: 'project', target_computer_id: null, target_project_id: ATLAS.project_id })))))], /atlas\W* isn't running/],
    ['an older version made it', () => [computers(), resolves, ...shareRules({ shares: [share({ mount_path: '/home/ada/old' })] })], /made by an older version/],
    ['the server didn’t say where it appears', () => [computers(), resolves, ...shareRules({ shares: [share({ mount_path: undefined })] })], /didn't say where it appears/],
    ['the files program doesn’t have it yet', () => { removeItem(HERE); return [computers(), resolves, ...shareRules({ shares: [share()] })]; }, /doesn't have this folder at its path/],
  ])('has no button where %s, and says so', async (_, rules, why) => {
    await show(rules());
    const row = await received();
    await waitFor(() => expect(row.textContent!.replace(/[\u2066-\u2069]/g, '')).toMatch(why));
    expect(browseIn(row)).toBeNull();
    expect(outsideIn(row)).toBeNull();
  }, LONG);

  it('is on the computer it names, or on the one shown for its whole project, and on no other', () => {
    const here = { id: 'h', project_id: 'p' }, other = { id: 'o', project_id: 'p' };
    const one = { targetType: 'computer' as const, targetComputerId: 'o', targetProjectId: null };
    const all = { targetType: 'project' as const, targetComputerId: null, targetProjectId: 'p' };
    expect(receiverOf(one, other, here)).toBe(other);
    expect(receiverOf(one, undefined, here)).toBeUndefined();
    expect(receiverOf(all, undefined, here)).toBe(here);
    expect(receiverOf({ ...all, targetProjectId: 'q' }, undefined, here)).toBeUndefined();
    const kinds = ['sending', 'unsure', 'expired', 'legacy', 'unreadable', 'failed', 'off', 'waiting', 'pausedRw', 'interrupted', 'ownerDown', 'sourceStopped', 'targetStopped', 'unclear', 'on'] as const;
    expect(kinds.filter((kind) => showsFiles({ kind }))).toEqual(['pausedRw', 'on']);
  });
});

describe('what Files itself makes', () => {
  const menuOn = async (name: string, item: string | RegExp) => {
    const row = (await screen.findByText(name)).closest<HTMLElement>('tr')!;
    await userEvent.click(within(row).getByRole('button', { name: /actions/i }));
    await userEvent.click(await screen.findByRole('menuitem', { name: item }));
  };

  it('an extract leads into the folder it made', async () => {
    const r = await renderPage(page, { state: 'archive', path: `/files?a=${HANDLE}&ap=%2Fhome%2Fada` });
    await menuOn('site.zip', /^Extract here/);
    const dialog = await screen.findByRole('dialog');
    const go = within(dialog).getByRole('button', { name: 'Extract' });
    await waitFor(() => expect(isOff(go)).toBe(false));
    await userEvent.click(go);
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Browse files' }));
    await waitFor(() => expect(search(r).ap).toBe('/home/ada/site'));
    expect(screen.queryByRole('dialog')).toBeNull();
  }, LONG);

  it('a result kept on the page opens in the pane it stands in, not in the other one', async () => {
    const r = await show([], { path: `/files?a=${computerHandle(CEDAR)}&ap=%2Fsrv&b=${HANDLE}&bp=%2Fhome&panes=two` });
    const right = within(await screen.findByRole('region', { name: 'Right pane' }));
    await right.findByText('ada');
    act(() => { keepExtractResult(ATLAS.realm_ids![0]!, ATLAS.id, 'op-1', { tone: 'ok', words: 'Extracted 3 files.', dest: '/srv/app' }); });
    const band = (await right.findByText('Extracted 3 files.')).closest<HTMLElement>('[role="status"]')!;
    await userEvent.click(within(band).getByRole('button', { name: /^Browse files/ }));
    await waitFor(() => expect(search(r)).toMatchObject({ a: computerHandle(CEDAR), ap: '/srv', b: HANDLE, bp: '/srv/app' }));
    expect(within(band).queryByRole('button', { name: /^Browse files/ })).toBeNull();
  }, LONG);

  it('the band of held changes needs no page address while nothing in it leads anywhere', async () => {
    await show([], { path: `/files?a=${HANDLE}&ap=%2Fhome&tab=pc` });
    keepExtractResult(ATLAS.realm_ids![0]!, ATLAS.id, 'op-2', { tone: 'warn', words: 'Nothing was extracted.' });
    // Drawn on its own, as the tests of the held changes draw it: no router above it.
    const own = render(<CoreQueryProvider><HeldBand c={C} /></CoreQueryProvider>);
    expect(await within(own.container).findByText('Nothing was extracted.')).toBeInTheDocument();
  }, LONG);

  it('a download from a link that ended leads to its folder, while its computer can be looked at', async () => {
    let away = false;
    const without = reply(containersRoute, () => answers.ok({ data: { computers: fixtureWorld.computers.filter((c) => c.id !== ATLAS.id).map((c) => ({ ...c, has_proxy_permissions: false, proxy_permissions_scope: 'none' })) } }), { when: () => away });
    const setRealm = vi.fn();
    const r = await renderPage(page, { state: 'many', path: `/files?a=${HANDLE}&ap=%2Ftmp`, rules: [without], realm: ATLAS.realm_ids![0]!, shell: { realms: [], realmId: ATLAS.realm_ids![0]!, computers: [], setRealm } });
    await userEvent.click(await screen.findByRole('button', { name: 'More' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /^Download from link/ }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Link' }), 'https://downloads.example/big.iso');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Download' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 5_000 }).catch(() => userEvent.keyboard('{Escape}'));
    await act(async () => { r.router.history.push(`/files?a=${HANDLE}&ap=%2Fhome&tab=transfers`); await r.router.load(); });
    const row = () => screen.getByText(/big\.iso/).closest<HTMLElement>('tr, li')!;
    await waitFor(() => expect(browseIn(row())).not.toBeNull(), { timeout: 8_000 });
    away = true;
    await act(async () => { await r.queryClient.refetchQueries(); });
    await waitFor(() => expect(says(row(), 'atlas isn\'t in the realm shown now.')).toBe(true));
    expect(browseIn(row())).toBeNull();
    // The page keeps its name while the address names a computer of another realm.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Transfers');
    // So does the mark in the menu; a folder of that computer marks nothing.
    const marks = (search: Record<string, string>) => render(<CoreQueryProvider><RouterContextProvider router={r.router}><FilePlaces search={search} draw={(places) => <ul aria-label="menu">{places.map((p) => <li key={p.key} aria-current={p.current}>{p.name}</li>)}</ul>} /></RouterContextProvider></CoreQueryProvider>);
    const marked = (el: HTMLElement) => [...el.querySelectorAll('[aria-current="true"]')].map((x) => x.textContent);
    const menu = marks({ a: HANDLE, tab: 'transfers' });
    await waitFor(() => expect(marked(menu.container)).toEqual(['Transfers']));
    menu.unmount();
    const folderMenu = marks({ a: HANDLE, ap: '/home' });
    expect(await within(folderMenu.container).findByText('Transfers')).toBeInTheDocument();
    expect(marked(folderMenu.container)).toEqual([]);
    folderMenu.unmount();
    // The band of a finished upload or extract says the same, with the same way out in place of Browse files.
    const inBand = vi.fn();
    const band = render(<CoreQueryProvider><RouterContextProvider router={r.router}><ShellDataProvider value={{ realms: [], realmId: 'r1', computers: [], setRealm: inBand }}><ResultBand computer={C} path="/tmp" tone="ok" words="1 file uploaded." onDismiss={() => {}} /></ShellDataProvider></RouterContextProvider></CoreQueryProvider>);
    await waitFor(() => expect(says(band.container, '1 file uploaded. atlas isn\'t in the realm shown now.')).toBe(true));
    expect(browseIn(band.container)).toBeNull();
    await userEvent.click(within(band.container).getByRole('button', { name: pickStrings.all }));
    expect(inBand).toHaveBeenCalledExactlyOnceWith('all');
    band.unmount();
    // The way out stands beside the reason: one press shows all realms, and with them this computer.
    await userEvent.click(within(row()).getByRole('button', { name: pickStrings.all }));
    expect(setRealm).toHaveBeenCalledExactlyOnceWith('all');
    away = false;
    await act(async () => { await r.queryClient.refetchQueries(); });
    await waitFor(() => expect(browseIn(row())).not.toBeNull());
    expect(within(row()).queryByRole('button', { name: pickStrings.all })).toBeNull();
    await userEvent.click(browseIn(row())!);
    await waitFor(() => expect(search(r)).toMatchObject({ ap: '/tmp', asel: 'big.iso' }));
    expect(search(r).tab).toBeUndefined();
  }, 40_000);
});

/** An answer the test gives itself: what must happen before it has happened, on a slow computer too. */
const ownAnswer = () => {
  let tell = (): void => {};
  const until = new Promise<void>((done) => { tell = done; });
  return { until, tell: () => act(async () => { tell(); await until; }) };
};

describe('an upload', () => {
  /** Sends files to /tmp from a page that shows /home, as a drop on a folder's row does. */
  const send = async (names: readonly string[], onOpenFolder?: () => void) => {
    const r = await show([], { path: `/files?a=${HANDLE}&ap=%2Fhome` });
    await screen.findByText('ada');
    const own = render(<RouterContextProvider router={r.router}><CoreQueryProvider><UploadDialog c={C} folder="/tmp" files={names.map((n) => new File(['x'], n))} onOpenFolder={onOpenFolder} onClose={() => own.unmount()} /></CoreQueryProvider></RouterContextProvider>);
    const dialog = await screen.findByRole('dialog');
    const go = within(dialog).getByRole('button', { name: /^Upload/ });
    await waitFor(() => expect(isOff(go)).toBe(false));
    await userEvent.click(go);
    return { r, own };
  };

  it('into a folder that is not the one shown leads there', async () => {
    const opened = vi.fn();
    await send(['one.txt'], opened);
    await screen.findByText(/1 file uploaded/, {}, { timeout: 8_000 });
    await userEvent.click(screen.getByRole('button', { name: 'Browse files' }));
    expect(opened).toHaveBeenCalledTimes(1);
    // Read in the dialog: the page does not say it again.
    expect(screen.queryByText(/file uploaded/)).toBeNull();
  }, LONG);

  it('into the folder shown has nowhere to lead', async () => {
    await send(['one.txt']);
    await screen.findByText(/1 file uploaded/, {}, { timeout: 8_000 });
    expect(screen.queryByRole('button', { name: 'Browse files' })).toBeNull();
  }, LONG);

  it('that ended after its dialog closed is said on the page, with its folder and its count', async () => {
    const two = ownAnswer();
    uploadFaults.push({ match: 'two.txt', mode: 'slow', until: two.until }, { match: 'three.txt', mode: 'refused' });
    const { r } = await send(['one.txt', 'two.txt', 'three.txt']);
    await screen.findByText(/^Uploading:/);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 5_000 });
    await two.tell();
    const band = (await screen.findByText(/files uploaded\./, {}, { timeout: 8_000 })).closest<HTMLElement>('[role="status"]')!;
    expect(says(band, 'Upload to /tmp: 2 files uploaded.')).toBe(true);
    await userEvent.click(within(band).getByRole('button', { name: /^Browse files/ }));
    await waitFor(() => expect(search(r).ap).toBe('/tmp'));
    // There now: the message stays until it is dismissed, without a way to where the person is.
    const still = (await screen.findByText(/2 files uploaded\./)).closest<HTMLElement>('[role="status"]')!;
    expect(within(still).queryByRole('button', { name: /^Browse files/ })).toBeNull();
    await userEvent.click(within(still).getByRole('button', { name: /dismiss|close/i }));
    expect(screen.queryByText(/2 files uploaded\./)).toBeNull();
    expect(seen.length).toBeGreaterThan(0);
  }, LONG);
});

describe('Transfers keeps a computer until its result was read', () => {
  const ELSEWHERE = `/files?a=${computerHandle(CEDAR)}&ap=%2Fsrv`;
  const goTo = (r: Page, href: string) => act(async () => { r.router.history.push(href); await r.router.load(); });
  const close = (band: HTMLElement) => userEvent.click(within(band).getByRole('button', { name: /dismiss|close/i }));
  const bandOf = async (text: RegExp) => (await screen.findByText(text, {}, { timeout: 8_000 })).closest<HTMLElement>('[role="status"], [role="alert"]')!;
  /** An upload to atlas goes on with its dialog closed, and the only pane moves to cedar. */
  const leaveUpload = async (names: readonly string[]) => {
    const r = await show([], { path: `/files?a=${HANDLE}&ap=%2Fhome` });
    await screen.findByText('ada');
    const own = render(<RouterContextProvider router={r.router}><CoreQueryProvider><UploadDialog c={C} folder="/tmp" files={names.map((n) => new File(['x'], n))} onClose={() => own.unmount()} /></CoreQueryProvider></RouterContextProvider>);
    const go = within(await screen.findByRole('dialog')).getByRole('button', { name: /^Upload/ });
    await waitFor(() => expect(isOff(go)).toBe(false));
    await userEvent.click(go);
    await screen.findByText(/^Uploading:/);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await goTo(r, `${ELSEWHERE}&tab=transfers`);
    return r;
  };

  it('of an upload that ended after the pane moved on', async () => {
    const one = ownAnswer();
    uploadFaults.push({ match: 'one.txt', mode: 'slow', until: one.until });
    await leaveUpload(['one.txt']);
    expect(await screen.findByText(/Uploading to /)).toBeInTheDocument();
    await one.tell();
    const band = await bandOf(/1 file uploaded\./);
    expect(says(band, 'Upload to /tmp: 1 file uploaded.')).toBe(true);
    await quiet();
    expect(screen.getByText(/1 file uploaded\./)).toBeInTheDocument();
    await close(band);
    await waitFor(() => expect(screen.queryByText(/1 file uploaded\./)).toBeNull());
  }, LONG);

  it('of an upload the computer refused', async () => {
    const one = ownAnswer();
    uploadFaults.push({ match: 'one.txt', mode: 'slow', until: one.until }, { match: 'two.txt', mode: 'refused' });
    await leaveUpload(['one.txt', 'two.txt']);
    await one.tell();
    await close(await bandOf(/1 file uploaded\./));
    // One line is read, the other still keeps the computer.
    const refused = await bandOf(/the computer refused it/);
    expect(says(refused, 'two.txt')).toBe(true);
    await close(refused);
    await waitFor(() => expect(screen.queryByText(/the computer refused it/)).toBeNull());
  }, LONG);

  it('of an extract that ended', async () => {
    await show([], { path: `${ELSEWHERE}&tab=transfers` });
    await screen.findByRole('heading', { level: 1, name: 'Transfers' });
    act(() => { keepExtractResult(ATLAS.realm_ids![0]!, ATLAS.id, 'op-1', { tone: 'ok', words: 'Extracted 3 files.' }); });
    await close(await bandOf(/Extracted 3 files\./));
    await waitFor(() => expect(screen.queryByText('Extracted 3 files.')).toBeNull());
  }, LONG);

  it('of a copy the person stopped tracking', async () => {
    const UNCHECKED = /was not checked\. It may have gone through: look in /;
    const r = await renderPage(page, { state: 'transferNone', path: `/files?a=${HANDLE}&ap=%2Fhome%2Fada&b=${HANDLE}&bp=%2Ftmp&panes=two` });
    const left = within(await screen.findByRole('region', { name: 'Left pane' }));
    await userEvent.click(within((await left.findByText('notes.txt')).closest<HTMLElement>('tr')!).getByRole('button', { name: /actions/i }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /^Copy to .*tmp/ }));
    const dialog = await screen.findByRole('dialog');
    const go = await within(dialog).findByRole('button', { name: 'Copy' });
    await waitFor(() => expect(isOff(go)).toBe(false));
    await userEvent.click(go);
    await within(dialog).findByText(/may have gone through/i);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await goTo(r, `${ELSEWHERE}&panes=one&tab=transfers`);
    const held = await bandOf(/Copying .*may have gone through/);
    await userEvent.click(within(held).getByRole('button', { name: 'Stop tracking' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Stop tracking' }));
    const band = await bandOf(UNCHECKED);
    await quiet();
    expect(screen.getByText(UNCHECKED)).toBeInTheDocument();
    await close(band);
    await waitFor(() => expect(screen.queryByText(UNCHECKED)).toBeNull());
    expect(screen.queryByText(/Copying .*may have gone through/)).toBeNull();
  }, 40_000);
});

describe('on a phone with two panes', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('Browse shows the pane it picked', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: /width|coarse/.test(q), media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }));
    const r = await show([], { path: `/files?a=${computerHandle(CEDAR)}&ap=%2Fsrv&b=${HANDLE}&bp=%2Fhome&panes=two&tab=transfers` });
    act(() => { keepExtractResult(ATLAS.realm_ids![0]!, ATLAS.id, 'op-1', { tone: 'ok', words: 'Extracted 3 files.', dest: '/srv/app' }); });
    const band = (await screen.findByText('Extracted 3 files.')).closest<HTMLElement>('[role="status"]')!;
    await userEvent.click(within(band).getByRole('button', { name: /^Browse files/ }));
    await waitFor(() => expect(search(r)).toMatchObject({ a: computerHandle(CEDAR), ap: '/srv', b: HANDLE, bp: '/srv/app' }));
    expect(await screen.findByText('server.js')).toBeInTheDocument();
  }, LONG);
});

describe('the rules', () => {
  it('the files program takes a folder as the path of its address, each part encoded', () => {
    const c = { id: ATLAS.id, project_id: ATLAS.project_id, server_name: ATLAS.server_name! };
    const at = new URL(fileLink(c, '/home/my project/ü & ?#', 'open'));
    expect([at.pathname, at.search, at.hash]).toEqual(['/home/my%20project/%C3%BC%20%26%20%3F%23', '', '']);
    // What it would read as its own pages, or a name the Hub cannot pass back exactly, is no link.
    expect(fileLink(c, '/api/v1/files', 'open')).toBe('');
    expect(fileLink(c, '/home/caf\uFFFD', 'open')).toBe('');
  });

  it('a path is taken as it is or not at all', () => {
    expect([folderAt('/srv/media'), folderAt('/srv/media/')]).toEqual(['/srv/media', '/srv/media']);
    for (const bad of ['', '/', 'srv', '//', '/srv/../etc', '/srv//media', null, undefined]) expect(folderAt(bad)).toBeNull();
    expect(pathWhy('/srv/media', undefined)).toBe('wait');
    expect(pathWhy('/srv/media', 'yes')).toBeNull();
    expect(pathWhy('/srv/media', 'refused')).toBe('refused');
    expect(pathWhy('/srv\\media', 'yes')).toBe('name');
  });

  it('only a folder said to be open is open', () => {
    const at = (status: string, type: string | null = 'mega', fresh = true) => mountWhy(status, type, fresh);
    expect(['active', 'mounting', 'error', 'unmounting', 'unmounted', 'mounted', '', 'toString'].map((x) => at(x))).toEqual([null, 'opening', 'broken', 'closing', 'closed', 'unknown', 'unknown', 'unknown']);
    expect(at('active', 'mega', false)).toBe('stale');
    expect(at('active', null)).toBe('storage');
    expect(at('active', 's3')).toBe('bucket');
  });

  it('a computer is out of reach only when the whole list lacks it, or it doesn’t run', () => {
    const rows = [{ id: 'on', status: 'running' }, { id: 'off', status: 'stopped' }];
    const why = (id: string, complete = true) => computerWhy({ rows, complete }, id);
    expect([why('on'), why('off'), why('gone'), why('gone', false)]).toEqual([null, 'notRunning', 'elsewhere', null]);
    expect(computerWhy({ rows: null, complete: false }, 'on')).toBeNull();
  });

  it('no two rows have the same title', () => {
    const row = (key: string, label: string, name = 'ada on MEGA', plain = 'ada on MEGA') => ({ key, name, plain, label, id: `id-${key}`.padStart(12, '0') });
    const titles = (rows: ReturnType<typeof row>[]) => [...rowTitles(rows, (n, end) => `${n} (${end})`).values()];
    expect(titles([row('a', 'ada on MEGA')])).toEqual(['ada on MEGA']);
    expect(titles([row('a', 'ada on MEGA'), row('b', 'ada on MEGA 2'), row('c', 'Holiday')])).toEqual(['ada on MEGA', 'ada on MEGA 2', 'ada on MEGA · Holiday']);
    const same = titles([row('a', 'Holiday'), row('b', 'Holiday'), row('c', '')]);
    expect(new Set(same).size).toBe(3);
    expect(same[2]).toBe('ada on MEGA');
    expect(new Set(titles([row('aaaaaaa1', ''), row('baaaaaa1', '')])).size).toBe(2);
  });

  it('a long path keeps its start and its end', () => {
    expect(shortPath('/srv/media')).toBe('/srv/media');
    const s = shortPath(FIRST);
    expect(s.length).toBeLessThanOrEqual(40);
    expect(s.startsWith('/hoody/…/')).toBe(true);
    expect(s.endsWith('91b241b55')).toBe(true);
    expect(shortPath(`/${'x'.repeat(80)}`)).toHaveLength(40);
  });

  it('a label is a folder’s own unless the Hub suggested it', () => {
    expect([ownLabel('Holiday', ADA), ownLabel(ADA, ADA), ownLabel(`${ADA} 2`, ADA), ownLabel('', ADA)]).toEqual([true, false, false, false]);
  });

  it('Browse keeps the other pane on the Files page, and is a plain link elsewhere', () => {
    const q = { a: 'x.0001', ap: '/etc', tab: 'storage', share: '/srv', side: 'b', b: 'cedar.00c3', bp: '/data' };
    const here = new URLSearchParams(browseHref('/files', q, ATLAS, '/srv/media').split('?')[1]);
    expect(Object.fromEntries(here)).toEqual({ a: HANDLE, ap: '/srv/media', acid: ATLAS.id, b: 'cedar.00c3', bp: '/data' });
    expect(browseHref('/computers/x', {}, ATLAS, '/srv/media')).toBe(`/files?computer=${encodeURIComponent(HANDLE)}&path=%2Fsrv%2Fmedia&cid=${ATLAS.id}`);
  });

  it('the second pane is taken only where it alone shows the computer', () => {
    const two = { a: computerHandle(CEDAR), ap: '/srv', b: HANDLE, bp: '/home' };
    expect(paneFor(two, ATLAS, true)).toBe('b');
    expect(paneFor(two, ATLAS, false)).toBe('a');
    expect(paneFor({ ...two, a: HANDLE }, ATLAS, true)).toBe('a');
    expect(paneFor({ ...two, bcid: CEDAR.id }, ATLAS, true)).toBe('a');
    expect(Object.fromEntries(new URLSearchParams(browseHref('/files', { ...two, side: 'b' }, ATLAS, '/tmp', { two: true, select: 'x' }).split('?')[1]))).toMatchObject({ ap: '/srv', bp: '/tmp', bcid: ATLAS.id, bsel: 'x', side: 'b' });
    // Where one pane shows at a time, the one picked is the one shown.
    const side = (q: Record<string, string>, c: typeof ATLAS) => new URLSearchParams(browseHref('/files', q, c, '/tmp', { two: true }).split('?')[1]).get('side');
    expect([side(two, ATLAS), side({ ...two, side: 'b' }, CEDAR)]).toEqual(['b', null]);
    expect(showsFolder('/files', two, ATLAS, '/home', true)).toBe(true);
    expect(showsFolder('/files', two, ATLAS, '/home', false)).toBe(false);
    expect(showsFolder('/files', { ...two, tab: 'storage' }, ATLAS, '/home', true)).toBe(false);
  });
});
