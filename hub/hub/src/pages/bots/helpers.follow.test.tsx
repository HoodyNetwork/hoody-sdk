// What a Bot's helpers run on: the one checkbox "Use <model> for its helpers too". Checked means that nothing is set for them, so
// nothing is sent; checked again is one write of nulls with routing off; unchecked sends the choice, whole. What the view shows
// for helpers that follow the Bot is what they run on now, never a choice, and no save sends it back.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, userEvent } from '@app/testing';
import { CoreQueryProvider, queryClient } from '@core';
import { boot, settle } from '@core/test/env';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { followsBot, helpersElsewhere, helpersOnBot, registerTargets, workersOf, type BotView, type Change, type GuardrailsResult, type ModelRow, type SavedSettings, type SettingsPatch, type Workers } from './data';
import { FOLLOW_BOT, helperFieldsOf, helpersSpec, isCombined, workersAfter, workersDirty, workersFormOf, workersPatch, type SettingsSection } from './logic';
import { modelField, queryModelField } from './modelField.testing';
import { BOT_PROOFS } from './parts/proofs';
import { SettingsDrawer } from './parts/SettingsDrawer';
import strings from './strings.en.json';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const KEY = `c1~${R1}~chief`;
const options = { model: '', thinking: '' as const, effort: '' as const };
/** A Bot on Claude with nothing set for its helpers: the view shows what follows from the Bot. */
const onClaude: Workers = { known: true, backend: 'acp', allowed: ['acp'], agent: 'claude', model: 'claude-opus-5-6', options, follows: true };
const onHoody: Workers = { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '', options: { ...options, model: 'p/a' }, follows: true };
const chosen: Workers = { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '', options: { ...options, model: 'p/b' }, follows: false };
/** Everything the Hub could send about helpers. */
const HELPER_FIELDS = ['worker_backend', 'allowed_worker_backends', 'worker_delegated_agent', 'worker_delegated_model', 'worker_delegated_effort', 'worker_model', 'worker_thinking', 'routing'];

describe('the view\'s yes or no', () => {
  it('is read in one place, and an agent that does not say it leaves it open', () => {
    expect(followsBot({ workers_follow_bot: true })).toBe(true);
    expect(followsBot({ workers_follow_bot: false })).toBe(false);
    expect(followsBot({})).toBeUndefined();
    expect(followsBot({ workers_follow_bot: 'yes' })).toBeUndefined();
    const raw = { worker_backend: 'acp', allowed_worker_backends: ['acp'], worker_delegated_agent: 'claude', worker_delegated_model: 'claude-opus-5-6' };
    expect(workersOf({ ...raw, workers_follow_bot: true }).follows).toBe(true);
    expect('follows' in workersOf(raw)).toBe(false);
  });
});

describe('a model of the helpers\' own: exactly that model', () => {
  it.each([
    ['Claude', 'claude-code/claude-sonnet-5-6', { worker_backend: 'acp', allowed_worker_backends: ['acp'], worker_delegated_agent: 'claude', worker_delegated_model: 'claude-sonnet-5-6' }],
    ['Gemini by account', 'antigravity/gemini-3-pro', { worker_backend: 'acp', allowed_worker_backends: ['acp'], worker_delegated_agent: 'antigravity', worker_delegated_model: 'gemini-3-pro' }],
    ['Gemini by key', 'google/gemini-3-pro', { worker_backend: 'llm', allowed_worker_backends: ['llm'], worker_model: 'google/gemini-3-pro' }],
    ['a Hoody model', 'hoody-ai/hoody-fast', { worker_backend: 'llm', allowed_worker_backends: ['llm'], worker_model: 'hoody-ai/hoody-fast' }],
    ['Hoody Free', 'hoody-ai/hoody-free', { worker_backend: 'llm', allowed_worker_backends: ['llm'], worker_model: 'hoody-ai/hoody-free' }],
  ])('%s', (_n, spec, sent) => {
    expect(helperFieldsOf(spec)).toEqual(sent);
  });
  it('a combined model is known by its spec', () => {
    expect(isCombined('fusion/best-of-three')).toBe(true);
    expect(isCombined('hoody-ai/hoody-free')).toBe(false);
  });
  it('a Bot just made: sent only where the agent does not say whether they follow, and there is a model for them', () => {
    expect(helpersOnBot({}, 'p/a')).toEqual(helperFieldsOf('p/a'));
    expect(helpersOnBot({}, 'claude-code/')).toEqual(helperFieldsOf('claude-code/'));
    for (const said of [true, false]) expect(helpersOnBot({ workers_follow_bot: said }, 'p/a')).toBeUndefined();
    for (const spec of ['', 'fusion/best-of-three']) expect(helpersOnBot({}, spec)).toBeUndefined();
  });
  it('they may run on another model until the agent\'s answer holds every field that was sent', () => {
    expect(helpersElsewhere({}, 'p/a')).toBe(true);
    expect(helpersElsewhere({ ...helperFieldsOf('p/b'), worker_thinking: '' }, 'p/a')).toBe(true);
    expect(helpersElsewhere({ ...helperFieldsOf('p/a'), worker_thinking: '' }, 'p/a')).toBe(false);
    expect(helpersElsewhere({ ...helperFieldsOf('p/a'), allowed_worker_backends: ['llm', 'acp'] }, 'p/a')).toBe(true);
    for (const said of [true, false]) expect(helpersElsewhere({ workers_follow_bot: said }, 'p/a')).toBe(false);
  });
});

describe('the form', () => {
  it('helpers that follow the Bot: nothing to save, and nothing is sent back', () => {
    for (const w of [onClaude, onHoody]) {
      expect(workersDirty(workersFormOf(w), w)).toBe(false);
      expect(workersPatch(workersFormOf(w), w)).toEqual({});
    }
    expect([helpersSpec(onClaude), helpersSpec(onHoody)]).toEqual(['claude-code/claude-opus-5-6', 'p/a']);
  });
  it('unchecked: the choice as it stands there, whole', () => {
    expect(workersPatch({ ...workersFormOf(onClaude), follow: false }, onClaude)).toEqual({ worker_backend: 'acp', allowed_worker_backends: ['acp'], worker_delegated_agent: 'claude', worker_delegated_model: 'claude-opus-5-6', worker_delegated_effort: '' });
    expect(workersPatch({ ...workersFormOf(onHoody), follow: false, hModel: 'p/b' }, onHoody)).toEqual({ worker_backend: 'llm', allowed_worker_backends: ['llm'], worker_model: 'p/b', worker_thinking: '' });
  });
  it('checked again: one write that takes every choice away, routing too; then there is nothing more to send', () => {
    const f = { ...workersFormOf(chosen), follow: true };
    expect(workersDirty(f, chosen)).toBe(true);
    expect(workersPatch(f, chosen)).toEqual(FOLLOW_BOT);
    expect(Object.keys(FOLLOW_BOT).sort()).toEqual([...HELPER_FIELDS].sort());
    expect(Object.entries(FOLLOW_BOT).filter(([k]) => k !== 'routing').every(([, v]) => v === null)).toBe(true);
    const after = workersAfter(f, chosen);
    expect(after.follows).toBe(true);
    expect(workersPatch(workersFormOf(after), after)).toEqual({});
  });
  it('an agent that does not say it: as it always was', () => {
    const old: Workers = { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '' };
    expect('follow' in workersFormOf(old)).toBe(false);
    expect(workersPatch({ ...workersFormOf(old), acp: true }, old)).toEqual({ allowed_worker_backends: ['llm', 'acp'], worker_delegated_agent: 'claude' });
  });
});

describe('a save whose answer never came', () => {
  const press = (patch: SettingsPatch) => ({ botKey: KEY, uid: 'u-chief', revision: 4, patch });
  const view = (workers: Workers) => ({ ok: true, id: 'chief', uid: 'u-chief', name: 'Chief', role: '', instructions: '', model: 'p/a', yolo: false, guardrailCheck: 'off', allowedComputers: null, allowedAgents: null, guardrails: [], guardrailRevision: 5, gate: null, turnRunning: false, turnId: null, sessionId: null, workers, lead: null });
  const judge = (patch: SettingsPatch, workers: Workers) => BOT_PROOFS.saveSettings.proves(BOT_PROOFS.saveSettings.identity(press(patch)), [[{ [KEY]: view(workers) }]]);
  it('following is proved by the view\'s yes, a choice never by values that only follow from the Bot', () => {
    expect(judge({ ...FOLLOW_BOT }, onClaude)).toBe('applied');
    expect(judge({ ...FOLLOW_BOT }, chosen)).toBeUndefined();
    const own = helperFieldsOf('claude-code/claude-opus-5-6');
    expect(judge(own, { ...onClaude, follows: false })).toBe('applied');
    expect(judge(own, onClaude)).toBeUndefined();
  });
});

type Sent = { patch: SettingsPatch; uid?: string; revision?: number };
let sent: Sent[] = [];
const models = [{ spec: 'p/a', label: 'Model A', provider: 'p', providerLabel: 'P', source: 'catalogue', ready: 'ready', computerDefault: false }, { spec: 'p/b', label: 'Model B', provider: 'p', providerLabel: 'P', source: 'catalogue', ready: 'ready', computerDefault: false }] as unknown as ModelRow[];
const botWith = (workers: Workers, extra: Partial<BotView> = {}): BotView =>
  ({
    key: KEY, id: 'chief', uid: 'u-chief', name: 'Chief', role: '', instructions: '', model: 'p/a', modelLabel: 'Model A',
    provider: { id: 'p', label: 'P', ready: 'ready' }, yolo: false, gate: null, turnRunning: false, turnId: null, sessionModel: null,
    pausedAtLimit: false, queued: 0, tasksOpen: 0, allowedComputers: null, allowedAgents: null, guardrails: [], guardrailCheck: 'off',
    guardrailRevision: 6, checkerOk: true, routing: 'off', async: false, waitSeconds: 0, realtimeMaxItems: 0,
    speech: { enabled: false, ready: null, why: null, config: null }, workers, caps: { botExpect: true, botGateHttp: true, botTurnCancel: true }, attention: [], createdAt: '',
    ...extra,
  }) as BotView;
const rules = { run: async () => ({ outcome: 'done' as const }), outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false, readBack: async () => true, dismiss: () => undefined, reset: () => undefined } as unknown as Change<GuardrailsResult, never>;
const save = {
  run: async (v: Sent) => {
    sent.push(v);
    return { outcome: 'done' as const, data: { revision: 7 } };
  },
  outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false, readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
} as unknown as Change<SavedSettings, Sent>;
function Host({ bot, first }: { bot: BotView; first: SettingsSection }) {
  const [section, setSection] = useState<SettingsSection>(first);
  return <SettingsDrawer section={section} onSection={setSection} onClose={() => undefined} bot={bot} models={models} computers={[]} save={save} saveRules={rules as never} />;
}
const flush = async () => {
  for (let i = 0; i < 10; i++) await act(async () => { await settle(); });
};
async function show(bot: BotView, first: SettingsSection = 'workers'): Promise<void> {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Host bot={bot} first={first} /> }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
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
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});
afterEach(() => cleanup());

/** Whose model they use: the Bot's own, or another one. */
const whose = () => screen.getByRole('button', { name: new RegExp(`${strings['helpers.whose']}$`) });
const queryWhose = () => screen.queryByRole('button', { name: new RegExp(`${strings['helpers.whose']}$`) });
const pickWhose = async (k: 'same' | 'own') => {
  await userEvent.click(whose());
  await userEvent.click(await screen.findByRole('option', { name: strings[`helpers.whose.${k}`] }));
  await flush();
};
const SAME = strings['helpers.whose.same'];
/** The model they run on, as their own list shows it. */
const held = () => modelField(strings['helpers.which']);
const pressSave = async () => {
  await userEvent.click(screen.getByRole('button', { name: /^Save/ }));
  await flush();
};

describe('Settings, Helpers', () => {
  it('nothing chosen: the same as the Bot, whose model is named; there is no list of models, and none of the old sentences', async () => {
    await show(botWith(onHoody));
    expect(whose()).toHaveTextContent(SAME);
    expect(screen.getByText(strings['helpers.whose.sameHelp'].replace('{{model}}', 'Model A'))).toBeInTheDocument();
    expect(screen.queryByText(strings['routing.mode'])).toBeNull();
    expect(screen.queryByText(strings['helpers.second'])).toBeNull();
    expect(queryModelField(strings['helpers.which'])).toBeNull();
    expect(document.body.textContent).not.toMatch(/their own models|Use the agent.s model/);
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
  });

  it('something else changed and saved: no helper field is sent', async () => {
    await show(botWith(onHoody), 'behaviour');
    await userEvent.type(screen.getByRole('textbox', { name: strings['behaviour.role'] }), 'Watcher');
    await pressSave();
    expect(sent).toHaveLength(1);
    expect(Object.keys(sent[0]!.patch).filter((k) => HELPER_FIELDS.includes(k))).toEqual([]);
  });

  it('how helpers inside a task run is changed: that alone is sent, and they still follow the Bot', async () => {
    await show(botWith({ ...onHoody, parallel: { mode: '', max: null } }));
    await userEvent.click(screen.getByRole('button', { name: new RegExp(strings['workers.parallel.max']) }));
    await userEvent.click(await screen.findByRole('option', { name: '3' }));
    await flush();
    expect(whose()).toHaveTextContent(SAME);
    await pressSave();
    expect(sent.map((s) => s.patch)).toEqual([{ max_parallel_helpers: 3 }]);
  });

  it('another one: the list opens on what they run on now, and is sent whole', async () => {
    await show(botWith(onHoody));
    await pickWhose('own');
    expect(held()).toBeInTheDocument();
    await pressSave();
    expect(sent.map((s) => s.patch)).toEqual([{ worker_backend: 'llm', allowed_worker_backends: ['llm'], worker_model: 'p/a', worker_thinking: '' }]);
  });

  it('a model of their own: another one; the same as the Bot again is the one write of nulls, routing off', async () => {
    await show(botWith(chosen, { routing: 'auto', routingSet: { mode: 'auto', light: { model: 'p/a', thinking: '' }, heavy: { model: 'p/b', thinking: '' } } }));
    expect(whose()).toHaveTextContent(strings['helpers.whose.own']);
    await pickWhose('same');
    await pressSave();
    expect(sent).toEqual([{ patch: FOLLOW_BOT, uid: 'u-chief', revision: 6 }]);
    // Saved: nothing is left to save, and that choice was the last word on routing too.
    expect(whose()).toHaveTextContent(SAME);
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
  });

  it('a combined model: "Another one" is a value to read, one line says why, and opening the section changes nothing', async () => {
    await show(botWith({ ...onHoody, options }, { model: 'fusion/best-of-three', modelLabel: 'Best of three' }));
    expect(queryWhose()).toBeNull();
    expect(screen.getByText(strings['helpers.whose']).closest('[data-sg-row]')).toHaveTextContent(strings['helpers.whose.own']);
    expect(screen.getByText(strings['helpers.combined'])).toBeInTheDocument();
    expect(held()).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
  });

  it('an agent that does not say whether they follow: that choice is not offered, and the list is there', async () => {
    await show(botWith({ known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '', options }));
    expect(screen.queryByText(strings['helpers.whose'])).toBeNull();
    expect(held()).toHaveAccessibleName(new RegExp(strings['helpers.aiPage']));
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
  });
});

describe('Settings, Model: what the helpers use is said there and changed in one place', () => {
  const value = () => screen.getByText(strings['helpers.whose']).closest('[data-sg-row]');
  it('they follow: one line says so, its link leads to Helpers, and nothing is sent', async () => {
    await show(botWith(onHoody), 'model');
    expect(queryWhose()).toBeNull();
    expect(value()).toHaveTextContent(SAME);
    await userEvent.click(screen.getByRole('button', { name: strings['model.helpersLink'] }));
    await flush();
    expect(screen.getByText(strings['workers.desc'])).toBeInTheDocument();
    expect(whose()).toHaveTextContent(SAME);
    expect(sent).toEqual([]);
  });

  it('a model of their own is named; a setting that is no one model is said without a name', async () => {
    await show(botWith(chosen), 'model');
    expect(value()).toHaveTextContent('Model B');
    cleanup();
    await show(botWith(chosen, { routing: 'auto', routingSet: { mode: 'auto', light: { model: 'p/a', thinking: '' }, heavy: { model: 'p/b', thinking: '' } } }), 'model');
    expect(value()).toHaveTextContent(strings['helpers.nowRouting']);
    expect(sent).toEqual([]);
  });
});
