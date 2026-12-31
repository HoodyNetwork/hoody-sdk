// The new page and storage a person could lose files by: what a connect opens is the connection it made, never one
// guessed from the lists; a removal sends nothing once the person has left, lost the network or opened the storage; a place shows
// and delivers its own waiting files, by the account's and the folder's name; and files that wait keep a page of their own on
// each computer, also after their storage is gone.
// drawn: the forms opened from a place and what follows them only show on the drawn page
import { answers, computerHandle, containersRoute, fixtureWorld, reply, type FixtureRule } from '@core';
import { act, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFiles } from '../fixtures';
import page from '../page';
import { megaClosed, megaOpen, MEGA_FIRST, uploadsWaiting } from '../places.fixtures';
import { storageRules, type StorageFixture } from '../storage/fixtures';
import { connectMade } from '../storage/logic';
import { storageRoutes } from '../storage/routes';

const ATLAS = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const CEDAR = fixtureWorld.computers.find((c) => c.name === 'cedar')!;
const HANDLE = computerHandle(ATLAS);
const ADA = fixtureWorld.account.email;
const MEGA = '5e'.repeat(8);
const DRIVE = 'd4'.repeat(8);
const at = (rest: string) => `/files?a=${HANDLE}&${rest}`;
const HOME = at('ap=%2Fhome%2Fada');

beforeEach(() => resetFiles());
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

type Page = Awaited<ReturnType<typeof renderPage>>;
const search = (r: Page) => r.router.state.location.search as Record<string, string>;
const plain = (s: string | null | undefined) => (s ?? '').replace(/[\u2066-\u2069]/g, '');
const places = () => screen.findByRole('navigation', { name: 'Places' });
const drive = { id: DRIVE, backend_type: 'drive', server: 'drive:generic', connected: true, created_at: '2026-12-01T09:00:00Z', mount_paths: [] };
const later = (ms: number) => act(async () => { await new Promise((done) => setTimeout(done, ms)); });
/** What was sent, as "METHOD /path". */
const sends = () => { const out: { what: string; body: unknown }[] = []; return { out, onSend: (r: { method: string; path: string; body?: unknown }) => { out.push({ what: `${r.method} ${r.path.split('?')[0]}`, body: r.body }); } }; };

describe('what a connect opens', () => {
  /** Connecting is answered with `data`, while somebody else connects Google Drive in another tab. */
  const elsewhere = (data: unknown, seed: Partial<StorageFixture>, onSend: (r: never) => void): FixtureRule[] => {
    let sent = false;
    return [
      reply(storageRoutes.connect, () => { sent = true; return answers.ok({ success: true, message: 'connected', ...(data ? { data } : {}) }); }),
      ...storageRules({ seed, seedOnly: ATLAS.id, onSend: onSend as never, meanwhile: (st) => { if (sent && !st.backends.some((b) => b.id === DRIVE)) st.backends.push(drive as never); } }),
    ];
  };
  const renew = async () => {
    await userEvent.click(await screen.findByRole('button', { name: /^MEGA/ }));
    const form = await screen.findByRole('dialog');
    await userEvent.type(await within(form).findByLabelText(/^User name/), ADA);
    await userEvent.type(within(form).getByLabelText(/^Password/), 'not-a-real-one');
    await userEvent.click(within(form).getByRole('button', { name: 'Next' }));
    const go = await within(form).findByRole('button', { name: 'Connect' });
    await waitFor(() => expect(isOff(go)).toBe(false));
    await userEvent.click(go);
  };
  /** The window's end: it says that the service is in the Files, and leads to its folder. */
  const showFiles = async () => userEvent.click(await screen.findByRole('button', { name: 'Show files' }, { timeout: 10_000 }));

  it('is the connection it answered with, not another one that is new in the list', async () => {
    const { out, onSend } = sends();
    const r = await renderPage(page, { state: 'megaClosed', path: at('place=add'), rules: elsewhere({ id: MEGA }, megaClosed, onSend as never) });
    await renew();
    await showFiles();
    await waitFor(() => expect(search(r).ap).toMatch(/^\/mnt\/hoody\/.*mega/i), { timeout: 10_000 });
    expect(out.filter((x) => x.what === 'POST /api/v1/mounts').map((x) => (x.body as { backend_id: string }).backend_id)).toEqual([MEGA]);
  }, 30_000);

  it('a renewed connection that is open already is shown where it is open, not opened twice', async () => {
    const { out, onSend } = sends();
    const r = await renderPage(page, { state: 'megaOpen', path: at('place=add'), rules: elsewhere({ id: MEGA }, megaOpen, onSend as never) });
    await renew();
    await showFiles();
    await waitFor(() => expect(search(r).ap).toBe(MEGA_FIRST), { timeout: 10_000 });
    expect(out.filter((x) => x.what === 'POST /api/v1/mounts')).toEqual([]);
  }, 30_000);

  it('an answer that names none: nothing is opened, and the person chooses', async () => {
    const { out, onSend } = sends();
    const r = await renderPage(page, { state: 'megaClosed', path: at('place=add'), rules: elsewhere(undefined, megaClosed, onSend as never) });
    await renew();
    const choose = await screen.findByRole('list', { name: 'Which connection is the new one?' }, { timeout: 10_000 });
    await waitFor(() => expect(within(choose).getAllByRole('listitem')).toHaveLength(2));
    expect(out.filter((x) => x.what === 'POST /api/v1/mounts')).toEqual([]);
    expect(search(r).place).toBe('add');
    await userEvent.click(within(choose).getByRole('button', { name: /MEGA/ }));
    await waitFor(() => expect(search(r).place).toBe(`b:${MEGA}`));
  }, 30_000);

  it('only an id is kept of the answer, and only one that is one', () => {
    expect(connectMade({ success: true, data: { id: MEGA, type: 'mega', password: 'x' } })).toEqual({ id: MEGA });
    for (const bad of [undefined, {}, { data: {} }, { data: { id: 'mega' } }, { data: { id: 7 } }, { id: MEGA }]) expect(connectMade(bad)).toBeNull();
  });
});

describe('a removal', () => {
  const OF_MEGA = at(`place=b%3A${MEGA}`);
  /** The lists answer at once until `slow`, then after this long. */
  const rules = (o: { slow: boolean }, onSend: (r: never) => void, seed: Partial<StorageFixture> = megaClosed): FixtureRule[] => {
    const inner = storageRules({ seed, seedOnly: ATLAS.id, onSend: onSend as never });
    return [
      reply(storageRoutes.mounts, () => ({ ...answers.ok({ mounts: [], count: 0 }), ...(o.slow ? { delayMs: 1_200 } : {}) })),
      ...inner,
    ];
  };
  const confirm = async (o: { slow: boolean }) => {
    const button = await screen.findByRole('button', { name: 'Remove…' });
    await waitFor(() => expect(isOff(button)).toBe(false));
    await userEvent.click(button);
    o.slow = true;
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove' }));
  };
  const removed = (out: readonly { what: string }[]) => out.filter((x) => x.what.startsWith('DELETE /api/v1/backends/'));

  it.each(['Remove…', 'Stop showing…'])('asked on one computer (%s), the question never opens for another one with the same storage', async (name) => {
    const { out, onSend } = sends();
    const all: FixtureRule = reply(containersRoute, answers.ok({ data: { computers: fixtureWorld.computers.map((c) => ({ ...c, ...([ATLAS.id, CEDAR.id].includes(c.id) ? { status: 'running' } : {}), has_proxy_permissions: false, proxy_permissions_scope: 'none' })) } }));
    const closed = name === 'Remove…';
    const r = await renderPage(page, { state: closed ? 'megaClosed' : 'megaOpen', path: OF_MEGA, rules: [all, ...storageRules({ seed: closed ? megaClosed : megaOpen, onSend: onSend as never })] });
    const ready = async () => { const b = await screen.findByRole('button', { name }); await waitFor(() => expect(isOff(b)).toBe(false)); return b; };
    await userEvent.click(await ready());
    await screen.findByRole('alertdialog');
    // The same address, the question in it too, now showing the other computer.
    const { win, place } = search(r);
    expect(win).toBeTruthy();
    await act(async () => { r.router.history.push(`/files?${new URLSearchParams({ a: computerHandle(CEDAR), place: place!, win: win! })}`); });
    await waitFor(() => expect(search(r).a).toBe(computerHandle(CEDAR)));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await ready();
    await later(300);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    // Back on the first one the question stands again.
    await act(async () => { r.router.history.back(); });
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(out.filter((x) => /^DELETE /.test(x.what))).toEqual([]);
  }, 30_000);

  it('goes through where nothing came between', async () => {
    const o = { slow: false }, { out, onSend } = sends();
    await renderPage(page, { state: 'megaClosed', path: OF_MEGA, rules: rules(o, onSend as never) });
    await confirm(o);
    await waitFor(() => expect(removed(out)).toHaveLength(1), { timeout: 6_000 });
  }, 20_000);

  it('sends nothing once the person went elsewhere while the lists were read again', async () => {
    const o = { slow: false }, { out, onSend } = sends();
    const r = await renderPage(page, { state: 'megaClosed', path: OF_MEGA, rules: rules(o, onSend as never) });
    await confirm(o);
    await userEvent.click(within(await places()).getByRole('link', { name: 'Home folder' }));
    await waitFor(() => expect(search(r).place).toBeUndefined());
    await later(2_500);
    expect(removed(out)).toEqual([]);
  }, 20_000);

  it('nor after coming back: the press was given up on leaving', async () => {
    const o = { slow: false }, { out, onSend } = sends();
    const r = await renderPage(page, { state: 'megaClosed', path: OF_MEGA, rules: rules(o, onSend as never) });
    await confirm(o);
    await act(async () => { r.router.history.push(HOME); await r.router.load(); });
    await act(async () => { r.router.history.back(); await r.router.load(); });
    await waitFor(() => expect(search(r).place).toBe(`b:${MEGA}`));
    await later(2_500);
    expect(removed(out)).toEqual([]);
  }, 20_000);

  it('holds Open from the press on, so the storage can’t be opened under it', async () => {
    const o = { slow: false }, { out, onSend } = sends();
    await renderPage(page, { state: 'megaClosed', path: OF_MEGA, rules: rules(o, onSend as never) });
    await waitFor(() => expect(isOff(screen.getByRole('button', { name: 'Open' }))).toBe(false));
    await confirm(o);
    expect(isOff(screen.getByRole('button', { name: 'Open' }))).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    await waitFor(() => expect(removed(out)).toHaveLength(1), { timeout: 6_000 });
    expect(out.filter((x) => x.what === 'POST /api/v1/mounts')).toEqual([]);
  }, 20_000);

  it('ends when the network goes away meanwhile, and says that nothing was removed', async () => {
    const o = { slow: false }, { out, onSend } = sends();
    await renderPage(page, { state: 'megaClosed', path: OF_MEGA, rules: rules(o, onSend as never) });
    await confirm(o);
    act(() => { window.dispatchEvent(new Event('offline')); });
    act(() => { window.dispatchEvent(new Event('online')); });
    expect(await screen.findByText(/nothing was removed/, {}, { timeout: 6_000 })).toBeInTheDocument();
    await act(async () => { await Promise.resolve(); });
    expect(removed(out)).toEqual([]);
  }, 20_000);
});

describe('files that wait', () => {
  const item = (id: string, backend: string, mount: string, files: number, o: object = {}) => ({ id: id.repeat(16), backend_id: backend, mount_id: mount, state: 'pending', since: 1_795_600_000, file_count: files, incomplete_count: 0, total_bytes: 1_000, reasons: { upload_failing: files }, deliverable: true, ...o });
  const OF_MEGA = at(`place=m%3Amount_${'9a'.repeat(16)}`);
  const both = { ...uploadsWaiting, held: [...uploadsWaiting.held!, item('2f', DRIVE, 'mount_' + 'd4'.repeat(16), 2) as never] };
  const waiting = async () => (await screen.findByRole('heading', { name: 'Waiting to upload' })).closest('section')!;

  it('the page of a place has its own, and Deliver names the account, the folder and how many it replaces', async () => {
    const { out, onSend } = sends();
    await renderPage(page, { state: 'placesWaiting', path: OF_MEGA, rules: storageRules({ seed: both, seedOnly: ATLAS.id, onSend: onSend as never }) });
    const section = within(await waiting());
    const deliver = await section.findAllByRole('button', { name: /^Deliver/ });
    expect(deliver).toHaveLength(1);
    await userEvent.click(deliver[0]!);
    const ask = await screen.findByRole('alertdialog');
    expect(plain(ask.textContent)).toContain(`Deliver to ${ADA} on MEGA?`);
    expect(plain(ask.textContent)).toMatch(/3 files from .*ada@example\.com on MEGA go to .*replace the files of the same names there/);
    await userEvent.click(within(ask).getByRole('button', { name: 'Deliver' }));
    await waitFor(() => expect(out.map((x) => x.what)).toEqual([`POST /api/v1/pending-uploads/${'1f'.repeat(16)}/deliver`]));
  });

  it('those of a storage that is gone keep a page: the line over the list leads there, and they can be saved or let go', async () => {
    const seed = { backends: [], mounts: [], held: [item('1f', MEGA, '', 3, { deliverable: false }) as never] };
    const r = await renderPage(page, { state: 'placesNone', path: HOME, rules: storageRules({ seed, seedOnly: ATLAS.id }) });
    const nav = await places();
    await userEvent.click(await within(nav).findByRole('link', { name: '3 files could not be uploaded' }));
    await waitFor(() => expect(search(r)).toMatchObject({ a: HANDLE, place: 'waiting' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Files waiting to upload on atlas' })).toBeInTheDocument();
    await userEvent.click(within(await waiting()).getByRole('button', { name: /More|Row actions|Actions/ }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((x) => plain(x.textContent)).join('|')).toMatch(/files/i);
    expect(within(menu).getByRole('menuitem', { name: /^Discard/ })).toBeInTheDocument();
  });

  it('Transfers leads to that page while something waits', async () => {
    const r = await renderPage(page, { state: 'placesWaiting', path: at('tab=transfers') });
    const way = await screen.findByRole('link', { name: 'Show files on atlas' }, { timeout: 8_000 });
    // Said once, and nothing beside it says that there is nothing.
    expect(screen.getAllByText('3 files could not be uploaded').filter((x) => x.closest('nav') === null)).toHaveLength(1);
    expect(screen.queryByText('Nothing is moving')).toBeNull();
    await userEvent.click(way);
    await waitFor(() => expect(search(r).place).toBe('waiting'));
    expect(await waiting()).toBeInTheDocument();
  });

  it('with nothing waiting Transfers says one thing, and the page itself is still there', async () => {
    await renderPage(page, { state: 'placesFive', path: at('tab=transfers') });
    expect(await screen.findByText('Nothing is moving')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Uploads' })).toBeNull();
    expect(screen.queryByText('Nothing waiting to upload')).toBeNull();
  });

  it('that page says so when nothing waits', async () => {
    await renderPage(page, { state: 'placesFive', path: at('place=waiting') });
    expect(await screen.findByText('Nothing is waiting to upload.')).toBeInTheDocument();
  });

  it('a list that can’t be read is said, with a way to try again, never as "nothing"', async () => {
    await renderPage(page, { state: 'placesFive', path: at('place=waiting'), rules: storageRules({ seed: megaOpen, seedOnly: ATLAS.id, lists: (which) => (which === 'held' ? 'fail' : 'ok') }) });
    expect(await within(await waiting()).findByRole('button', { name: /again/i })).toBeInTheDocument();
    expect(screen.queryByText('Nothing is waiting to upload.')).toBeNull();
  });

  it('files in more than one place, or on another computer: the line leads to that computer’s whole list', async () => {
    const computers = fixtureWorld.computers.map((c) => ({ ...c, ...([ATLAS.id, CEDAR.id].includes(c.id) ? { status: 'running' } : {}), has_proxy_permissions: false, proxy_permissions_scope: 'none' }));
    const r = await renderPage(page, { state: 'placesFive', path: HOME, rules: [reply(containersRoute, answers.ok({ data: { computers } })), ...storageRules({ seed: both, seedOnly: CEDAR.id })] });
    const nav = await places();
    await userEvent.click(await within(nav).findByRole('link', { name: '5 files could not be uploaded' }, { timeout: 6_000 }));
    await waitFor(() => expect(search(r)).toMatchObject({ a: expect.stringMatching(/^cedar\./) as string, place: 'waiting' }));
    expect(await within(await waiting()).findAllByRole('button', { name: /^Deliver/ })).toHaveLength(2);
  }, 20_000);

  it('Remove says what happens to them before anybody presses it', async () => {
    const seed = { ...megaClosed, held: [item('1f', MEGA, '', 2) as never] };
    await renderPage(page, { state: 'megaClosed', path: at(`place=b%3A${MEGA}`), rules: storageRules({ seed, seedOnly: ATLAS.id }) });
    const button = await screen.findByRole('button', { name: 'Remove…' });
    await waitFor(() => expect(isOff(button)).toBe(false));
    await userEvent.click(button);
    expect(plain((await screen.findByRole('alertdialog')).textContent)).toContain('2 files have not reached the service yet. They stay on atlas');
  });
});
