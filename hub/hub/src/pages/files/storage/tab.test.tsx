// The Storage tab as the user meets it, on real core (fixture transport): the lists, add with secrets that never
// stay (no prefill; cleared on send, close and failure; never in storage or the query cache; a private key masked),
// open as folder, close folder, remove (refused while a folder is open), and the unknown-outcome rule for every change (one send; an
// unknown outcome held until a fresh list proves it or a warned Dismiss of the shown hold; never shown as failed;
// another sender's hold read-only).
import { bootFixtureCore, coreSource, heldChanges, queryClient, subjectOf, targetOf, useRunner, type FixtureRequest, type Subject } from '@core';
import kitStrings from '@kit/strings.en.json';
// eslint-disable-next-line no-restricted-imports -- a test harness for the tab, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness: the tables read the URL; not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONNECT_LOCK, useConnect, type ConnectVars } from './data';
import { storageRules, type StorageFixture, type StorageOpts } from './fixtures';
import { storageRoutes } from './routes';
import { StorageTab, type StorageComputer, type StorageRow } from './StorageTab';
import { interpolate } from '@kit';
import strings from './strings.en.json';
import { choose, connect, dlg } from './testing.add';

/** The tables read the URL (kit DataTable): the tab renders inside a memory router. */
const routed = (node: ReactElement) => <RouterProvider router={createRouter({ routeTree: createRootRoute({ component: () => node }), history: createMemoryHistory({ initialEntries: ['/'] }) })} />;
/** A row's ⋯ menu item (the menu opens first). */
async function menuItem(row: HTMLElement, label: string | RegExp) {
  if (screen.queryByRole('menu')) {
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  }
  await userEvent.click(within(row).getByRole('button', { name: kitStrings['table.rowActions'] }));
  return within(await screen.findByRole('menu')).getByRole('menuitem', { name: typeof label === 'string' ? new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) : label });
}
const C = { id: 'c'.repeat(24), name: 'atlas', status: 'running', project_id: 'p'.repeat(24), server_id: 's'.repeat(24), server_name: 'n12' } as StorageComputer;
const SECRET = 'wJalrXUtnFEMI-K7MDENG-bPxRfiCYEXAMPLEKEY';
const B1 = 'a'.repeat(16);
const M1 = 'mount_' + 'b'.repeat(32);
const seed = (mounted = false): Partial<StorageFixture> => ({
  backends: [{ id: B1, backend_type: 'sftp', server: 'sftp:generic', user: 'deploy', connected: true, created_at: '2026-10-24T06:00:00Z', mount_paths: [] }],
  mounts: mounted ? [{ id: M1, backend_id: B1, mount_path: '/mnt/hoody/box', label: 'Backups box', status: 'active' }] : [],
});

/** Add storage once it can be pressed: it waits, off with its reason, until the storage list is read whole. */
async function addButton() {
  // The card's head is drawn again once the lists are read: the button is looked up afresh until it is on.
  return waitFor(() => {
    const b = screen.getByRole('button', { name: strings.add });
    expect(b).not.toHaveAttribute('aria-disabled', 'true');
    return b;
  });
}
function boot(o: StorageOpts = {}) {
  const sent: FixtureRequest[] = [];
  bootFixtureCore({ rules: storageRules({ ...o, onSend: (r) => sent.push(r) }) });
  return sent;
}
const mount = (c: StorageComputer = C, canWrite = true) => render(routed(<QueryClientProvider client={queryClient}><StorageTab computer={c} canWrite={canWrite} /></QueryClientProvider>));
/** The storage table (one row per storage; an open folder is that row's columns). The name is kept for reading. */
const list = (_name?: string) => document.getElementById('storage')!;
const findSec = async () => { await waitFor(() => expect(document.querySelector('#storage [data-row-id]')).not.toBeNull()); return list(); };
/** The row of a storage, or of a folder by its label ("<label> at <path>"). */
const rowOf = (_name: string, text: string) => within(list()).getAllByText((_c, el) => !!el && el.children.length === 0 && (el.textContent === text || (el.textContent ?? '').startsWith(`${text} at `))).map((e) => e.closest<HTMLElement>('[data-row-id]')).find(Boolean)!;
/** True when a control is off (a disabled button or menu item). */
const isOff = (el: HTMLElement) => el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true';
/** A row's control: its inline button when drawn, else its ⋯ menu item (Open as folder sits in the menu once a folder is open). */
async function ctl(row: HTMLElement, key: 'row.mount' | 'row.remove' | 'm.unmount' | 'row.test') {
  if (screen.queryByRole('menu')) {
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  }
  const inline = within(row).queryAllByRole('button').find((b) => (b.textContent ?? '').trim() === strings[key]);
  if (inline) return inline;
  return menuItem(row, key === 'row.mount' ? /^Open as folder: / : strings[key]);
}
async function fillS3(secret = SECRET) {
  await userEvent.click(await addButton());
  await choose('Amazon S3');
  await userEvent.type(within(dlg()).getByLabelText(new RegExp(strings['f.access_key_id'])), 'AKIDEXAMPLE');
  await userEvent.type(within(dlg()).getByLabelText(new RegExp(strings['f.secret_access_key'])), secret);
}
/** Everything the browser keeps, and everything in the query and mutation caches, as text. */
function kept(): string {
  // eslint-disable-next-line no-restricted-globals -- the test reads what the browser keeps, to prove no secret is stored
  const ls = Object.keys(localStorage).map((k) => `${k}=${localStorage.getItem(k)}`).join('\n');
  // eslint-disable-next-line no-restricted-globals -- the test reads what the browser keeps, to prove no secret is stored
  const ss = Object.keys(sessionStorage).map((k) => `${k}=${sessionStorage.getItem(k)}`).join('\n');
  const q = JSON.stringify(queryClient.getQueryCache().getAll().map((x) => [x.queryKey, x.state.data]));
  const m = JSON.stringify(queryClient.getMutationCache().getAll().map((x) => x.state.variables));
  return [ls, ss, q, m].join('\n');
}
async function sha256(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}

afterEach(() => {
  cleanup();
  queryClient.clear();
  // eslint-disable-next-line no-restricted-globals -- the test reads what the browser keeps, to prove no secret is stored
  localStorage.clear();
});

describe('storage tab', () => {
  it('a page may draw the rows itself: it gets each with its state, its words and every action, and the totals and the lede go; an empty list stays this one\'s', async () => {
    const got: StorageRow[][] = [];
    const draw = (rows: readonly StorageRow[]) => { got.push([...rows]); return <p>drawn by the page</p>; };
    const tab = () => render(routed(<QueryClientProvider client={queryClient}><StorageTab computer={C} canWrite draw={draw} /></QueryClientProvider>));
    boot({ seed: seed(true) });
    const view = tab();
    expect(await screen.findByText('drawn by the page')).toBeInTheDocument();
    await waitFor(() => expect(got.at(-1)).toMatchObject([{ type: 'sftp', state: 'open', stateText: strings['m.active'] }]));
    // The name and the words the Files page has for it (places/storageName.ts); where the folder lies is only in Copy path.
    expect(got.at(-1)![0]).toMatchObject({ name: 'Backups box' });
    expect(String(got.at(-1)![0]!.note)).toMatch(/^deploy/);
    expect(String(got.at(-1)![0]!.note)).not.toContain('/');
    expect(got.at(-1)![0]!.actions.flatMap((a) => (a === '-' ? [] : [a.id.split(':')[0]]))).toEqual(['open', 'copy-path', 'check', 'test', 'close', 'remove']);
    // A test's answer stands beside the state, never in its words, and only once it was asked for.
    expect(got.at(-1)![0]!.test).toBeUndefined();
    act(() => { for (const a of got.at(-1)![0]!.actions) if (a !== '-' && a.id === 'test') a.onAction?.(); });
    await waitFor(() => expect(got.at(-1)![0]).toMatchObject({ stateText: strings['m.active'], test: { word: 'connected', text: strings['test.pill.connected'] } }));
    expect(document.querySelector('#storage [data-row-id]')).toBeNull();
    expect(document.getElementById('storage-glance')).toBeNull();
    expect(screen.queryByText(interpolate(strings.lede, { name: 'atlas' }))).toBeNull();
    expect(screen.getByRole('button', { name: strings.add })).toBeInTheDocument();
    view.unmount();
    queryClient.clear();
    boot();
    tab();
    expect(await screen.findByText(strings['backends.empty'])).toBeInTheDocument();
    expect(screen.queryByText('drawn by the page')).toBeNull();
  });

  it('lists connected storage and folders, and the window says where keys are kept', async () => {
    boot({ seed: seed(true) });
    mount();
    expect(await screen.findByText('deploy on SFTP server')).toBeInTheDocument();
    expect(within(list()).getByText('Backups box at /mnt/hoody/box')).toBeInTheDocument();
    // Once nothing is missing any more: until then the footer names what is.
    await fillS3();
    expect(within(dlg()).getByText(strings['add.keys'].replace('{{name}}', 'atlas'))).toBeInTheDocument();
  });

  it('a connect whose answer was lost is never failed or resent, keeps no trace of the key, and stays held though the list shows it', async () => {
    const sent = boot({ appliedThenLost: true });
    mount();
    await fillS3();
    await connect();
    // A list row cannot say which connect made it (another one of the same kind looks the same): held, not proved.
    expect(await within(dlg()).findByText(strings['held.connect'].replace('{{name}}', 'Amazon S3'))).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(await within(await findSec()).findByText(strings['prov.s3'])).toBeInTheDocument();
    expect(screen.getByText(strings['held.connect'].replace('{{name}}', strings['prov.s3']))).toBeInTheDocument();
    expect(screen.queryByText(/didn.t go through|failed/i)).toBeNull();
    // Nothing derived from the key is kept: not the key, not its digest. The send's variables leave the mutation
    // cache once the send settles.
    await waitFor(() => expect(kept()).not.toContain(SECRET));
    expect(kept()).not.toContain(await sha256(SECRET));
    expect(sent).toHaveLength(1);
  });

  it('an unknown connect that nothing proves stays held after the form closes, and only a warned Dismiss frees it', async () => {
    const sent = boot({ pending: true });
    const view = mount();
    await fillS3();
    await connect();
    await within(dlg()).findByText(strings['held.connect'].replace('{{name}}', 'Amazon S3'));
    // The kept hold is named by the computer alone: its digest is of {computer}, never of the keys.
    // eslint-disable-next-line no-restricted-globals -- the test reads what the browser keeps, to prove no secret is stored
    const records = JSON.parse(localStorage.getItem('hub.v3.changes') ?? '[]') as Array<{ id: string; keyBytes?: string }>;
    expect(records).toHaveLength(1);
    expect(records[0]!.id.split('\u0000').pop()).toBe(await sha256(JSON.stringify({ computer: C.id })));
    // No digest of the variables rides with it (they hold the key), and no hash of the key is anywhere kept.
    expect(records[0]).not.toHaveProperty('keyBytes');
    expect(kept()).not.toContain(await sha256(SECRET));
    await waitFor(() => expect(kept()).not.toContain(SECRET));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    view.unmount();
    mount();
    const text = strings['held.connect'].replace('{{name}}', strings['prov.s3']);
    expect(await screen.findByText(text)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['held.check'] }));
    expect(screen.getByText(text)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['held.dismiss'] }));
    expect(await screen.findByText(strings['held.dismissBodyConnect'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['held.dismissGo'] }));
    await waitFor(() => expect(screen.queryByText(text)).toBeNull());
    expect(sent).toHaveLength(1);
  });

  it('opens storage as a folder under a unique name, once', async () => {
    const sent = boot({ seed: seed() });
    mount();
    await screen.findByText('deploy on SFTP server');
    // Not open yet: Open as folder is the row's one visible button (its name says which storage).
    const open = within(rowOf(strings['backends.title'], 'deploy on SFTP server')).getByRole('button', { name: /^Open as folder: / });
    expect(open).toHaveTextContent(strings['row.mount']);
    await userEvent.click(open);
    const field = within(dlg()).getByLabelText(new RegExp(strings['mount.label']));
    expect(dlg()).toHaveTextContent(interpolate(strings['mount.lede'], { name: 'atlas' }));
    expect(dlg()).toHaveTextContent(interpolate(strings['mount.labelHelp'], { name: 'atlas' }));
    expect(field).toHaveValue('deploy on SFTP server');
    // A name stops at the 64 characters the rule allows: a longer one was an error that spoke only of unique names.
    expect(field).toHaveAttribute('maxlength', '64');
    await userEvent.click(within(dlg()).getByRole('button', { name: strings['mount.go'] }));
    // The suggested name is the row's title: before the path it is not said again.
    expect(await within(await findSec()).findByText(/^\/mnt\/hoody\/deploy-on-sftp-server-[0-9a-f]{16}$/)).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).toMatchObject({ backend_id: B1, label: 'deploy on SFTP server' });
    // Its own folder, made once for this press: the name made plain plus a random part.
    expect((sent[0]!.body as { mount_path: string }).mount_path).toMatch(/^deploy-on-sftp-server-[0-9a-f]{16}$/);
  });

  it('a lost mount still opening proves nothing: held', async () => {
    const sent = boot({ seed: seed(), appliedThenLost: true, mountStatus: 'mounting' });
    mount();
    await screen.findByText('deploy on SFTP server');
    await userEvent.click(await ctl(rowOf(strings['backends.title'], 'deploy on SFTP server'), 'row.mount'));
    await userEvent.click(within(dlg()).getByRole('button', { name: strings['mount.go'] }));
    expect(await within(dlg()).findByText(strings['held.mount'].replace('{{name}}', 'deploy on SFTP server'))).toBeInTheDocument();
    expect(sent).toHaveLength(1);
  });

  it('a mount whose answer was lost is proved by the folder name in the fresh list, never resent', async () => {
    const sent = boot({ seed: seed(), appliedThenLost: true });
    mount();
    await screen.findByText('deploy on SFTP server');
    await userEvent.click(await ctl(rowOf(strings['backends.title'], 'deploy on SFTP server'), 'row.mount'));
    await userEvent.click(within(dlg()).getByRole('button', { name: strings['mount.go'] }));
    expect(await within(await findSec()).findByText(/^\/mnt\/hoody\/deploy-on-sftp-server-[0-9a-f]{16}$/)).toBeInTheDocument();
    expect(screen.queryByText(strings['held.mount'].replace('{{name}}', 'deploy on SFTP server'))).toBeNull();
    expect(sent).toHaveLength(1);
  });

  it('an unknown mount that nothing proves stays held and offers no second send', async () => {
    const sent = boot({ seed: seed(), pending: true });
    mount();
    await screen.findByText('deploy on SFTP server');
    await userEvent.click(await ctl(rowOf(strings['backends.title'], 'deploy on SFTP server'), 'row.mount'));
    await userEvent.click(within(dlg()).getByRole('button', { name: strings['mount.go'] }));
    const text = strings['held.mount'].replace('{{name}}', 'deploy on SFTP server');
    expect(await within(dlg()).findByText(text)).toBeInTheDocument();
    expect(within(dlg()).queryByRole('button', { name: strings['mount.go'] })).toBeNull();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(isOff(await ctl(rowOf(strings['backends.title'], 'deploy on SFTP server'), 'row.mount'))).toBe(true);
    expect(sent).toHaveLength(1);
  });

  it('two entries of the same kind and account are told apart by their ID, in the row and in the Remove question', async () => {
    const B2 = 'f'.repeat(10) + 'b2b2b2';
    boot({ seed: { backends: [...seed().backends!, { id: B2, backend_type: 'sftp', server: 'sftp:generic', user: 'deploy', connected: true, created_at: '2026-10-24T06:01:00Z', mount_paths: [] }], mounts: [] } });
    mount();
    const named = (id: string) => strings['row.nameId'].replace('{{name}}', 'deploy on SFTP server').replace('{{id}}', id);
    await screen.findByText(named('aaaaaa'));
    const rows = [B1, B2].map((id) => list().querySelector<HTMLElement>(`[data-row-id="b:${id}"]`)!);
    expect(within(rows[0]!).getByText(named('aaaaaa'))).toBeInTheDocument();
    expect(within(rows[1]!).getByText(named('b2b2b2'))).toBeInTheDocument();
    await userEvent.click(await ctl(rows[1]!, 'row.remove'));
    expect(await screen.findByRole('heading', { name: /b2b2b2/ })).toBeInTheDocument();
  });

  it('the Dismiss words for a lost connect claim nothing the list or Test cannot prove', () => {
    // A row cannot be tied to this send (another connect makes the same row) and Test checks the details stored now.
    for (const k of ['held.dismissBodyConnect', 'held.dismissBodyToken'] as const) {
      expect(strings[k]).not.toMatch(/(it|this) went through/i);
      expect(strings[k]).toMatch(/can.t tell whether/);
      expect(strings[k]).toMatch(/stays unknown/);
      // Whether connecting again reuses the entry depends on the details (a named account, the refresh token): never promised.
      expect(strings[k]).not.toMatch(/keeps one entry|makes its own entry/);
      expect(strings[k]).toMatch(/may update the existing entry or add another/);
    }
  });

  it('a backend with an open folder cannot be removed, and says to close the folder first', async () => {
    boot({ seed: seed(true) });
    mount();
    await screen.findByText('deploy on SFTP server');
    const row = rowOf(strings['backends.title'], 'deploy on SFTP server');
    expect(isOff(await ctl(row, 'row.remove'))).toBe(true);
    // The reason stands under the item in the menu.
    expect(within(screen.getByRole('menu')).getByText(strings['row.removeBlocked'])).toBeInTheDocument();
  });

  it('closing a folder asks first, naming it, sends once, and the fresh list shows it gone', async () => {
    const sent = boot({ seed: seed(true) });
    mount();
    await within(await findSec()).findByText('Backups box at /mnt/hoody/box');
    await userEvent.click(await ctl(rowOf(strings['backends.title'], 'Backups box'), 'm.unmount'));
    expect(await screen.findByText(strings['unmount.title'].replace('{{name}}', 'Backups box'))).toBeInTheDocument();
    expect(screen.getByRole('alertdialog')).toHaveTextContent(interpolate(strings['unmount.body'], { path: '/mnt/hoody/box', name: 'atlas' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: strings['unmount.go'] }));
    // The storage stays, no longer open as a folder.
    expect(await within(await findSec()).findByText(strings['row.notMounted'])).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.query).toEqual({ uploads: 'keep' });
    // With its folder closed, the storage can be removed.
    await waitFor(async () => expect(isOff(await ctl(rowOf(strings['backends.title'], 'deploy on SFTP server'), 'row.remove'))).toBe(false));
  });

  it('an unknown removal is held, never failed; the list cannot prove it while the backend is still listed', async () => {
    const sent = boot({ seed: seed(), pending: true });
    mount();
    await screen.findByText('deploy on SFTP server');
    await userEvent.click(await ctl(rowOf(strings['backends.title'], 'deploy on SFTP server'), 'row.remove'));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: strings['remove.go'] }));
    const text = strings['held.remove'].replace('{{name}}', 'deploy on SFTP server (ID ends in aaaaaa)');
    expect(await screen.findByText(text)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['held.check'] }));
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(isOff(await ctl(rowOf(strings['backends.title'], 'deploy on SFTP server'), 'row.remove'))).toBe(true);
    expect(sent).toHaveLength(1);
  });

  it("another page's held connect is shown read-only here: Check again, no Dismiss", async () => {
    boot({ pending: true });
    // Another page's change under the same lock (the same computer), sent and left unknown.
    const other = coreSource('storage-other-sender', {
      reads: {},
      changes: { connect: { route: storageRoutes.connect, input: (v: Subject) => ({ target: targetOf(v), params: { type: 's3' }, body: {} }), lock: CONNECT_LOCK, lockKey: (v: Subject) => ({ computer: v.id }), identity: (v: Subject) => ({ computer: v.id, type: 's3', user: '' }), acrossRealms: true } },
    });
    function Other() {
      const m = other.useMutation<unknown, Subject>('connect');
      return <button onClick={() => void m.mutateAsync(subjectOf(C))}>send elsewhere</button>;
    }
    const view = render(<QueryClientProvider client={queryClient}><Other /></QueryClientProvider>);
    await userEvent.click(screen.getByRole('button', { name: 'send elsewhere' }));
    await waitFor(() => expect(heldChanges(CONNECT_LOCK, { realm: 'all' })).toHaveLength(1));
    view.unmount();
    mount();
    const text = strings['held.connect'].replace('{{name}}', strings['prov.s3']);
    expect(await screen.findByText(new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeInTheDocument();
    expect(screen.getByText(new RegExp(strings['held.elsewhere'].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['held.check'] })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['held.dismiss'] })).toBeNull();
  });

  it('a removal whose fresh read fails sends nothing and says so', async () => {
    let mountsFail = false;
    const sent = boot({ seed: seed(), lists: (which) => (which === 'mounts' && mountsFail ? 'fail' : 'ok') });
    mount();
    await screen.findByText('deploy on SFTP server');
    const row = () => rowOf(strings['backends.title'], 'deploy on SFTP server');
    await waitFor(async () => expect(isOff(await ctl(row(), 'row.remove'))).toBe(false));
    mountsFail = true;
    await userEvent.click(await ctl(row(), 'row.remove'));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: strings['remove.go'] }));
    expect(await screen.findByText(strings['remove.unread'])).toBeInTheDocument();
    expect(sent).toHaveLength(0);
    // The folder list's last read failed: its older copy no longer counts, so Open and Remove wait.
    expect(isOff(await ctl(row(), 'row.mount'))).toBe(true);
    expect(isOff(await ctl(row(), 'row.remove'))).toBe(true);
  });

  it('while a removal reads the lists again, Open and Remove wait', async () => {
    let lists: 'ok' | 'slow' = 'ok';
    const sent = boot({ seed: seed(), lists: () => lists });
    // Its own computer: the reads left waiting here never meet a later test's.
    mount({ ...C, id: 'e'.repeat(24) });
    await screen.findByText('deploy on SFTP server');
    lists = 'slow';
    const row = () => rowOf(strings['backends.title'], 'deploy on SFTP server');
    await userEvent.click(await ctl(row(), 'row.remove'));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: strings['remove.go'] }));
    await waitFor(async () => expect(isOff(await ctl(row(), 'row.mount'))).toBe(true));
    expect(isOff(await ctl(row(), 'row.remove'))).toBe(true);
    expect(sent).toHaveLength(0);
  });

  it('removes once, keeping files not uploaded yet, after reading both lists again', async () => {
    const sent = boot({ seed: seed() });
    mount();
    await screen.findByText('deploy on SFTP server');
    const removeButton = () => ctl(rowOf(strings['backends.title'], 'deploy on SFTP server'), 'row.remove');
    await waitFor(async () => expect(isOff(await removeButton())).toBe(false));
    await userEvent.click(await removeButton());
    expect(screen.getByRole('alertdialog')).toHaveTextContent(interpolate(strings['remove.body'], { computer: 'atlas', on: 'atlas', name: 'deploy on SFTP server (ID ends in aaaaaa)' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: strings['remove.go'] }));
    expect(await screen.findByText(strings['backends.empty'])).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.path).toBe(`/api/v1/backends/${B1}`);
    expect(sent[0]!.query).toEqual({ uploads: 'keep' });
  });

  it('a folder opened elsewhere before the removal re-read stops the removal', async () => {
    let opened = false;
    const sent = boot({
      seed: seed(),
      // Another client opens a folder of it after this page's last read.
      meanwhile: (st) => {
        if (opened && !st.mounts.length) st.mounts.push({ id: M1, backend_id: B1, mount_path: '/mnt/hoody/elsewhere', label: 'Elsewhere', status: 'active' });
      },
    });
    mount();
    await screen.findByText('deploy on SFTP server');
    const removeButton = () => ctl(rowOf(strings['backends.title'], 'deploy on SFTP server'), 'row.remove');
    await waitFor(async () => expect(isOff(await removeButton())).toBe(false));
    opened = true;
    await userEvent.click(await removeButton());
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: strings['remove.go'] }));
    expect(await within(await findSec()).findByText('Elsewhere at /mnt/hoody/elsewhere')).toBeInTheDocument();
    expect(sent).toHaveLength(0);
  });

  it('with the folder list unread, Open and Remove wait', async () => {
    const sent = boot({ seed: seed(), lists: (which) => (which === 'mounts' ? 'fail' : 'ok') });
    mount();
    await waitFor(() => expect(document.getElementById('storage')).not.toBeNull());
    // One table over both lists: with the folder list unread none of its rows is shown as "not open" (that could be
    // false), so the table says it could not be read, and nothing can be opened or removed from it.
    const sec = list();
    expect(await within(sec).findByRole('button', { name: kitStrings['action.retry'] })).toBeInTheDocument();
    expect(sec.querySelector('[data-row-id]')).toBeNull();
    expect(screen.queryByText(strings['row.notMounted'])).toBeNull();
    expect(sent).toHaveLength(0);
  });

  it('a hold that comes while keys are typed takes them away: nothing typed waits behind the band', async () => {
    const sent = boot({ pending: true });
    let other: ((v: ConnectVars) => Promise<unknown>) | undefined;
    // Another send for this computer (the same lock, as from another form) goes out while this form has keys in it.
    function Other() {
      const r = useRunner(useConnect(), { lock: CONNECT_LOCK, pick: (i) => i.computer === C.id, vars: (): ConnectVars => ({ ...subjectOf(C), type: 's3', body: {} }) });
      other = r.run;
      return null;
    }
    render(<QueryClientProvider client={queryClient}><Other /></QueryClientProvider>);
    mount();
    await fillS3();
    await act(async () => { void other!({ ...subjectOf(C), type: 's3', body: { access_key_id: 'AKIDOTHER', secret_access_key: 'x' } }); });
    await within(dlg()).findByText(strings['held.connect'].replace('{{name}}', strings['prov.s3']));
    await userEvent.click(within(dlg()).getByRole('button', { name: strings['held.dismiss'] }));
    await userEvent.click(await screen.findByRole('button', { name: strings['held.dismissGo'] }));
    // The form is back: the access key id (not secret) may stay, the secret key never does.
    const field = await within(dlg()).findByLabelText(new RegExp(strings['f.secret_access_key']));
    expect(field).toHaveValue('');
    expect(sent).toHaveLength(1);
  });

  it('a stopped computer reads nothing and offers nothing', async () => {
    const reads: FixtureRequest[] = [];
    const sent = boot({ seed: seed(), onRead: (r) => reads.push(r) });
    mount({ ...C, status: 'stopped' } as StorageComputer);
    expect(await screen.findByText(strings['notRunning.title'])).toBeInTheDocument();
    expect(screen.getByText(strings.notRunning)).toBeInTheDocument();
    // Give any read time to go out before counting.
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(screen.queryByRole('button', { name: strings.add })).toBeNull();
    expect(sent).toHaveLength(0);
    expect(reads).toHaveLength(0);
  });

  it("on the computer page a stopped computer offers Start, which is the page's own start (nothing is sent from here)", async () => {
    const sent = boot({ seed: seed() });
    const onStart = vi.fn();
    render(routed(<QueryClientProvider client={queryClient}><StorageTab computer={{ ...C, status: 'stopped' }} canWrite onStart={onStart} /></QueryClientProvider>));
    await userEvent.click(await screen.findByRole('button', { name: strings.start }));
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(sent).toHaveLength(0);
  });

  it('a paused computer says paused and Resume, and offers no Start (Start does not resume it)', async () => {
    boot({ seed: seed() });
    const onStart = vi.fn();
    render(routed(<QueryClientProvider client={queryClient}><StorageTab computer={{ ...C, status: 'paused' } as StorageComputer} canWrite onStart={onStart} /></QueryClientProvider>));
    expect(await screen.findByText(strings['paused.title'])).toBeInTheDocument();
    expect(screen.getByText(strings['paused.body'])).toBeInTheDocument();
    expect(screen.queryByText(strings['notRunning.title'])).toBeNull();
    expect(screen.queryByRole('button', { name: strings.start })).toBeNull();
  });

  it.each([
    // The shared words of ComputerRequired (this folder imports no shell strings: imports.test.ts).
    ['creating', {}, 'Starting atlas'],
    ['failed', {}, 'atlas failed'],
    ['deleting', {}, 'atlas was deleted or is being deleted'],
    ['host_reinstalled', {}, "atlas can't run any more"],
    // As the API answers a computer whose server ended: its status reads stopped, only the mark says more.
    ['stopped', { server_expired: true }, 'atlas has expired'],
  ] as const)('a %s computer (%j) is not said to be stopped, and offers no Start', async (status, more, title) => {
    boot({ seed: seed() });
    render(routed(<QueryClientProvider client={queryClient}><StorageTab computer={{ ...C, status, ...more }} canWrite onStart={vi.fn()} /></QueryClientProvider>));
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.queryByText(strings['notRunning.title'])).toBeNull();
    expect(screen.queryByText(strings.notRunning)).toBeNull();
    expect(screen.queryByRole('button', { name: strings.start })).toBeNull();
  });

  it("the glance shows the computer's own disk only when the page gives it (usage on), and Can't tell when it cannot say", async () => {
    boot({ seed: seed() });
    const view = (disk?: { used: number; total: number } | null) => render(routed(<QueryClientProvider client={queryClient}><StorageTab computer={C} canWrite {...(disk === undefined ? {} : { disk })} /></QueryClientProvider>));
    const first = view();
    await screen.findByText('deploy on SFTP server');
    expect(screen.queryByText(strings['glance.disk'])).toBeNull();
    first.unmount();
    const second = view({ used: 2 * 1024 ** 3, total: 10 * 1024 ** 3 });
    expect(await screen.findByText(strings['glance.disk'])).toBeInTheDocument();
    expect(screen.getAllByText(strings['glance.disk.n'].replace('{{used}}', '2 GB').replace('{{total}}', '10 GB')).length).toBeGreaterThan(0);
    second.unmount();
    view(null);
    const fact = (await screen.findByText(strings['glance.disk'])).parentElement!;
    expect(within(fact).getByText(strings['glance.cantTell'])).toBeInTheDocument();
  });

  it('without the right to change the computer: Add, Open, Close and Remove are off; Test still works', async () => {
    boot({ seed: seed(true) });
    mount(C, false);
    await screen.findByText('deploy on SFTP server');
    expect(isOff(screen.getByRole('button', { name: strings.add }))).toBe(true);
    const row = rowOf(strings['backends.title'], 'deploy on SFTP server');
    expect(isOff(await ctl(row, 'row.mount'))).toBe(true);
    expect(isOff(await ctl(rowOf(strings['backends.title'], 'Backups box'), 'm.unmount'))).toBe(true);
    await userEvent.click(await ctl(row, 'row.test'));
    expect(await within(row).findByText(strings['test.pill.connected'])).toBeInTheDocument();
  });
});
