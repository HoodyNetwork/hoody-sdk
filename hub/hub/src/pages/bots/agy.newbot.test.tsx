// Vitest: Google's models in New Bot, beside Claude's and by their own names, without anything being picked first; the plan is
// switched on for the Bot's realm by the press, and the Bot is made on it (delegated_agent antigravity). Only the network is
// made up. Before it is signed in, Gemini is one row: plan.walk.live.test.tsx and kit/pickers/planRows.test.ts.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, userEvent, waitFor } from '@app/testing';
import { CoreQueryProvider, plan, queryClient } from '@core';
import { boot, calls, onFetch, type Reply } from '@core/test/env';
import { describe, expect, it } from 'vitest';
import { registerTargets, type Computer } from './data';
import { NewBotDrawer } from './parts/NewBotDrawer';
import strings from './strings.en.json';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const SLOW = { timeout: 15_000 };
const atlas = { id: 'c1', name: 'Atlas', server: 'srv-c1', flag: '', state: 'running', listState: 'ok', suspended: 0, hasMore: false, realmIds: [R1] } as unknown as Computer;

function computer(on: { google: boolean }) {
  const row = (name: string, over: Record<string, unknown>) => ({ name, installed: true, install_state: 'ok', logged_in: 'logged_out', enabled: false, startable: true, setup_user: 'ada', install_hint: '', login_hint: '', ...over });
  onFetch((c): Reply => {
    const p = new URL(c.url, 'https://base.test').pathname;
    const a = p.includes('/api/v1/agent/') ? p.slice(p.indexOf('/api/v1/agent/') + '/api/v1/agent'.length) : '';
    const ok = (body: unknown): Reply => ({ status: 200, body });
    if (a === '/version') return ok({ version: '9.9.9', capabilities: [{ name: 'bot_backend', supported: true, available: true }] });
    if (a === '/acp/agents') return ok({
      status: 'ok', report: { agents: [row('claude', {}), row('antigravity', { logged_in: 'logged_in', enabled: on.google })] },
      claude_code: { models: [], aliases: [], efforts: [] }, antigravity: { models: [{ id: 'gemini-made-up', display_name: 'Gemini Made Up' }], efforts: ['low'], tier: null, quota: null, importable: false },
    });
    if (a === '/acp/agents/antigravity/enabled') {
      on.google = c.body.enabled === true;
      return ok({ status: 'ok' });
    }
    if (a === '/providers') return ok({ providers: [{ id: 'hoody-ai', prefix: 'hoody-ai/', status: { state: 'ready', via: 'included', methods: [] } }] });
    if (a === '/models') return ok({ models: [{ spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' }] });
    if (a === '/bots' && c.method === 'POST') return ok({ id: c.body.id, uid: 'u-1', name: c.body.name, realm: R1, model: c.body.model, backend: 'acp', delegated_agent: 'antigravity', delegated_model: c.body.delegated_model, revision: 1 });
    return { status: 404, body: { code: 'not_found', message: 'x' } };
  });
}

describe('New Bot: Google\'s models', () => {
  it.each([['signed in, never switched on: switched on once', false, 1], ['on already: nothing is pressed', true, 0]])('%s, then the Bot is made on the model picked', async (_n, google, presses) => {
    boot({ realm: R1 });
    plan.endPlanJobs();
    queryClient.clear();
    computer({ google });
    registerTargets([{ id: 'c1', project_id: 'p-1', server_name: 'srv-c1' }]);
    const opened: string[] = [];
    const ui = <NewBotDrawer open onClose={() => undefined} computers={[atlas]} realms={[]} bots={[]} models={[]} offer={undefined} initialComputer="c1" onOpenBot={(k) => opened.push(k)} />;
    const router = createRouter({ routeTree: createRootRoute({ component: () => ui }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
    await act(async () => {
      render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
      await router.load();
    });
    await userEvent.click(await screen.findByRole('radio', { name: 'Gemini Made Up' }, SLOW));
    const puts = () => calls.filter((c) => c.method === 'PUT' && c.url.includes('/acp/agents/antigravity/enabled'));
    await waitFor(() => expect(puts()).toHaveLength(presses), SLOW);
    await userEvent.click(screen.getByRole('button', { name: strings['newBot.create'] }));
    await waitFor(() => expect(opened).toHaveLength(1), SLOW);
    const made = calls.filter((c) => c.method === 'POST' && c.url.includes('/bots'));
    expect(made.map((c) => c.body)).toEqual([expect.objectContaining({ backend: 'acp', delegated_agent: 'antigravity', delegated_model: 'gemini-made-up', model: 'hoody-ai/hoody-free' })]);
    expect(puts()).toHaveLength(presses);
  }, 40_000);
});
