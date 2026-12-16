// Vitest on a live drawer: Settings > Runs on. Hoody AI models (the default) or Claude Code with a Claude model; the save sends
// only the keys that changed, a refusal is worded by the field it names, a saved switch says it applies when the conversation
// restarts and offers the restart, and an agent that does not list bot_backend keeps the choice off and says why.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, userEvent, within } from '@app/testing';
import { CoreQueryProvider, queryClient, type agent } from '@core';
import { boot, onFetch, settle, type Call, type Reply } from '@core/test/env';
import mcStrings from '@kit/pickers/ModelChooser.strings.en.json';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import type { BotView, Change, GuardrailsResult, Lead, SavedSettings, SettingsPatch } from './data';
import { registerTargets } from './data';
import { SettingsDrawer } from './parts/SettingsDrawer';
import strings from './strings.en.json';

// The computer's agent (bot_backend listed or not) and Claude Code there, handed in for each case.
const h = vi.hoisted(() => ({ cap: true as boolean | null | undefined, retries: 0, claude: undefined as unknown, setBot: undefined as undefined | ((b: unknown) => void), prove: undefined as undefined | (() => void), first: 'idle' as string }));
vi.mock('./data', async (real) => ({
  ...(await real<typeof Data>()),
  useLeadCap: () => ({ cap: h.cap, retry: () => { h.retries++; } }),
  useClaudeSet: () => ({ data: h.claude, isError: false, isPending: false }),
}));

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const KEY = `c1~${R1}~chief`;
const READY: agent.ClaudeSet = { state: 'ready', models: [{ id: 'haiku', label: 'haiku' }, { id: 'sonnet', label: 'sonnet' }] } as unknown as agent.ClaudeSet;
const LLM: Lead = { backend: 'llm', delegatedModel: '', sessionBackend: null };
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
const rules = { run: async () => ({ outcome: 'done' as const }), outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false, readBack: async () => true, dismiss: () => undefined, reset: () => undefined } as unknown as Change<GuardrailsResult, never>;

const MODELS = [{ spec: 'p/a', label: 'Model A', provider: 'p', providerLabel: 'P', source: 'provider' as const, ready: 'ready' as const, computerDefault: false }];
const serve = (c: Call): Reply => {
  if (/\/providers(\?|$)/.test(c.url)) return { status: 200, body: { providers: [{ id: 'p', prefix: 'p/', display_name: 'P', status: { state: 'ready', via: 'stored_key', methods: ['api_key'], alternatives: {}, output_cap: true, shares_with: [] } }] } };
  if (/\/models(\?|$)/.test(c.url)) return { status: 200, body: { models: [{ spec: 'p/a', display_name: 'Model A' }] } };
  return { status: 200, body: { data: {} } };
};
function Host({ first, answer }: { first: BotView; answer: (v: Sent) => Answer }) {
  const [shown, setShown] = useState<Answer | { outcome: 'idle' | 'pending'; proved?: true }>({ outcome: h.first as 'idle' | 'pending' });
  // A held save that a read-back (Check again) proved applied: core frees it as idle and says proved.
  h.prove = () => setShown({ outcome: 'idle', proved: true });
  // The Bot as the page reads it: a test hands in a later (or a delayed, older) read.
  const [bot, setBot] = useState(first);
  h.setBot = (b) => setBot(b as BotView);
  const change = {
    run: async (v: Sent) => {
      sent.push(v);
      const r = answer(v);
      setShown(r);
      return { outcome: r.outcome, code: r.code, ...(r.data ? { data: r.data } : {}) };
    },
    outcome: shown.outcome, proved: 'proved' in shown && shown.proved === true, data: 'data' in shown ? shown.data : undefined, code: 'code' in shown ? shown.code : undefined, details: 'details' in shown ? shown.details : undefined, idem: undefined, running: false,
    readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
  } as unknown as Change<SavedSettings, Sent>;
  return <SettingsDrawer section="runs" onSection={() => undefined} onClose={() => undefined} onRestart={() => { restarts++; }} bot={bot} models={MODELS} computers={[]} save={change} saveRules={rules as never} />;
}
const flush = async () => {
  for (let i = 0; i < 10; i++) await act(async () => { await settle(); });
};
async function show(bot: BotView, answer: (v: Sent) => Answer = () => ({ outcome: 'done' })): Promise<void> {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Host first={bot} answer={answer} /> }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  await flush();
}
beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  onFetch(serve);
  sent = [];
  restarts = 0;
  h.cap = true;
  h.retries = 0;
  h.first = 'idle';
  h.claude = READY;
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});
afterEach(() => cleanup());

const claudeRadio = () => screen.getByRole('radio', { name: mcStrings['mc.account.claude'] });
const queryClaudeRadio = () => screen.queryByRole('radio', { name: mcStrings['mc.account.claude'] });
const directModelOption = () => screen.findByRole('option', { name: /Model A/ });
const save = () => screen.getByRole('button', { name: /^Save/ });
const querySave = () => screen.queryByRole('button', { name: /^Save/ });
const modelPicker = () => {
  const b = screen.getAllByRole('button', { name: new RegExp(strings['runs.model']) }).find((x) => x.getAttribute('aria-haspopup') === 'listbox');
  if (!b) throw new Error('no Claude model picker');
  return b;
};

describe('Settings > Runs on (merged into Model)', () => {
  it('section="runs" opens Model in the rail (Runs on is merged into Model)', async () => {
    await show(botWith(LLM));
    const rail = screen.getByRole('navigation', { name: strings['settings.rail'] });
    expect(within(rail).getByRole('button', { name: new RegExp(strings['model.title']) })).toBeInTheDocument();
    expect(within(rail).queryByRole('button', { name: new RegExp(strings['runs.title']) })).toBeNull();
  });

  it('a Bot on Hoody AI models: Claude account is unchecked, no Claude model asked, nothing to save', async () => {
    await show(botWith(LLM));
    expect(claudeRadio()).not.toBeChecked();
    expect(screen.queryByRole('button', { name: new RegExp(strings['runs.model']) })).toBeNull();
    expect(querySave()).toBeNull();
  });

  it('choosing Claude account and haiku sends only backend and delegated_model, fenced by the uid; what Claude Code needs is said', async () => {
    await show(botWith(LLM));
    // The card says what the account runs through (Claude Code on this computer) and that it is ready there.
    expect(claudeRadio()).toHaveAccessibleDescription(`${mcStrings['mc.via.claude'].replace('{{computer}}', 'c1')}\n${mcStrings['mc.account.ready']}`);
    await userEvent.click(claudeRadio());
    await userEvent.click(modelPicker());
    await userEvent.click(await screen.findByRole('option', { name: 'haiku' }));
    await userEvent.click(save());
    await flush();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.patch).toEqual({ backend: 'acp', delegated_model: 'haiku' });
    expect(sent[0]!.uid).toBe('u-chief');
  });

  it('back to Hoody AI models via picking a direct model sends only the backend and offers the restart', async () => {
    await show(botWith({ backend: 'acp', delegatedModel: 'haiku', sessionBackend: 'acp' }));
    expect(claudeRadio()).toBeChecked();
    await userEvent.click(await directModelOption());
    await flush();
    expect(sent.map((s) => s.patch)).toEqual([{ backend: 'llm' }]);
    // The view has not caught up yet; the notice is judged on the saved choice: Hoody AI models take over at the restart.
    expect(await screen.findByText(strings['runs.waiting.llm'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['conv.reset'] }));
    expect(restarts).toBe(1);
  });

  it('a switch that waits for a restart is said from the view itself', async () => {
    await show(botWith({ backend: 'llm', delegatedModel: 'haiku', sessionBackend: 'acp' }));
    expect(screen.getByText(strings['runs.waiting.llm'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['conv.reset'] })).toBeInTheDocument();
  });

  it('a model Claude Code refuses (422 model_unavailable, delegated_model) is said at the model, not as a bare failure', async () => {
    await show(botWith({ backend: 'acp', delegatedModel: 'haiku', sessionBackend: null }), () => ({ outcome: 'failed', code: 'model_unavailable', details: { field: 'delegated_model', reason: 'not_claude' } }));
    await userEvent.click(modelPicker());
    await userEvent.click(await screen.findByRole('option', { name: 'sonnet' }));
    await userEvent.click(save());
    await flush();
    expect(sent.map((s) => s.patch)).toEqual([{ delegated_model: 'sonnet' }]);
    expect(await screen.findByText(strings['runs.refused.model'])).toBeInTheDocument();
  });

  it('a refused backend (400 bad_request, backend) names the choice', async () => {
    await show(botWith(LLM), () => ({ outcome: 'failed', code: 'bad_request', details: { field: 'backend' } }));
    await userEvent.click(claudeRadio());
    await userEvent.click(save());
    await flush();
    expect(await screen.findByText(strings['runs.refused.backend'])).toBeInTheDocument();
  });

  it('an agent that does not list bot_backend: Claude account is not offered and says to update the agent; nothing can be sent', async () => {
    h.cap = false;
    await show(botWith(LLM));
    expect(queryClaudeRadio()).toBeNull();
    expect(screen.getByText(strings['model.membersOld'].replace('{{computer}}', 'c1'))).toBeInTheDocument();
    expect(querySave()).toBeNull();
  });

  it('a view whose backend the Hub cannot read says so and holds the choice', async () => {
    await show(botWith(undefined));
    expect(screen.getByText(strings['runs.unread'])).toBeInTheDocument();
    expect(queryClaudeRadio()).toBeNull();
  });

  it('Claude Code not installed on the computer is said on the account card', async () => {
    h.claude = { state: 'absent', models: [] };
    await show(botWith(LLM));
    expect(claudeRadio()).toHaveAccessibleDescription(`${mcStrings['mc.via.claude'].replace('{{computer}}', 'c1')}\n${mcStrings['mc.account.setup']}`);
    // The way forward is named: where the setup is finished, with its button.
    expect(screen.getByText(mcStrings['mc.account.where'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: mcStrings['mc.account.connect.claude'] })).toBeInTheDocument();
  });
});

describe('Settings > Runs on: saves and restarts', () => {
  it('a delayed read older than the acknowledged save never rolls the form back', async () => {
    const acp: Lead = { backend: 'acp', delegatedModel: 'haiku', sessionBackend: 'acp' };
    await show(botWith(acp), () => ({ outcome: 'done', data: { revision: 7 } }));
    await userEvent.click(await directModelOption());
    await flush();
    expect(sent.map((x) => x.patch)).toEqual([{ backend: 'llm' }]);
    // A refresh sent before the PATCH landed answers now: revision 6, still Claude Code.
    await act(async () => h.setBot!(botWith(acp, { guardrailRevision: 6 })));
    await flush();
    expect(claudeRadio()).not.toBeChecked();
    expect(save()).toBeDisabled();
    // The read at the save's revision is taken (another writer's later value would be too).
    await act(async () => h.setBot!(botWith({ ...acp, backend: 'llm' }, { guardrailRevision: 7 })));
    await flush();
    expect(claudeRadio()).not.toBeChecked();
  });

  it('Restart waits while a save may have gone through', async () => {
    h.first = 'pending';
    await show(botWith({ backend: 'llm', delegatedModel: 'haiku', sessionBackend: 'acp' }));
    const restart = screen.getByRole('button', { name: strings['conv.reset'] });
    expect(restart).toBeDisabled();
    await userEvent.click(restart);
    expect(restarts).toBe(0);
  });

  it('a PATCH answered without the Runs on fields is said, never "Saved"', async () => {
    await show(botWith(LLM), () => ({ outcome: 'done', data: { revision: 7, leadIgnored: true } }));
    await userEvent.click(claudeRadio());
    await userEvent.click(save());
    await flush();
    expect(await screen.findByText(strings['model.ignored'])).toBeInTheDocument();
    expect(screen.queryByText(strings['runs.appliesNext'])).toBeNull();
    // The footer's success words, never beside the refusal.
    expect(screen.queryByText(/^Saved\.?$/)).toBeNull();
    expect(screen.queryByText(strings['set.saved'])).toBeNull();
    expect(claudeRadio()).toBeChecked();
  });

  it('a model-only save while Claude Code runs haiku says haiku now, sonnet after a restart, with the restart', async () => {
    await show(botWith({ backend: 'acp', delegatedModel: 'sonnet', sessionBackend: 'acp' }, { sessionModel: 'haiku' }));
    expect(screen.getByText(strings['runs.waiting.model'].replace('{{now}}', 'haiku').replace('{{next}}', 'sonnet'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['conv.reset'] })).toBeEnabled();
  });

  it('saved back to what the conversation runs: no "applies when it restarts" notice', async () => {
    const waiting: Lead = { backend: 'llm', delegatedModel: 'haiku', sessionBackend: 'acp' };
    await show(botWith(waiting, { sessionModel: 'haiku' }), () => ({ outcome: 'done', data: { revision: 7 } }));
    await userEvent.click(claudeRadio());
    await userEvent.click(save());
    await flush();
    expect(sent.map((x) => x.patch)).toEqual([{ backend: 'acp' }]);
    await act(async () => h.setBot!(botWith({ ...waiting, backend: 'acp' }, { sessionModel: 'haiku', guardrailRevision: 7 })));
    await flush();
    expect(screen.queryByText(strings['runs.appliesNext'])).toBeNull();
    expect(screen.queryByText(strings['runs.waiting.llm'])).toBeNull();
  });

  it('a stored agent-syntax model never blocks a backend-only save', async () => {
    await show(botWith({ backend: 'llm', delegatedModel: 'anthropic/claude-sonnet-4-5', sessionBackend: null }));
    await userEvent.click(claudeRadio());
    expect(save()).toBeEnabled();
    await userEvent.click(save());
    await flush();
    expect(sent.map((x) => x.patch)).toEqual([{ backend: 'acp' }]);
  });

  it('a failed capability read says so, with Check again, never "Checking…"', async () => {
    h.cap = null;
    await show(botWith(LLM));
    expect(screen.getAllByText(strings['runs.capFailed'].replace('{{computer}}', 'c1')).length).toBeGreaterThan(0);
    expect(screen.queryByText(strings['runs.capUnknown'].replace('{{computer}}', 'c1'))).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: strings['runs.capRetry'] }));
    expect(h.retries).toBe(1);
  });
});

describe('Settings > Runs on: model and revision cases', () => {
  it('a model saved while Claude Code runs its unreported default keeps the restart (the current model is unknown)', async () => {
    await show(botWith({ backend: 'acp', delegatedModel: '', sessionBackend: 'acp' }, { sessionModel: null }), () => ({ outcome: 'done', data: { revision: 7 } }));
    await userEvent.click(modelPicker());
    await userEvent.click(await screen.findByRole('option', { name: 'sonnet' }));
    await userEvent.click(save());
    await flush();
    expect(sent.map((x) => x.patch)).toEqual([{ delegated_model: 'sonnet' }]);
    expect(await screen.findByText(strings['runs.appliesNext'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['conv.reset'] })).toBeEnabled();
  });

  it('a saved anthropic/ model the conversation reports in the agent\'s short form waits for nothing', async () => {
    await show(botWith({ backend: 'acp', delegatedModel: 'anthropic/claude-sonnet-4-5', sessionBackend: 'acp' }, { sessionModel: 'claude-sonnet-4-5' }));
    expect(screen.queryByText(/takes over when the conversation restarts/)).toBeNull();
    expect(screen.queryByRole('button', { name: strings['conv.reset'] })).toBeNull();
  });

  it('the configured default reported as haiku with the default saved: no pending switch, no restart', async () => {
    await show(botWith({ backend: 'acp', delegatedModel: '', sessionBackend: 'acp' }, { sessionModel: 'haiku' }));
    expect(screen.queryByText(/takes over when the conversation restarts/)).toBeNull();
    expect(screen.queryByRole('button', { name: strings['conv.reset'] })).toBeNull();
  });

  it('this form clearing the model back to the default says it applies at the restart', async () => {
    await show(botWith({ backend: 'acp', delegatedModel: 'sonnet', sessionBackend: 'acp' }, { sessionModel: 'sonnet' }), () => ({ outcome: 'done', data: { revision: 7 } }));
    await userEvent.click(modelPicker());
    await userEvent.click(await screen.findByRole('option', { name: strings['runs.model.default'] }));
    await userEvent.click(save());
    await flush();
    expect(sent.map((x) => x.patch)).toEqual([{ delegated_model: '' }]);
    expect(await screen.findByText(strings['runs.appliesNext'])).toBeInTheDocument();
  });

  it('saved back to what runs while the view still lags: no restart offered from the old view', async () => {
    await show(botWith({ backend: 'llm', delegatedModel: 'haiku', sessionBackend: 'acp' }, { sessionModel: 'haiku' }), () => ({ outcome: 'done', data: { revision: 7 } }));
    expect(screen.getByText(strings['runs.waiting.llm'])).toBeInTheDocument();
    await userEvent.click(claudeRadio());
    await userEvent.click(save());
    await flush();
    expect(sent.map((x) => x.patch)).toEqual([{ backend: 'acp' }]);
    // No refresh yet: the view still says Hoody AI models are queued.
    expect(screen.queryByText(strings['runs.waiting.llm'])).toBeNull();
    expect(screen.queryByText(strings['runs.appliesNext'])).toBeNull();
    expect(screen.queryByRole('button', { name: strings['conv.reset'] })).toBeNull();
  });

  it('a lost save that Check again proved is saved: no unsaved edit, no Changed elsewhere, the next save fenced by the new revision', async () => {
    await show(botWith(LLM), () => ({ outcome: 'pending' }));
    await userEvent.click(claudeRadio());
    await userEvent.click(save());
    await flush();
    expect(sent.map((x) => [x.patch, x.revision])).toEqual([[{ backend: 'acp' }, 6]]);
    // The proving read: the Bot holds Claude Code at revision 7; the hold is freed as proved.
    await act(async () => {
      h.setBot!(botWith({ backend: 'acp', delegatedModel: '', sessionBackend: null }, { guardrailRevision: 7 }));
      h.prove!();
    });
    await flush();
    expect(claudeRadio()).toBeChecked();
    expect(querySave()).toBeNull();
    expect(screen.queryByText(strings['settings.stale'])).toBeNull();
    // A next edit is fenced by the revision the proof read.
    await userEvent.click(modelPicker());
    await userEvent.click(await screen.findByRole('option', { name: 'haiku' }));
    await userEvent.click(save());
    await flush();
    expect(sent.at(-1)!.revision).toBe(7);
  });
});
