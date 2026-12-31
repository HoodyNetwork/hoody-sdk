// A hook written by the Agent: the model and the thinking level picked in the dialog are the ones in the create body
// (POST /sessions), also when the page is drawn anew before Start and the computer's list arrives only after the press.
// The list, the kept pick and the form are real; the network is answered here and the starter only records what it is handed.
// eslint-disable-next-line no-restricted-imports -- a router harness, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { queryClient, useCurrentComputer, useRealms } from '@core';
import { boot, onFetch, settle, type Call, type Reply } from '@core/test/env';
import { provideActiveConversations, type StartOpts, type StartState, type Starter } from '@kit';
import levels from '@kit/agent/ThinkLevel.strings.en.json';
import { afterEach, beforeEach, expect, it } from 'vitest';
// The provider's own create body (through @ask/io, the pages' one way into src/ask), to prove what this start sends.
import { createBody } from '@ask/io';
import { HOOKS_AGENT, HookAskDialog } from './HookAsk';
import strings from './HookAsk.strings.en.json';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const flush = async () => { for (let i = 0; i < 10; i++) await act(async () => { await settle(); }); };
const ready = { state: 'ready', via: 'stored_key', methods: ['api_key'], alternatives: {}, output_cap: true, shares_with: [] };

/** What GET /models waits for before it answers. */
let gate: Promise<void> = Promise.resolve();
async function answer(c: Call): Promise<Reply> {
  const path = new URL(c.url, 'https://hub.test').pathname;
  if (path.endsWith('/agent/version')) return { status: 200, body: { api_version: '1', session_protocol_version: 3, capabilities: ['computer_binding', 'session_effort'].map((name) => ({ name, supported: true, available: true })) } };
  if (path.endsWith('/agent/agents')) return { status: 200, body: { items: [{ name: 'general', is_configured_default: true, model: 'openai/gpt-4o' }] } };
  if (path.endsWith('/agent/providers')) return { status: 200, body: { providers: [
    { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', status: ready },
    { id: 'openai', prefix: 'openai/', display_name: 'OpenAI', status: ready },
  ] } };
  if (path.endsWith('/agent/models')) {
    await gate;
    return { status: 200, body: { models: [
      { spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' },
      { spec: 'openai/gpt-4o', display_name: 'GPT-4o', efforts: ['low', 'high'] },
      { spec: 'openai/gpt-5', display_name: 'GPT-5', efforts: ['low', 'medium', 'high'] },
    ] } };
  }
  return { status: 404, body: {} };
}

let starts: StartOpts[] = [];
function recordStarts() {
  let state: StartState = { door: { ok: true }, phase: { k: 'none' } };
  const subs = new Set<() => void>();
  const starter: Starter = {
    state: () => state,
    subscribe: (f) => { subs.add(f); return () => { subs.delete(f); }; },
    start: (_text, opts) => {
      starts.push(opts);
      state = { ...state, phase: { k: 'starting' } };
      for (const f of [...subs]) f();
      return true;
    },
    check: () => {},
    settle: () => false,
    release: () => {},
  };
  provideActiveConversations({ open: () => null, starter: () => starter });
}

function Host() {
  const target = useCurrentComputer();
  const realm = useRealms().selected;
  return target ? <HookAskDialog at={{ target, realm }} computer="atlas" scopes={['user', 'project', 'local']} onClose={() => {}} /> : null;
}
async function show() {
  const router = createRouter({ routeTree: createRootRoute({ component: Host }), history: createMemoryHistory({ initialEntries: ['/ai/rules'] }) });
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router as never} /></QueryClientProvider>);
    await router.load();
  });
  await flush();
  return screen.findByRole('dialog', { name: strings['ask.title'] });
}
/** The form's model field, pressed: the one model list. */
async function openList(dlg: HTMLElement) {
  await userEvent.click(within(dlg).getByRole('button', { name: /Model$/ }));
  return screen.findByRole('dialog', { name: 'Model' });
}
async function pickGpt5High(dlg: HTMLElement) {
  await userEvent.click(await within(await openList(dlg)).findByRole('option', { name: /GPT-5/ }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Model' })).toBeNull());
  const thinking = await within(await openList(dlg)).findByRole('group', { name: levels['tl.title'] });
  await userEvent.click(within(thinking).getByRole('button', { name: levels['tl.high'] }));
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Model' })).toBeNull());
}
async function send(dlg: HTMLElement) {
  await userEvent.type(within(dlg).getByRole('textbox', { name: new RegExp(`^${strings['ask.text']}`) }), 'Log changes');
  await userEvent.click(within(dlg).getByRole('button', { name: strings['ask.start'] }));
}
const body = () => createBody(R1, 'c1', { ...starts[0]!, helperGates: true });
const PICKED = { realm: R1, computer: 'c1', agent: HOOKS_AGENT, model: 'openai/gpt-5', effort: 'high' };

beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  gate = Promise.resolve();
  onFetch(answer);
  starts = [];
  recordStarts();
});
afterEach(() => { cleanup(); provideActiveConversations(null); });

it('the hook is written by the picked model at the picked level', async () => {
  const dlg = await show();
  await pickGpt5High(dlg);
  await send(dlg);
  await waitFor(() => expect(starts).toHaveLength(1));
  expect(body()).toMatchObject(PICKED);
});

it('drawn anew, with the list read only after Start was pressed: still the picked model and level', async () => {
  await pickGpt5High(await show());
  cleanup();
  queryClient.clear();
  let arrive = () => {};
  gate = new Promise<void>((done) => { arrive = done; });
  await send(await show());
  await act(async () => { arrive(); });
  await waitFor(() => expect(starts).toHaveLength(1));
  expect(body()).toMatchObject(PICKED);
});
