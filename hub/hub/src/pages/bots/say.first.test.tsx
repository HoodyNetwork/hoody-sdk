// Vitest: the first message to a Bot made in New Bot (firstWords.ts). Its message box sends it by itself, once; when it does not get
// through the box says so and keeps the words; and every send of it carries the same key, so the Bot can never read it twice.
// drawn: the box itself sends these words once it stands on the page, and whether they are still in it is only seen there
import { capture, CoreQueryProvider, heldChanges, queryClient } from '@core';
import { mentionsPacked } from '@kit/mention/mention.pure';
import { reloadChangesForTests } from '@core/changes';
import { bump } from '@core/ctx';
import { boot, calls, onFetch, type Call, type Reply } from '@core/test/env';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerTargets, SAY_LOCK, viewOf } from './data';
import { leaveFirstWords, leaveWords } from './firstWords';
import { leaveForBot } from './leave';
import { Say } from './parts/Say';
import strings from './strings.en.json';

vi.mock('./voice/TalkHost', () => ({ useTalkSlots: () => ({ notes: [] }) }));

const realm = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const key = `c1~${realm}~builds`;
const JOB = 'Read the build log every morning';
const SLOW = { timeout: 20_000 };
const LOST: Reply = { status: 0, network: true };
const POSTED: Reply = { status: 202, body: { message_id: 'msg-1', state: 'posted', turn_id: 'turn-1' } };
const NOT_THERE: Reply = { status: 404, body: { code: 'message_not_found' } };
const THERE: Reply = { status: 200, body: { message_id: 'msg-1', state: 'posted', turn_id: 'turn-1', files: [] } };
const posts = () => calls.filter((c) => c.method === 'POST');
const keyOf = (c: Call): string | undefined => Object.entries(c.headers).find(([name]) => name.toLowerCase() === 'idempotency-key')?.[1];
const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: strings['say.label'] });
const again = () => screen.findByRole('button', { name: strings['say.first.again'] }, SLOW);
const answers = (post: (n: number) => Reply, get: Reply = NOT_THERE) => {
  let n = 0;
  onFetch(((c: Call) => (c.method === 'POST' ? post(++n) : get)) as never);
};
const element = (uid = 'bot-1', stale = false) => <Say bot={viewOf({ id: 'builds', uid, name: 'builds', turn_running: false, queued: 0, session_id: 's-1' }, key)} botKey={key} stale={stale} />;
const open = (uid?: string) => render(<StrictMode>{element(uid)}</StrictMode>, { wrapper: CoreQueryProvider });
/** Every step that waits has run: whatever would still go out by itself is out. */
const settled = () => act(async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0)); });

/** The page is loaded again: what is only in memory is gone, what this tab and this browser keep is read again. */
const reload = () => act(() => { bump('account'); queryClient.clear(); reloadChangesForTests(); registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]); });

beforeEach(() => {
  boot({ realm });
  act(() => bump('account'));
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});

describe('the first message to a new Bot', () => {
  it('goes out by itself, once, also when the box is opened again', async () => {
    answers(() => POSTED);
    leaveFirstWords(key, `  ${JOB}\n`);
    const view = open();
    await waitFor(() => expect(posts()).toHaveLength(1), SLOW);
    expect(posts()[0]!.body).toEqual({ text: JOB });
    expect(keyOf(posts()[0]!)).toBe('hub-first-bot-1');
    await waitFor(() => expect(box()).toHaveValue(''), SLOW);
    view.unmount();
    open();
    await settled();
    expect(posts()).toHaveLength(1);
  }, 60_000);

  it('nothing written: nothing is sent', async () => {
    answers(() => POSTED);
    leaveFirstWords(key, '  ');
    open();
    await settled();
    expect(posts()).toHaveLength(0);
  }, 60_000);

  it('its answer is lost and the Bot has no record of it: it goes again under the same key', async () => {
    answers((n) => (n === 1 ? LOST : POSTED));
    leaveFirstWords(key, JOB);
    open();
    const button = await again();
    expect(box()).toHaveValue(JOB);
    expect(posts()).toHaveLength(1);
    await userEvent.click(button);
    await waitFor(() => expect(posts()).toHaveLength(2), SLOW);
    expect(posts()[1]!.body).toEqual({ text: JOB });
    expect(posts().map(keyOf)).toEqual(['hub-first-bot-1', 'hub-first-bot-1']);
    await waitFor(() => expect(box()).toHaveValue(''), SLOW);
    expect(heldChanges(SAY_LOCK)).toHaveLength(0);
    expect(screen.queryByRole('button', { name: strings['say.first.again'] })).toBeNull();
  }, 60_000);

  it('its answer is lost but the Bot has it: nothing is sent again', async () => {
    answers(() => LOST, THERE);
    leaveFirstWords(key, JOB);
    open();
    await userEvent.click(await again());
    await waitFor(() => expect(heldChanges(SAY_LOCK)).toHaveLength(0), SLOW);
    expect(posts()).toHaveLength(1);
    expect(box()).toHaveValue('');
  }, 60_000);

  it('the Bot cannot be asked: nothing is sent, the words stay', async () => {
    answers(() => LOST, LOST);
    leaveFirstWords(key, JOB);
    open();
    await userEvent.click(await again());
    expect(await screen.findByText(strings['say.check.unknown'], undefined, SLOW)).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
    expect(box()).toHaveValue(JOB);
  }, 60_000);

  it('refused: the words stay with "Send it again", under the same key; changed, they are another message', async () => {
    answers((n) => (n < 3 ? { status: 400, body: { code: 'bad_request', error: 'refused' } } : POSTED));
    leaveFirstWords(key, JOB);
    open();
    expect(await screen.findByText(strings['say.first.failed'], undefined, SLOW)).toBeInTheDocument();
    expect(box()).toHaveValue(JOB);
    await userEvent.click(await again());
    await waitFor(() => expect(posts()).toHaveLength(2), SLOW);
    expect(keyOf(posts()[1]!)).toBe('hub-first-bot-1');
    await again();
    fireEvent.change(box(), { target: { value: 'Something else' } });
    await userEvent.click(screen.getByRole('button', { name: strings['say.send'] }));
    await waitFor(() => expect(posts()).toHaveLength(3), SLOW);
    expect(keyOf(posts()[2]!)).not.toBe('hub-first-bot-1');
  }, 60_000);

  it('arrived: the same words written later are a message of their own', async () => {
    answers(() => POSTED);
    leaveFirstWords(key, JOB);
    open();
    await waitFor(() => expect(posts()).toHaveLength(1), SLOW);
    await waitFor(() => expect(heldChanges(SAY_LOCK)).toHaveLength(0), SLOW);
    fireEvent.change(box(), { target: { value: JOB } });
    await waitFor(() => expect(screen.getByRole('button', { name: strings['say.send'] })).toBeEnabled(), SLOW);
    await userEvent.click(screen.getByRole('button', { name: strings['say.send'] }));
    await waitFor(() => expect(posts()).toHaveLength(2), SLOW);
    expect(keyOf(posts()[1]!)).not.toBe('hub-first-bot-1');
  }, 60_000);

  it('the page is loaded again before it went out: it goes then, once', async () => {
    answers(() => POSTED);
    leaveFirstWords(key, JOB);
    reload();
    open();
    await waitFor(() => expect(posts()).toHaveLength(1), SLOW);
    expect(posts()[0]!.body).toEqual({ text: JOB });
    expect(keyOf(posts()[0]!)).toBe('hub-first-bot-1');
    await waitFor(() => expect(heldChanges(SAY_LOCK)).toHaveLength(0), SLOW);
    await waitFor(() => expect(box()).toHaveValue(''), SLOW);
  }, 60_000);

  it('the page is loaded again while nobody knows whether it arrived: the words stand in the box, nothing goes by itself, and "Send it again" keeps the key', async () => {
    answers((n) => (n === 1 ? LOST : POSTED));
    leaveFirstWords(key, JOB);
    const view = open();
    await again();
    view.unmount();
    reload();
    open();
    const button = await again();
    expect(box()).toHaveValue(JOB);
    await settled();
    expect(posts()).toHaveLength(1);
    await userEvent.click(button);
    await waitFor(() => expect(posts()).toHaveLength(2), SLOW);
    expect(posts().map(keyOf)).toEqual(['hub-first-bot-1', 'hub-first-bot-1']);
    await waitFor(() => expect(box()).toHaveValue(''), SLOW);
  }, 60_000);

  it('loaded again, and the Bot has it: the words leave the box and nothing is sent', async () => {
    answers(() => LOST, THERE);
    leaveFirstWords(key, JOB);
    const view = open();
    await again();
    view.unmount();
    reload();
    open();
    await userEvent.click(await again());
    await waitFor(() => expect(heldChanges(SAY_LOCK)).toHaveLength(0), SLOW);
    await waitFor(() => expect(box()).toHaveValue(''), SLOW);
    expect(posts()).toHaveLength(1);
  }, 60_000);

  /** Loaded again while the first send is still out: its answer never comes to the page that is gone. */
  const reloadedMidSend = async (get: Reply) => {
    onFetch(((c: Call) => (c.method === 'POST' ? new Promise(() => undefined) : get)) as never);
    leaveFirstWords(key, JOB);
    const view = open();
    await waitFor(() => expect(posts()).toHaveLength(1), SLOW);
    view.unmount();
    reload();
    open();
  };

  it('loaded again while it is on its way, and the Bot has it: the words leave the box at once and nothing is sent', async () => {
    await reloadedMidSend(THERE);
    await waitFor(() => expect(calls.some((c) => c.method === 'GET' && c.url.includes('hub-first-bot-1'))).toBe(true), SLOW);
    await waitFor(() => expect(box()).toHaveValue(''), SLOW);
    await settled();
    expect(box()).toHaveValue('');
    expect(posts()).toHaveLength(1);
  }, 60_000);

  it('loaded again while it is on its way, and the Bot has no record of it yet: the words stay, the box says what it waits for, nothing is sent', async () => {
    await reloadedMidSend(NOT_THERE);
    await waitFor(() => expect(box()).toHaveValue(JOB), SLOW);
    await screen.findAllByText(strings['say.whyHeld'], undefined, SLOW);
    await settled();
    expect(box()).toHaveValue(JOB);
    expect(posts()).toHaveLength(1);
  }, 60_000);

  it('arrived, then loaded again: nothing comes back and nothing is sent', async () => {
    answers(() => POSTED);
    leaveFirstWords(key, JOB);
    const view = open();
    await waitFor(() => expect(posts()).toHaveLength(1), SLOW);
    await waitFor(() => expect(heldChanges(SAY_LOCK)).toHaveLength(0), SLOW);
    await waitFor(() => expect(box()).toHaveValue(''), SLOW);
    view.unmount();
    reload();
    open();
    await settled();
    expect(box()).toHaveValue('');
    expect(posts()).toHaveLength(1);
  }, 60_000);

  it('waits while the Bot could not be read, and goes once it can', async () => {
    answers(() => POSTED);
    leaveFirstWords(key, JOB);
    const view = render(element('bot-1', true), { wrapper: CoreQueryProvider });
    await settled();
    expect(posts()).toHaveLength(0);
    view.rerender(element('bot-1', false));
    await waitFor(() => expect(posts()).toHaveLength(1), SLOW);
  }, 60_000);
});

describe('words written on another page for a Bot that is there', () => {
  it('each message has a key of its own, so the second one is no repeat of the first', async () => {
    answers(() => POSTED);
    expect(leaveWords(key, JOB)).toBe(true);
    const view = open();
    await waitFor(() => expect(posts()).toHaveLength(1), SLOW);
    await waitFor(() => expect(heldChanges(SAY_LOCK)).toHaveLength(0), SLOW);
    await waitFor(() => expect(box()).toHaveValue(''), SLOW);
    view.unmount();
    expect(leaveWords(key, 'And the error log too')).toBe(true);
    open();
    await waitFor(() => expect(posts()).toHaveLength(2), SLOW);
    expect(posts().map((c) => c.body)).toEqual([{ text: JOB }, { text: 'And the error log too' }]);
    const [one, two] = posts().map(keyOf);
    expect(one).toMatch(/^hub-later-bot-1-\d+$/);
    expect(two).toMatch(/^hub-later-bot-1-\d+$/);
    expect(two).not.toBe(one);
  }, 60_000);

  it('loaded again before its chat opened: it still goes, once', async () => {
    answers(() => POSTED);
    leaveWords(key, JOB);
    reload();
    const view = open();
    await waitFor(() => expect(posts()).toHaveLength(1), SLOW);
    expect(keyOf(posts()[0]!)).toMatch(/^hub-later-bot-1-\d+$/);
    await waitFor(() => expect(box()).toHaveValue(''), SLOW);
    view.unmount();
    open();
    await settled();
    expect(posts()).toHaveLength(1);
  }, 60_000);

  it('what "@" names goes with them; loaded again on their way, the box shows the words alone and sends the very same message', async () => {
    const words = 'Look at @borealis/ please';
    const packed = mentionsPacked(words, [{ kind: 'computer', computer: { id: 'c2', name: 'borealis' }, name: 'borealis', text: '@borealis/' }]);
    expect(packed).not.toBe(words);
    answers((n) => (n === 1 ? LOST : POSTED));
    leaveWords(key, packed);
    const view = open();
    await again();
    view.unmount();
    reload();
    open();
    const button = await again();
    expect(box()).toHaveValue(words);
    const idem = keyOf(posts()[0]!);
    await userEvent.click(button);
    await waitFor(() => expect(posts()).toHaveLength(2), SLOW);
    for (const c of posts()) { expect(c.body).toEqual({ text: packed }); expect(keyOf(c)).toBe(idem); }
    await waitFor(() => expect(box()).toHaveValue(''), SLOW);
  }, 60_000);

  it('what "@" names, its answer is lost but the Bot has it: the words leave the box and nothing is sent again', async () => {
    const words = 'Look at @borealis/ please';
    answers(() => LOST, THERE);
    leaveWords(key, mentionsPacked(words, [{ kind: 'computer', computer: { id: 'c2', name: 'borealis' }, name: 'borealis', text: '@borealis/' }]));
    open();
    const button = await again();
    expect(box()).toHaveValue(words);
    await userEvent.click(button);
    await waitFor(() => expect(heldChanges(SAY_LOCK)).toHaveLength(0), SLOW);
    await waitFor(() => expect(box()).toHaveValue(''), SLOW);
    expect(posts()).toHaveLength(1);
  }, 60_000);

  it('a Bot that waits for an answer: they stand in its box as words, and go with what they name', async () => {
    const words = 'Look at @borealis/ please';
    const packed = mentionsPacked(words, [{ kind: 'computer', computer: { id: 'c2', name: 'borealis' }, name: 'borealis', text: '@borealis/' }]);
    expect(leaveForBot({ account: capture().account, botKey: key, uid: 'bot-1', asks: true, words: packed })).toBe('stands');
    answers(() => POSTED);
    open();
    await waitFor(() => expect(box()).toHaveValue(words), SLOW);
    await settled();
    expect(posts()).toHaveLength(0);
  }, 60_000);

  it('the one before has not arrived: a second is not taken', () => {
    expect(leaveWords(key, JOB)).toBe(true);
    expect(leaveWords(key, 'Another')).toBe(false);
  });
});
