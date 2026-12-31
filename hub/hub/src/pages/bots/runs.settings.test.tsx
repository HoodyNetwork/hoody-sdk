// Vitest on a live drawer: Settings > Model. One list, as in New Bot: Hoody Free and the computer's models, and the models of the
// person's Claude plan by their own names. Every row saves on the press, in one way: only the keys that change are sent, on the
// Bot's own fence. A plan that is signed in and only not on is switched on for the Bot's realm by that press, once, before the
// save; opening the section switches nothing. The model for titles stands under "More" and holds nothing. A refusal is worded by
// the field it names, and a change that waits says what answers from the next conversation, with the restart.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, userEvent, waitFor, within } from '@app/testing';
import { CoreQueryProvider, plan, queryClient } from '@core';
import { boot, onFetch, settle, type Call, type Reply } from '@core/test/env';
import listStrings from '../../kit/pick/strings.en.json';
import pickStrings from '@kit/pickers/ModelPick.strings.en.json';
import signStrings from '@kit/pickers/PlanSignIn.strings.en.json';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import type { BotView, Change, GuardrailsResult, Lead, SavedSettings, SettingsPatch } from './data';
import { registerTargets } from './data';
import type { SettingsSection } from './logic';
import { closeModels, modelField, openModels } from './modelField.testing';
import { SettingsDrawer } from './parts/SettingsDrawer';
import strings from './strings.en.json';

// Whether the computer's agent lists bot_backend, handed in for each case.
const h = vi.hoisted(() => ({ cap: true as boolean | null | undefined, retries: 0, setBot: undefined as undefined | ((b: unknown) => void), prove: undefined as undefined | (() => void), first: 'idle' as string, closed: 0 }));
vi.mock('./data', async (real) => ({
  ...(await real<typeof Data>()),
  useLeadCap: () => ({ cap: h.cap, retry: () => { h.retries++; } }),
}));

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const KEY = `c1~${R1}~chief`;
const OPUS = 'Claude Opus 5.6';
const HAIKU = 'Claude Haiku 5.5';
const LLM: Lead = { backend: 'llm', delegatedModel: '', sessionBackend: null };
const onClaude = (model: string, sessionBackend: Lead['sessionBackend'] = 'acp'): Lead => ({ backend: 'acp', delegatedModel: model, sessionBackend });
const botWith = (lead: Lead | undefined, extra: Partial<BotView> = {}): BotView =>
  ({
    key: KEY, id: 'chief', uid: 'u-chief', name: 'Chief', role: '', instructions: '', model: 'p/a', modelLabel: 'A',
    provider: { id: 'p', label: 'P', ready: 'ready' }, yolo: false, gate: null, turnRunning: false, turnId: null, sessionModel: null, sessionId: 's-1',
    pausedAtLimit: false, queued: 0, tasksOpen: 0, allowedComputers: null, allowedAgents: null, guardrails: [], guardrailCheck: 'off',
    guardrailRevision: 6, checkerOk: true, routing: 'off', async: false, waitSeconds: 0, realtimeMaxItems: 0,
    speech: { enabled: false, ready: null, why: null, config: null }, workers: { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '' },
    ...(lead ? { lead } : {}),
    caps: { botExpect: true, botGateHttp: true, botTurnCancel: true }, attention: [], createdAt: '',
    ...extra,
  }) as BotView;

type Sent = { patch: SettingsPatch; uid?: string; revision?: number };
type Answer = { outcome: 'done' | 'failed' | 'pending'; code?: string; details?: Record<string, unknown>; data?: SavedSettings };
let sent: Sent[] = [];
let restarts = 0;
/** What the computer says of Claude, and what became of the switch. */
let claude: { login: 'in' | 'out'; on: boolean; refuse: boolean; version?: string } = { login: 'in', on: true, refuse: false };
/** The plan names no model yet (an agent asks for them after the sign-in). */
let unnamed = false;
/** Everything that changed something, in order: the switch per realm, and the saves. */
let did: string[] = [];
const rules = { run: async () => ({ outcome: 'done' as const }), outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false, readBack: async () => true, dismiss: () => undefined, reset: () => undefined } as unknown as Change<GuardrailsResult, never>;

const MODELS = [{ spec: 'p/a', label: 'Model A', provider: 'p', providerLabel: 'P', source: 'provider' as const, ready: 'ready' as const, computerDefault: false }];
const provider = (id: string, name: string, state: string) => ({ id, prefix: `${id}/`, display_name: name, status: { state, via: state === 'ready' ? 'stored_key' : '', methods: ['api_key'], alternatives: {}, output_cap: true, shares_with: [] } });
const serve = (c: Call): Reply => {
  const u = new URL(c.url, 'https://base.test');
  const realm = u.searchParams.get('realm') ?? c.headers['x-hoody-realm'] ?? c.headers['x-realm'] ?? '';
  if (u.pathname.endsWith('/version')) return { status: 200, body: { version: '9.9.9', session_protocol_version: 3, capabilities: [{ name: 'bot_backend', supported: h.cap === true, available: true }] } };
  if (u.pathname.endsWith('/acp/agents/claude/enabled')) {
    did.push(`on:${realm}`);
    if (claude.refuse) return { status: 500, body: { code: 'internal', message: 'x' } };
    claude.on = true;
    return { status: 200, body: { status: 'ok' } };
  }
  if (u.pathname.endsWith('/acp/agents')) return { status: 200, body: {
    status: 'ok',
    report: { agents: [{ name: 'claude', installed: true, install_state: 'ok', logged_in: claude.login === 'in' ? 'logged_in' : 'logged_out', enabled: claude.on, startable: true, setup_user: 'ada', install_hint: '', login_hint: plan.COMMANDS.login, ...(claude.version === undefined ? {} : { version: claude.version }) }] },
    claude_code: { models: unnamed ? [] : [{ id: 'claude-opus-5-6', label: OPUS }, { id: 'claude-haiku-5-5', label: HAIKU }], aliases: [], efforts: ['low'] },
  } };
  if (u.pathname.endsWith('/providers')) return { status: 200, body: { providers: [provider('hoody-ai', 'Hoody AI', 'ready'), provider('p', 'P', 'ready'), provider('q', 'Q', 'needs_key')] } };
  if (u.pathname.endsWith('/models')) {
    const ready = [{ spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' }, { spec: 'p/a', display_name: 'Model A' }, { spec: 'p/b', display_name: 'Model B' }];
    return { status: 200, body: { models: u.searchParams.get('ready') === 'true' ? ready : [...ready, { spec: 'q/x', display_name: 'Model X' }] } };
  }
  return { status: 200, body: { data: {} } };
};
function Host({ first, answer, section }: { first: BotView; answer: (v: Sent) => Answer; section: SettingsSection }) {
  const [shown, setShown] = useState<Answer | { outcome: 'idle' | 'pending'; proved?: true }>({ outcome: h.first as 'idle' | 'pending' });
  // A held save that a read-back (Check again) proved applied: core frees it as idle and says proved.
  h.prove = () => setShown({ outcome: 'idle', proved: true });
  // The Bot as the page reads it: a test hands in a later (or a delayed, older) read.
  const [bot, setBot] = useState(first);
  h.setBot = (b) => setBot(b as BotView);
  const change = {
    run: async (v: Sent) => {
      sent.push(v);
      did.push('save');
      const r = answer(v);
      setShown(r);
      return { outcome: r.outcome, code: r.code, ...(r.data ? { data: r.data } : {}) };
    },
    outcome: shown.outcome, proved: 'proved' in shown && shown.proved === true, data: 'data' in shown ? shown.data : undefined, code: 'code' in shown ? shown.code : undefined, details: 'details' in shown ? shown.details : undefined, idem: undefined, running: false,
    readBack: async () => true, dismiss: () => setShown({ outcome: 'idle' }), reset: () => undefined,
  } as unknown as Change<SavedSettings, Sent>;
  return <SettingsDrawer section={section} onSection={() => undefined} onClose={() => { h.closed++; }} onRestart={() => { restarts++; }} bot={bot} models={MODELS} computers={[]} save={change} saveRules={rules as never} />;
}
const flush = async () => {
  for (let i = 0; i < 10; i++) await act(async () => { await settle(); });
};
async function show(bot: BotView, answer: (v: Sent) => Answer = () => ({ outcome: 'done' }), section: SettingsSection = 'runs'): Promise<void> {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Host first={bot} answer={answer} section={section} /> }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  await flush();
}
beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  plan.endPlanJobs();
  onFetch(serve);
  sent = [];
  did = [];
  restarts = 0;
  claude = { login: 'in', on: true, refuse: false };
  unnamed = false;
  h.cap = true;
  h.retries = 0;
  h.first = 'idle';
  h.closed = 0;
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});
afterEach(() => cleanup());

const SLOW = { timeout: 8000 };
/** The list leaves the provider's name out of a model's: its mark stands beside it. */
const inList = (name: string) => new RegExp(name.replace(/^Claude (?=\S)/, ''));
/** The closed field of the model that answers, once the computer's models are read. */
const field = () => waitFor(() => modelField(strings['model.title']), SLOW);
const isChosen = (name: string) => waitFor(() => expect(modelField(strings['model.title'])).toHaveTextContent(inList(name)), SLOW);
/** Opens the list, waits until it names `name`, and leaves it open. */
const offered = async (name: string) => { await field(); await openModels(strings['model.title']); return screen.findByRole('option', { name: inList(name) }, SLOW); };
const press = async (name: string) => { await userEvent.click(await offered(name)); await flush(); };
/** Claude, one of the providers on top of the list: not signed in, a press on it opens the sign-in; else it shows Claude's models. */
const pressClaude = async () => {
  await field();
  await openModels(strings['model.title']);
  await userEvent.click(within(await screen.findByRole('group', { name: listStrings['model.makers'] })).getByRole('button', { name: /Claude/ }));
  await flush();
};
/** Signed in: the window of the sign-in closes by itself, and the list is there again. */
const signInEnds = () => waitFor(() => expect(screen.queryByRole('dialog', { name: 'Connect Claude' })).toBeNull(), SLOW);
const patches = () => sent.map((x) => x.patch);
const next = (model: string) => strings['model.next'].replace('{{model}}', model);
const small = async () => {
  await userEvent.click(await screen.findByRole('button', { name: strings['model.smallMore'] }, SLOW));
  const b = (await screen.findAllByRole('button', { name: new RegExp(strings['model.small']) }, SLOW)).find((x) => x.hasAttribute('data-pick-field'));
  if (!b) throw new Error('no list for the titles model');
  return b;
};

describe('Settings > Model: one list, one way of saving', () => {
  it('section="runs" (an old address) opens Model, which names the one model that answers', async () => {
    await show(botWith(onClaude('claude-opus-5-6')));
    const rail = screen.getByRole('navigation', { name: strings['settings.rail'] });
    expect(within(rail).getByRole('button', { name: strings['model.title'] })).toHaveTextContent(OPUS);
    expect(within(rail).queryByRole('button', { name: new RegExp(strings['runs.title']) })).toBeNull();
  });

  it('a Bot on an ordinary model: it is the row chosen, Claude\'s models stand beside it, there is no Save, no card and no titles model', async () => {
    await show(botWith(LLM));
    await isChosen('Model A');
    expect(await offered(OPUS)).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('option', { name: inList(HAIKU) })).toHaveAttribute('aria-selected', 'false');
    await closeModels(strings['model.title']);
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
    expect(screen.queryByText(strings['runs.model'])).toBeNull();
    expect(screen.queryByRole('button', { name: strings['model.smallMore'] })).toBeNull();
    expect(did).toEqual([]);
  });

  it('a Claude model saves on the press: only backend and its id, fenced by the uid, and nothing is switched where it is on already', async () => {
    await show(botWith(LLM));
    await press(OPUS);
    expect(patches()).toEqual([{ backend: 'acp', delegated_model: 'claude-opus-5-6' }]);
    expect(sent[0]!.uid).toBe('u-chief');
    expect(did).toEqual(['save']);
    await isChosen(OPUS);
    expect(screen.getByText(strings['model.saved'])).toBeInTheDocument();
    // From one Claude model to another: its id alone.
    await press(HAIKU);
    expect(patches()[1]).toEqual({ delegated_model: 'claude-haiku-5-5' });
  });

  it('signed in, never switched on: opening switches nothing; the press switches it on for the Bot\'s realm, once, and then saves', async () => {
    claude.on = false;
    await show(botWith(LLM));
    expect(await offered(OPUS)).toBeInTheDocument();
    expect(did).toEqual([]);
    await closeModels(strings['model.title']);
    await press(OPUS);
    await waitFor(() => expect(patches()).toEqual([{ backend: 'acp', delegated_model: 'claude-opus-5-6' }]), SLOW);
    expect(did).toEqual([`on:${R1}`, 'save']);
  });

  it('the switch is refused twice: one plain sentence under the row, nothing is saved, and the Bot keeps its model', async () => {
    claude.on = false;
    claude.refuse = true;
    await show(botWith(LLM));
    await press(OPUS);
    expect(await screen.findByText(signStrings['why.switch'].replace('{{name}}', 'Claude'), undefined, SLOW)).toBeInTheDocument();
    expect(did).toEqual([`on:${R1}`, `on:${R1}`]);
    expect(sent).toEqual([]);
    const rail = screen.getByRole('navigation', { name: strings['settings.rail'] });
    expect(within(rail).getByRole('button', { name: strings['model.title'] })).toHaveTextContent('Model A');
  });

  it('signed out: the sign-in stands under the row, nothing is saved, and leaving asks nothing', async () => {
    claude = { login: 'out', on: false, refuse: false };
    await show(botWith(LLM));
    await pressClaude();
    expect(await screen.findByText(signStrings['runs.claude'].replace('{{computer}}', 'c1'), undefined, SLOW)).toBeInTheDocument();
    expect(sent).toEqual([]);
    // The window of the sign-in closes, then Settings.
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Connect Claude' })).getByRole('button', { name: 'Close' }));
    await flush();
    await userEvent.click(await screen.findByRole('button', { name: 'Close' }));
    expect(h.closed).toBe(1);
  });

  it('signed in after "Claude" was pressed: its models stand there, the Bot keeps its model, and only the person\'s pick is saved', async () => {
    claude = { login: 'out', on: false, refuse: false };
    await show(botWith(LLM));
    await field();
    claude = { login: 'in', on: false, refuse: false };
    await pressClaude();
    await signInEnds();
    await isChosen('Model A');
    expect(sent).toEqual([]);
    await press(HAIKU);
    await waitFor(() => expect(patches()).toEqual([{ backend: 'acp', delegated_model: 'claude-haiku-5-5' }]), SLOW);
  });

  it('the plan names its models only in a later read: nothing is saved before, then the person\'s pick is', async () => {
    claude = { login: 'out', on: false, refuse: false };
    unnamed = true;
    await show(botWith(LLM));
    await field();
    claude = { login: 'in', on: false, refuse: false };
    await pressClaude();
    await flush();
    expect(sent).toEqual([]);
    unnamed = false;
    await signInEnds();
    expect(sent).toEqual([]);
    await press(OPUS);
    await waitFor(() => expect(patches()).toEqual([{ backend: 'acp', delegated_model: 'claude-opus-5-6' }]), SLOW);
  }, 30_000);

  it('a Bot on Claude that is signed out has the way back under its row; nothing starts by itself', async () => {
    claude = { login: 'out', on: true, refuse: false };
    await show(botWith(onClaude('claude-opus-5-6')));
    await isChosen(OPUS);
    expect(await screen.findByRole('button', { name: signStrings['sign.claude'] }, SLOW)).toBeInTheDocument();
    expect(did).toEqual([]);
  });

  it('back to an ordinary model sends only the backend and offers the restart', async () => {
    await show(botWith(onClaude('claude-haiku-5-5')));
    await isChosen(HAIKU);
    await press('Hoody Free');
    expect(patches()).toEqual([{ model: 'hoody-ai/hoody-free', backend: 'llm' }]);
    // The view has not caught up yet; the notice is judged on the saved choice.
    expect(await screen.findByText(next('Hoody Free'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['conv.reset'] }));
    expect(restarts).toBe(1);
  });
});

describe('Settings > Model: the model for titles and quick checks', () => {
  it('stands under "More" beside a plan\'s model, lists only what the computer can run now and no Claude, and saves itself alone', async () => {
    await show(botWith(onClaude('claude-opus-5-6')));
    await userEvent.click(await small());
    expect(await screen.findByRole('option', { name: /Hoody Free/ })).toBeInTheDocument();
    const search = screen.getByRole('combobox');
    // Claude's models stand under Claude alone, and a model without its key is not there at all.
    for (const none of ['Opus', 'Model X']) {
      await userEvent.clear(search);
      await userEvent.type(search, none);
      expect(screen.queryByRole('option')).toBeNull();
    }
    await userEvent.clear(search);
    await userEvent.type(search, 'Model');
    expect(screen.getByRole('option', { name: /Model A/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('option', { name: /Model B/ }));
    await flush();
    expect(patches()).toEqual([{ model: 'p/b' }]);
    await isChosen(OPUS);
  });

  it('gone from the computer, it holds nothing: another Claude model saves, and so does a change of the name', async () => {
    const gone = { model: 'p/gone', modelLabel: 'Gone' };
    await show(botWith(onClaude('claude-opus-5-6'), gone));
    await press(HAIKU);
    expect(patches()).toEqual([{ delegated_model: 'claude-haiku-5-5' }]);
    cleanup();
    sent = [];
    await show(botWith(onClaude('claude-opus-5-6'), gone), undefined, 'behaviour');
    const name = await screen.findByRole('textbox', { name: strings['behaviour.name'] }, SLOW);
    await userEvent.clear(name);
    await userEvent.type(name, 'Ledger');
    await userEvent.click(screen.getByRole('button', { name: /^Save/ }));
    await flush();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.patch).toMatchObject({ name: 'Ledger' });
    expect(sent[0]!.patch).not.toHaveProperty('model');
    expect(sent[0]!.patch).not.toHaveProperty('backend');
  });

  it('refused, it says so with its own way on, and the model that answers is untouched', async () => {
    await show(botWith(onClaude('claude-opus-5-6')), () => ({ outcome: 'failed', code: 'model_unavailable', details: { field: 'model' } }));
    await userEvent.click(await small());
    await userEvent.type(await screen.findByRole('combobox'), 'Model B');
    await userEvent.click(await screen.findByRole('option', { name: /Model B/ }));
    await flush();
    expect(screen.getByText(strings['newBot.model.refusedSmall'])).toBeInTheDocument();
    await isChosen(OPUS);
  });
});

describe('Settings > Model: refusals', () => {
  it('a Claude model the agent refuses is said under the list, and the list shows what the Bot still has', async () => {
    await show(botWith(onClaude('claude-haiku-5-5', null)), () => ({ outcome: 'failed', code: 'model_unavailable', details: { field: 'delegated_model', reason: 'not_claude' } }));
    await press(OPUS);
    expect(patches()).toEqual([{ delegated_model: 'claude-opus-5-6' }]);
    expect(await screen.findByText(strings['runs.refused.model'])).toBeInTheDocument();
    await isChosen(HAIKU);
  });

  it('Claude Code there turned out too old (409): said, the update is offered in the list, nothing is saved again before it', async () => {
    let asks = 0;
    await show(botWith(LLM), () => {
      asks += 1;
      claude = { ...claude, version: '2.1.220' };
      return { outcome: 'failed', code: 'delegated_version_unsupported', details: { agent: 'claude', version: '2.1.220', min_version: '2.1.306' } };
    });
    await press(OPUS);
    expect(await screen.findByText(strings['runs.refused.tooOld'])).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: signStrings.update }, SLOW)).toBeInTheDocument();
    await flush();
    expect(asks).toBe(1);
    // Updated by somebody meanwhile: the press finds that out, types nothing, and the pick is saved.
    claude = { ...claude, version: '2.1.355' };
    await userEvent.click(screen.getByRole('button', { name: signStrings.update }));
    await waitFor(() => expect(asks).toBe(2), SLOW);
    expect(patches()[1]).toMatchObject({ backend: 'acp', delegated_model: 'claude-opus-5-6' });
  });

  it('the same, and the computer names no version even now: it is said, and the refused save is not repeated by itself', async () => {
    await show(botWith(LLM), () => ({ outcome: 'failed', code: 'delegated_version_unsupported', details: { agent: 'claude' } }));
    await press(OPUS);
    expect(await screen.findByText(strings['runs.refused.tooOld'])).toBeInTheDocument();
    await flush();
    expect(patches()).toHaveLength(1);
    await isChosen('Model A');
  });

  it('an ordinary model it refuses names the list above', async () => {
    await show(botWith(LLM), () => ({ outcome: 'failed', code: 'model_unavailable', details: { field: 'model' } }));
    await press('Hoody Free');
    expect(patches()).toEqual([{ model: 'hoody-ai/hoody-free' }]);
    expect(screen.getByText(strings['model.refused'])).toBeInTheDocument();
    await isChosen('Model A');
  });

  it('a refused backend (400 bad_request, backend) is said in words', async () => {
    await show(botWith(LLM), () => ({ outcome: 'failed', code: 'bad_request', details: { field: 'backend' } }));
    await press(OPUS);
    expect(await screen.findByText(strings['runs.refused.backend'])).toBeInTheDocument();
  });

  it('a PATCH answered without the fields it was sent is said, never "Saved", and the list shows what the Bot still has', async () => {
    await show(botWith(LLM), () => ({ outcome: 'done', data: { revision: 7, leadIgnored: true } }));
    await press(OPUS);
    expect(await screen.findByText(strings['model.ignored'])).toBeInTheDocument();
    expect(screen.queryByText(strings['model.saved'])).toBeNull();
    expect(screen.queryByText(next(OPUS))).toBeNull();
    await isChosen('Model A');
  });

  it('an agent that does not list bot_backend is offered no plan, and it is said', async () => {
    h.cap = false;
    await show(botWith(LLM));
    // Its row always stands there; a press on it chooses nothing.
    await pressClaude();
    await isChosen('Model A');
    expect(patches()).toEqual([]);
    expect(screen.getByText(strings['model.membersOld'].replace('{{computer}}', 'c1'), { exact: false })).toBeInTheDocument();
  });

  it('a Bot on Claude that may not be changed here: its agent is not called too old, and no restart is offered', async () => {
    claude = { login: 'out', on: true, refuse: false };
    await show(botWith(onClaude('claude-opus-5-6'), { caps: { botExpect: false, botGateHttp: true, botTurnCancel: true } as BotView['caps'] }));
    expect(await field()).toBeInTheDocument();
    await act(() => settle());
    expect(screen.queryByText(/too old/)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Restart / })).toBeNull();
  });

  it('a view whose backend the Hub cannot read says so and offers no plan', async () => {
    await show(botWith(undefined));
    expect(screen.getByText(strings['runs.unread'])).toBeInTheDocument();
    await pressClaude();
    await isChosen('Model A');
    expect(patches()).toEqual([]);
  });

  it('a failed capability read says so, with Check again', async () => {
    h.cap = null;
    await show(botWith(LLM));
    expect(screen.getByText(strings['runs.capFailed'].replace('{{computer}}', 'c1'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['runs.capRetry'] }));
    expect(h.retries).toBe(1);
  });
});

describe('Settings > Model: what waits for the next conversation', () => {
  it('a switch that waits is said from the view itself, by the model\'s name, with the restart', async () => {
    await show(botWith({ backend: 'llm', delegatedModel: 'claude-haiku-5-5', sessionBackend: 'acp' }));
    expect(screen.getByText(next('Model A'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['conv.reset'] })).toBeEnabled();
  });

  it('the restart waits while a save may have gone through', async () => {
    h.first = 'pending';
    await show(botWith({ backend: 'llm', delegatedModel: 'claude-haiku-5-5', sessionBackend: 'acp' }));
    const restart = screen.getByRole('button', { name: strings['conv.reset'] });
    expect(restart).toBeDisabled();
    await userEvent.click(restart);
    expect(restarts).toBe(0);
  });

  it('a delayed read older than the acknowledged save never rolls the list back', async () => {
    const acp = onClaude('claude-haiku-5-5');
    await show(botWith(acp), () => ({ outcome: 'done', data: { revision: 7 } }));
    await press('Hoody Free');
    // A refresh sent before the PATCH landed answers now: revision 6, still on Claude.
    await act(async () => h.setBot!(botWith(acp, { guardrailRevision: 6 })));
    await flush();
    await isChosen('Hoody Free');
    // The read at the save's revision is taken (another writer's later value would be too).
    await act(async () => h.setBot!(botWith({ ...acp, backend: 'llm' }, { guardrailRevision: 7, model: 'hoody-ai/hoody-free' })));
    await flush();
    await isChosen('Hoody Free');
  });

  it('another model of the same plan waits too', async () => {
    await show(botWith(onClaude('claude-opus-5-6'), { sessionModel: 'claude-haiku-5-5' }));
    expect(await screen.findByText(next(OPUS))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['conv.reset'] })).toBeEnabled();
  });

  it('picked back to what the conversation runs: nothing waits, before and after the view catches up', async () => {
    const waiting: Lead = { backend: 'llm', delegatedModel: 'claude-haiku-5-5', sessionBackend: 'acp' };
    await show(botWith(waiting, { sessionModel: 'claude-haiku-5-5' }), () => ({ outcome: 'done', data: { revision: 7 } }));
    expect(screen.getByText(next('Model A'))).toBeInTheDocument();
    await press(HAIKU);
    expect(patches()).toEqual([{ backend: 'acp' }]);
    expect(screen.queryByRole('button', { name: strings['conv.reset'] })).toBeNull();
    await act(async () => h.setBot!(botWith({ ...waiting, backend: 'acp' }, { sessionModel: 'claude-haiku-5-5', guardrailRevision: 7 })));
    await flush();
    expect(screen.queryByRole('button', { name: strings['conv.reset'] })).toBeNull();
  });

  it('a model saved while the conversation runs its unreported default keeps the restart (what runs now is not known)', async () => {
    await show(botWith(onClaude(''), { sessionModel: null }), () => ({ outcome: 'done', data: { revision: 7 } }));
    await press(HAIKU);
    expect(patches()).toEqual([{ delegated_model: 'claude-haiku-5-5' }]);
    expect(await screen.findByText(next(HAIKU))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['conv.reset'] })).toBeEnabled();
  });

  it('another ordinary model waits too: said with the restart as soon as it is saved, and no more once picked back', async () => {
    let revision = 6;
    await show(botWith(LLM, { sessionModel: 'p/a' }), () => ({ outcome: 'done', data: { revision: (revision += 1) } }));
    expect(screen.queryByRole('button', { name: strings['conv.reset'] })).toBeNull();
    await press('Hoody Free');
    expect(patches()).toEqual([{ model: 'hoody-ai/hoody-free' }]);
    // The view has not caught up yet; the notice is judged on the saved choice.
    expect(await screen.findByText(next('Hoody Free'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['conv.reset'] }));
    expect(restarts).toBe(1);
    // The other way round: Model A is saved while the conversation runs Hoody Free, which is picked again.
    cleanup();
    await show(botWith(LLM, { sessionModel: 'hoody-ai/hoody-free' }), () => ({ outcome: 'done', data: { revision: (revision += 1) } }));
    expect(await screen.findByText(next('Model A'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['conv.reset'] })).toBeEnabled();
    await press('Hoody Free');
    expect(patches().at(-1)).toEqual({ model: 'hoody-ai/hoody-free' });
    expect(screen.queryByRole('button', { name: strings['conv.reset'] })).toBeNull();
  });

  it('an ordinary model saved while the conversation has not said its own keeps the restart; with no conversation nothing waits', async () => {
    await show(botWith(LLM, { sessionModel: null }), () => ({ outcome: 'done', data: { revision: 7 } }));
    expect(screen.queryByRole('button', { name: strings['conv.reset'] })).toBeNull();
    await press('Hoody Free');
    expect(screen.getByRole('button', { name: strings['conv.reset'] })).toBeEnabled();
    cleanup();
    await show(botWith(LLM, { sessionModel: null, sessionId: null }), () => ({ outcome: 'done', data: { revision: 7 } }));
    await press('Hoody Free');
    expect(screen.queryByRole('button', { name: strings['conv.reset'] })).toBeNull();
  });

  it('a saved anthropic/ model the conversation reports in the agent\'s short form waits for nothing, and neither does the default', async () => {
    await show(botWith(onClaude('anthropic/claude-sonnet-4-5'), { sessionModel: 'claude-sonnet-4-5' }));
    expect(screen.queryByRole('button', { name: strings['conv.reset'] })).toBeNull();
    cleanup();
    await show(botWith(onClaude(''), { sessionModel: 'claude-haiku-5-5' }));
    expect(screen.queryByRole('button', { name: strings['conv.reset'] })).toBeNull();
  });

  it('a lost save that Check again proved is saved: nothing unsaved, nothing "changed elsewhere", the next pick fenced by the new revision', async () => {
    await show(botWith(LLM), () => ({ outcome: 'pending' }));
    await press(OPUS);
    expect(sent.map((x) => [x.patch, x.revision])).toEqual([[{ backend: 'acp', delegated_model: 'claude-opus-5-6' }, 6]]);
    expect(screen.getByText(strings['settings.maybe'])).toBeInTheDocument();
    // While it is not known, nothing else is sent.
    expect(await field()).toBeDisabled();
    // The proving read: the Bot holds Claude at revision 7; the hold is freed as proved.
    await act(async () => {
      h.setBot!(botWith(onClaude('claude-opus-5-6', null), { guardrailRevision: 7 }));
      h.prove!();
    });
    await flush();
    await isChosen(OPUS);
    expect(screen.queryByText(strings['settings.stale'])).toBeNull();
    await press(HAIKU);
    expect(sent.at(-1)!.revision).toBe(7);
  });
});
