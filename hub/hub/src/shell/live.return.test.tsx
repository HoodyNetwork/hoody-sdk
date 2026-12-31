// Back in the tab, the top bar follows a computer that was stopped or started elsewhere, on a page that calls no computer
// (returnWatch.ts, mounted by LiveShellData), end to end over core's reads. A page that calls one: live.standing.test.tsx.
import '@app/fixtures'; // the shell reads the chats of the computer that runs (waitingChats.ts)
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answers, bootFixtureCore, chooseComputer, computersPage, queryClient, reply, type FixtureAnswer } from '@core';
import { containersRoute, FIXTURE_REALM } from '@core/shell';
import { installWebLocks } from '@core/test/web-locks';
import { useShellData } from './context';
import { LiveShellData } from './live';
import { LAYER_LOOK_MS, RETURN_READ_MS } from './returnWatch';

const C1 = 'ce0000000000000000000001';
const row = (status: string) => ({ id: C1, name: 'atlas', status, project_id: 'f00000000000000000000001', server_name: 'node-1', realm_ids: [FIXTURE_REALM] });

let listed: string | null = 'running';
/** What the list answers instead, while it fails. */
let refuse: FixtureAnswer | null = null;
/** Holds the list's answer back until it is called. */
let hold: Promise<void> | null = null;
let reads = 0;
let seen: DocumentVisibilityState = 'visible';

async function wait(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 1_000) {
    await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(1_000, left)); });
    for (let i = 0; i < 10; i++) await act(async () => { await Promise.resolve(); });
  }
}
function turn(to: DocumentVisibilityState): void { seen = to; act(() => { document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); }); }
/** Away for `ms`, then back. */
async function away(ms: number): Promise<void> { turn('hidden'); await wait(ms); turn('visible'); await wait(1_000); }

/** What the top bar says of the computer, and whether it knows the list at all. */
function Bar() {
  const shell = useShellData();
  return <p data-testid="bar">{shell.computersRead ?? shell.computers.find((c) => c.id === C1)?.lifecycle ?? 'none'}</p>;
}
/** A page that shows the same list, as Home does: a band while the last read of it failed. */
let bands: string[] = [];
function Listing() {
  const q = computersPage.use(undefined);
  const band = q.isError ? 'old data' : q.data ? 'fine' : 'loading';
  if (bands.at(-1) !== band) bands.push(band);
  return <p data-testid="band">{band}</p>;
}
const bar = () => screen.getByTestId('bar').textContent;
async function open(page = <h1>Billing</h1>): Promise<void> {
  render(<QueryClientProvider client={queryClient}><LiveShellData><Bar /><main id="hub-main">{page}</main></LiveShellData></QueryClientProvider>);
  await wait(1_000);
  expect(reads).toBe(1);
}

describe('back in the tab, on a page that calls no computer', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'], shouldAdvanceTime: true });
    installWebLocks();
    localStorage.clear();
    listed = 'running';
    refuse = null;
    hold = null;
    reads = 0;
    seen = 'visible';
    bands = [];
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => seen);
    bootFixtureCore({
      realm: FIXTURE_REALM,
      rules: [
        reply(containersRoute, async () => {
          reads += 1;
          const answer = refuse ?? answers.ok({ data: { computers: listed === null ? [] : [row(listed)] } });
          if (hold) await hold;
          return answer;
        }),
      ],
    });
    chooseComputer(row('running'));
    queryClient.clear();
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

  it('stopped elsewhere, then started: each return says so with one read; a hidden tab and one that stays open ask nothing', async () => {
    await open();
    expect(bar()).toBe('running');
    turn('hidden');
    listed = 'stopped';
    await wait(RETURN_READ_MS * 3);
    expect(reads).toBe(1);
    expect(bar()).toBe('running');
    turn('visible');
    await wait(1_000);
    expect(reads).toBe(2);
    expect(bar()).toBe('stopped');
    listed = 'running';
    await wait(RETURN_READ_MS * 3);
    expect(reads).toBe(2);
    await away(5_000);
    expect(reads).toBe(3);
    expect(bar()).toBe('running');
  });

  it('at most once a minute, however often the person comes and goes', async () => {
    await open();
    await wait(RETURN_READ_MS);
    for (let i = 0; i < 10; i++) await away(4_000);
    expect(reads).toBe(2);
    await wait(RETURN_READ_MS);
    await away(4_000);
    expect(reads).toBe(3);
  });

  it('a page that had the list read within the minute is not doubled', async () => {
    await open();
    await wait(RETURN_READ_MS * 2);
    await act(async () => { await computersPage.fetch(undefined); });
    expect(reads).toBe(2);
    await away(RETURN_READ_MS - 10_000);
    expect(reads).toBe(2);
  });

  it('a read that is out already stays the only one', async () => {
    await open();
    await wait(RETURN_READ_MS * 2);
    let go = (): void => undefined;
    hold = new Promise((r) => { go = r; });
    listed = 'stopped';
    act(() => { void computersPage.fetch(undefined); });
    await away(4_000);
    expect(reads).toBe(2);
    go();
    await wait(1_000);
    expect(reads).toBe(2);
    expect(bar()).toBe('stopped');
  });

  it.each(['dialog', 'menu'])('an open %s holds the read back until it closes', async (role) => {
    await open(<div role={role} aria-label="Extend"><input aria-label="Months" /></div>);
    listed = 'stopped';
    await away(RETURN_READ_MS * 2);
    await wait(RETURN_READ_MS);
    expect(reads).toBe(1);
    expect(bar()).toBe('running');
    act(() => { document.querySelector(`[role="${role}"]`)!.removeAttribute('role'); });
    await wait(LAYER_LOOK_MS + 1_000);
    expect(reads).toBe(2);
    expect(bar()).toBe('stopped');
  });

  it('gone again before the dialog closed: nothing is asked in the hidden tab', async () => {
    await open(<div role="dialog" aria-label="Extend"><input aria-label="Months" /></div>);
    await away(RETURN_READ_MS * 2);
    turn('hidden');
    act(() => { document.querySelector('[role="dialog"]')!.removeAttribute('role'); });
    await wait(RETURN_READ_MS);
    expect(reads).toBe(1);
  });

  it.each<[string, FixtureAnswer]>([
    ['a refusal', answers.refused(500, 'internal')],
    ['a lost answer', answers.lost(0)],
    ['a body with no list', answers.ok({ data: {} })],
  ])('a read that fails (%s) changes nothing: not the bar, not a page that shows the same list; the next return asks again', async (_what, how) => {
    await open(<Listing />);
    expect(screen.getByTestId('band').textContent).toBe('fine');
    refuse = how;
    listed = 'stopped';
    await away(RETURN_READ_MS * 2);
    expect(reads).toBe(2);
    await wait(5_000);
    expect(bar()).toBe('running');
    expect(bands).toEqual(['loading', 'fine']);
    // The failed one counts too: not at once again.
    await away(5_000);
    expect(reads).toBe(2);
    refuse = null;
    await away(RETURN_READ_MS);
    expect(reads).toBe(3);
    expect(bar()).toBe('stopped');
  });

  it('no computer at all: a failed read never makes "none" unknown', async () => {
    listed = null;
    await open();
    expect(bar()).toBe('none');
    refuse = answers.refused(500, 'internal');
    await away(RETURN_READ_MS * 2);
    expect(reads).toBe(2);
    expect(bar()).toBe('none');
  });

  // Not this watch: the Bots count asks for a list it never knew as soon as the tab shows (core/bots.ts), once.
  it('a list that never answered is asked for once on return', async () => {
    refuse = answers.refused(500, 'internal');
    await open();
    expect(bar()).toBe('unknown');
    refuse = null;
    await away(RETURN_READ_MS * 2);
    expect(reads).toBe(2);
    expect(bar()).toBe('running');
  });
});
