// Vitest: the rows a form shows before "More models" (planRows.ts): one row each for Claude, Gemini and ChatGPT until it is
// connected, by what the computer's agent can really do; its models by name once it is. None of the three is ever left out: one
// that cannot be connected now says why.
import data from '@core/providers/rank.rows.json';
import { plan, providers, type agent } from '@core';
import { describe, expect, it } from 'vitest';
import { planAwaitsPick, planSettled } from './planName';
import { formRows, modelName, readyOf } from './planRows';

const SCOPE = { account: 'a', realm: 'r', computer: 'c', gen: 1, boot: 'b' } as unknown as providers.Scope;
const MODELS = [
  { spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' },
  { spec: 'anthropic/one', display_name: 'By key' },
  { spec: 'google/one', display_name: 'Gemini One' },
  { spec: 'google/two', display_name: 'Gemini Two' },
  { spec: 'openai/one', display_name: 'GPT One' },
  { spec: 'openai/two', display_name: 'GPT Two' },
];
const CLAUDES = [{ id: 'claude-opus-5-6', label: 'Claude Opus 5.6' }, { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' }];

interface Made { via?: Record<string, string>; methods?: Record<string, string[]>; without?: string[]; claude?: agent.ClaudeSet | null; ready?: string[] }
function evidence({ via = {}, methods = {}, without = [], claude = { state: 'setup', login: 'out', models: CLAUDES, efforts: [] }, ready = [] }: Made = {}): providers.Evidence {
  const row = (id: string, name: string, m: string[]) => ({ id, prefix: `${id}/`, display_name: name, model_count: MODELS.filter((r) => r.spec.startsWith(`${id}/`) && !without.includes(r.spec)).length, status: { state: via[id] ? 'ready' : 'needs_key', ...(via[id] ? { via: via[id] } : {}), methods: methods[id] ?? m } });
  const cat = providers.catalogue({
    providers: { providers: [{ id: 'hoody-ai', prefix: 'hoody-ai/', status: { state: 'ready', via: 'included', methods: [] } }, row('anthropic', 'Anthropic', ['api_key']), row('google', 'Google Gemini', ['api_key']), row('openai', 'OpenAI', ['api_key', 'signin'])] },
    models: { models: MODELS.filter((m) => !without.includes(m.spec)) },
    ready: { models: [{ spec: 'hoody-ai/hoody-free' }, ...ready.map((spec) => ({ spec }))] },
  });
  return { seq: 1, scope: SCOPE, at: 0, catalogue: { state: 'ok', value: { cat, ready: 'ok' } }, claude: claude ? { state: 'ok', value: claude } : null } as unknown as providers.Evidence;
}
const rows = (ev: providers.Evidence | null, o: { chosen?: string; plans?: boolean } = {}) => formRows(ev, { chosen: o.chosen ?? '', word: 'A model', free: 'Hoody Free', ...(o.plans === undefined ? {} : { plans: o.plans }) });
const said = (list: ReturnType<typeof rows>) => list.map((r) => `${r.label} | ${r.mark} | ${r.connect?.how ?? '-'}`);

describe('nothing connected', () => {
  it('one row each, by account where the agent can sign in', () => {
    const google = { state: 'setup', login: 'out', models: [] } as const;
    expect(said(rows(evidence({ claude: { state: 'setup', login: 'out', models: CLAUDES, efforts: [], google: { ...google, models: [] } } })))).toEqual(['Hoody Free | free | -', 'Claude | signClaude | -', 'Gemini | signGoogle | -', 'ChatGPT | chatgpt | signin']);
  });
  it('where it can only take a key, the key: an agent without Google\'s plan, no ChatGPT sign-in, an agent that runs no Bot on a plan', () => {
    expect(said(rows(evidence()))).toContain('Gemini | key | key');
    expect(said(rows(evidence({ methods: { openai: ['api_key'] } }), { plans: false }))).toEqual(['Hoody Free | free | -', 'Claude | key | key', 'Gemini | key | key', 'OpenAI | key | key']);
  });
  it('a plan chosen on another computer keeps its one row where the agent is too old for it, never a second one by key; signing in would not help there, so it is not asked for', () => {
    expect(said(rows(evidence(), { plans: false, chosen: 'claude-code' })).filter((x) => x.startsWith('Claude'))).toEqual(['Claude | claude | -']);
  });
  it('all three always stand there, in one order; one that cannot be connected now says why and is no model', () => {
    const whys = (list: ReturnType<typeof rows>) => list.map((r) => `${r.label}${r.why ? ` | ${r.why} | ${r.spec}` : ''}`);
    const failed = { ...evidence(), catalogue: { state: 'failed', err: {} } } as unknown as providers.Evidence;
    const reading = { ...evidence(), catalogue: { state: 'loading' } } as unknown as providers.Evidence;
    // Nothing read yet, the read is out, nothing could be read: the same for all three.
    expect(whys(rows(null))).toEqual(['Hoody Free', 'Claude | reading | anthropic/', 'Gemini | reading | google/', 'ChatGPT | reading | openai/']);
    expect(whys(rows({ ...reading, claude: null }))).toEqual(['Hoody Free', 'Claude | reading | anthropic/', 'Gemini | reading | google/', 'ChatGPT | reading | openai/']);
    expect(whys(rows({ ...failed, claude: null }))).toEqual(['Hoody Free', 'Claude | unread | anthropic/', 'Gemini | unread | google/', 'ChatGPT | unread | openai/']);
    // The plans were read and the list of models was not: Claude can be connected already.
    expect(whys(rows(failed))).toEqual(['Hoody Free', 'Claude', 'Gemini | unread | google/', 'ChatGPT | unread | openai/']);
    // No model to use, or neither a key nor a sign-in to give (an older agent names none).
    expect(whys(rows(evidence({ without: ['google/one', 'google/two'], methods: { openai: [] } })))).toEqual(['Hoody Free', 'Claude', 'Gemini | none | google/', 'ChatGPT | none | openai/']);
    // An agent that runs no Bot on a plan and names no way for Anthropic either.
    expect(whys(rows(evidence({ methods: { anthropic: [] } }), { plans: false }))[1]).toBe('Claude | none | anthropic/');
    // Such a row never names a plan or an account that could not be used there: only a key could connect it.
    expect(rows(null, { plans: false }).map((r) => r.mark)).toEqual(['free', 'key', 'key', 'chatgpt']);
    // One that can be connected has no reason, and a model of it that is in use stands for it, not beside it.
    expect(rows(evidence()).some((r) => r.why !== undefined)).toBe(false);
    expect(whys(rows(failed, { chosen: 'openai/two' })).filter((x) => x.startsWith('ChatGPT'))).toEqual([]);
    expect(rows(failed, { chosen: 'openai/two' }).filter((r) => r.spec.startsWith('openai/'))).toHaveLength(1);
  });
  it('a connected provider whose ready models could not be read is to be checked again, never "not offered"', () => {
    const cat = providers.catalogue({ providers: { providers: ['openai', 'google'].map((id) => ({ id, prefix: `${id}/`, display_name: id, model_count: 2, status: { state: 'ready', via: 'stored_key', methods: ['api_key'] } })) } } as never);
    const ev = { ...evidence({ claude: null }), catalogue: { state: 'ok', value: { cat, ready: 'failed' } } } as unknown as providers.Evidence;
    expect(rows(ev, { plans: false }).slice(2).map((r) => [r.label, r.why])).toEqual([['Gemini', 'unread'], ['ChatGPT', 'unread']]);
  });
  it('a plan not signed in is the plan alone, never a model nobody picked; one that was picked stands in that row by its name, not beside it', () => {
    expect(rows(evidence())[1]).toMatchObject({ spec: 'claude-code', label: 'Claude', state: 'needs' });
    expect(said(rows(evidence(), { chosen: 'claude-code' })).filter((x) => x.startsWith('Claude'))).toEqual(['Claude | signClaude | -']);
    // The first of the list too, once it is the person's pick.
    expect(said(rows(evidence(), { chosen: 'claude-code/claude-opus-5-6' }))[1]).toBe('Claude Opus 5.6 | signClaude | -');
    expect(said(rows(evidence(), { chosen: 'claude-code/claude-haiku-5-5' }))[1]).toBe('Claude Haiku 5.5 | signClaude | -');
    expect(said(rows(evidence(), { chosen: 'openai/two' })).filter((x) => x.includes('chatgpt'))).toEqual(['GPT Two | chatgpt | signin']);
    // What is saved already goes by its own name though it is signed out now (a Bot's settings).
    const saved = (chosen: string) => said(formRows(evidence(), { chosen, word: 'A model', free: 'Hoody Free', saved: true }));
    expect(saved('claude-code/claude-opus-5-6')[1]).toBe('Claude Opus 5.6 | signClaude | -');
    expect(saved('openai/one')).toContain('GPT One | chatgpt | signin');
    expect(saved('p/other')[1]).toBe('Claude | signClaude | -');
    // Chosen under the plain name while the agent named no model: still the one row, once it names them.
    expect(said(rows(evidence(), { chosen: 'claude-code/opus' })).filter((x) => x.startsWith('Claude'))).toEqual(['Claude | signClaude | -']);
  });
  it('a Claude model in use keeps its one row before anything is read, with no second row beside it', () => {
    for (const saved of [true, false]) {
      const list = formRows(null, { chosen: 'claude-code/claude-opus-5-6', word: 'A model', free: 'Hoody Free', saved });
      expect(list.filter((r) => r.icon === 'claude')).toHaveLength(1);
      expect(list[1]).toMatchObject({ spec: 'claude-code/claude-opus-5-6', mark: 'claude' });
      expect(list[1]!.why).toBeUndefined();
    }
  });
  it('whose row it is, and what its plain name stands for by now: a press made before the read counts by that', () => {
    const of = (list: ReturnType<typeof rows>, provider: string) => list.filter((r) => r.of?.provider === provider).map((r) => r.of?.press);
    // Before the read nobody knows; the same for all three.
    for (const p of ['anthropic', 'google', 'openai']) expect(of(rows(null), p)).toEqual([null]);
    // Not connected: the row itself, whose press starts the sign-in or asks for the key.
    expect(of(rows(evidence()), 'anthropic')).toEqual(['claude-code']);
    expect(of(rows(evidence()), 'google')).toEqual(['google/']);
    expect(of(rows(evidence()), 'openai')).toEqual(['openai/']);
    // Connected: a plan is the plan alone (its models are then picked from); a provider's one model is what its name stands for, of
    // several the person picks.
    const both = evidence({ claude: { state: 'ready', login: 'in', models: CLAUDES, efforts: [] }, via: { google: 'stored_key', openai: 'signin' }, ready: ['google/two', 'openai/one', 'openai/two'] });
    expect(of(rows(both), 'anthropic')).toEqual(['claude-code', 'claude-code']);
    expect(of(rows(both), 'openai')).toEqual([null]);
    expect(of(rows(evidence({ via: { openai: 'signin' }, ready: ['openai/one'] })), 'openai')).toEqual(['openai/one']);
    // A key pays: the row spoke of the plan or the account before the read, so the person picks, also where only one model works.
    expect(of(rows(both), 'google')).toEqual([null]);
    expect(of(rows(evidence({ via: { openai: 'stored_key' }, ready: ['openai/one'] })), 'openai')).toEqual([null]);
  });
  it('the plans\' own read failed: "doesn\'t offer it" is not said of Gemini, which nobody could tell', () => {
    const unread = (made: Made) => ({ ...evidence(made), claude: { state: 'failed', err: {} } }) as unknown as providers.Evidence;
    const without = { without: ['google/one', 'google/two'] };
    expect(rows(evidence(without))[2]).toMatchObject({ label: 'Gemini', why: 'none' });
    expect(rows(unread(without))[2]).toMatchObject({ label: 'Gemini', why: 'unread' });
    // Only a key could connect it: its plan's read has nothing to say.
    expect(rows(unread(without), { plans: false })[2]).toMatchObject({ label: 'Gemini', why: 'none' });
  });
  it('only Google\'s program is missing: its plan stands there to sign in with, as Claude\'s does, never the key alone', () => {
    const none = { without: ['google/one', 'google/two'] };
    const claude = (google?: agent.ClaudeSet['google']) => ({ state: 'setup', login: 'out', models: CLAUDES, efforts: [], ...(google ? { google } : {}) }) as agent.ClaudeSet;
    const missing = claude({ state: 'absent', models: [], missing: true });
    // Whether a key could be given or not.
    for (const made of [none, {}]) {
      const list = rows(evidence({ ...made, claude: missing }));
      expect(list[2]).toMatchObject({ spec: 'antigravity', label: 'Gemini', mark: 'signGoogle', state: 'needs', of: { provider: 'google', press: 'antigravity' } });
      expect(list[2]!.why).toBeUndefined();
      expect(list.filter((r) => r.icon === 'gemini')).toHaveLength(1);
    }
    // Pressed, it stays that one row.
    expect(said(rows(evidence({ claude: missing }), { chosen: 'antigravity' })).filter((x) => x.startsWith('Gemini'))).toEqual(['Gemini | signGoogle | -']);
    // The agent itself doesn't know Google's plan.
    expect(rows(evidence({ ...none, claude: claude() }))[2]).toMatchObject({ label: 'Gemini', why: 'none' });
    // No plan can run this at all: the program would not help, so it is the key where one can be given.
    expect(rows(evidence({ ...none, claude: missing }), { plans: false })[2]).toMatchObject({ label: 'Gemini', why: 'none' });
    expect(said(rows(evidence({ claude: missing }), { plans: false }))).toContain('Gemini | key | key');
  });
  it('a Claude that could not be read keeps its row beside a list of models that was; nothing is said of Google then but the key', () => {
    // Nor is a sign-in asked for while the agent could not tell whether there is one.
    expect(said(rows(evidence({ claude: { state: 'unknown', models: [], efforts: [] } })))[1]).toBe('Claude | claude | -');
    // Nor while that is still being read.
    expect(said(rows({ ...evidence(), claude: { state: 'loading' } } as unknown as providers.Evidence))[1]).toBe('Claude | claude | -');
    // Where the caller offers no plan, both providers connect by key.
    expect(said(rows(evidence({ claude: null })))).toEqual(['Hoody Free | free | -', 'Claude | key | key', 'Gemini | key | key', 'ChatGPT | chatgpt | signin']);
  });
});

describe('connected', () => {
  it('its models by their own names; signed in and only not switched on counts as connected', () => {
    const list = said(rows(evidence({ claude: { state: 'setup', login: 'in', models: CLAUDES, efforts: [] }, via: { google: 'stored_key', openai: 'signin' }, ready: ['google/two', 'openai/one', 'openai/two'] })));
    expect(list).toEqual(['Hoody Free | free | -', 'Claude Opus 5.6 | claude | -', 'Claude Haiku 5.5 | claude | -', 'Gemini Two | key | -', 'GPT One | chatgpt | -']);
  });
  it('signed in after the plan alone was pressed: its models, none of them chosen, and no row "Claude" beside them; one that is saved so keeps its row', () => {
    const ev = evidence({ claude: { state: 'ready', login: 'in', models: CLAUDES, efforts: [] } });
    const at = (o: { chosen: string; saved?: boolean }) => said(formRows(ev, { word: 'A model', free: 'Hoody Free', ...o })).filter((x) => x.startsWith('Claude'));
    expect(at({ chosen: 'claude-code' })).toEqual(['Claude Opus 5.6 | claude | -', 'Claude Haiku 5.5 | claude | -']);
    expect(at({ chosen: 'claude-code', saved: true })).toEqual(['Claude Opus 5.6 | claude | -', 'Claude Haiku 5.5 | claude | -', 'Claude | claude | -']);
    expect(planAwaitsPick(ev, 'claude-code')).toBe(true);
    expect(planAwaitsPick(ev, 'claude-code/claude-opus-5-6')).toBe(false);
    expect(planAwaitsPick(evidence(), 'claude-code'), 'not signed in yet').toBe(false);
    // An agent that names no model leaves nothing to pick from: the plan alone is then the choice.
    expect(planAwaitsPick(evidence({ claude: { state: 'ready', login: 'in', models: [], efforts: [] } }), 'claude-code')).toBe(false);
  });
  it('after connecting, the row\'s own model is used when it is ready, else the first ready one of its provider', () => {
    expect(readyOf(evidence({ via: { openai: 'signin' }, ready: ['openai/one', 'openai/two'] }), 'openai', 'openai/two')).toBe('openai/two');
    expect(readyOf(evidence({ via: { openai: 'signin' }, ready: ['openai/two'] }), 'openai', 'openai/one')).toBe('openai/two');
    expect(readyOf(evidence({ via: { openai: 'signin' } }), 'openai', 'openai/one')).toBeNull();
  });
  it('a model chosen as plain "Claude" becomes the real one the agent names', () => {
    const ev = evidence({ claude: { state: 'ready', login: 'in', models: CLAUDES, efforts: [] } });
    expect(planSettled(ev, 'claude-code')).toBe('claude-code/claude-opus-5-6');
    expect(planSettled(ev, 'claude-code/haiku')).toBe('claude-code/claude-haiku-5-5');
    expect(planSettled(ev, 'claude-code/claude-haiku-5-5')).toBeNull();
    expect(planSettled(evidence({ claude: { state: 'ready', login: 'in', models: [], efforts: [] } }), 'claude-code')).toBeNull();
  });
  it('Hoody Free has its name before the models are read, never its id', () => {
    expect(modelName(null, providers.FREE, 'A model')).toBe('Hoody Free');
    expect(modelName(evidence(), providers.FREE, 'A model')).toBe('Hoody Free');
  });
});

describe('account models', () => {
  const specs = (rows: readonly { spec: string }[]) => rows.map(r => r.spec);
  const chat = ['gpt-6.3-astra', 'gpt-6.2-sol', 'gpt-6.1-terra', 'gpt-6-luna', 'gpt-6.2-astra', 'gpt-6.1-sol', 'gpt-6-astra', 'gpt-6-sol', 'gpt-5.6-luna'];
  const served = data.openai.filter(r => chat.includes(r.spec.split('/')[1]!));
  const account = (id: keyof typeof data, models: providers.RawModel[], via = 'stored_key') => {
    const cat = providers.catalogue({
      providers: { providers: [{ id, status: { state: 'ready', via } }] },
      models: { models }, ready: { models },
    });
    return { ...evidence(), catalogue: { state: 'ok' as const, value: { cat, ready: 'ok' as const, sig: providers.catalogueSig(cat) } } };
  };

  it('shows only the newest families served by the sign-in and keeps an older pick', () => {
    const ev = account('openai', served, 'signin');
    const chosen = 'openai/gpt-5.6-luna';
    expect(specs(rows(ev, { chosen }).filter(r => r.mark === 'chatgpt')))
      .toEqual([...chat.slice(0, 4).map(id => 'openai/' + id), chosen]);
    expect(readyOf(ev, 'openai', 'openai/')).toBe('openai/gpt-6.3-astra');
  });

  it.each(['openai', 'anthropic', 'google'] as const)('ranks %s by key in the form', id => {
    const models = data[id];
    const ev = account(id, models);
    const leads = specs(providers.leadModels<providers.RawModel>(models));
    expect(specs(rows(ev, { plans: false }).filter(r => r.of?.provider === id))).toEqual(leads);
    expect(readyOf(ev, id, id + '/')).toBe(leads[0]);
  });

  it('uses plan ids for ranking and keeps the startup model first on ties', () => {
    const ids = (rows: providers.RawModel[]) => rows.map(r => ({ id: r.spec.split('/')[1]!, label: r.display_name! }));
    const models = ids(data.anthropic).reverse();
    const google = { state: 'ready' as const, login: 'in' as const, models: ids(data.google) };
    const ev = evidence({ claude: { state: 'ready', login: 'in', efforts: [], models, google } });
    const list = rows(ev);
    expect(specs(list.filter(r => r.mark === 'claude'))).toEqual(
      ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5', 'claude-fable-5-2'].map(id => plan.planSpec('claude', id)));
    expect(specs(list.filter(r => r.mark === 'antigravity'))).toEqual(
      ['gemini-4-argon', 'gemini-4-carbon', 'gemini-4-hydrogen', 'gemini-4-neon'].map(id => plan.planSpec('antigravity', id)));
    expect(plan.planStart('antigravity', google.models)).toBe(plan.planSpec('antigravity', google.models[0]!.id));
  });
});
