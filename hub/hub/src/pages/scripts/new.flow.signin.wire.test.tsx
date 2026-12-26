// Vitest (New script, the AI way) on core's real wire: Build it on a computer whose agent is signed out signs the agent in and
// then sends the build, in that one press. Real: the page, its reads, the sign-in and its proof, the draft's record and the
// writer with every check it makes between the session and the turn. Replaced: fetch (one computer, played below), the maker of
// the sign-in key (it answers a word, no key), and how the page test boots core (live, not on fixtures).
// What is pinned: the order key, sign-in, session, turn; the draft is recorded for the owner the agent names after the sign-in,
// never for the stand-in a draft holds while the agent is signed out; and what stops the turn still does: another computer
// shown, or the draft discarded, while the session is being made. Its neighbours go through too: "Ask the assistant to fix it"
// on the Check step (its press signs nothing in), and the AI drawer of a script (its Send signs in, then asks).
import { act, render, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { CoreQueryProvider, queryClient, type DraftRecord, type Target } from '@core';
import { setTarget } from '@core/ctx';
import { boot, calls, GATEWAY_VERSION, onFetch, R1, settle, TARGET, UID, type Call, type Reply } from '@core/test/env';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const wire = vi.hoisted(() => ({ boot: (): void => undefined }));
vi.mock('@core', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  return { ...real, bootFixtureCore: () => { wire.boot(); return { setExtraDelay: () => undefined }; } };
});

import page from './page';
import { useOverview } from './data';
import { clearDrafts } from './new/draft';
import { mintDraft } from './new/Flow';
import { clearScriptStore } from './new/flowfix';
import { discardDraft, readDraftRecord } from './new/records';
import { AiDrawer } from './parts/AiDrawer';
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
/** Runs while the session is being made: what a person, or another tab, does in between. */
let onSession: (() => Promise<void>) | null = null;

// The Hoody API's own calls are relative to the page's address; a computer's are whole addresses.
const pathOf = (c: Call): string => new URL(c.url, 'https://hub.test').pathname;
const answer = async (c: Call): Promise<Reply> => {
  const p = pathOf(c);
  const agent = p.replace('/api/v1/agent', '');
  const ok = (body: unknown): Reply => ({ status: 200, body });
  if (p.startsWith('/api/v1/agent/')) {
    if (agent === '/version') return ok(GATEWAY_VERSION);
    if (agent === '/hoody/auth/status') return ok(signedIn ? READY : { auth_active: false });
    if (agent === '/hoody/auth/bootstrap') { order.push('sign-in'); signedIn = true; return ok({ ok: true }); }
    if (agent === '/script-instances') return ok({ instances: [] });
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
  await user.click(btn('flow.where.build'));
  return user;
}

const maxMs = timing.maxMs, everyMs = timing.everyMs;
beforeEach(async () => {
  order = [];
  signedIn = false;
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
    const user = await pressBuild();
    expect(await screen.findByText(strings['flow.built.ready'], undefined, SLOW)).toBeTruthy();
    expect(order).toEqual(['session', 'turn']);
    await user.click(btn('flow.built.checkIt'));
    await user.click(await screen.findByRole('button', { name: strings['flow.check.fix'] }, SLOW));
    expect(await screen.findByText(strings['flow.built.ready'], undefined, SLOW)).toBeTruthy();
    expect(order).toEqual(['session', 'turn', 'session', 'turn']);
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
