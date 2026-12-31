// What a computer says of its models, as the list takes it: a provider is only said to be missing where that is known, and a plan that is
// signed in never reads "Sign in", also where only a key works.
import { providers, type agent } from '@core';
import { describe, expect, it } from 'vitest';
import { modelsFrom, planPressed, plansFrom, type EvidenceWords } from './modelEvidence';

type State = 'ready' | 'needs_key' | 'unknown';
const words: EvidenceWords = { ensembles: 'Several', claude: 'Claude', claudeDefault: 'Claude', google: 'Google', provider: 'Provider', model: 'Model', byKey: (name) => `needs a ${name} key` };
const SIGNED_IN: agent.ClaudeSet = { state: 'ready', login: 'in', models: [{ id: 'claude-opus-5-6', label: 'Claude Opus 5.6' }], efforts: ['low'] };
const SIGNED_OUT: agent.ClaudeSet = { ...SIGNED_IN, state: 'setup', login: 'out' };

const provider = (id: string, state: State) => ({ id, prefix: `${id}/`, display_name: id, status: { state, methods: ['api_key'] } });
const cat = (states: Partial<Record<'anthropic' | 'openai' | 'google', State>>) => providers.catalogue({
  providers: { providers: [{ id: 'hoody-ai', prefix: 'hoody-ai/', status: { state: 'ready', via: 'included', methods: [] } }, ...Object.entries(states).map(([id, state]) => provider(id, state))] },
  models: { models: [{ spec: providers.FREE, display_name: 'Hoody Free' }] },
  ready: { models: [{ spec: providers.FREE }] },
});
const evidence = (states: Partial<Record<'anthropic' | 'openai' | 'google', State>> | 'failed', claude: agent.ClaudeSet | null) => ({
  seq: 1, scope: {}, at: 0, claude: claude && { state: 'ok', value: claude },
  catalogue: states === 'failed' ? { state: 'failed', err: { status: 500 } } : { state: 'ok', value: { cat: cat(states), ready: 'ok' } },
}) as unknown as providers.Evidence;
const rules = (plans: boolean) => providers.rulesFor('default', { plans });
const rows = (ev: providers.Evidence, plans: boolean) => modelsFrom(ev, { rules: rules(plans), purpose: 'default', value: '' }, words);
const says = (ev: providers.Evidence, plans = true) => Object.fromEntries(plansFrom(ev, rows(ev, plans)).map((p) => [p.id, p.connected]));

describe('the providers on top', () => {
  it('a key that is there connects its provider, one that is missing asks for it, one that could not be checked says nothing', () => {
    expect(says(evidence({ openai: 'ready' }, SIGNED_IN))).toMatchObject({ openai: true });
    expect(says(evidence({ openai: 'needs_key' }, SIGNED_IN))).toMatchObject({ openai: false });
    expect(says(evidence({ openai: 'unknown' }, SIGNED_IN))).toMatchObject({ openai: undefined });
  });

  it('Claude signed in on its plan is connected, whatever its key says and whether this place can use the plan', () => {
    expect(says(evidence({ anthropic: 'needs_key' }, SIGNED_IN))).toMatchObject({ claude: true });
    expect(says(evidence({ anthropic: 'needs_key' }, SIGNED_IN), false)).toMatchObject({ claude: true });
    expect(says(evidence({ anthropic: 'needs_key' }, SIGNED_OUT))).toMatchObject({ claude: false });
  });

  it('the list of providers could not be read: the plan still says what it knows, and no key is called missing', () => {
    expect(says(evidence('failed', SIGNED_OUT))).toMatchObject({ claude: false, openai: undefined });
    expect(says(evidence('failed', SIGNED_IN))).toMatchObject({ claude: true, openai: undefined });
  });
});

describe('what a press that needs a connection leads to', () => {
  const missing: agent.ClaudeSet = { ...SIGNED_OUT, google: { state: 'absent', missing: true, models: [], efforts: [] } };

  it('the plan of the provider, also where only its program is missing', () => {
    expect(planPressed(evidence({}, SIGNED_OUT), 'claude')).toBe('claude-code');
    expect(planPressed(evidence({}, missing), 'google')).toBe('antigravity');
    expect(planPressed(null, 'google')).toBe('antigravity');
  });

  it('a key where the computer\'s agent has no such plan, for the provider and for a model of the plan', () => {
    expect(planPressed(evidence({}, SIGNED_OUT), 'google')).toBeNull();
    expect(planPressed(evidence({}, SIGNED_OUT), 'google', 'antigravity/gemini-3-pro')).toBeNull();
    expect(planPressed(evidence({}, SIGNED_OUT), 'openai')).toBeNull();
  });

  it('the plan that is in use is never called a key\'s model', () => {
    const list = modelsFrom(evidence({ anthropic: 'needs_key' }, SIGNED_IN), { rules: rules(false), purpose: 'default', value: 'claude-code' }, words);
    expect(list?.some((m) => m.disabledReason)).toBe(false);
  });
});

describe('the rows', () => {
  it('the models of a plan stand there although the list of providers could not be read', () => {
    expect(rows(evidence('failed', SIGNED_IN), true)?.map((m) => m.spec)).toContain('claude-code/claude-opus-5-6');
    expect(rows(evidence('failed', SIGNED_OUT), true)).toBeUndefined();
  });

  it('where a plan can not be used its models stay in sight and say what works; with a key they are left out', () => {
    const opus = (ev: providers.Evidence) => rows(ev, false)?.find((m) => m.spec === 'claude-code/claude-opus-5-6');
    expect(opus(evidence({ anthropic: 'needs_key' }, SIGNED_IN))?.disabledReason).toBe('needs a Claude key');
    expect(opus(evidence({ anthropic: 'ready' }, SIGNED_IN))).toBeUndefined();
    expect(rows(evidence({ anthropic: 'needs_key' }, SIGNED_IN), true)?.find((m) => m.spec === 'claude-code/claude-opus-5-6')?.disabledReason).toBeUndefined();
  });
});

describe('what a model can do', () => {
  it('is what the computer says of it: no word, no ability; a plan\'s model thinks where the plan names levels', () => {
    const ev = evidence({ openai: 'ready' }, SIGNED_IN);
    const read = (ev.catalogue as { value: { cat: providers.Catalogue } }).value;
    read.cat = providers.catalogue({
      providers: { providers: [provider('openai', 'ready')] },
      models: { models: [
        { spec: 'openai/a', display_name: 'A', reasoning: true, input_modalities: ['text', 'image'], tool_call: true },
        { spec: 'openai/b', display_name: 'B', input_modalities: [], tool_call: false },
      ] },
      ready: { models: [{ spec: 'openai/a' }, { spec: 'openai/b' }] },
    });
    const can = Object.fromEntries(rows(ev, true)!.map((m) => [m.spec, m.can]));
    expect(can['openai/a']).toEqual(['thinking', 'images', 'tools']);
    expect(can['openai/b']).toEqual([]);
    expect(can['claude-code/claude-opus-5-6']).toEqual(['thinking']);
  });
});
