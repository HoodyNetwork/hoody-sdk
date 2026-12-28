// Vitest: what stands in a Bot's box while the answer to a message is lost, late or no. The files of a message that is to be written
// again come back beside its words, and beside no others; a refusal is said also when it came while the box was closed; a message sent
// from the thread's card takes nothing out of the box; and a Bot made anew under an old name waits for no message to the one before.
import { CoreQueryProvider, heldChanges, queryClient } from '@core';
import { reloadChangesForTests } from '@core/changes';
import { bump } from '@core/ctx';
import { boot, calls, onFetch, type Call, type Reply } from '@core/test/env';
import kitStates from '@kit/states/strings.en.json';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MutableRefObject } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerTargets, SAY_LOCK, useSay, viewOf, type LogRow } from './data';
import type { FilePolicy } from './files.logic';
import { ChatBoxProvider, type ChatBoxHandle } from './parts/chatBox';
import { Say } from './parts/Say';
import strings from './strings.en.json';
import { voiceWords } from './voice/voiceWords';

vi.mock('./voice/TalkHost', () => ({ useTalkSlots: () => ({ notes: [] }) }));

const realm = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const key = `c1~${realm}~chief`;
const policy: FilePolicy = {
  accept_owner: true, allowed_kinds: ['image', 'text', 'markdown', 'csv', 'json'], any_type_owner: false,
  max_file_bytes: 10 * 1024 * 1024, max_files_per_message: 4, retention_days: 7, max_disk_bytes: 256 * 1024 * 1024, vision_fallback: 'agent',
};
const SLOW = { timeout: 20_000 };
const LOST: Reply = { status: 0, network: true };
const REFUSED: Reply = { status: 400, body: { code: 'bad_request', error: 'refused' } };
const POSTED: Reply = { status: 202, body: { message_id: 'msg-1', state: 'posted', turn_id: 'turn-1' } };
/** The receipt of notes.txt ("hi"). */
const receipt = [{ id: 'bf_7KQ2M9T4XW1HB3ZD', sha256: '8f434346648f6b96df89dda901c5176b10a6d83961dd3c1ac88b59b2dc327aa4' }];
const dropped = (reason: string, files: readonly object[]): Reply => ({ status: 200, body: { message_id: 'msg-1', state: 'dropped', reason, files } });
const posts = () => calls.filter((c) => c.method === 'POST');
const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: strings['say.label'] });
const write = (value: string) => fireEvent.change(box(), { target: { value } });
const send = () => userEvent.click(screen.getByRole('button', { name: strings['say.send'] }));
const again = () => screen.findByRole('button', { name: 'Check again' }, SLOW);
const row = (seq: number): LogRow => ({ seq, kind: 'bot', text: 'done', at: '', raw: null, delegateTitle: null, sessionId: null, sender: null }) as LogRow;
/** Chooses notes.txt, always with the same content. */
const choose = async (root: HTMLElement) => {
  fireEvent.change(root.querySelector<HTMLInputElement>('input[type=file]')!, { target: { files: [new File(['hi'], 'notes.txt')] } });
  expect(await screen.findByText('notes.txt', undefined, SLOW)).toBeInTheDocument();
};
const stopTracking = async () => {
  await userEvent.click(await screen.findByRole('button', { name: kitStates['err.stopTracking'] }, SLOW));
  await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
  await waitFor(() => expect(heldChanges(SAY_LOCK)).toHaveLength(0), SLOW);
};

const element = (rows?: readonly LogRow[], slot: MutableRefObject<ChatBoxHandle | null> = { current: null }) => {
  const bot = viewOf({ id: 'chief', uid: 'bot-1', name: 'chief', files: policy, turn_running: false, queued: 0, session_id: 'sess-chief' }, key);
  return <ChatBoxProvider value={slot}><Say bot={bot} botKey={key} fileCap leadFiles="on" rows={rows} /></ChatBoxProvider>;
};
const open = (rows?: readonly LogRow[], slot?: MutableRefObject<ChatBoxHandle | null>) => render(element(rows, slot), { wrapper: CoreQueryProvider });
const answers = (post: (c: Call) => Reply | Promise<Reply>, get: Reply = { status: 404, body: { code: 'not_found' } }) =>
  onFetch(((c: Call) => (c.method === 'POST' ? post(c) : get)) as never);

beforeEach(() => {
  boot({ realm });
  act(() => bump('account'));
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});

describe('the files of a message whose answer was lost', () => {
  it('are named when the page was loaded again since: the next message does not go without them unasked', async () => {
    answers((c) => ((c.body as { attachments?: unknown[] }).attachments ? LOST : POSTED), dropped('file_unavailable', receipt));
    const before = open();
    write('Make a chart');
    await choose(before.container);
    await send();
    await again();
    before.unmount();
    // Loaded again: what is only in memory is gone, the message on its way is read from its store.
    act(() => bump('account'));
    reloadChangesForTests();
    open();
    await userEvent.click(await again());
    expect(await screen.findByText(/^Not added: notes\.txt\. The page was loaded again/, undefined, SLOW)).toBeInTheDocument();
    write('Make a chart');
    await send();
    expect(posts()).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Go on without notes.txt' }));
    await send();
    await waitFor(() => expect(posts()).toHaveLength(2), SLOW);
  });
  it('stand beside its words again when the Bot says it was not delivered: Send sends both', async () => {
    let first = true;
    answers(() => { const r = first ? LOST : POSTED; first = false; return r; }, dropped('file_unavailable', receipt));
    const { container } = open();
    write('Make a chart');
    await choose(container);
    await send();
    await userEvent.click(await again());
    expect(await screen.findByText(voiceWords('textDropped', 'file_unavailable'), undefined, SLOW)).toBeInTheDocument();
    expect(box()).toHaveValue('Make a chart');
    expect(screen.getByText('notes.txt')).toBeInTheDocument();
    await send();
    await waitFor(() => expect(posts()).toHaveLength(2), SLOW);
    expect(posts()[1]!.body).toEqual(posts()[0]!.body);
    expect(JSON.stringify(posts()[1]!.body)).toContain('notes.txt');
  }, 60_000);

  it('stand there again after Stop tracking', async () => {
    answers(() => LOST);
    const { container } = open();
    write('Make a chart');
    await choose(container);
    await send();
    await again();
    await stopTracking();
    expect(box()).toHaveValue('Make a chart');
    expect(await screen.findByText('notes.txt', undefined, SLOW)).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
  }, 60_000);

  it('do not come back beside other words', async () => {
    answers(() => LOST);
    const { container } = open();
    write('Make a chart');
    await choose(container);
    await send();
    await again();
    write('Never mind, what is the time?');
    await stopTracking();
    expect(box()).toHaveValue('Never mind, what is the time?');
    expect(screen.queryByText('notes.txt')).toBeNull();
  }, 60_000);
});

describe('a refusal that comes while the box is closed', () => {
  /** Sends `deploy it` and closes the box before the answer; the refusal comes while no box is open. */
  const refusedWhileClosed = async () => {
    let refuse: () => void = () => undefined;
    answers(() => new Promise<Reply>((r) => { refuse = () => r(REFUSED); }));
    open();
    write('deploy it');
    await send();
    await waitFor(() => expect(posts()).toHaveLength(1), SLOW);
    cleanup();
    await act(async () => { refuse(); await new Promise((r) => setTimeout(r, 50)); });
  };

  it('is said when the box is back with those words', async () => {
    await refusedWhileClosed();
    open();
    expect(await screen.findByText(strings['say.failed'], undefined, SLOW)).toBeInTheDocument();
    expect(box()).toHaveValue('deploy it');
    expect(screen.getByRole('button', { name: strings['action.tryAgain'] })).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
  }, 60_000);

  it('is not said over other words', async () => {
    await refusedWhileClosed();
    open();
    expect(await screen.findByText(strings['say.failed'], undefined, SLOW)).toBeInTheDocument();
    write('something else');
    cleanup();
    open();
    expect(box()).toHaveValue('something else');
    expect(screen.queryByText(strings['say.failed'])).toBeNull();
  }, 60_000);

  it('of a message with no words (files alone) is said once, not at every opening', async () => {
    answers(() => REFUSED);
    const { container } = open();
    await choose(container);
    await send();
    expect(await screen.findByText(strings['say.failed'], undefined, SLOW)).toBeInTheDocument();
    cleanup();
    open();
    expect(screen.queryByText(strings['say.failed'])).toBeNull();
  }, 60_000);

  it('goes with the account', async () => {
    await refusedWhileClosed();
    act(() => bump('account'));
    open();
    expect(box()).toHaveValue('');
    expect(screen.queryByText(strings['say.failed'])).toBeNull();
  }, 60_000);
});

describe('a message sent from the thread\'s card', () => {
  it('leaves the same words in the box alone: they are a message of their own', async () => {
    answers(() => POSTED);
    const slot: MutableRefObject<ChatBoxHandle | null> = { current: null };
    open([row(1)], slot);
    write('go on');
    await act(async () => { expect(await slot.current!.send('go on')).toBe(true); });
    expect(posts()).toHaveLength(1);
    expect(box()).toHaveValue('go on');
  }, 60_000);

  it('found after its answer was lost, it takes nothing out of the box, not even words that were sent and let go of before', async () => {
    answers(() => LOST, { status: 200, body: { message_id: 'msg-2', state: 'posted', turn_id: 'turn-2' } });
    const slot: MutableRefObject<ChatBoxHandle | null> = { current: null };
    open([row(1)], slot);
    write('go on');
    await send();
    await again();
    await stopTracking();
    expect(box()).toHaveValue('go on');
    await act(async () => { await slot.current!.send('the question nobody answered'); });
    expect(posts()).toHaveLength(2);
    await userEvent.click(await again());
    await waitFor(() => expect(heldChanges(SAY_LOCK)).toHaveLength(0), SLOW);
    expect(box()).toHaveValue('go on');
  }, 60_000);
});

describe('a lost answer the Bot itself cannot clear up', () => {
  it('is said as soon as the box asks by itself, and Check again goes', async () => {
    answers(() => LOST, dropped('outcome_unknown', []));
    const { rerender } = open([row(1)]);
    write('deploy it');
    await send();
    await again();
    expect(screen.queryByText(strings['say.maybeDropped'])).toBeNull();
    // The thread went on: the box asks the Bot once by itself.
    rerender(element([row(1), row(2)]));
    expect(await screen.findByText(strings['say.maybeDropped'], undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Check again' })).toBeNull();
    expect(screen.getByRole('button', { name: kitStates['err.stopTracking'] })).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
  }, 60_000);
});

describe('a Bot made anew under the name of a deleted one', () => {
  const boxOf = (uid?: string) => renderHook(() => useSay(key, uid), { wrapper: CoreQueryProvider });

  it('does not wait for the message to the one before; that one\'s own box does', async () => {
    answers(() => LOST);
    const before = boxOf('bot-1');
    await act(async () => { expect((await before.result.current.send('deploy it')).outcome).toBe('pending'); });
    expect(before.result.current.held).toBe(true);
    const anew = boxOf('bot-2');
    expect(anew.result.current.held).toBe(false);
    await act(async () => { await anew.result.current.send('hello'); });
    expect(posts()).toHaveLength(2);
    // Each lets go of its own only.
    await act(async () => { expect(await anew.result.current.stopTracking()).toBe(true); });
    expect(anew.result.current.held).toBe(false);
    expect(boxOf('bot-1').result.current.held).toBe(true);
  }, 60_000);

  it('waits for one that names no Bot: it could be its own', async () => {
    answers(() => LOST);
    const before = boxOf();
    await act(async () => { await before.result.current.send('deploy it'); });
    const now = boxOf('bot-2');
    expect(now.result.current.held).toBe(true);
    await act(async () => { expect(await now.result.current.stopTracking()).toBe(true); });
    expect(now.result.current.held).toBe(false);
    expect(heldChanges(SAY_LOCK)).toHaveLength(0);
  }, 60_000);
});
