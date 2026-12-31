// Vitest: the line under the message box names a level only where the level waits too. It counts from the next message, unless the
// model of the running conversation does not take it.
import { expect, it } from 'vitest';
import type { BotView } from './data';
import { levelWaits, type Listed } from './parts/HelperThink';

type Bot = Parameters<typeof levelWaits>[0];
const here = {
  models: [{ spec: 'openai/gpt-5', efforts: ['low', 'medium', 'high'] }, { spec: 'openai/small', efforts: ['low'] }, { spec: 'hoody-ai/hoody-free', efforts: [] }, { spec: 'x/unsaid' }],
  plans: undefined,
} as unknown as Listed;
const bot = (sessionModel: string | null, over: Partial<Bot> = {}): Bot =>
  ({ sessionId: 's', sessionModel, model: 'openai/gpt-5', effort: 'high', lead: { backend: 'llm', delegatedModel: '' } as BotView['lead'], ...over }) as Bot;

it.each([
  ['the running model takes the level: it counts from the next message', bot('openai/gpt-5'), null],
  ['the running model takes a lower one only', bot('openai/small'), 'high'],
  ['the running model has no levels', bot('hoody-ai/hoody-free'), 'high'],
  ['the list does not say what the running model takes', bot('x/unsaid'), null],
  ['the running model is not known', bot(null), null],
  ['no level is set', bot('openai/small', { effort: '' }), null],
  ['no conversation runs', bot(null, { sessionId: null }), null],
] as const)('%s', (_what, b, says) => {
  expect(levelWaits(b, here, true)).toBe(says);
});

it('an agent without the setting names none', () => {
  expect(levelWaits(bot('openai/small'), here, false)).toBeNull();
});
