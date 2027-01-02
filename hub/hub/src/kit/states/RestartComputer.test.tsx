// "This computer is too old for this": the question before anything is sent, how it goes, and every honest end.
import { act, cleanup, render, screen, userEvent, within } from '@app/testing';
import { api, computerStatsRoute, projectStatsRoute, useNewVersions, useKnownVersion, knownVersion, queryClient, capture, answers, beginRestart, bootFixtureCore, computerLifecycleRoute, fixtureSession, followRestart, reply, resetRestarts, restartView, RESTART_ASK_MS, RESTART_DOWN, RESTART_LOOK_MS, versionRoute, type FixtureAnswer, type FixtureRule, type Target } from '@core';
import { useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { NewVersionLine, RestartFrame, RestartLine, RestartReason, useRestartComputer } from './RestartComputer';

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

function Version() {
  const fact = useKnownVersion(ID);
  return fact ? <NewVersionLine computer={computer} target={target} fact={fact} /> : null;
}

/** A Restart that is for no new version, as in the row of a computer that failed. */
function Mend() {
  return <p>{useRestartComputer({ computer, target, look: 'text' }).action}</p>;
}

it('a Restart that is for no new version goes out, also when an earlier visit knew of one that is installed by now', async () => {
  const programs = (ready: boolean) => answers.ok({ data: { hoody_programs: { running_version: ready ? '20261224-101112' : '20261228-124500', available_version: '20261228-124500', update_ready: ready } } });
  await boot([reply(computerStatsRoute, () => programs(true))]);
  await api(computerStatsRoute, { params: { id: ID } });
  await bootFixtureCore({ keepStorage: true, rules: [reply(computerStatsRoute, () => programs(false)), ...rules()] });
  expect(knownVersion(ID)).toBeUndefined();
  show(<Mend />);
  await press('Restart atlas');
  await confirm();
  await vi.waitFor(() => expect(sent).toEqual(['restart']));
});

describe('the version line', () => {
  const programs = { running_version: '20261224-101112', available_version: '20261228-124500', update_ready: true };
  const read = () => api(computerStatsRoute, { params: { id: ID } });

  it('after 31 minutes a failed recheck still permits exactly one confirmed restart', async () => {
    let reads = 0;
    await boot([reply(computerStatsRoute, () => ++reads === 1 ? answers.ok({ data: { hoody_programs: programs } }) : answers.refused(500, 'SERVER_ERROR'))]);
    await read();
    show(<Version />);
    // Side by side, so not the look for the end of a sentence: under a finger its margins pull a button over its neighbours.
    for (const name of ['Restart atlas', 'Later']) expect(screen.getByRole('button', { name })).not.toHaveClass('sentence');
    vi.setSystemTime(Date.now() + 31 * 60_000);
    await press('Restart atlas');
    expect(await screen.findByRole('alertdialog')).toBeVisible();
    expect(reads).toBe(2);
    expect(sent).toEqual([]);
    await confirm();
    expect(await screen.findByText('Restarting atlas')).toBeVisible();
    expect(screen.queryByText(/This opens by itself/)).toBeNull();
    await vi.waitFor(() => expect(sent).toEqual(['restart']));
  });

  it('closes the open question without sending when fresh stats say atlas is current', async () => {
    let ready = true;
    await boot([reply(computerStatsRoute, () => answers.ok({ data: { hoody_programs: { ...programs, update_ready: ready } } }))]);
    await read();
    show(<Version />);
    await press('Restart atlas');
    expect(await screen.findByRole('alertdialog')).toBeVisible();
    ready = false;
    await act(async () => { await read(); });
    await vi.waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.queryByText('New version ready.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Restart atlas' })).toBeNull();
    expect(sent).toEqual([]);
  });

  it('keeps an older line’s own words and restart action when no update is waiting', async () => {
    await boot([reply(computerStatsRoute, answers.ok({ data: { hoody_programs: { ...programs, update_ready: false } } }))]);
    await read();
    show(<RestartLine computer={computer} target={target}>Too old for voice.</RestartLine>);
    expect(screen.getByText('Too old for voice.')).toBeVisible();
    expect(screen.queryByText(/brings the latest version/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Restart atlas' })).toBeVisible();
  });

  function PutAway() {
    const fact = useKnownVersion(ID);
    const [asked, setAsked] = useState(0);
    return <><button type="button" onClick={() => setAsked((n) => n + 1)}>menu row</button>{fact && <NewVersionLine band asked={asked} computer={computer} target={target} fact={{ ...fact, later: true }} />}</>;
  }
  const putAway = async () => {
    await boot([reply(computerStatsRoute, answers.ok({ data: { hoody_programs: programs } }))]);
    await read();
    show(<PutAway />);
    expect(screen.queryByText(/to update it/)).toBeNull();
    await press('menu row');
    await confirm();
  };

  it('put away, asked from the menu, and the computer does not answer: the band says that it waits, and takes the press back', async () => {
    agent = 'down';
    await putAway();
    expect(await screen.findByRole('group', { name: 'Waiting for atlas' })).toHaveTextContent('It restarts as soon as it answers.');
    // No end glyph on Cancel: its label comes in a variable here, which the scan in Button.glyph.css.test.ts cannot read.
    expect(screen.getByRole('button', { name: 'Cancel' }).querySelector('[data-glyph-mark]')).toBeNull();
    await press('Cancel');
    expect(screen.queryByRole('group', { name: 'Waiting for atlas' })).toBeNull();
    agent = 'old';
    await asks(3);
    expect(sent).toEqual([]);
  });

  it('put away, asked from the menu, and refused: the band says so with the way on, and the row asks again after it', async () => {
    answer = () => answers.refused(409, 'CONFLICT');
    await putAway();
    expect(await screen.findByRole('group', { name: 'atlas was not restarted' })).toHaveTextContent('Nothing changed.');
    expect(screen.queryByRole('button', { name: 'Later' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Check again' }).querySelector('[data-glyph-mark]')).not.toBeNull();
    await press('Check again');
    await vi.waitFor(() => expect(screen.queryByRole('group', { name: 'atlas was not restarted' })).toBeNull());
    await asks(2);
    await press('menu row');
    expect(await screen.findByRole('alertdialog')).toBeVisible();
  });

  it('put away and only remembered, nothing was sent: Try again still asks the computer first, and one that is up to date is not restarted', async () => {
    await boot([reply(computerStatsRoute, answers.ok({ data: { hoody_programs: programs } }))]);
    await read();
    let delayMs = 60 * 60_000, reads = 0;
    await bootFixtureCore({ keepStorage: true, rules: [reply(computerStatsRoute, () => { reads++; return { ...answers.ok({ data: { hoody_programs: { ...programs, update_ready: false } } }), delayMs }; }), ...rules()] });
    const fact = { id: ID, at: Date.now(), started: null, programs: { running: programs.running_version, newest: programs.available_version, ready: true }, later: true, kept: true } as const;
    function Remembered() {
      const [asked, setAsked] = useState(0);
      return <><button type="button" onClick={() => setAsked((n) => n + 1)}>menu row</button><NewVersionLine band asked={asked} computer={computer} target={target} fact={fact} /></>;
    }
    show(<Remembered />);
    await press('menu row');
    await confirm();
    await later(11_000);
    expect(sent).toEqual([]);
    // The first read hangs still: the press asks anew.
    delayMs = 100;
    const before = reads;
    await press('Try again');
    await later(1_000);
    await vi.waitFor(() => expect(knownVersion(ID)?.programs?.ready).toBe(false));
    expect(reads).toBe(before + 1);
    expect(restartView(ID)).toMatchObject({ at: 'ready', current: true });
    expect(sent).toEqual([]);
  });

  it('only remembered, while the read of its whole project hangs: the press asks the computer itself at once', async () => {
    await boot([reply(computerStatsRoute, answers.ok({ data: { hoody_programs: programs } }))]);
    await read();
    let projects = 0, reads = 0;
    await bootFixtureCore({ keepStorage: true, rules: [
      reply(projectStatsRoute, () => { projects++; return { ...answers.ok({ data: { stats: [] } }), delayMs: 60 * 60_000 }; }),
      reply(computerStatsRoute, () => { reads++; return { ...answers.ok({ data: { hoody_programs: programs } }), delayMs: 100 }; }),
      ...rules(),
    ] });
    const rows = [{ id: ID, project_id: target.project.id, status: 'running' }];
    function Listed() {
      const fact = useNewVersions(rows, 'ready').get(ID);
      return fact ? <NewVersionLine computer={computer} target={target} fact={fact} /> : null;
    }
    show(<Listed />);
    await later(2_000);
    expect(projects).toBe(1);
    await press('Restart atlas');
    await confirm();
    // Long before the press would stop waiting for a read.
    await later(1_000);
    expect(reads).toBe(1);
    await vi.waitFor(() => expect(sent).toEqual(['restart']));
  });

  it('shows no words or actions for stats from an older API', async () => {
    await boot([reply(computerStatsRoute, answers.ok({ data: { started_at: '2024-12-24T10:12:00Z' } }))]);
    await read();
    show(<Version />);
    expect(screen.queryByText('New version ready.')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('the question', () => {
  it('a line without its own words keeps the original explanation when no fact is known', async () => {
    expect(knownVersion(ID)).toBeUndefined();
    show(<RestartLine computer={computer} target={target} />);
    expect(screen.getByText('A restart brings the latest version.')).toBeVisible();
    await press('Restart atlas');
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Restarting brings the latest version.');
    expect(sent).toEqual([]);
  });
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
    expect(within(await screen.findByRole('alertdialog')).getByText('This stops work in progress: Chief.')).toBeVisible();
  });
});

describe('while it goes on', () => {
  it.each(['old', 'new', 'silent', 'closed', 'cancelled'])('the frame waits before sending and the agent is %s', async (result) => {
    agent = 'down';
    const ready = vi.fn();
    const owner = show(frame(ready));
    await press('Restart atlas');
    await confirm();
    expect(await screen.findByText("The computer isn't answering right now. The restart goes out as soon as it answers.")).toBeVisible();
    expect(screen.getByText('Waiting for atlas')).toBeVisible();
    expect(screen.queryByText(/Restarting/)).toBeNull();
    expect(sent).toEqual([]);
    if (result === 'cancelled') {
      await press('Cancel');
      expect(screen.getByRole('button', { name: 'Restart atlas' })).toBeVisible();
      agent = 'old';
      await asks(3);
      expect(sent).toEqual([]);
      return;
    }
    if (result === 'closed') {
      show(<Line />);
      owner.unmount();
      agent = 'old';
      await asks(3);
      expect(screen.getByRole('button', { name: 'Restart atlas' })).toBeVisible();
      expect(sent).toEqual([]);
      return;
    }
    if (result === 'silent') {
      await later(120_000);
      expect(screen.getByText('Nothing was sent.')).toBeVisible();
      expect(screen.queryByText(/hasn't come back/)).toBeNull();
      expect(sent).toEqual([]);
      await press('Try again');
    } else {
      agent = result === 'new' ? 'new' : 'old';
      await asks();
    }
    if (result === 'new') {
      await later(5_000);
      expect(ready).toHaveBeenCalledTimes(1);
      expect(screen.queryByText(/Restarting/)).toBeNull();
      expect(sent).toEqual([]);
    } else {
      await vi.waitFor(() => expect(sent).toEqual(['restart']));
      expect(screen.getByText('Restarting atlas')).toBeVisible();
      expect(ready).not.toHaveBeenCalled();
    }
  });

  it('a busy computer is watched without calling it silent or promising a send', async () => {
    answer = () => answers.refused(409, 'COMPUTER_OPERATION_IN_PROGRESS');
    show(frame());
    await press('Restart atlas');
    await confirm();
    expect(await screen.findByRole('button', { name: /Waiting/ })).toBeVisible();
    expect(screen.queryByText(/isn't answering|goes out/)).toBeNull();
    // The word stands under the page's own title and on the button, not in place of the title.
    expect(screen.getByText('Too old for the Feed.')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Another change to atlas is still in progress.');
    await asks(4);
    expect(sent).toEqual(['restart']);
  });

  it('somebody restarted it while the press waited for the lock between the tabs: it says so, sends nothing, and the place opens', async () => {
    let started = Date.now() - 3_600_000;
    await boot([reply(computerStatsRoute, () => answers.ok({ data: { started_at: new Date(started).toISOString(), started_at_exact: true, hoody_programs: null } }))]);
    const real = navigator.locks;
    let free: () => void = () => undefined;
    const gate = new Promise<void>((r) => { free = r; });
    const request = (...a: unknown[]): Promise<unknown> => gate.then(() => (real.request as unknown as (...x: unknown[]) => Promise<unknown>).apply(real, a));
    Object.defineProperty(navigator, 'locks', { configurable: true, writable: true, value: { request } });
    try {
      const onReady = vi.fn();
      show(<Line onReady={onReady} />);
      await press('Restart atlas');
      await confirm();
      await later(30_000);
      expect(sent).toEqual([]);
      started = Date.now() - 10_000;
      free();
      expect(await screen.findByText(/atlas has already restarted\./, {}, { timeout: 5_000 })).toBeVisible();
      agent = 'new';
      await asks(2);
      await vi.waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
      expect(sent).toEqual([]);
    } finally { free(); Object.defineProperty(navigator, 'locks', { configurable: true, writable: true, value: real }); }
  });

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

// The real thing is another browser: nothing tells this page of it.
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
  describe('started here, and stopped again within ten minutes', () => {
    const BLAME = 'atlas is up to date with its server, and the server needs an update. Contact support.';
    const at = (lifecycle: 'running' | 'stopped' | 'starting') => (
      <ShellDataProvider value={{ realms: [], realmId: 'r1', computers: [{ id: ID, name: 'atlas', running: lifecycle === 'running', lifecycle }] }}>{frame()}</ShellDataProvider>
    );
    /** The start goes through, the computer is up, and the list says so. */
    const started = async (comes: 'old' | 'new') => {
      const { rerender } = render(at('stopped'));
      await press('Start atlas');
      agent = 'down';
      await asks(RESTART_DOWN);
      agent = comes;
      await asks(4);
      rerender(at('running'));
      await later(15_000);
      expect(sent).toEqual(['start']);
      return rerender;
    };

    it('it can be started again, and the second start is really sent', async () => {
      const rerender = await started('new');
      rerender(at('stopped'));
      expect(screen.queryByText(BLAME)).toBeNull();
      await press('Start atlas');
      expect(await screen.findByText('Starting atlas')).toBeVisible();
      await vi.waitFor(() => expect(sent).toEqual(['start', 'start']));
      await asks(4);
      rerender(at('running'));
      await later(15_000);
      expect(screen.queryByRole('button', { name: 'Start atlas' })).toBeNull();
    });
    it('up and still too old: the server is named, with no other start or restart; stopped, it can be started', async () => {
      const rerender = await started('old');
      expect(screen.getByText(BLAME)).toBeVisible();
      expect(screen.queryByRole('button', { name: /^(?:Start|Restart) atlas$/ })).toBeNull();
      rerender(at('stopped'));
      expect(screen.queryByText(BLAME)).toBeNull();
      expect(screen.getByRole('button', { name: 'Start atlas' })).toBeVisible();
      rerender(at('running'));
      expect(screen.getByText(BLAME)).toBeVisible();
    });
    it('somebody else starts it then: it is starting, the server is not blamed, and nothing is sent', async () => {
      const rerender = await started('old');
      rerender(at('stopped'));
      await later(100);
      rerender(at('starting'));
      expect(await screen.findByText('Starting atlas')).toBeVisible();
      expect(screen.queryByText(BLAME)).toBeNull();
      expect(sent).toEqual(['start']);
    });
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
    // The last step, while its place opens: still a start.
    agent = 'down';
    await asks(RESTART_DOWN);
    agent = 'new';
    await asks();
    expect(screen.getByRole('button', { name: /Checking/ })).toBeVisible();
    expect(screen.getByText('Starting atlas')).toBeVisible();
    expect(screen.queryByText('Restarting atlas')).toBeNull();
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

it('the question combines only named active work on this computer and caps the list at three', async () => {
  const { account, realm, gen } = capture();
  const put = (page: string, key: string, data: unknown, computerId = ID) => {
    queryClient.setQueryData(['hub', account, realm, gen, 'src', page, key, null, [target.project.id, computerId], null], data);
  };
  put('bots', 'computerBots', { items: [
    { id: 'a', realm, name: 'Chief', turn_running: true },
    { id: 'b', realm, name: 'Idle', turn_running: false },
    { id: 'c', realm, name: 'Elsewhere', turn_running: true, owned_elsewhere: true },
  ] });
  put('ai', 'chats.sessions', { sessions: [
    ...['Notes', 'Draft', 'Outline', 'Budget'].map((name) => ({ id: name, realm, name, state: 'running' })),
    { id: 'z', realm, name: 'Closed', state: 'closed' },
  ] });
  put('ai', 'chats.sessions', { sessions: [{ id: 'x', realm, name: 'Other', state: 'running' }] }, '3'.repeat(24));
  show(<Line />);
  await press('Restart atlas');
  const question = await screen.findByRole('alertdialog');
  for (const name of ['Chief', 'Notes', 'Draft', 'and 2 more']) expect(question).toHaveTextContent(name);
  expect(question).not.toHaveTextContent(/Idle|Elsewhere|Closed|Other|Outline|Budget/);
  expect(sent).toEqual([]);
});
