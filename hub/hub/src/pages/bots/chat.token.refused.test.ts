// Vitest: a chat app token the agent refuses. The call carries the token, so core keeps nothing of the refusal but the agent's own
// fixed code and reason word: enough to say what is wrong with the token, and never the token itself.
import { answers, bootFixtureCore, reply } from '@core';
import { describe, expect, it } from 'vitest';
import { ROUTES, channelChangeCall, registerTargets } from './data';

const KEY = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const TOKEN = 'not-a-real-token';
type Action = 'create:telegram' | 'credentials';
interface Refusal { code?: unknown; details?: unknown }

async function refused(action: Action, status: number, code: string, details?: Record<string, unknown>): Promise<Refusal> {
  registerTargets([{ id: 'c-atlas', project_id: 'p-1', server_name: 'atlas-srv' }]);
  bootFixtureCore({ rules: [reply(action === 'credentials' ? ROUTES.chanCreds : ROUTES.chanCreate, () => answers.refused(status, code, details))] });
  const e = await channelChangeCall({ botKey: KEY, channelId: action === 'credentials' ? 'ch-tg' : 'new', action, token: TOKEN }, 'k-refused').then(() => null, (x: unknown) => x as Refusal);
  expect(e).not.toBeNull();
  expect(JSON.stringify(e)).not.toContain(TOKEN);
  return e!;
}

describe('a refused chat app token', () => {
  it.each<Action>(['create:telegram', 'credentials'])('%s: each reason about the token arrives, and nothing else the agent says', async (action) => {
    for (const reason of ['unauthorized', 'unreachable', 'missing_scope', 'app_unverified', 'mismatched_app', 'missing_access', 'binding_changed']) {
      const e = await refused(action, 422, 'channel_credentials_invalid', { kind: 'telegram', reason, echo: TOKEN });
      expect(e.code).toBe('channel_credentials_invalid');
      expect(e.details).toEqual({ reason });
    }
  });

  it.each<Action>(['create:telegram', 'credentials'])('%s: a reason nobody listed is dropped, the code stays', async (action) => {
    const e = await refused(action, 422, 'channel_credentials_invalid', { reason: TOKEN });
    expect(e.code).toBe('channel_credentials_invalid');
    expect(e.details).toBeUndefined();
  });

  it('connecting: a webhook that takes the messages, and a paused Bot that cannot remove it, arrive as their reason', async () => {
    for (const reason of ['webhook_set', 'bot_paused']) expect((await refused('create:telegram', 409, 'channel_conflict', { reason })).details).toEqual({ reason });
  });

  it('connecting: a bot in use, the same app twice and too many apps arrive by their code', async () => {
    for (const [status, code] of [[409, 'channel_identity_in_use'], [409, 'channel_exists'], [429, 'channels_exhausted']] as const) expect((await refused('create:telegram', status, code)).code).toBe(code);
  });

  it('replacing: the token of another bot arrives by its code', async () => {
    expect((await refused('credentials', 409, 'channel_identity_changed')).code).toBe('channel_identity_changed');
  });
});
