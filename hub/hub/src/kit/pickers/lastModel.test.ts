// The model chosen last (lastModel.ts): how it is kept, which of two deliberate acts counts, and what stands in where it can't run.
import { accountPref, type providers } from '@core';
import { cryptIdleForTests, cryptReady } from '@core/cryptStore';
import { boot } from '@core/test/env';
import { beforeEach, expect, it } from 'vitest';
import { choseModel, lastModel, madeDefault, modelOff, startOn } from './lastModel';
import { parseModelPrefs, pickedRecently } from './modelPickLogic';

const GPT = 'openai/gpt-5';
beforeEach(async () => { boot(); await cryptReady(); });

it('it is stored with the account, so a new tab reads it', async () => {
  choseModel(GPT, 'high', 'GPT-5');
  await cryptIdleForTests();
  const kept = accountPref('hub_models_v1', parseModelPrefs).get();
  expect(parseModelPrefs(JSON.parse(JSON.stringify(kept))).last).toMatchObject({ spec: GPT, level: 'high', name: 'GPT-5' });
});

it('a choice made while the account\'s settings still open is kept, not lost', async () => {
  boot();
  choseModel(GPT);
  expect(lastModel()?.spec).toBe(GPT);
  await cryptReady();
  await cryptIdleForTests();
  expect(lastModel()?.spec).toBe(GPT);
});

it('the later of the last choice and the default of the computer counts, there alone, and a Bot has its own default', () => {
  choseModel(GPT);
  const soon = lastModel()!.at + 1;
  while (Date.now() < soon) { /* the next millisecond */ }
  madeDefault('c1', false, 'openai/gpt-4o');
  expect(lastModel('c1')?.spec).toBe('openai/gpt-4o');
  expect(lastModel('c1', true)?.spec).toBe(GPT);
  expect(lastModel('c2')?.spec).toBe(GPT);
});

it('the newest pick from before counts once; a helper\'s pick made since is no choice', () => {
  expect(parseModelPrefs({ fav: [], recent: [GPT] }).last).toEqual({ spec: GPT, at: 0 });
  expect(parseModelPrefs(pickedRecently(parseModelPrefs(null), GPT)).last).toBeNull();
});

it('nothing is said against a model nobody has read about, and one that can\'t run gives way with its name', () => {
  expect(modelOff(null, GPT)).toBeNull();
  const last = { spec: GPT, at: 1, level: 'high' as const, name: 'GPT-5' };
  expect(startOn(last, null)).toEqual({ spec: GPT, level: 'high', instead: null });
  expect(startOn(last, null as providers.Evidence | null, undefined, 'gone')).toEqual({ spec: 'hoody-ai/hoody-free', level: '', instead: { spec: GPT, name: 'GPT-5', why: 'gone' } });
  expect(startOn(null, null)).toEqual({ spec: 'hoody-ai/hoody-free', level: '', instead: null });
});

it('a Claude model on a computer where Claude is signed out needs the sign-in; one a signed-in Claude does not list is gone', () => {
  const claude = (value: object) => ({ catalogue: { state: 'loading' }, claude: { state: 'ok', value: { models: [], efforts: [], ...value } } }) as unknown as providers.Evidence;
  const OPUS = 'claude-code/claude-opus-5-6', other = [{ id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' }];
  expect(modelOff(claude({ state: 'setup', login: 'out' }), OPUS)).toBe('out');
  expect(modelOff(claude({ state: 'setup' }), OPUS)).toBe('out');
  expect(modelOff(claude({ state: 'ready', login: 'in', models: other }), OPUS)).toBe('gone');
  expect(modelOff(claude({ state: 'setup', login: 'in', models: other }), OPUS)).toBe('gone');
  expect(modelOff(claude({ state: 'absent' }), OPUS)).toBe('gone');
});
