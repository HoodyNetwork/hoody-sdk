// The thinking level of a new chat on a Hoody model or Claude Code (createBody): sent as `effort` only when somebody
// chose one, one of the agent's own words, never beside Antigravity's (which has a field of its own).
import { describe, expect, it } from 'vitest';
import { routes } from './data';
import { createBody, type CreateOpts } from './logic';

describe('createBody: how hard it thinks', () => {
  it('a chosen level rides the create, on a Hoody model and on Claude', () => {
    expect(createBody('global', 'c1', { model: 'openai/gpt-5', effort: 'high' })).toMatchObject({ model: 'openai/gpt-5', effort: 'high' });
    expect(createBody('global', 'c1', { claude: { model: '' }, effort: 'max' })).toMatchObject({ backend: 'acp', effort: 'max' });
  });
  it('without one the body is the same as before: the model decides', () => {
    expect(createBody('global', 'c1', { model: 'openai/gpt-5' })).not.toHaveProperty('effort');
  });
  it('a word the agent does not know, or a level beside Antigravity\'s own, is no body', () => {
    expect(createBody('global', 'c1', { model: 'openai/gpt-5', effort: 'huge' } as unknown as CreateOpts)).toBeNull();
    expect(createBody('global', 'c1', { model: 'openai/gpt-5', effort: '' } as unknown as CreateOpts)).toBeNull();
    expect(createBody('global', 'c1', { antigravity: { model: '' }, effort: 'high' })).toBeNull();
  });
  it('the create route carries every key of the body (the route refuses another key unsent)', () => {
    const b = createBody('global', 'c1', { model: 'openai/gpt-5', effort: 'low' });
    for (const k of Object.keys(b!)) expect(routes.create.body).toContain(k);
  });
});
