// The Agents index reads GET /agents as the contract writes it ({items}), keeps absent and empty lists
// apart, groups Yours first and the ones Hoody owns last, and never reads a failed answer as "no agents".
import { describe, expect, it } from 'vitest';
import { agentStartModel, agentsOf, botMay, groupAgents, OWNED, toolsWord } from './logic';

const items = [
  { name: 'general', labels: ['core'], provenance: 'shipped default (embedded)', tools: ['read_file', 'bash'], is_configured_default: true, spawn_advertised: true },
  { name: 'bot', labels: ['core'], provenance: 'product-owned (read-only)', strict_tools: true, tools: ['dispatch'], spawn_advertised: false },
  { name: 'reviewer', labels: ['coding'], provenance: 'user (shipped default)', spawn_advertised: true },
  { name: 'shop-support', labels: ['core'], provenance: 'user', description: 'Answers shop questions', tools: [], spawn_advertised: true },
  { name: 'logs', labels: ['diagnostics'], provenance: 'shipped default (embedded)', spawn_advertised: true },
  { name: 'memory-curator', labels: ['memory'], provenance: 'shipped default (embedded)', spawn_advertised: true },
  { name: 'agent-editor', labels: ['editors'], provenance: 'shipped default (embedded)', spawn_advertised: true },
  { name: 'loose', provenance: 'project', spawn_advertised: true },
  { name: 'plain', provenance: 'shipped default (embedded)', spawn_advertised: true },
];

describe('the initial model of an editor', () => {
  const editor = { name: 'workflow-editor', model: 'google/gemini', isDefault: false };
  const main = { name: 'general', model: 'openai/gpt-5', isDefault: true };
  it.each([
    [undefined, null],
    [[], null],
    [[editor], null],
    [[main, { ...editor, isDefault: true }], null],
    [[main, editor], editor.model],
    [[main, { ...editor, model: '' }], main.model],
    [[{ ...main, model: '' }], 'hoody-ai/hoody-free'],
  ] as const)('resolves %j to %s', (rows, expected) => {
    expect(agentStartModel(rows, editor.name)).toBe(expected);
  });
});

describe('agentsOf', () => {
  it('reads {items}, sorted by name', () => {
    const rows = agentsOf({ items, meta: { total: 9 } });
    expect(rows?.map((r) => r.name)).toEqual(['agent-editor', 'bot', 'general', 'logs', 'loose', 'memory-curator', 'plain', 'reviewer', 'shop-support']);
  });
  it('a row or field that breaks the contract makes the whole answer malformed (null), never fewer rows or a default', () => {
    const bad: unknown[] = [
      null,
      { model: 'x' },
      { name: 'Bad Name' },
      { name: 'general' }, // a repeat of a listed name
      { name: 'x', tools: 'read_file' },
      { name: 'x', tools: ['read_file', 7] },
      { name: 'x', strict_tools: 'yes' },
      { name: 'x', skills: {} },
      { name: 'x', mcp_tools: 'srv/*' },
      { name: 'x', labels: 'core' },
      { name: 'x', max_turns: 2.5 },
      { name: 'x', description: 3 },
    ];
    for (const b of bad) expect(agentsOf({ items: [...items, b] }), JSON.stringify(b)).toBeNull();
  });
  it('an answer that is not a list is null (a failed read), never an empty list', () => {
    expect(agentsOf({ agents: items })).toBeNull();
    expect(agentsOf(null)).toBeNull();
    expect(agentsOf({ items: [] })).toEqual([]);
  });
  it('keeps an absent list (null) apart from an empty one', () => {
    const rows = agentsOf({ items: [{ name: 'a', skills: [], mcp_tools: [] }, { name: 'b' }] }) ?? [];
    expect(rows[0]).toMatchObject({ skills: [], mcpTools: [], tools: null });
    expect(rows[1]).toMatchObject({ skills: null, mcpTools: null, tools: null });
  });
  it('only user and project files are yours; product-owned is marked read-only', () => {
    const rows = agentsOf({ items }) ?? [];
    const by = Object.fromEntries(rows.map((r) => [r.name, r]));
    expect([by['shop-support']?.yours, by.loose?.yours, by.reviewer?.yours, by.general?.yours]).toEqual([true, true, false, false]);
    expect([by.bot?.productOwned, by.general?.productOwned]).toEqual([true, false]);
  });
  it('an unknown provenance is kept as written and not guessed', () => {
    const [r] = agentsOf({ items: [{ name: 'x', provenance: 'somewhere new' }] }) ?? [];
    expect(r).toMatchObject({ provenance: null, provenanceRaw: 'somewhere new', yours: false, productOwned: false });
  });
});

describe('toolsWord', () => {
  it('absent = every tool, unless strict (Hoody default set); empty = none; else a count', () => {
    expect(toolsWord({ tools: null, strict: false })).toEqual({ kind: 'every' });
    expect(toolsWord({ tools: null, strict: true })).toEqual({ kind: 'default' });
    expect(toolsWord({ tools: [], strict: true })).toEqual({ kind: 'none' });
    expect(toolsWord({ tools: ['a', 'b'], strict: false })).toEqual({ kind: 'count', count: 2 });
  });
});

describe('groupAgents', () => {
  it('Yours first, then Core, Coding, Diagnostics, Memory, other labels by name, agents without a label, and last the ones Hoody owns', () => {
    const groups = groupAgents(agentsOf({ items }) ?? []);
    expect(groups.map((g) => g.group)).toEqual(['yours', 'core', 'coding', 'diagnostics', 'memory', 'editors', '', OWNED]);
    expect(groups.find((g) => g.group === 'yours')?.rows.map((r) => r.name)).toEqual(['loose', 'shop-support']);
    expect(groups.find((g) => g.group === 'core')?.rows.map((r) => r.name)).toEqual(['general']);
    expect(groups.find((g) => g.group === OWNED)?.rows.map((r) => r.name)).toEqual(['bot']);
  });
  it('the owned group comes from the row, never from a name or a label: an agent called like one of Hoody\'s stays in its own group', () => {
    const groups = groupAgents(agentsOf({ items: [
      { name: 'freehand', labels: ['core'], provenance: 'user' },
      { name: 'something-new', labels: ['core'], provenance: 'product-owned (read-only)' },
    ] }) ?? []);
    expect(groups.map((g) => [g.group, g.rows.map((r) => r.name)])).toEqual([['yours', ['freehand']], [OWNED, ['something-new']]]);
  });
  it('no agent of the person\'s own: no Yours group', () => {
    expect(groupAgents(agentsOf({ items: [items[0]] }) ?? []).map((g) => g.group)).toEqual(['core']);
  });
});

describe('botMay', () => {
  it('an empty list allows any agent, a list allows its names only, and no list says nothing', () => {
    expect(botMay([], 'reviewer')).toBe('yes');
    expect(botMay(['general', 'reviewer'], 'reviewer')).toBe('yes');
    expect(botMay(['general'], 'reviewer')).toBe('no');
    expect(botMay(undefined, 'reviewer')).toBe('unknown');
  });
});
