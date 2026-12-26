// Vitest: Try again under a message the Bot refused sends that message, never another one. It is offered only while the box holds
// exactly the words and the files that did not go: written on meanwhile (or since), only Send sends what stands there now.
import { CoreQueryProvider, queryClient } from '@core';
import { boot, calls, onFetch, type Reply } from '@core/test/env';
import conv from '@kit/agent/Conversation.strings.en.json';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerTargets, viewOf } from './data';
import type { FilePolicy } from './files.logic';
import { Say } from './parts/Say';
import strings from './strings.en.json';

vi.mock('./voice/TalkHost', () => ({ useTalkSlots: () => ({ notes: [] }) }));

const realm = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const key = `c1~${realm}~chief`;
const policy: FilePolicy = {
  accept_owner: true, allowed_kinds: ['image', 'text', 'markdown', 'csv', 'json'], any_type_owner: false,
  max_file_bytes: 10 * 1024 * 1024, max_files_per_message: 4, retention_days: 7, max_disk_bytes: 256 * 1024 * 1024, vision_fallback: 'agent',
};
const REFUSED: Reply = { status: 400, body: { code: 'bad_request', error: 'refused' } };
const SLOW = { timeout: 20_000 };
const posts = () => calls.filter((c) => c.method === 'POST');
const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: strings['say.label'] });
const again = () => screen.queryByRole('button', { name: strings['action.tryAgain'] });
const send = () => userEvent.click(screen.getByRole('button', { name: strings['say.send'] }));
const write = (value: string) => fireEvent.change(box(), { target: { value } });
/** Chooses notes.txt, always with the same content. */
const choose = async (root: HTMLElement) => {
  fireEvent.change(root.querySelector<HTMLInputElement>('input[type=file]')!, { target: { files: [new File(['hi'], 'notes.txt')] } });
  expect(await screen.findByText('notes.txt', undefined, SLOW)).toBeInTheDocument();
};

function open(answer: () => Reply | Promise<Reply>) {
  onFetch(((c: { method: string }) => (c.method === 'POST' ? answer() : { status: 404, body: { code: 'not_found' } })) as never);
  const bot = viewOf({ id: 'chief', uid: 'bot-1', name: 'chief', files: policy, turn_running: false, queued: 0, session_id: 'sess-chief' }, key);
  return render(<Say bot={bot} botKey={key} fileCap leadFiles="on" />, { wrapper: CoreQueryProvider });
}

beforeEach(() => {
  boot({ realm });
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});

describe('Try again under a message that was not sent', () => {
  it('is not there when the box holds the next message by then; it is, once the box holds the refused one again', async () => {
    let refuse: () => void = () => undefined;
    open(() => new Promise<Reply>((r) => { refuse = () => r(REFUSED); }));
    write('deploy it');
    await send();
    await waitFor(() => expect(posts()).toHaveLength(1), SLOW);
    write('and then half a tho');
    await act(async () => { refuse(); });
    expect(await screen.findByText(strings['say.failed'], undefined, SLOW)).toBeInTheDocument();
    expect(again()).toBeNull();
    expect(box()).toHaveValue('and then half a tho');
    write('deploy it');
    await userEvent.click(await screen.findByRole('button', { name: strings['action.tryAgain'] }));
    await waitFor(() => expect(posts()).toHaveLength(2), SLOW);
    expect(posts()[1]!.body).toEqual({ text: 'deploy it' });
    await act(async () => { refuse(); });
  }, 60_000);

  it('goes as soon as a file is added to the refused message', async () => {
    const { container } = open(() => REFUSED);
    write('Make a chart');
    await send();
    expect(await screen.findByText(strings['say.failed'], undefined, SLOW)).toBeInTheDocument();
    expect(again()).toBeInTheDocument();
    await choose(container);
    await waitFor(() => expect(again()).toBeNull(), SLOW);
    expect(posts()).toHaveLength(1);
  }, 60_000);

  it('goes when the refused message\'s file is taken away, and is back once the same file is chosen again', async () => {
    const { container } = open(() => REFUSED);
    write('Make a chart');
    await choose(container);
    await send();
    expect(await screen.findByText(strings['say.failed'], undefined, SLOW)).toBeInTheDocument();
    expect(again()).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: conv['agent.attRemove'].replace('{{name}}', 'notes.txt') }));
    await waitFor(() => expect(again()).toBeNull(), SLOW);
    await choose(container);
    await waitFor(() => expect(again()).toBeInTheDocument(), SLOW);
    expect(posts()).toHaveLength(1);
  }, 60_000);
});
