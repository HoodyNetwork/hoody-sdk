// Vitest: the rows of a new chat's model list (ChatModelDrawer chatRows): a Bot's own list, with Claude, Gemini and ChatGPT once
// each, whatever they still need.
import { providers, type agent } from '@core';
import { describe, expect, it } from 'vitest';
import type { ModelCatalogue } from '../pickers/useModelCatalogue';
import { chatRows } from './ChatModelDrawer';

const CLAUDES = [{ id: 'claude-opus-5-6', label: 'Claude Opus 5.6' }];
const row = (id: string, name: string, methods: string[]) => ({ id, prefix: `${id}/`, display_name: name, status: { state: 'needs_key', methods } });

function catalogue(claude: agent.ClaudeSet): ModelCatalogue {
  const cat = providers.catalogue({
    providers: { providers: [{ id: 'hoody-ai', prefix: 'hoody-ai/', status: { state: 'ready', via: 'included', methods: [] } }, row('anthropic', 'Anthropic', ['api_key']), row('google', 'Google Gemini', ['api_key']), row('openai', 'OpenAI', ['signin', 'api_key'])] },
    models: { models: [{ spec: 'hoody-ai/hoody-free', display_name: 'Hoody Free' }, { spec: 'anthropic/one', display_name: 'By key' }, { spec: 'google/one', display_name: 'Gemini One' }, { spec: 'openai/one', display_name: 'GPT One' }] },
    ready: { models: [{ spec: 'hoody-ai/hoody-free' }] },
  });
  return { evidence: { seq: 1, scope: {}, at: 0, catalogue: { state: 'ok', value: { cat, ready: 'ok' } }, claude: { state: 'ok', value: claude } } } as unknown as ModelCatalogue;
}
const said = (claude: agent.ClaudeSet, value = 'hoody-ai/hoody-free') => chatRows({ catalogue: catalogue(claude), value, word: 'A model' }).map((r) => `${r.label} | ${r.mark}`);

const OUT: agent.ClaudeSet = { state: 'setup', login: 'out', models: CLAUDES, efforts: [] };
const GOOGLE = { state: 'setup', login: 'out', models: [] } as const;

describe('the model list of a new chat', () => {
  it('has Claude and Gemini once each, before and after Gemini is chosen', () => {
    const both: agent.ClaudeSet = { ...OUT, google: { ...GOOGLE, models: [] } };
    expect(said(both)).toEqual(['Hoody Free | free', 'Claude | signClaude', 'Gemini | antigravity', 'ChatGPT | chatgpt']);
    expect(said(both, 'antigravity')).toEqual(['Hoody Free | free', 'Claude | signClaude', 'Gemini | antigravity', 'ChatGPT | chatgpt']);
  });

  it('shows all three always, also one that needs a key or the ChatGPT sign-in first', () => {
    expect(said(OUT)).toEqual(['Hoody Free | free', 'Claude | signClaude', 'Gemini | key', 'ChatGPT | chatgpt']);
    expect(said({ state: 'absent', login: 'out', models: [], efforts: [] })).toEqual(['Hoody Free | free', 'Claude | key', 'Gemini | key', 'ChatGPT | chatgpt']);
    expect(said(OUT, 'openai/one')).toHaveLength(4);
  });
});
