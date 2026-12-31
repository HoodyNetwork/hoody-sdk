// A message the Bot refused stands in the thread as not sent. Its two ways out, Try again and Edit, never lose it, whatever stands in the
// box by then.
import { CoreQueryProvider, queryClient } from '@core';
import { boot, calls, onFetch, type Reply } from '@core/test/env';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { registerTargets, viewOf } from './data';
import { Say, type Leaving } from './parts/Say';
import strings from './strings.en.json';

vi.mock('./voice/TalkHost', () => ({ useTalkSlots: () => ({ notes: [] }) }));

const realm = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const key = `c1~${realm}~chief`;
const REFUSED: Reply = { status: 400, body: { code: 'bad_request', error: 'refused' } };
const SLOW = { timeout: 20_000 };
const posts = () => calls.filter((c) => c.method === 'POST');
const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: strings['say.label'] });
const write = (value: string) => fireEvent.change(box(), { target: { value } });
let thread: readonly Leaving[] = [];
/** The Bot read again: with a request that waits for the person, or with none. */
let waits: (gate?: object) => void;
/** Another tab of the Bot and back. */
let again: () => void;

beforeEach(async () => {
  boot({ realm });
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
  thread = [];
  onFetch(((c: { method: string }) => (c.method === 'POST' ? REFUSED : { status: 404, body: { code: 'not_found' } })) as never);
  const drawn = (gate?: object) => <Say bot={viewOf({ id: 'chief', uid: 'bot-1', name: 'chief', turn_running: false, queued: 0, session_id: 'sess-chief', pending_gate: gate ?? null }, key)} botKey={key} fileCap leadFiles="on" onLeaving={(all) => { thread = all; }} />;
  const h = render(drawn(), { wrapper: CoreQueryProvider });
  waits = (gate) => h.rerender(drawn(gate));
  again = () => { h.unmount(); thread = []; render(drawn(), { wrapper: CoreQueryProvider }); };
  write('deploy it');
  await userEvent.click(screen.getByRole('button', { name: strings['say.send'] }));
  await waitFor(() => expect(thread.map((m) => m.state)).toEqual(['failed']), SLOW);
  write('another thought');
});

it('the same words typed again stand in the box, letter by letter', async () => {
  for (const v of ['', 'deploy i', 'deploy it', 'deploy it now']) {
    write(v);
    expect(box().value).toBe(v);
  }
}, 60_000);

it('Edit puts it under the words that stand in the box', async () => {
  act(() => thread[0]?.edit?.());
  expect(box().value).toBe('another thought\n\ndeploy it');
  expect(thread).toHaveLength(0);
}, 60_000);

it('Try again without a connection puts it into the empty box, and then it stands there only', async () => {
  act(() => thread[0]?.again?.());
  await waitFor(() => expect(posts()).toHaveLength(2), SLOW);
  await waitFor(() => expect(thread.map((m) => m.state)).toEqual(['failed']), SLOW);
  write('');
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  try {
    act(() => { window.dispatchEvent(new Event('offline')); });
    act(() => thread[0]?.again?.());
    expect(box().value).toBe('deploy it');
    expect(thread).toHaveLength(0);
  } finally {
    online.mockRestore();
    act(() => { window.dispatchEvent(new Event('online')); });
  }
  expect(posts()).toHaveLength(2);
}, 60_000);

it('it is still there after another tab of the Bot, and Edit brings its words back', async () => {
  again();
  await waitFor(() => expect(thread.map((m) => [m.state, m.text])).toEqual([['failed', 'deploy it']]));
  expect(box().value).toBe('another thought');
  act(() => thread[0]?.edit?.());
  expect(box().value).toBe('another thought\n\ndeploy it');
  await waitFor(() => expect(thread).toHaveLength(0));
  again();
  expect(thread).toHaveLength(0);
}, 60_000);

it.each(['another thought', 'deploy it'])('while a request waits there is no Try again, and one pressed just before sends nothing: it would decline it (in the box: %s)', async (words) => {
  if (words === 'deploy it') { act(() => thread[0]?.edit?.()); write(words); await userEvent.click(screen.getByRole('button', { name: strings['say.send'] })); await waitFor(() => expect(thread.map((m) => m.state)).toEqual(['failed']), SLOW); }
  const sent = posts().length;
  const before = thread[0]?.again;
  waits({ gate_id: 'g1', generation: 1, type: 'confirm', summary: 'deploy' });
  await waitFor(() => expect(thread[0]?.again).toBeUndefined());
  expect(thread[0]?.edit).toBeDefined();
  act(() => before?.());
  await act(() => new Promise((r) => setTimeout(r, 50)));
  expect(posts()).toHaveLength(sent);
  waits();
  await waitFor(() => expect(thread[0]?.again).toBeDefined());
}, 60_000);

it('Try again that is refused once more leaves it in the thread', async () => {
  act(() => thread[0]?.again?.());
  await waitFor(() => expect(posts()).toHaveLength(2), SLOW);
  await waitFor(() => expect(thread.map((m) => [m.state, m.text])).toEqual([['failed', 'deploy it']]), SLOW);
  expect(box().value).toBe('another thought');
}, 60_000);
