// The answer about a Feed from the agent's own replies: what a Bot and a group say, and what proves an answer that was lost on the way.
import { describe, expect, it } from 'vitest';
import { IDENTITIES, PROVES, channelOf, viewOf } from './data';

const KEY = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const bot = (closed?: Record<string, unknown>) => viewOf({ id: 'chief', name: 'Chief', ...(closed ? { closed_to_visitors: closed } : {}) }, KEY);
const channel = (chat: Record<string, unknown>) => channelOf({ id: 'ch-1', kind: 'telegram', state: 'connected', chats: [{ id: 'g1', platform_chat: '-1', kind: 'group', title: 'Team', ...chat }] });
const proves = (sent: Record<string, unknown>, chat: Record<string, unknown>) =>
  PROVES.channelChange!(IDENTITIES.channelChange!({ botKey: KEY, channelId: 'ch-1', target: 'g1', ...sent }), [[{ [KEY]: { channels: [channel(chat)] } }]]);

describe('from the wire', () => {
  it('a Bot closed by a Feed: asked per group on an agent that knows the answer, shut on an older one', () => {
    const closed = { code: 'bot_in_feed', message: 'x', feeds: [{ id: 'f1', name: 'Launch' }] };
    expect(bot({ ...closed, group_answers: true })).toMatchObject({ closed: { why: 'in', feeds: [{ id: 'f1', name: 'Launch' }] } });
    expect(bot({ ...closed, group_answers: true }).shut).toBeUndefined();
    expect(bot(closed)).toMatchObject({ shut: true });
    expect(bot(closed).closed).toBeUndefined();
    expect(bot().shut).toBeUndefined();
  });

  it('a group carries the answer, and only the two that exist', () => {
    expect(channel({ state: 'approved', feed_answer: 'yes' }).chatRows[0]?.feedAnswer).toBe('yes');
    expect(channel({ state: 'approved', feed_answer: 'no' }).chatRows[0]?.feedAnswer).toBe('no');
    expect(channel({ state: 'approved', feed_answer: 'maybe' }).chatRows[0]?.feedAnswer).toBeUndefined();
    expect(channel({ state: 'approved' }).chatRows[0]?.feedAnswer).toBeUndefined();
  });
});

describe('an answer whose reply was lost', () => {
  it('is proved by the row that shows it, and by no other', () => {
    expect(proves({ action: 'chatFeed', feedAnswer: 'no' }, { state: 'approved', feed_answer: 'no' })).toBe('applied');
    expect(proves({ action: 'chatFeed', feedAnswer: 'no' }, { state: 'approved' })).toBeUndefined();
    expect(proves({ action: 'chatFeed', feedAnswer: 'yes' }, { state: 'approved', feed_answer: 'no' })).toBeUndefined();
  });

  it('an approval with a yes needs both in the row', () => {
    expect(proves({ action: 'chatApprove', feedAnswer: 'yes' }, { state: 'approved', feed_answer: 'yes' })).toBe('applied');
    expect(proves({ action: 'chatApprove', feedAnswer: 'yes' }, { state: 'approved' })).toBeUndefined();
    expect(proves({ action: 'chatApprove' }, { state: 'approved' })).toBe('applied');
    expect(proves({ action: 'chatApprove' }, { state: 'requested' })).toBeUndefined();
  });

  it('the other changes of a chat app prove nothing here', () => {
    expect(proves({ action: 'chatMute' }, { state: 'muted' })).toBeUndefined();
  });
});
