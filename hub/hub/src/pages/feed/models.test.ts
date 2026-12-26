// The two rows of Settings, Model and Small model, over the agent's three fields: questions, work, repair.
import { describe, expect, it } from 'vitest';
import { choiceFor, pickModel, refsOf, rowsOf } from './models';
import type { ModelChoice, ModelRef, Models } from './types';

const ref = (model: string, via: ModelRef['via'] = 'claude-code'): ModelRef => ({ model, via });
const [small, large, third] = [ref('small'), ref('large'), ref('third')];
const free = ref('free', 'hoody-ai');
/** Automatic as the agent lists it where there are two models: the small one writes, the larger one repairs. */
const auto: Models = { setup: 'auto', questions: small, work: small, repair: large, checks: true };
const own = (questions: ModelRef, work: ModelRef, repair: ModelRef | null): Models => ({ setup: 'own', questions, work, repair, checks: true });

describe('what the rows show', () => {
  it('Automatic: the larger one stands in the row Model though it only repairs, and the row says so', () => {
    expect(rowsOf(auto)).toEqual({ small, model: large, onlyRepairs: true, repairs: null });
  });
  it('one model for everything, and one for questions beside one for the work', () => {
    expect(rowsOf({ ...auto, setup: 'thrifty', repair: null })).toEqual({ small, model: small, onlyRepairs: false, repairs: null });
    expect(rowsOf(own(small, large, large))).toEqual({ small, model: large, onlyRepairs: false, repairs: null });
  });
  it('three models, as Settings could set them before: the third one is named, not hidden', () => {
    expect(rowsOf(own(small, large, third))).toEqual({ small, model: large, onlyRepairs: false, repairs: third });
  });
});

describe('a model picked in one row', () => {
  it.each([['Automatic', auto], ['one for everything', { ...auto, repair: null }], ['two', own(small, large, large)], ['three', own(small, large, third)]])('leaves the other row as it is shown (%s)', (_, now) => {
    const before = rowsOf(now);
    expect(rowsOf(pickModel(now, 'small', free))).toMatchObject({ small: free, model: before.model });
    expect(rowsOf(pickModel(now, 'model', free))).toMatchObject({ small: before.small, model: free, repairs: null });
  });
  it('is the person’s own choice, and the checks stay as they were', () => {
    expect(pickModel({ ...auto, checks: false }, 'small', free)).toEqual({ ...own(free, large, large), checks: false });
    expect(pickModel(auto, 'model', free)).toEqual(own(small, free, free));
  });
  it('names nobody to repair where the agent named nobody', () => {
    expect(pickModel({ ...auto, repair: null }, 'model', free)).toEqual(own(small, free, null));
  });
});

it('a sign-in offers every model of its lists once, and among two keys the one that has the model is meant', () => {
  const key = (provider: string, m: Models): ModelChoice => ({ via: 'key', provider, ready: true, code: '', why: '', pays: 'key', setups: { auto: m, thrifty: null, best: null } });
  const at = (model: string): ModelRef => ref(model, 'key');
  const [a, b] = [key('anthropic', own(at('one'), at('one'), at('two'))), key('openai', own(at('three'), at('three'), null))];
  expect(refsOf(a)).toEqual([at('one'), at('two')]);
  expect(choiceFor([a, b], at('three'))).toBe(b);
  expect(choiceFor([a, b], at('gone'))).toBeNull();
});
