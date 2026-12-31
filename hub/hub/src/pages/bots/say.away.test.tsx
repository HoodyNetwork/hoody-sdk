// Vitest: a message that was on its way when the page was loaded again. Send is free as soon as the Bot confirms that message by its
// key, and nothing is sent twice. While the Bot does not, or another tab really sends it, Send waits.
// drawn: whether Send can be pressed, and what stands in the box then, is only seen in the box
import { CoreQueryProvider, queryClient, sendingChanges } from '@core';
import { reloadChangesForTests } from '@core/changes';
import { bump } from '@core/ctx';
import { boot, calls, onFetch, type Call, type Reply } from '@core/test/env';
import { installWebLocks, type WebLocks } from '@core/test/web-locks';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerTargets, SAY_LOCK, viewOf } from './data';
import { leaveFirstWords } from './firstWords';
import { Say } from './parts/Say';
import strings from './strings.en.json';

vi.mock('./voice/TalkHost', () => ({ useTalkSlots: () => ({ notes: [] }) }));

const realm = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const key = `c1~${realm}~builds`;
const SLOW = { timeout: 20_000 };
const POSTED: Reply = { status: 202, body: { message_id: 'msg-2', state: 'posted', turn_id: 'turn-2' } };
const THERE: Reply = { status: 200, body: { message_id: 'msg-1', state: 'posted', turn_id: 'turn-1', files: [] } };
const NOT_THERE: Reply = { status: 404, body: { code: 'message_not_found' } };
const posts = () => calls.filter((c) => c.method === 'POST');
const asks = () => calls.filter((c) => c.method === 'GET' && c.url.includes('/messages/by-key/'));
const keyOf = (c: Call): string | undefined => Object.entries(c.headers).find(([name]) => name.toLowerCase() === 'idempotency-key')?.[1];
const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: strings['say.label'] });
const open = () => render(<Say bot={viewOf({ id: 'builds', uid: 'bot-1', name: 'builds', turn_running: false, queued: 0, session_id: 's-1' }, key)} botKey={key} stale={false} />, { wrapper: CoreQueryProvider });
const settled = () => act(async () => { for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 0)); });
const write = async (words: string) => {
  fireEvent.change(box(), { target: { value: words } });
  await waitFor(() => expect(box()).toHaveValue(words), SLOW);
  await userEvent.type(box(), '{Enter}');
};
const reload = () => act(() => { bump('account'); queryClient.clear(); reloadChangesForTests(); registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]); });
let locks: WebLocks;

/** One message goes out and gets no answer; then the page is loaded again (`gone`), or another tab opens beside it. */
const midSend = async (gone: boolean, get: () => Reply, first = false) => {
  let n = 0;
  onFetch(((c: Call) => (c.method === 'POST' ? (++n === 1 ? new Promise(() => undefined) : POSTED) : get())) as never);
  if (first) leaveFirstWords(key, 'one');
  const view = open();
  if (!first) await write('one');
  await waitFor(() => expect(posts()).toHaveLength(1), SLOW);
  view.unmount();
  if (gone) locks.closeClient('self');
  reload();
  open();
};

beforeEach(() => {
  locks = installWebLocks();
  boot({ realm });
  act(() => bump('account'));
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});

describe('a message that was on its way when the page was loaded again', () => {
  it.each([['a message', false], ['the first message to a new Bot', true]])('%s: the Bot has it, so the next one goes at once, under a key of its own', async (_what, first) => {
    await midSend(true, () => THERE, first);
    await waitFor(() => expect(sendingChanges(SAY_LOCK)).toHaveLength(0), SLOW);
    expect(box()).toHaveValue('');
    expect(posts()).toHaveLength(1);
    await write('two');
    await waitFor(() => expect(posts()).toHaveLength(2), SLOW);
    const [a, b] = posts();
    expect(asks()[0]!.url).toContain(encodeURIComponent(keyOf(a!)!));
    expect(keyOf(b!)).not.toBe(keyOf(a!));
    expect(JSON.stringify(b!.body)).toContain('two');
  }, 60_000);

  it.each([['a message', false], ['the first message to a new Bot', true]])('%s that reaches the Bot a moment after the page is gone: it is asked for again, and the next one goes', async (_what, first) => {
    let there = false;
    await midSend(true, () => (there ? THERE : NOT_THERE), first);
    await waitFor(() => expect(asks()).toHaveLength(1), SLOW);
    there = true;
    // No new row and no press: only the next question, two seconds later.
    await waitFor(() => expect(sendingChanges(SAY_LOCK)).toHaveLength(0), SLOW);
    expect(asks().length).toBeLessThanOrEqual(3);
    await write('two');
    await waitFor(() => expect(posts()).toHaveLength(2), SLOW);
  }, 60_000);

  it.each<[string, Reply]>([
    ['dropped it', { status: 200, body: { message_id: 'msg-1', state: 'dropped', reason: 'bot_stopped', files: [] } }],
    ['has it with other files', { status: 200, body: { message_id: 'msg-1', state: 'posted', turn_id: 'turn-1', files: [{ sha256: 'f'.repeat(64), name: 'a.txt', size: 1 }] } }],
    ['cannot answer (503)', { status: 503, body: { code: 'service_unavailable' } }],
    ['is not there any more', { status: 404, body: { code: 'not_found' } }],
    ['is another one now', { status: 409, body: { code: 'bot_changed' } }],
  ])('the Bot %s: Send waits, nothing is sent', async (_what, get) => {
    await midSend(true, () => get);
    await waitFor(() => expect(asks().length).toBeGreaterThan(1), SLOW);
    await write('two');
    await settled();
    expect(posts()).toHaveLength(1);
    expect(sendingChanges(SAY_LOCK)).toHaveLength(1);
  }, 60_000);

  it('the Bot has no record of it: Send waits and says so, nothing is sent', async () => {
    await midSend(true, () => NOT_THERE);
    await waitFor(() => expect(asks().length).toBeGreaterThan(0), SLOW);
    await write('two');
    await settled();
    expect(posts()).toHaveLength(1);
    expect(box()).toHaveValue('two');
    expect(sendingChanges(SAY_LOCK)).toHaveLength(1);
  }, 60_000);

  it('another tab still sends it: the Bot is not asked, Send waits', async () => {
    await midSend(false, () => THERE);
    await write('two');
    await settled();
    expect(asks()).toHaveLength(0);
    expect(posts()).toHaveLength(1);
    expect(box()).toHaveValue('two');
  }, 60_000);
});
