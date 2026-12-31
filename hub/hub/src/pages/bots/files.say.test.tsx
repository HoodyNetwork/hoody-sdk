// Vitest: the composer's files with the agent's current contract: a conversation started before its lead had file tools
// (started.bot_file_tools), refusals that name the Files setting and the size limit, a message the Bot dropped (its
// delivery unknown or not), a reset that has not opened the next session yet, and a delete or archive delete whose
// outcome the agent could not confirm (503 details.reason outcome_unknown).
import { CoreQueryProvider, heldChanges, queryClient } from '@core';
import { boot, calls, onFetch, type Call, type Reply } from '@core/test/env';
import { formatBytes, mentionStrings as mention } from '@kit';
import show from '@kit/show/Show.strings.en.json';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import own from './add/Add.strings.en.json';
import { registerTargets, SAY_LOCK, useBotAction, useFileDelete, useLeadFiles, useMessageTask, useSay, viewOf } from './data';
import type { FileManifest, FilePolicy, InlineFile } from './files.logic';
import { Say } from './parts/Say';
import strings from './strings.en.json';
import { voiceWords } from './voice/voiceWords';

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
const origin = { kind: 'bot', bot_uid: uid, bot_id: 'chief', realm };
const session = (started: Record<string, unknown>) => ({ session: { id: 'sess-chief', origin }, attached: true, started });
const isSession = (c: Call) => c.method === 'GET' && /\/sessions\/sess-chief(\?|$)/.test(c.url);
const posts = () => calls.filter((c) => c.method === 'POST');
const botView = (over: Record<string, unknown> = {}) =>
  viewOf({ id: 'chief', uid, name: 'Chief', files: policy, turn_running: false, queued: 0, session_id: 'sess-chief', ...over }, key);
const textFile = { type: 'file', media_type: 'text/plain', name: 'notes.txt', data: 'aGk=' } as const satisfies InlineFile;
const manifest = [{ name: textFile.name, size: 2, sha256: 'a'.repeat(64) }] satisfies FileManifest[];
const fileId = 'bf_7KQ2M9T4XW1HB3ZD';

/** Mounts Say for the Bot (its conversation takes files: `leadFiles` 'on'), answering every call with `other`. */
function mount(other: (c: Call) => Reply = () => ({ status: 404, body: { code: 'not_found' } }), leadFiles: 'on' | 'off' | null = 'on') {
  onFetch(other);
  return render(<Say bot={botView()} botKey={key} fileCap leadFiles={leadFiles} />, { wrapper: CoreQueryProvider });
}
const attach = () => screen.queryByRole('button', { name: strings['files.attach'] });
async function addAndSend(container: HTMLElement) {
  const picker = container.querySelector<HTMLInputElement>('input[type=file]')!;
  fireEvent.change(picker, { target: { files: [new File(['hi'], 'notes.txt')] } });
  expect(await screen.findByText('notes.txt')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: strings['say.send'] }));
}

/** This browser can show a window or a screen. */
const browserShares = () => {
  vi.stubGlobal('isSecureContext', true);
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getDisplayMedia: vi.fn() } });
};
afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'mediaDevices');
});
beforeEach(() => {
  boot({ realm });
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});

describe('a conversation started before its lead had file tools', () => {
  /** useLeadFiles for the Bot whose view names `sid`, answering its session read with `body`. */
  function lead(body: unknown, sid: string | null = 'sess-chief') {
    onFetch((c) => (isSession(c) ? { status: 200, body } : { status: 404, body: { code: 'not_found' } }));
    return renderHook(() => useLeadFiles(key, sid, uid, true), { wrapper: CoreQueryProvider });
  }
  it.each([
    ['started without file tools', session({ backend: 'llm' }), 'off'],
    ['file tools listed', session({ backend: 'llm', bot_file_tools: true }), 'on'],
  ])('reads the Bot session in its realm: %s', async (_what, body, want) => {
    const hook = lead(body);
    await waitFor(() => expect(hook.result.current).toBe(want));
    const read = calls.filter(isSession);
    expect(read).toHaveLength(1);
    expect(read[0]!.url.includes(realm) || Object.values(read[0]!.headers).includes(realm)).toBe(true);
  });
  it('a session read that cannot say (another Bot uid) is not known', async () => {
    const hook = lead({ ...session({}), session: { id: 'sess-chief', origin: { ...origin, bot_uid: 'other' } } });
    await waitFor(() => expect(calls.some(isSession)).toBe(true));
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(hook.result.current).toBeNull();
  });
  it('after a reset that answered an empty session id, reads no session', async () => {
    const hook = lead(session({}), null);
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(hook.result.current).toBeNull();
    expect(calls.some((c) => c.url.includes('/sessions/'))).toBe(false);
    expect(botView({ session_id: '' }).sessionId).toBeNull();
  });
  it('the composer says, kindly, that a restart turns files on; "+" stays, and every item that adds a file is off (say.add.test.tsx)', async () => {
    mount(undefined, 'off');
    expect(screen.getByText(strings['files.leadOff'])).toBeInTheDocument();
    expect(strings['files.leadOff']).toMatch(/Restarting the conversation turns them on/);
    await userEvent.click(attach()!);
    const rows = await screen.findAllByRole('menuitem');
    expect(rows[0]).toHaveTextContent(strings['files.add.cure.lead']);
    expect(rows.length).toBeGreaterThan(4);
    // "Mention something" adds no file: it stays on.
    expect(rows.slice(1).filter((row) => row.getAttribute('aria-disabled') !== 'true').map((row) => row.textContent)).toEqual([expect.stringContaining(mention.at)]);
  });
  it('"Restarting the conversation turns them on" has the restart beside it, and "Turn on Accept files from me" the Files settings', async () => {
    onFetch(() => ({ status: 404, body: { code: 'not_found' } }));
    const onRestart = vi.fn(), onSettings = vi.fn();
    const box = (accept_owner: boolean) => <Say bot={botView({ files: { ...policy, accept_owner } })} botKey={key} fileCap leadFiles="off" adds={{ folder: '', onRestart, onSettings }} />;
    const { rerender } = render(box(true), { wrapper: CoreQueryProvider });
    await userEvent.click(screen.getByRole('button', { name: strings['conv.reset'] }));
    expect(onRestart).toHaveBeenCalledTimes(1);
    rerender(box(false));
    await userEvent.click(screen.getByRole('button', { name: own['add.way.settings'] }));
    expect(onSettings).toHaveBeenCalledWith('files');
    expect(screen.queryByRole('button', { name: strings['conv.reset'] })).toBeNull();
  });
  it.each([['on'], [null]] as const)('the composer offers attachments with no restart note when the conversation reads %s', (state) => {
    mount(undefined, state);
    expect(attach()).toBeInTheDocument();
    expect(screen.queryByText(strings['files.leadOff'])).toBeNull();
  });
  it('"Attach files" opens a menu: this device, a computer, notes, the screen where the browser can show it, a web page, and a mention', async () => {
    const labels = [strings['files.add.device'], own['conv.add.computer'], own['conv.add.notes'], show['way.picture'], own['conv.add.url'], mention.at].map((label) => expect.stringContaining(label));
    const menu = async () => {
      await userEvent.click(attach()!);
      return (await screen.findAllByRole('menuitem')).map((row) => row.textContent);
    };
    const first = mount();
    expect(await menu()).toEqual(labels.filter((_, i) => i !== 3));
    first.unmount();
    browserShares();
    mount();
    expect(await menu()).toEqual(labels);
  });
  it('a Bot whose owner allows no pictures and no Markdown is not offered a picture, and a note says why it can\'t go', async () => {
    browserShares();
    onFetch(() => ({ status: 404, body: { code: 'not_found' } }));
    render(<Say bot={botView({ files: { ...policy, allowed_kinds: ['text'] } })} botKey={key} fileCap leadFiles="on" />, { wrapper: CoreQueryProvider });
    await userEvent.click(attach()!);
    expect(await screen.findByRole('menuitem', { name: new RegExp(strings['files.add.device']) })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: new RegExp(show['way.picture']) })).toBeNull();
    expect(screen.getByRole('menuitem', { name: new RegExp(own['conv.add.notes']) })).toHaveTextContent(strings['files.add.why.notes']);
  });
});

describe('a refused file names the Files setting that lifts it', () => {
  const refuse = (status: number, code: string, details?: Record<string, unknown>) => (c: Call): Reply =>
    c.method === 'POST' ? { status, body: { code, message: 'refused', ...(details ? { details } : {}) } } : { status: 404, body: {} };
  it.each([
    ['413 with the size setting', refuse(413, 'file_too_large', { max_bytes: 1048576, switch: 'max_file_bytes' }), () => strings['files.server.largeSwitch'].replace('{{max}}', formatBytes(1048576))],
    ['413 with a limit no setting lifts', refuse(413, 'file_too_large', { max_bytes: 4194304 }), () => strings['files.server.largeFixed'].replace('{{max}}', formatBytes(4194304))],
    ['415 needing any file type', refuse(415, 'file_type_refused', { switch: 'any_type_owner' }), () => strings['files.server.typeAny']],
    ['415 needing an allowed type', refuse(415, 'file_type_refused', { switch: 'allowed_kinds' }), () => strings['files.server.typeKind']],
    ['415 not accepted while the owner switch reads on', refuse(415, 'files_not_accepted'), () => strings['files.server.notAccepted']],
    ['507 storage full', refuse(507, 'bot_files_full', { switch: 'max_disk_bytes' }), () => strings['files.server.full']],
    // The agent's refusal of a text file over its kind cap: the switch that lifts it is any file type, not the size setting.
    ['413 text over its kind cap', refuse(413, 'file_too_large', { max_bytes: 1048576, switch: 'any_type_owner' }),
      () => strings['files.server.largeAny'].replace('{{max}}', formatBytes(1048576))],
    ['413 pictures too large together (no limit, no switch)', refuse(413, 'file_too_large'), () => strings['files.server.largePictures']],
    ['409 a file attached to too many waiting messages', refuse(409, 'file_busy'), () => strings['files.server.busy']],
  ])('%s', async (_what, other, words) => {
    const { container } = mount(other);
    await addAndSend(container);
    // The page keeps a number and its unit together with a no-break space; the search reads the page's spaces as plain ones.
    expect(await screen.findByText(words().replace(/\s/g, ' '))).toBeInTheDocument();
    expect(screen.getByText(strings['say.failed'])).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
  });
  it('a refusal whose details do not fit their code keeps the plain words for the code', async () => {
    const { container } = mount(refuse(413, 'file_too_large', { max_bytes: 1048576, switch: 'allowed_kinds' }));
    await addAndSend(container);
    expect(await screen.findByText(strings['files.server.large'])).toBeInTheDocument();
  });
});

describe('a message the Bot dropped', () => {
  const proof = [{ id: fileId, sha256: manifest[0]!.sha256 }];
  /** The POST's answer is lost; the key's receipt then says the Bot dropped it for `reason`, naming `files`. */
  const cut = (reason: string, files: readonly object[] = proof) => (c: Call): Reply => (c.method === 'POST' ? { status: 0, network: true }
    : { status: 200, body: { message_id: 'msg-1', state: 'dropped', reason, files } });
  /** The receipt of the file the composer tests attach (notes.txt, "hi"). */
  const hiProof = [{ id: fileId, sha256: '8f434346648f6b96df89dda901c5176b10a6d83961dd3c1ac88b59b2dc327aa4' }];
  it('delivery unknown: Check again keeps it held, never resends, and offers only Stop tracking', async () => {
    onFetch(cut('outcome_unknown'));
    const hook = renderHook(() => useSay(key), { wrapper: CoreQueryProvider });
    await act(async () => { expect((await hook.result.current.send('', [textFile], manifest)).outcome).toBe('pending'); });
    await act(async () => { expect(await hook.result.current.check()).toMatchObject({ t: 'dropped', held: true, dropped: { reason: 'outcome_unknown' } }); });
    expect(hook.result.current.held).toBe(true);
    expect(heldChanges(SAY_LOCK)).toHaveLength(1);
    expect(posts()).toHaveLength(1);
  });
  it('not delivered (its files unavailable): Check again frees the hold and says it was not sent', async () => {
    onFetch(cut('file_unavailable'));
    const hook = renderHook(() => useSay(key), { wrapper: CoreQueryProvider });
    await act(async () => { await hook.result.current.send('', [textFile], manifest); });
    await act(async () => { expect(await hook.result.current.check()).toMatchObject({ t: 'dropped', held: false, dropped: { reason: 'file_unavailable' } }); });
    expect(hook.result.current.held).toBe(false);
    expect(posts()).toHaveLength(1);
  });
  it('a dropped receipt naming other files proves nothing', async () => {
    onFetch((c) => (c.method === 'POST' ? { status: 0, network: true }
      : { status: 200, body: { message_id: 'msg-1', state: 'dropped', reason: 'key_conflict', files: [{ id: fileId, sha256: 'b'.repeat(64) }] } }));
    const hook = renderHook(() => useSay(key), { wrapper: CoreQueryProvider });
    await act(async () => { await hook.result.current.send('', [textFile], manifest); });
    await act(async () => { expect(await hook.result.current.check()).toEqual({ t: 'unknown' }); });
    expect(hook.result.current.held).toBe(true);
  });
  it('the composer asks to look at the conversation before sending again, with no Check again', async () => {
    const { container } = mount(cut('outcome_unknown', hiProof));
    await addAndSend(container);
    await userEvent.click(await screen.findByRole('button', { name: 'Check again' }));
    expect(await screen.findByText(strings['say.maybeDropped'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Check again' })).toBeNull();
    expect(screen.getByRole('button', { name: /Stop tracking/ })).toBeInTheDocument();
    expect(strings['say.maybeDropped']).not.toMatch(/wasn't sent|failed/i);
    expect(strings['say.maybeDropped']).toMatch(/Check the conversation before you send it again\.$/);
    expect(posts()).toHaveLength(1);
  });
  it('the composer says a message not delivered was not sent, and keeps the words for a new send', async () => {
    const { container } = mount(cut('file_unavailable', hiProof));
    await userEvent.type(screen.getByRole('textbox', { name: strings['say.label'] }), 'Make a chart');
    await addAndSend(container);
    await userEvent.click(await screen.findByRole('button', { name: 'Check again' }));
    expect(await screen.findByText(voiceWords('textDropped', 'file_unavailable'))).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: strings['say.label'] })).toHaveValue('Make a chart');
    expect(posts()).toHaveLength(1);
  });
});

describe('an outcome the agent could not confirm (503 details.reason outcome_unknown)', () => {
  const unknown = { status: 503, body: { code: 'service_unavailable', message: 'x', details: { reason: 'outcome_unknown' } } };
  it('a file delete stays held for Check again, never failed', async () => {
    onFetch((c) => (c.method === 'DELETE' ? unknown : { status: 404, body: { code: 'file_not_found' } }));
    const hook = renderHook(() => useFileDelete({ botKey: key, uid, id: fileId, ref: 'f3' }), { wrapper: CoreQueryProvider });
    await act(async () => { expect((await hook.result.current.remove()).outcome).toBe('pending'); });
    expect(hook.result.current.hold).toBeTruthy();
  });
  it('an archive delete (purge) stays unknown, never failed', async () => {
    onFetch((c) => (c.method === 'POST' ? unknown : { status: 200, body: {} }));
    const hook = renderHook(() => useBotAction({ botKey: key, uid }), { wrapper: CoreQueryProvider });
    let outcome = '';
    await act(async () => { outcome = (await hook.result.current.run({ action: 'purge' })).outcome; });
    expect(outcome).toBe('pending');
    expect(calls.filter((c) => c.method === 'POST' && c.url.includes('/purge'))).toHaveLength(1);
  });
  it.each([
    ['with details.reason outcome_unknown (an inline file may have been stored)', unknown],
    ['without a reason', { status: 503, body: { code: 'service_unavailable', message: 'x' } }],
  ])('a message the agent answers 503 %s was not queued: failed, not held, never resent', async (_what, answer) => {
    onFetch((c) => (c.method === 'POST' ? answer : { status: 404, body: { code: 'message_not_found' } }));
    const hook = renderHook(() => useSay(key), { wrapper: CoreQueryProvider });
    await act(async () => { expect((await hook.result.current.send('', [textFile], manifest)).outcome).toBe('failed'); });
    expect(hook.result.current.held).toBe(false);
    expect(heldChanges(SAY_LOCK)).toHaveLength(0);
    expect(posts()).toHaveLength(1);
  });
  it('the composer keeps the words and the files of a message the agent answered 503', async () => {
    const { container } = mount((c) => (c.method === 'POST' ? unknown : { status: 404, body: { code: 'not_found' } }));
    await userEvent.type(screen.getByRole('textbox', { name: strings['say.label'] }), 'Make a chart');
    await addAndSend(container);
    expect(await screen.findByText(strings['say.failed'])).toBeInTheDocument();
    expect(screen.queryByText(strings['say.maybe'])).toBeNull();
    expect(screen.getByRole('textbox', { name: strings['say.label'] })).toHaveValue('Make a chart');
    expect(screen.getByText('notes.txt')).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
  });
  it('a lost answer (no agent envelope) still holds the message', async () => {
    onFetch((c) => (c.method === 'POST' ? { status: 502, body: 'bad gateway' } : { status: 404, body: { code: 'message_not_found' } }));
    const hook = renderHook(() => useSay(key), { wrapper: CoreQueryProvider });
    await act(async () => { expect((await hook.result.current.send('', [textFile], manifest)).outcome).toBe('pending'); });
    expect(hook.result.current.held).toBe(true);
    expect(posts()).toHaveLength(1);
  });
  it('a file delete the agent answers 503 without outcome_unknown applied nothing: failed, not held', async () => {
    onFetch((c) => (c.method === 'DELETE' ? { status: 503, body: { code: 'service_unavailable', message: 'x' } } : { status: 404, body: { code: 'file_not_found' } }));
    const hook = renderHook(() => useFileDelete({ botKey: key, uid, id: fileId, ref: 'f3' }), { wrapper: CoreQueryProvider });
    await act(async () => { expect((await hook.result.current.remove()).outcome).toBe('failed'); });
    expect(hook.result.current.hold).toBeUndefined();
  });
  it('a reset whose answer names no session yet is done', async () => {
    onFetch((c) => (c.method === 'POST' ? { status: 200, body: { session_id: '' } } : { status: 200, body: {} }));
    const hook = renderHook(() => useBotAction({ botKey: key, uid }), { wrapper: CoreQueryProvider });
    let outcome = '';
    await act(async () => { outcome = (await hook.result.current.run({ action: 'reset' })).outcome; });
    expect(outcome).toBe('done');
  });
});

describe('the owner switch, cleaned names and a task message whose delivery is unknown', () => {
  it('with "Accept files from me" off, the composer names the switch instead of ignoring a drop', () => {
    onFetch(() => ({ status: 404, body: { code: 'not_found' } }));
    render(<Say bot={botView({ files: { ...policy, accept_owner: false } })} botKey={key} fileCap leadFiles="on" />, { wrapper: CoreQueryProvider });
    expect(screen.getByText(strings['files.server.disabled'])).toBeInTheDocument();
    expect(attach()).toBeInTheDocument();
  });
  it('a 202 that names a file as the agent cleaned it (a soft hyphen dropped) is settled, not held', async () => {
    const named = 'no\u00adtes.txt';
    onFetch((c) => (c.method === 'POST'
      ? { status: 202, body: { message_id: 'm1', state: 'posted', turn_id: 't1', files: [{ id: fileId, ref: 'f1', name: 'notes.txt', kind: 'text', media_type: 'text/plain', size: 2, state: 'bound' }] } }
      : { status: 404, body: { code: 'not_found' } }));
    const hook = renderHook(() => useSay(key), { wrapper: CoreQueryProvider });
    await act(async () => { expect((await hook.result.current.send('', [{ ...textFile, name: named }], [{ ...manifest[0]!, name: named }])).outcome).toBe('done'); });
    expect(hook.result.current.held).toBe(false);
  });
  it('a task message the Bot dropped with its delivery unknown stays held, as the composer holds it', async () => {
    onFetch((c) => (c.method === 'POST' ? { status: 200, body: { message_id: 'm1', state: 'dropped', reason: 'outcome_unknown' } } : { status: 404, body: { code: 'not_found' } }));
    const hook = renderHook(() => useMessageTask(key, 'sess-task'), { wrapper: CoreQueryProvider });
    await act(async () => { await hook.result.current.run({ sessionId: 'sess-task', text: 'hi' }); });
    expect(hook.result.current.outcome).toBe('pending');
    expect(posts()).toHaveLength(1);
  });
  it('a task message dropped for another reason is answered: not sent, the form stays', async () => {
    onFetch((c) => (c.method === 'POST' ? { status: 200, body: { message_id: 'm1', state: 'dropped', reason: 'file_busy' } } : { status: 404, body: { code: 'not_found' } }));
    const hook = renderHook(() => useMessageTask(key, 'sess-task'), { wrapper: CoreQueryProvider });
    await act(async () => { await hook.result.current.run({ sessionId: 'sess-task', text: 'hi' }); });
    expect(hook.result.current.outcome).toBe('done');
    expect(hook.result.current.data?.dropped).toBe('file_busy');
  });
});

describe('receipts, evidence and the draft', () => {
  const dropped = (reason: string, files?: readonly object[]) => ({ status: 200, body: { message_id: 'm1', state: 'dropped', reason, ...(files ? { files } : {}) } });
  it.each([
    ['an unreadable answer', { status: 200, body: {} }],
    ['a drop naming a reason this Hub does not know', dropped('later_reason')],
    ['a drop naming no reason', { status: 200, body: { message_id: 'm1', state: 'dropped' } }],
  ])('a task message answered with %s stays held, and stays held after the drawer resets', async (_what, answer) => {
    onFetch((c) => (c.method === 'POST' ? answer : { status: 404, body: { code: 'not_found' } }));
    const hook = renderHook(() => useMessageTask(key, 'sess-task'), { wrapper: CoreQueryProvider });
    await act(async () => { await hook.result.current.run({ sessionId: 'sess-task', text: 'hi' }); });
    expect(hook.result.current.outcome).toBe('pending');
    act(() => { hook.result.current.reset(); });
    expect(hook.result.current.outcome).toBe('pending');
    expect(posts()).toHaveLength(1);
  });
  it('Check again keeps a file send held when the key answers queued with a drop reason', async () => {
    onFetch((c) => (c.method === 'POST' ? { status: 0, network: true }
      : { status: 200, body: { message_id: 'm1', state: 'queued', reason: 'outcome_unknown', files: [{ id: fileId, sha256: manifest[0]!.sha256 }] } }));
    const hook = renderHook(() => useSay(key), { wrapper: CoreQueryProvider });
    await act(async () => { await hook.result.current.send('', [textFile], manifest); });
    await act(async () => { expect(await hook.result.current.check()).toEqual({ t: 'unknown' }); });
    expect(hook.result.current.held).toBe(true);
  });
  it('Check again keeps a file send held when a definite drop carries no file evidence', async () => {
    onFetch((c) => (c.method === 'POST' ? { status: 0, network: true } : dropped('key_conflict')));
    const hook = renderHook(() => useSay(key), { wrapper: CoreQueryProvider });
    await act(async () => { await hook.result.current.send('', [textFile], manifest); });
    await act(async () => { expect(await hook.result.current.check()).toEqual({ t: 'unknown' }); });
    expect(hook.result.current.held).toBe(true);
  });
  it.each([
    ['a 202 whose file size differs from the sent one', { status: 202, body: { message_id: 'm1', state: 'posted', turn_id: 't1',
      files: [{ id: fileId, ref: 'f1', name: 'notes.txt', kind: 'text', media_type: 'text/plain', state: 'bound', size: 3 }] } }],
    ['a dropped 202 with no file evidence', { status: 202, body: { message_id: 'm1', state: 'dropped', reason: 'key_conflict' } }],
  ])('%s stays held', async (_what, answer) => {
    onFetch((c) => (c.method === 'POST' ? answer : { status: 404, body: { code: 'not_found' } }));
    const hook = renderHook(() => useSay(key), { wrapper: CoreQueryProvider });
    await act(async () => { expect((await hook.result.current.send('', [textFile], manifest)).outcome).toBe('pending'); });
    expect(hook.result.current.held).toBe(true);
  });
  it('a change in whether files can be sent keeps the draft files and says why Send waits', async () => {
    onFetch(() => ({ status: 404, body: { code: 'not_found' } }));
    const view = render(<Say bot={botView()} botKey={key} fileCap leadFiles="on" />, { wrapper: CoreQueryProvider });
    const picker = view.container.querySelector<HTMLInputElement>('input[type=file]')!;
    fireEvent.change(picker, { target: { files: [new File(['hi'], 'notes.txt')] } });
    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
    view.rerender(<Say bot={botView()} botKey={key} fileCap leadFiles="off" />);
    expect(screen.getByText('notes.txt')).toBeInTheDocument();
    expect(screen.getAllByText(strings['files.leadOff']).length).toBeGreaterThan(0);
    view.rerender(<Say bot={botView()} botKey={key} fileCap={false} leadFiles="on" />);
    expect(screen.getByText('notes.txt')).toBeInTheDocument();
    expect(screen.getAllByText(strings['files.whyUnavailable']).length).toBeGreaterThan(0);
  });
  it('the length limit counts characters, as the counter shows: 1,500 Japanese characters can be sent', () => {
    mount();
    fireEvent.change(screen.getByRole('textbox', { name: strings['say.label'] }), { target: { value: 'あ'.repeat(1500) } });
    expect(screen.queryByText(strings['say.whyLong'])).toBeNull();
    expect(screen.getByRole('button', { name: strings['say.send'] })).toBeEnabled();
  });
});
