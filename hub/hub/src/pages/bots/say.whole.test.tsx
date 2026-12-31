// Vitest: a message never goes without a file that was chosen for it, and never with one of another conversation. A file that could not be
// added stands above the box until the person takes it out or chooses it again; Send waits. A file that stands in the box when the Bot is
// restarted stays to be seen, and waits too. How many and how large is asked before anything is read, and files are read one by one.
// drawn: whether Send waits and which file is named above the box is only true of the box as a person sees it
import { CoreQueryProvider, queryClient } from '@core';
import { bump } from '@core/ctx';
import { boot, calls, onFetch, type Call, type Reply } from '@core/test/env';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import kit from '@kit/agent/Conversation.strings.en.json';
import { fileFrom } from '../attach/links';
import type { AddPage } from './add/useAdd';
import { registerTargets, viewOf, type Computer } from './data';
import type { FilePolicy } from './files.logic';
import { Say } from './parts/Say';
import strings from './strings.en.json';

vi.mock('./voice/TalkHost', () => ({
  useTalkSlots: () => ({ notes: [] }),
}));

const REALM = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const key = `c1~${REALM}~chief`;
const MiB = 1024 * 1024;
const policy: FilePolicy = {
  accept_owner: true, allowed_kinds: ['image', 'text', 'markdown', 'csv', 'json'], any_type_owner: false,
  max_file_bytes: 10 * MiB, max_files_per_message: 4, retention_days: 7, max_disk_bytes: 256 * MiB, vision_fallback: 'agent',
};
const NONE: Reply = { status: 404, body: { code: 'not_found' } };
let stored = 0;
const takes = (c: Call): Reply => (c.method !== 'POST' ? NONE : { status: 202, body: { message_id: 'm1', state: 'posted', turn_id: 't1',
  files: ((c.body as { attachments?: { name: string; data: string }[] }).attachments ?? []).map((a) => ({
    id: `bf_7KQ2M9T4XW1HB3Z${'ABCDEFGH'[stored++ % 8]!}`, ref: `f${stored}`, name: a.name, kind: 'text', media_type: 'text/plain', size: atob(a.data).length, state: 'bound' })) } });
const computer = (id: string, name: string, over: Partial<Computer> = {}) => ({ id, name, server: 'node', flag: '', state: 'running', realmIds: [REALM], listState: 'ok', suspended: 0, hasMore: false, ...over }) as unknown as Computer;
const chat = (session = 'sess-a', adds: Partial<AddPage> = {}) => (
  <Say bot={viewOf({ id: 'chief', uid: 'bot-1', name: 'Chief', files: policy, turn_running: false, queued: 0, session_id: session, revision: 4 }, key)} botKey={key} fileCap leadFiles="on" adds={{ folder: '', ...adds }} />
);
const show = (...a: Parameters<typeof chat>) => render(chat(...a), { wrapper: CoreQueryProvider });
const posts = () => calls.filter((c) => c.method === 'POST').map((c) => c.body as { text?: string; attachments?: { name: string }[] });
const write = (value: string) => fireEvent.change(screen.getByRole('textbox', { name: strings['say.label'] }), { target: { value } });
const sendButton = () => screen.getByRole('button', { name: strings['say.send'] });
const waits = () => sendButton().getAttribute('aria-disabled') === 'true';
const send = () => act(async () => { fireEvent.click(sendButton()); });
const give = (root: HTMLElement, ...files: File[]) => act(async () => { fireEvent.change(root.querySelector('input[type=file]')!, { target: { files } }); });
const box = () => screen.queryByRole('list', { name: kit['agent.attList'] });
const inBox = (name: string) => waitFor(() => expect(box()?.textContent).toContain(name));
const goOn = (name: string) => act(async () => { fireEvent.click(await screen.findByRole('button', { name: `Go on without ${name}` })); });
const pdf = () => new File(['%PDF-1.7'], 'scan.pdf');
/** A file whose reading is counted, and lasts a moment. */
const reads = { now: 0, most: 0, names: [] as string[] };
function counted(name: string, size?: number): File {
  const file = new File(['hello'], name);
  const real = file.arrayBuffer.bind(file);
  Object.defineProperty(file, 'arrayBuffer', { value: async () => {
    reads.names.push(name);
    reads.most = Math.max(reads.most, ++reads.now);
    await new Promise((r) => setTimeout(r, 15));
    reads.now--;
    return real();
  } });
  if (size !== undefined) Object.defineProperty(file, 'size', { value: size });
  return file;
}

beforeEach(() => {
  boot({ realm: REALM });
  act(() => bump('account'));
  queryClient.clear();
  Object.assign(reads, { now: 0, most: 0, names: [] });
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
  onFetch(takes);
});

describe('a file that could not be added', () => {
  it('holds the message back until the person goes on without it', async () => {
    const { container } = show();
    write('Read this');
    await give(container, pdf());
    expect(await screen.findByText(strings['files.refuse.type'].replace('{{name}}', 'scan.pdf'))).toBeInTheDocument();
    expect(waits()).toBe(true);
    await send();
    expect(posts()).toEqual([]);
    await goOn('scan.pdf');
    await send();
    await waitFor(() => expect(posts()).toEqual([{ text: 'Read this' }]));
  });
  it('that is a text file and too large says how large one may be', async () => {
    const { container } = show();
    await give(container, new File(['x'.repeat(1024 * 1024 + 1)], 'big.txt'));
    expect(await screen.findByText(/“big\.txt” is too large\. A text file can have up to 1\sMB\./)).toBeInTheDocument();
  });
  it('holds back the ones chosen with it too: no part of a choice goes alone', async () => {
    const { container } = show();
    await give(container, new File(['a'], 'a.txt'), pdf());
    await inBox('a.txt');
    await send();
    expect(posts()).toEqual([]);
    await goOn('scan.pdf');
    await send();
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0]!.attachments!.map((a) => a.name)).toEqual(['a.txt']);
  });
  it('another file of its name does not settle it: the person closes each line', async () => {
    const { container } = show();
    await give(container, new File(['{'], 'x.json'), pdf());
    expect(await screen.findByText(/x\.json/)).toBeInTheDocument();
    await give(container, new File(['{}'], 'x.json'));
    await inBox('x.json');
    await goOn('scan.pdf');
    expect(waits()).toBe(true);
    await goOn('x.json');
    expect(waits()).toBe(false);
    expect(box()?.textContent).toContain('x.json');
  });
  it('taking one out leaves the other', async () => {
    const { container } = show();
    await give(container, new File(['{'], 'x.json'), pdf());
    await goOn('x.json');
    expect(screen.getByRole('button', { name: 'Go on without scan.pdf' })).toBeInTheDocument();
  });
  it('is still said when the box was closed while it was being read, and the words wait for it', async () => {
    const view = show();
    write('Read this');
    await give(view.container, counted('notes.txt'));
    await act(async () => { view.rerender(<p>Tasks</p>); });
    await act(async () => { view.rerender(chat()); });
    expect(screen.getByRole('button', { name: 'Go on without notes.txt' })).toBeInTheDocument();
    expect(waits()).toBe(true);
  });
});

describe('the Bot is restarted with a file in the box', () => {
  it('the file stays to be seen, says so, and does not go into the new conversation', async () => {
    const view = show();
    write('Read this');
    await give(view.container, new File(['a'], 'a.txt'));
    await inBox('a.txt');
    await act(async () => { view.rerender(chat('')); });
    expect(box()?.textContent).toContain('a.txt');
    await send();
    await act(async () => { view.rerender(chat('sess-b')); });
    await send();
    expect(posts()).toEqual([]);
    expect(screen.getAllByText(/“a\.txt” was chosen in the conversation before this one/).length).toBeGreaterThan(0);
    await act(async () => { fireEvent.click(within(box()!).getByRole('button')); });
    await give(view.container, new File(['a'], 'a.txt'));
    await inBox('a.txt');
    await send();
    await waitFor(() => expect(posts()).toHaveLength(1));
  });
  it('also when the box was closed at the time', async () => {
    const view = show();
    await give(view.container, new File(['a'], 'a.txt'));
    await inBox('a.txt');
    await act(async () => { view.rerender(<p>Tasks</p>); });
    await act(async () => { view.rerender(chat('sess-b')); });
    expect(box()?.textContent).toContain('a.txt');
    expect(waits()).toBe(true);
  });
  it('the first message opens a new conversation: its files are that one\'s, and none stays behind', async () => {
    onFetch((c) => (c.method === 'POST' ? { ...takes(c), delayMs: 300 } : NONE));
    const view = show('');
    await give(view.container, new File(['a'], 'a.txt'));
    await inBox('a.txt');
    expect(waits()).toBe(false);
    await send();
    await waitFor(() => expect(posts()).toHaveLength(1));
    await act(async () => { view.rerender(chat('sess-a')); });
    await waitFor(() => expect(box()).toBeNull(), { timeout: 5000 });
  });
});

describe('before anything is read', () => {
  it('of ten files only as many as the message holds are read, one at a time; the rest is named in one line', async () => {
    const { container } = show();
    await give(container, ...Array.from({ length: 10 }, (_, i) => counted(`f${i}.txt`)));
    await inBox('f3.txt');
    expect(new Set(reads.names)).toEqual(new Set(['f0.txt', 'f1.txt', 'f2.txt', 'f3.txt']));
    expect(reads.most).toBe(1);
    expect(reads.names).toHaveLength(4);
    expect(screen.getByText(/^Not added: f4\.txt, f5\.txt, .*f9\.txt\./)).toBeInTheDocument();
    expect(waits()).toBe(true);
  });
  it('a file that is too large is refused by its size', async () => {
    const { container } = show();
    await give(container, counted('big.txt', 3 * MiB));
    await goOn('big.txt');
    expect(reads.names).toEqual([]);
  });
  it('two choices one after the other never go over the limit together', async () => {
    const { container } = show();
    await give(container, counted('a.txt'), counted('b.txt'), counted('c.txt'));
    await give(container, counted('d.txt'), counted('e.txt'));
    await inBox('d.txt');
    expect(await screen.findByRole('button', { name: 'Go on without e.txt' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(strings['files.reading'])).toBeNull());
    expect(reads.names).toEqual(['a.txt', 'b.txt', 'c.txt', 'd.txt']);
  });
});

describe('the computer a file came from, asked again before Send', () => {
  const from = () => fileFrom(new File(['a'], 'a.txt'), 'beta:/a.txt', { name: 'a.txt', computer: { id: 'c2', name: 'beta' }, path: '/a.txt', size: 1 });
  const own = computer('c1', 'atlas');
  it.each([
    ['is stopped', [own, computer('c2', 'beta', { state: 'stopped' })], /isn.t running now/],
    ['left the realm', [own, computer('c2', 'beta', { realmIds: ['x'] })], /can.t use any more/],
    ['is gone', [own], /can.t use any more/],
  ])('it %s: the file waits', async (_what, computers, said) => {
    const view = show('sess-a', { computers: [own, computer('c2', 'beta')] });
    await give(view.container, from());
    await inBox('a.txt');
    expect(waits()).toBe(false);
    await act(async () => { view.rerender(chat('sess-a', { computers })); });
    expect(waits()).toBe(true);
    expect(screen.getAllByText(said).length).toBeGreaterThan(0);
  });
});
