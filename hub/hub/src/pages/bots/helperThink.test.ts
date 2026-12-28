// Whose thinking level stands beside a Bot's message box: the Bot's own, for the model it answers with, and nothing else. Without that
// setting on the computer's agent there is none, whatever its helpers have.
import { describe, expect, it } from 'vitest';
import { providers } from '@core';
import { botEffortCapOf, helperLevelCapOf, type BotView, type ModelRow } from './data';
import { botLevels, handedOn, hasThink, type Listed } from './parts/HelperThink';

const models = [{ spec: 'openai/gpt-5', label: 'GPT-5', efforts: ['low', 'high'] }, { spec: providers.FREE, label: 'Hoody Free' }] as unknown as ModelRow[];
/** The computer lists levels for Claude's plan (one model of it has none), and its own for one model. */
const here: Listed = { models, plans: { state: 'ready', models: [{ id: 'claude-opus-4-5', label: 'Opus 4.5', efforts: [] }], efforts: ['low', 'high'] } };
/** Its helpers have a level of their own, on a model that has levels. */
const helpers: BotView['workers'] = { known: true, backend: 'acp', allowed: ['acp'], agent: 'claude', model: 'claude-sonnet-5-6', options: { model: '', thinking: '', effort: 'high' }, follows: false };
const bot = (o: object) => ({ model: '', effort: '', workers: helpers, ...o }) as unknown as BotView;
const onClaude = (delegatedModel: string, o: object = {}) => bot({ lead: { backend: 'acp', delegatedModel }, ...o });

describe('the level beside the message box', () => {
  it('is the Bot\'s own, with the levels of the model it answers with', () => {
    expect(botLevels(onClaude('claude-sonnet-5-6', { effort: 'low' }), here, true)).toEqual({ levels: ['low', 'high'], value: 'low' });
    expect(botLevels(bot({ model: 'openai/gpt-5' }), here, true)).toEqual({ levels: ['low', 'high'], value: '' });
  });
  it('is never the helpers\': an agent without a level for the Bot itself shows none', () => {
    expect(hasThink({ bot: onClaude('claude-sonnet-5-6'), ...here, takes: false })).toBe(false);
    expect(hasThink({ bot: bot({ model: providers.FREE }), ...here, takes: true })).toBe(false);
  });
  it('a model that has none, or whose levels the computer does not list: none, never a guessed list', () => {
    expect(botLevels(onClaude('claude-opus-4-5'), here, true)).toBeNull();
    expect(botLevels(onClaude('claude-sonnet-5-6'), { models, plans: undefined }, true)).toBeNull();
    expect(botLevels(onClaude('gemini-4-pro', { lead: { backend: 'acp', delegatedAgent: 'antigravity', delegatedModel: 'gemini-4-pro' } }), here, true)).toBeNull();
  });
});

it('the model a Bot hands on to helpers that follow it: none for Hoody Free and a combined model', () => {
  expect(['openai/gpt-5', providers.FREE, 'fusion/duo', ''].map(handedOn)).toEqual(['openai/gpt-5', '', '', '']);
});

describe.each([['bot_effort', botEffortCapOf], ['bot_worker_thinking_alone', helperLevelCapOf]] as const)('the agent says that it has %s', (name, read) => {
  const cap = (o: object) => ({ capabilities: [{ name, supported: true, available: true, ...o }] });
  it('supported and available, else not; an answer without a list is no answer', () => {
    expect(read(cap({}))).toBe(true);
    expect(read(cap({ available: false }))).toBe(false);
    expect(read({ capabilities: [] })).toBe(false);
    expect(() => read({})).toThrow();
  });
});
