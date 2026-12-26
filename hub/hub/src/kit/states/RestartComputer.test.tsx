// "This computer is too old for this": the question before anything is sent, how it goes, and every honest end.
import { act, cleanup, render, screen, userEvent, within } from '@app/testing';
import { answers, beginRestart, bootFixtureCore, computerLifecycleRoute, fixtureSession, followRestart, reply, resetRestarts, RESTART_ASK_MS, RESTART_DOWN, RESTART_LOOK_MS, versionRoute, type FixtureAnswer, type FixtureRule, type Target } from '@core';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { RestartFrame, RestartLine, RestartReason, useRestartComputer } from './RestartComputer';

const ID = '2'.repeat(24);
const target: Target = { project: { id: '1'.repeat(24) }, container: { id: ID, server_name: 'sg-1' } };
const computer = { id: ID, name: 'atlas' };
const shell = (lifecycle: 'running' | 'stopped'): ShellData => ({ realms: [], realmId: 'r1', computers: [{ id: ID, name: 'atlas', running: lifecycle === 'running', lifecycle }] });

let sent: string[];
let agent: 'old' | 'new' | 'down';
let answer: () => FixtureAnswer;
const rules = (): FixtureRule[] => [
  reply(computerLifecycleRoute, (r) => { sent.push(r.path.split('/').at(-1) ?? ''); return answer(); }),
  reply(versionRoute, () => (agent === 'down' ? answers.pending5xx() : answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: agent === 'new' ? [{ name: 'feeds', supported: true, available: true }] : [] }))),
];
const boot = async (more: readonly FixtureRule[] = []): Promise<void> => { await bootFixtureCore({ rules: [...more, ...rules()] }); };
const later = (ms: number): Promise<void> => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const asks = async (n = 1): Promise<void> => { for (let i = 0; i < n; i++) await later(RESTART_ASK_MS + 10); };

function Line({ onReady, works }: { onReady?: () => void; works?: string }) {
  const says = useRestartComputer({ computer, target, look: 'text', needs: 'feeds', ...(onReady ? { onReady } : {}), ...(works ? { works } : {}) });
  return <p>{says.line ?? 'Too old for this.'} {says.action}</p>;
}
const frame = (onReady?: () => void) => (
  <RestartFrame computer={computer} target={target} needs="feeds" title="Too old for the Feed." body="A restart brings the latest version." secondary={(ended) => <button type="button">{ended ? 'Open Computers' : 'Check again'}</button>} {...(onReady ? { onReady } : {})} />
);
const show = (node: ReactNode, lifecycle: 'running' | 'stopped' = 'running') => render(<ShellDataProvider value={shell(lifecycle)}>{node}</ShellDataProvider>);
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const confirm = async (): Promise<void> => { await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Restart' })); };

beforeEach(async () => {
  sent = [];
  agent = 'old';
  answer = () => answers.ok({ status: 'success', data: {} });
  await boot();
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  // First the places go: one that still shows a starting computer would begin to watch it again.
  cleanup();
  resetRestarts();
  vi.useRealTimers();
});

describe('the question', () => {
  it('nothing is sent without it; "Not now" leaves all as it was', async () => {
    show(frame());
    expect(screen.getByText('A restart brings the latest version.')).toBeVisible();
    await press('Restart atlas');
    const box = await screen.findByRole('alertdialog', { name: 'Restart atlas?' });
    expect(within(box).getByText('Restarting brings the latest version. Everything running on atlas stops, and unsaved work is lost. Saved files stay. Programs set to start with the computer start again.')).toBeVisible();
    await userEvent.click(within(box).getByRole('button', { name: 'Not now' }));
    expect(sent).toEqual([]);
    expect(screen.getByText('Too old for the Feed.')).toBeVisible();
  });
  it('belongs to its computer: another one is shown, and it is over, also when the first comes back', async () => {
    const other = { id: '3'.repeat(24), name: 'cedar' };
    const at = (c: typeof other) => <ShellDataProvider value={shell('running')}><RestartLine computer={c} target={{ ...target, container: { id: c.id } }} needs="feeds">Too old.</RestartLine></ShellDataProvider>;
    const { rerender } = render(at(computer));
    await press('Restart atlas');
    expect(await screen.findByRole('alertdialog', { name: 'Restart atlas?' })).toBeVisible();
    rerender(at(other));
    await vi.waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    rerender(at(computer));
    expect(await screen.findByRole('button', { name: 'Restart atlas' })).toBeVisible();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(sent).toEqual([]);
  });
  it('somebody else restarts it meanwhile: the question is over and does not come back by itself', async () => {
    show(<Line />);
    await press('Restart atlas');
    expect(await screen.findByRole('alertdialog')).toBeVisible();
    act(() => followRestart(target, 'restart', 'feeds'));
    await vi.waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    act(() => resetRestarts());
    expect(await screen.findByRole('button', { name: 'Restart atlas' })).toBeVisible();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(sent).toEqual([]);
  });
  it('names what works there now', async () => {
    show(<Line works="Chief" />);
    await press('Restart atlas');
    expect(within(await screen.findByRole('alertdialog')).getByText(/Chief is working now\. That work stops\./)).toBeVisible();
  });
});

describe('while it goes on', () => {
  it('the frame says how far it is, then the place is called once and opens', async () => {
    const onReady = vi.fn();
    show(frame(onReady));
    await press('Restart atlas');
    await confirm();
    expect(await screen.findByText('Restarting atlas')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Check again' })).toBeNull();
    agent = 'down';
    await asks(RESTART_DOWN);
    expect(screen.getByRole('button', { name: /Starting/ })).toBeVisible();
    expect(onReady).not.toHaveBeenCalled();
    agent = 'new';
    await asks();
    await later(5_000);
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(sent).toEqual(['restart']);
  });
  it('sent elsewhere: every place of this computer shows it and none sends another', async () => {
    await beginRestart(target, 'restart', 'feeds');
    show(<><Line />{frame()}</>);
    expect(screen.queryByRole('button', { name: 'Restart atlas' })).toBeNull();
    expect(screen.getAllByRole('button', { name: /Restarting/ })).toHaveLength(2);
    expect(sent).toEqual(['restart']);
  });
});

// The real thing is another browser: nothing tells this page of it (tried on a computer of our own, 25 December 2026).
describe('restarted in another browser meanwhile', () => {
  it('the frame notices by itself, reads again and sends nothing', async () => {
    const onReady = vi.fn();
    show(frame(onReady));
    expect(await screen.findByRole('button', { name: 'Restart atlas' })).toBeVisible();
    await later(100);
    agent = 'new';
    await later(RESTART_LOOK_MS + 5_000);
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Restart atlas' })).toBeNull();
    expect(sent).toEqual([]);
  });
  it('the question stands open and is answered: the computer is not restarted a second time', async () => {
    const onReady = vi.fn();
    show(<RestartLine computer={computer} target={target} needs="feeds" onReady={onReady}>Too old.</RestartLine>);
    await later(100);
    await press('Restart atlas');
    agent = 'new';
    await confirm();
    await later(5_000);
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([]);
  });
  it('a person who may not restart it: the owner\'s restart is noticed all the same', async () => {
    vi.useRealTimers();
    await boot([fixtureSession({ kind: 'token', caps: ['computers.read'] })]);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onReady = vi.fn();
    show(<RestartLine computer={computer} target={target} needs="feeds" onReady={onReady}>Too old.</RestartLine>);
    expect(await screen.findByText("Too old. This sign-in can't restart atlas. Its owner can.")).toBeVisible();
    await later(100);
    expect(onReady).not.toHaveBeenCalled();
    agent = 'new';
    await later(RESTART_LOOK_MS + 5_000);
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([]);
  });
});

describe('small places', () => {
  const at = { computer, target, needs: 'feeds' } as const;
  it('starting already, and its address comes only later: watched from then on, with no button before', async () => {
    const starting: ShellData = { realms: [], realmId: 'r1', computers: [{ id: ID, name: 'atlas', running: false, lifecycle: 'starting' }] };
    const at = (to: Target | null) => <ShellDataProvider value={starting}><RestartLine computer={computer} target={to} needs="feeds">Too old.</RestartLine></ShellDataProvider>;
    const { rerender } = render(at(null));
    expect(screen.queryByRole('button')).toBeNull();
    rerender(at(target));
    expect(await screen.findByRole('button', { name: /Starting/ })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Restart atlas' })).toBeNull();
    expect(sent).toEqual([]);
  });
  it('a line: its own words, that a restart helps, and the button; only how far it is while it goes on', async () => {
    show(<RestartLine {...at}>Too old for voice.</RestartLine>);
    expect(screen.getByText('Too old for voice. A restart brings the latest version.')).toBeVisible();
    await press('Restart atlas');
    await confirm();
    expect(await screen.findByText('Restarting. This opens by itself as soon as atlas is ready.')).toBeVisible();
    expect(screen.queryByText(/Too old for voice/)).toBeNull();
    await vi.waitFor(() => expect(sent).toEqual(['restart']));
  });
  it('a line: the space before the button ends the words, so none starts the line the button wraps to (the terminal draws it)', () => {
    show(<RestartLine {...at}>Too old for voice.</RestartLine>);
    const before = screen.getByRole('button', { name: 'Restart atlas' }).previousSibling;
    expect(before).toBeInstanceOf(HTMLSpanElement);
    expect(before).toHaveProperty('textContent', 'Too old for voice. A restart brings the latest version. ');
  });
  it('a line without the right to restart keeps its words and says who can', async () => {
    vi.useRealTimers();
    await boot([fixtureSession({ kind: 'token', caps: ['computers.read'] })]);
    show(<RestartLine {...at}>Too old for voice.</RestartLine>);
    expect(await screen.findByText("Too old for voice. This sign-in can't restart atlas. Its owner can.")).toBeVisible();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('a line without an address keeps its words alone', () => {
    show(<RestartLine computer={computer} target={null}>Too old for voice.</RestartLine>);
    expect(screen.getByText('Too old for voice.')).toBeVisible();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('a line in two halves: the state and the button; pressed, how far it is stands where the state was, never beside the button', async () => {
    show(<><div data-testid="state"><RestartLine {...at} only="words">Update needed</RestartLine></div><div data-testid="actions"><RestartLine {...at} only="button" /></div></>);
    expect(screen.getByTestId('state')).toHaveTextContent(/^Update needed$/);
    expect(screen.getByTestId('actions')).toHaveTextContent(/^Restart atlas$/);
    await press('Restart atlas');
    await confirm();
    expect(await screen.findByText('Restarting. This opens by itself as soon as atlas is ready.')).toBeVisible();
    expect(screen.getByTestId('state')).toHaveTextContent(/^Restarting\. This opens by itself as soon as atlas is ready\.$/);
    expect(screen.getByTestId('actions')).not.toHaveTextContent(/This opens by itself/);
    await vi.waitFor(() => expect(sent).toEqual(['restart']));
  });
  it('a control that cannot be used: a press opens why, with the restart and its question', async () => {
    show(<RestartReason {...at} label="Talk" reason="Too old for voice." />);
    await press('Talk');
    const why = await screen.findByRole('dialog', { name: 'Talk' });
    expect(within(why).getByText('Too old for voice. A restart brings the latest version.')).toBeVisible();
    await userEvent.click(within(why).getByRole('button', { name: 'Restart atlas' }));
    expect(await screen.findByRole('alertdialog', { name: 'Restart atlas?' })).toBeVisible();
    expect(sent).toEqual([]);
    await confirm();
    await vi.waitFor(() => expect(sent).toEqual(['restart']));
  });
});

describe('the ends', () => {
  it('still too old: the server is what is old, there is no second restart, and nothing goes on by itself', async () => {
    const onReady = vi.fn();
    show(frame(onReady));
    await press('Restart atlas');
    await confirm();
    agent = 'down';
    await asks(RESTART_DOWN);
    agent = 'old';
    await asks(4);
    await later(5_000);
    expect(screen.getByText('atlas is up to date with its server, and the server needs an update. Contact support.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Restart atlas' })).toBeNull();
    expect(onReady).not.toHaveBeenCalled();
  });
  it('words about something that is over (a launch that failed): past after the restart, and the server is not blamed', async () => {
    show(<RestartLine computer={computer} target={target} saidAt={Date.now()}>It did not open</RestartLine>);
    expect(screen.getByText('It did not open. A restart brings the latest version.')).toBeVisible();
    await press('Restart atlas');
    await confirm();
    // Nothing opens by itself after it: the person tries again.
    expect(await screen.findByText('Try again once atlas is ready.')).toBeVisible();
    agent = 'down';
    await asks(RESTART_DOWN);
    agent = 'new';
    await asks();
    await later(15_000);
    expect(screen.getByText('It did not open. atlas has restarted since then. Try again.')).toBeVisible();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('the server says no: the words say who can, with "Check again"', async () => {
    answer = () => answers.refused(403, 'FORBIDDEN');
    show(frame());
    await press('Restart atlas');
    await confirm();
    expect(await screen.findByText("This sign-in can't restart atlas. Its owner can.")).toBeVisible();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeVisible();
  });
  it('no right to restart: says who can, and there is no button', async () => {
    vi.useRealTimers();
    await boot([fixtureSession({ kind: 'token', caps: ['computers.read'] })]);
    show(frame());
    expect(await screen.findByText("This sign-in can't restart atlas. Its owner can.")).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Restart atlas' })).toBeNull();
  });
  it('a stopped computer: Start is enough, without a question', async () => {
    show(frame(), 'stopped');
    await press('Start atlas');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await screen.findByText('Starting atlas')).toBeVisible();
    await vi.waitFor(() => expect(sent).toEqual(['start']));
  });
});

// Measured by eye at 390 px: happy-dom lays nothing out. Pinned here: which button takes the look; what the look does is TextButton's
// (controls/Link.test.tsx).
describe('under a finger, at the end of a sentence', () => {
  const at = () => screen.getByRole('button', { name: 'Restart atlas' });
  it('keeps its touch height without making its line taller; alone in a list\'s actions it is as tall as it is', () => {
    const { unmount } = show(<RestartLine computer={computer} target={target}>Too old.</RestartLine>);
    expect(at()).toHaveClass('sentence');
    unmount();
    show(<RestartLine only="button" computer={computer} target={target} />);
    expect(at()).not.toHaveClass('sentence');
  });
});
