import { describe, expect, it } from 'vitest';
import type { SettingsView } from './chatSettings';
import { groupsAsking } from './chatFlow';
import { chatStatus, heldWhileOff, onlyOwnerInGroups, withFeedAsks, type GroupCode, type GroupFix } from './chatStatus';
import { closedOf } from './closed';
import type { Channel, ChatRow } from './data';

const view = (values: Record<string, unknown>): SettingsView => ({ settings: {}, effective: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value, source: 'channel' }])) });
const app = (over: Partial<Channel> = {}, set: Record<string, unknown> = {}): Channel =>
  ({ kind: 'telegram', state: 'running', reason: '', notes: [], chatRows: [], principals: [], view: view({ group_mode: 'owner_approves', mention_only: true, ...set }), ...over }) as unknown as Channel;
type Group = Pick<ChatRow, 'state' | 'canRead' | 'platformChat' | 'view' | 'feedAnswer'>;
const group = (over: Partial<Group> = {}, set: Record<string, unknown> = {}): Group => ({ state: 'approved', platformChat: '-1001', view: view({ mention_only: true, ...set }), ...over });
const PRIVACY = [{ code: 'telegram_privacy_on', field: 'group_mode' }];
const CONTENT = [{ code: 'message_content_missing', field: 'group_mode' }];
const HISTORY = [{ code: 'slack_history_scopes_missing', field: 'mention_only' }];

describe('closed_to_visitors', () => {
  it('reads both codes with their Feeds, and says nothing for a code it does not know', () => {
    expect(closedOf({ code: 'bot_in_feed', message: 'x', feeds: [{ id: 'f1', name: 'News' }, { name: 'no id' }], group_answers: true })).toEqual({ why: 'in', feeds: [{ id: 'f1', name: 'News' }] });
    expect(closedOf({ code: 'bot_feed_history', group_answers: true })).toEqual({ why: 'history', feeds: [] });
    expect(closedOf({ code: 'something_new', feeds: [], group_answers: true })).toBeUndefined();
    expect(closedOf(undefined)).toBeUndefined();
  });

  it('an agent that knows no yes for a group: no group waits for one, as before', () => {
    for (const code of ['bot_in_feed', 'bot_feed_history']) {
      const closed = closedOf({ code, message: 'x', feeds: [{ id: 'f1', name: 'News' }] });
      expect(closed).toBeUndefined();
      const [c] = withFeedAsks([app({ chatRows: [{ id: 'g1', kind: 'group', title: 'Crew', ...group() } as unknown as ChatRow] })], closed);
      expect(groupsAsking(c!)).toBe(0);
      expect(chatStatus(c!, c!.chatRows[0]!, closed)).toMatchObject({ code: 'mention', tone: 'ok' });
    }
  });
});

describe('how a group stands', () => {
  it('a Bot with a Feed waits for a yes in each group, and a yes for one is none for another', () => {
    for (const why of ['in', 'history'] as const) {
      const closed = { why, feeds: [] };
      expect(chatStatus(app(), group({ state: 'requested' }), closed)).toMatchObject({ code: 'waiting', fix: 'approve' });
      expect(chatStatus(app(), group(), closed)).toMatchObject({ code: 'feedAsk', tone: 'warn', fix: 'feed' });
      expect(chatStatus(app(), group({ feedAnswer: 'no' }), closed)).toMatchObject({ code: 'feedNo', tone: 'neutral' });
      expect(chatStatus(app(), group({ feedAnswer: 'yes' }), closed)).toMatchObject({ code: 'mention', tone: 'ok' });
    }
    expect(chatStatus(app(), group({ feedAnswer: 'no' }), undefined)).toMatchObject({ code: 'mention' });
  });

  it.each<[GroupCode, GroupFix | undefined, Channel, Group]>([
    ['paused', undefined, app({ state: 'paused' }), group()],
    ['notConnected', undefined, app({ state: 'auth_failed' }), group()],
    ['notConnected', undefined, app({ state: 'starting' }), group()],
    ['noOwner', undefined, app({ state: 'needs_owner' }), group()],
    ['mention', undefined, app({ state: 'degraded' }), group()],
    ['groupsOff', 'settings', app({}, { group_mode: 'off' }), group()],
    ['waiting', 'approve', app(), group({ state: 'requested' })],
    // Blocked stands before the approval: the agent refuses such a group whatever its state.
    ['blocked', 'settings', app({}, { blocked_chats: ['-1001'] }), group()],
    ['blocked', 'settings', app({}, { group_mode: 'open', blocked_chats: ['-1001'] }), group({ state: 'requested' })],
    ['mention', undefined, app({}, { blocked_chats: ['-1002'] }), group()],
    ['muted', 'unmute', app({}, { group_mode: 'open' }), group({ state: 'muted' })],
    ['notListed', 'settings', app({}, { group_mode: 'allowlist', allowed_chats: [] }), group()],
    ['notListed', 'settings', app({}, { allowed_chats: ['-1002'] }), group()],
    ['commandsOnly', 'reads', app(), group({ canRead: false })],
    ['commandsOnly', 'reads', app({ notes: PRIVACY }), group()],
    ['mention', undefined, app({ notes: PRIVACY }), group({ canRead: true })],
    ['mention', undefined, app({}, { group_mode: 'open' }), group({ state: 'requested' })],
    ['answers', undefined, app(), group({}, { mention_only: false })],
    // Discord and Slack: a mention always comes through, the rest only with their permission.
    ['mention', undefined, app({ kind: 'discord', notes: CONTENT }), group()],
    ['mentionsOnly', 'reads', app({ kind: 'discord', notes: CONTENT }), group({}, { mention_only: false })],
    ['mentionsOnly', 'reads', app({ kind: 'slack', notes: HISTORY }), group({}, { mention_only: false })],
    ['answers', undefined, app({ kind: 'slack' }), group({}, { mention_only: false })],
  ])('%s, mended at %s', (code, fix, a, g) => {
    const s = chatStatus(a, g, undefined);
    expect([s.code, s.fix, s.title]).toEqual([code, fix, `status.${code}`]);
  });

  it('the switch is off and the app holds messages back all the same', () => {
    expect(heldWhileOff(app({ notes: PRIVACY }), false)).toBe('held.telegram');
    expect(heldWhileOff(app({ kind: 'discord', notes: CONTENT }), false)).toBe('held.discord');
    expect(heldWhileOff(app({ kind: 'slack', notes: HISTORY }), false)).toBe('held.slack');
    expect(heldWhileOff(app({ notes: PRIVACY }), true)).toBeNull();
    expect(heldWhileOff(app(), false)).toBeNull();
  });

  it('whom it answers there: only the owner, the people let in, or any member', () => {
    const who = (rights: string[]) => [{ id: 'o', platformUser: '1', name: 'O', rights: ['chat', 'control'], owner: true, lang: '' }, { id: 'p', platformUser: '2', name: 'P', rights, owner: false, lang: '' }] as Channel['principals'];
    expect(onlyOwnerInGroups(app({ principals: who([]) }))).toBe(true);
    expect(onlyOwnerInGroups(app({ principals: who(['chat']) }))).toBe(false);
    expect(onlyOwnerInGroups(app({ principals: who([]) }, { group_mode: 'open' }))).toBeNull();
  });
});
