// The search over all providers in the terminal: typed, it shows who offers a model and what each needs, says who is connected, and
// Enter on a row picks it.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import type { providers } from '@core';
import { FocusRoot } from '../../term/prim';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import type { Provider, ProviderList } from './providerFind';
import { ProviderFinder } from './ProviderFinder';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const one = (id: string, label: string, state: Provider['state'], models: number): Provider => ({ id, prefix: id, label, custom: false, state, pay: null, methods: ['api_key'], models, ready: 0, unknown: 0, needsKey: models });
const groq = one('groq', 'Groq', 'needs_key', 4), mistral = one('mistral', 'Mistral', 'ready', 24), cohere = one('cohere', 'Cohere', 'needs_key', 9);
const list: ProviderList = {
  cat: { byId: {}, models: [{ spec: 'groq/llama-3.3-70b', display_name: 'Llama 3.3' }, { spec: 'mistral/llama-tuned', display_name: 'Llama tuned' }, { spec: 'cohere/command', display_name: 'Command' }] } as unknown as providers.Catalogue,
  all: [cohere, groq, mistral], connected: [mistral], rest: [cohere, groq], known: [groq, cohere], search: [cohere, groq, mistral],
};

test('typed, a model leads to the providers that have it, and Enter picks one', async () => {
  const picked: string[] = [];
  function Host() {
    const [query, setQuery] = useState('');
    return <FocusRoot><ProviderFinder list={list} few={6} query={query} onQuery={setQuery} how={() => 'API key'} providerWord="AI provider" idOf={(id) => `row-${id}`} onPick={(id) => picked.push(id)} /></FocusRoot>;
  }
  t = await drawTest(<Host />, { width: 80, height: 24 });
  let frame = await t.settle();
  expect(frame).toContain('Search 3 providers');
  expect(frame).toContain('Groq');
  expect(frame).toContain('Cohere');
  t.mockInput.pressTab();
  await t.settle();
  await t.mockInput.typeText('llama');
  // The rows follow the typing a moment later.
  frame = await t.settle();
  for (let i = 0; i < 40 && !frame.includes('With a model of this name'); i++) { await Bun.sleep(25); frame = await t.settle(); }
  expect(frame).toContain('With a model of this name');
  expect(frame).toContain('Llama 3.3');
  expect(frame).not.toContain('Cohere');
  // No lamp here: the word says who is connected.
  expect(frame).toMatch(/Connected/);
  t.mockInput.pressTab();
  await t.settle();
  t.mockInput.pressEnter();
  await t.settle();
  // The better known of the two stands first.
  expect(picked).toEqual(['mistral']);
});
