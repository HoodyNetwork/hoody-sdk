// Vitest: while a computer restarts, every page that needs it (Logs, Programs, Schedules, Scripts) says how far the restart is,
// in place of "stopped" or "starting". A computer that is off for another reason keeps its own words.
// drawn: which words stand on the page comes from three places at once (the list, the restart core watches, the clock), and they only meet on the drawn page
import { act, cleanup, screen, userEvent, within } from '@app/testing';
import { answers, beginRestart, bootFixtureCore, computerLifecycleRoute, reply, resetRestarts, RESTART_ASK_MS, versionRoute, type ComputerStanding, type Target } from '@core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RestartFrame } from '@kit';
import { ComputerRequired } from './ComputerRequired';
import { ShellDataProvider, type ShellData } from './context';
import { render } from './menu.testkit';

// Another computer in each test: core keeps a change that is still on its way from one test to the next.
let n = 1;
let ID = '';
let agent: 'old' | 'down' | 'new';
let sent: number;
const later = (ms: number): Promise<void> => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const target = (): Target => ({ project: { id: '1'.repeat(24) }, container: { id: ID, server_name: 'sg-1' } });
const page = (lifecycle: ComputerStanding, id = ID, name = 'atlas') => {
  const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id, name, running: false, lifecycle }], computerId: id };
  return <ShellDataProvider value={shell}><ComputerRequired state="stopped" lifecycle={lifecycle} name={name} header={{ title: 'Logs' }} title="Start atlas to see its logs" /></ShellDataProvider>;
};
/** The press, until the restart is sent: core admits it first (its store lock, in real time). */
const press = (): Promise<void> => act(async () => { void beginRestart(target(), 'restart', null); await vi.waitFor(() => expect(agent).toBe('down')); });

beforeEach(async () => {
  ID = String(++n).repeat(24);
  agent = 'old';
  sent = 0;
  await bootFixtureCore({ rules: [
    reply(computerLifecycleRoute, () => { sent++; agent = 'down'; return answers.ok({ status: 'success', data: {} }); }),
    reply(versionRoute, () => (agent === 'down' ? answers.refused(503, 'UNAVAILABLE') : answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: agent === 'new' ? [{ name: 'feeds', supported: true, available: true }] : [] }))),
  ] });
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => { cleanup(); resetRestarts(); vi.useRealTimers(); });

it.each<ComputerStanding>(['stopped', 'starting'])('the list says %s while the restart goes on: the page says how far it is, then its own words again', async (lifecycle) => {
  await press();
  await later(RESTART_ASK_MS + 400);
  render(page(lifecycle));
  expect(screen.getByRole('heading', { name: 'Logs' })).toBeVisible();
  expect(screen.getByText('Starting atlas')).toBeVisible();
  expect(screen.getByRole('status')).toHaveTextContent('This page opens by itself once it runs.');
  expect(screen.queryByText('atlas is off')).toBeNull();
  // The agent is down for a while.
  for (let i = 0; i < 3; i++) await later(RESTART_ASK_MS + 400);
  expect(screen.getByText('Starting atlas')).toBeVisible();
  // Back: what the list says counts again.
  agent = 'new';
  for (let i = 0; i < 16; i++) await later(RESTART_ASK_MS + 400);
  if (lifecycle === 'stopped') expect(screen.getByText('atlas is off')).toBeVisible();
});

it('a computer that somebody stopped, one that failed, and another computer keep their words', async () => {
  render(page('stopped'));
  expect(screen.getByText('atlas is off')).toBeVisible();
  cleanup();
  await press();
  render(page('failed'));
  expect(screen.queryByText('Starting atlas')).toBeNull();
  cleanup();
  render(page('stopped', 'f'.repeat(24), 'cinder'));
  expect(screen.queryByText(/^Starting/)).toBeNull();
  expect(screen.getByText('cinder is off')).toBeVisible();
});

/** A page that is too old for its computer, and what the shell draws in its place while the list says that the computer is away. */
const old = (lifecycle: ComputerStanding) => {
  const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: ID, name: 'atlas', running: lifecycle === 'running', lifecycle }], computerId: ID };
  return (
    <ShellDataProvider value={shell}>
      {lifecycle === 'running'
        ? <RestartFrame computer={{ id: ID, name: 'atlas' }} target={target()} needs="feeds" title="atlas is too old for this" />
        : <ComputerRequired state="stopped" lifecycle={lifecycle} name="atlas" header={{ title: 'Logs' }} />}
    </ShellDataProvider>
  );
};
const pressWhileDown = async () => {
  agent = 'down';
  const drawn = render(old('running'));
  await userEvent.click(screen.getByRole('button', { name: 'Restart atlas' }));
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /Restart/ }));
  expect(await screen.findByText(/The restart goes out as soon as it answers/)).toBeVisible();
  return drawn;
};

it.each(['covered', 'covered and back'])('the press waits on while the shell draws over its page (%s), and goes out once', async (when) => {
  const { rerender } = await pressWhileDown();
  rerender(old('starting'));
  await later(RESTART_ASK_MS + 400);
  expect(screen.getByRole('heading', { name: 'Logs' })).toBeVisible();
  expect(screen.getByText(/The restart goes out as soon as it answers/)).toBeVisible();
  if (when === 'covered and back') { rerender(old('running')); await later(RESTART_ASK_MS + 400); }
  expect(sent).toBe(0);
  agent = 'old';
  await later(RESTART_ASK_MS + 400);
  await vi.waitFor(() => expect(sent).toBe(1));
  await later(RESTART_ASK_MS + 400);
  expect(sent).toBe(1);
});

it('the dark screen over the page says what it waits for, promises nothing, and takes the press back', async () => {
  const { rerender } = await pressWhileDown();
  rerender(old('starting'));
  expect(screen.getByText('Waiting for atlas')).toBeVisible();
  expect(screen.queryByText('This page opens by itself once it runs.')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByText('Waiting for atlas')).toBeNull();
  agent = 'old';
  for (let i = 0; i < 3; i++) await later(RESTART_ASK_MS + 400);
  expect(sent).toBe(0);
});

it.each(['the page', 'the frame over it', 'the page after it'])('%s is closed while the press waits: nothing goes out', async (what) => {
  const { rerender, unmount } = await pressWhileDown();
  if (what !== 'the page') { rerender(old('starting')); await later(400); }
  if (what === 'the page after it') { rerender(old('running')); await later(400); }
  unmount();
  agent = 'old';
  for (let i = 0; i < 3; i++) await later(RESTART_ASK_MS + 400);
  expect(sent).toBe(0);
});

it('nothing was sent, and the computer is off: the page keeps its own words', async () => {
  const { rerender } = await pressWhileDown();
  await later(121_000);
  expect(screen.getByText('Nothing was sent.')).toBeVisible();
  rerender(old('stopped'));
  expect(screen.queryByText(/Nothing was sent/)).toBeNull();
});

it('nothing was sent, and the list says that the computer is starting: so says the page, and the way to try again is there once it is back', async () => {
  const { rerender } = await pressWhileDown();
  await later(121_000);
  rerender(old('starting'));
  expect(screen.getByText('Starting atlas')).toBeVisible();
  expect(screen.queryByText(/Nothing was sent/)).toBeNull();
  rerender(old('running'));
  expect(screen.getByText('Nothing was sent.')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
  expect(sent).toBe(0);
});
