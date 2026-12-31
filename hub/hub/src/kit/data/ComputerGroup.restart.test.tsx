// The quiet line for computers with nothing to show (Notes): a Restart there that waits for the computer says why, beside its Cancel,
// and says when nothing was sent.
// drawn: that the reason stands beside Cancel, in the row of its own computer, and goes again, shows only on the drawn line
import { act, cleanup, render, screen, userEvent, within } from '@app/testing';
import { answers, bootFixtureCore, computerLifecycleRoute, reply, resetRestarts, RESTART_ASK_MS, versionRoute, type Target } from '@core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { ComputersAway } from './ComputerGroup';

const ID = '2'.repeat(24);
const target: Target = { project: { id: '1'.repeat(24) }, container: { id: ID, server_name: 'sg-1' } };
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: ID, name: 'atlas', running: false, lifecycle: 'failed' }] };
const WAITS = /The computer isn't answering right now\. The restart goes out as soon as it answers\./;

let sent: string[];
let agent: 'up' | 'down';
const later = (ms: number): Promise<void> => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(async () => {
  sent = [];
  agent = 'down';
  await bootFixtureCore({ rules: [
    reply(computerLifecycleRoute, (r) => { sent.push(r.path.split('/').at(-1) ?? ''); return answers.ok({ status: 'success', data: {} }); }),
    reply(versionRoute, () => (agent === 'down' ? answers.pending5xx() : answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [] }))),
  ] });
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  cleanup();
  resetRestarts();
  vi.useRealTimers();
});

async function pressRestart(): Promise<void> {
  render(<ShellDataProvider value={shell}><ComputersAway page="away-test" off computers={[{ id: ID, name: 'atlas', target, state: 'Needs attention', why: 'It could not start.', action: 'start' }]} /></ShellDataProvider>);
  const head = screen.getByRole('button', { name: '1 computer is not running' });
  if (head.getAttribute('aria-expanded') !== 'true') await userEvent.click(head);
  expect(screen.queryByText(WAITS)).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Restart atlas' }));
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Restart' }));
}

it('the computer does not answer: the row says what it waits for, and after two minutes that nothing was sent', async () => {
  await pressRestart();
  expect(await screen.findByText(WAITS)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeVisible();
  expect(sent).toEqual([]);
  await later(120_000);
  expect(screen.getByText(/ · Nothing was sent\.$/)).toBeVisible();
  expect(screen.queryByText(WAITS)).toBeNull();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
  expect(sent).toEqual([]);
});

it('taken back: the row says its state again, and nothing goes out when the computer answers', async () => {
  await pressRestart();
  await screen.findByText(WAITS);
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByText(WAITS)).toBeNull();
  expect(screen.getByRole('button', { name: 'Restart atlas' })).toBeVisible();
  agent = 'up';
  for (let i = 0; i < 3; i++) await later(RESTART_ASK_MS + 10);
  expect(sent).toEqual([]);
});
