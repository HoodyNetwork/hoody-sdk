// The two rows of Settings, Model and Small model, over the agent's three fields: questions, work, repair.
import { describe, expect, it } from 'vitest';
import { choiceFor, keepLevels, levelsFor, pickLevel, pickModel, readersOf, refsOf, rowsOf } from './models';
import { modelChoicesOf } from './parse';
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

describe('who reads the notes', () => {
  const [gemini, gpt, claude] = [ref('google/gemini-4-neon', 'key'), ref('openai/gpt-6-luna', 'key'), ref('anthropic/claude-sonnet-5-6', 'key')];
  const chatgpt = ref('openai/gpt-6-luna', 'chatgpt');
  const without = (questions: ModelRef, work: ModelRef, repair: ModelRef | null = null): Models => ({ ...own(questions, work, repair), checks: false });
  it('one sign-in: its company alone, and Hoody AI too while the checks are on', () => {
    expect(readersOf({ ...auto, checks: false })).toEqual(['Claude']);
    expect(readersOf(auto)).toEqual(['Claude', 'Hoody AI']);
  });
  it('two sign-ins and the checks are three', () => {
    expect(readersOf(own(small, chatgpt, null))).toEqual(['Claude', 'OpenAI', 'Hoody AI']);
  });
  it('two of the person’s own keys are two', () => {
    expect(readersOf(without(gemini, gpt))).toEqual(['Google', 'OpenAI']);
  });
  it('a plan and a key of the same company are one', () => {
    expect(readersOf(without(small, claude))).toEqual(['Claude']);
    expect(readersOf(without(ref('antigravity/gemini-4-neon-high', 'antigravity'), gemini))).toEqual(['Google']);
    expect(readersOf(without(chatgpt, gpt))).toEqual(['OpenAI']);
  });
  it('Hoody Free and the checks are one', () => {
    expect(readersOf(own(free, free, null))).toEqual(['Hoody AI']);
    expect(readersOf(own(free, small, null))).toEqual(['Hoody AI', 'Claude']);
  });
  it('a model to repair counts only where the agent asks it: in a sign-in’s own list', () => {
    expect(readersOf({ ...without(gemini, gemini, claude), setup: 'auto' })).toEqual(['Google', 'Claude']);
    expect(readersOf(without(gemini, gemini, claude))).toEqual(['Google']);
  });
  it('a key of another company goes by the name in its model', () => {
    expect(readersOf(without(small, ref('mistral/large', 'key')))).toEqual(['Claude', 'Mistral']);
  });
});

describe('how hard they think', () => {
  const plan: ModelChoice = {
    via: 'claude-code', provider: '', ready: true, code: '', why: '', pays: 'plan', setups: { auto, thrifty: null, best: own(small, third, third) },
    efforts: { small: ['low', 'high'], large: ['low', 'medium', 'high', 'max'], third: ['medium', 'max'] },
  };
  const hoody: ModelChoice = { ...plan, via: 'hoody-ai', pays: 'free', setups: { auto: own(free, free, null), thrifty: null, best: null }, efforts: {} };
  const levels = { questions_effort: '', work_effort: '' } as const;
  it('reads the levels as the agent lists them: a row per model, words it knows only, a model that takes none left out', () => {
    const answer = (more: object) => ({ choices: [{ via: 'claude-code', provider: '', ready: true, pays: 'plan', setups: { auto: { ...auto, questions_effort: '', work_effort: 'high' } }, ...more }] });
    const [said] = modelChoicesOf(answer({ efforts: [{ model: 'small', efforts: ['high', 'low', 'huge'] }, { model: 'large', efforts: [] }, { efforts: ['low'] }, null] }));
    expect(said?.efforts).toEqual({ small: ['low', 'high'] });
    expect(said?.setups.auto).toEqual({ ...auto, questions_effort: '', work_effort: 'high' });
    expect(modelChoicesOf(answer({}))[0]?.efforts).toEqual({});
  });
  it('an agent without the setting: no level is offered, and none is sent with another model', () => {
    expect(levelsFor([plan], auto, 'model')).toEqual([]);
    expect(keepLevels([plan], pickModel(auto, 'model', third), auto)).toEqual(own(small, third, third));
  });
  it('a row offers what every model takes that works with it: the drafts and their repairs can be two', () => {
    expect(levelsFor([plan], { ...auto, ...levels }, 'small')).toEqual(['low', 'high']);
    expect(levelsFor([plan], { ...auto, ...levels }, 'model')).toEqual(['low', 'high']);
    expect(levelsFor([plan], { ...own(small, large, large), ...levels }, 'model')).toEqual(['low', 'medium', 'high', 'max']);
    expect(levelsFor([plan, hoody], { ...own(free, free, null), ...levels }, 'small')).toEqual([]);
  });
  it('a level picked leaves the models alone: Automatic stays Automatic', () => {
    expect(pickLevel({ ...auto, ...levels }, 'model', 'high')).toEqual({ ...auto, questions_effort: '', work_effort: 'high' });
    expect(pickLevel({ ...auto, ...levels }, 'small', 'low')).toEqual({ ...auto, questions_effort: 'low', work_effort: '' });
  });
  it('another model keeps the level where it takes it, else it goes back to the model’s own setting', () => {
    const now: Models = { ...own(small, large, large), questions_effort: 'high', work_effort: 'high' };
    expect(keepLevels([plan], pickModel(now, 'model', small), now)).toMatchObject({ questions_effort: 'high', work_effort: 'high' });
    expect(keepLevels([plan], pickModel(now, 'model', third), now)).toMatchObject({ questions_effort: 'high', work_effort: '' });
  });
});

it('a sign-in offers every model of its lists once, and among two keys the one that has the model is meant', () => {
  const key = (provider: string, m: Models): ModelChoice => ({ via: 'key', provider, ready: true, code: '', why: '', pays: 'key', setups: { auto: m, thrifty: null, best: null }, efforts: {} });
  const at = (model: string): ModelRef => ref(model, 'key');
  const [a, b] = [key('anthropic', own(at('one'), at('one'), at('two'))), key('openai', own(at('three'), at('three'), null))];
  expect(refsOf(a)).toEqual([at('one'), at('two')]);
  expect(choiceFor([a, b], at('three'))).toBe(b);
  expect(choiceFor([a, b], at('gone'))).toBeNull();
});
