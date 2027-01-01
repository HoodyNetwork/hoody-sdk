// A page that waits for a starting computer opens by itself (startingWatch.ts, mounted by LiveShellData), end to end over
// core's reads: when the shell asks, when it does not, what the page says, and what the person keeps.
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answers, bootFixtureCore, capture, chooseComputer, computersPage, dropComputer, LONG_MAKING_MS, queryClient, reply, resetRestarts, resetWhenRuns, startingPoll, versionRoute, whenRuns } from '@core';
import { personWaits } from '@core/answersTogether';
import { prefix } from '@core/query';
import { containersRoute, personActs, snapshot } from '@core/shell';
import { installWebLocks } from '@core/test/web-locks';
import '@app/fixtures'; // the shell reads the chats of the computer that runs (waitingChats.ts)
import { ComputerRequired } from './ComputerRequired';
import { useShellData } from './context';
import { LiveShellData } from './live';
import strings from './strings.en.json';

const C1 = 'ce0000000000000000000001';
const C2 = 'ce0000000000000000000002';
const row = (id: string, name: string, status: string) => ({ id, name, status, project_id: 'f00000000000000000000001', server_name: 'node-1' });
const FAST = startingPoll.ms;
const SLOW = startingPoll.slowMs;

let status = 'starting';
let gone = false;
let ended = false;
let laterPage = false;
/** The programs of the computer answer (GET /version). */
let agentUp = false;
let refuse: { status: number; retryAfter?: string } | null = null;
let reads = 0;
let seen: DocumentVisibilityState = 'visible';

async function wait(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 1_000) {
    await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(1_000, left)); });
    for (let i = 0; i < 10; i++) await act(async () => { await Promise.resolve(); });
  }
}
function turn(to: DocumentVisibilityState): void { seen = to; act(() => { document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); }); }

/** A page of one computer, as Programs and Logs are: the shell's row decides what it shows. */
function Page() {
  const shell = useShellData();
  const [note, setNote] = useState('');
  const c = shell.computers.find((x) => x.id === C1);
  if (!c) return <p>no such computer</p>;
  if (!c.running) {
    return (
      <ComputerRequired
        state="stopped"
        lifecycle={c.lifecycle}
        name={c.name}
        header={{ title: 'Programs' }}
        top={<input aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} />}
        action={<button type="button">Back</button>}
      />
    );
  }
  return <h1 data-hub-title="" tabIndex={-1}>The programs of {c.name}</h1>;
}
async function open(): Promise<void> {
  render(
    <QueryClientProvider client={queryClient}>
      <LiveShellData>
        <main id="hub-main" tabIndex={-1}><Page /></main>
        <input aria-label="Ask" defaultValue="outside the page" />
      </LiveShellData>
    </QueryClientProvider>,
  );
  await wait(1_000);
}
const opened = () => screen.queryByText('The programs of atlas') !== null;
const says = (key: keyof typeof strings) => screen.queryByText(strings[key].replace('{{name}}', 'atlas')) !== null;
const spoken = () => document.querySelector('[data-hub-started-say]')?.textContent;

describe('a page that waits for a starting computer', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'], shouldAdvanceTime: true });
    installWebLocks();
    localStorage.clear();
    resetWhenRuns();
    resetRestarts(); // a start followed in the test before
    status = 'starting';
    gone = false;
    ended = false;
    laterPage = false;
    agentUp = false;
    refuse = null;
    reads = 0;
    seen = 'visible';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => seen);
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => seen === 'hidden');
    bootFixtureCore({
      realm: 'all',
      rules: [reply(containersRoute, (q) => {
        reads += 1;
        if (laterPage) {
          const computers = q.query.page === '2' ? (gone ? [] : [row(C1, 'atlas', status)]) : [row(C2, 'dune', 'running')];
          return { status: 200, body: { data: { computers, pagination: { totalPages: 3 } } } };
        }
        if (refuse) return { status: refuse.status, body: { statusCode: refuse.status, error: 'X', message: 'no' }, ...(refuse.retryAfter ? { headers: { 'retry-after': refuse.retryAfter } } : {}) };
        return { status: 200, body: { data: { computers: [...(gone ? [] : [{ ...row(C1, 'atlas', ended ? 'stopped' : status), server_expired: ended }]), row(C2, 'dune', 'running')] } } };
      }), reply(versionRoute, answers.ok({ capabilities: [] }), { when: () => agentUp })],
    });
    // atlas is the one the top bar shows, as it is for the pages of one computer.
    chooseComputer(row(C1, 'atlas', 'starting'));
    queryClient.clear();
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

  it('starting, then running: it says it opens by itself, asks every few seconds, opens, says so once, and asks no more', async () => {
    await open();
    expect(says('cr.on.title')).toBe(true);
    expect(reads).toBe(1);
    await wait(FAST * 2);
    expect(reads).toBe(3);
    expect(opened()).toBe(false);
    expect(spoken()).toBe('');
    status = 'running';
    await wait(FAST + 1_000);
    expect(opened()).toBe(true);
    expect(spoken()).toBe('atlas is running.');
    const then = reads;
    // The sentence goes once it had its time: found later it may be untrue, and a second "atlas" would go unsaid.
    await wait(5_000);
    expect(spoken()).toBe('');
    await wait(SLOW * 2);
    expect(reads).toBe(then);
    expect(spoken()).toBe('');
  });

  it('the poll that brings "running" long after the press is waited for, one that still says "starting" is not', async () => {
    let on = 0;
    const now = performance.now.bind(performance);
    vi.spyOn(performance, 'now').mockImplementation(() => now() + on);
    await open();
    personActs();
    const waited: boolean[] = [];
    const off = queryClient.getQueryCache().subscribe((e) => {
      if (e.type === 'updated' && e.action.type === 'success' && String(e.query.queryKey[4]).endsWith('/computers')) waited.push(personWaits());
    });
    on = 20_000;
    await wait(FAST);
    expect(waited).toEqual([false]);
    status = 'running';
    await wait(FAST + 1_000);
    off();
    expect(opened()).toBe(true);
    expect(waited[1]).toBe(true);
  });

  it('being made: it says so, after a minute also why it takes so long, and opens by itself', async () => {
    status = 'creating';
    await open();
    expect(says('cr.making.title')).toBe(true);
    expect(says('cr.starting.bodyOpens')).toBe(true);
    await wait(LONG_MAKING_MS - 10_000);
    expect(says('cr.making.long')).toBe(false);
    await wait(12_000);
    expect(says('cr.making.title')).toBe(true);
    expect(says('cr.making.long')).toBe(true);
    status = 'running';
    await wait(FAST + 1_000);
    expect(opened()).toBe(true);
  });

  // The page that made it owes the word that it is ready (core when-runs.ts).
  it('a new computer is said to be ready only once it runs and a page\'s own list has been read again, and once only', async () => {
    const said: string[] = [];
    status = 'creating';
    // A page's own list, as Computers keeps one: its card changes with this read.
    const queryKey = [...prefix(snapshot()), 'src', 'computers', 'computers'];
    let answer = () => {};
    const Card = () => {
      useQuery({
        queryKey,
        queryFn: async () => { const now = status; if (now === 'running') await new Promise<void>((res) => { answer = res; }); return now; },
        staleTime: Infinity,
      });
      return null;
    };
    // What the page's list holds as the word is said: its card is drawn from it in the same moment.
    whenRuns(capture().account, C1, (c: { id: string; name?: string }) => { said.push(`${c.name} is ready, list ${String(queryClient.getQueryData(queryKey))}`); });
    render(<QueryClientProvider client={queryClient}><Card /></QueryClientProvider>);
    await open();
    await wait(FAST * 2);
    expect(said).toEqual([]);
    status = 'running';
    await wait(FAST + 1_000);
    expect(opened()).toBe(true);
    expect(said).toEqual([]);
    answer();
    await wait(1_000);
    expect(said).toEqual(['atlas is ready, list running']);
    // One word is enough: the sentence for a screen reader is left out.
    expect(spoken()).toBe('');
    await wait(SLOW * 2);
    expect(said).toHaveLength(1);
  });

  it('a page\'s list that does not answer holds "is ready" back for seconds only', async () => {
    const said: string[] = [];
    status = 'creating';
    const Card = () => {
      useQuery({ queryKey: [...prefix(snapshot()), 'src', 'computers', 'computers'], queryFn: () => (status === 'running' ? new Promise<string>(() => {}) : Promise.resolve(status)), staleTime: Infinity });
      return null;
    };
    whenRuns(capture().account, C1, () => { said.push('ready'); });
    render(<QueryClientProvider client={queryClient}><Card /></QueryClientProvider>);
    await open();
    status = 'running';
    await wait(FAST + 1_000);
    expect(said).toEqual([]);
    await wait(5_000);
    expect(said).toEqual(['ready']);
  });

  it.each([['failed', 'cr.failed.title'], ['stopped', 'cr.off.title'], ['deleted', 'cr.gone.title']] as const)('starting, then %s: the page shows that, and nothing is asked any more', async (to, title) => {
    await open();
    status = to;
    await wait(FAST + 1_000);
    expect(says(title)).toBe(true);
    expect(spoken()).toBe('');
    const then = reads;
    await wait(SLOW * 2);
    expect(reads).toBe(then);
  });

  it('starting, then its server\'s rental ended: the page shows that, and nothing is asked any more', async () => {
    await open();
    ended = true;
    await wait(FAST + 1_000);
    expect(says('cr.expired.title')).toBe(true);
    const then = reads;
    await wait(SLOW * 2);
    expect(reads).toBe(then);
  });

  it('starting, then stopped: the page says so at once, with its button, and promises no more to open by itself', async () => {
    await open();
    expect(says('cr.starting.bodyOpens')).toBe(true);
    status = 'stopped';
    await wait(FAST + 2_000);
    expect(says('cr.starting.bodyOpens')).toBe(false);
    expect(says('cr.on.title')).toBe(false);
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument();
    // Started once more elsewhere: it is followed again.
    status = 'starting';
    await act(async () => { await computersPage.readFresh(undefined); });
    await wait(1_000);
    expect(says('cr.starting.bodyOpens')).toBe(true);
  });

  it('starting, then no longer listed: nothing is asked any more', async () => {
    await open();
    gone = true;
    await wait(FAST + 1_000);
    expect(screen.queryByText('no such computer')).not.toBeNull();
    const then = reads;
    await wait(SLOW * 2);
    expect(reads).toBe(then);
    expect(spoken()).toBe('');
  });

  // The read page says nothing about it, not even that it was deleted: the list is not asked. The computer itself is (core/restart.ts).
  it('one kept from a later page of a long list: the list is not asked, and the page opens by itself once the computer answers', async () => {
    laterPage = true;
    // As after a reload: only remembered, and found again on page two.
    chooseComputer(row(C1, 'atlas', 'starting'), { auto: true });
    dropComputer();
    await open();
    expect(says('cr.on.title')).toBe(true);
    expect(says('cr.starting.bodyOpens')).toBe(true);
    expect(says('cr.starting.body')).toBe(false);
    const then = reads;
    gone = true;
    await wait(SLOW * 3);
    expect(reads).toBe(then);
    expect(opened()).toBe(false);
    gone = false;
    status = 'running';
    agentUp = true;
    await wait(10_000);
    expect(opened()).toBe(true);
  });

  it('no computer starting: the list is not read again', async () => {
    status = 'stopped';
    await open();
    await wait(SLOW * 2);
    expect(reads).toBe(1);
  });

  it('a hidden tab asks nothing; back in it, the check that came due goes out at once', async () => {
    await open();
    turn('hidden');
    await wait(SLOW * 3);
    expect(reads).toBe(1);
    status = 'running';
    turn('visible');
    await wait(1_000);
    expect(reads).toBe(2);
    expect(opened()).toBe(true);
  });

  it('hidden for longer than the checks last: back in it, a computer that runs by then still opens the page', async () => {
    await open();
    turn('hidden');
    await wait(startingPoll.untilMs + SLOW);
    expect(reads).toBe(1);
    status = 'running';
    turn('visible');
    await wait(2_000);
    expect(opened()).toBe(true);
  }, 60_000);

  it('a switch or a checkbox that has the focus is no typed text: the page still opens', async () => {
    await open();
    const box = document.createElement('input');
    box.type = 'checkbox';
    document.getElementById('hub-main')!.append(box);
    act(() => { box.focus(); });
    status = 'running';
    await wait(FAST + 1_000);
    expect(opened()).toBe(true);
  });

  it('a failed check leaves the page as it is, with no error, and is sent again later', async () => {
    await open();
    refuse = { status: 500 };
    await wait(FAST + 1_000);
    expect(reads).toBe(2);
    expect(says('cr.on.title')).toBe(true);
    expect(screen.queryByRole('alert')).toBeNull();
    await wait(SLOW - 10_000);
    expect(reads).toBe(2);
    refuse = null;
    status = 'running';
    await wait(15_000);
    expect(opened()).toBe(true);
  });

  // Not the watch: any page that opens while the list's last read has failed reads it for itself (core/query.ts, a mount sends
  // a failed read again), as Programs does for its "Use with your agent". Once, and the watch then waits from that answer.
  it('a page opened after a failed check reads the list once itself; the watch goes on waiting its minute', async () => {
    const Late = () => { computersPage.use(undefined); return null; };
    await open();
    refuse = { status: 500 };
    await wait(FAST + 1_000);
    expect(reads).toBe(2);
    render(<QueryClientProvider client={queryClient}><Late /></QueryClientProvider>);
    await wait(1_000);
    expect(reads).toBe(3);
    await wait(SLOW - 10_000);
    expect(reads).toBe(3);
    await wait(15_000);
    expect(reads).toBe(4);
  });

  it('"too many requests" names a time: nothing is asked before it', async () => {
    await open();
    refuse = { status: 429, retryAfter: '200' };
    await wait(FAST + 1_000);
    expect(reads).toBe(2);
    refuse = null;
    await wait(190_000);
    expect(reads).toBe(2);
    // Due 200 s after the refusal, and answered: the next one is FAST later again.
    await wait(11_000);
    expect(reads).toBe(3);
  });

  it('often at first, less often for some minutes, then once a minute, and after an hour no more: the page then asks to come back', async () => {
    await open();
    expect(says('cr.starting.bodyOpens')).toBe(true);
    await wait(FAST * startingPoll.max + 5_000);
    const often = reads;
    expect(often).toBeGreaterThan(startingPoll.max - 3);
    // A server that is set up first takes minutes: its computer is noticed within seconds then too.
    await wait(FAST * 3 * startingPoll.midMax + 15_000);
    const fast = reads;
    expect(fast - often).toBeGreaterThan(startingPoll.midMax - 3);
    expect(fast - often).toBeLessThanOrEqual(startingPoll.midMax + 1);
    await wait(SLOW * 5);
    expect(reads - fast).toBeLessThanOrEqual(6);
    await wait(startingPoll.untilMs);
    expect(says('cr.starting.bodyOpens')).toBe(false);
    expect(says('cr.starting.body')).toBe(true);
    const then = reads;
    await wait(SLOW * 5);
    expect(reads).toBe(then);
  }, 60_000);

  it('an answer somebody else asked for counts: the shell waits from it, never asks beside it', async () => {
    await open();
    await wait(FAST - 2_000);
    await act(async () => { await computersPage.readFresh(undefined); });
    expect(reads).toBe(2);
    await wait(FAST - 1_000);
    expect(reads).toBe(2);
    await wait(2_000);
    expect(reads).toBe(3);
  });

  it('nothing is asked under an open dialog or over typed text in the page; a field outside the page does not hold it', async () => {
    await open();
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.append(dialog);
    status = 'running';
    await wait(FAST * 3);
    expect(reads).toBe(1);
    dialog.remove();
    status = 'starting';
    await wait(FAST + 1_000);
    expect(reads).toBe(2);
    const note = screen.getByLabelText<HTMLInputElement>('Note');
    act(() => { note.focus(); });
    // An empty field holds nothing to lose.
    await wait(FAST + 1_000);
    expect(reads).toBe(3);
    act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(note, 'half a thought'); note.dispatchEvent(new Event('input', { bubbles: true })); });
    status = 'running';
    await wait(FAST * 3);
    expect(reads).toBe(3);
    expect(note.value).toBe('half a thought');
    act(() => { screen.getByLabelText('Ask').focus(); });
    await wait(FAST + 1_000);
    expect(opened()).toBe(true);
    expect(document.activeElement).toBe(screen.getByLabelText('Ask'));
  });

  it('a focus that stood on the waiting page moves to the title of the page that opened', async () => {
    await open();
    act(() => { screen.getByRole('button', { name: 'Back' }).focus(); });
    status = 'running';
    await wait(FAST + 1_000);
    expect(opened()).toBe(true);
    expect(document.activeElement?.id === 'hub-main' || document.activeElement?.textContent === 'The programs of atlas').toBe(true);
  });
});
