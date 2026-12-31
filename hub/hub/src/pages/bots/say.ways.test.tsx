// Vitest: whoever is stopped by a file gets the way out in the same line, and the same file then goes in without being chosen again: a
// setting of the Bot is switched on after one question, its Settings open at the right place, a stopped computer is started.
// drawn: the way out is a button in the line that says why, and it is pressed here as a person presses it
import { CoreQueryProvider, heldChanges, queryClient } from '@core';
import { bump } from '@core/ctx';
import { boot, onFetch } from '@core/test/env';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import kit from '@kit/agent/Conversation.strings.en.json';
import kitForms from '@kit/forms/forms.strings.en.json';
import kitStates from '@kit/states/strings.en.json';
import { fileFrom } from '../attach/links';
import own from './add/Add.strings.en.json';
import type { AddPage } from './add/useFiles';
import { registerTargets, SAY_LOCK, viewOf, type Computer } from './data';
import type * as Data from './data';
import type { FilePolicy } from './files.logic';
import { Say } from './parts/Say';
import { interpolate } from '@kit';
import strings from './strings.en.json';

vi.mock('./voice/TalkHost', () => ({ useTalkSlots: () => ({ notes: [] }) }));
const start = vi.hoisted(() => ({ run: vi.fn(async () => ({ outcome: 'done' })) }));
vi.mock('./data', async (orig) => ({ ...(await orig<typeof Data>()), useStartComputer: () => ({ run: start.run, running: false, heldComputer: () => false, holds: [] }) }));

const REALM = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const key = `c1~${REALM}~chief`;
const policy: FilePolicy = {
  accept_owner: true, allowed_kinds: ['image', 'text', 'markdown', 'csv', 'json'], any_type_owner: false,
  max_file_bytes: 10 * 1024 * 1024, max_files_per_message: 4, retention_days: 7, max_disk_bytes: 256 * 1024 * 1024, vision_fallback: 'agent',
};
const save = { run: vi.fn(async () => ({ outcome: 'done' as const })), outcome: 'idle', running: false } as unknown as NonNullable<AddPage['save']>;
const onSettings = vi.fn();
const computer = (id: string, name: string, state = 'running') => ({ id, name, server: 'node', flag: '', state, realmIds: [REALM], listState: 'ok', suspended: 0, hasMore: false }) as unknown as Computer;
const chat = (files: Partial<FilePolicy> = {}, over: Record<string, unknown> = {}, adds: Partial<AddPage> = {}) => (
  <Say bot={viewOf({ id: 'chief', uid: 'bot-1', name: 'Chief', files: { ...policy, ...files }, turn_running: false, queued: 0, session_id: 'sess-a', revision: 4, ...over }, key)}
    botKey={key} fileCap leadFiles="on" adds={{ folder: '', save, onSettings, ...adds }} />
);
const show = (...a: Parameters<typeof chat>) => render(chat(...a), { wrapper: CoreQueryProvider });
const give = (root: HTMLElement, ...files: File[]) => act(async () => { fireEvent.change(root.querySelector('input[type=file]')!, { target: { files } }); });
const box = () => screen.queryByRole('list', { name: kit['agent.attList'] });
const inBox = (name: string) => waitFor(() => expect(box()?.textContent).toContain(name));
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));
const from = () => fileFrom(new File(['a'], 'a.txt'), 'beta:/a.txt', { name: 'a.txt', computer: { id: 'c2', name: 'beta' }, path: '/a.txt', size: 1 });

/** A file whose reading lasts until `go`. */
function slow(text: string, name: string) {
  const file = new File([text], name);
  const real = file.arrayBuffer.bind(file);
  let go = (): void => undefined;
  const wait = new Promise<void>((ok) => { go = ok; });
  file.arrayBuffer = async () => { await wait; return real(); };
  return { file, go: () => go() };
}

beforeEach(() => {
  boot({ realm: REALM });
  act(() => bump('account'));
  queryClient.clear();
  vi.clearAllMocks();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
  onFetch(() => ({ status: 404, body: { code: 'not_found' } }));
});

describe('the way out of a refusal', () => {
  it('a file type the Bot does not take: switched on after one question, and the same file goes in by itself', async () => {
    const view = show();
    await give(view.container, new File(['%PDF-1.7'], 'scan.pdf'));
    await press(strings['files.any']);
    const ask = await screen.findByRole('alertdialog');
    expect(within(ask).getByText(strings['files.anyWarning'])).toBeInTheDocument();
    expect(within(ask).getByText('It stays on afterwards. You can turn it off in the Bot’s Files settings.')).toBeInTheDocument();
    expect(save.run).not.toHaveBeenCalled();
    await userEvent.click(within(ask).getByRole('button', { name: strings['files.any'] }));
    expect(save.run).toHaveBeenCalledWith({ patch: { files: { any_type_owner: true } }, uid: 'bot-1', revision: 4 });
    await act(async () => { view.rerender(chat({ any_type_owner: true })); });
    await inBox('scan.pdf');
    expect(screen.queryByRole('button', { name: 'Go on without scan.pdf' })).toBeNull();
    expect(screen.getByRole('button', { name: strings['say.send'] }).getAttribute('aria-disabled')).not.toBe('true');
  });
  it('one kind that is switched off: the Files settings open, and the file goes in once it is on', async () => {
    const view = show({ allowed_kinds: ['text'] });
    await give(view.container, new File(['a,b\n1,2\n'], 'orders.csv'));
    await press(own['add.way.settings']);
    expect(onSettings).toHaveBeenCalledWith('files');
    await act(async () => { view.rerender(chat({ allowed_kinds: ['text', 'csv'] })); });
    await inBox('orders.csv');
  });
  it('one too many: once a file is taken out, one press adds it', async () => {
    const view = show({ max_files_per_message: 1 });
    await give(view.container, new File(['a'], 'a.txt'), new File(['b'], 'b.txt'));
    await inBox('a.txt');
    expect(screen.queryByRole('button', { name: own['add.way.now'] })).toBeNull();
    await userEvent.click(within(box()!).getByRole('button'));
    await press(own['add.way.now']);
    await inBox('b.txt');
    expect(screen.queryByRole('button', { name: 'Go on without b.txt' })).toBeNull();
  });
  it('too many while the box is full: the setting that gives more room opens, and the files go in once it is raised', async () => {
    const view = show({ max_files_per_message: 1 });
    await give(view.container, new File(['a'], 'a.txt'), new File(['b'], 'b.txt'), new File(['c'], 'c.txt'));
    await press(own['add.way.settings']);
    expect(onSettings).toHaveBeenCalledWith('files');
    await act(async () => { view.rerender(chat({ max_files_per_message: 3 })); });
    await inBox('b.txt');
    await inBox('c.txt');
    expect(within(box()!).getAllByRole('button')).toHaveLength(3);
  });
  it('files are switched off: the switch is in the line, and the file goes in once it is on', async () => {
    const view = show({ accept_owner: false });
    await give(view.container, new File(['a'], 'a.txt'));
    await press(strings['files.add.cure.owner']);
    expect(save.run).toHaveBeenCalledWith({ patch: { files: { accept_owner: true } }, uid: 'bot-1', revision: 4 });
    await act(async () => { view.rerender(chat()); });
    await inBox('a.txt');
  });
  it('its computer was stopped: it is started from that line', async () => {
    const view = show({}, {}, { computers: [computer('c1', 'atlas'), computer('c2', 'beta')] });
    await give(view.container, from());
    await inBox('a.txt');
    await act(async () => { view.rerender(chat({}, {}, { computers: [computer('c1', 'atlas'), computer('c2', 'beta', 'stopped')] })); });
    await press(interpolate(strings['list.stoppedComputer.start'], { computer: 'beta' }));
    expect(start.run).toHaveBeenCalledWith({ computerId: 'c2' });
    // A start that did not go through is said where it was pressed.
    expect(screen.queryByText(kitForms['outcome.failedShort'])).toBeNull();
    start.run.mockResolvedValueOnce({ outcome: 'failed' });
    await press(interpolate(strings['list.stoppedComputer.start'], { computer: 'beta' }));
    expect(await screen.findByText(kitForms['outcome.failedShort'])).toBeInTheDocument();
    // It runs again: nothing is chosen anew, and Send is free.
    await act(async () => { view.rerender(chat({}, {}, { computers: [computer('c1', 'atlas'), computer('c2', 'beta')] })); });
    expect(screen.queryByRole('button', { name: interpolate(strings['list.stoppedComputer.start'], { computer: 'beta' }) })).toBeNull();
    expect(box()?.textContent).toContain('a.txt');
  });
  it('the rules changed under a file that stands in the box: the Files settings open', async () => {
    const view = show();
    await give(view.container, new File(['a'], 'a.txt'));
    await inBox('a.txt');
    await act(async () => { view.rerender(chat({ allowed_kinds: ['image'] })); });
    await press(own['add.way.settings']);
    expect(onSettings).toHaveBeenCalledWith('files');
  });
  it('its computer is not on the Bot\'s list any more: the list opens', async () => {
    const computers = [computer('c1', 'atlas'), computer('c2', 'beta')];
    const view = show({}, { allowed_computers: ['c1', 'c2'] }, { computers });
    await give(view.container, from());
    await inBox('a.txt');
    await act(async () => { view.rerender(chat({}, { allowed_computers: ['c1'] }, { computers })); });
    await press('Open the Bot’s list of computers');
    expect(onSettings).toHaveBeenCalledWith('guardrails');
  });
});

describe('a setting that changed while the line could not see it', () => {
  const pdf = () => new File(['%PDF-1.7'], 'scan.pdf');
  it.each<[string, Partial<FilePolicy>, () => File[], Partial<FilePolicy>]>([
    ['its type', {}, () => [pdf()], { any_type_owner: true }],
    ['its kind', { allowed_kinds: ['text'] }, () => [new File(['a,b\n1,2\n'], 'scan.pdf.csv')], {}],
    ['its size', { max_file_bytes: 4 }, () => [new File(['hello'], 'scan.pdf.txt')], {}],
    ['how many', { max_files_per_message: 1 }, () => [new File(['a'], 'a.txt'), new File(['b'], 'scan.pdf.txt')], {}],
    ['whether any are taken', { accept_owner: false }, () => [new File(['a'], 'scan.pdf.txt')], {}],
  ])('the box was closed (%s): the file goes in when it opens again, once, and no button offers what is on already', async (_what, before, files, after) => {
    const view = show(before);
    await give(view.container, ...files());
    await screen.findByRole('button', { name: /^Go on without scan\.pdf/ });
    await act(async () => { view.rerender(<p>Tasks</p>); });
    await act(async () => { view.rerender(chat(after)); });
    await inBox('scan.pdf');
    expect(screen.queryByRole('button', { name: /^Go on without/ })).toBeNull();
    expect(box()!.textContent!.split('scan.pdf')).toHaveLength(2);
    expect(save.run).not.toHaveBeenCalled();
  });
  it('a box that is opened, closed and opened in one go (React\'s strict mode) takes the file once and leaves none behind', async () => {
    const view = show();
    await give(view.container, pdf());
    await act(async () => { view.rerender(<p>Tasks</p>); });
    await act(async () => { view.rerender(<StrictMode>{chat({ any_type_owner: true })}</StrictMode>); });
    await inBox('scan.pdf');
    expect(screen.queryByRole('button', { name: /^Go on without/ })).toBeNull();
    expect(box()!.textContent!.split('scan.pdf')).toHaveLength(2);
  });
  it('nobody knew whether the last message arrived: the file goes in once that is settled', async () => {
    onFetch((c) => (c.method === 'POST' ? { status: 0, network: true, delayMs: 200 } : { status: 404, body: { code: 'not_found' } }));
    const view = show();
    fireEvent.change(screen.getByRole('textbox', { name: strings['say.label'] }), { target: { value: 'Hello' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: strings['say.send'] })); });
    await give(view.container, pdf());
    await screen.findByRole('button', { name: strings['files.any'] });
    await waitFor(() => expect(heldChanges(SAY_LOCK)).toHaveLength(1));
    await act(async () => { view.rerender(chat({ any_type_owner: true })); });
    expect(screen.queryByRole('button', { name: strings['files.any'] })).toBeNull();
    expect(box()).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: kitStates['err.stopTracking'] }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
    await inBox('scan.pdf');
  });
  it('the file was still being read under the old rules: it goes in by itself', async () => {
    const view = show();
    const file = slow('%PDF-1.7', 'scan.pdf');
    await give(view.container, file.file);
    await act(async () => { view.rerender(chat({ any_type_owner: true })); });
    await act(async () => { file.go(); });
    await inBox('scan.pdf');
    expect(screen.queryByRole('button', { name: /^Go on without/ })).toBeNull();
  });
  it.each<[string, Partial<FilePolicy>, Partial<FilePolicy>]>([
    ['the first change let it in', { any_type_owner: true }, { any_type_owner: true, max_files_per_message: 3 }],
    ['only the second one does', { max_files_per_message: 3 }, { any_type_owner: true, max_files_per_message: 3 }],
  ])('the rules change once more while the file is read again (%s): it stands in the box once', async (_what, first, second) => {
    const view = show();
    const file = pdf();
    await give(view.container, file);
    await screen.findByRole('button', { name: strings['files.any'] });
    const held = slow('%PDF-1.7', 'scan.pdf');
    file.arrayBuffer = () => held.file.arrayBuffer();
    await act(async () => { view.rerender(chat(first)); });
    await act(async () => { view.rerender(chat(second)); });
    expect(box()).toBeNull();
    await act(async () => { held.go(); });
    await inBox('scan.pdf');
    // One more file comes through after it, so whatever was still on its way is there too.
    await give(view.container, new File(['z'], 'z.txt'));
    await inBox('z.txt');
    expect(box()!.textContent!.split('scan.pdf')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /^Go on without/ })).toBeNull();
  });
  it('a change that does not help leaves the line as it is, and the file is tried once', async () => {
    const view = show();
    const file = pdf();
    const reads = vi.spyOn(file, 'arrayBuffer');
    await give(view.container, file);
    await press(strings['files.any']);
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));
    const before = reads.mock.calls.length;
    await act(async () => { view.rerender(chat({ allowed_kinds: ['text'] })); });
    await screen.findByRole('button', { name: strings['files.any'] });
    await act(async () => { view.rerender(<p>Tasks</p>); });
    await act(async () => { view.rerender(chat({ allowed_kinds: ['text'] })); });
    expect(await screen.findByRole('button', { name: strings['files.any'] })).toBeInTheDocument();
    expect(reads.mock.calls.length).toBe(before * 2);
    expect(box()).toBeNull();
  });
});

describe('"Add it now" while the file is being read', () => {
  it('pressed twice, the file stands in the box once', async () => {
    const view = show({ max_files_per_message: 2 });
    const file = slow('b', 'b.txt');
    await give(view.container, new File(['a'], 'a.txt'), new File(['c'], 'c.txt'), file.file);
    await inBox('c.txt');
    for (const _ of ['a.txt', 'c.txt']) await userEvent.click(within(box()!).getAllByRole('button')[0]!);
    const now = await screen.findByRole('button', { name: own['add.way.now'] });
    await userEvent.click(now);
    // At once, and again a moment later.
    fireEvent.click(now);
    await userEvent.click(now);
    await act(async () => { file.go(); });
    await inBox('b.txt');
    await give(view.container, new File(['d'], 'd.txt'));
    await waitFor(() => expect(view.container.textContent).toContain('d.txt'));
    expect(box()!.textContent!.split('b.txt')).toHaveLength(2);
  });
});
