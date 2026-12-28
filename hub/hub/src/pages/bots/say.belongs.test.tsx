// Vitest: a chosen file belongs to the conversation it was chosen in. While it is still being read the Bot is restarted, or its box is
// closed (another Bot, another page): the file goes into no other conversation, and it is named. So is one whose window is taken away
// because the Bot takes no files any more.
// drawn: the box is taken away and drawn again in the middle of a read, which is the very case tested here
import { CoreQueryProvider, queryClient } from '@core';
import { boot, calls, onFetch, type Call, type Reply } from '@core/test/env';
import { Toaster } from '@kit';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import kit from '@kit/agent/Conversation.strings.en.json';
import { toastQueue } from '@kit/states/Toast.store';
import { attachStrings as conv } from '../attach/links';
import type * as FilesLinks from '../files/links';
import { registerTargets, viewOf } from './data';
import type { FilePolicy } from './files.logic';
import { Say } from './parts/Say';
import own from './add/Add.strings.en.json';
import strings from './strings.en.json';

vi.mock('./voice/TalkHost', () => ({
  useTalkSlots: () => ({ notes: [] }),
}));

const REALM = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const OWN = '64f0c0ffee0000000000c001';
const MiB = 1024 * 1024;

// The Files page's reads: one computer, one folder, and a file whose bytes come when the test says so.
const disk = vi.hoisted(() => ({ give: null as null | (() => void), fail: null as null | (() => void) }));
vi.mock('../files/links', async (orig) => {
  const React = await import('react');
  const real = await orig<typeof FilesLinks>();
  const atlas = { id: '64f0c0ffee0000000000c001', name: 'atlas', project_id: 'p1', server_name: 'node', status: 'running', rules: 'open' as const, realm_ids: ['aaaaaaaaaaaaaaaaaaaaaaa1'] };
  const entries = [{ name: 'orders.csv', dir: false, size: 14, modified: null, lossy: false, type: 'file' }];
  const computers = [{ id: atlas.id, name: atlas.name, running: true, state: 'Running' }];
  return {
    ...real,
    useFileChooserHost: () => {
      const [place, setPlace] = React.useState<{ computer: string | null; dir: string } | null>(null);
      const want = React.useCallback((p: { computer: string | null; dir: string } | null) => setPlace(p), []);
      return { reads: { folder: { place, entries: place ? entries : [] }, want }, computers, computersStatus: undefined, places: [], computerOf: () => atlas };
    },
    freshListing: async () => ({ entries, whole: true }),
    readFileBytes: () => new Promise<Uint8Array>((ok, no) => {
      disk.give = () => ok(new TextEncoder().encode('id,total\n1,20\n'));
      disk.fail = () => no({ kind: 'unavailable' });
    }),
  };
});

const key = `${OWN}~${REALM}~chief`;
const uid = 'bot-1';
const policy: FilePolicy = {
  accept_owner: true, allowed_kinds: ['image', 'text', 'markdown', 'csv', 'json'], any_type_owner: false,
  max_file_bytes: 10 * MiB, max_files_per_message: 4, retention_days: 7, max_disk_bytes: 256 * MiB, vision_fallback: 'agent',
};
const NONE: Reply = { status: 404, body: { code: 'not_found' } };
/** The Bot in the conversation of that session; '' while a restarted one has none yet. */
const chat = (session: string, over: Record<string, unknown> = {}) => (
  <>
    <Say bot={viewOf({ id: 'chief', uid, name: 'Chief', files: policy, turn_running: false, queued: 0, session_id: session, revision: 4, ...over }, key)} botKey={key} fileCap leadFiles="on" />
    <Toaster />
  </>
);
const show = (session = 'sess-a') => render(chat(session), { wrapper: CoreQueryProvider });
const pick = async (label: string) => {
  fireEvent.click(screen.getByRole('button', { name: strings['files.attach'] }));
  const items = within(screen.getByRole('menu')).getAllByRole('menuitem');
  await act(async () => { fireEvent.click(items.find((x) => x.textContent!.startsWith(label.replace('…', '')))!); });
};
/** "From a computer…" up to the press on Attach: the file is being read then. */
async function readFromComputer() {
  await pick(own['conv.add.computer']);
  const d = await screen.findByRole('dialog', { name: conv['conv.add.computer.title'] });
  await act(async () => { fireEvent.click(await within(d).findByRole('option', { name: /^orders\.csv/ })); });
  await act(async () => { fireEvent.click(within(d).getByRole('button', { name: conv['conv.add.attach'] })); });
  await waitFor(() => expect(disk.give).not.toBeNull());
  return d;
}
/** A file of this device whose bytes come when `give` is called. */
function slowFile(name: string) {
  const file = new File(['hello'], name, { type: 'text/plain' });
  let give = (): void => undefined;
  const bytes = new Promise<ArrayBuffer>((ok) => { give = () => ok(new TextEncoder().encode('hello').buffer as ArrayBuffer); });
  Object.defineProperty(file, 'arrayBuffer', { value: () => bytes });
  return { file, give };
}
const choose = (root: HTMLElement, ...files: File[]) => act(async () => { fireEvent.change(root.querySelector('input[type=file]')!, { target: { files } }); });
/** Whatever the read before would still have done is over: files are read in turn, and one chosen after it stands in the box. */
const readsOver = async (root: HTMLElement) => {
  await choose(root, new File(['z'], 'after.txt'));
  await waitFor(() => expect(box()?.textContent).toContain('after.txt'));
};
const box = () => screen.queryByRole('list', { name: kit['agent.attList'] });
const said = (why: 'files.left.moved' | 'files.left.gone' | 'files.add.why.owner', names: string) => own['add.left'].replace('{{names}}', names)
  .replace('{{why}}', why === 'files.add.why.owner' ? strings[why] : own[why === 'files.left.moved' ? 'add.left.moved' : 'add.left.gone']);

beforeEach(() => {
  boot({ realm: REALM });
  queryClient.clear();
  // One queue for the whole app: a notice of the test before is not this one's.
  for (const x of [...toastQueue().visibleToasts]) toastQueue().close(x.key);
  disk.give = null;
  registerTargets([{ id: OWN, project_id: 'p1', server_name: 'sv1' }]);
  onFetch((_c: Call) => NONE);
});

describe('the Bot is restarted while a file is still being read', () => {
  it('one from a computer: its window closes, it is named at once, and it does not go into the new conversation', async () => {
    const view = show();
    await readFromComputer();
    await act(async () => { view.rerender(chat('')); });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText(said('files.left.moved', 'orders.csv'))).toBeInTheDocument();
    await act(async () => { disk.give!(); });
    await readsOver(view.container);
    expect(box()!.textContent).not.toContain('orders.csv');
    expect(screen.getAllByText(said('files.left.moved', 'orders.csv'))).toHaveLength(1);
  });
  it('one of this device: the same, also when the new conversation is there at once', async () => {
    const view = show();
    const slow = slowFile('notes.txt');
    await choose(view.container, slow.file);
    await act(async () => { view.rerender(chat('sess-b')); });
    await act(async () => { slow.give(); });
    await readsOver(view.container);
    expect(box()!.textContent).not.toContain('notes.txt');
    expect(screen.getByText(said('files.left.moved', 'notes.txt'))).toBeInTheDocument();
  });
  it('the new conversation does not wait for the read: only for the person, who goes on without the file', async () => {
    const view = show();
    const slow = slowFile('notes.txt');
    await choose(view.container, slow.file);
    expect(screen.getAllByText(strings['files.reading']).length).toBeGreaterThan(0);
    await act(async () => { view.rerender(chat('')); });
    fireEvent.change(screen.getByRole('textbox', { name: strings['say.label'] }), { target: { value: 'Hello again' } });
    await waitFor(() => expect(screen.queryByText(strings['files.reading'])).toBeNull());
    expect(screen.getByRole('button', { name: strings['say.send'] }).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Go on without notes.txt' }));
    expect(screen.getByRole('button', { name: strings['say.send'] }).getAttribute('aria-disabled')).not.toBe('true');
    await act(async () => { slow.give(); });
  });
  it('all of the files that were chosen together are named, and each goes from the line as it is chosen again', async () => {
    const view = show();
    const slow = slowFile('b.txt');
    await choose(view.container, new File(['a'], 'a.txt', { lastModified: 5 }), slow.file);
    await act(async () => { view.rerender(chat('')); });
    expect(screen.getByText(said('files.left.moved', 'a.txt, b.txt'))).toBeInTheDocument();
    await act(async () => { slow.give(); });
    await choose(view.container, new File(['c'], 'c.txt'));
    await waitFor(() => expect(box()?.textContent).toContain('c.txt'));
    expect(box()!.textContent).not.toContain('a.txt');
    await choose(view.container, new File(['a'], 'a.txt', { lastModified: 5 }));
    await waitFor(() => expect(screen.getByText(said('files.left.moved', 'b.txt'))).toBeInTheDocument());
    await choose(view.container, new File(['hello'], 'b.txt', { lastModified: slow.file.lastModified }));
    await waitFor(() => expect(screen.queryByText(/^Not added:/)).toBeNull());
  });
  it('Send waits while a file is being read, so no message goes without it', async () => {
    const view = show();
    const slow = slowFile('notes.txt');
    fireEvent.change(screen.getByRole('textbox', { name: strings['say.label'] }), { target: { value: 'Read this' } });
    await choose(view.container, slow.file);
    const send = screen.getByRole('button', { name: strings['say.send'] });
    expect(send.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(send);
    expect(calls.filter((c) => c.method === 'POST')).toEqual([]);
    await act(async () => { slow.give(); });
    await waitFor(() => expect(box()?.textContent).toContain('notes.txt'));
  });
});

describe('the box is closed while a file is still being read (another Bot, another page)', () => {
  it('the file is named, since no box is left to say it', async () => {
    const view = show();
    const slow = slowFile('notes.txt');
    await choose(view.container, slow.file);
    await act(async () => { view.rerender(<Toaster />); });
    expect(await screen.findByText(said('files.left.gone', 'notes.txt'))).toBeInTheDocument();
    await act(async () => { slow.give(); });
  });
  it('nothing is said when nothing was being read', async () => {
    const view = show();
    await choose(view.container, new File(['a'], 'a.txt'));
    await waitFor(() => expect(box()?.textContent).toContain('a.txt'));
    // A notice would be said as the box goes, in the same step.
    await act(async () => { view.rerender(<Toaster />); });
    expect(screen.queryByText(/^Not added:/)).toBeNull();
  });
});

describe('the box itself still works on a file that was read (a picture is made smaller, a check of the text)', () => {
  it('the conversation is left then: the file is named, and does not go in', async () => {
    let go = (): void => undefined;
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    const spy = vi.spyOn(crypto.subtle, 'digest').mockImplementation(async (...a) => { await new Promise<void>((ok) => { go = ok; }); return digest(...a); });
    try {
      const view = show();
      await choose(view.container, new File(['hello'], 'notes.txt'));
      await waitFor(() => expect(spy).toHaveBeenCalled());
      await act(async () => { view.rerender(chat('sess-b')); });
      await act(async () => { go(); });
      spy.mockRestore();
      await readsOver(view.container);
      expect(box()!.textContent).not.toContain('notes.txt');
      expect(screen.getByText(said('files.left.moved', 'notes.txt'))).toBeInTheDocument();
    } finally {
      spy.mockRestore();
    }
  });
});

describe('what is no other conversation, and what is no loss', () => {
  it('the first message gives a new conversation its session: the file goes in', async () => {
    const view = show('');
    const slow = slowFile('notes.txt');
    await choose(view.container, slow.file);
    await act(async () => { view.rerender(chat('sess-a')); });
    await act(async () => { slow.give(); });
    await waitFor(() => expect(box()?.textContent).toContain('notes.txt'));
    expect(screen.queryByText(/^Not added:/)).toBeNull();
  });
  it('a file that can\'t be read is said in its window, not named again by a restart after that', async () => {
    const view = show();
    const d = await readFromComputer();
    await act(async () => { disk.fail!(); });
    await waitFor(() => expect(within(d).getByRole('button', { name: conv['conv.add.attach'] }).getAttribute('aria-busy')).not.toBe('true'));
    await act(async () => { view.rerender(chat('')); });
    await readsOver(view.container);
    expect(box()!.textContent).not.toContain('orders.csv');
    expect(screen.queryByText(/^Not added:/)).toBeNull();
  });
});

describe('the Bot stops taking files while one is still being read', () => {
  it('its window is taken away, and the file is named with the reason "+" says now', async () => {
    const view = show();
    await readFromComputer();
    await act(async () => { view.rerender(chat('sess-a', { files: { ...policy, accept_owner: false } })); });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText(said('files.add.why.owner', 'orders.csv'))).toBeInTheDocument();
    await act(async () => { disk.give!(); });
    // It takes files again: the one that was being read is over by then, and only the next one stands there.
    await act(async () => { view.rerender(chat('sess-a')); });
    await readsOver(view.container);
    expect(box()!.textContent).not.toContain('orders.csv');
  });
});
