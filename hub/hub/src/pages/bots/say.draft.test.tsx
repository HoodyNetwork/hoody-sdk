// Vitest: a half-typed message to a Bot stays while the Hub is open, whatever closes the box (Esc, another tab, another page), and
// goes when it was sent, also when the answer comes after the Bot was closed, or when the account goes. Never to another Bot.
import { CoreQueryProvider, queryClient } from '@core';
import { bump } from '@core/ctx';
import { boot, calls, onFetch } from '@core/test/env';
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerTargets, viewOf } from './data';
import { Say } from './parts/Say';
import { sayDraftHeld, useDropDraft, useJoinDraft } from './sayDrafts';
import strings from './strings.en.json';

vi.mock('./voice/TalkHost', () => ({ useTalkSlots: () => ({ notes: [] }) }));

const realm = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const open = (id = 'chief', uid = 'bot-1') => {
  const key = `c1~${realm}~${id}`;
  render(<Say bot={viewOf({ id, uid, name: id, turn_running: false, queued: 0 }, key)} botKey={key} />, { wrapper: CoreQueryProvider });
  return screen.getByRole<HTMLTextAreaElement>('textbox', { name: strings['say.label'] });
};
const send = () => userEvent.click(screen.getByRole('button', { name: strings['say.send'] }));
/** Holds back the answer to a message until the function given to `hold` is called; what the box reads (the list of computers) is answered at once. */
const answerLater = (hold: (answer: () => void) => void) => onFetch((c) => (c.method === 'POST'
  ? new Promise((r) => { hold(() => r({ status: 202, body: { message_id: 'msg-1', state: 'posted', turn_id: 'turn-1' } })); })
  : { status: 200, body: { data: [] } }) as never);
/** The answer comes, and the box has dealt with it: Send no longer says that it waits for the message before. However slow the computer. */
const dealtWith = async (answer: () => void) => {
  await act(async () => { answer(); await new Promise((r) => setTimeout(r, 20)); });
  await waitFor(() => expect(screen.getByRole('button', { name: strings['say.send'] })).not.toHaveAccessibleDescription(strings['say.whyHeld']), { timeout: 20_000 });
};

beforeEach(() => {
  boot({ realm });
  act(() => bump('account'));
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});

describe('a half-typed message to a Bot', () => {
  it('is there again when the Bot is opened again, also after a rename; another Bot has its own', async () => {
    await userEvent.type(open(), 'half a mess');
    cleanup();
    expect(open('second', 'bot-2')).toHaveValue('');
    cleanup();
    // Made anew under the old name: another Bot.
    expect(open('chief', 'bot-3')).toHaveValue('');
    cleanup();
    expect(open('boss', 'bot-1')).toHaveValue('half a mess');
    cleanup();
    expect(open()).toHaveValue('half a mess');
  });

  it('an approval that arrives meanwhile holds the first Enter back and says so; the next one sends', async () => {
    onFetch(() => ({ status: 202, body: { message_id: 'msg-1', state: 'posted', turn_id: 'turn-1' } }) as never);
    const key = `c1~${realm}~chief`;
    const drawn = (gate: object | null) => (
      <Say bot={viewOf({ id: 'chief', uid: 'bot-1', name: 'chief', turn_running: false, queued: 0, pending_gate: gate }, key)} botKey={key} />
    );
    const h = render(drawn(null), { wrapper: CoreQueryProvider });
    const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: strings['say.label'] });
    await userEvent.type(box, 'and then');
    h.rerender(drawn({ gate_id: 'g1', generation: 1, type: 'confirm', summary: 'deploy' }));
    expect(box).toHaveFocus();
    await userEvent.type(box, '{Enter}');
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);
    expect(box).toHaveValue('and then');
    expect(screen.getByRole('status')).toHaveTextContent(strings['say.heldDeclines']);
    expect(screen.queryByText(strings['say.declines'])).toBeNull();
    await act(() => new Promise((r) => setTimeout(r, 320)));
    await userEvent.type(box, '{Enter}');
    await waitFor(() => expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1), { timeout: 20_000 });
    await waitFor(() => expect(screen.queryByText(strings['say.heldDeclines'])).toBeNull());
  });

  it('gets words from elsewhere on its page while the box is closed: under what is typed, once, and never those of another Bot', async () => {
    await userEvent.type(open(), 'half a mess');
    cleanup();
    const join = renderHook(() => useJoinDraft(`c1~${realm}~chief`, 'bot-1'), { wrapper: CoreQueryProvider });
    act(() => join.result.current('hello'));
    act(() => join.result.current('hello'));
    cleanup();
    expect(open()).toHaveValue('half a mess\n\nhello');
    cleanup();
    expect(open('second', 'bot-2')).toHaveValue('');
  });

  it('of a deleted Bot is let go of, and no other one: nothing asks about words that no box can show', async () => {
    await userEvent.type(open(), 'half a mess');
    cleanup();
    await userEvent.type(open('second', 'bot-2'), 'stays');
    cleanup();
    const drop = renderHook(() => useDropDraft(), { wrapper: CoreQueryProvider });
    act(() => drop.result.current(`c1~${realm}~chief`, 'bot-1'));
    expect(sayDraftHeld()).toBe(true);
    act(() => drop.result.current(`c1~${realm}~second`, 'bot-2'));
    expect(sayDraftHeld()).toBe(false);
  });

  it('of a Bot whose agent gives no uid goes when its box closes: a new Bot under the old name would get it', async () => {
    await userEvent.type(open('chief', ''), 'half a mess');
    cleanup();
    expect(open('chief', '')).toHaveValue('');
  });

  it('changed and sent again while the first is on its way: the first answer does not take the new words', async () => {
    let answer: () => void = () => undefined;
    answerLater((a) => { answer = a; });
    await userEvent.type(open(), 'deploy it');
    await send();
    cleanup();
    const box = open();
    await userEvent.type(box, ' tomorrow');
    // Until the first is answered, the box says why it waits, and sends nothing.
    expect(screen.getByRole('button', { name: strings['say.send'] })).toHaveAccessibleDescription(strings['say.whyHeld']);
    await userEvent.type(box, '{Enter}');
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);
    await dealtWith(() => answer());
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);
    expect(box).toHaveValue('deploy it tomorrow');
    await userEvent.type(box, '{Enter}');
    await waitFor(() => expect(calls.filter((c) => c.method === 'POST')).toHaveLength(2), { timeout: 20_000 });
  });

  it('goes when the account goes; another computer or realm in view keeps it', async () => {
    await userEvent.type(open(), 'secret plan');
    act(() => bump('switch'));
    cleanup();
    const box = open();
    expect(box).toHaveValue('secret plan');
    act(() => bump('signout'));
    expect(box).toHaveValue('');
  });

  it('sent, it is gone, also when the answer comes after the Bot was closed; what was typed since stays', async () => {
    let answer: () => void = () => undefined;
    answerLater((a) => { answer = a; });
    await userEvent.type(open(), 'deploy it');
    await send();
    cleanup();
    expect(open()).toHaveValue('deploy it');
    // Still on its way: pressed again, it is not sent twice.
    await send();
    await userEvent.type(screen.getByRole('textbox', { name: strings['say.label'] }), '{Enter}');
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);
    await dealtWith(() => answer());
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);
    expect(screen.getByRole('textbox', { name: strings['say.label'] })).toHaveValue('');
    await userEvent.type(screen.getByRole('textbox', { name: strings['say.label'] }), 'one');
    await send();
    await userEvent.type(screen.getByRole('textbox', { name: strings['say.label'] }), ' more');
    await dealtWith(() => answer());
    expect(screen.getByRole('textbox', { name: strings['say.label'] })).toHaveValue('one more');
  });
});
