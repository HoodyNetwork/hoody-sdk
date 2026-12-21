// New Bot's model chooser on a computer whose agent lists Claude Code, through the shell (Bots and AI mounted in the app's
// router, as the app mounts them). Anthropic's setup step offers "Use your Claude account" beside "Use an API key". The key
// stays the chosen way for a model from the list; the account card says what it runs through (Claude Code on the Bot's
// computer) and its state, and its Sign in is the real setup: the trip to the AI page's Claude Code section, with Go back
// to the drawer.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { act, render, screen, userEvent, waitFor, within } from '@app/testing';
import { loadCoreRules } from '@app/fixtures';
import type * as Core from '@core';
import { agent, answers, bootFixtureCore, capture, containersRoute, CoreQueryProvider, fixtureWorld, handoff, queryClient, reply, type providers } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness mounting the app's router with the shell, not page code
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import mcStrings from '@kit/pickers/ModelChooser.strings.en.json';
import setupStrings from '@kit/pickers/ProviderSetup.strings.en.json';
// eslint-disable-next-line hub/page-boundaries -- a round-trip test mounting Bots and AI in the app's router, not page code
import { buildRouter } from '../../app/router';
// eslint-disable-next-line hub/page-boundaries -- a round-trip test mounting Bots and AI in the app's router, not page code
import aiPage from '../ai/page';
// eslint-disable-next-line hub/page-boundaries -- a round-trip test mounting Bots and AI in the app's router, not page code
import aiStrings from '../ai/strings.en.json';
import fixtures from './fixtures';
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
  const cinder = { id: BOT_COMPUTER, name: 'cinder', status: 'running', project_id: 'p-fixture', server_name: 'a2', server: { name: 'a2', city: 'Ashburn', display_name: fixtureWorld.servers[2]!.display_name }, realm_ids: [realm] };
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
  (fixtures.states.many as { leadCap?: { data: boolean } }).leadCap = { data: claude };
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

describe('New Bot: Anthropic in the model chooser on a computer with Claude Code', () => {
  it('offers the Claude account beside the key and routes setup to the AI page with Go back', async () => {
    const { router, d } = await openAnthropicSetup(true);
    expect(await within(d).findByText(`Needs setup · ${mcStrings['dir.how.anthropic']}`, undefined, SLOW)).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: 'Set up Anthropic' }));
    // Both ways, the key chosen: it is the way that works for a Bot's own model.
    const account = within(d).getByRole('radio', { name: new RegExp(`^${mcStrings['mc.account.claude']}`) });
    expect(within(d).getByRole('radio', { name: new RegExp(`^${S['ps.how.key']}`) })).toBeChecked();
    expect(within(d).getByLabelText(/Anthropic API key/)).toBeInTheDocument();
    // What a Bot can do with the account is said on its card: it runs through Claude Code on the Bot's computer, signed out there.
    expect(account).toHaveAccessibleName(`${mcStrings['mc.account.claude']} ${mcStrings['mc.via.claude'].replace('{{computer}}', 'cinder')}\n${mcStrings['mc.account.signedOut']}`);
    await userEvent.click(account);
    // A way to the AI page exists: a button, not words naming the place.
    expect(within(d).queryByText(S['plan.where']!)).toBeNull();
    // Signed-out Claude account offers Sign in, which is the real setup: the AI page's Claude Code section, with Go back.
    await userEvent.click(await within(d).findByRole('button', { name: mcStrings['mc.account.sign'] }, SLOW));
    await waitFor(() => expect(router.state.location.pathname).toBe('/ai/models'), SLOW);
    expect(new URLSearchParams(router.state.location.searchStr).get('section')).toBe('claude');
    // The section shown is the Claude plan's own: its description names the plan and Claude Code on this computer.
    expect(await screen.findByText(aiStrings['sec.claudeDesc'], undefined, SLOW)).toBeInTheDocument();
    const band = aiStrings['ho.band'].replace('{{origin}}', strings['newBot.title']).replace('{{computer}}', 'cinder');
    expect((await screen.findAllByText(band, undefined, SLOW)).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: aiStrings['ho.back'] })).toBeInTheDocument();
    expect(capture().target?.container.id, 'the shell shows the Bot computer').toBe(BOT_COMPUTER);
  }, 60_000);

  it('the agent lists no bot_backend: Anthropic is the key alone', async () => {
    try {
      const { d } = await openAnthropicSetup(false);
      expect(await within(d).findByText('Needs setup · API key', undefined, SLOW)).toBeInTheDocument();
      await userEvent.click(within(d).getByRole('button', { name: 'Set up Anthropic' }));
      expect(within(d).getByLabelText(/Anthropic API key/)).toBeInTheDocument();
      expect(within(d).queryByRole('radio', { name: new RegExp(`^${mcStrings['mc.account.claude']}`) })).toBeNull();
    } finally {
      (fixtures.states.many as { leadCap?: { data: boolean } }).leadCap = { data: true };
    }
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
