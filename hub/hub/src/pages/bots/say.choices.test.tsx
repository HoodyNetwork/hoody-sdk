// Vitest: a choice is known by its own number, not by a file's name; a note is asked the same as a file of a computer; the files of a first
// message belong to the session that message got; a web page may be as long as the Bot takes; and a path that can't be read holds Send.
// drawn: which file is named above the box, and whether Send waits for it, is only there once the box is drawn
// eslint-disable-next-line no-restricted-imports -- a router harness for the table's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState } from 'react';
import { CoreQueryProvider, queryClient } from '@core';
import { bump } from '@core/ctx';
import { boot, calls, onFetch, type Reply } from '@core/test/env';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import kit from '@kit/agent/Conversation.strings.en.json';
import kitStates from '@kit/states/strings.en.json';
import { attachStrings, fileFrom } from '../attach/links';
// eslint-disable-next-line hub/page-boundaries -- only the type of the module this test replaces, not page code
import type * as AttachUrl from '../attach/attachUrl';
import type * as FilesLinks from '../files/links';
import type * as NotesLinks from '../notes/links';
import own from './add/Add.strings.en.json';
import { useFiles } from './add/useFiles';
import { registerTargets, viewOf } from './data';
import type { FilePolicy } from './files.logic';
import { Say } from './parts/Say';
import strings from './strings.en.json';

vi.mock('./voice/TalkHost', () => ({ useTalkSlots: () => ({ notes: [] }) }));
const seen = vi.hoisted(() => ({ notes: [] as string[], page: [] as unknown[][] }));
vi.mock('../attach/attachUrl', async (orig) => ({
  ...(await orig<typeof AttachUrl>()),
  readUrl: async (...a: unknown[]) => { seen.page.push(a.slice(1)); return { ok: true, kind: 'text', name: 'page.md', type: 'text/markdown', text: 'x'.repeat(30_000), long: false, cut: false, from: 'example.com/' }; },
}));
const COMPUTERS = vi.hoisted(() => [{ id: 'c1', name: 'atlas' }, { id: 'c2', name: 'beta' }]);
vi.mock('../files/links', async (orig) => ({
  ...(await orig<typeof FilesLinks>()),
  useFileChooserHost: () => ({
    reads: { folder: { place: null, entries: [] }, want: () => undefined }, computers: COMPUTERS.map((c) => ({ ...c, running: true, state: 'Running' })), computersStatus: undefined, places: [],
    computerOf: (id: string) => COMPUTERS.filter((c) => c.id === id).map((c) => ({ ...c, project_id: 'p', server_name: 'sv1', status: 'running', rules: 'open', realm_ids: ['aaaaaaaaaaaaaaaaaaaaaaa1'] }))[0],
  }),
}));
vi.mock('../notes/links', async (orig) => {
  const data = COMPUTERS.map((c) => ({ ...c, projectId: 'p', serverName: 'sv1', state: 'running' as const }));
  const api = {};
  return {
    ...(await orig<typeof NotesLinks>()),
    useNotesApi: () => api,
    useNotesComputers: () => ({ data, isPending: false, error: null, refetch: async () => undefined }),
    useNotes: () => ({
      loads: Object.fromEntries(data.map((c) => [c.id, { state: 'ok', me: { userId: 'u1', notebookId: 'nb', role: 'owner' }, recent: { items: [{ id: `n-${c.id}`, title: `Plan on ${c.name}`, at: 1 }], partial: false, create: null } }])),
      reload: () => undefined, reloadAll: () => undefined,
    }),
    readNoteText: async (c: { id: string }) => { seen.notes.push(c.id); return { ok: true, text: '# Plan' }; },
  };
});

const REALM = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const key = `c1~${REALM}~chief`;
const policy: FilePolicy = {
  accept_owner: true, allowed_kinds: ['image', 'text', 'markdown', 'csv', 'json'], any_type_owner: false,
  max_file_bytes: 10 * 1024 * 1024, max_files_per_message: 4, retention_days: 7, max_disk_bytes: 256 * 1024 * 1024, vision_fallback: 'agent',
};
const LOST: Reply = { status: 0, network: true };
const NONE: Reply = { status: 404, body: { code: 'not_found' } };
const botOf = (session = 'sess-a', over: Record<string, unknown> = {}) =>
  viewOf({ id: 'chief', uid: 'bot-1', name: 'Chief', files: policy, turn_running: false, queued: 0, session_id: session, revision: 4, ...over }, key);
const chat = (...a: Parameters<typeof botOf>) => <Say bot={botOf(...a)} botKey={key} fileCap leadFiles="on" adds={{ folder: '' }} />;
const show = (...a: Parameters<typeof botOf>) => render(chat(...a), { wrapper: CoreQueryProvider });
const posts = () => calls.filter((c) => c.method === 'POST');
const give = (root: HTMLElement, ...files: File[]) => act(async () => { fireEvent.change(root.querySelector('input[type=file]')!, { target: { files } }); });
const box = () => screen.queryByRole('list', { name: kit['agent.attList'] });
const inBox = (name: string) => waitFor(() => expect(box()?.textContent).toContain(name));
const waits = () => screen.getByRole('button', { name: strings['say.send'] }).getAttribute('aria-disabled') === 'true';
const goOn = (name: string) => screen.queryByRole('button', { name: `Go on without ${name}` });
const from = (path: string, body: string) => fileFrom(new File([body], 'x.json'), `beta:${path}`, { name: 'x.json', computer: { id: 'c2', name: 'beta' }, path, size: body.length });
const paste = (root: HTMLElement, ...files: File[]) => give(root, ...files);
const open = async (item: string, title: string) => {
  fireEvent.click(screen.getByRole('button', { name: strings['files.attach'] }));
  const row = within(screen.getByRole('menu')).getAllByRole('menuitem').find((x) => x.textContent!.startsWith(item.replace('…', '')))!;
  await act(async () => { fireEvent.click(row); });
  return screen.findByRole('dialog', { name: title });
};
const attach = (d: HTMLElement) => act(async () => { fireEvent.click(within(d).getByRole('button', { name: attachStrings['conv.add.attach'] })); });

beforeEach(() => {
  boot({ realm: REALM });
  act(() => bump('account'));
  queryClient.clear();
  Object.assign(seen, { notes: [], page: [] });
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
  onFetch((c) => (c.method === 'POST' ? LOST : NONE));
});

describe('a line above the box belongs to one choice', () => {
  it('two different files of one name, room for one: the second stays refused when the first goes in', async () => {
    const { container } = show('sess-a', { files: { ...policy, max_files_per_message: 1 } });
    await give(container, new File(['a,b\n1,2\n'], 'orders.csv'), new File(['c,d\n3,4\n'], 'orders.csv'));
    await inBox('orders.csv');
    expect(goOn('orders.csv')).not.toBeNull();
    expect(waits()).toBe(true);
  });
  it('a file of the same name in another folder of that computer does not take the line away; the same place does', async () => {
    const { container } = show();
    await paste(container, from('/a/x.json', '{'));
    await waitFor(() => expect(goOn('x.json')).not.toBeNull());
    await paste(container, from('/b/x.json', '{}'));
    await inBox('x.json');
    expect(goOn('x.json')).not.toBeNull();
    await paste(container, from('/a/x.json', '{}'));
    await waitFor(() => expect(goOn('x.json')).toBeNull());
    expect(waits()).toBe(false);
  });
});

describe('a note of a computer', () => {
  it('the Bot may not use is not taken, and says why; one it may use keeps its computer, which is asked again before Send', async () => {
    let allow: (ids: string[]) => void = () => undefined;
    function Page() {
      const [ids, set] = useState(['c1']);
      allow = set;
      return chat('sess-a', { allowed_computers: ids });
    }
    const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
    await act(async () => { render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>); await router.load(); });
    const d = await open(own['conv.add.notes'], attachStrings['conv.add.notes.title']);
    await userEvent.click(await within(d).findByRole('row', { name: /Plan on beta/ }));
    expect(await within(d).findByText(new RegExp(own['add.reach.list'].slice(0, 30)))).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('row', { name: /Plan on atlas/ }));
    await attach(d);
    await inBox('Plan on atlas.md');
    expect(seen.notes).toEqual(['c1']);
    expect(box()!.textContent).toContain('from atlas');
    expect(waits()).toBe(false);
    await act(async () => { allow(['c2']); });
    expect(waits()).toBe(true);
  });
});

describe('the files of a conversation\'s first message', () => {
  it('belong to the session it got, also when they come back after a restart', async () => {
    const view = show('');
    await give(view.container, new File(['a'], 'a.txt'));
    await inBox('a.txt');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: strings['say.send'] })); });
    const stop = await screen.findByRole('button', { name: kitStates['err.stopTracking'] });
    await act(async () => { view.rerender(chat('sess-a')); });
    await act(async () => { view.rerender(chat('')); });
    await userEvent.click(stop.isConnected ? stop : screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
    await inBox('a.txt');
    expect(screen.getAllByText(/“a\.txt” was chosen in the conversation before this one/).length).toBeGreaterThan(0);
    expect(waits()).toBe(true);
    expect(posts()).toHaveLength(1);
  });
  it('and one that was added before it got a session is not held back when the box was closed as that happened', async () => {
    const view = show('');
    await give(view.container, new File(['a'], 'a.txt'));
    await inBox('a.txt');
    await act(async () => { view.rerender(<p>Tasks</p>); });
    await act(async () => { view.rerender(chat('sess-a')); });
    await inBox('a.txt');
    expect(waits()).toBe(false);
  });
});

describe('a web page', () => {
  it('may be as long as the Bot takes a text, not the AI chat\'s 24 KiB', async () => {
    show();
    const d = await open(own['conv.add.url'], attachStrings['conv.add.url.title']);
    fireEvent.change(within(d).getByRole('textbox'), { target: { value: 'https://example.com/' } });
    await attach(d);
    await inBox('page.md');
    expect(seen.page).toEqual([['https://example.com/', 'markdown', 1024 * 1024]]);
  });
});

describe('a path of the terminal that can\'t be read', () => {
  it('stands above the box and holds Send, until the person goes on without it', async () => {
    const h = renderHook(() => useFiles({ bot: botOf(), botKey: key, cap: true, lead: 'on', held: false, words: 'Read this' }), { wrapper: CoreQueryProvider });
    expect(h.result.current.why).toBeUndefined();
    act(() => h.result.current.pathRefused('plan.md', '/srv/plan.md: no such file.'));
    expect(h.result.current.why).toBe(own['add.open']);
    expect(h.result.current.bands.open.map((x) => x.text)).toEqual(['/srv/plan.md: no such file.']);
    act(() => h.result.current.bands.open[0]!.drop());
    expect(h.result.current.why).toBeUndefined();
    expect(h.result.current.pathMax('notes.txt')).toBe(1024 * 1024);
  });
});
