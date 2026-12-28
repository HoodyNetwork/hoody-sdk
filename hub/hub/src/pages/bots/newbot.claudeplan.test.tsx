// New Bot's Claude row through the shell (Bots and AI mounted in the app's router, as the app mounts them): on a computer whose
// agent can run Claude it is the person's plan and its sign-in opens under the row; on one that cannot, it is a key, and the
// field opens in the row the same way. Neither leaves New Bot, and a key being saved holds the drawer.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { act, render, screen, userEvent, waitFor, within } from '@app/testing';
import { loadCoreRules } from '@app/fixtures';
import type * as Core from '@core';
import { agent, answers, bootFixtureCore, capture, containersRoute, CoreQueryProvider, fixtureWorld, handoff, plan, queryClient, reply, type providers } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness mounting the app's router with the shell, not page code
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import overlayStrings from '@kit/overlays/strings.en.json';
import pickStrings from '@kit/pickers/ModelPick.strings.en.json';
import signStrings from '@kit/pickers/PlanSignIn.strings.en.json';
import setupStrings from '@kit/pickers/ProviderSetup.strings.en.json';
import { PLAN_STEP } from '@kit/pickers/usePlanStep';
// eslint-disable-next-line hub/page-boundaries -- a round-trip test mounting Bots and AI in the app's router, not page code
import { buildRouter } from '../../app/router';
// eslint-disable-next-line hub/page-boundaries -- a round-trip test mounting Bots and AI in the app's router, not page code
import aiPage from '../ai/page';
import fixtures from './fixtures';
import page from './page';
import strings from './strings.en.json';

type Settled = providers.Settled<unknown>;
const ok = (body: unknown): Settled => ({ ok: true, body });
const none = () => Promise.resolve<Settled>({ ok: false, err: { kind: 'failed', code: 'unexpected', status: 500, retryAfter: null, details: {} } });
const BOT_COMPUTER = 'c-cinder';
const SLOW = { timeout: 8000 };
const W = vi.hoisted(() => ({ claude: true, in: false, asked: 0, unnamed: 0, unread: false, fails: 0, put: null as (() => Promise<Settled>) | null, late: (_n: number): boolean => false, models: null as Promise<void> | null }));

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
    models: (q: { ready?: boolean } = {}) => (W.models ?? Promise.resolve()).then(() => ok({ models: q.ready ? [{ spec: 'hoody-ai/hoody-free' }] : [{ spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' }, { spec: 'anthropic/claude-sonnet', display_name: 'Claude Sonnet' }] })),
    provider: none, auth: () => Promise.resolve(ok({ auth: { ready: false, api_key_stored: false } })),
    catalogue: none as never,
    oauthPoll: none, pkcePoll: none, pkceStart: none, pkceCode: none, pkceCancel: none,
    keyPut: () => (W.put ?? none)(), keyDelete: none, authTest: none, authDefault: none, oauthStart: none, oauthCancel: none, signOut: none,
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
  if (W.unread || W.asked === W.fails) return answers.refused(500, 'internal_error');
  // `late`: this answer does not know of the sign-in yet.
  const isIn = W.in && !W.late(W.asked);
  return (W.claude ? answers.ok({ status: 'ok', report: { agents: [{ name: 'claude', installed: true, install_state: 'ok', logged_in: isIn ? 'logged_in' : 'logged_out', enabled: isIn, startable: isIn, login_verified: isIn }] }, claude_code: { models: isIn && W.unnamed > 0 && W.unnamed-- > 0 ? [] : [{ id: 'claude-opus-5-6', label: 'Claude Opus 5.6' }, { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' }], aliases: [], efforts: [] } }) : answers.ok({ status: 'ok', report: { agents: [] } }));
});

/** New Bot on a computer whose agent can run Claude (`claude`), or only take its key. */
async function openNewBot(claude: boolean, unread = false, models: Promise<void> | null = null) {
  W.claude = claude;
  W.late = () => false;
  W.models = models;
  W.asked = 0;
  W.in = false;
  W.unnamed = 0;
  W.unread = unread;
  W.fails = 0;
  plan.endPlanJobs();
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
  if (!models) await within(d).findByRole('button', { name: pickStrings['row.more'] }, SLOW);
  return { router, d };
}
/** Every word of a sign-in that the drawer shows after the sign-in was done here. */
function backToSignIn() {
  const seen = new Set<string>();
  let done = false;
  const look = () => {
    if (!done) return;
    const text = document.querySelector('[role=dialog]')?.textContent ?? '';
    for (const w of [strings['newbot.signFirst'], pickStrings['row.signClaude'], signStrings['sign.claude'], signStrings['work.link']]) if (text.includes(w)) seen.add(w);
  };
  const watch = new MutationObserver(look);
  watch.observe(document.body, { subtree: true, childList: true, characterData: true });
  const off = plan.onPlanReady(() => { done = true; });
  return { seen, isDone: () => done, end: () => { watch.disconnect(); off(); } };
}
const inRow = (d: HTMLElement) => within(d).getByRole('radio', { name: 'Claude' }).closest('[data-choice]');

describe('New Bot: the Claude row', () => {
  it('the agent can run it: not signed in, the row says so, and the press opens its sign-in in the row; New Bot is not left', async () => {
    const { router, d } = await openNewBot(true);
    const row = within(d).getByRole('radio', { name: 'Claude' });
    expect(row).toHaveAccessibleDescription(pickStrings['row.signClaude']);
    expect(W.asked, 'read once with the models, nothing else before a press').toBe(1);
    await userEvent.click(row);
    expect(inRow(d)).toContainElement(await within(d).findByText(signStrings['runs.claude'].replace('{{computer}}', 'cinder'), undefined, SLOW));
    expect(within(d).queryByLabelText(/Anthropic API key/)).toBeNull();
    expect(router.state.location.pathname).toBe('/bots');
    expect(screen.queryByRole('dialog', { name: strings['newBot.model.pick'] })).toBeNull();
  }, 60_000);

  /** Signed in: the plan's models stand there, its first choice (the newest Claude Opus) selected, and Create is free at once. */
  const opusStands = async (d: HTMLElement, timeout = SLOW.timeout) => {
    await waitFor(() => expect(within(d).getByRole('radio', { name: 'Claude Opus 5.6' })).toBeChecked(), { timeout });
    expect(within(d).getByRole('radio', { name: 'Claude Haiku 5.5' })).not.toBeChecked();
    expect(within(d).queryByRole('radio', { name: 'Claude' })).toBeNull();
    expect(within(d).queryByText(pickStrings['row.pick'].replace('{{name}}', 'Claude'))).toBeNull();
    await waitFor(() => {
      expect(within(d).getByRole('button', { name: strings['newBot.create'] })).toBeEnabled();
      expect(within(d).getByRole('button', { name: strings['newBot.create'] })).not.toHaveAttribute('aria-disabled', 'true');
    }, SLOW);
  };

  it('signed in after the press: its models stand there, the newest Claude Opus is selected and Create is free; another can be picked', async () => {
    const { d } = await openNewBot(true);
    W.in = true;
    await userEvent.click(within(d).getByRole('radio', { name: 'Claude' }));
    expect(within(d).queryByText(/Claude Opus/)).toBeNull();
    await opusStands(d);
    await userEvent.click(within(d).getByRole('radio', { name: 'Claude Haiku 5.5' }));
    expect(within(d).getByRole('radio', { name: 'Claude Haiku 5.5' })).toBeChecked();
    // The next reads take nothing back.
    act(() => { window.dispatchEvent(new Event('focus')); });
    await act(async () => { await new Promise((r) => setTimeout(r, 500)); });
    expect(within(d).getByRole('radio', { name: 'Claude Haiku 5.5' })).toBeChecked();
    expect(within(d).getByRole('button', { name: strings['newBot.create'] })).toBeEnabled();
  }, 60_000);

  it('signed in, and the plan names its models only in a later read: Create waits, disabled, then Claude Opus is selected and it is free', async () => {
    const { d } = await openNewBot(true);
    W.in = true;
    W.unnamed = 4;
    await userEvent.click(within(d).getByRole('radio', { name: 'Claude' }));
    expect(await within(d).findByText(signStrings['done.claude'], undefined, SLOW)).toBeInTheDocument();
    expect(await within(d).findByText(signStrings['models.claude'], undefined, SLOW)).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: strings['newBot.create'] })).toHaveAttribute('aria-disabled', 'true');
    expect(within(d).getByRole('button', { name: strings['newBot.create'] })).toHaveAccessibleDescription(signStrings['wait.claude']);
    await opusStands(d, 15_000);
  }, 60_000);

  it('one read fails while the names are awaited: the reading goes on, and they come to stand there', async () => {
    const { d } = await openNewBot(true);
    W.in = true;
    W.unnamed = 6;
    W.fails = 4;
    await userEvent.click(within(d).getByRole('radio', { name: 'Claude' }));
    expect(await within(d).findByText(signStrings['models.claude'], undefined, SLOW)).toBeInTheDocument();
    await waitFor(() => expect(W.asked).toBeGreaterThan(4), { timeout: 15_000 });
    await opusStands(d, 20_000);
  }, 60_000);

  it('only Claude pressed, and its state could not be read: Create makes nothing, the button asks for the pick, and the row can look again', async () => {
    const { d } = await openNewBot(true, true);
    const pickOne = strings['newbot.pickModel'].replace('{{name}}', 'Claude');
    await userEvent.click(await within(d).findByRole('radio', { name: 'Claude' }, SLOW));
    expect(await within(d).findByRole('button', { name: 'Try again' }, SLOW)).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: strings['newBot.create'] })).toBeNull();
    await userEvent.click(within(d).getByRole('button', { name: pickOne }));
    expect(within(d).getByRole('button', { name: pickOne }), 'nothing was made').toBeInTheDocument();
  }, 60_000);

  describe('signed in here: nothing goes back to the sign-in', () => {
    const getting = signStrings['models.claude'];
    /** What goes on is said ONCE, in the part under the row: the row says whose plan it is, and the button keeps its word and waits. */
    const allGetting = async (d: HTMLElement) => {
      expect(inRow(d)).toContainElement(await within(d).findByText(getting, undefined, SLOW));
      expect(d.textContent?.split(getting)).toHaveLength(2);
      expect(within(d).getByRole('radio', { name: 'Claude' })).toHaveAccessibleDescription(pickStrings['row.claude']);
      expect(within(d).getByRole('button', { name: strings['newBot.create'] })).toHaveAttribute('aria-disabled', 'true');
      expect(inRow(d)).toHaveTextContent(signStrings['done.claude']);
    };

    it('a read that began before it and ends after it takes nothing back', async () => {
      let answer: () => void = () => undefined;
      const { d } = await openNewBot(true, false, new Promise<void>((r) => { answer = r; }));
      await waitFor(() => expect(within(d).getByRole('radio', { name: 'Claude' })).toHaveAccessibleDescription(pickStrings['row.signClaude']), SLOW);
      const back = backToSignIn();
      try {
        W.in = true;
        await userEvent.click(within(d).getByRole('radio', { name: 'Claude' }));
        await waitFor(() => expect(back.isDone()).toBe(true), SLOW);
        await allGetting(d);
        await act(async () => { answer(); });
        await opusStands(d);
        expect([...back.seen]).toEqual([]);
      } finally {
        back.end();
      }
    }, 60_000);

    it('two reads after it that do not know of it yet, and a return to the tab in between: read again, and the models come by themselves', async () => {
      const { d } = await openNewBot(true);
      const back = backToSignIn();
      try {
        W.in = true;
        // 1 was the page's own, 2 is the sign-in's.
        W.late = (n) => n === 3 || n === 4;
        await userEvent.click(within(d).getByRole('radio', { name: 'Claude' }));
        await waitFor(() => expect(W.asked).toBeGreaterThanOrEqual(3), SLOW);
        await allGetting(d);
        act(() => { window.dispatchEvent(new Event('focus')); });
        await waitFor(() => expect(W.asked).toBeGreaterThanOrEqual(4), SLOW);
        await allGetting(d);
        await opusStands(d, 15_000);
        expect([...back.seen]).toEqual([]);
      } finally {
        back.end();
      }
    }, 60_000);

    it('it never comes to know of it: "takes longer", then "Look again" first and a new sign-in second; Look again brings the models', async () => {
      const was = { ...PLAN_STEP };
      Object.assign(PLAN_STEP, { everyMs: 1_000, slowMs: 2_000, lateMs: 5_000, lateEveryMs: 60_000 });
      const { d } = await openNewBot(true);
      const back = backToSignIn();
      try {
        W.in = true;
        W.late = (n) => n > 2;
        await userEvent.click(within(d).getByRole('radio', { name: 'Claude' }));
        await allGetting(d);
        expect(within(d).queryByText(signStrings['models.slow'])).toBeNull();
        expect(await within(d).findByText(signStrings['models.slow'], undefined, SLOW)).toBeInTheDocument();
        expect(await within(d).findByText(signStrings.late.replace('{{computer}}', 'cinder'), undefined, SLOW)).toBeInTheDocument();
        const look = within(d).getByRole('button', { name: signStrings.look });
        const anew = within(d).getByRole('button', { name: signStrings.anew });
        expect(look.compareDocumentPosition(anew) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(within(d).getByRole('radio', { name: 'Claude' })).toHaveAccessibleDescription(pickStrings['row.claude']);
        W.late = () => false;
        await userEvent.click(look);
        await opusStands(d);
        expect([...back.seen]).toEqual([]);
      } finally {
        back.end();
        Object.assign(PLAN_STEP, was);
      }
    }, 60_000);

    it('closed in those seconds and opened again, Claude pressed: it goes on where it was, with no second sign-in', async () => {
      const { router, d } = await openNewBot(true);
      const back = backToSignIn();
      try {
        W.in = true;
        W.late = (n) => n > 2;
        await userEvent.click(within(d).getByRole('radio', { name: 'Claude' }));
        await allGetting(d);
        await userEvent.click(within(d).getByRole('button', { name: 'Close' }));
        await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['newBot.title'] })).toBeNull(), SLOW);
        await act(async () => { await router.navigate({ href: `/bots?drawer=new&initial=${BOT_COMPUTER}` } as never); });
        const again = await screen.findByRole('dialog', { name: strings['newBot.title'] }, SLOW);
        await within(again).findByRole('button', { name: pickStrings['row.more'] }, SLOW);
        back.seen.clear();
        await userEvent.click(within(again).getByRole('radio', { name: 'Claude' }));
        await allGetting(again);
        W.late = () => false;
        await opusStands(again);
        // Before that press the row of a new form says what the computer says.
        expect([...back.seen].filter((w) => w !== pickStrings['row.signClaude'])).toEqual([]);
      } finally {
        back.end();
      }
    }, 60_000);

    it('signed out later, by a read well after it: the sign-in is offered again', async () => {
      const { d } = await openNewBot(true);
      W.in = true;
      await userEvent.click(within(d).getByRole('radio', { name: 'Claude' }));
      await opusStands(d);
      const real = Date.now;
      const clock = vi.spyOn(Date, 'now').mockImplementation(() => real() + 60_000);
      try {
        W.in = false;
        act(() => { window.dispatchEvent(new Event('focus')); });
        // Its model is chosen by name now: Create goes on by itself once signed in again.
        expect(await within(d).findByRole('button', { name: strings['newbot.whenSigned'] }, SLOW)).toBeInTheDocument();
        expect(within(d).getByRole('button', { name: signStrings['sign.claude'] })).toBeInTheDocument();
      } finally {
        clock.mockRestore();
      }
    }, 60_000);
  });

  it('signed out, only Claude pressed: the button says to sign in first', async () => {
    const { d } = await openNewBot(true);
    await userEvent.click(within(d).getByRole('radio', { name: 'Claude' }));
    expect(await within(d).findByRole('button', { name: strings['newbot.signFirst'] }, SLOW)).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: strings['newbot.whenSigned'] })).toBeNull();
  }, 60_000);

  it('the agent lists no bot_backend: Claude is the key alone, its field in the row', async () => {
    try {
      const { d } = await openNewBot(false);
      // The computer says so a moment after the form stands: the models are read once more, by key alone.
      await waitFor(() => expect(within(d).getByRole('radio', { name: 'Claude' })).toHaveAccessibleDescription(pickStrings['row.key']), SLOW);
      const row = within(d).getByRole('radio', { name: 'Claude' });
      await userEvent.click(row);
      expect(inRow(d)).toContainElement(await within(d).findByLabelText(/Anthropic API key/));
      expect(within(d).queryByText(signStrings['runs.claude'].replace('{{computer}}', 'cinder'))).toBeNull();
    } finally {
      (fixtures.states.many as { leadCap?: { data: boolean } }).leadCap = { data: true };
    }
  }, 60_000);

  it('"More models" comes once, with the models: it never stands there and goes again', async () => {
    const seen = [false];
    const look = () => {
      const there = Array.from(document.querySelectorAll('button')).some((b) => b.textContent === pickStrings['row.more']);
      if (seen.at(-1) !== there) seen.push(there);
    };
    const watch = new MutationObserver(look);
    watch.observe(document.body, { subtree: true, childList: true });
    try {
      const { d } = await openNewBot(true);
      await waitFor(() => expect(W.asked).toBe(1), SLOW);
      await within(d).findByRole('button', { name: pickStrings['row.more'] }, SLOW);
    } finally {
      watch.disconnect();
    }
    expect(seen).toEqual([false, true]);
  }, 60_000);

  it('closed from the chooser and opened again: the new opening starts on its form, on Hoody Free', async () => {
    const { router, d } = await openNewBot(true);
    await userEvent.click(within(d).getByRole('button', { name: pickStrings['row.more'] }));
    // Close the drawer while the chooser shows (nothing typed: it closes at once).
    await userEvent.click(within(d).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['newBot.model.pick'] })).toBeNull(), SLOW);
    await act(async () => { await router.navigate({ href: `/bots?drawer=new&initial=${BOT_COMPUTER}` } as never); });
    const again = await screen.findByRole('dialog', { name: strings['newBot.title'] }, SLOW);
    expect(await within(again).findByRole('radio', { name: 'Hoody Free' }, SLOW)).toBeChecked();
  }, 60_000);

  it('Escape while the key is being saved: New Bot stays, the rows are held, and it says to wait; refused, the field is there again', async () => {
    let answer: (r: Settled) => void = () => undefined;
    let puts = 0;
    W.put = () => { puts += 1; return new Promise((r) => { answer = r; }); };
    try {
      const { d } = await openNewBot(false);
      await waitFor(() => expect(within(d).getByRole('radio', { name: 'Claude' })).toHaveAccessibleDescription(pickStrings['row.key']), SLOW);
      await userEvent.click(within(d).getByRole('radio', { name: 'Claude' }));
      await userEvent.type(await within(d).findByLabelText(/Anthropic API key/), ['fixture', 'key', '1'].join('-'));
      await userEvent.click(within(d).getByRole('button', { name: setupStrings['key.save'] }));
      await waitFor(() => expect(puts).toBe(1), SLOW);
      expect(within(d).getByRole('radio', { name: 'Hoody Free' })).toBeDisabled();
      // The drawer's own line (a `p`); the held Close carries the same words as its reason.
      const line = { selector: 'p' };
      expect(within(d).queryByText(overlayStrings.busyHint, line)).toBeNull();
      await userEvent.keyboard('{Escape}');
      expect(await within(d).findByText(overlayStrings.busyHint, line, SLOW)).toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: strings['newBot.title'] })).toBeInTheDocument();
      await act(async () => { answer({ ok: false, err: { kind: 'failed', code: 'invalid_key', status: 400, retryAfter: null, details: {} } }); });
      await waitFor(() => expect(within(d).getByRole('radio', { name: 'Hoody Free' })).not.toBeDisabled(), SLOW);
      expect(within(d).getByLabelText(/Anthropic API key/)).toBeInTheDocument();
    } finally {
      W.put = null;
      (fixtures.states.many as { leadCap?: { data: boolean } }).leadCap = { data: true };
    }
  }, 60_000);
});
