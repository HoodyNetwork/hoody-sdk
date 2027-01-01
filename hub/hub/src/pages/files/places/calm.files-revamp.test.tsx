// The new page says only what matters, once, and where it belongs: a line over the list only while files wait or did
// not get through, on whichever computer; one menu for the folder; why a strangely named folder doesn't open, with the way out in
// its row; and both of two panes named the same way.
// drawn: what is said once and not twice over the list, the header and the folder is only known to the drawn page
import { answers, computerHandle, containersRoute, fixtureSession, fixtureWorld, reply, type FixtureRule } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LONG_DIR, TOO_LONG_NAME } from '../deep.fixtures';
import { resetFiles, seen } from '../fixtures';
import type { Entry } from '../logic';
import page from '../page';
import { fivePlaces, MEGA_FIRST, uploadsWaiting } from '../places.fixtures';
import { storageRules } from '../storage/fixtures';
import { oddOf } from './odd';

const ATLAS = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const CEDAR = fixtureWorld.computers.find((c) => c.name === 'cedar')!;
const FJORD = fixtureWorld.computers.find((c) => c.name === 'fjord')!;
const HANDLE = computerHandle(ATLAS);
const HOME = `/files?a=${HANDLE}&ap=%2Fhome%2Fada`;
const MEGA = `/files?a=${HANDLE}&ap=${encodeURIComponent(MEGA_FIRST)}`;
const TRANSFERS = `/files?a=${HANDLE}&tab=transfers`;

beforeEach(() => resetFiles());
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

type Page = Awaited<ReturnType<typeof renderPage>>;
const search = (r: Page) => r.router.state.location.search as Record<string, string>;
const plain = (s: string | null | undefined) => (s ?? '').replace(/[\u2066-\u2069]/g, '');
const phone = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: /width|coarse|hover: none/.test(q), media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }));
const places = () => screen.findByRole('navigation', { name: 'Places' });
const region = (name: string) => screen.findByRole('region', { name });
/** What the line over the list says, whole; '' without one. */
const line = async () => {
  const a = (await places()).querySelector<HTMLElement>('[data-uploads] a');
  // Its name alone: the second line and the sign are hidden from it.
  const own = a?.cloneNode(true) as HTMLElement | undefined;
  own?.querySelectorAll('[aria-hidden=true], [hidden]').forEach((x) => x.remove());
  return a ? plain(`${own?.textContent ?? ''} | ${document.getElementById(a.getAttribute('aria-describedby') ?? '')?.textContent ?? ''}`) : '';
};
/** These computers run; the others are as the sample has them. */
const running = (...ids: string[]): FixtureRule => reply(containersRoute, answers.ok({ data: { computers: fixtureWorld.computers.map((c) => ({ ...c, ...(ids.includes(c.id) ? { status: 'running' } : {}), has_proxy_permissions: false, proxy_permissions_scope: 'none' })) } }));

describe('the line over the list', () => {
  it('is not there while nothing waits: no line, no button to check', async () => {
    const asked: string[] = [];
    await renderPage(page, { state: 'placesFive', path: HOME, rules: [running(ATLAS.id, CEDAR.id), ...storageRules({ seed: fivePlaces, seedOnly: ATLAS.id, onRead: (r) => { asked.push(r.target?.container.id ?? ''); } })] });
    const nav = await places();
    await within(nav).findByRole('link', { name: 'MEGA' });
    await waitFor(() => expect(asked.filter((x) => x === CEDAR.id)).toHaveLength(3));
    expect(nav.querySelector('[data-uploads]')).toBeNull();
    expect(within(nav).queryByText(/uploads? not checked|waiting to upload/i)).toBeNull();
    expect(within(nav).queryByRole('button', { name: /check/i })).toBeNull();
  });

  it('nor while files are only on their way: their place and Transfers have the mark', async () => {
    const seed = { ...fivePlaces, mounts: fivePlaces.mounts!.map((m) => (m.mount_path === MEGA_FIRST ? { ...m, uploads: { state: 'busy', dirty: 2, open_handles: 0 } } : m)) };
    await renderPage(page, { state: 'placesFive', path: HOME, rules: storageRules({ seed, seedOnly: ATLAS.id }) });
    const nav = await places();
    const mega = await within(nav).findByRole('link', { name: 'MEGA' });
    await waitFor(() => expect(mega.querySelector('[data-sign=upload]')).not.toBeNull());
    expect(nav.querySelector('[data-uploads]')).toBeNull();
  });

  it('says what waits on a computer nobody opened, and leads there', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: HOME, rules: [running(ATLAS.id, CEDAR.id), ...storageRules({ seed: uploadsWaiting, seedOnly: CEDAR.id })] });
    await waitFor(async () => expect(await line()).toBe('3 files could not be uploaded | MEGA on cedar'));
    await userEvent.click((await places()).querySelector<HTMLElement>('[data-uploads] a')!);
    await waitFor(() => expect(search(r)).toMatchObject({ a: expect.stringMatching(/^cedar\./) as string, place: expect.stringMatching(/^m:mount_/) as string }));
  });

  it('the others are asked by reads alone, one computer after the other, once the open one has answered', async () => {
    const asked: string[] = [];
    await renderPage(page, { state: 'placesFive', path: HOME, latency: 'normal', rules: [running(ATLAS.id, CEDAR.id, FJORD.id), ...storageRules({ seed: fivePlaces, seedOnly: ATLAS.id, onRead: (r) => { asked.push(`${r.method} ${r.target?.container.id ?? ''}`); } })] });
    await waitFor(() => expect(asked.filter((x) => !x.includes(ATLAS.id))).toHaveLength(6), { timeout: 8_000 });
    expect(asked.every((x) => x.startsWith('GET '))).toBe(true);
    const order = asked.map((x) => x.slice(4));
    const first = order.slice(0, 3);
    expect(new Set(first)).toEqual(new Set([ATLAS.id]));
    const rest = order.filter((x) => x !== ATLAS.id);
    expect(new Set(rest.slice(0, 3)).size).toBe(1);
    expect(new Set(rest.slice(3)).size).toBe(1);
    // Nothing else is asked of a computer that is not open: no folder, no agent, no shares.
    expect(seen.some((x) => x.startsWith('cedar:') || x.startsWith('fjord:'))).toBe(false);
  }, 15_000);

  it('they are asked again after a while, not all the time', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const asked: string[] = [];
    await renderPage(page, { state: 'placesFive', path: HOME, rules: [running(ATLAS.id, CEDAR.id), ...storageRules({ seed: fivePlaces, seedOnly: ATLAS.id, onRead: (r) => { if (r.target?.container.id === CEDAR.id) asked.push(r.path); } })] });
    await places();
    await waitFor(() => expect(asked).toHaveLength(3));
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    // The clock goes on by this much; the page looks at it every half minute.
    const later = (ms: number) => act(async () => { vi.setSystemTime(Date.now() + ms - 31_000); await vi.advanceTimersByTimeAsync(31_000); });
    await later(200_000);
    expect(asked).toHaveLength(3);
    await later(160_000);
    await waitFor(() => expect(asked).toHaveLength(6));
  }, 40_000);
});

describe('what could not be checked', () => {
  it('stands under Transfers: computers that don’t run, and whatever gave no answer', async () => {
    await renderPage(page, { state: 'placesFive', path: TRANSFERS, rules: [running(ATLAS.id), ...storageRules({ seed: fivePlaces, seedOnly: ATLAS.id, lists: (which) => (which === 'held' ? 'fail' : 'ok') })] });
    const off = await screen.findByText(/are off, so their uploads are not checked\.$/);
    expect(plain(off.textContent)).toBe('cedar, fjord are off, so their uploads are not checked.');
    // The open computer's silence is said once, on the row that leads to where it is asked again.
    const way = await screen.findByRole('link', { name: 'Show files on atlas' });
    expect(within(way.closest('li')!).getByText('No answer yet about waiting uploads')).toBeInTheDocument();
    expect(screen.queryByText(/^No answer about waiting uploads: /)).toBeNull();
    expect((await places()).querySelector('[data-uploads]')).toBeNull();
  });

  it('and on the page of the computer that doesn’t run', async () => {
    await renderPage(page, { state: 'megaOpen', path: '/files?a=cedar.00c3' });
    expect(await screen.findByText('Files that were still uploading show up here once cedar runs again.')).toBeInTheDocument();
  });

  it('the page before says neither', async () => {
    await renderPage(page, { state: 'megaOpen', path: '/files?files=old&a=cedar.00c3' });
    expect(await screen.findByText(/Start cedar to see its files/)).toBeInTheDocument();
    expect(screen.queryByText(/wait to be uploaded/)).toBeNull();
  });
});

describe('one menu for the folder', () => {
  const items = (m: HTMLElement) => within(m).getAllByRole('menuitem').map((x) => plain(x.querySelector('[slot=label]')?.textContent ?? x.textContent));

  it('one pane: a single "More", in the page’s header, with what was in both', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await renderPage(page, { state: 'placesFive', path: MEGA });
    await screen.findByText('budget.xlsx');
    const more = screen.getAllByRole('button', { name: /^More/ });
    expect(more).toHaveLength(1);
    expect((await screen.findByRole('heading', { level: 1, name: 'MEGA' })).closest('header')).toContainElement(more[0]!);
    await userEvent.click(more[0]!);
    const m = await screen.findByRole('menu');
    expect(items(m)).toEqual(expect.arrayContaining([expect.stringMatching(/^Copy folder path/), expect.stringMatching(/^Open in a tab of its own/), expect.stringMatching(/^Use with your agent/)]));
    // The settings of the storage that is open are behind it too.
    expect(items(m).filter((x) => x.startsWith('Manage'))).toHaveLength(1);
    await userEvent.click(within(m).getByRole('menuitem', { name: /^Open in a tab of its own/ }));
    expect(String(open.mock.calls[0]![0])).toContain(encodeURI(MEGA_FIRST));
  });

  it('two panes: one, in the page’s header, for the folder of the pane in use', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await renderPage(page, { state: 'placesFive', path: `${MEGA}&panes=two&b=${HANDLE}&bp=%2Fsrv%2Fapp` });
    await screen.findByText('budget.xlsx');
    await screen.findByText('server.js');
    // A press in the pane makes it the one in use (a press on a file would open its preview over the page).
    await userEvent.click(within(await region('Right pane')).getByRole('button', { name: 'Refresh' }));
    const more = screen.getAllByRole('button', { name: /^More(?! actions)/ });
    expect(more).toHaveLength(1);
    await userEvent.click(more[0]!);
    await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: /^Open in a tab of its own/ }));
    expect(String(open.mock.calls[0]![0])).toMatch(/\/srv\/app$/);
  });

  it('a computer that doesn’t run still has it, and the page before has its menu as ever', async () => {
    const r = await renderPage(page, { state: 'megaOpen', path: '/files?a=cedar.00c3' });
    await screen.findByText(/Start cedar to see its files/);
    await userEvent.click(within((await screen.findByRole('heading', { level: 1, name: 'Disk of cedar' })).closest('header')!).getByRole('button', { name: /^More/ }));
    expect(items(await screen.findByRole('menu')).at(-1)).toMatch(/^Use with your agent/);
    await userEvent.keyboard('{Escape}');
    await act(async () => { r.router.history.push(`/files?files=old&a=${HANDLE}&ap=%2Fsrv%2Fapp`); await r.router.load(); });
    await screen.findByText('server.js');
    await userEvent.click(within(await region('Left pane')).getByRole('button', { name: 'More' }));
    expect(items(await screen.findByRole('menu')).some((x) => /^(Open in a tab of its own|Use with your agent)/.test(x))).toBe(false);
  });
});

describe('a folder with a strange name', () => {
  const row = async (name: RegExp) => (await within(await region('Left pane')).findByText(name)).closest<HTMLElement>('[role=row], tr')!;

  it('says why in its own row, in plain words, and has the way out as a button', async () => {
    await renderPage(page, { state: 'placesFive', path: HOME });
    const broken = await row(/^caf/);
    expect(plain(broken.textContent)).toContain('Its name has a broken character.');
    const tab = await row(/^tab\\x09dir$/);
    expect(plain(tab.textContent)).toContain('Its name has a broken character.');
    // A file with such a name too; one with a usual name says nothing, and a % is a usual name.
    expect(plain((await row(/^bell/)).textContent)).toContain('Its name has a broken character.');
    expect(plain((await row(/^odd%dir$/)).textContent)).not.toMatch(/Rename|can't open/);
    expect(plain((await row(/^notes\.txt$/)).textContent)).not.toMatch(/Rename/);
    expect(screen.queryByText(/Can't act on this|Can't open here yet/)).toBeNull();
    await userEvent.click(within(tab).getByRole('button', { name: 'Rename in a terminal' }));
    // The same drawer as Open terminal here; its code comes only now.
    expect(await screen.findByRole('dialog', {}, { timeout: 20_000 })).toHaveTextContent(/terminal/i);
  }, 40_000);

  it('where nothing can be run or changed it says why, and promises nothing', async () => {
    await renderPage(page, { state: 'placesFive', path: HOME, rules: [fixtureSession({ kind: 'token', caps: ['computers.read'] })] });
    const tab = await row(/^tab\\x09dir$/);
    expect(plain(tab.textContent)).toContain('Its name has a broken character.');
    expect(plain(tab.textContent)).not.toMatch(/Rename/);
    expect(within(tab).queryByRole('button', { name: /Rename/ })).toBeNull();
  });

  it('the page before keeps its short word', async () => {
    await renderPage(page, { state: 'placesFive', path: `/files?files=old&a=${HANDLE}&ap=%2Fhome%2Fada` });
    expect(await screen.findByText("Can't act on this")).toBeInTheDocument();
    expect(screen.getByText("Can't open here yet")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rename in a terminal' })).toBeNull();
  });

  it('the reason fits the name', () => {
    const e = (name: string, dir = true): Entry => ({ name, dir, size: null, modified: null, lossy: name.includes('\ufffd') });
    expect(oddOf('/home/ada', e('caf\ufffd'))).toEqual({ why: 'lossy', way: 'rename' });
    for (const n of ['100%', 'a\\b', '\\a']) expect(oddOf('/home/ada', e(n)), n).toBeNull();
    expect(oddOf('/', e('\\a'))).toEqual({ why: 'name', way: 'rename', sign: '\\' });
    expect(oddOf('/', e('stat'))).toEqual({ why: 'alias', way: 'outside' });
    expect(oddOf('/1/2/3/4/5/6/7/8', e('9'))).toBeNull();
    // A path no computer can name; of a file that is said by its actions, not in its row.
    expect(oddOf(LONG_DIR, e(TOO_LONG_NAME))).toEqual({ why: 'long', way: null });
    expect(oddOf(LONG_DIR, e(TOO_LONG_NAME, false))).toBeNull();
    expect(oddOf('/home/ada', e('notes.txt', false))).toBeNull();
  });
});

describe('two panes', () => {
  it('both name the computer and the path, in the same way', async () => {
    await renderPage(page, { state: 'placesFive', path: `${HOME}&panes=two&b=${HANDLE}&bp=%2Fsrv%2Fapp` });
    await screen.findByText('notes.txt');
    await screen.findByText('server.js');
    const bar = async (name: string) => {
      const pane = within(await region(name));
      return { computer: plain(pane.getAllByRole('button', { name: /atlas/ })[0]!.textContent).replace(/ +(Left|Right) pane: computer$/, ''), crumbs: [...pane.getByRole('list', { name: 'Path' }).querySelectorAll('[data-path-piece]')].map((x) => plain(x.textContent)) };
    };
    const left = await bar('Left pane');
    const right = await bar('Right pane');
    expect(left.computer).toBe('atlas');
    expect(right.computer).toBe(left.computer);
    expect(left.crumbs).toEqual(['/', 'home', 'ada']);
    expect(right.crumbs).toEqual(['/', 'srv', 'app']);
  });

  it('one pane names the computer once, before its path', async () => {
    await renderPage(page, { state: 'placesFive', path: HOME });
    await screen.findByText('notes.txt');
    expect(within(await region('Left pane')).getAllByRole('button', { name: /atlas/ })).toHaveLength(1);
  });
});

describe('on a phone', () => {
  it('the header is the name, the one menu, the questions and Upload; the menu starts with the way to all places, and has Manage', async () => {
    phone();
    const r = await renderPage(page, { state: 'placesFive', path: MEGA });
    await screen.findByText('budget.xlsx');
    const more = screen.getAllByRole('button', { name: /^More/ });
    expect(more).toHaveLength(1);
    expect(within((await screen.findByRole('heading', { level: 1, name: 'MEGA' })).closest('header')!).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? plain(b.textContent)).filter((x) => x !== 'MEGA')).toEqual(['More', 'Questions', 'Upload']);
    await userEvent.click(more[0]!);
    const menu = within(await screen.findByRole('menu'));
    expect(plain(menu.getAllByRole('menuitem')[0]!.textContent)).toMatch(/^All places/);
    await userEvent.click(menu.getByRole('menuitem', { name: /^Manage/ }));
    await waitFor(() => expect(search(r).place).toMatch(/^m:mount_/));
  });

  it('what waits on another computer stands over the list there too', async () => {
    phone();
    await renderPage(page, { state: 'placesFive', path: `${HOME}&place=list`, rules: [running(ATLAS.id, CEDAR.id), ...storageRules({ seed: uploadsWaiting, seedOnly: CEDAR.id })] });
    expect(await screen.findByRole('link', { name: '3 files could not be uploaded' })).toBeInTheDocument();
  });
});
