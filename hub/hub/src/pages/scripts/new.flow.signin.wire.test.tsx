// Vitest (New script, the AI way) on core's real wire: Build it on a computer whose agent is signed out signs the agent in and
// then sends the build, in that one press. Real: the page, its reads, the sign-in and its proof, the draft's record and the
// writer with every check it makes between the session and the turn. Replaced: fetch (one computer, played below), the maker of
// the sign-in key (it answers a word, no key), and how the page test boots core (live, not on fixtures).
// What is pinned: the order key, sign-in, session, turn; the draft is recorded for the owner the agent names after the sign-in,
// never for the stand-in a draft holds while the agent is signed out; and what stops the turn still does: another computer
// shown, or the draft discarded, while the session is being made. Its neighbours go through too: "Ask the assistant to fix it"
// on the Check step (its press signs nothing in), and the AI drawer of a script (its Send signs in, then asks).
import { act, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Core from '@core';
import instead from '@kit/agent/ModelInstead.strings.en.json';
import { choseModel } from '@kit/pickers/lastModel';
import { resetRestarts, CoreQueryProvider, queryClient, type DraftRecord, type Target } from '@core';
import { cryptReady } from '@core/cryptStore';
import { setTarget } from '@core/ctx';
import { boot, calls, deferred, GATEWAY_VERSION, onFetch, R1, settle, TARGET, UID, type Call, type Reply } from '@core/test/env';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const wire = vi.hoisted(() => ({ boot: (): void => undefined, wanted: [] as string[][] }));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  const readCatalogue: typeof real.providers.readCatalogue = (...args) => {
    wire.wanted.push([...(args[1] ?? [])]);
    return real.providers.readCatalogue(...args);
  };
  return { ...real, providers: { ...real.providers, readCatalogue }, bootFixtureCore: () => { wire.boot(); return { setExtraDelay: () => undefined }; } };
});

import { renderHook } from '@testing-library/react';
import page from './page';
import { useOverview } from './data';
import { clearDrafts } from './new/draft';
import { mintDraft } from './new/Flow';
import { clearScriptStore } from './new/flowfix';
import { discardDraft, readDraftRecord } from './new/records';
import { AiDrawer } from './parts/AiDrawer';
import { useWriterModel } from './parts/WriterModel';
import strings from './strings.en.json';
import type { ScriptItem } from './types';
import { forgetRuns, timing } from './writer';

// A loaded host can take seconds to show a page: finds wait up to the test's own timeout.
const SLOW = { timeout: 14000 };
const ID = 'aaaaaaaaaa';
const OTHER: Target = { project: { id: 'p1' }, container: { id: 'c2', server_name: 'sv2' } };
const REPLY = 'Summary: Counts sign-ups.\n```ts\nexport default () => new Response("42");\n```\n';
const READY = { auth_active: true, account_id: UID, owner_fingerprint: 'fp1', restriction: 'none' };
const ROWS = [
  { id: 'c1', name: 'atlas', project_id: 'p1', server_name: 'sv1', status: 'running', realm_ids: [R1] },
  { id: 'c2', name: 'borealis', project_id: 'p1', server_name: 'sv2', status: 'running', realm_ids: [R1] },
];

/** What went out, in order: the key asked for, the sign-in, the session, the turn that carries the request. */
let order: string[] = [];
let signedIn = false;
let claude = false;
let planIn = true;
/** The plan's part of the Agent does not answer. */
let planFails = false;
/** The server says that a newer version waits on this computer. */
let newer = false;
/** Holds the answers the model list is made of. */
let listGate: Promise<void> | null = null;
/** Runs while the session is being made: what a person, or another tab, does in between. */
let onSession: (() => Promise<void>) | null = null;

// The Hoody API's own calls are relative to the page's address; a computer's are whole addresses.
const pathOf = (c: Call): string => new URL(c.url, 'https://hub.test').pathname;
const answer = async (c: Call): Promise<Reply> => {
  const p = pathOf(c);
  const agent = p.replace('/api/v1/agent', '');
  const ok = (body: unknown): Reply => ({ status: 200, body });
  if (p.startsWith('/api/v1/agent/')) {
    if (agent === '/version') return ok(claude ? { ...GATEWAY_VERSION, capabilities: [...GATEWAY_VERSION.capabilities,
      ...['script_writer_claude', 'session_effort'].map((name) => ({ name, supported: true, available: true }))] } : GATEWAY_VERSION);
    if (agent === '/providers') return ok({ providers: [
      { id: 'hoody-ai', prefix: 'hoody-ai/', status: { state: 'ready', via: 'included', methods: [] } },
      { id: 'google', prefix: 'google/', display_name: 'Google', status: { state: 'needs_key', methods: ['api_key'] } },
    ] });
    if (agent === '/models') return ok({ models: [{ spec: 'hoody-ai/hoody-free' }, { spec: 'google/gemini', display_name: 'Gemini' }] });
    if (agent === '/acp/agents') { await listGate; if (planFails) return { status: 502, body: {} }; return ok({
      status: 'ok',
      report: { agents: [{ name: 'claude', installed: true, install_state: 'ok', logged_in: planIn ? 'logged_in' : 'logged_out', enabled: true, startable: planIn },
        { name: 'antigravity', installed: true, install_state: 'ok', logged_in: 'logged_out', enabled: false, startable: false }] },
      claude_code: { models: [{ id: 'claude-sonnet-5-6', label: 'Claude Sonnet 5.6' }], aliases: [], efforts: ['low', 'high'] },
    }); }
    if (agent === '/hoody/auth/status') return ok(signedIn ? READY : { auth_active: false });
    if (agent === '/hoody/auth/bootstrap') { order.push('sign-in'); signedIn = true; return ok({ ok: true }); }
    if (agent === '/script-instances') return ok({ instances: [] });
    // The time in the description is read before Build it can go on: this one names none.
    if (agent === '/completions') return ok({ status: 'ok', stop_reason: 'end_turn', text: '{"repeat":"none"}' });
    if (agent === '/sessions' && c.method === 'POST') {
      order.push('session');
      await onSession?.();
      return { status: 201, body: { session_id: `s${order.filter((x) => x === 'session').length}`, started: { realm_selector: R1, computer_id: 'c1', owner_fingerprint: 'fp1', tool_ceiling: 'script-writer' } } };
    }
    if (/^\/sessions\/s\d\/turns$/.test(agent) && c.method === 'POST') { order.push('turn'); return { status: 202, body: { turn_id: 't1', state: 'accepted' } }; }
    if (/^\/sessions\/s\d\/turns\/t1$/.test(agent)) return ok({ turn_id: 't1', state: 'completed' });
    if (/^\/sessions\/s\d\/transcript$/.test(agent)) return ok({ turns_total: 1, messages: [{ role: 'user', blocks: [{ kind: 'text', text: 'ask' }] }, { role: 'assistant', blocks: [{ kind: 'text', text: REPLY }] }] });
    return { status: 404, body: { code: 'not_found' } };
  }
  if (p === '/api/v1/exec/health') return ok({ now: 1, features: ['revisions', 'history', 'env', 'executions', 'tests', 'publishable'] });
  if (p === '/api/v1/exec/scripts/list' || p === '/api/v1/exec/monitor/scripts-summary') return ok({ scripts: [] });
  if (p === '/api/v1/exec/scripts/history/deleted') return ok({ entries: [] });
  if (p === '/api/v1/exec/route/resolve') return ok({ matched: false });
  // The computer's check finds a problem in every script, so the Check step offers "Ask the assistant to fix it".
  if (p === '/api/v1/exec/validate/script') return ok({ publishable: false, results: { typecheck: { errors: [{ message: "Cannot find name 'x'.", line: 1 }] } } });
  if (p.endsWith('/computers')) return ok({ data: { computers: ROWS, pagination: { page: 1, totalPages: 1, total: ROWS.length } } });
  if (p.endsWith('/computers/c1/stats')) return ok({ data: { id: 'c1', hoody_programs: { running_version: '20261201-000000', available_version: '20261228-000000', update_ready: newer } } });
  if (p.endsWith('/computers/c1')) return ok({ data: ROWS[0] });
  if (p.endsWith('/projects/p1')) return ok({ data: { id: 'p1', user_id: UID } });
  return ok({ data: {} });
};

type G = { HubBootToken?: unknown };
const live = (): void => {
  boot({ realm: R1 });
  onFetch(answer);
  (globalThis as G).HubBootToken = { ensure: async () => { order.push('key'); return { token: 'not-a-key', state: 'ok' }; } };
};
const btn = (key: keyof typeof strings) => screen.getByRole('button', { name: strings[key] });
const turns = () => calls.filter((c) => c.method === 'POST' && /\/sessions\/s\d\/turns$/.test(pathOf(c)));

/** The draft described and addressed, on Where, and Build it pressed once. */
async function pressBuild() {
  const user = userEvent.setup();
  await renderPage(page, { path: `/scripts/new/${ID}` });
  await user.type(await screen.findByRole('textbox', { name: strings['flow.what.describe'] }, SLOW), 'Count sign-ups');
  await user.click(btn('flow.continue'));
  const address = await screen.findByRole('textbox', { name: strings['new.address'] }, SLOW);
  await user.clear(address);
  await user.type(address, '/signups');
  await waitFor(() => expect(calls.some((c) => pathOf(c).endsWith('/completions'))).toBe(true), SLOW);
  await act(() => settle());
  await user.click(btn('flow.where.build'));
  return user;
}

/** In the open list: Claude's models stand behind Claude's own tile. */
const openClaude = async (user: ReturnType<typeof userEvent.setup>) => user.click(await screen.findByRole('button', { name: /^Claude/ }, SLOW));
async function pickSonnet(user: ReturnType<typeof userEvent.setup>) {
  await openClaude(user);
  await user.click(await screen.findByRole('option', { name: /Sonnet 5\.6/ }, SLOW));
}

const maxMs = timing.maxMs, everyMs = timing.everyMs;
beforeEach(async () => {
  resetRestarts();
  wire.wanted.length = 0;
  order = [];
  signedIn = false;
  claude = false;
  planIn = true;
  planFails = false;
  newer = false;
  listGate = null;
  onSession = null;
  wire.boot = live;
  live();
  queryClient.clear();
  forgetRuns();
  await clearScriptStore();
  clearDrafts();
  mintDraft(ID);
  Object.assign(timing, { everyMs: 5, maxMs: 2000 });
});
afterEach(() => { delete (globalThis as G).HubBootToken; Object.assign(timing, { everyMs, maxMs }); });

describe('New script: Build it on the real wire', () => {
  it('a Start that waits for the list ends when the way changes to writing it oneself (no target): nothing starts later', async () => {
    claude = true;
    const gate = deferred();
    listGate = gate.p;
    setTarget(TARGET);
    await cryptReady();
    choseModel('claude-code/claude-sonnet-5-6', 'high');
    const send = vi.fn();
    // Flow.tsx hands the hook its target only on the way the assistant writes.
    const { result, rerender } = renderHook(({ ai }: { ai: boolean }) => useWriterModel(ai ? TARGET : null, R1, 'atlas', false), { wrapper: CoreQueryProvider, initialProps: { ai: true } });
    act(() => result.current.request(send));
    rerender({ ai: false });
    await act(async () => { gate.res(); await settle(); });
    rerender({ ai: true });
    await waitFor(() => expect(calls.some((c) => pathOf(c).endsWith('/acp/agents'))).toBe(true));
    await act(() => settle());
    expect(send).not.toHaveBeenCalled();
    // The same press with the list there goes out.
    act(() => result.current.request(send));
    await waitFor(() => expect(send).toHaveBeenCalledOnce(), SLOW);
  }, 45000);

  it('the agent signed out: the press signs it in, makes the session and sends the turn', async () => {
    await pressBuild();
    await waitFor(() => expect(order.includes('turn') || screen.queryByText(strings['flow.built.notSent']) !== null).toBe(true), SLOW);
    expect({ sent: order, saysNothingSent: screen.queryByText(strings['flow.built.notSent']) !== null })
      .toEqual({ sent: ['key', 'sign-in', 'session', 'turn'], saysNothingSent: false });
    expect(String((turns()[0]!.body as { text: string }).text)).toContain('Count sign-ups');
    expect(await screen.findByText(strings['flow.built.ready'], undefined, SLOW)).toBeTruthy();
    expect(readDraftRecord(ID)).toMatchObject({ owner: 'fp1', realm: R1, compId: 'c1', current: 1 });
    expect(order).toEqual(['key', 'sign-in', 'session', 'turn']);
  });

  it('the agent signed in already: the same press sends the session and the turn, and so does "Ask the assistant to fix it"', async () => {
    signedIn = true;
    claude = true;
    const user = await pressBuild();
    expect(await screen.findByText(strings['flow.built.ready'], undefined, SLOW)).toBeTruthy();
    expect(order).toEqual(['session', 'turn']);
    await user.click(btn('flow.built.checkIt'));
    await user.click(await screen.findByRole('button', { name: /Hoody Free.*Model|Model.*Hoody Free/ }, SLOW));
    await pickSonnet(user);
    await user.click(await screen.findByRole('button', { name: strings['flow.check.fix'] }, SLOW));
    expect(await screen.findByText(strings['flow.built.ready'], undefined, SLOW)).toBeTruthy();
    expect(order).toEqual(['session', 'turn', 'session', 'turn']);
    expect(calls.filter((c) => c.method === 'POST' && pathOf(c).endsWith('/sessions')).map((c) => c.body))
      .toMatchObject([{ model: 'hoody-ai/hoody-free' }, { model: 'claude-code/claude-sonnet-5-6' }]);
    expect(String((turns()[1]!.body as { text: string }).text)).toContain('Cannot find name');
  });

  it('another computer shown while the session is being made: the turn is never sent', async () => {
    // No act here: this runs inside the page's own send, and the page renders the switch by itself while the answer waits.
    onSession = async () => { setTarget(OTHER); await settle(); };
    await pressBuild();
    await waitFor(() => expect(order).toContain('session'), SLOW);
    await act(async () => { await settle(); });
    // The page pauses: it names both computers in place of the step.
    expect(await screen.findByText(strings['flow.pause.title'].replace('{{bound}}', 'atlas').replace('{{shown}}', 'borealis'), undefined, SLOW)).toBeTruthy();
    expect(order).toEqual(['key', 'sign-in', 'session']);
  });

  it('the draft discarded while the session is being made: the turn is never sent', async () => {
    onSession = async () => { expect((await discardDraft(readDraftRecord(ID) as DraftRecord)).ok).toBe(true); };
    await pressBuild();
    await waitFor(() => expect(order).toContain('session'), SLOW);
    await act(async () => { await settle(); });
    expect(readDraftRecord(ID)).toMatchObject({ state: 'discarded' });
    expect(order).toEqual(['key', 'sign-in', 'session']);
  });
});

describe('the AI drawer of a script on the real wire', () => {
  const item = { id: 'atlas.1111~a.ts', compId: 'c1', compName: 'atlas', compHandle: 'atlas.1111', path: 'default/1/a.ts', name: 'a', route: '/a', description: '', status: 'working', schedule: null, keyed: false, calls: 0, failed: 0, managed: null, ownershipUnknown: false, group: 'ok' } as ScriptItem;
  function Drawer() {
    const comp = useOverview().data?.computers[0];
    return comp ? <AiDrawer isOpen onClose={() => undefined} item={item} comp={comp} current={'export default () => new Response("a");\n'} failure={undefined} onUse={() => undefined} /> : null;
  }

  it('names a chosen model that this computer doesn\'t have, and what stands in, before anything is sent', async () => {
    setTarget(TARGET);
    const user = userEvent.setup();
    render(<Drawer />, { wrapper: CoreQueryProvider });
    await user.type(await screen.findByRole('textbox', { name: strings['ai.ask'] }, SLOW), 'say b');
    act(() => choseModel('missing/gone'));
    expect(await screen.findByText(/^Gone isn’t available on atlas, so this starts with Hoody Free/, undefined, SLOW)).toBeVisible();
    expect(screen.getByRole('button', { name: /Hoody Free.*Model|Model.*Hoody Free/ })).toBeVisible();
    await user.click(screen.getByRole('button', { name: instead.another }));
    expect(await screen.findByRole('option', { name: /Hoody Free/ })).toBeTruthy();
    expect(order).toEqual([]);
  });

  it('offers the key under Google instead of signing in to its plan', async () => {
    setTarget(TARGET);
    const user = userEvent.setup();
    render(<Drawer />, { wrapper: CoreQueryProvider });
    await user.click(await screen.findByRole('button', { name: /Hoody Free.*Model|Model.*Hoody Free/ }, SLOW));
    await user.click(await screen.findByRole('option', { name: /Gemini/ }, SLOW));
    expect(await screen.findByLabelText(/Google.*API key/, { selector: 'input:not([type="radio"])' })).toBeTruthy();
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  });

  it('Google\'s plan can\'t write scripts: its tile says so and leads to the key, and nothing is signed in', async () => {
    setTarget(TARGET);
    const user = userEvent.setup();
    render(<Drawer />, { wrapper: CoreQueryProvider });
    await user.click(await screen.findByRole('button', { name: /Hoody Free.*Model|Model.*Hoody Free/ }, SLOW));
    await user.click(await screen.findByRole('button', { name: /^Google.*Sign in/ }, SLOW));
    expect(await screen.findByText(strings['ai.err.google'], undefined, SLOW)).toBeVisible();
    expect(await screen.findByLabelText(/Google.*API key/, { selector: 'input:not([type="radio"])' }, SLOW)).toBeTruthy();
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  });

  it('offers no restart for Claude when nothing newer waits on the computer, and says so in the list', async () => {
    setTarget(TARGET);
    const user = userEvent.setup();
    render(<Drawer />, { wrapper: CoreQueryProvider });
    await user.click(await screen.findByRole('button', { name: /Hoody Free.*Model|Model.*Hoody Free/ }, SLOW));
    await openClaude(user);
    expect((await screen.findAllByText(strings['ai.err.claude'], undefined, SLOW)).length).toBeGreaterThan(0);
    expect(screen.queryByText('Make it work')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Restart / })).toBeNull();
    expect(order).toEqual([]);
  }, 45000);

  it('a Send pressed before the list is read waits for it and carries the saved level', async () => {
    setTarget(TARGET);
    claude = true;
    const gate = deferred();
    listGate = gate.p;
    const user = userEvent.setup();
    await cryptReady();
    choseModel('claude-code/claude-sonnet-5-6', 'high');
    signedIn = true;
    render(<Drawer />, { wrapper: CoreQueryProvider });
    await user.type(await screen.findByRole('textbox', { name: strings['ai.ask'] }, SLOW), 'say b');
    await waitFor(() => expect(btn('ai.send')).toBeEnabled(), SLOW);
    await user.click(btn('ai.send'));
    expect(await screen.findByText('Checking', undefined, SLOW)).toBeVisible();
    // The wait never stays silent: it is said, with a way to ask again.
    expect(await screen.findByRole('button', { name: 'Try again' }, SLOW)).toBeVisible();
    expect(screen.queryByText('Checking')).toBeNull();
    expect(order).toEqual([]);
    gate.res();
    await screen.findByText('Counts sign-ups.', undefined, SLOW);
    expect(calls.filter((c) => c.method === 'POST' && pathOf(c).endsWith('/sessions')).map((c) => c.body)).toMatchObject([{ effort: 'high' }]);
  }, 45000);

  it('a plan that could not be read says nothing against the saved level, and a waiting Send is not dropped', async () => {
    setTarget(TARGET);
    claude = true;
    planFails = true;
    const gate = deferred();
    listGate = gate.p;
    const user = userEvent.setup();
    await cryptReady();
    choseModel('claude-code/claude-sonnet-5-6', 'high');
    signedIn = true;
    render(<Drawer />, { wrapper: CoreQueryProvider });
    const field = await screen.findByRole('textbox', { name: strings['ai.ask'] }, SLOW);
    await user.type(field, 'say b');
    await waitFor(() => expect(btn('ai.send')).toBeEnabled(), SLOW);
    await user.click(btn('ai.send'));
    gate.res();
    // The plan is asked for with the Send kept behind it; it goes out with its level once the plan answers.
    await screen.findByRole('dialog', { name: 'Choose a model' }, SLOW);
    expect(screen.queryByText(/doesn't have it/)).toBeNull();
    expect(order).toEqual([]);
    expect(field).toHaveValue('say b');
    planFails = false;
    await screen.findByText('Counts sign-ups.', undefined, SLOW);
    expect(calls.filter((c) => c.method === 'POST' && pathOf(c).endsWith('/sessions')).map((c) => c.body)).toMatchObject([{ effort: 'high' }]);
  }, 45000);

  it('without a computer to ask, a saved level is not called missing', async () => {
    await cryptReady();
    choseModel('claude-code/claude-sonnet-5-6', 'high');
    const { result } = renderHook(() => useWriterModel(null, R1, 'atlas', false), { wrapper: CoreQueryProvider });
    await act(() => settle());
    expect(result.current.controls).toMatchObject({ label: expect.stringContaining('Sonnet'), instead: null, why: '', lacking: '', reading: false });
  }, 45000);

  it('says that a saved level is gone and sends without it', async () => {
    setTarget(TARGET);
    claude = true;
    const user = userEvent.setup();
    await cryptReady();
    choseModel('claude-code/claude-sonnet-5-6', 'max');
    signedIn = true;
    render(<Drawer />, { wrapper: CoreQueryProvider });
    await user.type(await screen.findByRole('textbox', { name: strings['ai.ask'] }, SLOW), 'say b');
    expect((await screen.findAllByText("Maximum is set, but this model doesn't have it, so the default counts.", undefined, SLOW))[0]).toBeVisible();
    await user.click(btn('ai.send'));
    await screen.findByText('Counts sign-ups.', undefined, SLOW);
    const [body] = calls.filter((c) => c.method === 'POST' && pathOf(c).endsWith('/sessions')).map((c) => c.body);
    expect(body).toMatchObject({ model: 'claude-code/claude-sonnet-5-6' });
    expect(body).not.toHaveProperty('effort');
  }, 45000);

  it('waits for the restart before accepting a Claude row on an older Agent', async () => {
    newer = true;
    setTarget(TARGET);
    const user = userEvent.setup();
    render(<Drawer />, { wrapper: CoreQueryProvider });
    await user.click(await screen.findByRole('button', { name: /Hoody Free.*Model|Model.*Hoody Free/ }, SLOW));
    await openClaude(user);
    // The row says it before a press; the restart itself stands there only for a row that needs it.
    expect((await screen.findAllByText('Works after a restart of atlas.', undefined, SLOW))[0]).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Restart / })).toBeNull();
    await user.click((await screen.findAllByText('Make it work', undefined, SLOW))[0]!);
    await user.click(await screen.findByRole('button', { name: /^Restart / }));
    expect(order).toEqual([]);
    claude = true;
    await user.click(await screen.findByRole('button', { name: 'Restart' }));
    expect(await screen.findByRole('button', { name: /Sonnet.*Model|Model.*Sonnet/ }, SLOW)).toBeVisible();
    expect(order).toEqual([]);
  }, 45000);

  it('keeps the remembered Claude choice and the message when the restart check sees the new capability', async () => {
    newer = true;
    setTarget(TARGET);
    const user = userEvent.setup();
    await cryptReady();
    choseModel('claude-code/claude-sonnet-5-6', 'high');
    render(<Drawer />, { wrapper: CoreQueryProvider });
    const field = await screen.findByRole('textbox', { name: strings['ai.ask'] }, SLOW);
    await user.type(field, 'say b');
    await user.click(await screen.findByRole('button', { name: /^Restart / }, SLOW));
    claude = true;
    await user.click(await screen.findByRole('button', { name: 'Restart' }));
    expect(await screen.findByRole('button', { name: /Sonnet 5\.6.*Thinking: High/ }, SLOW)).toBeVisible();
    expect(screen.getByRole('button', { name: /Sonnet.*Model|Model.*Sonnet/ })).toBeVisible();
    expect(field).toHaveValue('say b');
    expect(order).toEqual([]);
  }, 45000);

  it('a chosen plan that is signed out: Hoody Free stands in and says so, and Connect signs it back in for the same request', async () => {
    setTarget(TARGET);
    claude = true;
    planIn = false;
    const user = userEvent.setup();
    await cryptReady();
    choseModel('claude-code/claude-sonnet-5-6');
    render(<Drawer />, { wrapper: CoreQueryProvider });
    const field = await screen.findByRole('textbox', { name: strings['ai.ask'] }, SLOW);
    await user.type(field, 'say b');
    expect(await screen.findByText(/isn’t connected on atlas, so this starts with Hoody Free/, undefined, SLOW)).toBeVisible();
    expect(screen.getByRole('button', { name: /Hoody Free.*Model|Model.*Hoody Free/ })).toBeVisible();
    planIn = true;
    await user.click(screen.getByRole('button', { name: instead.connect }));
    await screen.findByRole('button', { name: /Sonnet.*Model|Model.*Sonnet/ }, SLOW);
    await user.click(btn('ai.send'));
    await screen.findByText('Counts sign-ups.', undefined, SLOW);
    expect(field).toHaveValue('say b');
    expect(calls.filter((c) => c.method === 'POST' && pathOf(c).endsWith('/sessions')).map((c) => c.body))
      .toMatchObject([{ model: 'claude-code/claude-sonnet-5-6', delegated_agent: 'claude' }]);
  }, 45000);

  it('continues a plan press when its sign-in finishes without dropping the message', async () => {
    claude = true;
    planIn = false;
    setTarget(TARGET);
    const user = userEvent.setup();
    render(<Drawer />, { wrapper: CoreQueryProvider });
    const field = await screen.findByRole('textbox', { name: strings['ai.ask'] }, SLOW);
    await user.type(field, 'say b');
    await user.click(screen.getByRole('button', { name: /Hoody Free.*Model|Model.*Hoody Free/ }));
    await screen.findByRole('button', { name: /^Claude.*Sign in/ }, SLOW);
    planIn = true;
    await openClaude(user);
    await waitFor(() => expect(screen.getByRole('button', { name: /Sonnet 5\.6.*Model/ })).toBeTruthy(), SLOW);
    expect(field).toHaveValue('say b');
    expect(order).toEqual([]);
  }, 45000);

  it('remembers the selected plan on remount and keeps the words across the list and Agent sign-in', async () => {
    claude = true;
    const user = userEvent.setup();
    setTarget(TARGET);
    const first = render(<Drawer />, { wrapper: CoreQueryProvider });
    const input = await screen.findByRole('textbox', { name: strings['ai.ask'] }, SLOW);
    await user.type(input, 'say b');
    await user.tab();
    const button = screen.getByRole('button', { name: /Hoody Free.*Model|Model.*Hoody Free/ });
    expect(screen.getAllByText('Model')[0]).toBeVisible();
    expect(button).toHaveFocus();
    await user.click(button);
    await pickSonnet(user);
    await waitFor(() => expect(button).toHaveFocus());
    expect(input).toHaveValue('say b');
    // The level stands beside its model in the list: every one the computer's agent names for it, and no other.
    await user.click(screen.getByRole('button', { name: /Sonnet 5\.6.*Model/ }));
    const levels = within(await screen.findByRole('group', { name: 'Thinking' }, SLOW)).getAllByRole('button');
    expect(levels.map((x) => x.textContent)).toEqual(['Default', 'Low', 'High']);
    await user.click(levels[2]!);
    await user.keyboard('{Escape}');
    expect(await screen.findByRole('button', { name: /Sonnet 5\.6.*Thinking: High/ }, SLOW)).toBeTruthy();
    await user.click(btn('ai.send'));
    await screen.findByText('Counts sign-ups.', undefined, SLOW);
    expect(input).toHaveValue('say b');
    expect(calls.find((c) => c.method === 'POST' && pathOf(c).endsWith('/sessions'))?.body).toMatchObject({
      model: 'claude-code/claude-sonnet-5-6', delegated_agent: 'claude', effort: 'high',
    });
    first.unmount();
    wire.wanted.length = 0;
    render(<Drawer />, { wrapper: CoreQueryProvider });
    expect(await screen.findByRole('button', { name: /Sonnet 5\.6.*Thinking: High/ }, SLOW)).toBeTruthy();
    expect(screen.getByRole('textbox', { name: strings['ai.ask'] })).toHaveValue('');
    expect(wire.wanted[0]).toEqual(['claude-code/claude-sonnet-5-6']);
    await user.click(screen.getByRole('button', { name: /Sonnet 5\.6.*Model/ }));
    await user.click(await screen.findByRole('option', { name: /Hoody Free/ }));
    expect(screen.queryByRole('button', { name: /Thinking:/ })).toBeNull();
  }, 45000);

  it('the agent signed out: Send signs it in, makes the session and sends the turn', async () => {
    const user = userEvent.setup();
    setTarget(TARGET);
    render(<Drawer />, { wrapper: CoreQueryProvider });
    await user.type(await screen.findByRole('textbox', { name: strings['ai.ask'] }, SLOW), 'say b');
    await waitFor(() => expect(btn('ai.send').hasAttribute('disabled')).toBe(false), SLOW);
    await user.click(btn('ai.send'));
    expect(await screen.findByText('Counts sign-ups.', undefined, SLOW)).toBeTruthy();
    expect(order).toEqual(['key', 'sign-in', 'session', 'turn']);
  });
});
