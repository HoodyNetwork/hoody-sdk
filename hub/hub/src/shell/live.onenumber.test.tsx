// One number for "working" and one for "needs you", the same on every page: the shell reads the chats of every running computer of the
// realm itself (waitingChats.ts), says no number until all have answered, and asks nothing while the page is hidden.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answers, bootFixtureCore, botsListRoute, chatListReads, chatListRoutes, coreSource, fixtureWorld, queryClient, reply, type ChatListIn, type FixtureRequest } from '@core';
import { resetChatListsForTests } from '@core/chat-lists';
import { containersRoute } from '@core/shell';
import '@app/fixtures'; // the shell reads the notices and Billing too (needNotices.tsx)
import { bindAskRegistry } from '../ask/dockState';
import { bellCount, useShellData } from './context';
import { LiveShellData } from './live';
import { chatTail, useAllMenuChats } from './menuWork';
import { PATIENCE } from './waitingChats';

const [PERSONAL, ACME] = fixtureWorld.realms.map((r) => r.id) as [string, string];
const project = fixtureWorld.projects[0]!.id;
const computer = (id: string, name: string) => ({ id, name, project_id: project, server_name: 'sv1', status: 'running', realm_ids: [PERSONAL] });
const A = computer('c0a7150000000000000000a1', 'atlas'), B = computer('c0a7150000000000000000b9', 'birch');
const chat = (id: string, more: object = {}) => ({ id, realm: PERSONAL, first_message: `Chat ${id}`, state: 'running', ...more });
const ON: Record<string, object[]> = {
  [A.id]: [chat('a-works')],
  // One works, one waits for an answer, one belongs to another realm and one to a Bot: the last two are never counted here.
  [B.id]: [chat('b-works'), chat('b-waits', { state: 'parked' }), chat('b-acme', { realm: ACME }), chat('b-of-bot', { agent: 'bot' })],
};

let reads: string[] = [];
/** The computers asked for all their realms, what only that answer holds, and an agent that cannot give it. */
let wide: string[] = [];
let elsewhere: Record<string, object[]> = {};
let refuseAll = false;
/** The Bots of other realms, by computer: only the answer for all realms holds them. */
let botsElsewhere: Record<string, object[]> = {};
/** What a computer that is only in another realm does when it is asked. */
let farDoes: 'answers' | 'fails' | 'nothing' = 'answers';
/** Computers of another realm that the list read holds too. */
let far: object[] = [];
/** Lets the second computer answer. */
let answerB: () => void = () => {};
function boot(b: 'answers' | 'waits' | 'fails') {
  queryClient.clear();
  reads = [];
  drawn = [];
  const gate = b === 'waits' ? new Promise<void>((done) => { answerB = done; }) : Promise.resolve();
  bootFixtureCore({
    realm: PERSONAL,
    rules: [
      reply(containersRoute, answers.ok({ data: { computers: [A, B, ...far], pagination: { totalPages: 1 } } })),
      reply(botsListRoute, (r) => {
        const items = r.realm === 'all' ? botsElsewhere[r.target?.container.id ?? ''] ?? [] : [];
        return answers.ok({ items, meta: { total: items.length } });
      }),
      reply(chatListRoutes.gates, answers.ok({ items: [], meta: { total: 0 } })),
      reply(chatListRoutes.sessions, (async (r: FixtureRequest) => {
        const id = r.target?.container.id ?? '';
        // The look at the other realms of the same computer: one more read, only for what waits there.
        if (r.realm === 'all' && id !== A.id && id !== B.id && farDoes !== 'answers') return farDoes === 'fails' ? answers.refused(500, 'SERVER_ERROR') : new Promise(() => {});
        if (r.realm === 'all') { wide.push(id); return refuseAll ? answers.refused(400, 'realm_scope_unsupported') : answers.ok({ items: [...(ON[id] ?? []), ...(elsewhere[id] ?? [])], meta: { total: 9 } }); }
        reads.push(id);
        if (id === B.id) await gate;
        if (id === B.id && b === 'fails') return answers.refused(500, 'SERVER_ERROR');
        return answers.ok({ items: ON[id] ?? [], meta: { total: ON[id]?.length ?? 0 } });
      }) as never),
    ],
  });
}

/** Every number that was ever drawn, in order. */
let drawn: string[] = [];
function Numbers() {
  const d = useShellData();
  const works = useAllMenuChats().filter((c) => c.active && !c.waiting).length;
  const now = d.counting ? 'none' : `works ${works}, waits ${d.waitingChats?.length}${d.chatsAtLeast ? ', at least' : ''}`;
  if (drawn.at(-1) !== now) drawn.push(now);
  return <p data-testid="now">{now}{d.counting && bellCount(d) !== undefined ? ' BUT THE BELL SAYS A NUMBER' : ''}</p>;
}
/** A page that shows no chats, and one that reads the list of the second computer for itself, as AI & Bots does. */
const Home = () => <h1>Home</h1>;
const list = coreSource('ai', { reads: chatListReads });
function Chats() {
  const target = { project: { id: project }, container: { id: B.id, server_name: 'sv1' } };
  list.useQueries<unknown, ChatListIn>('chats.sessions', [{ target, realm: PERSONAL, page: 1 }]);
  return <h1>Chats</h1>;
}
const tree = (Page: () => React.ReactNode) => <QueryClientProvider client={queryClient}><LiveShellData><Numbers /><Page /></LiveShellData></QueryClientProvider>;
const settle = (ms = 150) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const now = () => screen.getByTestId('now').textContent;
const says = (what: string) => waitFor(() => expect(now()).toBe(what), { timeout: 5_000 });
const show = async (on: boolean) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'visible' : 'hidden') });
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
};

beforeEach(() => { resetChatListsForTests(); wide = []; elsewhere = {}; refuseAll = false; far = []; botsElsewhere = {}; farDoes = 'answers'; boot('answers'); });
afterEach(async () => { cleanup(); await show(true); });

/** Each waiting chat with the realm it is said to be in, when that is another one than the chosen one. */
function Waiting() { return <p data-testid="waiting">{(useShellData().waitingChats ?? []).map((c) => `${c.sid}@${c.elsewhere ?? ''}`).sort().join(' ')}</p>; }

describe('a chat that waits in another realm', () => {
  it('counts, once, and names its realm; one that works or rests there, a Bot\'s own and one of an unknown realm do not', async () => {
    elsewhere = { [A.id]: [
      chat('a-acme', { realm: ACME, state: 'idle', pending_gate: true }), chat('a-acme-works', { realm: ACME }), chat('a-global', { realm: 'global', state: 'parked' }),
      chat('a-bot', { realm: ACME, agent: 'bot', pending_gate: true }), chat('a-not-mine', { realm: 'ffffffffffffffffffffffff', pending_gate: true }),
    ] };
    render(tree(Waiting));
    await says('works 2, waits 3');
    expect(screen.getByTestId('waiting').textContent).toBe(`a-acme@${fixtureWorld.realms[1]!.name} a-global@All realms b-waits@`);
    // Where something waits, the chats are read again at once.
    expect([...new Set(wide)].sort()).toEqual([A.id, B.id]);
  });

  it('on a computer that is only in the other realm counts too, what works there does not, and its address takes the shell there', async () => {
    const F = { ...computer('c0a7150000000000000000f7', 'far'), realm_ids: [ACME] };
    far = [F];
    elsewhere = { [F.id]: [chat('f-waits', { realm: ACME, state: 'parked' }), chat('f-works', { realm: ACME })] };
    boot('answers');
    render(tree(Waiting));
    await says('works 2, waits 2');
    expect(screen.getByTestId('waiting').textContent).toBe(`b-waits@ f-waits@${fixtureWorld.realms[1]!.name}`);
    expect(reads, 'its own list is not read for this realm').not.toContain(F.id);
    const at = { computer: 'far.0f7a', id: F.id, realm: ACME, sid: 'f-waits' };
    expect(chatTail({ ...at, elsewhere: 'Acme' })).toBe(`${chatTail(at)}&open_realm=${ACME}`);
  });

  it('an agent that cannot list all realms leaves the number as it is, and is not asked again', async () => {
    refuseAll = true;
    render(tree(Home));
    await waitFor(() => expect([...wide].sort()).toEqual([A.id, B.id]));
    await says('works 2, waits 1');
    await show(false);
    await show(true);
    expect(now()).toBe('works 2, waits 1');
    expect(wide.length).toBeLessThanOrEqual(2);
  });

  it('whose approval is saved for later is in no list of requests, and counts all the same', async () => {
    elsewhere = { [A.id]: [chat('a-saved', { realm: ACME, state: 'closed', card_status: 'waiting' })] };
    render(tree(Waiting));
    await says('works 2, waits 2');
    expect(screen.getByTestId('waiting').textContent).toBe(`a-saved@${fixtureWorld.realms[1]!.name} b-waits@`);
  });

  it.each(['fails', 'nothing'] as const)('on a computer only in the other realm that answers nothing (%s) neither holds the number back nor makes it "at least"', async (does) => {
    farDoes = does;
    far = [{ ...computer('c0a7150000000000000000f7', 'far'), realm_ids: [ACME] }];
    boot('answers');
    render(tree(Home));
    await says('works 2, waits 1');
  });
});

describe('a Bot that waits in another realm', () => {
  it('counts once with its agents, by name, with what it asks and its realm; one that rests there or is of an unknown realm does not', async () => {
    const bot = (id: string, more: object = {}) => ({ id, uid: `u-${id}`, name: id, realm: ACME, pending_gate: null, ...more });
    const gate = { gate_id: 'g1', generation: 1, summary: 'npm publish' };
    botsElsewhere = { [A.id]: [
      bot('asks', { pending_gate: gate, waiting_delegates: 1 }), bot('rests'), bot('not-mine', { realm: 'ffffffffffffffffffffffff', pending_gate: gate }), bot('here', { realm: PERSONAL, pending_gate: gate }),
    ] };
    elsewhere = { [A.id]: [chat('a-kid', { realm: ACME, pending_gate: true, origin: { kind: 'bot', bot_id: 'asks', bot_uid: 'u-asks', realm: ACME, ref: 'x' } })] };
    let shell: ReturnType<typeof useShellData> | undefined;
    const Look = () => { shell = useShellData(); return null; };
    render(tree(Look));
    await says('works 2, waits 1');
    await waitFor(() => expect(shell?.botsWaiting).toBe(1));
    expect(shell?.botsWaitingAtLeast).toBe(false);
    expect(shell?.botsNeedingYou).toEqual([{ computerId: A.id, realm: ACME, id: 'asks', name: 'asks', computerName: 'atlas', elsewhere: { realm: fixtureWorld.realms[1]!.name, ask: 'npm publish', why: 'answer' } }]);
  });
});

describe('one number on every page', () => {
  it('counts every running computer of the realm on a page that reads no chats, and stays the same on one that does', async () => {
    const view = render(tree(Home));
    await says('works 2, waits 1');
    const before = reads.length;
    expect([...reads].sort(), 'one read per computer').toEqual([A.id, B.id]);
    view.rerender(tree(Chats));
    await settle();
    expect(now()).toBe('works 2, waits 1');
    expect(reads.length - before, 'the page reads only its own list again').toBeLessThanOrEqual(1);
    view.rerender(tree(Home));
    await settle();
    expect(drawn, 'no other number was ever drawn').toEqual(['none', 'works 2, waits 1']);
  });

  it('says no number, not a smaller one, until the last computer has answered', async () => {
    boot('waits');
    render(tree(Home));
    await settle();
    expect(now()).toBe('none');
    await act(async () => { answerB(); });
    await says('works 2, waits 1');
    expect(drawn).toEqual(['none', 'works 2, waits 1']);
  });

  it('a computer that fails hides no number: it is said to be at least that many', async () => {
    boot('fails');
    render(tree(Home));
    await says('works 1, waits 0, at least');
  });

  it('a chat that is open here and asks waits in every list at once, before its list is read again', async () => {
    let asks: string[] = [], tell = () => {}, n = 0;
    bindAskRegistry({ anyWaiting: () => asks.length > 0, openGates: () => asks, slotKey: () => '', version: () => n, subscribeAll: (l) => { tell = l; return () => { tell = () => {}; }; }, activitySource: (() => null) as never });
    render(tree(Home));
    await says('works 2, waits 1');
    const before = reads.length;
    await act(async () => { asks = [`${A.id}|${PERSONAL}/a-works`]; n++; tell(); });
    expect(now()).toBe('works 1, waits 2');
    await act(async () => { asks = []; n++; tell(); });
    expect(now()).toBe('works 2, waits 1');
    expect(reads.length, 'nothing was read for it').toBe(before);
  });

  it('a computer that never answers holds the numbers back for seconds only', async () => {
    boot('waits');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    try {
      render(tree(Home));
      await act(async () => { await vi.advanceTimersByTimeAsync(PATIENCE - 2_000); });
      expect(now()).toBe('none');
      await act(async () => { await vi.advanceTimersByTimeAsync(3_000); });
      expect(now()).toBe('works 1, waits 0, at least');
    } finally { vi.useRealTimers(); }
  });

  it('asks nothing while the page is hidden, nor again when it comes back', async () => {
    await show(false);
    render(tree(Home));
    await settle();
    expect(reads).toEqual([]);
    await show(true);
    await says('works 2, waits 1');
    expect([...reads].sort()).toEqual([A.id, B.id]);
    await show(false);
    await show(true);
    await settle();
    expect(reads.length).toBe(2);
  });
});
