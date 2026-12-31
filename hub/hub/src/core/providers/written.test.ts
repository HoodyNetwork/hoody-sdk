// A model the computer has no name for is called by its id, written as a name; the raw path is shown nowhere.
import { expect, it } from 'vitest';
import { catalogue, modelNameOf } from './catalogue';
import { writtenId, writtenModel } from './written';

it.each([
  ['openai/gpt-5', 'GPT-5'], ['openai/gpt-5-mini', 'GPT-5 mini'], ['openai/gpt-4o', 'GPT-4o'], ['openai/gpt-6.3-astra', 'GPT-6.3 Astra'],
  ['openai/gpt-4o-mini-2024-07-18', 'GPT-4o mini 2024-07-18'], ['openai/gpt-3.5-turbo-0125', 'GPT-3.5 Turbo 0125'], ['openai/o3-mini', 'o3-mini'],
  ['anthropic/claude-opus-5-6', 'Claude Opus 5.6'], ['anthropic/claude-sonnet-4-5-20250929', 'Claude Sonnet 4.5'],
  ['openrouter/anthropic/claude-sonnet-5-6', 'Claude Sonnet 5.6'], ['google/gemini-3-pro', 'Gemini 3 Pro'],
  ['moonshot/kimi-k2', 'Kimi K2'], ['zai/glm-4.6', 'GLM 4.6'], ['acme/My-Model', 'My-Model'], ['acme/', 'acme/'], ['acme/hoody-free', 'hoody-free'],
])('%s reads %s', (spec, name) => {
  expect(writtenModel(spec)).toBe(name);
  expect(modelNameOf(spec, null, 'WORD')).toBe(name);
});

it('a name the list has is never changed', () => {
  const cat = catalogue({ providers: { items: [] }, models: { items: [{ spec: 'openai/gpt-5', display_name: 'gpt-5 (ours)' }] } });
  expect(modelNameOf('openai/gpt-5', cat, 'WORD')).toBe('gpt-5 (ours)');
});

it('its own spec sent as its name is no name', () => {
  const spec = 'openrouter/anthropic/claude-sonnet-5-6';
  const cat = catalogue({ providers: { items: [] }, models: { items: [{ spec, display_name: spec }] } });
  expect(modelNameOf(spec, cat, 'WORD')).toBe('Claude Sonnet 5.6');
});

it('an id alone is written the same way', () => expect(writtenId('gemini-3-flash')).toBe('Gemini 3 Flash'));
