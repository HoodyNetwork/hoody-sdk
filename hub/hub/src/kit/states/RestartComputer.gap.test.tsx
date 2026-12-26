// Vitest: two pages restart the same computer at the same moment, before core has listed the first one as being on its way. One
// request goes out, and this place follows it: it never says that the computer was not restarted.
import { act, cleanup, render, screen, userEvent, within } from '@app/testing';
import { answers, bootFixtureCore, computerLifecycle, computerLifecycleRoute, reply, resetRestarts, restartHeld, versionRoute, type Target } from '@core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { RestartLine } from './RestartComputer';

let n = 0;
let ID = '';
let sent: string[];
const later = (ms: number): Promise<void> => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(async () => {
  sent = [];
  ID = String(++n).padStart(24, 'b');
  await bootFixtureCore({ rules: [
    reply(computerLifecycleRoute, (r) => { sent.push(r.path.split('/').at(-1) ?? ''); return answers.ok({ status: 'success', data: {} }, 8_000); }),
    reply(versionRoute, () => answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [] })),
  ] });
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => { cleanup(); resetRestarts(); vi.useRealTimers(); });

it.each([['the other page first', true], ['this place first', false]] as const)('both press at once, %s: one restart goes out, and it is followed here', async (_what, otherFirst) => {
  const target: Target = { project: { id: '1'.repeat(24) }, container: { id: ID, server_name: 'sg-1' } };
  const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: ID, name: 'atlas', running: true, lifecycle: 'running' }] };
  render(<ShellDataProvider value={shell}><RestartLine computer={{ id: ID, name: 'atlas' }} target={target} needs="feeds">Too old.</RestartLine></ShellDataProvider>);
  await userEvent.click(screen.getByRole('button', { name: 'Restart atlas' }));
  const go = within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Restart' });
  const other = (): void => { void computerLifecycle.forPage('computers').run({ id: ID, op: 'restart' }); };
  let known: unknown = 'not looked';
  act(() => {
    if (otherFirst) other();
    // The moment this is about: core does not list the other one yet.
    known = restartHeld(ID);
    go.click();
    if (!otherFirst) other();
  });
  expect(known).toBeNull();
  await vi.waitFor(() => expect(sent).toHaveLength(1));
  await later(500);
  expect(screen.queryByText(/was not restarted/)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Restart atlas' })).toBeNull();
  expect(screen.getByRole('button', { name: /Restarting/ })).toBeVisible();
  // Answered, and half a minute on: still the one.
  await later(30_000);
  expect(sent).toEqual(['restart']);
  expect(screen.queryByRole('button', { name: 'Restart atlas' })).toBeNull();
});
