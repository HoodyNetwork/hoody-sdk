// The question before a restart reads what works on the computer when it opens, and says so when it can't tell. Without that, a list
// nobody had read yet looked the same as "nothing works there".
// drawn: the reads start when the question opens, and its line comes, changes and goes as they answer
import { act, cleanup, render, screen, userEvent, within } from '@app/testing';
import { answers, bootFixtureCore, botsListRoute, chatListRoutes, reply, resetRestarts, type FixtureAnswer, type Target } from '@core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ShellDataProvider } from '../../shell/context';
import { useRestartComputer } from './RestartComputer';
import words from './RestartComputer.strings.en.json';

const ID = '3'.repeat(24);
const target: Target = { project: { id: '1'.repeat(24) }, container: { id: ID, server_name: 'sg-1' } };
const LINE = "The Hub can't tell what is working on atlas right now.";
const none = { items: [], meta: { total: 0 } };
const working = { items: [{ id: 'a1', realm: 'r1', state: 'running', name: 'Release notes' }], meta: { total: 1 } };

let asked: string[];
let bots: () => FixtureAnswer;
let chats: () => FixtureAnswer;

function Page() {
  return <p>{useRestartComputer({ computer: { id: ID, name: 'atlas' }, target, look: 'text' }).action}</p>;
}
async function question(): Promise<HTMLElement> {
  await bootFixtureCore({ rules: [
    reply(botsListRoute, () => { asked.push('bots'); return bots(); }),
    reply(chatListRoutes.sessions, () => { asked.push('chats'); return chats(); }),
  ] });
  render(
    <ShellDataProvider value={{ realms: [], realmId: 'r1', computers: [{ id: ID, name: 'atlas', running: true, lifecycle: 'running' }] }}><Page /></ShellDataProvider>,
  );
  expect(asked).toEqual([]);
  await userEvent.click(screen.getByRole('button', { name: 'Restart atlas' }));
  return screen.findByRole('alertdialog', { name: 'Restart atlas?' });
}
const later = (ms: number): Promise<void> => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  asked = [];
  bots = () => answers.ok(none);
  chats = () => answers.ok(none);
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => { cleanup(); resetRestarts(); vi.useRealTimers(); });

it('nobody had read the lists: they are read now, and the chat that works is named', async () => {
  chats = () => answers.ok(working);
  const box = await question();
  expect(await within(box).findByText(words['ask.works'].replace('{{what}}', 'Release notes'))).toBeVisible();
  expect(within(box).queryByText(LINE)).toBeNull();
});

it('both lists say that nothing works: no line at all', async () => {
  const box = await question();
  await vi.waitFor(() => expect([...asked].sort()).toEqual(['bots', 'chats']));
  await later(3_000);
  expect(within(box).queryByText(LINE)).toBeNull();
  expect(within(box).queryByText(/is working now/)).toBeNull();
});

it.each([
  ['the Bots', () => { bots = () => answers.refused(500, 'SERVER_ERROR'); }],
  ['the chats', () => { chats = () => answers.refused(500, 'SERVER_ERROR'); }],
])('%s can\'t be read: it says that it can\'t tell, and Restart stays', async (_which, breaks) => {
  breaks();
  const box = await question();
  expect(await within(box).findByText(LINE)).toBeVisible();
  expect(within(box).getByRole('button', { name: words['ask.go'] })).toBeEnabled();
});

it('one list names a chat, the other can\'t be read: both are said', async () => {
  chats = () => answers.ok(working);
  bots = () => answers.refused(500, 'SERVER_ERROR');
  const box = await question();
  expect(await within(box).findByText(words['ask.works'].replace('{{what}}', 'Release notes'))).toBeVisible();
  expect(await within(box).findByText(LINE)).toBeVisible();
});

it('slow answers: nothing is said for a moment, then that it can\'t tell, and the line goes when they are there', async () => {
  bots = () => answers.slow(none, 6_000);
  const box = await question();
  expect(within(box).queryByText(LINE)).toBeNull();
  await later(1_500);
  expect(within(box).getByText(LINE)).toBeVisible();
  await later(6_000);
  expect(within(box).queryByText(LINE)).toBeNull();
});

it('a list that failed before the question opened is read again, and the old failure is not said', async () => {
  bots = () => answers.refused(500, 'SERVER_ERROR');
  const box = await question();
  expect(await within(box).findByText(LINE)).toBeVisible();
  await userEvent.click(within(box).getByRole('button', { name: words['ask.later'] }));
  await vi.waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  bots = () => answers.ok(none);
  asked = [];
  await userEvent.click(screen.getByRole('button', { name: 'Restart atlas' }));
  const again = await screen.findByRole('alertdialog', { name: 'Restart atlas?' });
  expect(within(again).queryByText(LINE)).toBeNull();
  await vi.waitFor(() => expect(asked).toContain('bots'));
  await later(3_000);
  expect(within(again).queryByText(LINE)).toBeNull();
});

it('an agent from before Bots has no such list: nothing to say', async () => {
  bots = () => answers.refused(404, 'NOT_FOUND');
  const box = await question();
  await vi.waitFor(() => expect(asked).toContain('chats'));
  await later(3_000);
  expect(within(box).queryByText(LINE)).toBeNull();
});
