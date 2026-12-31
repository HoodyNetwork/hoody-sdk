// Vitest: files in a message to a Bot are copies. A file of any computer is read once by the Hub and goes with the message, and the
// message holds only the person's words and the files: never a computer's id, its name or a path, for nobody to read. Two files of one
// name stay two. Computer and right are asked again as a file is taken and before it goes. What is added while a message is on its way
// is the next message's, and the files of a box stay while it is closed, in memory, for that account and that Bot.
// drawn: a file goes from its window through the box into the message by presses, and each of them is a drawn part
import { CoreQueryProvider, heldChanges, queryClient } from '@core';
import { bump } from '@core/ctx';
import { boot, calls, onFetch, type Call, type Reply } from '@core/test/env';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import kit from '@kit/agent/Conversation.strings.en.json';
import kitStates from '@kit/states/strings.en.json';
import { attachStrings as conv } from '../attach/links';
import type * as FilesLinks from '../files/links';
import own from './add/Add.strings.en.json';
import type { AddPage } from './add/useFiles';
import { registerTargets, SAY_LOCK, viewOf } from './data';
import type { FilePolicy } from './files.logic';
import { Say } from './parts/Say';
import strings from './strings.en.json';

vi.mock('./voice/TalkHost', () => ({
  useTalkSlots: () => ({ notes: [] }),
}));

const REALM = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const OWN = '64f0c0ffee0000000000c001';
const BETA = '64f0c0ffee0000000000c002';
const MiB = 1024 * 1024;

// The Files page's reads, as its links hand them on: the computers, folder listings and one file's bytes (held back on wish).
const disk = vi.hoisted(() => ({ read: [] as string[], wait: null as Promise<void> | null, down: false, rows: [] as { id: string; realm_ids?: string[] }[], sizes: {} as Record<string, number | null> }));
vi.mock('../files/links', async (orig) => {
  const React = await import('react');
  const real = await orig<typeof FilesLinks>();
  const at = (id: string, name: string, realm_ids?: string[]) => ({ id, name, project_id: `p-${name}`, server_name: 'node', status: 'running', rules: 'open' as const, ...(realm_ids ? { realm_ids } : {}) });
  const REALM_A = 'aaaaaaaaaaaaaaaaaaaaaaa1';
  const rows = [at('64f0c0ffee0000000000c003', 'far', ['bbbbbbbbbbbbbbbbbbbbbbb2']), at('64f0c0ffee0000000000c002', 'beta', [REALM_A]), at('64f0c0ffee0000000000c001', 'atlas', [REALM_A]), at('64f0c0ffee0000000000c004', 'odd')];
  const computers = rows.map((r) => ({ id: r.id, name: r.name, running: true, state: 'Running' }));
  const entries = () => [
    { name: 'orders.csv', dir: false, size: 14, modified: null, lossy: false, type: 'file' },
    { name: 'dump.sql', dir: false, size: 'dump.sql' in disk.sizes ? disk.sizes['dump.sql']! : 48_200_000, modified: null, lossy: false, type: 'file' },
  ];
  return {
    ...real,
    useFileChooserHost: () => {
      const [place, setPlace] = React.useState<{ computer: string | null; dir: string } | null>(null);
      const want = React.useCallback((p: { computer: string | null; dir: string } | null) => setPlace(p), []);
      return {
        reads: { folder: { place, entries: place ? entries() : [] }, want }, computers, computersStatus: undefined, places: [],
        computerOf: (id: string) => rows.find((r) => r.id === id),
      };
    },
    freshListing: async () => ({ entries: entries(), whole: true }),
    readFileBytes: async (c: { id: string }, path: string) => {
      disk.read.push(`${c.id}:${path}`);
      await disk.wait;
      if (disk.down) throw { kind: 'unreachable' };
      if (path === '/home/dump.sql' && disk.sizes['dump.sql'] !== 2_000_000) throw { kind: 'too_large' };
      return new TextEncoder().encode(`id,total\n${c.id.slice(-1)},20\n`);
    },
  };
});

const key = `${OWN}~${REALM}~chief`;
const uid = 'bot-1';
const policy: FilePolicy = {
  accept_owner: true, allowed_kinds: ['image', 'text', 'markdown', 'csv', 'json'], any_type_owner: false,
  max_file_bytes: 10 * MiB, max_files_per_message: 4, retention_days: 7, max_disk_bytes: 256 * MiB, vision_fallback: 'agent',
};
const NONE: Reply = { status: 404, body: { code: 'not_found' } };
const LOST: Reply = { status: 0, network: true };
let stored = 0;
const taken = (c: Call): Reply => ({ status: 202, body: { message_id: 'm1', state: 'posted', turn_id: 't1',
  files: ((c.body as { attachments?: { name: string; media_type: string; data: string }[] }).attachments ?? []).map((a) => ({
    id: `bf_7KQ2M9T4XW1HB3Z${'ABCDEFGH'[stored++ % 8]!}`, ref: `f${stored}`, name: a.name, kind: a.media_type === 'text/csv' ? 'csv' : 'text', media_type: a.media_type, size: atob(a.data).length, state: 'bound',
  })) } });
const takes = (c: Call): Reply => (c.method === 'POST' ? taken(c) : NONE);
const chat = (over: Record<string, unknown> = {}, session = 'sess-a') => (
  <Say bot={viewOf({ id: 'chief', uid, name: 'Chief', files: policy, turn_running: false, queued: 0, session_id: session, revision: 4, ...over }, key)} botKey={key} fileCap leadFiles="on" />
);
const show = (over?: Record<string, unknown>) => render(chat(over), { wrapper: CoreQueryProvider });
const posts = () => calls.filter((c) => c.method === 'POST');
const words = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: strings['say.label'] });
const write = (value: string) => fireEvent.change(words(), { target: { value } });
const sendButton = () => screen.getByRole('button', { name: strings['say.send'] });
const send = () => act(async () => { fireEvent.click(sendButton()); });
const box = () => screen.queryByRole('list', { name: kit['agent.attList'] });
const inBox = (name: string) => waitFor(() => expect(box()?.textContent).toContain(name));
const drop = (root: HTMLElement, ...files: File[]) => act(async () => { fireEvent.change(root.querySelector('input[type=file]')!, { target: { files } }); });
const menu = () => { fireEvent.click(screen.getByRole('button', { name: strings['files.attach'] })); return screen.getByRole('menu'); };
const openWindow = async () => {
  const item = within(menu()).getAllByRole('menuitem').find((x) => x.textContent!.startsWith('From a computer'))!;
  await act(async () => { fireEvent.click(item); });
  return screen.findByRole('dialog', { name: conv['conv.add.computer.title'] });
};
const pickRow = (d: HTMLElement, name: RegExp) => act(async () => { fireEvent.click(await within(d).findByRole('option', { name })); });
const attach = (d: HTMLElement) => act(async () => { fireEvent.click(within(d).getByRole('button', { name: conv['conv.add.attach'] })); });
const toComputer = async (d: HTMLElement, name: string) => {
  await userEvent.click(within(d).getByRole('button', { name: /Computer$/ }));
  await userEvent.click(within(await screen.findByRole('dialog', { name: 'Computer' })).getByRole('radio', { name: new RegExp(`^${name}`) }));
};

beforeEach(() => {
  boot({ realm: REALM });
  act(() => bump('account'));
  queryClient.clear();
  disk.read.length = 0;
  disk.wait = null;
  disk.down = false;
  disk.sizes = {};
  registerTargets([{ id: OWN, project_id: 'p1', server_name: 'sv1' }]);
  onFetch(takes);
});

describe('the message holds the person\'s words and the files, nothing else', () => {
  it('a file from another computer goes as its bytes and its name: no id, no computer, no path', async () => {
    show();
    const d = await openWindow();
    await toComputer(d, 'beta');
    await pickRow(d, /^orders\.csv/);
    await attach(d);
    await inBox('orders.csv');
    write('Sum these up');
    await send();
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0]!.body).toEqual({ text: 'Sum these up', attachments: [{ type: 'file', media_type: 'text/csv', name: 'orders.csv', data: btoa('id,total\n2,20\n') }] });
  });
  it('a file alone sends no text at all, so nothing of ours can be read as the person\'s answer to an approval', async () => {
    show();
    const d = await openWindow();
    await pickRow(d, /^orders\.csv/);
    await attach(d);
    await inBox('orders.csv');
    await send();
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(Object.keys(posts()[0]!.body as object)).toEqual(['attachments']);
    expect(JSON.stringify(posts()[0]!.body)).not.toMatch(/64f0c0ffee|atlas|"\//);
  });
  it('the menu offers one mention, the box\'s own "@"', () => {
    show();
    expect(menu().textContent?.match(/Mention/g)).toEqual(['Mention']);
  });
  it.each([['its size is known: nothing is read', 48_200_000, 0], ['its size is known only as it is read', null, 1]] as const)(
    'one that is too large says how large a file may be, and what does work today (%s)', async (_what, size, reads) => {
      disk.sizes = { 'dump.sql': size };
      show();
      const d = await openWindow();
      await pickRow(d, /^dump\.sql/);
      await attach(d);
      const line = await screen.findByText(/“dump\.sql”.*too large/);
      expect(line.textContent).toMatch(/1\sMB/);
      expect(line.textContent).toMatch(/[Aa]sk the Bot.*open it on atlas/);
      // Over 10 MB no setting helps, and none is named.
      expect(line.textContent!.includes(strings['files.any'])).toBe(size === null);
      expect(screen.queryByRole('button', { name: /Mention/ })).toBeNull();
      expect(disk.read).toHaveLength(reads);
      expect(box()).toBeNull();
    });
  it.each([['while its box is open', false], ['while its box is closed', true]])('one that is too large only as text: the line says that the setting raises the size, and the same file is read and goes in once it is on (%s)', async (_when, closed) => {
    disk.sizes = { 'dump.sql': 2_000_000 };
    const save = { run: vi.fn(), outcome: 'idle', running: false } as unknown as NonNullable<AddPage['save']>;
    const at = (files: FilePolicy) => (
      <Say bot={viewOf({ id: 'chief', uid, name: 'Chief', files, turn_running: false, queued: 0, session_id: 'sess-a', revision: 4 }, key)} botKey={key} fileCap leadFiles="on" adds={{ folder: '', save }} />
    );
    const view = render(at(policy), { wrapper: CoreQueryProvider });
    const d = await openWindow();
    await pickRow(d, /^dump\.sql/);
    await attach(d);
    expect(await screen.findByRole('button', { name: strings['files.any'] })).toBeInTheDocument();
    if (!closed) expect(screen.getByText(/“dump\.sql”.*too large/).textContent).toMatch(/“Accept any file type from me” raises that to 10\sMB/);
    expect(disk.read).toHaveLength(0);
    if (closed) await act(async () => { view.rerender(<p>Tasks</p>); });
    await act(async () => { view.rerender(at({ ...policy, any_type_owner: true })); });
    await inBox('dump.sql');
    expect(disk.read).toEqual([`${OWN}:/home/dump.sql`]);
    expect(screen.queryByText(/“dump\.sql”.*too large/)).toBeNull();
  });

  describe('one that is not too large any more, and is not in the box', () => {
    const any = { ...policy, any_type_owner: true };
    const at = (files: FilePolicy) => (
      <Say bot={viewOf({ id: 'chief', uid, name: 'Chief', files, turn_running: false, queued: 0, session_id: 'sess-a', revision: 4 }, key)} botKey={key} fileCap leadFiles="on" />
    );
    const refused = async (files: FilePolicy, size: number) => {
      disk.sizes = { 'dump.sql': size };
      const view = render(at(files), { wrapper: CoreQueryProvider });
      const d = await openWindow();
      await pickRow(d, /^dump\.sql/);
      await attach(d);
      await screen.findByText(/“dump\.sql”.*too large/);
      return view;
    };
    const tooLarge = () => screen.queryByText(/too large/);
    const again = () => screen.findByRole('button', { name: own['add.way.now'] });
    it.each<[string, FilePolicy, number, FilePolicy]>([
      ['any type is taken', policy, 2_000_000, any],
      ['the size was raised', { ...policy, max_file_bytes: 500_000 }, 900_000, policy],
    ])('its computer can\'t be read (%s): the line says that, and one press tries again', async (_what, before, size, after) => {
      const view = await refused(before, size);
      disk.down = true;
      await act(async () => { view.rerender(at(after)); });
      expect(await screen.findByText('dump.sql can\'t be read from here.')).toBeInTheDocument();
      expect(tooLarge()).toBeNull();
      disk.down = false;
      disk.sizes = { 'dump.sql': 2_000_000 };
      await userEvent.click(await again());
      await inBox('dump.sql');
    });
    it('the box takes nothing just then: the line says why, and the file goes in after that', async () => {
      const view = await refused(policy, 2_000_000);
      await act(async () => { view.rerender(at({ ...any, accept_owner: false })); });
      expect(screen.getByText(`Not added: dump.sql. ${strings['files.add.why.owner']}`)).toBeInTheDocument();
      expect(tooLarge()).toBeNull();
      expect(disk.read).toEqual([]);
      await act(async () => { view.rerender(at(any)); });
      await inBox('dump.sql');
    });
    it('it is being read: the line says so, and a second change of the rules does not read it twice', async () => {
      const view = await refused(policy, 2_000_000);
      let go = (): void => undefined;
      disk.wait = new Promise((ok) => { go = ok; });
      await act(async () => { view.rerender(at(any)); });
      expect(screen.getByText(`Not added: dump.sql. ${strings['files.reading']}`)).toBeInTheDocument();
      expect(tooLarge()).toBeNull();
      await act(async () => { view.rerender(at({ ...any, max_files_per_message: 3 })); });
      await act(async () => { go(); });
      await inBox('dump.sql');
      expect(disk.read).toEqual([`${OWN}:/home/dump.sql`]);
      expect(box()!.textContent!.split('dump.sql')).toHaveLength(2);
    });
  });
});

describe('two files of one name from two computers', () => {
  it('stay two in the box, each with its computer, and both go', async () => {
    show();
    const d = await openWindow();
    await pickRow(d, /^orders\.csv/);
    await toComputer(d, 'beta');
    await pickRow(d, /^orders\.csv/);
    await attach(d);
    await waitFor(() => expect(within(box()!).getAllByText('orders.csv')).toHaveLength(2));
    expect(box()!.textContent).toContain('from atlas');
    expect(box()!.textContent).toContain('from beta');
    await send();
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect((posts()[0]!.body as { attachments: { data: string }[] }).attachments.map((a) => atob(a.data).split('\n')[1])).toEqual(['1,20', '2,20']);
  });
});

describe('computer and right are asked again', () => {
  const only = (...ids: string[]) => ({ allowed_computers: ids });
  it('a computer whose realms the list does not say is not offered: nobody knows that the Bot may use it', async () => {
    show();
    const d = await openWindow();
    await userEvent.click(within(d).getByRole('button', { name: /Computer$/ }));
    const panel = within(await screen.findByRole('dialog', { name: 'Computer' }));
    for (const name of ['far', 'odd']) {
      const off = panel.getByRole('radio', { name: new RegExp(`^${name}`) });
      expect(off.getAttribute('aria-disabled') === 'true' || (off as HTMLInputElement).disabled).toBe(true);
    }
  });
  it('taken off the Bot\'s list while its window is open: the file is not read, and the window says why', async () => {
    const view = show();
    const d = await openWindow();
    await pickRow(d, /^orders\.csv/);
    await act(async () => { view.rerender(chat(only(BETA))); });
    await attach(d);
    expect(within(d).getByText(/^Not added: orders\.csv\. Not on this Bot.s list of allowed computers/)).toBeInTheDocument();
    expect(disk.read).toEqual([]);
    expect(box()).toBeNull();
  });
  it('taken off the list while the file is being read: what was read is not taken', async () => {
    let go = (): void => undefined;
    disk.wait = new Promise((ok) => { go = ok; });
    const view = show();
    const d = await openWindow();
    await pickRow(d, /^orders\.csv/);
    await attach(d);
    await waitFor(() => expect(disk.read).toHaveLength(1));
    await act(async () => { view.rerender(chat(only(BETA))); });
    await act(async () => { go(); });
    expect(await within(d).findByText(/^Not added: orders\.csv\./)).toBeInTheDocument();
    expect(box()).toBeNull();
  });
  it('taken off the list with the file in the box: Send waits and says which file, until it is taken out', async () => {
    const view = show();
    const d = await openWindow();
    await pickRow(d, /^orders\.csv/);
    await attach(d);
    await inBox('orders.csv');
    write('Hello');
    await act(async () => { view.rerender(chat(only(BETA))); });
    await send();
    expect(posts()).toEqual([]);
    expect(screen.getAllByText(/“orders\.csv” is from atlas.*Remove it/).length).toBeGreaterThan(0);
    await act(async () => { fireEvent.click(within(box()!).getByRole('button')); });
    await send();
    await waitFor(() => expect(posts()).toHaveLength(1));
  });
});

describe('what is added while a message is on its way', () => {
  it('stays for the next message when that one was taken', async () => {
    onFetch((c) => (c.method === 'POST' ? { ...taken(c), delayMs: 300 } : NONE));
    const { container } = show();
    await drop(container, new File(['a'], 'a.txt'));
    await inBox('a.txt');
    await send();
    await waitFor(() => expect(posts()).toHaveLength(1));
    await drop(container, new File(['b'], 'b.txt'));
    await waitFor(() => expect(box()?.textContent ?? '').not.toContain('a.txt'));
    await inBox('b.txt');
    expect((posts()[0]!.body as { attachments: { name: string }[] }).attachments.map((a) => a.name)).toEqual(['a.txt']);
  });
  it('stays when the answer is lost, and the lost message\'s file comes back beside it', async () => {
    onFetch((c) => (c.method === 'POST' ? { ...LOST, delayMs: 200 } : NONE));
    const { container } = show();
    await drop(container, new File(['a'], 'a.txt'));
    await inBox('a.txt');
    await send();
    await drop(container, new File(['b'], 'b.txt'));
    await waitFor(() => expect(heldChanges(SAY_LOCK)).toHaveLength(1));
    await waitFor(() => expect(box()?.textContent).toContain('b.txt'));
    await userEvent.click(await screen.findByRole('button', { name: kitStates['err.stopTracking'] }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
    await inBox('a.txt');
    expect(box()!.textContent).toContain('b.txt');
  });
  it('one that comes while nobody knows whether the last message arrived is named, not lost without a word', async () => {
    onFetch((c) => (c.method === 'POST' ? LOST : NONE));
    const { container } = show();
    write('Hello');
    await send();
    await waitFor(() => expect(heldChanges(SAY_LOCK)).toHaveLength(1));
    await act(async () => { fireEvent.paste(words(), { clipboardData: { files: [new File(['b'], 'b.txt')], items: [], types: ['Files'], getData: () => '' } }); });
    await waitFor(() => expect(container.textContent).toMatch(/Not added: b\.txt\./));
  });
});

describe('the files of a box that is closed', () => {
  it('are there again when it is back (another tab of the Bot, another page), with the words', async () => {
    const view = show();
    write('Look');
    await drop(view.container, new File(['a'], 'a.txt'));
    await inBox('a.txt');
    await act(async () => { view.rerender(<p>Tasks</p>); });
    await act(async () => { view.rerender(chat()); });
    expect(words().value).toBe('Look');
    expect(box()?.textContent).toContain('a.txt');
    await send();
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect((posts()[0]!.body as { attachments: unknown[] }).attachments).toHaveLength(1);
  });
  it('are this Bot\'s and this account\'s alone', async () => {
    const view = show();
    await drop(view.container, new File(['a'], 'a.txt'));
    await inBox('a.txt');
    await act(async () => { view.rerender(<p>Tasks</p>); });
    await act(async () => { view.rerender(chat({ uid: 'bot-2' })); });
    expect(box()).toBeNull();
    await act(async () => { view.rerender(<p>Tasks</p>); });
    act(() => bump('account'));
    await act(async () => { view.rerender(chat()); });
    expect(box()).toBeNull();
  });
  it('of a message whose answer was lost come back also when the box was closed meanwhile', async () => {
    onFetch((c) => (c.method === 'POST' ? LOST : NONE));
    const view = show();
    write('Make a chart');
    await drop(view.container, new File(['a'], 'a.txt'));
    await inBox('a.txt');
    await send();
    await waitFor(() => expect(heldChanges(SAY_LOCK)).toHaveLength(1));
    await act(async () => { view.rerender(<p>Tasks</p>); });
    await act(async () => { view.rerender(chat()); });
    await userEvent.click(await screen.findByRole('button', { name: kitStates['err.stopTracking'] }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
    await inBox('a.txt');
    expect(words().value).toBe('Make a chart');
  });
  it('closing the browser\'s tab asks first while files stand in a box, and their contents are in no store of the browser', async () => {
    const asked = () => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
    const { container } = show();
    expect(asked()).toBe(false);
    await drop(container, new File(['a very particular content'], 'a.txt'));
    await inBox('a.txt');
    expect(asked()).toBe(true);
    // eslint-disable-next-line no-restricted-globals -- looks into the browser's stores to see that nothing was put there
    const kept = JSON.stringify([{ ...localStorage }, { ...sessionStorage }]);
    expect(kept).not.toContain(btoa('a very particular content').slice(0, 16));
    expect(kept).not.toContain('a very particular content');
    await act(async () => { fireEvent.click(within(box()!).getByRole('button')); });
    expect(asked()).toBe(false);
  });
});
