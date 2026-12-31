// Vitest: the banner of a refused chat app change says what is wrong, for every refusal the agent has a word for.
// drawn: the sentence comes together in the banner itself, from the code or from the reason.
import { render } from '@app/testing';
import { describe, expect, it } from 'vitest';
import type { Change, ChannelChange, ChannelVars } from './data';
import { ChangeFailed } from './parts/ChatSettings';
import strings from './strings.en.json';

const said = (code: string, details?: Record<string, unknown>, adding = false) => {
  const { container, unmount } = render(<ChangeFailed adding={adding} change={{ outcome: 'failed', code, details } as unknown as Change<ChannelChange, ChannelVars>} />);
  const text = container.textContent;
  unmount();
  return text;
};

describe('a refused chat app change in words', () => {
  it('each reason about a token, a webhook or a paused Bot has its sentence', () => {
    for (const reason of ['unauthorized', 'unreachable', 'missing_scope', 'app_unverified', 'mismatched_app', 'missing_access', 'binding_changed'] as const) expect(said('channel_credentials_invalid', { reason })).toContain(strings[`set.reason.${reason}`]);
    for (const reason of ['webhook_set', 'bot_paused'] as const) expect(said('channel_conflict', { reason })).toContain(strings[`set.reason.${reason}`]);
  });

  it('a refusal that is only a code has its sentence too', () => {
    for (const [code, reason] of [['channel_identity_changed', 'binding_changed'], ['channel_identity_in_use', 'in_use'], ['channel_exists', 'in_use']] as const) expect(said(code)).toContain(strings[`set.reason.${reason}`]);
  });

  it('a full list is the number of chat apps only while one is connected: the same code also stands for too many people', () => {
    expect(said('channels_exhausted', undefined, true)).toContain(strings['set.reason.most']);
    expect(said('channels_exhausted')).toBe(said('something_new'));
  });

  it('a code nobody knows says only that the change was not made', () => {
    expect(said('something_new')).toContain(strings['chan.failed']);
    for (const [k, v] of Object.entries(strings)) if (k.startsWith('set.reason.')) expect(said('something_new')).not.toContain(v);
  });
});
