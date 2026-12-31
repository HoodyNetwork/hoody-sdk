// "Start it to ...": the place's words with the Start behind them; one press sends one start, without a question, and the line then
// says how far it is. A computer this does not start (paused, not in the list) gets no Start that would fail.
import { act, cleanup, render, screen, userEvent } from '@app/testing';
import { answers, bootFixtureCore, computerLifecycleRoute, reply, resetRestarts, RESTART_ASK_MS, versionRoute } from '@core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { StartBehind } from './StartBehind';

const ID = '2'.repeat(24);
const computer = { id: ID, name: 'cedar', project_id: '1'.repeat(24), server_name: 'sg-1' };
type Standing = NonNullable<ShellData['computers'][number]['lifecycle']>;
let sent: string[];
let up: boolean;

const show = (lifecycle: Standing | null, named = false, onReady?: () => void) => render(
  <ShellDataProvider value={{ realms: [], realmId: 'r1', computers: lifecycle ? [{ id: ID, name: 'cedar', running: lifecycle === 'running', lifecycle }] : [] }}>
    <p><StartBehind computer={computer} named={named} {...(onReady ? { onReady } : {})}>Start it to see its scripts.</StartBehind></p>
  </ShellDataProvider>,
);

beforeEach(async () => {
  sent = [];
  up = false;
  await bootFixtureCore({ rules: [
    reply(computerLifecycleRoute, (r) => { sent.push(r.path.split('/').at(-1) ?? ''); return answers.ok({ status: 'success', data: {} }); }),
    reply(versionRoute, () => (up ? answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [] }) : answers.pending5xx())),
  ] });
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  cleanup();
  resetRestarts();
  vi.useRealTimers();
});

it('stopped: the words, then Start; one press sends one start, and the place reads again when it runs', async () => {
  const onReady = vi.fn();
  show('stopped', false, onReady);
  expect(screen.getByText('Start it to see its scripts.')).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Start cedar' }));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(await screen.findByRole('status')).toHaveTextContent('Starting');
  expect(screen.queryByText('Start it to see its scripts.')).toBeNull();
  await vi.waitFor(() => expect(sent).toEqual(['start']));
  up = true;
  for (let i = 0; i < 4 && onReady.mock.calls.length === 0; i++) await act(async () => { await vi.advanceTimersByTimeAsync(RESTART_ASK_MS + 10); });
  expect(onReady).toHaveBeenCalled();
  expect(sent).toEqual(['start']);
});

it('with the computer\'s name in front where nothing else says it', () => {
  show('stopped', true);
  expect(screen.getByText('cedar: Start it to see its scripts.')).toBeVisible();
});

it.each(['paused', null] as const)('%s: the words stay, and there is no Start', (standing) => {
  show(standing as Standing | null);
  expect(screen.getByText('Start it to see its scripts.')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Start cedar' })).toBeNull();
  expect(sent).toEqual([]);
});
