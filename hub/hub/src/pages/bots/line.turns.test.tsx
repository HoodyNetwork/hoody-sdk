// Vitest: the real Bot pane over reads the test holds and answers (the view, the thread, the open tasks) and a live reply it
// writes: a running turn has exactly one Stop whatever the line says; a reply that ends is not "Working…" again on an old view,
// whether the view named its turn before or after its first words; the first new words after a lost connection are said as being
// written at once; a task asked for is never called missing on an answer whose read was sent before the ask; the tasks are not
// read a second time for the thread's first page, nor for a Bot made again under the same address; and a failed read of the
// Bot is a notice on every tab, over the page as last read.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import { capture, chooseComputer } from '@core';
import grok from '@kit/pickers/Grok.strings.en.json';
import { provideConversations,type ConversationProvider, type ConversationSource, type ConvBlock, type ConvSnapshot } from '@kit';
import { registerTargets, TASKS_SENT, type BotView, type Delegate, type LogPage } from './data';
import page from './page';
import stop from './parts/BotStop.strings.en.json';
import S from './strings.en.json';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const at = (more = '') => `/bots?sel=${encodeURIComponent(CHIEF)}${more}`;

type Key = 'view' | 'log' | 'delegates' | 'delegatesClosedCount' | 'delegatesFinished';
/** What each read answers with (over the fixture's own), whether its answers are held, whether it fails, and its reads so far. */
const W = vi.hoisted(() => ({
  patch: {} as Record<string, ((base: never) => unknown) | undefined>,
  hold: new Set<string>(),
  fail: new Set<string>(),
  kind: 'server' as 'server' | 'forbidden' | 'not_found',
  /** What the proxy in front of the computer adds to a failure, when it answers in the computer's place. */
  proxy: null as { status: number; code: string; computer: string } | null,
  reads: {} as Record<string, number>,
  waiting: [] as { key: string; go: () => void }[],
}));

vi.mock('@app/fixtures', async (orig) => {
  const fx = await orig<typeof Fixtures>();
  const { useQuery } = await import('@tanstack/react-query');
  const mine = new Set(['view', 'log', 'delegates', 'delegatesClosedCount', 'delegatesFinished']);
  // What a read answers is what was true when it was sent.
  const read = async (key: string, base: unknown) => {
    W.reads[key] = (W.reads[key] ?? 0) + 1;
    const fails = W.fail.has(key);
    const answer = W.patch[key] ? W.patch[key]!(base as never) : base;
    if (W.hold.has(key)) await new Promise<void>((go) => { W.waiting.push({ key, go }); });
    if (fails) throw Object.assign(new fx.FixtureError(W.kind), W.kind === 'server' ? W.proxy ?? {} : { status: W.kind === 'forbidden' ? 403 : 404 });
    return answer;
  };
  return {
    ...fx,
    fixtureSource: (pageId: string) => {
      const real = fx.fixtureSource(pageId);
      return {
        ...real,
        useQuery: <T,>(key: string) => {
          const base = real.useQuery<T>(key);
          const on = pageId === 'bots' && mine.has(key);
          const q = useQuery({ queryKey: ['t', pageId, key], enabled: on && base.data !== undefined, staleTime: Infinity, retry: false, queryFn: () => read(key, base.data) });
          return (on ? q : base) as typeof base;
        },
      };
    },
  };
});

const view = (o: Partial<BotView>) => { W.patch.view = (b: Record<string, BotView>) => ({ ...b, [CHIEF]: { ...b[CHIEF], sessionId: 's1', ...o } }); };
const tasks = (list: Delegate[]) => { W.patch.delegates = (b: Record<string, Delegate[]>) => ({ ...b, [CHIEF]: list, [TASKS_SENT]: Date.now() }); };
const task = (sessionId: string, title: string): Delegate => ({ sessionId, title, state: 'working', computerId: 'c-atlas', model: 'm', waitingOn: null, startedAt: '2026-11-14T10:00:00Z' });
const RUNS: Partial<BotView> = { turnRunning: true, turnId: 'turn-1', queued: 0, tasksOpen: 0, tasksBusy: 0 };
const QUIET: Partial<BotView> = { ...RUNS, turnRunning: false, turnId: null };

type Page = Awaited<ReturnType<typeof renderPage>>;
/** Reads one query again, as its poll does; a held one is left out. */
const poll = async (r: Page, key: Key) => {
  const held = W.hold.has(key);
  await act(async () => {
    const p = r.queryClient.refetchQueries({ queryKey: ['t', 'bots', key] });
    if (!held) await p;
    await Promise.resolve();
  });
};
/** Answers the oldest held read of `key`. */
const answer = async (key: Key) => {
  const i = W.waiting.findIndex((w) => w.key === key);
  expect(i, `a held ${key} read`).toBeGreaterThanOrEqual(0);
  const [w] = W.waiting.splice(i, 1);
  await act(async () => { w!.go(); await new Promise((ok) => setTimeout(ok, 0)); });
};
const out = (key: Key) => W.waiting.filter((w) => w.key === key).length;
const tick = (ms: number) => act(async () => { await new Promise((ok) => setTimeout(ok, ms)); });

const said = () => document.querySelector('[data-activity-line] [role="status"]')?.textContent ?? null;
const stops = () => screen.queryAllByRole('button', { name: (n) => n === 'Stop Chief' || n === S['bot.stop'] });
const lineStop = () => stops().filter((b) => b.closest('[data-activity-line]')).length;
/** Exactly one Stop, on the line. */
const oneOnLine = () => { expect(stops()).toHaveLength(1); expect(lineStop()).toBe(1); };
const setOnline = (on: boolean) => act(() => {
  Object.defineProperty(navigator, 'onLine', { value: on, configurable: true });
  window.dispatchEvent(new Event(on ? 'online' : 'offline'));
});

/** The Bot's live conversation: `write` its reply so far, `end` it. */
let chat: { set: (b: ConvBlock[]) => void }[] = [];
const block = (text: string, key: string, streaming: boolean): ConvBlock => ({ k: 'reply', key, text, streaming, final: !streaming, cost: null, at: null });
const write = (text: string, key = 'r1') => act(() => { for (const c of chat) c.set([block(text, key, true)]); });
const end = (text: string, key = 'r1') => act(() => { for (const c of chat) c.set([block(text, key, false)]); });
const provider: ConversationProvider = {
  open(_a, ref) {
    let snap = { facts: {}, title: null, blocks: [], gates: [] } as unknown as ConvSnapshot;
    const subs = new Set<() => void>();
    const source = { kind: 'session', ref, snapshot: () => snap, subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; }, watch: vi.fn(), can: () => ({ ok: false, reason: 'read_only' }) } as unknown as ConversationSource;
    chat.push({ set: (blocks) => { snap = { ...snap, blocks }; for (const f of [...subs]) f(); } });
    return { source, release: vi.fn() };
  },
};

beforeAll(async () => { await import('./view'); }, 180_000);
beforeEach(() => {
  W.patch = {};
  W.hold.clear();
  W.fail.clear();
  W.kind = 'server';
  W.proxy = null;
  W.reads = {};
  W.waiting = [];
  chat = [];
  tasks([]);
  W.patch.delegatesClosedCount = () => ({ [CHIEF]: 0 });
  W.patch.delegatesFinished = () => ({ [CHIEF]: { rows: [], total: 0 } });
  registerTargets([{ id: 'c-atlas', project_id: 'p1', server_name: 'sg-1' }]);
  provideConversations(provider);
});
afterEach(() => {
  cleanup();
  setOnline(true);
  provideConversations(null);
  registerTargets([]);
});

const open = async (path = at()) => {
  const r = await renderPage(page, { state: 'workingNoTasks', path });
  await screen.findByRole('tab', { name: S['tab.activity'] });
  return r;
};

const goTo = (r: Page, path: string) => act(async () => { r.router.history.push(path); await r.router.load(); });

describe('a running turn has exactly one Stop', () => {
  it('from the moment the view names it, before the line says "Working…", and none once it is over', async () => {
    view(QUIET);
    const r = await open();
    await waitFor(() => expect(said()).toBe(''));
    expect(stops()).toHaveLength(0);
    view(RUNS);
    // What the line said, and the Stops there were, at every change of the page.
    const seen: string[] = [];
    const watch = new MutationObserver(() => { seen.push(`${said()}|${stops().length}|${lineStop()}`); });
    watch.observe(document.body, { childList: true, subtree: true, characterData: true });
    await poll(r, 'view');
    await waitFor(() => expect(said()).toBe(S['line.working']));
    oneOnLine();
    watch.disconnect();
    const first = seen.findIndex((x) => x !== '|0|0');
    expect(seen[first], 'Stop is there before the words').toBe('|1|1');
    for (const x of seen.slice(first)) expect(x.endsWith('|1|1'), x).toBe(true);
    view(QUIET);
    await poll(r, 'view');
    await waitFor(() => expect(stops()).toHaveLength(0));
  });

  it('on the header off the Messages tab and while the Bot cannot be read', async () => {
    view(RUNS);
    const r = await open(at('&tab=work'));
    await waitFor(() => expect(stops()).toHaveLength(1));
    expect(lineStop()).toBe(0);
    await goTo(r, at());
    await waitFor(() => expect(said()).toBe(S['line.working']));
    oneOnLine();
    W.fail.add('view');
    await poll(r, 'view');
    await waitFor(() => expect(said()).toBe(S['line.unreachableWork']));
    expect(stops()).toHaveLength(1);
    expect(lineStop()).toBe(0);
  });
});

describe('a reply that ends, on a view read before it did', () => {
  /** Ends the reply with the next view held: nothing is said, Stop stays; the view then says the turn goes on, or not. */
  const endHeld = async () => {
    W.hold.add('view');
    end('All done');
    await waitFor(() => expect(said()).toBe(''));
    oneOnLine();
    // Well past the wait and the hold of the line's words: still not "Working…" on the old view.
    await tick(900);
    expect(said()).toBe('');
    oneOnLine();
  };

  it('the turn named before its first words: not "Working…" again; the turn goes on: said once the view says so', async () => {
    view(RUNS);
    await open();
    await waitFor(() => expect(chat.length).toBeGreaterThan(0));
    write('All');
    await waitFor(() => expect(said()).toBe(S['line.writing']));
    await endHeld();
    W.hold.clear();
    await answer('view');
    await waitFor(() => expect(said()).toBe(S['line.working']));
    oneOnLine();
  });

  it('the turn named only while it is being written: the same', async () => {
    view(QUIET);
    const r = await open();
    await waitFor(() => expect(chat.length).toBeGreaterThan(0));
    write('All');
    await waitFor(() => expect(said()).toBe(S['line.writing']));
    view(RUNS);
    await poll(r, 'view');
    await waitFor(oneOnLine);
    await endHeld();
  });
});

/** The thread with one newer row of the Bot's (its reply's own). */
const replyRow = () => {
  W.patch.log = (b: Record<string, LogPage>) => {
    const p = b[CHIEF]!;
    const last = p.rows.reduce((m, x) => (x.seq > m.seq ? x : m));
    return { ...b, [CHIEF]: { ...p, rows: [...p.rows, { ...last, kind: 'bot' as const, text: 'All done', seq: last.seq + 1 }] } };
  };
};

describe('the end of a reply reads the Bot again', () => {
  it.each(['the session first', 'its row first'] as const)('%s', async (first) => {
    view(RUNS);
    const r = await open();
    await waitFor(() => expect(chat.length).toBeGreaterThan(0));
    write('All');
    await waitFor(() => expect(said()).toBe(S['line.writing']));
    const read = W.reads.view!;
    replyRow();
    if (first === 'the session first') end('All done');
    else await poll(r, 'log');
    await waitFor(() => expect(W.reads.view).toBe(read + 1));
    if (first === 'the session first') await poll(r, 'log');
    else end('All done');
    await tick(50);
    // A row does not say whose it is: the session's own word, coming after it, asks once more.
    expect(W.reads.view).toBe(first === 'the session first' ? read + 1 : read + 2);
  });
});

describe('words, then a tool', () => {
  it('while the tool runs the Bot works (with its Stop), it does not write; a turn that ends there says nothing', async () => {
    view(RUNS);
    const r = await open();
    await waitFor(() => expect(chat.length).toBeGreaterThan(0));
    write('Let me check the logs.');
    await waitFor(() => expect(said()).toBe(S['line.writing']));
    // The session opens a new, empty part for what comes after the tool: no reply block is left in what it holds.
    act(() => { for (const c of chat) c.set([]); });
    await waitFor(() => expect(said()).toBe(S['line.working']));
    oneOnLine();
    expect(screen.getByText('Let me check the logs.')).toBeInTheDocument();
    view(QUIET);
    await poll(r, 'view');
    await waitFor(() => expect(said()).toBe(''));
    expect(stops()).toHaveLength(0);
  });
});

describe('the connection lost while a reply is written', () => {
  it('back, the cut reply is not said as written; its first new words are, at once', async () => {
    view(RUNS);
    await open();
    await waitFor(() => expect(chat.length).toBeGreaterThan(0));
    write('Half of');
    await waitFor(() => expect(said()).toBe(S['line.writing']));
    setOnline(false);
    await waitFor(() => expect(said()).toBe(S['line.offlineWork']));
    await tick(20);
    view(QUIET);
    setOnline(true);
    await waitFor(() => expect(said()).toBe(''));
    await tick(900);
    expect(said()).toBe('');
    write('Half of the answer');
    await waitFor(() => expect(said()).toBe(S['line.writing']));
  });
});

describe('the open tasks', () => {
  it('a task asked for while an earlier read is out: its answer without the task is no proof; the next read opens it', async () => {
    view(QUIET);
    const r = await open(at('&tab=work'));
    await waitFor(() => expect(W.reads.delegates).toBe(1));
    // The poll's read is out, sent before the task was made; the finished reads have settled.
    W.hold.add('delegates');
    await poll(r, 'delegates');
    expect(out('delegates')).toBe(1);
    await tick(5);
    tasks([task('s-new', 'Read deploy log')]);
    await goTo(r, at('&tab=work&wsel=s-new'));
    await screen.findByRole('dialog', { name: S['task.view.title'] });
    await tick(20);
    await answer('delegates');
    expect(screen.queryByText(S['task.view.missing'])).toBeNull();
    await waitFor(() => expect(out('delegates')).toBe(1));
    expect(screen.queryByText(S['task.view.missing'])).toBeNull();
    W.hold.clear();
    await answer('delegates');
    expect(await screen.findByRole('dialog', { name: 'Read deploy log' })).toBeInTheDocument();
  });

  it("are read once on opening, also when the thread's first page comes later; a new row reads them again", async () => {
    view({ ...QUIET, tasksOpen: 1 });
    tasks([task('s-1', 'Read deploy log')]);
    W.hold.add('log');
    const r = await open();
    await waitFor(() => expect(W.reads.delegates).toBe(1));
    W.hold.clear();
    await answer('log');
    await tick(50);
    expect(W.reads.delegates).toBe(1);
    W.patch.log = (b: Record<string, LogPage>) => {
      const p = b[CHIEF]!;
      const last = p.rows.reduce((m, x) => (x.seq > m.seq ? x : m));
      return { ...b, [CHIEF]: { ...p, rows: [...p.rows, { ...last, seq: last.seq + 1 }] } };
    };
    await poll(r, 'log');
    await waitFor(() => expect(W.reads.delegates).toBe(2));
  });

  it.each([1, 9000])('of a Bot made again under the same address are not asked for on the last one\'s news (its first row %d)', async (seq) => {
    view({ ...QUIET, uid: 'u-1', tasksOpen: 0 });
    const r = await open();
    await waitFor(() => expect(W.reads.delegates).toBe(1));
    // The new Bot's own first read is its query's (keyed by its identity; one query here, so none is counted).
    view({ ...QUIET, uid: 'u-2', tasksOpen: 2 });
    await poll(r, 'view');
    await tick(50);
    expect(W.reads.delegates).toBe(1);
    // Its own thread, shorter or longer than the last one's, is no news either.
    const own = (seq: number) => { W.patch.log = (b: Record<string, LogPage>) => ({ ...b, [CHIEF]: { ...b[CHIEF]!, rows: [{ ...b[CHIEF]!.rows[0]!, seq }] } }); };
    own(seq);
    await poll(r, 'log');
    await tick(50);
    expect(W.reads.delegates).toBe(1);
    // Its own change does ask.
    view({ ...QUIET, uid: 'u-2', tasksOpen: 3 });
    await poll(r, 'view');
    await waitFor(() => expect(W.reads.delegates).toBe(2));
    // And so does its own next row.
    own(seq + 1);
    await poll(r, 'log');
    await waitFor(() => expect(W.reads.delegates).toBe(3));
  });

  it("of a Bot made again whose first page ends at the last one's very row: its next row asks for them", async () => {
    view({ ...QUIET, uid: 'u-1', tasksOpen: 0 });
    const own = (seq: number) => { W.patch.log = (b: Record<string, LogPage>) => ({ ...b, [CHIEF]: { ...b[CHIEF]!, rows: [{ ...b[CHIEF]!.rows[0]!, seq }] } }); };
    own(3);
    const r = await open();
    await waitFor(() => expect(W.reads.delegates).toBe(1));
    view({ ...QUIET, uid: 'u-2', tasksOpen: 2 });
    await poll(r, 'view');
    await tick(20);
    await poll(r, 'log');
    await tick(50);
    expect(W.reads.delegates).toBe(1);
    own(4);
    await poll(r, 'log');
    await waitFor(() => expect(W.reads.delegates).toBe(2));
  });
});

/** The notice that the Bot could not be refreshed (the message box says the same sentence as Send's reason). */
const staleNotice = () => screen.queryAllByText(S['bot.stale']).map((e) => e.closest<HTMLElement>('[role="alert"]')).find((e) => e !== null) ?? null;

describe('its run was refused by xAI', () => {
  it('on another computer than the one the Hub shows, Sign in shows the Bot\'s first and then leads to the sign-in', async () => {
    act(() => { chooseComputer({ id: 'c-birch', project_id: 'p1' }); });
    const r = await renderPage(page, { state: 'chatGrokOut', path: at() });
    await userEvent.click(await screen.findByRole('button', { name: grok['do.sign'] }));
    expect(capture().target?.container).toEqual({ id: 'c-atlas', server_name: 'sg-1' });
    expect(r.router.state.location.href).toContain('connect=xai');
  });
  it('its words stand once, and the message can go again after the sign-in', async () => {
    await renderPage(page, { state: 'chatGrokOut', path: at() });
    expect(await screen.findByRole('button', { name: stop.again })).toBeInTheDocument();
    expect(screen.getAllByText(grok['no.signed_out'])).toHaveLength(1);
  });
  it('the choice between plan and key could not be read: choosing again comes first, never a sign-in, and the message can go again', async () => {
    const r = await renderPage(page, { state: 'chatGrokChoice', path: at() });
    expect(await screen.findByText(grok['no.choice_unreadable'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: grok['do.sign'] })).toBeNull();
    expect(screen.getByRole('button', { name: stop.again })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: grok['do.choose'] }));
    expect(r.router.state.location.href).toContain('connect=xai');
  });
  it('used up: the page of xAI and another model, and no Try again, which would be refused the same', async () => {
    await renderPage(page, { state: 'chatGrokUsed', path: at() });
    expect(await screen.findByRole('link', { name: new RegExp(grok['do.usage']) })).toHaveAttribute('href', 'https://grok.com/?_s=usage');
    expect(screen.getByRole('button', { name: grok['do.model'] })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: stop.again })).toBeNull();
  });
});

describe('its model can\'t be used any more', () => {
  it('the chat says so once and where to choose another one, and no Try again, which would end the same', async () => {
    await renderPage(page, { state: 'chatModelGone', path: at() });
    expect(await screen.findAllByText(S['log.cause.model'])).toHaveLength(1);
    expect(screen.queryByText(S['log.stopped'])).toBeNull();
    expect(screen.queryByText(stop['failed.title'])).toBeNull();
    expect(screen.queryByRole('button', { name: stop.again })).toBeNull();
  });
});

describe('the Bot cannot be read', () => {
  it.each(['forbidden', 'not_found', 'server'] as const)('words typed in the chat box stay (%s) and a notice says the refresh failed; a refused read is never "Can\'t reach"', async (kind) => {
    view(QUIET);
    const r = await open();
    await waitFor(() => expect(said()).toBe(''));
    const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: S['say.label'] });
    fireEvent.change(box(), { target: { value: 'Please check the orders' } });
    W.kind = kind;
    W.fail.add('view');
    await poll(r, 'view');
    // No answer at all is said at the message box; a refusal has the notice, with its own reason.
    if (kind === 'server') {
      const note = await screen.findByText(stop['away.title'].replace('{{computer}}', 'atlas'));
      expect(within(note.closest<HTMLElement>('[role="status"]')!).getByRole('button', { name: stop.again })).toBeEnabled();
      expect(staleNotice(), 'said once').toBeNull();
    } else await waitFor(() => expect(staleNotice()).not.toBeNull());
    expect(screen.queryByText(S['bot.loadError'])).toBeNull();
    // Send waits and says why; offline, which would cause it, is said first.
    const send = () => screen.getByRole('button', { name: S['say.send'] });
    expect(send()).toHaveAttribute('aria-disabled', 'true');
    expect(send()).toHaveAccessibleDescription(S['bot.stale']);
    try {
      setOnline(false);
      await waitFor(() => expect(send()).toHaveAccessibleDescription(S['say.whyOffline']));
    } finally {
      setOnline(true);
    }
    await waitFor(() => expect(send()).toHaveAccessibleDescription(S['bot.stale']));
    await waitFor(() => expect(said()).toBe(kind === 'server' ? S['line.unreachable'] : ''));
    if (kind !== 'server') {
      expect(screen.queryByText(S['line.unreachable'])).toBeNull();
      // The refusal itself is under the notice's Details.
      await userEvent.click(within(staleNotice()!).getByRole('button', { name: 'Details' }));
      const facts = await screen.findByRole('dialog', { name: 'Error details' });
      expect(within(facts).getByText('Status', { selector: 'dt' }).nextElementSibling).toHaveTextContent(kind === 'forbidden' ? '403' : '404');
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Error details' })).toBeNull());
    }
    expect(box().value).toBe('Please check the orders');
    W.fail.clear();
    await poll(r, 'view');
    await waitFor(() => expect(screen.queryAllByText(S['bot.stale'])).toHaveLength(0));
    await waitFor(() => expect(screen.queryByText(stop['away.title'].replace('{{computer}}', 'atlas'))).toBeNull());
    await waitFor(() => expect(said()).toBe(''));
    expect(box().value).toBe('Please check the orders');
    expect(send()).not.toHaveAttribute('aria-disabled', 'true');
  });

  // The line at the message box gives the same reason, without the advice: on a phone the notice is out of view there, and a longer
  // line is cut. A computer that is stopped or paused runs nothing, so the line never says that work may still run on it.
  it.each([
    ['stopped', QUIET],
    ['stopped while the Bot worked', RUNS],
  ] as const)('a computer that was %s while the page is open: the message box says so and starts it, the line too, until the Bot answers', async (_what, bot) => {
    view(bot);
    const r = await open();
    W.proxy = { status: 503, code: 'COMPUTER_STOPPED', computer: 'a1b2c3d4e5f60718293a4b5c' };
    W.fail.add('view');
    await poll(r, 'view');
    await waitFor(() => expect(said()).toBe(S['line.stopped']));
    const words = stop['off.title'].replace('{{computer}}', 'atlas');
    const note = screen.getByText(words).closest<HTMLElement>('[role="status"]')!;
    expect(within(note).getByRole('button', { name: stop['off.start'].replace('{{computer}}', 'atlas') })).toBeEnabled();
    expect(within(note).getByText(stop['off.text'])).toBeInTheDocument();
    expect(staleNotice(), 'said once').toBeNull();
    W.fail.clear();
    await poll(r, 'view');
    await waitFor(() => expect(screen.queryByText(words)).toBeNull());
    await waitFor(() => expect(said()).not.toBe(S['line.stopped']));
  });

  it.each([
    ['paused', 'COMPUTER_PAUSED', S['line.paused'], 'This computer is paused. Resume it, then try again.', QUIET],
  ] as const)('a computer that was %s while the page is open: the notice and the line say so, until the Bot answers', async (_what, code, line, words, bot) => {
    view(bot);
    const r = await open();
    W.proxy = { status: 503, code, computer: 'a1b2c3d4e5f60718293a4b5c' };
    W.fail.add('view');
    await poll(r, 'view');
    await waitFor(() => expect(said()).toBe(line));
    const notice = screen.getAllByRole('alert').find((e) => e.textContent?.includes(words))!;
    expect(within(notice).getByRole('link', { name: 'Open in Computers' })).toHaveAttribute('href', expect.stringContaining('/computers?sel='));
    expect(within(notice).getByRole('button', { name: S['action.tryAgain'] })).toBeVisible();
    expect(within(notice).queryByText(S['bot.stale'])).toBeNull();
    W.fail.clear();
    await poll(r, 'view');
    await waitFor(() => expect(document.body.textContent).not.toContain(words));
    await waitFor(() => expect(said()).not.toBe(line));
  });

  // One slow or missing answer says nothing certain about the computer: the page is as last read, and that is what it says.
  it.each([[504, 'BACKEND_TIMEOUT'], [502, 'BACKEND_UNREACHABLE'], [502, 'BACKEND_GATEWAY_ERROR']] as const)('one read that got no answer (%i %s): the notice says only that what is shown may be out of date', async (status, code) => {
    view(QUIET);
    const r = await open();
    W.proxy = { status, code, computer: 'a1b2c3d4e5f60718293a4b5c' };
    W.fail.add('view');
    await poll(r, 'view');
    await waitFor(() => expect(staleNotice()).not.toBeNull());
    expect(within(staleNotice()!).getByRole('button', { name: S['action.tryAgain'] })).toBeVisible();
    W.fail.clear();
    await poll(r, 'view');
    await waitFor(() => expect(staleNotice()).toBeNull());
  });

  it('a computer that does not answer in time: the line keeps its own words, work that may still run included', async () => {
    view(RUNS);
    const r = await open();
    W.proxy = { status: 504, code: 'BACKEND_TIMEOUT', computer: 'a1b2c3d4e5f60718293a4b5c' };
    W.fail.add('view');
    await poll(r, 'view');
    await waitFor(() => expect(said()).toBe(S['line.unreachableWork']));
  });

  it('a Bot never read, refused: the error page', async () => {
    W.kind = 'not_found';
    W.fail.add('view');
    await renderPage(page, { state: 'workingNoTasks', path: at() });
    expect(await screen.findByText(S['bot.loadError'])).toBeInTheDocument();
    expect(document.querySelector('[data-activity-line]')).toBeNull();
  });

  it('off the Messages tab a notice says so over what was read, until a read answers', async () => {
    view(QUIET);
    const r = await open(at('&tab=work'));
    await waitFor(() => expect(W.reads.view).toBe(1));
    expect(screen.queryByText(S['bot.stale'])).toBeNull();
    W.fail.add('view');
    await poll(r, 'view');
    expect(await screen.findByText(S['bot.stale'])).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: S['tab.activity'] })).toBeInTheDocument();
    W.fail.clear();
    await poll(r, 'view');
    await waitFor(() => expect(screen.queryByText(S['bot.stale'])).toBeNull());
  });
});
