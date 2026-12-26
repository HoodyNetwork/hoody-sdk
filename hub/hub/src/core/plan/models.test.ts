// A plan's models as rows of any list, and what picking one means for a Bot: the one mapping.
import { describe, expect, it } from 'vitest';
import { claudeName, leadOfSpec, planModelOf, planRows, planSpec, specOfLead } from './models';

const M = (id: string, label = id) => ({ id, label });

describe('a picked model and what a Bot is made with', () => {
  it('a Claude model, a Google model and an ordinary one', () => {
    expect(leadOfSpec('claude-code/claude-opus-5-6')).toEqual({ backend: 'acp', model: 'claude-opus-5-6' });
    expect(leadOfSpec('antigravity/gemini-3-pro')).toEqual({ backend: 'acp', model: 'gemini-3-pro', agent: 'antigravity' });
    expect(leadOfSpec('hoody-ai/hoody-free')).toEqual({ backend: 'llm', model: '' });
    // Anthropic's own model with a key is an ordinary model, never the plan's.
    expect(planModelOf('anthropic/claude-sonnet')).toBeNull();
  });

  it('there and back', () => {
    for (const spec of ['claude-code', 'claude-code/claude-haiku-5-5', 'antigravity', 'antigravity/gemini-3-pro', 'hoody-ai/hoody-free']) {
      expect(specOfLead(leadOfSpec(spec), 'hoody-ai/hoody-free')).toBe(spec);
    }
    expect(planSpec('claude', '')).toBe('claude-code');
  });
});

describe('the names a person reads', () => {
  it('the agent\'s own label first, else what the id spells', () => {
    expect(claudeName('claude-opus-5-6', 'Claude Opus 5.6')).toBe('Claude Opus 5.6');
    expect(claudeName('claude-haiku-5-5', 'claude-haiku-5-5')).toBe('Claude Haiku 5.5');
    expect(claudeName('claude-sonnet-4-5-20250929')).toBe('Claude Sonnet 4.5');
    expect(claudeName('claude-sonnet-4-5[1m]')).toBe('Claude Sonnet 4.5 (1M)');
    expect(claudeName('sonnet')).toBe('Claude Sonnet');
    expect(claudeName('my-own.model')).toBe('my-own.model');
  });
});

describe('the rows', () => {
  it('the short list: the newest of each family, no alias beside its full name', () => {
    const r = planRows('claude', [M('claude-opus-5-5'), M('claude-opus-5-6', 'Claude Opus 5.6'), M('claude-sonnet-5-6'), M('claude-haiku-5-5'), M('sonnet'), M('haiku')], 'Claude');
    expect(r.short.map((x) => x.label)).toEqual(['Claude Opus 5.6', 'Claude Sonnet 5.6', 'Claude Haiku 5.5']);
    expect(r.all.map((x) => x.label)).toEqual(['Claude Opus 5.5', 'Claude Opus 5.6', 'Claude Sonnet 5.6', 'Claude Haiku 5.5']);
    expect(r.short[0]).toEqual({ spec: 'claude-code/claude-opus-5-6', label: 'Claude Opus 5.6', member: 'claude' });
  });

  it('an agent that names only aliases: those, by their names', () => {
    expect(planRows('claude', [M('opus'), M('sonnet')], 'Claude').short.map((x) => x.label)).toEqual(['Claude Opus', 'Claude Sonnet']);
  });

  it('no list (not read, or an agent that names none): the plan\'s own default, one row; nothing is made up', () => {
    for (const none of [undefined, null, []]) {
      expect(planRows('claude', none, 'Claude').short).toEqual([{ spec: 'claude-code', label: 'Claude', member: 'claude' }]);
      expect(planRows('antigravity', none, 'Gemini').short).toEqual([{ spec: 'antigravity', label: 'Gemini', member: 'antigravity' }]);
    }
  });
});
