// Messages that wait their turn, as the thread is told of them: the first one stops waiting when the Bot takes it up, while those after it
// still wait. The Bot says how many wait, never which. And a message refused only after its box was closed: its words stay.
import { CoreQueryProvider, heldChanges, queryClient } from '@core';
import { installHostEnv, resetHostEnvForTests, webHostEnv } from '@core/host-env';
import { boot, onFetch } from '@core/test/env';
import kitStates from '@kit/states/strings.en.json';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { registerTargets, SAY_LOCK, viewOf } from './data';
import { firstWordsDone, leaveFirstWords } from './firstWords';
import { Say, type Leaving } from './parts/Say';
import { useJoinDraft } from './sayDrafts';
import strings from './strings.en.json';

vi.mock('./voice/TalkHost', () => ({ useTalkSlots: () => ({ notes: [] }) }));

const realm = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const key = `c1~${realm}~chief`;
const SLOW = { timeout: 20_000 };
let thread: readonly Leaving[] = [];
const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: strings['say.label'] });
const write = (value: string) => fireEvent.change(box(), { target: { value } });
const send = (words: string) => { write(words); fireEvent.keyDown(box(), { key: 'Enter' }); };
const drawn = (queued: number, viewAt: number) => (
  <Say bot={viewOf({ id: 'chief', uid: 'bot-1', name: 'chief', turn_running: true, turn_id: 't0', queued, session_id: 'sess-chief', pending_gate: null }, key)}
    botKey={key} fileCap leadFiles="on" viewAt={viewAt} onLeaving={(all) => { thread = all; }} />
);

beforeEach(() => {
  boot({ realm });
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
  thread = [];
});

it('of two that wait, the first has its turn once a read begun after both says that one waits', async () => {
  let n = 0;
  onFetch(((c: { method: string }) => (c.method === 'POST' ? { status: 202, body: { message_id: `m${++n}`, state: 'queued' } } : { status: 404, body: { code: 'not_found' } })) as never);
  const h = render(drawn(0, 1), { wrapper: CoreQueryProvider });
  const waiting = () => thread.map((m) => [m.text, m.queued === true]);
  for (const [i, words] of ['write the notes', 'then deploy'].entries()) {
    send(words);
    await waitFor(() => expect(waiting()[i]).toEqual([words, true]), SLOW);
  }
  const both = [['write the notes', true], ['then deploy', true]];
  act(() => h.rerender(drawn(0, 2)));
  expect(waiting()).toEqual(both);
  // The first read that ends after both may have begun before the second was sent: it counts one too few.
  act(() => h.rerender(drawn(1, Date.now() + 1000)));
  expect(waiting()).toEqual(both);
  act(() => h.rerender(drawn(2, Date.now() + 2000)));
  expect(waiting()).toEqual(both);
  act(() => h.rerender(drawn(1, Date.now() + 3000)));
  await waitFor(() => expect(waiting()).toEqual([['write the notes', false], ['then deploy', true]]), SLOW);
}, 60_000);

/** The POSTs are answered one by one, by hand. */
function byHand(read = () => ({ status: 404, body: { code: 'not_found' } }) as object) {
  const open: ((r: unknown) => void)[] = [];
  const said: string[] = [];
  onFetch(((c: { method: string; body?: unknown }) => (c.method === 'POST' ? (said.push(JSON.stringify(c.body ?? '')), new Promise((r) => { open.push(r); })) : read())) as never);
  const answer = (r: unknown) => act(async () => { open.shift()?.(r); await new Promise((ok) => setTimeout(ok, 100)); });
  return { said, lose: () => answer({ status: 502, body: { error: 'bad gateway' } }), refuse: () => answer({ status: 400, body: { code: 'bad_request', error: 'refused' } }), drop: () => answer({ status: 200, body: { message_id: 'm1', state: 'dropped', reason: 'file_busy' } }), take: () => answer({ status: 202, body: { message_id: 'm1', state: 'queued' } }) };
}
const states = () => thread.map((m) => [m.state, m.text]);

it.each(['the box is open', 'the box is closed'])('words put in from another page after a refusal are a message of their own: %s', async (how) => {
  const { said, refuse, take } = byHand();
  const h = render(drawn(0, 1), { wrapper: CoreQueryProvider });
  send('deploy it');
  await waitFor(() => expect(said).toHaveLength(1), SLOW);
  await refuse();
  await waitFor(() => expect(states()).toEqual([['failed', 'deploy it']]), SLOW);
  const join = renderHook(() => useJoinDraft(key, 'bot-1'), { wrapper: CoreQueryProvider });
  if (how === 'the box is closed') h.unmount();
  act(() => join.result.current('from Home'));
  if (how === 'the box is closed') render(drawn(0, 1), { wrapper: CoreQueryProvider });
  await waitFor(() => expect(box().value).toBe('from Home'));
  expect(states()).toEqual([['failed', 'deploy it']]);
  fireEvent.keyDown(box(), { key: 'Enter' });
  await waitFor(() => expect(said).toHaveLength(2), SLOW);
  expect(said[1]).toContain('from Home');
  expect(said[1]).not.toContain('deploy it');
  await take();
  await waitFor(() => expect(box().value).toBe(''), SLOW);
}, 60_000);

it.each([true, false])('words put in while a message is on its way stay alone in the box once it is taken (box closed meanwhile: %s)', async (closed) => {
  const { said, take } = byHand();
  const h = render(drawn(0, 1), { wrapper: CoreQueryProvider });
  send('deploy it');
  await waitFor(() => expect(said).toHaveLength(1), SLOW);
  const join = renderHook(() => useJoinDraft(key, 'bot-1'), { wrapper: CoreQueryProvider });
  if (closed) h.unmount();
  act(() => join.result.current('and the notes'));
  await take();
  if (closed) render(drawn(0, 1), { wrapper: CoreQueryProvider });
  await waitFor(() => expect(box().value).toBe('and the notes'), SLOW);
}, 60_000);

it.each([true, false])('refused after its box was closed, with other words typed since: it stands in the thread (opened again before the answer: %s)', async (before) => {
  let answer: (r: unknown) => void = () => undefined;
  let posts = 0;
  onFetch(((c: { method: string }) => (c.method === 'POST' ? (posts++, new Promise((r) => { answer = r; })) : { status: 404, body: { code: 'not_found' } })) as never);
  const h = render(drawn(0, 1), { wrapper: CoreQueryProvider });
  send('deploy it');
  await waitFor(() => expect(posts).toBe(1), SLOW);
  write('another thought');
  h.unmount();
  thread = [];
  const open = () => render(drawn(0, 1), { wrapper: CoreQueryProvider });
  if (before) open();
  await act(async () => { answer({ status: 400, body: { code: 'bad_request', error: 'refused' } }); await new Promise((r) => setTimeout(r, 100)); });
  if (!before) open();
  await waitFor(() => expect(thread.map((m) => [m.state, m.text])).toEqual([['failed', 'deploy it']]), SLOW);
  expect(box().value).toBe('another thought');
  act(() => thread[0]?.edit?.());
  expect(box().value).toBe('another thought\n\ndeploy it');
}, 60_000);

it.each(['before the answer', 'after the answer', 'not at all'])('the terminal, whose thread draws no such message, keeps the refused words in the box to be seen (closed and opened again: %s)', async (when) => {
  resetHostEnvForTests({ unresolved: true });
  installHostEnv({ ...webHostEnv, browserPage: false });
  try {
    const { said, refuse } = byHand();
    const h = render(drawn(0, 1), { wrapper: CoreQueryProvider });
    write('deploy it');
    fireEvent.click(screen.getByRole('button', { name: strings['say.send'] }));
    await waitFor(() => expect(said).toHaveLength(1), SLOW);
    if (when !== 'not at all') h.unmount();
    if (when === 'before the answer') render(drawn(0, 1), { wrapper: CoreQueryProvider });
    await refuse();
    if (when === 'after the answer') render(drawn(0, 1), { wrapper: CoreQueryProvider });
    await waitFor(() => expect(box().value).toBe('deploy it'), SLOW);
    expect(states()).toEqual([]);
    await waitFor(() => expect(screen.getByRole('button', { name: strings['say.send'] })).not.toHaveAttribute('aria-disabled', 'true'), SLOW);
    write('deploy it now');
    expect(box().value).toBe('deploy it now');
  } finally {
    resetHostEnvForTests();
  }
}, 60_000);

const stopTracking = async () => {
  await userEvent.click(await screen.findByRole('button', { name: kitStates['err.stopTracking'] }, SLOW));
  await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
  await waitFor(() => expect(heldChanges(SAY_LOCK)).toHaveLength(0), SLOW);
};
it.each(['typed over', 'put in from another page'])('a lost answer, with other words %s meanwhile: Stop tracking brings the message back under them', async (how) => {
  const { said, lose } = byHand();
  render(drawn(0, 1), { wrapper: CoreQueryProvider });
  send('deploy it');
  await waitFor(() => expect(said).toHaveLength(1), SLOW);
  const join = renderHook(() => useJoinDraft(key, 'bot-1'), { wrapper: CoreQueryProvider });
  if (how === 'typed over') write('and the notes'); else act(() => join.result.current('and the notes'));
  await lose();
  expect(box().value).toBe('and the notes');
  await stopTracking();
  await waitFor(() => expect(box().value).toBe('and the notes\n\ndeploy it'), SLOW);
  expect(states()).toEqual([]);
  expect(said).toHaveLength(1);
}, 60_000);

it('a lost answer, with other words typed meanwhile, and the Bot has the message: it does not come back', async () => {
  let has = false;
  const { said, lose } = byHand(() => (has ? { status: 200, body: { message_id: 'm1', state: 'posted', turn_id: 't1' } } : { status: 404, body: { code: 'not_found' } }));
  render(drawn(0, 1), { wrapper: CoreQueryProvider });
  send('deploy it');
  await waitFor(() => expect(said).toHaveLength(1), SLOW);
  write('and the notes');
  await lose();
  const check = await screen.findByRole('button', { name: 'Check again' }, SLOW);
  has = true;
  fireEvent.click(check);
  await waitFor(() => expect(heldChanges(SAY_LOCK)).toHaveLength(0), SLOW);
  expect(box().value).toBe('and the notes');
  expect(said).toHaveLength(1);
}, 60_000);

it('refused, sent again from the thread, its answer lost, with other words in the box: Stop tracking brings it back under them', async () => {
  const { said, refuse, lose } = byHand();
  render(drawn(0, 1), { wrapper: CoreQueryProvider });
  send('deploy it');
  await waitFor(() => expect(said).toHaveLength(1), SLOW);
  await refuse();
  await waitFor(() => expect(states()).toEqual([['failed', 'deploy it']]), SLOW);
  write('and the notes');
  await waitFor(() => expect(thread[0]?.why).toBeUndefined(), SLOW);
  act(() => thread[0]?.again?.());
  await waitFor(() => expect(said).toHaveLength(2), SLOW);
  await lose();
  expect(box().value).toBe('and the notes');
  await stopTracking();
  await waitFor(() => expect(box().value).toBe('and the notes\n\ndeploy it'), SLOW);
  expect(states()).toEqual([]);
  expect(said).toHaveLength(2);
}, 60_000);

it('refused, sent again from the thread, its answer lost while the box begins with the same words, and those changed since: Stop tracking still brings it back', async () => {
  const { said, refuse, lose } = byHand();
  render(drawn(0, 1), { wrapper: CoreQueryProvider });
  send('deploy it');
  await waitFor(() => expect(said).toHaveLength(1), SLOW);
  await refuse();
  await waitFor(() => expect(states()).toEqual([['failed', 'deploy it']]), SLOW);
  write('and the notes');
  write('deploy it\n\nanother thought');
  await waitFor(() => expect(thread[0]?.why).toBeUndefined(), SLOW);
  act(() => thread[0]?.again?.());
  await waitFor(() => expect(said).toHaveLength(2), SLOW);
  await lose();
  write('third thought');
  await stopTracking();
  await waitFor(() => expect(box().value).toBe('third thought\n\ndeploy it'), SLOW);
  expect(said).toHaveLength(2);
}, 60_000);

it.each([['alone', 'dropped'], ['with other words under them', 'dropped'], ['alone', 'refused']])('the first words of a new Bot, still in the box (%s), sent a second time and %s: they stand there only, not in the thread too', async (how, end) => {
  const { said, lose, refuse, drop } = byHand(() => ({ status: 404, body: { code: 'message_not_found' } }));
  leaveFirstWords(key, 'read the log');
  try {
    render(drawn(0, 1), { wrapper: CoreQueryProvider });
    await waitFor(() => expect(said).toHaveLength(1), SLOW);
    await lose();
    await waitFor(() => expect(box().value).toBe('read the log'), SLOW);
    const join = renderHook(() => useJoinDraft(key, 'bot-1'), { wrapper: CoreQueryProvider });
    if (how !== 'alone') act(() => join.result.current('another thought'));
    const held = box().value;
    fireEvent.click(await screen.findByRole('button', { name: strings['say.first.again'] }, SLOW));
    await waitFor(() => expect(said).toHaveLength(2), SLOW);
    // (Refused under a key that went out before, nobody knows of the first time: it stays held.)
    if (end === 'dropped') await drop(); else await refuse();
    await waitFor(() => expect(states()).toEqual([]), SLOW);
    expect(box().value).toBe(held);
  } finally {
    act(() => firstWordsDone(key));
  }
}, 60_000);

it('the first words of a new Bot, refused with other words typed meanwhile: they stand in the thread and can be taken back', async () => {
  const { said, refuse } = byHand();
  leaveFirstWords(key, 'read the log');
  try {
    render(drawn(0, 1), { wrapper: CoreQueryProvider });
    await waitFor(() => expect(said).toHaveLength(1), SLOW);
    write('another thought');
    await refuse();
    await waitFor(() => expect(states()).toEqual([['failed', 'read the log']]), SLOW);
    expect(box().value).toBe('another thought');
    act(() => thread[0]?.edit?.());
    expect(box().value).toBe('another thought\n\nread the log');
    expect(states()).toEqual([]);
    expect(said).toHaveLength(1);
  } finally {
    act(() => firstWordsDone(key));
  }
}, 60_000);

it('words put in under a message whose answer was lost, and the Bot has it: only they stay', async () => {
  let has = false;
  const { said, lose } = byHand(() => (has ? { status: 200, body: { message_id: 'm1', state: 'posted', turn_id: 't1' } } : { status: 404, body: { code: 'not_found' } }));
  render(drawn(0, 1), { wrapper: CoreQueryProvider });
  send('deploy it');
  await waitFor(() => expect(said).toHaveLength(1), SLOW);
  await lose();
  const check = await screen.findByRole('button', { name: 'Check again' }, SLOW);
  const join = renderHook(() => useJoinDraft(key, 'bot-1'), { wrapper: CoreQueryProvider });
  act(() => join.result.current('and the notes'));
  expect(box().value).toBe('deploy it\n\nand the notes');
  has = true;
  fireEvent.click(check);
  await waitFor(() => expect(heldChanges(SAY_LOCK)).toHaveLength(0), SLOW);
  await waitFor(() => expect(box().value).toBe('and the notes'), SLOW);
  expect(said).toHaveLength(1);
}, 60_000);

it('the first words of a new Bot, their answer lost with other words in the box: Stop tracking brings them back under those', async () => {
  // The Bot cannot be asked for it, so the message can only be let go.
  const { said, lose } = byHand(() => ({ status: 503, body: { code: 'service_unavailable' } }));
  leaveFirstWords(key, 'read the log');
  try {
    render(drawn(0, 1), { wrapper: CoreQueryProvider });
    await waitFor(() => expect(said).toHaveLength(1), SLOW);
    write('another thought');
    await lose();
    expect(box().value).toBe('another thought');
    fireEvent.click(await screen.findByRole('button', { name: strings['say.first.again'] }, SLOW));
    await stopTracking();
    await waitFor(() => expect(box().value).toBe('another thought\n\nread the log'), SLOW);
    expect(states()).toEqual([]);
    expect(said).toHaveLength(1);
  } finally {
    act(() => firstWordsDone(key));
  }
}, 60_000);

it('the first words of a new Bot, sent a second time with words put in under them, that answer lost too, and the Bot has them: only those stay', async () => {
  let has = false;
  const { said, lose } = byHand(() => (has ? { status: 200, body: { message_id: 'm1', state: 'posted', turn_id: 't1' } } : { status: 404, body: { code: 'message_not_found' } }));
  leaveFirstWords(key, 'read the log');
  try {
    render(drawn(0, 1), { wrapper: CoreQueryProvider });
    await waitFor(() => expect(said).toHaveLength(1), SLOW);
    await lose();
    await waitFor(() => expect(box().value).toBe('read the log'), SLOW);
    const join = renderHook(() => useJoinDraft(key, 'bot-1'), { wrapper: CoreQueryProvider });
    act(() => join.result.current('another thought'));
    fireEvent.click(await screen.findByRole('button', { name: strings['say.first.again'] }, SLOW));
    await waitFor(() => expect(said).toHaveLength(2), SLOW);
    await lose();
    expect(box().value).toBe('read the log\n\nanother thought');
    has = true;
    fireEvent.click(await screen.findByRole('button', { name: strings['say.first.again'] }, SLOW));
    await waitFor(() => expect(heldChanges(SAY_LOCK)).toHaveLength(0), SLOW);
    await waitFor(() => expect(box().value).toBe('another thought'), SLOW);
    expect(said).toHaveLength(2);
  } finally {
    act(() => firstWordsDone(key));
  }
}, 60_000);

it('typed with a space before it, answer lost, words put in under it, and the Bot has it: only those stay', async () => {
  let has = false;
  const { said, lose } = byHand(() => (has ? { status: 200, body: { message_id: 'm1', state: 'posted', turn_id: 't1' } } : { status: 404, body: { code: 'not_found' } }));
  render(drawn(0, 1), { wrapper: CoreQueryProvider });
  send('  deploy it');
  await waitFor(() => expect(said).toHaveLength(1), SLOW);
  await lose();
  const check = await screen.findByRole('button', { name: 'Check again' }, SLOW);
  const join = renderHook(() => useJoinDraft(key, 'bot-1'), { wrapper: CoreQueryProvider });
  act(() => join.result.current('and the notes'));
  has = true;
  fireEvent.click(check);
  await waitFor(() => expect(heldChanges(SAY_LOCK)).toHaveLength(0), SLOW);
  await waitFor(() => expect(box().value).toBe('and the notes'), SLOW);
}, 60_000);
