// Vitest: "restarted", "up to date with its server" and "was not restarted" are said only when they are true. A restart that somebody
// else is sending is followed; a gap in the person's own connection proves nothing; a restart from another device, or a paused
// computer that goes on, is no proof while the old agent still answers.
import { act, cleanup, render, screen, userEvent, within } from '@app/testing';
import { answers, bootFixtureCore, computerLifecycle, computerLifecycleRoute, reply, resetRestarts, RESTART_ASK_MS, restartHeld, versionRoute, type FixtureAnswer, type Target } from '@core';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { RestartFrame, RestartLine } from './RestartComputer';

// Another computer in each test: core keeps a change that is still on its way from one test to the next.
let n = 1;
let ID = '';
let sent: string[];
let online: boolean;
let answer: () => FixtureAnswer;
const at = () => ({ computer: { id: ID, name: 'atlas' }, target: { project: { id: '1'.repeat(24) }, container: { id: ID, server_name: 'sg-1' } } satisfies Target });
const later = (ms: number): Promise<void> => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const asks = async (times: number): Promise<void> => { for (let i = 0; i < times; i++) await later(RESTART_ASK_MS + 400); };
const show = (node: ReactNode, lifecycle: 'running' | 'starting' = 'running') => {
  const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: ID, name: 'atlas', running: lifecycle === 'running', lifecycle }] };
  return render(<ShellDataProvider value={shell}>{node}</ShellDataProvider>);
};
const restart = async (): Promise<void> => {
  await userEvent.click(screen.getByRole('button', { name: 'Restart atlas' }));
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Restart' }));
};
/** Another page's restart, on its way: core admits it first (its store lock, in real time) and lists it then. */
const sentElsewhere = async (): Promise<void> => {
  void computerLifecycle.forPage('computers').run({ id: ID, op: 'restart' });
  await vi.waitFor(() => expect(restartHeld(ID)).toBe('restart'));
};
const blamed = () => screen.queryByText(/is up to date with its server/);

// The old agent answers all the time: in these tests the computer never comes back with a new one.
beforeEach(async () => {
  sent = [];
  online = true;
  ID = String(++n).repeat(24);
  answer = () => (online ? answers.ok({ status: 'success', data: {} }) : answers.lost(10));
  await bootFixtureCore({ rules: [
    reply(computerLifecycleRoute, (r) => { sent.push(r.path.split('/').at(-1) ?? ''); return answer(); }),
    reply(versionRoute, () => (online ? answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [] }) : answers.lost(10))),
  ] });
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => { cleanup(); resetRestarts(); vi.useRealTimers(); });

it('another page is sending the restart: it is followed, before and after its answer, and there is no second one', async () => {
  answer = () => answers.ok({ status: 'success', data: {} }, 8_000);
  await sentElsewhere();
  show(<RestartLine {...at()} needs="feeds">Too old.</RestartLine>);
  await later(50);
  expect(screen.queryByRole('button', { name: 'Restart atlas' })).toBeNull();
  expect(screen.getByRole('button', { name: /Restarting/ })).toBeVisible();
  // Answered, and the list still says running.
  await later(9_000);
  expect(screen.queryByRole('button', { name: 'Restart atlas' })).toBeNull();
  expect(screen.queryByText(/was not restarted/)).toBeNull();
  expect(sent).toEqual(['restart']);
});

it('another page sends a restart and is refused: after a minute Restart is offered again, and nothing says that it may still be running', async () => {
  answer = () => ({ ...answers.refused(403, 'FORBIDDEN'), delayMs: 1_000 });
  await sentElsewhere();
  show(<RestartFrame {...at()} needs="feeds" title="Too old for the Feed." />);
  await later(50);
  expect(screen.queryByRole('button', { name: 'Restart atlas' })).toBeNull();
  await asks(22);
  expect(screen.getByRole('button', { name: 'Restart atlas' })).toBeVisible();
  expect(screen.queryByText(/hasn't come back yet/)).toBeNull();
  expect(sent).toEqual(['restart']);
});

it('the person\'s own connection is gone for ten seconds at the press: the server is not blamed', async () => {
  show(<RestartFrame {...at()} needs="feeds" title="Too old for the Feed." />);
  online = false;
  await restart();
  await asks(3);
  online = true;
  await asks(4);
  await later(5_000);
  expect(blamed()).toBeNull();
});

it('the same with words that stay: it does not say that atlas has restarted since then', async () => {
  show(<RestartLine {...at()} saidAt={Date.now()}>It did not open</RestartLine>);
  online = false;
  await restart();
  await asks(3);
  online = true;
  await asks(1);
  await later(15_000);
  expect(screen.queryByText(/has restarted since then/)).toBeNull();
});

it('the request never arrived: after a minute it is said, for as long as nobody knows, and Restart is back once it is dismissed', async () => {
  answer = () => answers.lost(10);
  // As the Feed does it: its own way there steps back while the frame shows one.
  show(<RestartFrame {...at()} needs="feeds" title="Too old for the Feed." secondary={(ended, opens) => (opens ? null : <button type="button">{ended ? 'Open Computers' : 'Look again'}</button>)} />);
  await restart();
  await asks(21);
  const unknown = () => screen.queryByText(/hasn't come back yet, or the restart can't be seen from here/);
  expect(unknown()).toBeVisible();
  expect(screen.getByRole('button', { name: 'Check again' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Open Computers' })).toBeVisible();
  // It never goes back to "is already restarting" by itself.
  await later(11 * 60_000);
  expect(unknown()).toBeVisible();
  const lifecycle = computerLifecycle.forPage('computers');
  const change = { id: ID, op: 'restart' } as const;
  const hold = await lifecycle.holdOf(change);
  await act(async () => { await lifecycle.dismiss(change, hold!); });
  await later(RESTART_ASK_MS + 400);
  expect(screen.getByRole('button', { name: 'Restart atlas' })).toBeVisible();
  expect(sent).toHaveLength(1);
});

it('a paused computer goes on, and that answer got lost: no restart is seen in it', async () => {
  answer = () => answers.pending5xx();
  await computerLifecycle.forPage('computers').run({ id: ID, op: 'resume' });
  show(<RestartFrame {...at()} needs="feeds" title="Too old for the Feed." />);
  await asks(4);
  await later(5_000);
  expect(sent).toEqual(['resume']);
  expect(blamed()).toBeNull();
});

it.each([['a place that names what it needs', 'feeds'], ['a place that judges for itself', undefined]] as const)('restarted from another device while the old agent still answers: %s waits', async (_what, needs) => {
  const onReady = vi.fn();
  show(<RestartLine {...at()} {...(needs ? { needs } : {})} onReady={onReady}>Too old.</RestartLine>, 'starting');
  await asks(3);
  await later(8_500);
  expect(sent).toEqual([]);
  expect(onReady).not.toHaveBeenCalled();
  expect(blamed()).toBeNull();
});
