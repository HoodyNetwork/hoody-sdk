// A workflow written by an agent: the model and the thinking level picked in the drawer are the ones in the create body
// (POST /sessions). The list, the kept pick and the drawer are real; the network is answered here and the starter only records.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
// eslint-disable-next-line no-restricted-imports -- a test harness, not page code
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness for the links this drawer draws
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createBody } from '@ask/io';
import { boot, onFetch, R1, type Call, type Reply } from '@core/test/env';
import { provideActiveConversations, type StartOpts, type StartState, type Starter } from '@kit';
import levels from '@kit/agent/ThinkLevel.strings.en.json';
import { createCreateAttempts } from './createAttempts';
import { parseWorkflows } from './logic';
import { NewWorkflow } from './New';
import strings from './New.strings.en.json';

const ready = { state: 'ready', via: 'stored_key', methods: ['api_key'], alternatives: {}, output_cap: true, shares_with: [] };
function answer(c: Call): Reply {
  const path = new URL(c.url, 'https://hub.test').pathname;
  if (path.endsWith('/agent/version')) return { status: 200, body: { api_version: '1', session_protocol_version: 3, capabilities: ['computer_binding', 'session_effort'].map((name) => ({ name, supported: true, available: true })) } };
  if (path.endsWith('/agent/agents')) return { status: 200, body: { items: [{ name: 'general', is_configured_default: true, model: 'openai/gpt-4o' }] } };
  if (path.endsWith('/agent/providers')) return { status: 200, body: { providers: [
    { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', status: ready },
    { id: 'openai', prefix: 'openai/', display_name: 'OpenAI', status: ready },
  ] } };
  if (path.endsWith('/agent/models')) return { status: 200, body: { models: [
    { spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' },
    { spec: 'openai/gpt-4o', display_name: 'GPT-4o', efforts: ['low', 'high'] },
    { spec: 'openai/gpt-5', display_name: 'GPT-5', efforts: ['low', 'medium', 'high'] },
  ] } };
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

async function mount() {
  const store = createCreateAttempts();
  const root = createRootRoute({
    component: () => (
      <NewWorkflow computer="box" realm={null} listed={parseWorkflows({ items: [] }, { hiddenCap: false })} onClose={() => {}} onCreated={() => {}} store={store}
        makeApi={() => ({
          create: () => Promise.resolve({ ok: true, body: { output: 'created', is_error: false } }),
          get: () => Promise.resolve({ ok: false, err: { kind: 'pending', code: '', status: 0, notApplied: false } }),
        })} />
    ),
  });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ['/ai/workflows'] }) });
  render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router as never} /></QueryClientProvider>);
  await screen.findByRole('dialog');
}
/** The drawer's model field, pressed once it shows the computer's default: the one model list. */
async function openList() {
  await userEvent.click(await screen.findByRole('button', { name: /^GPT.*Model$/ }));
  return screen.findByRole('dialog', { name: 'Model' });
}
const listGone = () => waitFor(() => expect(screen.queryByRole('dialog', { name: 'Model' })).toBeNull());

beforeEach(() => { boot({ realm: R1 }); onFetch(answer); starts = []; recordStarts(); });
afterEach(() => { cleanup(); provideActiveConversations(null); });

it('the workflow is written by the picked model at the picked level', async () => {
  await mount();
  await userEvent.click(await within(await openList()).findByRole('option', { name: /GPT-5/ }));
  await listGone();
  const thinking = await within(await openList()).findByRole('group', { name: levels['tl.title'] });
  await userEvent.click(within(thinking).getByRole('button', { name: levels['tl.low'] }));
  await userEvent.keyboard('{Escape}');
  await listGone();
  await userEvent.type(screen.getByRole('textbox', { name: new RegExp(strings['new.ai.ask'].replace('?', '\\?')) }), 'run my tests');
  await userEvent.click(screen.getByRole('button', { name: strings['new.ai.write'] }));
  await waitFor(() => expect(starts).toHaveLength(1));
  expect(createBody(R1, 'c1', { ...starts[0]!, helperGates: true })).toMatchObject({
    realm: R1, computer: 'c1', agent: 'workflow-editor', model: 'openai/gpt-5', effort: 'low',
  });
});
