// New Bot's model chooser on a computer whose agent lists Claude Code, through the shell (Bots and AI mounted in the app's
// router, as the app mounts them). Anthropic's setup step offers "Use your Claude plan" beside "Use an API key". A Bot's own
// model cannot run on a Claude plan (its rules take no Claude Code model), so the key stays the chosen way; the plan way
// says what a Bot can do with the plan (its helpers run in Claude Code: Settings, Helpers) and its button is the real
// setup: the trip to the AI page's connect drawer at Anthropic, opened on the plan, with Go back to the drawer.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { act, render, screen, userEvent, waitFor, within } from '@app/testing';
import { loadCoreRules } from '@app/fixtures';
import type * as Core from '@core';
import { agent, answers, bootFixtureCore, capture, containersRoute, CoreQueryProvider, fixtureWorld, handoff, queryClient, reply, type providers } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness mounting the app's router with the shell, not page code
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import setupStrings from '@kit/pickers/ProviderSetup.strings.en.json';
// eslint-disable-next-line hub/page-boundaries -- a round-trip test mounting Bots and AI in the app's router, not page code
import { buildRouter } from '../../app/router';
// eslint-disable-next-line hub/page-boundaries -- a round-trip test mounting Bots and AI in the app's router, not page code
import aiPage from '../ai/page';
// eslint-disable-next-line hub/page-boundaries -- a round-trip test mounting Bots and AI in the app's router, not page code
import aiStrings from '../ai/strings.en.json';
import page from './page';
import strings from './strings.en.json';

type Settled = providers.Settled<unknown>;
const ok = (body: unknown): Settled => ({ ok: true, body });
const none = () => Promise.resolve<Settled>({ ok: false, err: { kind: 'failed', code: 'unexpected', status: 500, retryAfter: null, details: {} } });
const BOT_COMPUTER = 'c-cinder';
const SLOW = { timeout: 8000 };
const W = vi.hoisted(() => ({ claude: true, asked: 0 }));

// The Bot computer's catalogue: Hoody AI ready, Anthropic needing a key (the agent names its one method, the API key).
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  const st = (state: string, via: string, methods: string[]) => ({ state, via, methods, alternatives: {}, output_cap: true, shares_with: [] });
  const api = (): providers.ProvidersApi => ({
    version: () => Promise.resolve(ok({ capabilities: [] })),
    providers: () => Promise.resolve(ok({ providers: [
      { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', status: st('ready', 'included', []) },
      { id: 'anthropic', prefix: 'anthropic/', display_name: 'Anthropic', status: st('needs_key', 'stored_key', ['api_key']) },
    ] })),
    models: (q: { ready?: boolean } = {}) => Promise.resolve(ok({ models: q.ready ? [{ spec: 'hoody-ai/hoody-free' }] : [{ spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' }, { spec: 'anthropic/claude-sonnet', display_name: 'Claude Sonnet' }] })),
    provider: none, auth: () => Promise.resolve(ok({ auth: { ready: false, api_key_stored: false } })),
    catalogue: none as never,
    oauthPoll: none, pkcePoll: none, pkceStart: none, pkceCode: none, pkceCancel: none,
    keyPut: none, keyDelete: none, authTest: none, authDefault: none, oauthStart: none, oauthCancel: none, signOut: none,
  });
  return { ...real, providers: { ...real.providers, providersApi: () => api() } };
});

beforeAll(async () => {
  await import('./view');
  // eslint-disable-next-line hub/page-boundaries -- warms the AI page's lazy view for this round-trip test, not page code
  await import('../ai/tab');
}, 60_000);

const shellComputers = reply(containersRoute, () => {
  const realm = capture().realm;
  const world = fixtureWorld.computers.filter((c) => realm === 'all' || c.realm_ids.includes(realm));
  const cinder = { id: BOT_COMPUTER, name: 'cinder', status: 'running', project_id: 'p-fixture', server_name: 'a2 Ashburn', realm_ids: [realm] };
  return { status: 200, body: { data: { computers: [...world, cinder] } } };
});
// The agent's Claude Code report, the one evidence of the plan: it lists Claude Code (not signed in yet), or it does not.
const claudeReport = reply(agent.agentRoutes.acp, () => {
  W.asked++;
  return (W.claude ? answers.ok({ status: 'ok', report: { agents: [{ name: 'claude', installed: true, install_state: 'ok', logged_in: 'logged_out', enabled: false, startable: false, login_verified: false }] } }) : answers.ok({ status: 'ok', report: { agents: [] } }));
});

async function openAnthropicSetup(claude: boolean) {
  W.claude = claude;
  W.asked = 0;
  const rules = await loadCoreRules(['bots', 'ai'], null);
  bootFixtureCore({ rules: [shellComputers, claudeReport, ...rules] });
  queryClient.clear();
  handoff.removeHandoff(BOT_COMPUTER);
  const router = buildRouter([page, aiPage], { queryClient, shell: true, history: createMemoryHistory({ initialEntries: [`/bots?drawer=new&initial=${BOT_COMPUTER}`] }) });
  await act(async () => {
    render(
      <CoreQueryProvider>
        <RouterProvider router={router} />
      </CoreQueryProvider>,
    );
    await router.load();
  });
  const d = await screen.findByRole('dialog', { name: strings['newBot.title'] }, SLOW);
  // The Claude Code read is the chooser's: nothing is asked while the drawer shows its form.
  await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
  expect(W.asked, 'no Claude Code read before the chooser opens').toBe(0);
  await userEvent.click(within(d).getByRole('button', { name: strings['newBot.model.changeName'] }));
  await userEvent.click(await within(d).findByRole('button', { name: 'Anthropic' }, SLOW));
  return { router, d };
}
const S = setupStrings as Record<string, string>;
const words = (key: string) => (content: string) => content.includes(S[key]!.replace('{{computer}}', 'cinder'));

describe('New Bot: Anthropic in the model chooser on a computer with Claude Code', () => {
  it('offers the Claude plan beside the key, says what a Bot can do with it, and its button is the real setup', async () => {
    const { router, d } = await openAnthropicSetup(true);
    expect(await within(d).findByText('Needs setup · Claude plan or API key', undefined, SLOW)).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: 'Set up Anthropic' }));
    // Both ways, the key chosen: it is the way that works for a Bot's own model.
    const plan = within(d).getByRole('radio', { name: new RegExp(`^${S['ps.how.plan']}`) });
    expect(within(d).getByRole('radio', { name: new RegExp(`^${S['ps.how.key']}`) })).toBeChecked();
    expect(within(d).getByLabelText(/Anthropic API key/)).toBeInTheDocument();
    await userEvent.click(plan);
    expect(within(d).getByText(words('plan.helpers'))).toBeInTheDocument();
    expect(within(d).getByText(words('plan.keyHere'))).toBeInTheDocument();
    expect(within(d).queryByText(words('plan.where')), 'a way to the AI page exists: a button, not words').toBeNull();
    // The setup: the AI page's connect drawer at Anthropic, on the plan, with the trip's band and Go back.
    await userEvent.click(within(d).getByRole('button', { name: S['plan.go'] }));
    await waitFor(() => expect(router.state.location.pathname.startsWith('/ai')).toBe(true), SLOW);
    const connect = await screen.findByRole('dialog', { name: aiStrings['connect.titleFor'].replace('{{provider}}', 'Anthropic') }, SLOW);
    expect(await within(connect).findByRole('radio', { name: new RegExp(`^${aiStrings['connect.plan']}`) }, SLOW)).toBeChecked();
    const band = aiStrings['ho.band'].replace('{{origin}}', strings['newBot.title']).replace('{{computer}}', 'cinder');
    expect((await screen.findAllByText(band, undefined, SLOW)).length).toBeGreaterThan(0);
    expect(within(connect).getByRole('button', { name: aiStrings['ho.back'] })).toBeInTheDocument();
    expect(capture().target?.container.id, 'the shell shows the Bot computer').toBe(BOT_COMPUTER);
  }, 60_000);

  it('the agent lists no Claude Code: Anthropic is the key alone', async () => {
    const { d } = await openAnthropicSetup(false);
    expect(await within(d).findByText('Needs setup · API key', undefined, SLOW)).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: 'Set up Anthropic' }));
    expect(within(d).getByLabelText(/Anthropic API key/)).toBeInTheDocument();
    expect(within(d).queryByRole('radio', { name: new RegExp(`^${S['ps.how.plan']}`) })).toBeNull();
  }, 60_000);

  it('closed from the chooser and opened again: the new opening starts on its form and asks no Claude Code read of the last computer', async () => {
    const { router, d } = await openAnthropicSetup(true);
    await waitFor(() => expect(W.asked).toBeGreaterThan(0), SLOW);
    // Close the drawer while the chooser shows (nothing typed: it closes at once).
    await userEvent.click(within(d).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['newBot.model.pick'] })).toBeNull(), SLOW);
    const before = W.asked;
    await act(async () => { await router.navigate({ href: `/bots?drawer=new&initial=${BOT_COMPUTER}` } as never); });
    await screen.findByRole('dialog', { name: strings['newBot.title'] }, SLOW);
    await act(async () => { await new Promise((r) => setTimeout(r, 100)); });
    expect(W.asked, 'the form asks nothing; only the chooser does').toBe(before);
  }, 60_000);

});
