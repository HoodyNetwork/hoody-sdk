// Vitest: what a computer says of its models, as the one model list takes it (kit/pick modelEvidence): Claude, Google and OpenAI are there
// whatever they still need, each once, and one that isn't connected leads to its sign-in.
import { providers, type agent } from '@core';
import { describe, expect, it, vi } from 'vitest';
import { modelsFrom, plansFrom } from '../pick/modelEvidence';
import { makerOf } from '../pick/modelList.pure';

const CLAUDES = [{ id: 'claude-opus-5-6', label: 'Claude Opus 5.6' }];
const row = (id: string, name: string, methods: string[]) => ({ id, prefix: `${id}/`, display_name: name, status: { state: 'needs_key', methods } });

function evidence(claude: agent.ClaudeSet): providers.Evidence {
  const cat = providers.catalogue({
    providers: { providers: [{ id: 'hoody-ai', prefix: 'hoody-ai/', status: { state: 'ready', via: 'included', methods: [] } }, row('anthropic', 'Anthropic', ['api_key']), row('google', 'Google Gemini', ['api_key']), row('openai', 'OpenAI', ['signin', 'api_key'])] },
    models: { models: [{ spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' }, { spec: 'anthropic/one', display_name: 'By key' }, { spec: 'google/one', display_name: 'Gemini One' }, { spec: 'openai/one', display_name: 'GPT One' }] },
    ready: { models: [{ spec: 'hoody-ai/hoody-free' }] },
  });
  return { seq: 1, scope: {}, at: 0, catalogue: { state: 'ok', value: { cat, ready: 'ok' } }, claude: { state: 'ok', value: claude } } as unknown as providers.Evidence;
}
const WORDS = { ensembles: 'Several', claude: 'Claude', claudeDefault: 'Claude', google: 'Google', provider: 'Provider', model: 'Model' };
const rows = (ev: providers.Evidence, value = 'hoody-ai/hoody-free') => modelsFrom(ev, { rules: providers.rulesFor('agent', { plans: true }), purpose: 'default', value, levels: 'own' }, WORDS)!;

const OUT: agent.ClaudeSet = { state: 'setup', login: 'out', models: CLAUDES, efforts: [] };

describe('the models of a computer', () => {
  it('has a model of each of the three, before anything is connected', () => {
    const makers = new Set(rows(evidence(OUT)).map(makerOf));
    for (const id of ['claude', 'openai', 'google'] as const) expect(makers.has(id)).toBe(true);
  });

  it('no model stands there twice', () => {
    const specs = rows(evidence({ ...OUT, google: { state: 'setup', login: 'out', models: [] } } as agent.ClaudeSet), 'openai/one').map((m) => m.spec);
    expect(new Set(specs).size).toBe(specs.length);
  });

  it('each of the three that is not connected has its way to the sign-in', () => {
    const ev = evidence(OUT), go = vi.fn();
    const plans = plansFrom(ev, rows(ev), go);
    expect(plans.map((p) => [p.id, p.connected])).toEqual([['claude', false], ['openai', false], ['google', false]]);
    for (const p of plans) p.onConnect?.();
    expect(go.mock.calls.map((c) => c[0])).toEqual(['claude', 'openai', 'google']);
  });

  it('a model that could not be checked asks for no sign-in: whether its provider is connected is not known', () => {
    const ev = evidence(OUT);
    const unsure = rows(ev).map((m) => (makerOf(m) === 'openai' ? { ...m, ready: 'unknown' as const } : m));
    expect(plansFrom(ev, unsure).find((p) => p.id === 'openai')?.connected).toBeUndefined();
  });

  it('nothing is said of a computer that was not read', () => {
    expect(modelsFrom(null, { rules: providers.rulesFor('agent'), purpose: 'default', value: '' }, WORDS)).toBeUndefined();
    expect(plansFrom(null, undefined).every((p) => p.connected === undefined)).toBe(true);
  });

  it('Hoody Free takes no thinking level', () => {
    expect(rows(evidence(OUT)).find((m) => m.spec === providers.FREE)?.levels).toEqual([]);
  });
});
