// The bots fixtures answer the provider reads the model picker makes (providers, models, ready models, version), so in fixture
// mode readiness is known instead of failed; the held-start state keeps them beside its lifecycle rules, and the empty-models
// state reads an empty catalogue.
import { bootFixtureCore, lifecycleFixtures, providers, type FixtureRule } from '@core';
import { describe, expect, it } from 'vitest';
import fixtures from './fixtures';

const target = { project: { id: 'p-1' }, container: { id: 'c-atlas', server_name: 'atlas-srv' } };
const NAMES = { model: 'Model', provider: 'Provider' };
// Every model, connected or not, as the AI page reads them.
const whole = () => providers.readCatalogue(providers.providersApi(target) as providers.CatalogueReader, [], 'full');
const rulesOf = (state: string): FixtureRule[] => [...((fixtures.states as Record<string, { rules?: readonly FixtureRule[] }>)[state]?.rules ?? [])];

describe('the provider reads in fixture mode', () => {
  for (const state of ['many', 'startUnknown']) {
    it(`${state}: the catalogue reads, and readiness follows the models (an ensemble through its members)`, async () => {
      bootFixtureCore({ rules: rulesOf(state) });
      const r = await whole();
      expect(r.state).toBe('ok');
      if (r.state !== 'ok') return;
      const rows = providers.list(r.value.cat, 'bot', null, NAMES);
      const ready = (spec: string) => rows.find((m) => m.spec === spec)?.ready;
      expect(ready('hoody-ai/hoody-free')).toBe('ready');
      expect(ready('openai/gpt-5')).toBe('needs_key');
      expect(ready('google/gemini-3-pro')).toBe('unknown');
      expect(ready('fusion/best-of-three')).toBe('ready');
    });
  }

  it('the held-start state keeps its lifecycle rules beside the provider rules', () => {
    const rules = rulesOf('startUnknown');
    expect(lifecycleFixtures.unknown.length).toBeGreaterThan(0);
    for (const rule of lifecycleFixtures.unknown) expect(rules).toContain(rule);
    // The rest are the provider answers, which the same computers without that state have too.
    const rest = rules.filter((rule) => !lifecycleFixtures.unknown.includes(rule));
    expect(rest.length).toBeGreaterThan(0);
    for (const rule of rest) expect(rulesOf('noRunningLong')).toContain(rule);
  });

  it('the version read answers', async () => {
    bootFixtureCore({ rules: rulesOf('many') });
    const v = await providers.providersApi(target).version();
    expect(v.ok).toBe(true);
  });

  it('the real chat catalogue reads (7,078 models), only Hoody Free ready', async () => {
    bootFixtureCore({ rules: rulesOf('models7k') });
    const r = await whole();
    expect(r.state).toBe('ok');
    if (r.state !== 'ok') return;
    const rows = providers.list(r.value.cat, 'bot', null, NAMES);
    expect(rows).toHaveLength(7078);
    expect(rows.filter((m) => m.ready === 'ready').map((m) => m.spec)).toEqual(['hoody-ai/hoody-free']);
    expect(rows.filter((m) => m.ready === 'needs_key')).toHaveLength(7077);
  });

  it('noModels: the catalogue reads and lists no model', async () => {
    bootFixtureCore({ rules: rulesOf('noModels') });
    const r = await whole();
    expect(r.state).toBe('ok');
    if (r.state === 'ok') expect(providers.list(r.value.cat, 'bot', null, NAMES)).toEqual([]);
  });
});
