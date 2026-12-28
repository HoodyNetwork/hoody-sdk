// Vitest: the first message to a new Bot, sent from its real page. The Bot's page is open twice (two holders of one conversation), over
// Ask's real engine and a made-up agent. The conversation has an id from the start, but no saved history until its first answer is
// stored, and that can be long after: till then its read says 404.
//
// drawn: the answer stands on each page exactly once, and that only shows in the drawn page (its live reply comes from the kit, its row from the log)
// The clock is moved; nothing here waits for time to pass.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, userEvent, waitFor, within } from '@app/testing';
import { CoreQueryProvider, queryClient } from '@core';
import { boot, calls, onFetch, type Call, type Reply } from '@core/test/env';
import { provideConversations } from '@kit';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerTargets, rowOf, type Computer } from '../pages/bots/data';
import { BotPane } from '../pages/bots/parts/BotPane';
import strings from '../pages/bots/strings.en.json';
import type * as AskData from './data';
import type { FakeAgent } from './fake';

vi.mock('./data', async (orig) => {
  const real = await orig<typeof AskData>();
  return { ...real, liveIO: (t: { container: { id: string } }) => real.withFixtureDest((globalThis as { __first?: FakeAgent }).__first!, t.container.id) };
});

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const C1 = 'c0a7150000000000000000a1';
const KEY = `${C1}~${R1}~chief`;
const SLOW = { timeout: 8_000 };
const ANSWER = 'The roses stand by the wall';
const atlas = { id: C1, name: 'atlas', server: 'sv1', flag: '', state: 'running', listState: 'ok', suspended: 0, hasMore: false, realmIds: [R1] } as unknown as Computer;

/** Each test has another Bot: a window keeps what it learned of one while it is open. */
let bots = 0;
/** The new Bot on its agent: its log, its receipts by message key, and whether its conversation's history is stored. */
async function newBot() {
  const { FakeAgent } = await import('./fake');
  const { realClock } = await import('./engine');
  // It writes its answer and goes on: the turn ends when a test says so.
  const agent = new FakeAgent({ account: '64f0c0ffee0000000000c0de', pace: 1, realms: [R1], script: [[{ k: 'text', text: ANSWER }, { k: 'hold' }]] }, realClock);
  (globalThis as { __first?: FakeAgent }).__first = agent;
  const made = (await agent.create({ realm: R1, computer: C1, tool_mode: 'standard', dir_scope: 'home', approval: { mode: 'default' }, expected_binding: { realm: R1, computer: C1 } } as never, 'k-first', R1)) as { session_id: string };
  const sid = made.session_id;
  bots += 1;
  const w = {
    agent, sid,
    uid: `11111111-1111-4111-8111-${String(bots).padStart(12, '0')}`,
    stored: false,
    turn: null as string | null,
    log: [] as { seq: number; role: string; text: string; at: string; session_id: string; turn_id: string }[],
    receipts: new Map<string, { message_id: string; state: string; turn_id: string }>(),
    row(role: 'user' | 'bot', text: string, turn: string) { w.log.push({ seq: w.log.length + 1, role, text, at: new Date().toISOString(), session_id: sid, turn_id: turn }); },
    /** How often the conversation's history was asked for. */
    looks: () => agent.log.filter(([m, a]) => m === 'transcript' && a[0] === sid).length,
  };
  const real = agent.transcript.bind(agent);
  vi.spyOn(agent, 'transcript').mockImplementation((id: string) => {
    if (w.stored || id !== sid) return real(id);
    agent.log.push(['transcript', [id]]);
    return Promise.reject({ status: 404, code: 'not_found' });
  });
  return w;
}
type NewBot = Awaited<ReturnType<typeof newBot>>;

const view = (w: NewBot) => ({
  id: 'chief', uid: w.uid, name: 'Chief', role: '', realm: R1, model: 'hoody-ai/hoody-free', backend: 'llm', instructions: '', revision: 1,
  session_id: w.sid, turn_running: w.turn !== null, ...(w.turn ? { turn_id: w.turn } : {}), queued: 0, channels: [], yolo: true,
  guardrail_check: 'strict', guardrails: '', allowed_computers: [], allowed_agents: [], pending_gate: null, last_activity: '2026-12-26T09:00:00Z',
});

async function answer(w: NewBot, c: Call): Promise<Reply> {
  const u = new URL(c.url, 'https://base.test');
  const ok = (body: unknown): Reply => ({ status: 200, body });
  if (/\/computers$/.test(u.pathname)) return ok({ data: { computers: [{ id: C1, project_id: 'p1', server_name: 'sv1', status: 'running' }] } });
  const at = u.pathname.indexOf('/api/v1/agent/');
  if (at < 0) return ok({ data: {} });
  const a = u.pathname.slice(at + '/api/v1/agent'.length);
  if (a === '/version') return ok({ version: '9.9.9', session_protocol_version: 3, capabilities: ['bot_backend', 'bot_expect'].map((name) => ({ name, supported: true, available: true })) });
  if (a === '/bots/chief/messages') {
    const key = c.headers['idempotency-key'] ?? '';
    const had = w.receipts.get(key);
    if (had) return ok(had);
    const { text } = c.body as { text: string };
    const { turn_id: turn } = (await w.agent.turn(w.sid, text, key)) as { turn_id: string };
    w.turn = turn;
    w.row('user', text, turn);
    const receipt = { message_id: `msg-${w.receipts.size + 1}`, state: 'posted', turn_id: turn };
    w.receipts.set(key, receipt);
    return ok(receipt);
  }
  if (a === '/bots/chief/log') return ok({ items: [...w.log], has_more: false });
  if (a === '/bots/chief/archive') return ok({ items: [], has_more: false });
  if (a === '/bots/chief/stream') return new Promise<Reply>(() => undefined);
  if (a === '/bots/chief') return ok(view(w));
  if (/\/(delegates|channels|bots)$/.test(a)) return ok({ items: [], meta: { total: 0 } });
  return { status: 404, body: { code: 'not_found', message: 'x' } };
}

async function open(w: NewBot) {
  const box = document.createElement('div');
  document.body.append(box);
  const drafts = new Map(), unused = new Map();
  const Page = () => <BotPane row={rowOf(view(w), C1)} botKey={KEY} computers={[atlas]} realms={[]} models={[]} listLoaded cardDrafts={drafts} unusedAnswers={unused} />;
  const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>, { container: box });
    await router.load();
  });
  return { at: within(box), answers: () => within(box).queryAllByText(ANSWER).length };
}

const reread = () => act(async () => { await queryClient.invalidateQueries(); });
/** The clock goes on in these steps (ms), and after each one what fell due in it is done and drawn. */
const later = async (...steps: number[]) => { for (const ms of steps) await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
/** Past the waits before the first, second, third and fourth look (kit source.bot.ts AGAIN_MS). */
const LOOKS = [1_100, 4_100, 15_100, 60_100];
const sends = () => calls.filter((c) => c.method === 'POST' && c.url.includes('/messages')).length;

beforeAll(async () => { provideConversations((await import('./source')).askConversations); }, 180_000);
beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  registerTargets([{ id: C1, project_id: 'p1', server_name: 'sv1' }]);
  // Only the single waits are moved. The polls keep their own pace: the tests read again where something changed.
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout', 'Date'] });
});
afterEach(async () => {
  cleanup();
  document.body.replaceChildren();
  (await import('./registry')).resetRegistryForTests();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** A new Bot open twice, spoken to once: sent, taken in, and its history not there yet. */
async function spoken() {
  const w = await newBot();
  onFetch((c) => answer(w, c));
  const one = await open(w), two = await open(w);
  await waitFor(() => expect(w.looks()).toBe(1), SLOW);
  // Nobody has said anything yet: nothing is asked again, however long it stands.
  await later(...LOOKS);
  expect(w.looks()).toBe(1);
  fireEvent.change(await one.at.findByRole('textbox', { name: strings['say.label'] }, SLOW), { target: { value: 'Plant the roses' } });
  await userEvent.click(one.at.getByRole('button', { name: strings['say.send'] }));
  await waitFor(() => expect(w.receipts.size).toBe(1), SLOW);
  await reread();
  await two.at.findByText('Plant the roses', undefined, SLOW);
  return { w, one, two };
}
/** One message went out, once, and it has one receipt and one turn. */
const once = (w: NewBot) => {
  expect(sends()).toBe(1);
  expect(w.receipts.size).toBe(1);
  expect(w.agent.log.filter(([m]) => m === 'turn')).toHaveLength(1);
};

describe('the first message to a new Bot', () => {
  it('its history is stored late, while the answer is still written: both pages draw the answer live, once, and once from its row', async () => {
    const { w, one, two } = await spoken();
    // The first four looks find nothing, and it is not given up then.
    await later(...LOOKS);
    const n = w.looks();
    await later(60_100);
    // One look for the two of them.
    expect(w.looks()).toBe(n + 1);
    expect([one.answers(), two.answers()]).toEqual([0, 0]);
    w.stored = true;
    await later(60_100);
    await waitFor(() => expect([one.answers(), two.answers()]).toEqual([1, 1]), SLOW);
    w.row('bot', ANSWER, w.turn!);
    w.turn = null;
    await reread();
    await waitFor(() => expect([one, two].map((p) => p.at.queryByText(ANSWER)?.closest('[data-seq]')?.getAttribute('data-seq'))).toEqual(['2', '2']), SLOW);
    expect([one.answers(), two.answers()]).toEqual([1, 1]);
    once(w);
  }, 180_000);

  it('its turn ends and leaves no row: the history is still looked for, and found when it is stored', async () => {
    const { w, one, two } = await spoken();
    // The turn is over before its answer's history is there, and the log says nothing of an answer.
    w.turn = null;
    await reread();
    await later(...LOOKS);
    w.stored = true;
    await later(60_100);
    await waitFor(() => expect([one.answers(), two.answers()]).toEqual([1, 1]), SLOW);
    // Found: nothing is asked again.
    const n = w.looks();
    await later(60_100);
    expect(w.looks()).toBe(n);
    w.row('bot', ANSWER, w.receipts.values().next().value!.turn_id);
    await reread();
    await waitFor(() => expect([one, two].map((p) => p.at.queryByText(ANSWER)?.closest('[data-seq]')?.getAttribute('data-seq'))).toEqual(['2', '2']), SLOW);
    expect([one.answers(), two.answers()]).toEqual([1, 1]);
    once(w);
  }, 180_000);
});
