// The model list's pure rules: what a row says of its model, and what is remembered per account.
import { providers } from '@core';
import { describe, expect, it } from 'vitest';
import { NO_MODEL_PREFS, parseModelPrefs, pickedRecently, pickRows, RECENT_MAX, toggleFavourite, type PickBase } from './modelPickLogic';

const NAMES = { model: 'Model', provider: 'Provider' };
const baseOf = (cat: providers.Catalogue, purpose = 'bot'): PickBase[] => providers.list(cat, purpose, null, NAMES);

// ── a small catalogue ─────────────────────────────────────────────────────────────────────

const st = (state: string) => ({ state, via: state === 'ready' ? 'stored_key' : null, methods: ['api_key'] });
function small(models: Array<Record<string, unknown>>, ready: string[], provs?: Array<Record<string, unknown>>): providers.Catalogue {
  return providers.catalogue({
    providers: {
      providers: provs ?? [
        { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', status: st('ready') },
        { id: 'openai', prefix: 'openai/', display_name: 'OpenAI', status: st('ready') },
        { id: 'anthropic', prefix: 'anthropic/', display_name: 'Anthropic', status: st('needs_key') },
        { id: 'zeta', prefix: 'zeta/', display_name: 'Zeta', status: st('needs_key') },
        { id: 'alpha', prefix: 'alpha/', display_name: 'Alpha', status: st('ready') },
      ],
    },
    models: { models },
    ready: { models: ready.map((spec) => ({ spec })) },
  });
}

const SMALL_MODELS = [
  { spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free', context_window: 200000, cost_in: 0, cost_out: 0, reasoning: false },
  { spec: 'openai/gpt-5', display_name: 'GPT-5', context_window: 400000, cost_in: 1.25, cost_out: 10, reasoning: true, input_modalities: ['text', 'image'] },
  { spec: 'openai/gpt-5-mini', display_name: 'GPT-5 mini', context_window: 128000, cost_in: 0.25, reasoning: true },
  { spec: 'anthropic/claude-sonnet-5-5', display_name: 'Claude Sonnet 5.5', context_window: 1000000, cost_in: 3, cost_out: 15, reasoning: true },
  { spec: 'anthropic/claude-haiku-4-5', display_name: 'Claude Haiku 4.5', context_window: 200000, cost_in: 1, reasoning: false },
  { spec: 'zeta/z1', display_name: 'Z1', context_window: 0, reasoning: false, input_modalities: [] },
  { spec: 'zeta/z2', display_name: 'Z2' },
  { spec: 'zeta/z3', display_name: 'Z3', cost_in: 20 },
  { spec: 'alpha/a1', display_name: 'A1', context_window: 32000, cost_in: 0.1 },
  { spec: 'fusion/team', display_name: 'Team', source: 'fusion', members: ['hoody-ai/hoody-free', 'openai/gpt-5'] },
];
const SMALL_READY = ['hoody-ai/hoody-free', 'openai/gpt-5', 'openai/gpt-5-mini', 'alpha/a1', 'fusion/team'];

describe('pickRows: what the agent sends, and nothing guessed', () => {
  const cat = small(SMALL_MODELS, SMALL_READY);
  const rows = pickRows(baseOf(cat), cat);
  const row = (spec: string) => rows.find((r) => r.spec === spec)!;
  it('reads the window and list prices GET /models carries today', () => {
    expect(row('openai/gpt-5')).toMatchObject({ window: 400000, priceIn: 1.25, priceOut: 10 });
    expect(row('hoody-ai/hoody-free')).toMatchObject({ window: 200000, priceIn: 0, priceOut: 0 });
  });
  it('0 or absent is unknown (null), never 0 tokens or free', () => {
    expect(row('zeta/z1')).toMatchObject({ window: null, priceIn: null, priceOut: null });
    expect(row('zeta/z2')).toMatchObject({ window: null, priceIn: null });
    expect(row('openai/gpt-5-mini').priceOut).toBeNull();
  });
  it('tool_call decodes true, false and absent apart (absent = unknown, never false)', () => {
    const cat = small(
      [
        { spec: 'openai/t1', display_name: 'T1', tool_call: true },
        { spec: 'openai/t2', display_name: 'T2', tool_call: false },
        { spec: 'openai/t3', display_name: 'T3' },
      ],
      [],
    );
    const bySpec = new Map(pickRows(baseOf(cat), cat).map((r) => [r.spec, r.tools]));
    expect(bySpec.get('openai/t1')).toBe(true);
    expect(bySpec.get('openai/t2')).toBe(false);
    expect(bySpec.get('openai/t3')).toBeNull();
  });
  it('one row per spec (the first wins), in the order of the agent', () => {
    const b = baseOf(cat);
    expect(pickRows([...b, b[0]!], cat).map((r) => r.spec)).toEqual(b.map((r) => r.spec));
  });
});

describe('remembered per account', () => {
  it('parses defensively: malformed reads as nothing remembered, lists de-duplicated and capped', () => {
    expect(parseModelPrefs(null)).toEqual(NO_MODEL_PREFS);
    expect(parseModelPrefs([1])).toEqual(NO_MODEL_PREFS);
    expect(parseModelPrefs({ fav: ['a/b', 'a/b', 3, 'x\ny', ''], recent: Array.from({ length: 20 }, (_, i) => `p/m${i}`), readiness: 'nope', providers: ['openai'] })).toEqual({
      fav: ['a/b'],
      recent: Array.from({ length: RECENT_MAX }, (_, i) => `p/m${i}`),
      // Kept before there was a last choice: the newest pick is it, older than anything chosen from now on.
      last: { spec: 'p/m0', at: 0 },
    });
  });
  it('a star toggles; newest first', () => {
    const p1 = toggleFavourite(NO_MODEL_PREFS, 'a/1');
    const p2 = toggleFavourite(p1, 'a/2');
    expect(p2.fav).toEqual(['a/2', 'a/1']);
    expect(toggleFavourite(p2, 'a/1').fav).toEqual(['a/2']);
  });
  it('a pick moves to the front of recent, at most 8; the inherit row (spec "") is not a pick', () => {
    let p = NO_MODEL_PREFS;
    for (let i = 0; i < 10; i++) p = pickedRecently(p, `p/m${i}`);
    p = pickedRecently(p, 'p/m5');
    expect(p.recent).toEqual(['p/m5', 'p/m9', 'p/m8', 'p/m7', 'p/m6', 'p/m4', 'p/m3', 'p/m2']);
    expect(pickedRecently(p, '')).toBe(p);
  });
});
