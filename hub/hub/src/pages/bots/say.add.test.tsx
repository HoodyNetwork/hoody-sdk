// Vitest: "+" in a Bot's message box. It is always there: when no file can be added its menu opens all the same, says why once, and
// offers the one thing that cures it. Its sources are the AI chat's (pages/attach). A read that fails after a good one takes
// nothing away, and only a second failed read in a row is said.
// drawn: what the menu offers and why it offers nothing is only seen with the box drawn and its menu open
import { CoreQueryProvider, queryClient } from '@core';
import { boot, calls, onFetch, type Call, type Reply } from '@core/test/env';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fileFrom, type FileAt } from '../attach/links';
import own from './add/Add.strings.en.json';
import { forBox } from './add/forBox';
import { outOfReach } from './add/reach';
import { addOffOf, noteOf, readCap } from './add/whyOff';
import { registerTargets, useFileCap, useSaveSettings, viewOf } from './data';
import { messageFits, type FilePolicy } from './files.logic';
import { Say } from './parts/Say';
import strings from './strings.en.json';

vi.mock('./voice/TalkHost', () => ({
  useTalkSlots: () => ({ notes: [] }),
}));

const realm = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const key = `c1~${realm}~chief`;
const uid = 'bot-1';
const policy: FilePolicy = {
  accept_owner: true, allowed_kinds: ['image', 'text', 'markdown', 'csv', 'json'], any_type_owner: false,
  max_file_bytes: 10 * 1024 * 1024, max_files_per_message: 4, retention_days: 7, max_disk_bytes: 256 * 1024 * 1024, vision_fallback: 'agent',
};
const botView = (over: Record<string, unknown> = {}) =>
  ({ ...viewOf({ id: 'chief', uid, name: 'Chief', files: policy, turn_running: false, queued: 0, session_id: 'sess-chief', revision: 4, ...over }, key), caps: { botExpect: true, botGateHttp: true, botTurnCancel: true } });
type SayProps = Parameters<typeof Say>[0];
function mount(o: Partial<SayProps> = {}, other: (c: Call) => Reply = () => ({ status: 404, body: { code: 'not_found' } })) {
  onFetch(other);
  const p = { bot: botView(), botKey: key, fileCap: true, leadFiles: 'on', ...o } as SayProps;
  return render(<Box {...p} />, { wrapper: CoreQueryProvider });
}
/** The box with the save the page keeps for it (BotPane). */
function Box(p: SayProps) {
  const save = useSaveSettings({ botKey: key, uid }, 'files');
  return <Say {...p} adds={{ folder: '', ...p.adds, save }} />;
}
const FILE_ITEMS = [/^From this device/, /^From a computer/, /^Notes/, /^From a URL/];
const plus = () => screen.queryByRole('button', { name: 'Attach files' });
/** Opens "+" and answers its menu. */
function openMenu() {
  fireEvent.click(plus()!);
  return screen.getByRole('menu');
}
const item = (name: RegExp) => within(screen.getByRole('menu')).getByRole('menuitem', { name });
const isOff = (name: RegExp) => item(name).getAttribute('aria-disabled') === 'true';
const isVersion = (c: Call) => c.method === 'GET' && /\/version(\?|$)/.test(c.url);
const lists = (names: readonly string[]): Reply => ({ status: 200, body: { capabilities: names.map((name) => ({ name, supported: true, available: true })) } });

beforeEach(() => {
  boot({ realm });
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});

describe('"+" is always there', () => {
  it.each([
    ['the agent lists no Bot files', { fileCap: false }],
    ['nobody knows yet whether it does', { fileCap: undefined }],
    ['"Accept files from me" is off', { bot: botView({ files: { ...policy, accept_owner: false } }) }],
    ['the conversation started before the Bot had file tools', { leadFiles: 'off' as const }],
  ])('%s', (_what, props) => {
    mount(props);
    expect(plus()).toBeInTheDocument();
  });
  it('while the message before has no answer yet', async () => {
    mount({}, (c) => (c.method === 'POST' ? { status: 202, body: { message_id: 'm1', state: 'posted', turn_id: 't1' }, delayMs: 400 } : { status: 404, body: { code: 'not_found' } }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Message the Bot' }), { target: { value: 'Hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true));
    expect(plus()).toBeInTheDocument();
  });
});

describe('a file can be added from this device and from any computer', () => {
  it('the menu: this device, a computer, notes, a web page, a mention; no screen where the browser can show none', () => {
    mount();
    expect(within(openMenu()).getAllByRole('menuitem').map((x) => x.textContent)).toEqual([
      expect.stringMatching(/^From this device/), expect.stringMatching(/^From a computer/), expect.stringMatching(/^Notes/), expect.stringMatching(/^From a URL/), 'Mention something']);
    for (const name of FILE_ITEMS) expect(isOff(name)).toBe(false);
  });
});

describe('what "+" says when no file can be added, and the one thing that cures it', () => {
  const owner = { bot: botView({ files: { ...policy, accept_owner: false } }) };
  const lead = { leadFiles: 'off' as const, adds: { folder: '', onRestart: () => undefined } };
  it.each([
    ['old', { fileCap: false }, 'files.add.cure.old'],
    ['owner', owner, 'files.add.cure.owner'],
    ['unread', { fileCap: 'failed' as const }, 'files.add.cure.again'],
    ['away', { fileCap: 'away' as const }, 'files.add.cure.again'],
    ['lead', lead, 'files.add.cure.lead'],
  ] as const)('%s: said once, every item is off, and the cure is first', (why, props, cure) => {
    mount(props as Partial<SayProps>);
    const menu = openMenu();
    expect(menu.textContent!.split(strings[`files.add.why.${why}`]).length - 1).toBe(1);
    expect(within(menu).getAllByRole('menuitem')[0]!.textContent).toContain(strings[cure].replace('…', ''));
    for (const name of FILE_ITEMS) expect(isOff(name)).toBe(true);
  });
  it('nobody knows yet: the menu says that it is being checked, no failure and no cure', () => {
    mount({ fileCap: null });
    const menu = openMenu();
    expect(menu.textContent!.split(strings['files.add.why.checking']).length - 1).toBe(1);
    expect(within(menu).getAllByRole('menuitem')[0]!.textContent).toMatch(/^From this device/);
    for (const name of FILE_ITEMS) expect(isOff(name)).toBe(true);
  });
  it('"Accept files from me" is turned on from the menu, with the Bot\'s uid and revision', async () => {
    mount(owner, (c) => (c.method === 'PATCH' ? { status: 200, body: { id: 'chief', uid, revision: 5, files: policy } } : { status: 404, body: {} }));
    openMenu();
    await act(async () => { fireEvent.click(item(/Turn on/)); });
    await waitFor(() => expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(1));
    const patch = calls.find((c) => c.method === 'PATCH')!;
    expect(patch.body).toEqual({ files: { accept_owner: true } });
    expect(patch.url).toContain(`expect_uid=${uid}`);
    expect(patch.url).toContain('expect_revision=4');
  });
  it('a switch whose save got no answer is not said to be on or off, and is asked for once', async () => {
    mount(owner, (c) => (c.method === 'PATCH' ? { status: 0, network: true } : { status: 404, body: {} }));
    openMenu();
    await act(async () => { fireEvent.click(item(/Turn on/)); });
    expect(await screen.findByText(strings['settings.maybe'])).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(1);
  });
  it('a new conversation is asked for, never started by itself', async () => {
    const onRestart = vi.fn();
    mount({ leadFiles: 'off', adds: { folder: '', onRestart } });
    openMenu();
    expect(item(/Start a new conversation/).textContent).toContain(strings['files.add.cure.leadWhat']);
    await act(async () => { fireEvent.click(item(/Start a new conversation/)); });
    expect(onRestart).toHaveBeenCalledTimes(1);
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });
  it('a file that is pasted all the same is named with that reason, not ignored', async () => {
    const { container } = mount(owner);
    fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [new File(['a'], 'a.txt')] } });
    expect(await screen.findByText(own['add.left'].replace('{{names}}', 'a.txt').replace('{{why}}', strings['files.add.why.owner']))).toBeInTheDocument();
  });
  it('the reason that is said is the one whose cure comes first', () => {
    const of = (o: Partial<Parameters<typeof addOffOf>[0]>) => addOffOf({ cap: true, policy, lead: 'on', held: false, count: 0, ...o });
    const off = { ...policy, accept_owner: false };
    expect(of({})).toBeNull();
    expect(of({ cap: false, policy: off })).toBe('old');
    expect(of({ cap: 'failed', policy: off })).toBe('owner');
    expect(of({ cap: 'failed', lead: 'off' })).toBe('unread');
    expect(of({ lead: 'off', held: true })).toBe('lead');
    expect(of({ held: true, count: 4 })).toBe('held');
    expect(of({ count: 4 })).toBe('full');
    expect(of({ cap: null })).toBe('checking');
    expect(of({ cap: null, policy: off })).toBe('owner');
    expect(of({ cap: null, policy: undefined })).toBe('checking');
    expect(of({ policy: undefined })).toBe('away');
  });
});

describe('the rules, as they are asked', () => {
  it('the size asked before a read is the one the Bot takes for that kind', () => {
    expect(readCap('a.txt', policy, 16 * 1024 * 1024)).toBe(1024 * 1024);
    expect(readCap('a.txt', { ...policy, any_type_owner: true }, 16 * 1024 * 1024)).toBe(10 * 1024 * 1024);
    expect(readCap('a.PNG', policy, 16 * 1024 * 1024)).toBe(16 * 1024 * 1024);
    const pdf = { ...policy, allowed_kinds: ['pdf'], supported_kinds: ['pdf'], max_file_bytes: 3 * 1024 * 1024 };
    expect(readCap('scan.PDF', pdf, 16 * 1024 * 1024)).toBe(pdf.max_file_bytes);
    expect(readCap('scan.pdf', { ...pdf, allowed_kinds: [] }, 16 * 1024 * 1024)).toBe(pdf.max_file_bytes);
    expect(readCap('scan.pdf', policy, 16 * 1024 * 1024)).toBe(1024 * 1024);
    expect(readCap('a.txt', pdf, 16 * 1024 * 1024)).toBe(1024 * 1024);
    // The Bot would take 10 MB; one message holds less.
    const most = readCap('scan.pdf', { ...pdf, max_file_bytes: 10 * 1024 * 1024 }, 16 * 1024 * 1024);
    const wire = (bytes: number) => [{ type: 'file' as const, media_type: 'application/pdf' as const, name: 'scan.pdf', data: 'A'.repeat(Math.ceil(bytes / 3) * 4) }];
    expect(messageFits('', wire(most))).toBe(true);
    expect(messageFits('', wire(most + 1024))).toBe(false);
  });
  it('PDFs are said to be allowed larger only where they are', () => {
    const pdf = { ...policy, allowed_kinds: ['text', 'pdf'], supported_kinds: ['text', 'pdf'] };
    expect(noteOf(pdf)).toBe('add.notePdf');
    expect(noteOf({ ...pdf, max_file_bytes: 1024 * 1024 })).toBe('add.note');
    expect(noteOf({ ...pdf, max_file_bytes: 512 * 1024 })).toBe('add.note');
    expect(noteOf({ ...pdf, allowed_kinds: ['text'] })).toBe('add.note');
    expect(noteOf({ ...pdf, any_type_owner: true })).toBe('add.note');
    expect(noteOf(policy)).toBe('add.note');
    expect(noteOf(undefined)).toBe('add.note');
  });
  const bot = { realm, allowed: null, own: 'c1' };
  it.each([
    ['its own', { id: 'c1', realm_ids: [] }, bot, null],
    ['its own, whose realms nobody said', { id: 'c1', realm_ids: undefined }, bot, null],
    ['its own, off its list', { id: 'c1', realm_ids: [] }, { ...bot, allowed: ['c2'] }, 'list'],
    ['one of its realm', { id: 'c2', realm_ids: [realm] }, bot, null],
    ['one of another realm', { id: 'c3', realm_ids: ['x'] }, bot, 'realm'],
    ['one whose realms nobody said', { id: 'c3', realm_ids: undefined }, bot, 'unknown'],
    ['any one, for a Global Bot', { id: 'c3', realm_ids: undefined }, { ...bot, realm: 'global' }, null],
    ['one off its list', { id: 'c2', realm_ids: [realm] }, { ...bot, allowed: ['c1'] }, 'list'],
    ['one on its list', { id: 'c2', realm_ids: [realm] }, { ...bot, allowed: ['c2'] }, null],
  ] as const)('a computer a Bot can use: %s', (_what, c, b, want) => {
    expect(outOfReach(c, b)).toBe(want);
  });
});

describe('one chosen file as the box takes it (forBox)', () => {
  const at: FileAt = { name: 'orders.csv', computer: { id: 'c2', name: 'beta' }, path: '/orders.csv', size: 14 };
  it('a file of this device: under the conversation it was chosen in, and not read here', () => {
    const file = new File(['id\n1\n'], 'a.csv');
    const read = vi.fn();
    Object.defineProperty(file, 'arrayBuffer', { value: read });
    expect(forBox(file, 'c1')).toEqual({ conversation: 'c1', name: 'a.csv', file });
    expect(read).not.toHaveBeenCalled();
  });
  it('one from a computer: with the computer it came from beside it', () => {
    const file = fileFrom(new File(['x'], 'orders.csv'), 'beta:/orders.csv', at);
    expect(forBox(file, 'c1')).toEqual({ conversation: 'c1', name: 'orders.csv', file, at });
  });
});

describe('whether the agent takes files (useFileCap)', () => {
  const hook = () => renderHook(() => useFileCap(key, true), { wrapper: CoreQueryProvider });
  it('a read that fails after a good one takes nothing away', async () => {
    let ok = true;
    onFetch((c) => (isVersion(c) ? (ok ? lists(['bot_files']) : { status: 503, body: { code: 'service_unavailable' } }) : { status: 404, body: {} }));
    const h = hook();
    await waitFor(() => expect(h.result.current).toBe(true));
    ok = false;
    await act(async () => { await queryClient.refetchQueries(); });
    await waitFor(() => expect(queryClient.getQueryCache().getAll().some((q) => q.state.status === 'error')).toBe(true));
    expect(calls.filter(isVersion).length).toBeGreaterThan(1);
    expect(h.result.current).toBe(true);
  });
  it('an agent that lists no Bot files says so: false, not unknown', async () => {
    onFetch(() => lists([]));
    const h = hook();
    await waitFor(() => expect(h.result.current).toBe(false));
  });
  it('one failed read says nothing and is asked again by itself; only the second is said', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let answer: Reply = { status: 503, body: { code: 'service_unavailable' } };
      onFetch((c) => (isVersion(c) ? answer : { status: 404, body: {} }));
      const h = hook();
      expect(h.result.current).toBeNull();
      await waitFor(() => expect(calls.filter(isVersion)).toHaveLength(1));
      await act(async () => { await vi.advanceTimersByTimeAsync(50); });
      expect(h.result.current).toBeNull();
      await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
      expect(calls.filter(isVersion).length).toBeGreaterThanOrEqual(2);
      expect(h.result.current).toBe('failed');
      answer = lists(['bot_files']);
      await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
      expect(h.result.current).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
