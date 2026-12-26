// What a pick on Settings > Helpers means and what Save sends for it. A pick is the whole choice: nothing is allowed or switched on
// beside it, and what the person did not touch is never sent.
import { describe, expect, it } from 'vitest';
import type { Workers } from './data';
import { FOLLOW_BOT, helpersMain, helpersPick, helpersSecond, helpersWithSecond, workersFormOf, workersPatch, type WorkersForm } from './logic';

const free = 'hoody-ai/hoody-free';
const gpt = 'openai/gpt-5';
const sonnet = 'claude-code/claude-sonnet-5-5';

/** As a new Bot: nothing is set for its helpers. */
const following: Workers = { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '', options: { model: free, thinking: '', effort: '' }, follows: true, parallel: { mode: '', max: null } };
const own: Workers = { ...following, follows: false, options: { model: gpt, thinking: 'high', effort: '' } };
const onPlan: Workers = { ...following, follows: false, backend: 'acp', allowed: ['acp'], agent: 'claude', model: 'claude-sonnet-5-5', options: { model: '', thinking: '', effort: 'high' } };
const both: Workers = { ...own, allowed: ['llm', 'acp'], agent: 'claude', model: 'claude-sonnet-5-5' };

const form = (w: Workers): WorkersForm => workersFormOf(w);

describe('opening and saving without a change', () => {
  it.each([['following', following], ['own', own], ['a plan', onPlan], ['both kinds', both]])('sends nothing (%s)', (_name, w) => {
    expect(workersPatch(form(w), w)).toEqual({});
  });
});

describe('a model picked for the helpers', () => {
  it('an ordinary one allows only itself and ends the following', () => {
    const f = helpersPick(form(following), gpt);
    expect(helpersMain(f)).toBe(gpt);
    expect(f.follow).toBe(false);
    expect(workersPatch(f, following)).toEqual({ worker_backend: 'llm', allowed_worker_backends: ['llm'], worker_model: gpt, worker_thinking: '' });
  });

  it('one of a plan needs no switch: it allows itself', () => {
    const f = helpersPick(form(own), sonnet);
    expect(helpersMain(f)).toBe(sonnet);
    expect(helpersSecond(f)).toBeNull();
    const sent = workersPatch(f, own);
    expect(sent.allowed_worker_backends).toEqual(['acp']);
    expect(sent.worker_backend).toBe('acp');
    expect(sent.worker_delegated_model).toBe('claude-sonnet-5-5');
  });

  it('back from a plan to an ordinary one takes the plan away', () => {
    const f = helpersPick(form(onPlan), free);
    expect([f.llm, f.acp]).toEqual([true, false]);
    expect(workersPatch(f, onPlan).allowed_worker_backends).toEqual(['llm']);
  });

  it('another model starts on its own thinking, the same one keeps it', () => {
    expect(helpersPick(form(own), free).hThinking).toBe('');
    expect(helpersPick(form(own), gpt).hThinking).toBe('high');
    expect(helpersPick(form(onPlan), 'claude-code/claude-opus-5-5').effort).toBe('');
    expect(helpersPick(form(onPlan), sonnet).effort).toBe('high');
  });

  it('where the agent does not say whether they follow, the form does not claim it', () => {
    const old = { ...own };
    delete old.follows;
    expect('follow' in helpersPick(form(old), free)).toBe(false);
  });
});

describe('a second model', () => {
  it('is none until one is set, and the first stays as it is', () => {
    expect(helpersSecond(form(own))).toBeNull();
    const f = helpersWithSecond(form(own), sonnet);
    expect(helpersMain(f)).toBe(gpt);
    expect(helpersSecond(f)).toBe(sonnet);
    expect(workersPatch(f, own).allowed_worker_backends).toEqual(['llm', 'acp']);
  });

  it('stays when the first is changed for one of its own kind', () => {
    const f = helpersPick(form(both), free);
    expect(helpersMain(f)).toBe(free);
    expect(helpersSecond(f)).toBe(sonnet);
  });

  it('taken away, only the first is left', () => {
    const f = helpersWithSecond(form(both), null);
    expect(helpersSecond(f)).toBeNull();
    expect(helpersMain(f)).toBe(gpt);
    expect(workersPatch(f, both).allowed_worker_backends).toEqual(['llm']);
  });

  it('beside a plan it is an ordinary one', () => {
    const f = helpersWithSecond(form(onPlan), free);
    expect(helpersMain(f)).toBe(sonnet);
    expect(helpersSecond(f)).toBe(free);
  });
});

describe('back to the Bot’s own model', () => {
  it('takes every choice for the helpers away in one write', () => {
    expect(workersPatch({ ...form(both), follow: true }, both)).toEqual(FOLLOW_BOT);
  });
});
