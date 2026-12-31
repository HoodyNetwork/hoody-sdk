// The top bar follows a computer that is stopped or started from somewhere else (standingWatch.ts, mounted by LiveShellData),
// end to end over core's calls: a page calls the computer, its answer disagrees with the shell's list, the list is read again,
// and the API's word is what stands there.
import '@app/fixtures'; // the shell reads the chats of the computer that runs (waitingChats.ts)
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { agentHomeRoute, answers, api, bootFixtureCore, chooseComputer, queryClient, reply, type ComputerStanding, type FixtureAnswer } from '@core';
import { containersRoute, FIXTURE_REALM, FIXTURE_TARGET, snapshot, type ComputerWord } from '@core/shell';
import { installWebLocks } from '@core/test/web-locks';
import { useShellData } from './context';
import { LiveShellData } from './live';
import { AGAIN_MS, disagrees } from './standingWatch';

const C1 = 'ce0000000000000000000001';
const row = (status: string) => ({ id: C1, name: 'atlas', status, project_id: 'f00000000000000000000001', server_name: 'node-1', realm_ids: [FIXTURE_REALM] });
/** What the proxy in front of the computer answers in its place. */
const proxy = (code: string, status = 503): FixtureAnswer => ({ status, headers: { 'x-hoody-error-code': code }, body: { error: 'Not available.', errorCode: code } });
const home = answers.ok({ home: '/home/user' });

let listed = 'running';
let answer: FixtureAnswer = home;
let reads = 0;
let calls = 0;
let seen: DocumentVisibilityState = 'visible';

async function wait(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 1_000) {
    await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(1_000, left)); });
    for (let i = 0; i < 10; i++) await act(async () => { await Promise.resolve(); });
  }
}
const send = () => api(agentHomeRoute, { target: snapshot().target ?? FIXTURE_TARGET, realm: snapshot().realm }).then(null, () => undefined);
/** One call of a page to the computer. */
async function call(): Promise<void> {
  const before = calls;
  await act(async () => { await send(); });
  expect(calls).toBeGreaterThan(before);
}
/** A page that calls it every 5 s, for `ms`. */
async function polling(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 5_000) { await call(); await wait(5_000); }
}
function Bar() {
  return <p data-testid="bar">{useShellData().computers.find((c) => c.id === C1)?.lifecycle}</p>;
}
const bar = () => screen.getByTestId('bar').textContent;
async function open(page = <textarea aria-label="Message" />): Promise<void> {
  render(<QueryClientProvider client={queryClient}><LiveShellData><Bar /><main id="hub-main">{page}</main></LiveShellData></QueryClientProvider>);
  await wait(1_000);
  await call();
  expect(bar()).toBe('running');
  expect(reads).toBe(1);
}

describe('the top bar and a computer stopped or started from somewhere else', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'], shouldAdvanceTime: true });
    installWebLocks();
    localStorage.clear();
    listed = 'running';
    answer = home;
    reads = 0;
    calls = 0;
    seen = 'visible';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => seen);
    bootFixtureCore({
      realm: FIXTURE_REALM,
      rules: [
        reply(containersRoute, () => { reads += 1; return answers.ok({ data: { computers: [row(listed)] } }); }),
        reply(agentHomeRoute, () => { calls += 1; return answer; }),
      ],
    });
    chooseComputer(row('running'));
    queryClient.clear();
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

  it('stopped: the bar says so 2 s after the first call that is told, with one read, and asks no more', async () => {
    await open();
    // As in the message field of a Bot: a text that is not sent yet holds nothing back.
    const field = screen.getByLabelText<HTMLTextAreaElement>('Message');
    act(() => { field.focus(); field.value = 'What is a good day to plant tulips?'; });
    listed = 'stopped';
    answer = proxy('COMPUTER_STOPPED');
    await call();
    await wait(2_000);
    expect(bar()).toBe('stopped');
    expect(reads).toBe(2);
    // One read for the change, not one for each answer: 60 more refusals in five minutes, no further read.
    const before = calls;
    await polling(300_000);
    expect(calls - before).toBe(60);
    expect(reads).toBe(2);
  });

  it('started again: its first answer has the bar say "running" within 10 s', async () => {
    await open();
    listed = 'stopped';
    answer = proxy('COMPUTER_STOPPED');
    await call();
    await wait(2_000);
    expect(bar()).toBe('stopped');
    listed = 'running';
    answer = home;
    await polling(10_000);
    expect(bar()).toBe('running');
    // One read for the stop, one for the start, none for the answers after it.
    expect(reads - 1).toBe(2);
    await polling(300_000);
    expect(reads - 1).toBe(2);
  });

  it('the API says "running" all the time: the bar never says "stopped", and the list is read more and more rarely', async () => {
    await open();
    answer = proxy('COMPUTER_STOPPED');
    const minutes = async (n: number) => {
      for (let i = 0; i < n * 12; i++) {
        await call();
        expect(bar()).toBe('running');
        await wait(5_000);
      }
    };
    // 60 refusals in five minutes are four reads: after 1 s, then 10 s, 30 s and 60 s after the one before.
    await minutes(5);
    expect(reads - 1).toBe(4);
    // From there one in five minutes.
    await minutes(5);
    expect(reads - 1).toBe(AGAIN_MS.length + 1);
  });

  it('calls that get through between the refusals do not shorten the pauses while the list says the same', async () => {
    await open();
    for (let i = 0; i < 24; i++) {
      answer = i % 2 ? home : proxy('COMPUTER_STOPPED');
      await call();
      await wait(5_000);
    }
    // Two minutes: at once, then after 10 s, 30 s and 60 s at the earliest.
    expect(bar()).toBe('running');
    expect(reads - 1).toBeLessThanOrEqual(4);
  });

  it.each<[string, FixtureAnswer]>([
    ['a program that gives no answer', proxy('BACKEND_UNREACHABLE', 502)],
    ['a slow one', proxy('BACKEND_TIMEOUT', 504)],
    ['its access rules', proxy('ACCESS_DENIED', 403)],
    ['its own error', answers.refused(500, 'internal')],
    ['a lost connection', answers.lost(0)],
  ])('%s is no word about the computer: nothing is read', async (_what, a) => {
    await open();
    listed = 'stopped';
    answer = a;
    await polling(60_000);
    expect(reads).toBe(1);
    expect(bar()).toBe('running');
  });

  it('ten calls told at once are one read', async () => {
    await open();
    listed = 'stopped';
    answer = proxy('COMPUTER_STOPPED');
    await act(async () => { await Promise.all(Array.from({ length: 10 }, () => send())); });
    expect(calls).toBe(11);
    await wait(3_000);
    expect(reads).toBe(2);
    expect(bar()).toBe('stopped');
  });

  it('a list that answered by itself meanwhile is not read a second time', async () => {
    await open();
    answer = proxy('COMPUTER_STOPPED');
    await call();
    await wait(300);
    await act(async () => { await queryClient.refetchQueries(); });
    const then = reads;
    expect(then).toBeGreaterThan(1);
    await wait(5_000);
    expect(reads).toBe(then);
  });

  it('a page that has the list read by itself every 30 s is never doubled; when it stops, the watch follows within 65 s', async () => {
    await open();
    answer = proxy('COMPUTER_STOPPED');
    await call();
    let own = 0;
    for (let i = 0; i < 10; i++) {
      await act(async () => { await queryClient.refetchQueries(); });
      own += 1;
      await polling(30_000);
      expect(reads - 1).toBe(own);
    }
    await polling(35_000);
    expect(reads - 1).toBe(own + 1);
  });

  it('while a dialog is open the page is left alone; the next call after it counts', async () => {
    await open(<div role="dialog" aria-label="New schedule"><input aria-label="Name" /></div>);
    listed = 'stopped';
    answer = proxy('COMPUTER_STOPPED');
    await polling(20_000);
    expect(reads).toBe(1);
    act(() => { screen.getByRole('dialog').removeAttribute('role'); });
    await call();
    await wait(2_000);
    expect(bar()).toBe('stopped');
  });

  it('a hidden tab asks nothing', async () => {
    await open();
    seen = 'hidden';
    act(() => { document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); });
    listed = 'stopped';
    answer = proxy('COMPUTER_STOPPED');
    await polling(20_000);
    expect(reads).toBe(1);
  });

  it('which words disagree with which state', () => {
    const words: ComputerWord[] = ['answered', 'stopped', 'paused', 'starting', 'settingUp'];
    const against = (s: ComputerStanding) => words.filter((w) => disagrees(s, w));
    expect(against('running')).toEqual(['stopped', 'paused', 'starting', 'settingUp']);
    expect(against('stopped')).toEqual(['answered', 'starting', 'settingUp']);
    expect(against('paused')).toEqual(['answered', 'starting', 'settingUp']);
    for (const s of ['starting', 'failed', 'attention', 'gone', 'expired', 'reinstalled'] as const) expect(against(s)).toEqual([]);
  });
});
