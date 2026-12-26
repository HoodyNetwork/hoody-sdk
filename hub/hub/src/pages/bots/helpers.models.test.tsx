// Vitest on a live page: Settings > Model says what the helpers use; Helpers offers every option the agent takes for them, folded under
// "More for experts": a model each for easy and hard tasks, a second model, and the agents a helper may work as. Each saves with the
// section's one PATCH, fenced like the rest of the form.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, userEvent, within } from '@app/testing';
import { CoreQueryProvider, queryClient } from '@core';
import { boot, onFetch, settle, type Call, type Reply } from '@core/test/env';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BotView, Change, GuardrailsResult, ModelRow, RoutingSet, SavedSettings, SettingsPatch, Workers } from './data';
import { registerTargets } from './data';
import type { SettingsSection } from './logic';
import { SettingsDrawer } from './parts/SettingsDrawer';
import strings from './strings.en.json';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const KEY = `c1~${R1}~chief`;
const options = { model: '', thinking: '' as const, effort: '' as const };
const llmOnly: Workers = { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '', options };
const both: Workers = { known: true, backend: 'llm', allowed: ['llm', 'acp'], agent: 'claude', model: '', options };
const acpOnly: Workers = { known: true, backend: 'acp', allowed: ['acp'], agent: 'claude', model: 'sonnet', options };
const OFF: RoutingSet = { mode: 'off', light: null, heavy: null };
const botWith = (workers: Workers, extra: Partial<BotView> = {}): BotView =>
  ({
    key: KEY, id: 'chief', uid: 'u-chief', name: 'Chief', role: '', instructions: '', model: 'p/a', modelLabel: 'A',
    provider: { id: 'p', label: 'P', ready: 'ready' }, yolo: false, gate: null, turnRunning: false, turnId: null, sessionModel: null,
    pausedAtLimit: false, queued: 0, tasksOpen: 0, allowedComputers: null, allowedAgents: null, guardrails: [], guardrailCheck: 'off',
    guardrailRevision: 6, checkerOk: true, routing: 'off', routingSet: OFF, async: false, waitSeconds: 0, realtimeMaxItems: 0,
    speech: { enabled: false, ready: null, why: null, config: null }, workers, caps: { botExpect: true, botGateHttp: true, botTurnCancel: true }, attention: [], createdAt: '',
    ...extra,
  }) as BotView;

const row = (spec: string, label: string, reasoning = false): ModelRow => ({ spec, label, provider: spec.split('/')[0] ?? '', providerLabel: spec.split('/')[0] ?? '', source: 'provider', ready: 'ready', computerDefault: false, reasoning });
const MODELS: ModelRow[] = [
  row('hoody-ai/hoody-free', 'Hoody Free'),
  row('acme/swift-1', 'Swift 1'),
  row('acme/deep-9', 'Deep 9', true),
  { ...row('fusion/council', 'Council'), source: 'fusion' },
];

type Sent = { patch: SettingsPatch; uid?: string; revision?: number };
let sent: Sent[] = [];
let shown: { outcome: 'idle' | 'failed'; code?: string; details?: Record<string, unknown> } = { outcome: 'idle' };
const saveChange = (): Change<SavedSettings, Sent> =>
  ({
    run: async (v: Sent) => { sent.push(v); return { outcome: 'done' as const }; },
    outcome: shown.outcome, data: undefined, code: shown.code, details: shown.details, idem: undefined, running: false,
    readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
  }) as unknown as Change<SavedSettings, Sent>;
const rules = { run: async () => ({ outcome: 'done' as const }), outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false, readBack: async () => true, dismiss: () => undefined, reset: () => undefined } as unknown as Change<GuardrailsResult, never>;

const AGENTS = { items: [
  { name: 'general', model: 'acme/swift-1', is_configured_default: true },
  { name: 'bot', model: '' },
  { name: 'research', model: 'acme/deep-9' },
  { name: 'writer', model: '' },
], meta: { total: 4 } };
// Signed in to Claude, as a computer's agent reports it.
const ACP = { report: { agents: [{ name: 'claude', installed: true, install_state: 'ok', logged_in: 'logged_in', login_verified: true, enabled: true, startable: true }] }, claude_code: { models: [{ id: 'claude-opus-5-5', label: 'Opus 5.5' }], aliases: ['sonnet'], efforts: ['low', 'high'] } };
// The Bot computer's catalogue: the helper lists offer what it can run now. nokey/big-1 needs a key, so it is never offered.
const ST = (state: string) => ({ state, via: state === 'ready' ? 'stored_key' : null, methods: ['api_key'], alternatives: {}, output_cap: true, shares_with: [] });
const CAT_PROVIDERS = { providers: [
  { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', status: ST('ready') },
  { id: 'acme', prefix: 'acme/', display_name: 'Acme', status: ST('ready') },
  { id: 'nokey', prefix: 'nokey/', display_name: 'NoKey', status: ST('needs_key') },
] };
const CAT_MODELS = { models: [
  { spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' },
  { spec: 'acme/swift-1', display_name: 'Swift 1' },
  { spec: 'acme/deep-9', display_name: 'Deep 9', reasoning: true },
  { spec: 'nokey/big-1', display_name: 'Big 1' },
  { spec: 'fusion/council', display_name: 'Council', source: 'fusion', members: ['acme/swift-1'] },
] };
const CAT_READY = { models: ['hoody-ai/hoody-free', 'acme/swift-1', 'acme/deep-9', 'fusion/council'].map((spec) => ({ spec })) };
let catalogueFails = false;
let answer: (c: Call) => Reply | undefined = () => undefined;
const serve = (c: Call): Reply => {
  const mine = answer(c);
  if (mine) return mine;
  if (/\/acp\/agents(\?|$)/.test(c.url)) return { status: 200, body: ACP };
  if (/\/agents(\?|$)/.test(c.url)) return { status: 200, body: AGENTS };
  if (/\/providers(\?|$)/.test(c.url)) return catalogueFails ? { status: 500, body: {} } : { status: 200, body: CAT_PROVIDERS };
  if (/\/models(\?|$)/.test(c.url)) return catalogueFails ? { status: 500, body: {} } : { status: 200, body: /[?&]ready=true/.test(c.url) ? CAT_READY : CAT_MODELS };
  return { status: 200, body: { data: {} } };
};

const flush = async () => {
  for (let i = 0; i < 10; i++) await act(async () => { await settle(); });
};
let section: SettingsSection = 'workers';
// A newer read of the Bot arriving under the open form (a refresh): the drawer gets the new view, as the page hands it.
let readBot: (b: BotView) => void = () => undefined;
function Holder({ first }: { first: BotView }) {
  const [bot, setBot] = useState(first);
  readBot = setBot;
  return <SettingsDrawer section={section} onSection={(x) => { section = x; }} onClose={() => undefined} bot={bot} models={MODELS} computers={[]} save={saveChange()} saveRules={rules as never} />;
}
async function show(bot: BotView, at: SettingsSection = 'workers'): Promise<void> {
  section = at;
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <Holder first={bot} /> }),
    history: createMemoryHistory({ initialEntries: ['/bots'] }),
  });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  await flush();
}
beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  sent = [];
  shown = { outcome: 'idle' };
  answer = () => undefined;
  catalogueFails = false;
  onFetch(serve);
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});
afterEach(() => cleanup());

const save = () => screen.getByRole('button', { name: /^Save/ });
const querySave = () => screen.queryByRole('button', { name: /^Save/ });
/** Everything beside the one question stands under "More for experts". */
const openFold = async () => {
  const fold = screen.getByRole('button', { name: new RegExp(`^${strings['experts.title']}`) });
  if (fold.getAttribute('aria-expanded') === 'false') await userEvent.click(fold);
};
const field = (label: string) => screen.getByRole('button', { name: new RegExp(`${label}$`) });
/** Easy and hard tasks: one model for all, a note of what suits each, or a model for each. */
const pickMode = async (mode: 'off' | 'suggest' | 'auto') => {
  await openFold();
  await userEvent.click(field(strings['routing.mode']));
  await userEvent.click(await screen.findByRole('option', { name: strings[`routing.mode.${mode}`] }));
  await flush();
};

describe('the words: what the helpers use is said on Model and set on Helpers', () => {
  it('Model says they have a setting of their own and leads to Helpers', async () => {
    await show(botWith(llmOnly), 'model');
    expect(screen.getByText(strings['model.helpersOther'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['model.helpersLink'] }));
    expect(section).toBe('workers');
  });

  it('with no model of their own the list says it is the one of the AI page, never the Bot\'s model', async () => {
    await show(botWith(llmOnly));
    expect(screen.getByText(strings['workers.desc'])).toBeInTheDocument();
    expect(screen.getByRole('radio', { checked: true })).toHaveAccessibleName(new RegExp(strings['helpers.aiPage']));
  });

  it('helpers on Claude alone: the agents of the AI page are not offered (those run on ordinary models)', async () => {
    await show(botWith(acpOnly));
    await openFold();
    expect(screen.queryByRole('switch', { name: new RegExp(strings['agents.any']) })).toBeNull();
  });
});

describe('Claude models: every one the computer offers', () => {
  it('the second model lists them, and one picked saves worker_delegated_model in the one PATCH', async () => {
    await show(botWith(both));
    await openFold();
    await userEvent.click(field(strings['helpers.second']));
    expect(screen.getByRole('option', { name: strings['helpers.second.none'] })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('option', { name: /Opus 5\.5/ }));
    await userEvent.click(save());
    await flush();
    expect(sent).toEqual([{ patch: { worker_delegated_model: 'claude-opus-5-5' }, uid: 'u-chief', revision: 6 }]);
  });
});

describe('A model per task: saved with the section', () => {
  it('one for easy and one for hard tasks sends the whole routing in the one PATCH', async () => {
    await show(botWith(llmOnly));
    await pickMode('auto');
    expect(save()).toBeDisabled(); // both tasks need a model
    expect(screen.getAllByText(strings['routing.pickModel']).length).toBeGreaterThan(0);
    await userEvent.type(screen.getByRole('combobox', { name: new RegExp(`^${strings['routing.light']}`) }), 'Swi');
    await userEvent.click(await screen.findByRole('option', { name: 'Swift 1' }));
    await userEvent.type(screen.getByRole('combobox', { name: new RegExp(`^${strings['routing.heavy']}`) }), 'C');
    expect(screen.queryByRole('option', { name: 'Council' })).toBeNull(); // an ensemble is never offered
    await userEvent.clear(screen.getByRole('combobox', { name: new RegExp(`^${strings['routing.heavy']}`) }));
    await userEvent.type(screen.getByRole('combobox', { name: new RegExp(`^${strings['routing.heavy']}`) }), 'Dee');
    await userEvent.click(await screen.findByRole('option', { name: 'Deep 9' }));
    await userEvent.click(save());
    await flush();
    expect(sent).toEqual([{ patch: { routing: { mode: 'auto', light: { model: 'acme/swift-1', thinking: '' }, heavy: { model: 'acme/deep-9', thinking: '' } } }, uid: 'u-chief', revision: 6 }]);
  });

  it('Thinking shows only for a reasoning model', async () => {
    const r: RoutingSet = { mode: 'suggest', light: { model: 'acme/swift-1', thinking: '' }, heavy: { model: 'acme/deep-9', thinking: 'high' } };
    await show(botWith(llmOnly, { routing: 'suggest', routingSet: r }));
    await openFold();
    expect(screen.queryByRole('button', { name: new RegExp(`${strings['routing.light.thinking']}$`) })).toBeNull();
    expect(screen.getByRole('button', { name: new RegExp(`${strings['routing.heavy.thinking']}$`) })).toBeInTheDocument();
    expect(querySave()).toBeNull(); // held as it is: nothing to save
  });

  it('a Thinking value held on a model the catalogue does not mark stays editable, so it can be taken away', async () => {
    const r: RoutingSet = { mode: 'auto', light: { model: 'acme/swift-1', thinking: 'low' }, heavy: { model: 'acme/deep-9', thinking: '' } };
    await show(botWith(llmOnly, { routing: 'auto', routingSet: r }));
    await openFold();
    expect(screen.getByRole('button', { name: new RegExp(`${strings['routing.light.thinking']}$`) })).toBeInTheDocument();
  });

  it('under Off no tier is drawn; choosing a mode brings both', async () => {
    await show(botWith(llmOnly));
    await openFold();
    expect(screen.queryByRole('combobox', { name: new RegExp(`^${strings['routing.light']}`) })).toBeNull();
    expect(screen.queryByRole('combobox', { name: new RegExp(`^${strings['routing.heavy']}`) })).toBeNull();
    await pickMode('suggest');
    expect(screen.getByRole('combobox', { name: new RegExp(`^${strings['routing.light']}`) })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: new RegExp(`^${strings['routing.heavy']}`) })).toBeInTheDocument();
  });

  it('back to one model for both sends the mode alone where they have a model of their own', async () => {
    const r: RoutingSet = { mode: 'auto', light: { model: 'acme/swift-1', thinking: '' }, heavy: { model: 'acme/deep-9', thinking: '' } };
    await show(botWith({ ...llmOnly, options: { ...options, model: 'acme/swift-1' } }, { routing: 'auto', routingSet: r }));
    await pickMode('off');
    await userEvent.click(save());
    await flush();
    expect(sent.map((x) => x.patch)).toEqual([{ routing: { mode: 'off' } }]);
  });

  it('a 422 on routing.heavy.model marks the heavy field, not the whole section', async () => {
    shown = { outcome: 'failed', code: 'model_unavailable', details: { field: 'routing.heavy.model' } };
    const r: RoutingSet = { mode: 'auto', light: { model: 'acme/swift-1', thinking: '' }, heavy: { model: 'acme/deep-9', thinking: '' } };
    await show(botWith(llmOnly, { routing: 'auto', routingSet: r }));
    // A refusal shows for the section's own save.
    await pickMode('suggest');
    await userEvent.click(save());
    await flush();
    expect(screen.getByText(strings['routing.refused.model'])).toBeInTheDocument();
    expect(screen.queryByText(strings['workers.refused.generic'])).toBeNull();
  });
});

describe('the agents a task may name', () => {
  it('Any agent by default; restricting needs one ticked, then sends the ticked list', async () => {
    await show(botWith(llmOnly));
    await openFold();
    const any = screen.getByRole('switch', { name: new RegExp(strings['agents.any']) });
    expect(any).toBeChecked();
    await userEvent.click(any);
    expect(screen.getByText(strings['agents.pickOne'])).toBeInTheDocument();
    expect(save()).toBeDisabled();
    const list = screen.getByRole('group', { name: strings['agents.label'] });
    expect(within(list).queryByText('bot')).toBeNull(); // the Bot's own agent is never a helper
    await userEvent.click(within(list).getByRole('checkbox', { name: /^research/ }));
    await userEvent.click(save());
    await flush();
    expect(sent.map((x) => x.patch)).toEqual([{ allowed_agents: ['research'] }]);
  });

  it('a Bot limited to some agents opens with them ticked; back to any sends the empty list', async () => {
    await show(botWith(llmOnly, { allowedAgents: ['writer'] }));
    await openFold();
    const any = screen.getByRole('switch', { name: new RegExp(strings['agents.any']) });
    expect(any).not.toBeChecked();
    await userEvent.click(any);
    await userEvent.click(save());
    await flush();
    expect(sent.map((x) => x.patch)).toEqual([{ allowed_agents: [] }]);
  });
});

describe('the section follows its own saves and newer reads without losing an edit', () => {
  it('a saved agent choice reads as saved before the Bot is read again, and going back to the earlier list is an edit again', async () => {
    await show(botWith(llmOnly, { allowedAgents: ['writer'] }));
    const any = () => screen.getByRole('switch', { name: new RegExp(strings['agents.any']) });
    await openFold();
    await userEvent.click(any());
    await userEvent.click(save());
    await flush();
    expect(sent.map((x) => x.patch)).toEqual([{ allowed_agents: [] }]);
    expect(querySave()).toBeNull(); // nothing left to save
    await userEvent.click(any()); // restricted again: the ticks kept from before come back
    expect(within(screen.getByRole('group', { name: strings['agents.label'] })).getByRole('checkbox', { name: /^writer/ })).toBeChecked();
    expect(save()).toBeEnabled();
    await userEvent.click(save());
    await flush();
    expect(sent.map((x) => x.patch)).toEqual([{ allowed_agents: [] }, { allowed_agents: ['writer'] }]);
  });

  it('a saved routing reads as saved before the Bot is read again', async () => {
    await show(botWith(llmOnly));
    await pickMode('suggest');
    await userEvent.type(screen.getByRole('combobox', { name: new RegExp(`^${strings['routing.light']}`) }), 'Swi');
    await userEvent.click(await screen.findByRole('option', { name: 'Swift 1' }));
    await userEvent.type(screen.getByRole('combobox', { name: new RegExp(`^${strings['routing.heavy']}`) }), 'Dee');
    await userEvent.click(await screen.findByRole('option', { name: 'Deep 9' }));
    await userEvent.click(save());
    await flush();
    expect(sent).toHaveLength(1);
    expect(querySave()).toBeNull();
  });

  it('a newer read that takes Hoody models away keeps an unsaved agent edit, its fields and its Save', async () => {
    await show(botWith(both));
    await openFold();
    await userEvent.click(screen.getByRole('switch', { name: new RegExp(strings['agents.any']) }));
    await userEvent.click(within(screen.getByRole('group', { name: strings['agents.label'] })).getByRole('checkbox', { name: /^research/ }));
    await act(async () => readBot(botWith({ ...acpOnly, model: '' }, { guardrailRevision: 7 })));
    await flush();
    expect(screen.getByRole('switch', { name: new RegExp(strings['agents.any']) })).not.toBeChecked();
    expect(within(screen.getByRole('group', { name: strings['agents.label'] })).getByRole('checkbox', { name: /^research/ })).toBeChecked();
  });

  it('a newer read under a clean section is taken: its routing and agents show', async () => {
    await show(botWith(llmOnly));
    const r: RoutingSet = { mode: 'auto', light: { model: 'acme/swift-1', thinking: '' }, heavy: { model: 'acme/deep-9', thinking: '' } };
    await act(async () => readBot(botWith(llmOnly, { guardrailRevision: 7, routing: 'auto', routingSet: r, allowedAgents: ['writer'] })));
    await flush();
    await openFold();
    expect(field(strings['routing.mode'])).toHaveTextContent(strings['routing.mode.auto']);
    expect(screen.getByRole('switch', { name: new RegExp(strings['agents.any']) })).not.toBeChecked();
    expect(querySave()).toBeNull();
  });

  it('a new tier model starts on its default thinking', async () => {
    const r: RoutingSet = { mode: 'auto', light: { model: 'acme/swift-1', thinking: '' }, heavy: { model: 'acme/deep-9', thinking: 'high' } };
    await show(botWith(llmOnly, { routing: 'auto', routingSet: r }));
    await openFold();
    const heavy = screen.getByRole('combobox', { name: new RegExp(`^${strings['routing.heavy']}`) });
    await userEvent.clear(heavy);
    await userEvent.type(heavy, 'Swi');
    await userEvent.click(await screen.findByRole('option', { name: 'Swift 1' }));
    expect(screen.queryByRole('button', { name: new RegExp(`${strings['routing.heavy.thinking']}$`) })).toBeNull(); // not a reasoning model, nothing held
    await userEvent.click(save());
    await flush();
    expect(sent.map((x) => x.patch)).toEqual([{ routing: { mode: 'auto', light: { model: 'acme/swift-1', thinking: '' }, heavy: { model: 'acme/swift-1', thinking: '' } } }]);
  });

  it('a Bot on an ordinary model alone is offered the Claude models at once, before any save', async () => {
    await show(botWith(llmOnly));
    await openFold();
    await userEvent.click(field(strings['helpers.second']));
    expect(screen.getByRole('option', { name: /Opus 5\.5/ })).toBeInTheDocument();
  });

  it('a failed agents read after a good one says so at the list, and keeps what is ticked', async () => {
    await show(botWith(llmOnly, { allowedAgents: ['writer'] }));
    await openFold();
    expect(screen.queryByText(strings['agents.readFailed'])).toBeNull();
    answer = (c) => (/\/agents(\?|$)/.test(c.url) && !/acp/.test(c.url) ? { status: 500, body: { error: { code: 'internal' } } } : undefined);
    await act(async () => { await queryClient.refetchQueries(); });
    await flush();
    expect(screen.getByText(strings['agents.readFailed'])).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: strings['agents.label'] })).getByRole('checkbox', { name: /^writer/ })).toBeChecked();
  });

  it('the agent list is locked with the rest of the section', async () => {
    await show(botWith(llmOnly, { allowedAgents: ['writer'], caps: { botExpect: false, botGateHttp: false, botTurnCancel: false } }));
    await openFold();
    const box = within(screen.getByRole('group', { name: strings['agents.label'] })).getByRole('checkbox', { name: /^writer/ });
    expect(box).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('the rail: two groups, the same sections', () => {
  it('"The Bot itself" and "The helpers it starts" head their sections; Runs on is folded into Model', async () => {
    await show(botWith(llmOnly));
    const rail = screen.getByRole('navigation', { name: strings['settings.rail'] });
    // The rail's one list holds the group heads and the sections, in reading order.
    expect(rail.children).toHaveLength(1);
    const items = Array.from((rail.firstElementChild as HTMLElement).children);
    expect(items.map((c) => c.textContent).filter(Boolean)).toEqual([
      strings['settings.group.bot'],
      expect.stringContaining(strings['model.title']),
      expect.stringContaining(strings['behaviour.title']),
      expect.stringContaining(strings['voice.title']),
      strings['settings.group.helpers'],
      expect.stringContaining(strings['workers.title']),
      expect.stringContaining(strings['guard.title']),
      expect.stringContaining(strings['advanced.title']),
    ]);
    expect(within(rail).getAllByRole('button')).toHaveLength(6);
  });
});

describe('an Antigravity model the Bot holds', () => {
  it('is shown and kept, whatever this computer has, and opening the section leaves nothing to save', async () => {
    await show(botWith({ known: true, backend: 'acp', allowed: ['acp'], agent: 'antigravity', model: 'gemini-9-ultra', options }));
    expect(screen.getByRole('radio', { checked: true })).toHaveAccessibleName(/gemini-9-ultra/);
    expect(querySave()).toBeNull();
  });
});
