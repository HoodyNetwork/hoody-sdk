// The chat create for a start with Automatic review on (createBody): `auto_review: {enabled: true}` on the session's own
// layer, only when the person turned it on; a start without it sends no auto_review (the agent's own setting applies), and
// anything but `true` is no body. POST /sessions takes the field.
import { describe, expect, it } from 'vitest';
import { routes } from './data';
import { createBody, type CreateOpts } from './logic';

describe('createBody: Automatic review', () => {
  it('a start with Automatic review on creates the chat with its own layer turned on', () => {
    expect(createBody('global', 'c1', { model: 'hoody/free', autoReview: true })).toMatchObject({ auto_review: { enabled: true }, model: 'hoody/free' });
    expect(createBody('global', 'c1', { claude: { model: '' }, autoReview: true })).toMatchObject({ backend: 'acp', auto_review: { enabled: true } });
  });
  it('the model that reviews goes with it, and only with it', () => {
    expect(createBody('global', 'c1', { model: 'hoody/free', autoReview: true, reviewer: 'openai/gpt-5' })!.auto_review).toEqual({ enabled: true, reviewer_model: 'openai/gpt-5' });
    expect(createBody('global', 'c1', { model: 'hoody/free', reviewer: 'openai/gpt-5' })).toBeNull();
    expect(createBody('global', 'c1', { model: 'hoody/free', autoReview: true, reviewer: 'two words' })).toBeNull();
  });
  it('a start without it says nothing about review: the agent decides', () => {
    expect('auto_review' in createBody('global', 'c1', { model: 'hoody/free' })!).toBe(false);
  });
  it('anything but true is no body', () => {
    expect(createBody('global', 'c1', { model: 'hoody/free', autoReview: false } as unknown as CreateOpts)).toBeNull();
    expect(createBody('global', 'c1', { model: 'hoody/free', autoReview: 'yes' } as unknown as CreateOpts)).toBeNull();
  });
  it('the create route carries every key of the body (the route refuses another key unsent)', () => {
    const b = createBody('global', 'c1', { model: 'hoody/free', autoReview: true });
    for (const k of Object.keys(b!)) expect(routes.create.body).toContain(k);
  });
});
