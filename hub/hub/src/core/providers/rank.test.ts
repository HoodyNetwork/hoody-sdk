import { expect, it } from 'vitest';
import { leadModels, rankModels, type Ranked } from './rank';
import data from './rank.rows.json';

const { openai, anthropic, google } = data;
const specs = (...names: string[]) => names.map(spec => ({ spec }));
const ids = (rows: readonly Ranked[]) => rows.map(row => row.spec.split('/').at(-1));
const gpt = ['gpt-6.3-astra', 'gpt-6.2-sol', 'gpt-6.1-terra', 'gpt-6-luna'];
const claude = ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5', 'claude-fable-5-2'];
const gemini = ['gemini-4-argon', 'gemini-4-carbon', 'gemini-4-neon', 'gemini-4-hydrogen'];

it('leads with the newest families and keeps input order for exact ties', () => {
  expect(ids(leadModels(openai))).toEqual(gpt);
  expect(ids(leadModels(anthropic))).toEqual(claude);
  expect(ids(leadModels(google))).toEqual(gemini);
  expect(ids(leadModels(openai.toReversed()))).toEqual(gpt);
  expect(ids(leadModels(anthropic.toReversed()))).toEqual(claude);
  expect(ids(leadModels(google.toReversed()))).toEqual([gemini[1], gemini[0], ...gemini.slice(2)]);
  expect(ids(leadModels(google, 2))).toEqual(gemini.slice(0, 2));
});

it('uses only the generations and editions served by this account', () => {
  const six = openai.filter(r => r.spec.startsWith('openai/gpt-6'));
  expect(ids(leadModels(six))).toEqual(gpt);
  expect(ids(leadModels(openai.filter(r => !r.spec.includes('6.3'))))).toEqual(['gpt-6.2-astra', ...gpt.slice(1)]);
  expect(ids(leadModels(openai.filter(r => !six.includes(r))))).toEqual([
    'gpt-5.6', 'gpt-5.6-terra', 'gpt-5.6-luna', 'gpt-5.5-pro', 'gpt-5.4-mini',
  ]);
  expect(ids(leadModels(anthropic.filter(r => r.spec.includes('-4-'))))).toEqual([
    'claude-opus-4-8', 'claude-sonnet-4-6', 'claude-haiku-4-5-20251001',
  ]);
  expect(ids(leadModels(google.filter(r => !r.spec.includes('-4-'))))).toEqual([
    'gemini-3.8-flash', 'gemini-3.5-flash-lite',
  ]);
});

it('finds a new generation without knowing its names', () => {
  for (const [rows, spec] of [[openai, 'openai/gpt-7-xyz'], [anthropic, 'anthropic/claude-newname-6']] as const) {
    const next = { spec };
    expect(leadModels<Ranked>([...rows, next])).toEqual([next]);
    expect(rankModels<Ranked>([...rows, next])[0]).toBe(next);
  }
});

it('ranks alphabetical sign-in lists and plans with only a spec', () => {
  const chat = [...gpt, 'gpt-6.2-astra', 'gpt-6.1-sol', 'gpt-6-astra', 'gpt-6-sol', 'gpt-5.6-luna'].sort();
  expect(ids(leadModels(specs(...chat.map(id => 'chatgpt/' + id))))).toEqual(gpt);
  expect(ids(leadModels(specs('claude-code/claude-opus-5', 'claude-code/claude-opus-5-6[1m]')))).toEqual(['claude-opus-5-6[1m]']);
  expect(ids(leadModels(specs('antigravity/gemini-3.1-pro', 'antigravity/gemini-3.5-flash')))).toEqual([
    'gemini-3.5-flash', 'gemini-3.1-pro',
  ]);
});

it('compares numeric components and ignores dates and sizes', () => {
  const rows = specs('o3', 'gpt-4o', 'x-6.9', 'x-6.10', 'x-5-10-20251001', 'x-5-9-04-2026', 'x-26b', 'x-16k');
  expect(ids(rankModels(rows))).toEqual(['x-6.10', 'x-6.9', 'x-5-10-20251001', 'x-5-9-04-2026', 'gpt-4o', 'o3', 'x-26b', 'x-16k']);
});

it('breaks ties by output then input price, including free rows', () => {
  const rows = [null, 0, 1, 2, 1].map((cost_out, i) => ({ spec: 'x-2', cost_out, cost_in: i ? i : null }));
  expect(rankModels(rows)).toEqual([rows[3], rows[4], rows[2], rows[1], rows[0]]);
});

it('puts snapshots, unstable releases, same-price editions and tool-less rows last', () => {
  const base = { spec: 'x-4', cost_out: 1 };
  const mini = { spec: 'x-4-mini', cost_out: 0.5 };
  const back = [
    ...specs('x-4-0613', 'x-4-2026-04-23', 'x-9-preview', 'x-8-latest', 'x-7-exp', 'x-6-beta', 'x'),
    { ...base, spec: 'x-4-for-work' }, { spec: 'x-10', tool_call: false },
  ];
  expect(rankModels([...back, mini, base]).slice(0, 2)).toEqual([base, mini]);
  expect(leadModels([...back, mini, base])).toEqual([base, mini]);
  // A snapshot or an edition whose plain model is not listed stands for it.
  expect(ids(leadModels(back))).toEqual(['x-4-for-work', 'x-4-0613']);
  expect(ids(leadModels(back.filter(r => !r.spec.startsWith('x-4'))))).toEqual(['x-10']);
});

it('reads the size of a mixture as a size, never as a version', () => {
  expect(ids(rankModels(specs('open-mixtral-8x22b', 'open-mixtral-8x7b', 'mistral-medium-3-5')))[0]).toBe('mistral-medium-3-5');
});

it('compares maker leaders by price and keeps each remaining group together', () => {
  const rows = ['openai/gpt-6', 'other/y-2', 'openai/gpt-6.3-astra', 'other/y-3', 'other/y-1']
    .map((id, i) => ({ spec: 'openrouter/' + id, cost_out: [90, 2, 4, 10, 9][i] }));
  expect(leadModels(rows)).toEqual([rows[3], rows[2]]);
  expect(rankModels(rows)).toEqual([rows[3], rows[2], rows[1], rows[4], rows[0]]);
});

it('keeps every occurrence and leaves the input untouched', () => {
  const one = specs('unknown');
  const rows = Object.freeze([...openai, ...anthropic, ...google, ...one, ...one]);
  expect(rankModels(rows).map(r => r.spec).sort()).toEqual(rows.map(r => r.spec).sort());
  expect(leadModels(one)).toEqual(one);
  expect(rankModels(one)).toEqual(one);
  expect(leadModels([])).toEqual([]);
  expect(rankModels([])).toEqual([]);
});
