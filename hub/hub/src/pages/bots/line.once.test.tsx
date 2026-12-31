// Vitest: the Bot chat says once that the Bot works. It once stood there three times: "Working… Task: …", "1 task working"
// and "Sent. The Bot is working on it.". Here the real pane goes through every state (sending, waiting, working on a reply, a task
// beside a reply, a task alone, two tasks, approval, ended) and each place that says so is counted, at every change of the page,
// not only at the end: at most one, and exactly one while the Bot works. The header and the list on the left are another place,
// for every Bot, and are not counted. Then: the line and the button above the box that stands in for it are never both there; the
// message that waits says so itself; the line's time does not start again as a message becomes a turn; its Stop.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import { provideConversations, SR_ONLY, type ConversationProvider, type ConversationSource, type ConvBlock, type ConvSnapshot } from '@kit';
import { registerTargets, TASKS_SENT, type BotView, type Delegate, type LogPage, type LogRow } from './data';
import page from './page';
import { installSampleHears, tellSampleTail } from './ready/sampleSeam';
import S from './strings.en.json';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const at = `/bots?sel=${encodeURIComponent(CHIEF)}`;

type Key = 'view' | 'log' | 'delegates';
const W = vi.hoisted(() => ({
  patch: {} as Record<string, ((base: never) => unknown) | undefined>,
  /** Answers the message that was sent; null: the fixture answers at once. */
  say: null as Promise<unknown> | null,
}));

vi.mock('@app/fixtures', async (orig) => {
  const fx = await orig<typeof Fixtures>();
  const { useQuery } = await import('@tanstack/react-query');
  const mine = new Set(['view', 'log', 'delegates', 'delegatesClosedCount', 'delegatesFinished']);
  return {
    ...fx,
    fixtureSource: (pageId: string) => {
      const real = fx.fixtureSource(pageId);
      return {
        ...real,
        useQuery: <T,>(key: string) => {
          const base = real.useQuery<T>(key);
          const on = pageId === 'bots' && mine.has(key);
          const q = useQuery({ queryKey: ['t', pageId, key], enabled: on && base.data !== undefined, staleTime: Infinity, retry: false, queryFn: async () => (W.patch[key] ? W.patch[key]!(base.data as never) : base.data) });
          return (on ? q : base) as typeof base;
        },
        useMutation: <T, V = void>(key: string) => {
          const mu = real.useMutation<T, V>(key);
          if (pageId !== 'bots' || key !== 'say') return mu;
          const send = mu.mutateAsync as (v: unknown) => Promise<unknown>;
          return { ...mu, mutateAsync: async (v: unknown) => W.say ?? send(v) } as unknown as typeof mu;
        },
      };
    },
  };
});

const view = (o: Partial<BotView>) => { W.patch.view = (b: Record<string, BotView>) => ({ ...b, [CHIEF]: { ...b[CHIEF], sessionId: 's1', gate: null, ...o } }); };
const tasks = (list: Delegate[]) => { W.patch.delegates = (b: Record<string, Delegate[]>) => ({ ...b, [CHIEF]: list, [TASKS_SENT]: Date.now() }); };
const task = (sessionId: string, title: string, o: Partial<Delegate> = {}): Delegate => ({ sessionId, title, state: 'working', computerId: 'c-atlas', model: 'm', waitingOn: null, startedAt: new Date(Date.now() - 190_000).toISOString(), ...o });
const RUNS: Partial<BotView> = { turnRunning: true, turnId: 'turn-1', queued: 0, tasksOpen: 0, tasksBusy: 0 };
const QUIET: Partial<BotView> = { ...RUNS, turnRunning: false, turnId: null };
const SITE = 'Rework ModelWorldViews site';

type Page = Awaited<ReturnType<typeof renderPage>>;
const read = async (r: Page, ...keys: Key[]) => {
  for (const key of keys) await act(async () => { await r.queryClient.refetchQueries({ queryKey: ['t', 'bots', key] }); });
};
const tick = (ms: number) => act(async () => { await new Promise((ok) => setTimeout(ok, ms)); });

/** The Bot's live conversation: `write` its reply so far, `end` it. */
let chat: { set: (b: ConvBlock[]) => void }[] = [];
const say = (text: string, streaming: boolean) => act(() => {
  for (const c of chat) c.set([{ k: 'reply', key: 'r1', text, streaming, final: !streaming, cost: null, at: null }]);
});
const provider: ConversationProvider = {
  open(_a, ref) {
    let snap = { facts: {}, title: null, blocks: [], gates: [] } as unknown as ConvSnapshot;
    const subs = new Set<() => void>();
    const source = { kind: 'session', ref, snapshot: () => snap, subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; }, watch: vi.fn(), can: () => ({ ok: false, reason: 'read_only' }) } as unknown as ConversationSource;
    chat.push({ set: (blocks) => { snap = { ...snap, blocks }; for (const f of [...subs]) f(); } });
    return { source, release: vi.fn() };
  },
};

/** Words that say somebody works now: also that the Bot reads the message it has just taken. */
const WORKS = /\bworking\b|writing the reply|is replying|\bis reading it\b|\bactive tasks?\b/i;
/** Every place of the conversation that says the Bot works: its text nodes, not the messages' own words, nor what only a screen
 *  reader has (the same words again, once). */
function places(): string[] {
  const root = document.querySelector('[data-activity]');
  if (!root) return [];
  const out: string[] = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement as HTMLElement;
    if (!WORKS.test(n.textContent ?? '') || el.closest('ol, [data-details-panel], [aria-hidden="true"]')) continue;
    // reason: this browser has no layout; the kit's screen-reader-only class is what tells such a text apart
    if (el.closest(`.${SR_ONLY}`)) continue;
    out.push((n.textContent ?? '').trim());
  }
  return out;
}
/** The moving pictures of the conversation. */
const moving = () => document.querySelectorAll('[data-activity] [data-live-mark]').length;
const said = () => document.querySelector('[data-activity-line] [role="status"]')?.textContent ?? null;

/** Watches the page: the most places that said so at once, over every change since. */
let most = { n: 0, at: [] as string[] };
let watch: MutationObserver | null = null;
const note = () => { const p = places(); if (p.length > most.n) most = { n: p.length, at: p }; };

// The sample too: loading it (else with the first page) installs its own answering, which beforeEach then takes away.
beforeAll(async () => { await import('./view'); await import('./fixtures'); }, 180_000);
beforeEach(() => {
  W.patch = {};
  W.say = null;
  // Here the Bot writes only what a case says. The sample would answer each message sent by itself, seconds later and into the next case:
  // a second reply, and its end takes the line away while a case still says that the turn runs.
  installSampleHears(() => undefined);
  tellSampleTail(CHIEF, null);
  chat = [];
  tasks([]);
  W.patch.delegatesClosedCount = () => ({ [CHIEF]: 0 });
  W.patch.delegatesFinished = () => ({ [CHIEF]: { rows: [], total: 0 } });
  registerTargets([{ id: 'c-atlas', project_id: 'p1', server_name: 'sg-1' }]);
  provideConversations(provider);
  most = { n: 0, at: [] };
  watch = new MutationObserver(note);
  watch.observe(document.body, { childList: true, subtree: true, characterData: true });
});
afterEach(() => {
  watch?.disconnect();
  cleanup();
  provideConversations(null);
  registerTargets([]);
  vi.restoreAllMocks();
});

const open = async () => {
  const r = await renderPage(page, { state: 'workingNoTasks', path: at });
  await screen.findByRole('textbox', { name: S['say.label'] });
  return r;
};
const send = async (text: string) => {
  await userEvent.type(screen.getByRole('textbox', { name: S['say.label'] }), text);
  await userEvent.click(screen.getByRole('button', { name: S['say.send'] }));
};
/** After every row of the fixture. */
const NEWEST = 9001;
const addRows = (rows: LogRow[]) => { W.patch.log = (b: Record<string, LogPage>) => ({ ...b, [CHIEF]: { ...b[CHIEF], rows: [...(b[CHIEF]?.rows ?? []), ...rows] } as LogPage }); };
const row = (seq: number, kind: 'user' | 'bot', text: string): LogRow => ({ seq, kind, text, at: new Date().toISOString(), raw: null, sender: null }) as unknown as LogRow;
/** Exactly one place says it; at no moment did two. */
const once = (what: string) => {
  expect(places(), what).toHaveLength(1);
  expect(most.at.join(' | '), `${what}: at every moment`).toBe(most.at[0] ?? '');
};
const never = (what: string) => { expect(places(), what).toEqual([]); };

describe('the page says once that the Bot works', () => {
  it('sending: nothing while the message is on its way, then one line', async () => {
    view(QUIET);
    let answer: (v: unknown) => void = () => undefined;
    W.say = new Promise((r) => { answer = r; });
    const r = await open();
    await send('Deploy it');
    never('on its way');
    await act(async () => { answer({ outcome: 'done', data: { messageId: 'm1', state: 'posted', turnId: 'turn-1' } }); });
    await waitFor(() => expect(places().length).toBeGreaterThan(0));
    await tick(700);
    once('taken by the Bot');
    expect(places()[0]).toContain('is reading it');
    view(RUNS);
    await read(r, 'view');
    await tick(700);
    once('its turn runs');
    expect(moving()).toBe(1);
  }, 60_000);

  it('waiting: the message says that it waits, the line that the Bot works', async () => {
    view(RUNS);
    W.say = Promise.resolve({ outcome: 'done', data: { messageId: 'm1', state: 'queued', turnId: null } });
    const r = await open();
    await send('And then the docs');
    view({ ...RUNS, queued: 1 });
    await read(r, 'view');
    await waitFor(() => expect(places().length).toBeGreaterThan(0));
    await tick(700);
    once('a message waits');
    expect(screen.getAllByText(S['say.queued'])).toHaveLength(1);
  }, 60_000);

  it('working on a reply, then writing it, then the answer: one line, and none at the end', async () => {
    view(RUNS);
    const r = await open();
    await waitFor(() => expect(places().length).toBeGreaterThan(0));
    await tick(700);
    once('working on a reply');
    say('Here is the', true);
    await tick(1100);
    once('writing it');
    expect(moving()).toBe(1);
    say('Here is the answer.', false);
    view(QUIET);
    addRows([row(NEWEST, 'bot', 'Here is the answer.')]);
    await read(r, 'view', 'log');
    await tick(700);
    never('ended');
    expect(said()).toBe('');
    expect(moving()).toBe(0);
  }, 60_000);

  it('a task beside a reply', async () => {
    view({ ...RUNS, tasksOpen: 1, tasksBusy: 1 });
    tasks([task('s-a', SITE)]);
    await open();
    await tick(700);
    once('a task beside a reply');
    say('Here is the', true);
    await tick(1100);
    once('writing, a task beside it');
  }, 60_000);

  it('a task alone, then two, then none', async () => {
    view({ ...QUIET, tasksOpen: 1, tasksBusy: 1 });
    tasks([task('s-a', SITE)]);
    const r = await open();
    await tick(700);
    once('a task alone');
    expect(places()[0]).toContain('Working on');
    expect(said()).toContain(SITE);
    expect(moving()).toBe(1);
    view({ ...QUIET, tasksOpen: 2, tasksBusy: 2 });
    tasks([task('s-a', SITE), task('s-b', 'Check the deploy log')]);
    await read(r, 'view', 'delegates');
    await tick(1300);
    once('two tasks');
    expect(within(document.querySelector('[data-activity-line]') as HTMLElement).getByRole('button', { name: S['bg.trigger'].replace('{{summary}}', '2 tasks working') })).toHaveTextContent('2 tasks');
    view(QUIET);
    tasks([]);
    await read(r, 'view', 'delegates');
    await tick(700);
    never('ended');
    expect(moving()).toBe(0);
  }, 60_000);

  it('approval: nothing says it works, nothing moves; the question in sight says itself that the Bot waits, the line does not repeat it', async () => {
    await renderPage(page, { state: 'waitingApprove', path: at });
    await waitFor(() => expect(document.querySelector('[data-ask-gate]')).not.toBeNull());
    await waitFor(() => expect(said()).toBe(''));
    await tick(700);
    expect(places().length, places().join(' | ')).toBeLessThanOrEqual(1);
    expect(document.querySelectorAll('[data-activity] [data-line-time]')).toHaveLength(0);
    expect(moving()).toBe(0);
  }, 60_000);
});

/** Puts the line at `top` px, 32 px high, on a page whose chat box starts at 500 px (the test's browser has no layout). */
const lineAt = (top: () => number) => {
  const real = Element.prototype.getBoundingClientRect;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.hasAttribute('data-line-slot')) return new DOMRect(0, top(), 700, 32);
    if (this.hasAttribute('data-say-dock')) return new DOMRect(0, 500, 700, 100);
    return this.contains(document.querySelector('[data-line-slot]')) ? new DOMRect(0, 0, 700, 600) : real.call(this);
  });
};

describe('scrolled away from the line', () => {
  it('one button above the box says what it says and leads there; with the line in sight there is none', async () => {
    let top = 100;
    lineAt(() => top);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600);
    view({ ...QUIET, tasksOpen: 2, tasksBusy: 2 });
    tasks([task('s-a', SITE), task('s-b', 'Check the deploy log')]);
    await open();
    await tick(700);
    expect(document.querySelector('[data-jump-newest]')).toBeNull();
    // Only a person's own scroll leaves the end: until then the log follows it. A window of 600 px over 6000 px of messages.
    const chat = document.querySelector<HTMLElement>('[data-activity]')!;
    chat.style.overflowY = 'auto';
    Object.defineProperty(chat, 'scrollHeight', { configurable: true, get: () => 6000 });
    Object.defineProperty(chat, 'clientHeight', { configurable: true, get: () => 600 });
    act(() => { chat.scrollTop = 5400; chat.dispatchEvent(new Event('scroll')); });
    act(() => {
      chat.dispatchEvent(new WheelEvent('wheel', { deltaY: -4900, bubbles: true }));
      chat.scrollTop = 500;
      top = 5000;
      chat.dispatchEvent(new Event('scroll'));
    });
    const away = await screen.findByRole('button', { name: S['line.jump'].replace('{{line}}', `${S['line.working']} · 2 tasks`) });
    expect(away.closest('[data-jump-newest]')).not.toBeNull();
    expect(away.querySelectorAll('[data-live-mark]')).toHaveLength(1);
    // Pressed, the log goes to its end, where the line is.
    top = 100;
    await userEvent.click(away);
    await waitFor(() => expect(document.querySelector('[data-jump-newest]')).toBeNull());
    expect(said()).toBe(S['line.working']);
  }, 60_000);
});

describe('the line, in particular', () => {
  const time = () => document.querySelector('[data-activity-line] [data-line-time]')?.textContent ?? null;

  it("the time is the task's own, stands outside what a screen reader is told, and one Stop asks for that task", async () => {
    view({ ...QUIET, tasksOpen: 1, tasksBusy: 1 });
    tasks([task('s-a', SITE)]);
    await open();
    await waitFor(() => expect(time()).toMatch(/^3 m \d+ s$/));
    expect(document.querySelector('[data-activity-line] [role="status"] [data-line-time]')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: `Stop ${SITE}` }));
    const dlg = await screen.findByRole('alertdialog', {}, { timeout: 10_000 });
    expect(dlg).toHaveTextContent(S['work.stopTitle' as keyof typeof S] ?? /Stop this task/);
  }, 60_000);

  it('a message taken and the turn it starts are one run: the time goes on', async () => {
    view(QUIET);
    const r = await open();
    await send('Deploy it');
    await waitFor(() => expect(time()).not.toBeNull());
    await waitFor(() => expect(Number.parseInt(time() ?? '0', 10)).toBeGreaterThanOrEqual(2), { timeout: 6000 });
    const before = Number.parseInt(time() ?? '0', 10);
    view({ ...RUNS, turnId: 'turn-7f3a' });
    await read(r, 'view');
    expect(Number.parseInt(time() ?? '0', 10)).toBeGreaterThanOrEqual(before);
  }, 60_000);

  it('the message that waits says so at its own row once the thread has it', async () => {
    view(RUNS);
    W.say = Promise.resolve({ outcome: 'done', data: { messageId: 'm1', state: 'queued', turnId: null } });
    const r = await open();
    await send('And then the docs');
    // Sent, it stands in the thread at once and says there that it waits.
    // The outline of the chat beside it names every message too: that is not the message.
    const mine = () => [...document.querySelectorAll('[data-activity] li')].filter((li) => li.closest('[data-outline]') === null && li.textContent?.includes('And then the docs'));
    await waitFor(() => expect(mine()[0]?.querySelector('[data-waits]') ?? null).toHaveTextContent(S['say.queued']));
    expect(mine()).toHaveLength(1);
    view({ ...RUNS, queued: 1 });
    addRows([row(NEWEST, 'user', 'And then the docs')]);
    await read(r, 'view', 'log');
    // The answer of a read reaches the page a moment after the read itself (the query tells its readers on a timer). At no moment
    // does the message stand twice: its own row and the one that waited change places in one drawing.
    await waitFor(() => expect(document.querySelector(`li[data-seq="${NEWEST}"] [data-waits]`)).toHaveTextContent(S['say.queued']));
    expect(mine()).toHaveLength(1);
    expect(document.querySelectorAll('[data-waits]')).toHaveLength(1);
    // Its turn began: the line says so, the message nothing.
    view({ ...RUNS, turnId: 'turn-2', queued: 0 });
    await read(r, 'view');
    await waitFor(() => expect(document.querySelector('[data-waits]')).toBeNull());
  }, 60_000);
});
