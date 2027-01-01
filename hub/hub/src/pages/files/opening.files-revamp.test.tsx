// Opening Files on a computer when nothing names a folder: which folders are asked for, each once, up to the last picture;
// where the pane ends, and what it says; and what is remembered of it.
// drawn: the address, the history, both panes and the reads act on each other only in the page as it is drawn
import { agentHomeRoute, answers, computerHandle, containersRoute, CoreQueryProvider, fixtureWorld, queryClient, reply, type FixtureAnswer, type FixtureRequest, type FixtureRule } from '@core';
import { act, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
// eslint-disable-next-line no-restricted-imports -- a test harness to draw the page again at its history entry, as a reload does, not page code
import { RouterProvider } from '@tanstack/react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDir, addFile, failListingWhile, removeItem, resetFiles, seen, slowListingOnce } from './fixtures';
import type * as LinksPure from '@kit/path/links.pure';
import { HOME_WAIT_MS } from './homeFolder';
import page from './page';
import { folderRoute, rootRoute } from './routes';

// Each menu of a row asks once for the Board's place of its path (rowMenu.tsx): so many menus were made.
const menus = vi.hoisted(() => [] as string[]);
vi.mock('@kit/path/links.pure', async (orig) => {
  const real = await orig<typeof LinksPure>();
  return { ...real, boardPlace: (path: string, dir: boolean) => { menus.push(path); return real.boardPlace(path, dir); } };
});

const ATLAS = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const CEDAR = fixtureWorld.computers.find((c) => c.name === 'cedar')!;
const HANDLE = computerHandle(ATLAS);
const A = `/files?a=${HANDLE}`;
/** Any sentence that says why another folder is shown. */
const NOTE = /Shown (instead|meanwhile): /;
const LONG = 20_000;
// eslint-disable-next-line no-restricted-globals -- the test reads what the browser keeps of a person's folders
const browser = localStorage;
const FOLDERS = 'hub.v3.pane.files.folders.';
/** What is remembered of the folders a person was in. */
const stored = () => Object.entries({ ...browser }).filter(([k]) => k.startsWith(FOLDERS)).map(([, v]) => v as string).join();

beforeEach(() => resetFiles());

type Page = Awaited<ReturnType<typeof renderPage>>;
const search = (r: Page) => r.router.state.location.search as Record<string, string>;
const agentSays = (a: FixtureAnswer | ((r: FixtureRequest) => FixtureAnswer), times?: number): FixtureRule => reply(agentHomeRoute, a, times === undefined ? {} : { times });
const names = (home: string) => answers.ok({ home, cwds: [] });
const pathOf = (r: FixtureRequest): string => '/' + (r.path.split('?')[0] ?? '').split('/').slice(4).filter(Boolean).map(decodeURIComponent).join('/');
/** atlas answers these folders (null: every one) so; each ask is in `seen`. */
const folderSays = (paths: readonly string[] | null, answer: FixtureAnswer, times?: number): FixtureRule[] => [rootRoute, folderRoute].map((route) => reply(route, (r: FixtureRequest) => {
  seen.push(`atlas:${pathOf(r)}`);
  return answer;
}, { when: (r) => r.target?.container.id === ATLAS.id && (paths === null || paths.includes(pathOf(r))), ...(times === undefined ? {} : { times }) }));
/** atlas wants a sign-in for every folder while `on`. */
function locked(on = false): { on: boolean; rules: readonly FixtureRule[] } {
  const gate = { on, rules: [] as readonly FixtureRule[] };
  gate.rules = [rootRoute, folderRoute].map((route) => reply(route, (r: FixtureRequest) => {
    seen.push(`atlas:${pathOf(r)}`);
    return answers.refused(401, 'UNAUTHORIZED');
  }, { when: (r) => gate.on && r.target?.container.id === ATLAS.id }));
  return gate;
}
const goTo = (r: Page, href: string) => act(async () => { r.router.history.push(href); await r.router.load(); });
const words = () => screen.queryAllByText(NOTE).map((e) => e.textContent!.replace(/[\u2066-\u2069]/g, ''));
const pane = (name = 'Left pane') => within(screen.getByRole('region', { name }));
/** The folders atlas was asked for, once nothing more is on its way. */
const asked = async () => {
  // An answer may lead to the next read: once more until the step after it finds none.
  do {
    await waitFor(() => expect(queryClient.isFetching()).toBe(0), { timeout: 5000 });
    await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
  } while (queryClient.isFetching() > 0);
  return seen.filter((x) => x.startsWith('atlas:')).map((x) => x.slice('atlas:'.length));
};
const at = async (r: Page, path: string, holds: string) => {
  await waitFor(() => expect(search(r).ap).toBe(path), { timeout: 5000 });
  expect(await screen.findByText(holds)).toBeInTheDocument();
};
/** The page drawn anew at its address by the same browser, as a reload does: nothing read is left. */
const redrawn = new WeakMap<Page, () => void>();
const reload = async (r: Page): Promise<void> => {
  (redrawn.get(r) ?? r.unmount)();
  r.queryClient.clear();
  seen.length = 0;
  await act(async () => { redrawn.set(r, render(<CoreQueryProvider><RouterProvider router={r.router} /></CoreQueryProvider>).unmount); });
};
/** Files opened anew from another address, with nothing read left. */
const openAgain = async (r: Page, href = `${A}&ap=%7E`) => {
  r.queryClient.clear();
  seen.length = 0;
  await goTo(r, href);
};
const lastPath = async (r: Page, path: string | undefined) => { await waitFor(() => expect(search(r).ap).toBe(path), { timeout: 5000 }); };

describe('a folder of 1,100 entries', () => {
  it('makes the menus of the 50 rows in sight, and one for the others', async () => {
    const entries = [
      { name: 'zz\ufffd', is_dir: false, size: 1, modified: 1, type: 'file' },
      ...Array.from({ length: 1099 }, (_, i) => ({ name: `build-${String(i).padStart(4, '0')}.log`, is_dir: i % 100 === 0, size: i, modified: 1_700_000_000 + i, type: i % 100 === 0 ? 'dir' : 'file' })),
    ];
    menus.length = 0;
    await renderPage(page, { state: 'home', path: `${A}&ap=%2Fsrv%2Fmany`, rules: folderSays(['/srv/many'], answers.ok({ path: '/srv/many', count: entries.length, skipped: [], entries })) });
    expect(await screen.findByText('build-0000.log')).toBeInTheDocument();
    await asked();
    const made = new Set(menus.filter((x) => x.startsWith('/srv/many/')));
    // The 50 drawn, one menu for all rows like them, and one for the name that can't be opened.
    expect(made.size).toBeGreaterThanOrEqual(50);
    expect(made.size).toBeLessThanOrEqual(52);
  }, LONG);
});

describe('each folder is asked for once, up to the last picture', () => {
  interface Row { readonly what: string; readonly state: string; readonly rules?: () => readonly FixtureRule[]; readonly asks: readonly string[]; readonly ends: string | undefined; readonly shows: string | RegExp }
  const rows: readonly Row[] = [
    { what: 'the home folder the computer names', state: 'home', asks: ['/home/user', '/home/ada'], ends: '/home/ada', shows: 'notes.txt' },
    { what: 'a named home folder that is not there', state: 'homeGone', asks: ['/home/user', '/home/nobody', '/home'], ends: '/home', shows: 'ada' },
    { what: 'a named home folder that is refused', state: 'homeRefused', asks: ['/home/user', '/root', '/'], ends: undefined, shows: 'etc' },
    { what: 'a computer that wants a sign-in', state: 'access', asks: ['/home/user'], ends: '/home/user', shows: /access rules|sign in/i },
    { what: 'a computer that does not answer', state: 'unreachable', asks: ['/home/user'], ends: '/home/user', shows: /try again/i },
    { what: 'a broken list, from an agent that names the top folder', state: 'notListing', rules: () => [agentSays(names('/'))], asks: ['/home/user'], ends: '/home/user', shows: /try again/i },
    { what: 'no folder there at all, the standard home named', state: 'home', rules: () => [agentSays(names('/home/user')), ...folderSays(null, answers.refused(404, 'NOT_FOUND'))], asks: ['/home/user', '/home', '/'], ends: '/home/user', shows: 'This folder isn\'t there any more.' },
    { what: 'access rules that refuse every folder', state: 'rules', rules: () => [agentSays(names('/home/ada'))], asks: ['/home/user', '/home/ada'], ends: '/home/ada', shows: 'This computer\'s access rules keep the Hub out of its files.' },
    { what: 'a computer whose agent says nothing, without the standard home', state: 'many', asks: ['/home/user', '/'], ends: undefined, shows: 'etc' },
    { what: 'a server that fails', state: 'error', asks: ['/home/user'], ends: '/home/user', shows: /try again/i },
    { what: 'a list that is too big', state: 'tooBig', asks: ['/home/user'], ends: '/home/user', shows: /too many/i },
  ];

  it('a last folder on a computer that wants a sign-in by now', async () => {
    const gate = locked();
    const r = await renderPage(page, { state: 'home', path: `${A}&ap=%2Fsrv`, rules: gate.rules });
    await at(r, '/srv', 'app');
    gate.on = true;
    await openAgain(r);
    await lastPath(r, '/srv');
    expect(await pane().findByText(/access rules/i)).toBeInTheDocument();
    expect(await asked()).toEqual(['/srv']);
  }, LONG);

  it.each(rows)('$what', async ({ state, rules, asks, ends, shows }) => {
    const r = await renderPage(page, { state, path: '/files', ...(rules ? { rules: rules() } : {}) });
    await waitFor(() => expect(search(r).ap).toBe(ends), { timeout: 5000 });
    expect((await pane().findAllByText(shows, undefined, { timeout: 5000 })).length).toBeGreaterThan(0);
    expect(await asked()).toEqual(asks);
  }, LONG);

  it('"Try again" reads again, once', async () => {
    const r = await renderPage(page, { state: 'error', path: '/files' });
    await lastPath(r, '/home/user');
    const again = await pane().findByRole('button', { name: /try again/i });
    expect(await asked()).toEqual(['/home/user']);
    await userEvent.click(again);
    expect(await asked()).toEqual(['/home/user', '/home/user']);
    expect(await pane().findByRole('button', { name: /try again/i })).toBeInTheDocument();
    await userEvent.click(pane().getByRole('button', { name: /try again/i }));
    expect(await asked()).toEqual(['/home/user', '/home/user', '/home/user']);
  }, LONG);

  it('a computer that answers after "Try again" goes on to the folder it has', async () => {
    const r = await renderPage(page, { state: 'many', path: '/files', rules: folderSays(null, answers.pending5xx(502), 1) });
    await lastPath(r, '/home/user');
    // One rule for the top folder, one for the others: each fails once.
    await userEvent.click(await pane().findByRole('button', { name: /try again/i }));
    await userEvent.click(await pane().findByRole('button', { name: /try again/i }));
    expect(await screen.findByText('etc', undefined, { timeout: 5000 })).toBeInTheDocument();
    await lastPath(r, undefined);
    expect(words()).toEqual([]);
  }, LONG);

  it('two panes of one computer that can\'t be read ask for it once', async () => {
    const r = await renderPage(page, { state: 'error', path: `${A}&ap=%7E&b=${HANDLE}&bp=%7E&panes=two` });
    await waitFor(() => expect(search(r)).toMatchObject({ ap: '/home/user', bp: '/home/user' }), { timeout: 5000 });
    expect(await asked()).toEqual(['/home/user']);
  }, LONG);
});

describe('the home folder a computer names is a hint', () => {
  it('that comes late is still the one that opens', async () => {
    addDir('/home/user');
    const r = await renderPage(page, { state: 'home', path: '/files', rules: [agentSays(answers.slow({ home: '/home/ada', cwds: [] }, 1500))] });
    await at(r, '/home/ada', 'notes.txt');
    expect(words()).toEqual([]);
    expect(await asked()).toEqual(['/home/user', '/home/ada']);
  }, LONG);

  it('that is not there: the nearest folder above it opens, before the standard one, and the pane says why', async () => {
    addDir('/home/user');
    const r = await renderPage(page, { state: 'home', path: '/files', rules: [agentSays(names('/srv/missing'))] });
    await at(r, '/srv', 'app');
    expect(words()).toEqual(['atlas names /srv/missing as its home folder, but it isn\'t there. Shown instead: /srv.']);
    await userEvent.click(screen.getByText('app'));
    await at(r, '/srv/app', 'server.js');
    expect(words()).toEqual([]);
  }, LONG);

  it('that is refused: the standard one opens rather than the top folder', async () => {
    addDir('/home/user');
    addFile('/home/user/hello.txt', 12);
    const r = await renderPage(page, { state: 'homeRefused', path: '/files' });
    await at(r, '/home/user', 'hello.txt');
    expect(words()).toEqual(['atlas names /root as its home folder, but it can\'t be read. Shown instead: /home/user.']);
  }, LONG);

  it.each<[string, FixtureAnswer]>([
    ['is refused', answers.refused(404, 'NOT_FOUND')],
    ['names none', answers.ok({ cwds: [] })],
    ['names the top folder', names('/')],
    ['names no folder', names('srv')],
  ])('and none when the agent %s: the standard one opens, and nothing is missed', async (_, answer) => {
    addDir('/home/user');
    addFile('/home/user/hello.txt', 12);
    const r = await renderPage(page, { state: 'many', path: '/files', rules: [agentSays(answer)] });
    await at(r, '/home/user', 'hello.txt');
    expect(words()).toEqual([]);
    expect(await asked()).toEqual(['/home/user']);
  }, LONG);

  it('that does not come: the pane goes on, says so, and names the folder once the computer has', async () => {
    addDir('/home/user');
    addFile('/home/user/hello.txt', 12);
    const from = Date.now();
    const r = await renderPage(page, { state: 'home', path: '/files', rules: [agentSays(answers.slow({ home: '/home/ada', cwds: [] }, HOME_WAIT_MS + 1200))] });
    await at(r, '/home/user', 'hello.txt');
    expect(Date.now() - from).toBeGreaterThanOrEqual(HOME_WAIT_MS - 50);
    expect(words()).toEqual(['atlas hasn\'t said which folder is its home folder. Shown meanwhile: /home/user.']);
    const open = await screen.findByRole('button', { name: 'Open home folder' }, { timeout: 5000 });
    expect(words()).toEqual([]);
    expect(search(r).ap).toBe('/home/user');
    await userEvent.click(open);
    await at(r, '/home/ada', 'notes.txt');
    // They opened that one themselves.
    await openAgain(r);
    await at(r, '/home/ada', 'notes.txt');
    expect(await asked()).toEqual(['/home/ada']);
  }, LONG);

  it('that is gone since it was named is asked for again, once', async () => {
    let home = '/srv/app';
    let times = 0;
    const r = await renderPage(page, { state: 'home', path: '/files', rules: [agentSays(() => { times++; return names(home); })] });
    await at(r, '/srv/app', 'server.js');
    home = '/home/ada';
    removeItem('/srv/app');
    // The folder's list is old by now, the agent's answer is kept.
    r.queryClient.removeQueries({ predicate: (q) => q.queryKey.includes('folder') });
    seen.length = 0;
    await goTo(r, `${A}&ap=%7E`);
    await at(r, '/home/ada', 'notes.txt');
    expect(times).toBe(2);
    expect(await asked()).toEqual(['/srv/app', '/home/ada']);
    expect(words()).toEqual([]);
  }, LONG);
});

describe('a slow answer leads where a fast one does', () => {
  it('a last folder that is gone, said at once', async () => {
    addDir('/srv/nope');
    const r = await renderPage(page, { state: 'home', path: `${A}&ap=%2Fsrv%2Fnope` });
    await waitFor(() => expect(stored()).toContain('/srv/nope'));
    removeItem('/srv/nope');
    await openAgain(r);
    await at(r, '/home/ada', 'notes.txt');
    expect(words()).toEqual(['/srv/nope, where you were last, isn\'t there any more. Shown instead: /home/ada.']);
  }, LONG);

  it('and said after the wait: the pane names the folder it waits for, then goes on', async () => {
    addDir('/srv/nope');
    let slow = false;
    const late = reply(folderRoute, () => { seen.push('atlas:/srv/nope'); return { status: 404, body: { error: 'NOT_FOUND' }, delayMs: HOME_WAIT_MS + 550 }; }, { when: (q) => slow && pathOf(q) === '/srv/nope' });
    const r = await renderPage(page, { state: 'home', path: `${A}&ap=%2Fsrv%2Fnope`, rules: [late] });
    await waitFor(() => expect(stored()).toContain('/srv/nope'));
    slow = true;
    await openAgain(r);
    expect((await screen.findByText(/^Still opening/, undefined, { timeout: 5000 })).textContent!.replace(/[\u2066-\u2069]/g, '')).toBe('Still opening /srv/nope.');
    expect(search(r).ap).toBe('~');
    await at(r, '/home/ada', 'notes.txt');
    expect(words()).toEqual(['/srv/nope, where you were last, isn\'t there any more. Shown instead: /home/ada.']);
    // The list of places had the home folder already, so the usual one is not asked for.
    expect(await asked()).toEqual(['/srv/nope', '/home/ada']);
  }, LONG);

  it('a folder that takes long stays the one that opens, and the person may go elsewhere meanwhile', async () => {
    slowListingOnce('/home/ada', HOME_WAIT_MS + 900);
    const r = await renderPage(page, { state: 'home', path: '/files' });
    expect(await screen.findByRole('button', { name: 'Go to the top folder' }, { timeout: 5000 })).toBeInTheDocument();
    expect(search(r).ap).toBe('~');
    await at(r, '/home/ada', 'notes.txt');
    expect(screen.queryByText(/^Still opening/)).toBeNull();
    expect(await asked()).toEqual(['/home/user', '/home/ada']);
    slowListingOnce('/home/ada');
    await openAgain(r);
    await userEvent.click(await screen.findByRole('button', { name: 'Go to the top folder' }, { timeout: 5000 }));
    expect(await screen.findByText('etc')).toBeInTheDocument();
    expect(search(r).ap).toBeUndefined();
  }, LONG);

  it('a list kept from before does not open a folder that is gone by now', async () => {
    addDir('/srv/nope');
    const r = await renderPage(page, { state: 'home', path: `${A}&ap=%2Fsrv%2Fnope` });
    await waitFor(() => expect(stored()).toContain('/srv/nope'));
    removeItem('/srv/nope');
    for (const q of r.queryClient.getQueryCache().getAll()) if (q.queryKey.includes('folder')) q.setState({ dataUpdatedAt: Date.now() - 60_000 });
    seen.length = 0;
    await goTo(r, `${A}&ap=%7E`);
    await at(r, '/home/ada', 'notes.txt');
    expect(words()).toHaveLength(1);
    // The list of places had the home folder already, so the usual one is not asked for.
    expect(await asked()).toEqual(['/srv/nope', '/home/ada']);
  }, LONG);
});

describe('only what the person opened is remembered', () => {
  it('not the folder Files chose, also after a reload, which says why again', async () => {
    const r = await renderPage(page, { state: 'home', path: '/files', rules: [agentSays(names('/srv/app/none'))] });
    await at(r, '/srv/app', 'server.js');
    const said = ['atlas names /srv/app/none as its home folder, but it isn\'t there. Shown instead: /srv/app.'];
    expect(words()).toEqual(said);
    expect(stored()).toBe('');
    await reload(r);
    expect(await screen.findByText('server.js')).toBeInTheDocument();
    await waitFor(() => expect(words()).toEqual(said));
    expect(await asked()).toEqual(['/srv/app']);
    expect(stored()).toBe('');
  }, LONG);

  it('nor when the person comes Back to it; a press that goes there counts', async () => {
    const r = await renderPage(page, { state: 'homeGone', path: '/files' });
    await at(r, '/home', 'ada');
    await userEvent.click(screen.getByText('ada'));
    await at(r, '/home/ada', 'notes.txt');
    await waitFor(() => expect(stored()).toContain('"/home/ada"'));
    await act(async () => { r.router.history.back(); });
    await lastPath(r, '/home');
    await waitFor(() => expect(words()).toHaveLength(1));
    expect(stored()).toContain('"/home/ada"');
    await goTo(r, `${A}&ap=%2Fhome`);
    await waitFor(() => expect(stored()).toContain('"/home"'));
    expect(words()).toEqual([]);
  }, LONG);

  it('a sort does not make the choice theirs, and a reload after it still knows', async () => {
    const r = await renderPage(page, { state: 'homeGone', path: '/files' });
    await at(r, '/home', 'ada');
    await goTo(r, r.router.history.location.href.replace('ap=', 'asort=name&ap='));
    await waitFor(() => expect(search(r).asort).toBe('name'));
    expect(words()).toHaveLength(1);
    await reload(r);
    await waitFor(() => expect(words()).toHaveLength(1));
    expect(stored()).toBe('');
  }, LONG);

  it.each([['/home', '&ap=%2Fhome', '/home', 'ada'], ['the top folder', '', undefined, 'etc']])('%s, opened at once from an address, replaces the one from before', async (_, part, ends, holds) => {
    const r = await renderPage(page, { state: 'home', path: `${A}&ap=%2Fsrv%2Fapp` });
    await at(r, '/srv/app', 'server.js');
    await goTo(r, A + part);
    expect(await screen.findByText(holds)).toBeInTheDocument();
    await waitFor(() => expect(stored()).not.toContain('/srv/app'));
    await openAgain(r);
    expect(await screen.findByText(holds)).toBeInTheDocument();
    await lastPath(r, ends);
  }, LONG);

  it('not a folder that could not be read', async () => {
    const stop = failListingWhile('/srv/app');
    const r = await renderPage(page, { state: 'home', path: `${A}&ap=%2Fsrv%2Fapp` });
    expect(await pane().findByRole('button', { name: /try again/i })).toBeInTheDocument();
    expect(stored()).toBe('');
    stop();
    await userEvent.click(pane().getByRole('button', { name: /try again/i }));
    await at(r, '/srv/app', 'server.js');
    await waitFor(() => expect(stored()).toContain('/srv/app'));
  }, LONG);

  it('for this account alone, by the computer\'s whole id', async () => {
    const r = await renderPage(page, { state: 'home', path: `${A}&ap=%2Fsrv%2Fapp` });
    await at(r, '/srv/app', 'server.js');
    await waitFor(() => expect(stored()).toContain(ATLAS.id));
    const mine = FOLDERS + fixtureWorld.account.id;
    const kept = browser.getItem(mine);
    expect(kept).toContain('/srv/app');
    // The same browser, with only another account's folders in it.
    browser.setItem(`${FOLDERS}someone-else`, kept!);
    browser.removeItem(mine);
    await openAgain(r);
    await at(r, '/home/ada', 'notes.txt');
  }, LONG);
});

describe('the address', () => {
  it('names the one computer whose folder it is, so no other one of that name opens it', async () => {
    const r = await renderPage(page, { state: 'home', path: `/files?computer=${HANDLE}` });
    await at(r, '/home/ada', 'notes.txt');
    expect(search(r)).toMatchObject({ a: HANDLE, acid: ATLAS.id });
    await userEvent.click(screen.getByText('projects'));
    await at(r, '/home/ada/projects', 'README.md');
    expect(search(r)).toMatchObject({ a: HANDLE, acid: ATLAS.id });
  }, LONG);

  it('that ends at the top folder is as short as it was, and keeps the id only where it is needed', async () => {
    const plain = await renderPage(page, { state: 'many', path: '/files' });
    expect(await screen.findByText('etc')).toBeInTheDocument();
    expect(search(plain)).toEqual({ a: HANDLE });
    plain.unmount();
    // Two computers of one name and one end of the id: without the id the pane could not tell which.
    const twins = await renderPage(page, { state: 'twins', path: '/files' });
    expect(await screen.findByText('etc')).toBeInTheDocument();
    expect(search(twins)).toEqual({ a: HANDLE, acid: ATLAS.id });
    twins.unmount();
    // A link that named the computer by its id stays on that very one.
    const linked = await renderPage(page, { state: 'many', path: `/files?computer=${HANDLE}&cid=${ATLAS.id}` });
    expect(await screen.findByText('etc')).toBeInTheDocument();
    expect(search(linked)).toEqual({ a: HANDLE, acid: ATLAS.id });
  }, LONG);

  it('a link that names the top folder still opens it', async () => {
    const r = await renderPage(page, { state: 'home', path: `/files?computer=${HANDLE}&path=%2F` });
    expect(await screen.findByText('etc')).toBeInTheDocument();
    expect(search(r).ap).toBeUndefined();
  });

  it('two panes that open together each keep their own folder: no address takes one back', async () => {
    const running = reply(containersRoute, answers.ok({ data: { computers: fixtureWorld.computers.map((c) => ({ ...c, status: c.id === CEDAR.id ? 'running' : c.status, has_proxy_permissions: false, proxy_permissions_scope: 'none' })) } }));
    const r = await renderPage(page, { state: 'home', path: '/files?tab=storage', rules: [running, agentSays((q) => names(q.target?.container.id === CEDAR.id ? '/srv' : '/home/ada'))] });
    const trail: string[] = [];
    r.router.history.subscribe(() => { const q = new URLSearchParams(r.router.history.location.search); trail.push(`${q.get('ap') ?? '/'} ${q.get('bp') ?? '/'}`); });
    await goTo(r, `${A}&ap=%7E&b=${computerHandle(CEDAR)}&bp=%7E&panes=two`);
    await waitFor(() => expect(search(r)).toMatchObject({ ap: '/home/ada', bp: '/srv' }), { timeout: 5000 });
    await asked();
    expect(search(r)).toMatchObject({ ap: '/home/ada', bp: '/srv' });
    const opened = (i: 0 | 1) => trail.map((x) => x.split(' ')[i]);
    for (const i of [0, 1] as const) {
      const first = opened(i).findIndex((x) => x !== '~');
      expect(opened(i).slice(first)).not.toContain('~');
    }
    expect(trail).toHaveLength(3);
  }, LONG);

  it('changes in place: Back leads to where the person came from', async () => {
    const r = await renderPage(page, { state: 'home', path: `${A}&ap=%2Fsrv` });
    await at(r, '/srv', 'app');
    await goTo(r, `/files?computer=${HANDLE}&path=%2Fhome%2Fada%2Fprojects`);
    await at(r, '/home/ada/projects', 'README.md');
    const before = r.router.history.length;
    await openAgain(r, `/files?computer=${HANDLE}`);
    await at(r, '/home/ada/projects', 'README.md');
    expect(r.router.history.length).toBe(before + 1);
    await act(async () => { r.router.history.back(); });
    await at(r, '/home/ada/projects', 'README.md');
    await act(async () => { r.router.history.back(); });
    await at(r, '/srv', 'app');
  }, LONG);
});

describe('a sign-in', () => {
  it('done after the opening stopped at it leads on to the folder there is', async () => {
    const gate = locked(true);
    const r = await renderPage(page, { state: 'homeGone', path: '/files', rules: gate.rules });
    await lastPath(r, '/home/nobody');
    expect(await pane().findByText(/access rules/i)).toBeInTheDocument();
    gate.on = false;
    // Any refresh of the folders shown reaches the failed one too, though nothing sends it again by itself.
    await act(async () => { await r.queryClient.refetchQueries({ predicate: (q) => q.queryKey.includes('folder') }); });
    await at(r, '/home', 'ada');
    expect(words()).toHaveLength(1);
  }, LONG);
});

/** The address shown now with some of its parts changed (undefined: taken out), as a new history entry. */
const step = (r: Page, change: Readonly<Record<string, string | undefined>>) => {
  const q = new URLSearchParams(search(r));
  for (const [k, v] of Object.entries(change)) if (v === undefined) q.delete(k); else q.set(k, v);
  return goTo(r, `/files?${q.toString()}`);
};
/** The folder remembered for atlas in each pane; '' where none is. */
const remembered = (): { a: string; b: string } => {
  const rows = JSON.parse(stored() || '[]') as [string, string, string][];
  const row = rows.find(([id]) => id === ATLAS.id);
  return { a: row?.[1] ?? '', b: row?.[2] ?? '' };
};
const refresh = (r: Page) => act(async () => { await r.queryClient.refetchQueries({ predicate: (q) => q.queryKey.includes('folder') }); });

describe('what Files chose for a pane stays its choice while the other pane moves on', () => {
  const SAID = 'atlas names /home/nobody as its home folder, but it isn\'t there. Shown instead: /home.';

  it.each([
    { what: 'the first pane', chose: 'a', moves: 'b', name: 'Left pane' },
    { what: 'the second pane', chose: 'b', moves: 'a', name: 'Right pane' },
  ] as const)('$what, also after a reload', async ({ chose, moves, name }) => {
    const r = await renderPage(page, { state: 'homeGone', path: `/files?${chose}=${HANDLE}&${chose}p=%7E&${moves}=${HANDLE}&${moves}p=%2Fsrv&panes=two` });
    await waitFor(() => expect(search(r)[`${chose}p`]).toBe('/home'), { timeout: 5000 });
    await waitFor(() => expect(words()).toEqual([SAID]));
    await reload(r);
    await waitFor(() => expect(words()).toEqual([SAID]));
    // Twice: the entry the first move made knows the choice too.
    for (const to of ['/srv/app', '/srv']) {
      await step(r, { [`${moves}p`]: to });
      await waitFor(() => expect(remembered()[moves]).toBe(to));
      expect(words()).toEqual([SAID]);
    }
    expect(pane(name).getByText(NOTE)).toBeInTheDocument();
    await reload(r);
    await waitFor(() => expect(words()).toEqual([SAID]));
    expect(remembered()).toMatchObject({ [chose]: '', [moves]: '/srv' });
    // The home folder is still the one asked for the next time.
    await step(r, { [`${chose}p`]: '~' });
    await waitFor(() => expect(search(r)[`${chose}p`]).toBe('/home'), { timeout: 5000 });
    expect(await asked()).toContain('/home/nobody');
  }, LONG);

  it('and while the panes are not drawn at all: another tab and back', async () => {
    const r = await renderPage(page, { state: 'homeGone', path: '/files' });
    await at(r, '/home', 'ada');
    await step(r, { tab: 'transfers' });
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Left pane' })).toBeNull());
    await step(r, { tab: 'pc' });
    await step(r, { tab: undefined });
    await waitFor(() => expect(words()).toEqual([SAID]));
    expect(stored()).toBe('');
  }, LONG);
});

describe('one good read ends the mark of a failed opening', () => {
  const GONE = 'This folder isn\'t there any more.';
  /** The folder is deleted elsewhere, and its list read again: the pane stays there and says so. */
  const staysWhenDeleted = async (r: Page) => {
    removeItem('/home/ada');
    await refresh(r);
    expect(await pane().findByText(GONE)).toBeInTheDocument();
    await asked();
    expect(search(r).ap).toBe('/home/ada');
    expect(pane().getByText(GONE)).toBeInTheDocument();
    expect(words()).toEqual([]);
  };

  it('"Try again" worked, and the folder is deleted later', async () => {
    const r = await renderPage(page, { state: 'home', path: '/files', rules: folderSays(['/home/ada'], answers.pending5xx(502), 1) });
    await lastPath(r, '/home/ada');
    await userEvent.click(await pane().findByRole('button', { name: /try again/i }));
    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
    await staysWhenDeleted(r);
  }, LONG);

  it('also when the good read came after a reload', async () => {
    const r = await renderPage(page, { state: 'home', path: '/files', rules: folderSays(['/home/ada'], answers.pending5xx(502), 1) });
    await lastPath(r, '/home/ada');
    expect(await pane().findByRole('button', { name: /try again/i })).toBeInTheDocument();
    await reload(r);
    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
    await staysWhenDeleted(r);
  }, LONG);

  it('for every history entry that shows the folder', async () => {
    const r = await renderPage(page, { state: 'home', path: '/files', rules: folderSays(['/home/ada'], answers.pending5xx(502), 1) });
    await lastPath(r, '/home/ada');
    const again = await pane().findByRole('button', { name: /try again/i });
    await step(r, { asort: 'name' });
    await userEvent.click(again.isConnected ? again : pane().getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
    await staysWhenDeleted(r);
    await reload(r);
    expect(await screen.findByText(GONE, undefined, { timeout: 5000 })).toBeInTheDocument();
    await act(async () => { r.router.history.back(); });
    await waitFor(() => expect(search(r).asort).toBeUndefined());
    await asked();
    expect(search(r).ap).toBe('/home/ada');
    expect(pane().getByText(GONE)).toBeInTheDocument();
  }, LONG);

  it('also when the person read the folder themselves, at another history entry', async () => {
    const r = await renderPage(page, { state: 'home', path: '/files', rules: folderSays(['/home/ada'], answers.pending5xx(502), 1) });
    await lastPath(r, '/home/ada');
    expect(await pane().findByRole('button', { name: /try again/i })).toBeInTheDocument();
    await goTo(r, `${A}&ap=%2Fsrv`);
    await at(r, '/srv', 'app');
    await goTo(r, `${A}&ap=%2Fhome%2Fada`);
    await at(r, '/home/ada', 'notes.txt');
    await goTo(r, `${A}&ap=%2Fsrv`);
    await at(r, '/srv', 'app');
    removeItem('/home/ada');
    await refresh(r);
    await act(async () => { r.router.history.go(-3); });
    await waitFor(() => expect(search(r).ap).not.toBe('/srv'));
    expect(await pane().findByText(GONE)).toBeInTheDocument();
    await asked();
    expect(search(r).ap).toBe('/home/ada');
    expect(words()).toEqual([]);
  }, LONG);
});

describe('a folder is remembered once it answered since the person came to it', () => {
  it('two panes that come to one folder together, its list still new, ask for it once', async () => {
    const both = (path: string) => `${A}&ap=${encodeURIComponent(path)}&b=${HANDLE}&bp=${encodeURIComponent(path)}&panes=two`;
    const r = await renderPage(page, { state: 'home', path: both('/srv') });
    await waitFor(() => expect(remembered()).toEqual({ a: '/srv', b: '/srv' }));
    await goTo(r, both('/srv/app'));
    await waitFor(() => expect(remembered()).toEqual({ a: '/srv/app', b: '/srv/app' }));
    await asked();
    seen.length = 0;
    await goTo(r, both('/srv'));
    await waitFor(() => expect(remembered()).toEqual({ a: '/srv', b: '/srv' }));
    expect(await asked()).toEqual(['/srv']);
  }, LONG);

  it.each([['old', 60_000], ['new', 0]])('Back to one that was deleted elsewhere, its list kept in memory (%s): not remembered', async (_, age) => {
    addDir('/srv/old');
    const r = await renderPage(page, { state: 'home', path: `${A}&ap=%2Fsrv%2Fold` });
    await waitFor(() => expect(remembered().a).toBe('/srv/old'));
    await goTo(r, `${A}&ap=%2Fsrv`);
    await at(r, '/srv', 'app');
    await waitFor(() => expect(remembered().a).toBe('/srv'));
    removeItem('/srv/old');
    for (const q of r.queryClient.getQueryCache().getAll()) if (age && q.queryKey.includes('folder')) q.setState({ dataUpdatedAt: Date.now() - age });
    await act(async () => { r.router.history.back(); });
    await lastPath(r, '/srv/old');
    expect(await pane().findByText('This folder isn\'t there any more.')).toBeInTheDocument();
    await asked();
    expect(remembered().a).toBe('/srv');
  }, LONG);

  it('Back to one that is still there: asked for once, and remembered', async () => {
    const r = await renderPage(page, { state: 'home', path: `${A}&ap=%2Fsrv` });
    await at(r, '/srv', 'app');
    await goTo(r, `${A}&ap=%2Fsrv%2Fapp`);
    await at(r, '/srv/app', 'server.js');
    await waitFor(() => expect(remembered().a).toBe('/srv/app'));
    seen.length = 0;
    await act(async () => { r.router.history.back(); });
    await at(r, '/srv', 'app');
    await waitFor(() => expect(remembered().a).toBe('/srv'));
    expect(await asked()).toEqual(['/srv']);
  }, LONG);
});

describe('leaving a slow opening', () => {
  it('for the top folder replaces it: Back leads to where the person came from', async () => {
    const r = await renderPage(page, { state: 'home', path: `${A}&ap=%2Fsrv%2Fapp` });
    await at(r, '/srv/app', 'server.js');
    slowListingOnce('/srv/app');
    await openAgain(r);
    const entries = r.router.history.length;
    await userEvent.click(await screen.findByRole('button', { name: 'Go to the top folder' }, { timeout: 5000 }));
    expect(await screen.findByText('etc')).toBeInTheDocument();
    expect(search(r).ap).toBeUndefined();
    expect(r.router.history.length).toBe(entries);
    await act(async () => { r.router.history.back(); });
    expect(search(r).ap).toBe('/srv/app');
    expect(await screen.findByText('server.js')).toBeInTheDocument();
  }, LONG);
});

describe('on a phone', () => {
  beforeEach(() => { vi.stubGlobal('matchMedia', (q: string) => ({ matches: /width|coarse/.test(q), media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false })); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('with two panes, what Files chose for one stays its choice while the other, shown alone, moves on', async () => {
    const said = ['atlas names /home/nobody as its home folder, but it isn\'t there. Shown instead: /home.'];
    const r = await renderPage(page, { state: 'homeGone', path: `${A}&files=old&ap=%7E&b=${HANDLE}&bp=%2Fsrv&panes=two` });
    await at(r, '/home', 'ada');
    expect(words()).toEqual(said);
    // One pane at a time: under To, From is not drawn while To goes on through two folders.
    await userEvent.click(screen.getByRole('radio', { name: 'To' }));
    await userEvent.click(await screen.findByText('app'));
    await waitFor(() => expect(search(r).bp).toBe('/srv/app'));
    expect(await screen.findByText('server.js')).toBeInTheDocument();
    expect(words()).toEqual([]);
    await userEvent.click(screen.getByText('public'));
    await waitFor(() => expect(search(r).bp).toBe('/srv/app/public'));
    await userEvent.click(screen.getByRole('radio', { name: 'From' }));
    await waitFor(() => expect(words()).toEqual(said));
    expect(search(r)).toMatchObject({ ap: '/home', bp: '/srv/app/public' });
    // Also after a reload there, and the home folder is still the one asked for the next time.
    await reload(r);
    await waitFor(() => expect(words()).toEqual(said), { timeout: 5000 });
    expect(remembered()).toMatchObject({ a: '' });
    await step(r, { ap: '~' });
    await waitFor(() => expect(search(r).ap).toBe('/home'), { timeout: 5000 });
    expect(await asked()).toContain('/home/nobody');
  }, LONG);

  it('with two panes, a folder the other one read well is no failed opening any more', async () => {
    const r = await renderPage(page, { state: 'home', path: `${A}&files=old&ap=%7E&b=${HANDLE}&bp=%2Fsrv&panes=two`, rules: folderSays(['/home/ada'], answers.pending5xx(502), 1) });
    await lastPath(r, '/home/ada');
    expect(await screen.findByRole('button', { name: /try again/i })).toBeInTheDocument();
    // From is not drawn while To reads the same folder and goes on.
    await userEvent.click(screen.getByRole('radio', { name: 'To' }));
    await step(r, { bp: '/home/ada' });
    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
    await step(r, { bp: '/srv' });
    expect(await screen.findByText('app')).toBeInTheDocument();
    removeItem('/home/ada');
    await refresh(r);
    await userEvent.click(screen.getByRole('radio', { name: 'From' }));
    expect(await screen.findByText('This folder isn\'t there any more.')).toBeInTheDocument();
    await asked();
    expect(search(r)).toMatchObject({ ap: '/home/ada', bp: '/srv' });
    expect(words()).toEqual([]);
  }, LONG);

  it('it is the same', async () => {
    const r = await renderPage(page, { state: 'homeGone', path: '/files' });
    await at(r, '/home', 'ada');
    expect(words()).toHaveLength(1);
    await userEvent.click(screen.getByText('ada'));
    await at(r, '/home/ada', 'notes.txt');
    await openAgain(r);
    await at(r, '/home/ada', 'notes.txt');
    expect(words()).toEqual([]);
  }, LONG);
});
