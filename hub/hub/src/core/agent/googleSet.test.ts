// Google's plan as a model list reads it (googleSetOf): an agent that knows it and only misses the program is told apart from an agent
// too old to know it, for the one can be set up there and the other cannot.
import { describe, expect, it } from 'vitest';
import { googleSetOf } from './antigravity';

const answer = (...agents: Record<string, unknown>[]) => ({ status: 'ok', report: { agents } });
const row = (over: Record<string, unknown> = {}) => ({ name: 'antigravity', installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true, ...over });

describe('googleSetOf', () => {
  it('the program is not on the computer: absent, and said to be only missing', () => {
    expect(googleSetOf(answer(row({ installed: false, install_state: 'missing_binary', logged_in: 'unknown', enabled: false, startable: false })))).toEqual({ state: 'absent', models: [], missing: true });
  });
  it('an agent that does not know Google\'s plan: absent, and not "missing"', () => {
    expect(googleSetOf(answer({ name: 'claude', installed: true }))).toEqual({ state: 'absent', models: [] });
  });
  it('signed in, signed out, and an answer nobody can read', () => {
    expect(googleSetOf(answer(row()))).toMatchObject({ state: 'ready', login: 'in' });
    expect(googleSetOf(answer(row({ logged_in: 'logged_out' })))).toMatchObject({ state: 'setup', login: 'out' });
    expect(googleSetOf('nothing')).toEqual({ state: 'unknown', models: [] });
  });
  it('the thinking levels the agent names for its models are kept', () => {
    const own = { models: [{ id: 'gemini-four', display_name: 'Gemini Four' }], efforts: ['low', 'high', 'other'], quota: null, tier: null, importable: false };
    expect(googleSetOf({ ...answer(row()), antigravity: own })).toMatchObject({ models: [{ id: 'gemini-four', label: 'Gemini Four' }], efforts: ['low', 'high'] });
    expect(googleSetOf({ ...answer(row()), antigravity: { ...own, efforts: [] } }).efforts).toBeUndefined();
  });
});
