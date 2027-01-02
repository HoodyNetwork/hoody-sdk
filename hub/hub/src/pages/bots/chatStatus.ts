// How one group of a chat app stands: whether the Bot answers there, and when it does not, why and where that is mended. Only what the
// agent says today is read: the app's state and notes, the group's approval, can_read, mention_only, and the Bot's `closed_to_visitors`.
import { effectiveOf } from './chatSettings';
import { groupMode, privacyOn } from './chatFlow';
import type { ClosedByFeed } from './closed';
import type { Channel, ChatRow } from './data';
import { CONTENT_NOTE, HEARS, HISTORY_NOTE, heldBack } from './parts/apps/guide';

export type GroupCode = 'notConnected' | 'paused' | 'noOwner' | 'groupsOff' | 'blocked' | 'waiting' | 'muted' | 'feedAsk' | 'feedNo' | 'notListed' | 'commandsOnly' | 'mentionsOnly' | 'mention' | 'answers';

/** Where the person mends it. `reads`: what the Bot reads in groups; `feed`: the question whether it may answer here (FeedAsk). */
export type GroupFix = 'reads' | 'approve' | 'unmute' | 'settings' | 'feed';

/** A Bot with a Feed answers in the groups its owner said yes to, and in no other. */
export const keptOut = (chat: Pick<ChatRow, 'feedAnswer'>, closed: ClosedByFeed | undefined): boolean => closed !== undefined && chat.feedAnswer !== 'yes';

export interface GroupStatus {
  code: GroupCode;
  tone: 'ok' | 'warn' | 'neutral';
  /** Its words, a key of parts/GroupClosed.strings. */
  title: `status.${GroupCode}`;
  fix?: GroupFix;
}

const say = (code: GroupCode, tone: GroupStatus['tone'], fix?: GroupFix): GroupStatus => ({ code, tone, title: `status.${code}`, ...(fix ? { fix } : {}) });

/**
 * The first that holds, in the order in which each would stop a message. A group that waits for approval comes before the Feed's
 * question: the question before it is approved asks both at once. A group that is not approved is read under open group access only.
 * `commandsOnly` and `mentionsOnly` are no stop: what the app lets through is still answered.
 */
export function chatStatus(c: Channel, chat: Pick<ChatRow, 'state' | 'canRead' | 'platformChat' | 'view' | 'feedAnswer'>, closed: ClosedByFeed | undefined): GroupStatus {
  if (c.state === 'paused') return say('paused', 'neutral');
  if (!HEARS.has(c.state)) return say('notConnected', 'warn');
  if (c.state === 'needs_owner') return say('noOwner', 'warn');
  const mode = groupMode(c);
  if (mode === 'off') return say('groupsOff', 'neutral', 'settings');
  const never = effectiveOf(c.view, 'blocked_chats');
  if (Array.isArray(never) && never.includes(chat.platformChat)) return say('blocked', 'neutral', 'settings');
  if (chat.state === 'muted') return say('muted', 'neutral', 'unmute');
  if (chat.state !== 'approved' && mode !== 'open') return say('waiting', 'warn', 'approve');
  if (keptOut(chat, closed)) return chat.feedAnswer === 'no' ? say('feedNo', 'neutral') : say('feedAsk', 'warn', 'feed');
  const listed = effectiveOf(c.view, 'allowed_chats');
  const allowed = Array.isArray(listed) ? listed : [];
  // A Discord thread can be listed by its own id, which this page does not know.
  if (c.kind !== 'discord' && !allowed.includes(chat.platformChat) && (mode === 'allowlist' || allowed.length > 0)) return say('notListed', 'warn', 'settings');
  if (chat.canRead === false || (privacyOn(c) && chat.canRead !== true)) return say('commandsOnly', 'warn', 'reads');
  if (effectiveOf(chat.view, 'mention_only') !== false) return say('mention', 'ok');
  // Discord and Slack pass on every mention, so what they hold back matters only where the Bot is to read the rest too.
  return c.kind !== 'telegram' && heldBack(c) ? say('mentionsOnly', 'warn', 'reads') : say('answers', 'ok');
}

/** The channels with the groups marked where only the owner's answer about a Feed is missing, so that every place that counts what waits
 *  on the person counts them too (chatFlow.groupsAsking), and where a Feed keeps the Bot out, so that none is offered as the home chat.
 *  `shut`: BotView.shut. */
export function withFeedAsks(channels: readonly Channel[], closed: ClosedByFeed | undefined, shut = false): Channel[] {
  if (!closed) return shut ? channels.map((c) => ({ ...c, feed: 'shut' as const })) : [...channels];
  const marks = (c: Channel, x: ChatRow): ChatRow => (x.kind !== 'group' || !keptOut(x, closed) ? x
    : { ...x, feedOut: true as const, ...(chatStatus(c, x, closed).code === 'feedAsk' ? { asksFeed: true as const } : {}) });
  return channels.map((c) => ({ ...c, feed: 'asks' as const, chatRows: c.chatRows.map((x) => marks(c, x)) }));
}

/** The switch "In groups, read only messages for the Bot" is off, and the chat app holds the other messages back all the same: the key of
 *  the sentence to say at the switch. null: the switch does what it says, or (Slack) the agent has not said otherwise. */
export function heldWhileOff(c: Channel, mentionOnly: boolean): 'held.telegram' | 'held.discord' | 'held.slack' | null {
  if (mentionOnly || !heldBack(c)) return null;
  if (c.kind === 'telegram') return 'held.telegram';
  if (c.notes.some((n) => n.code === CONTENT_NOTE)) return 'held.discord';
  return c.notes.some((n) => n.code === HISTORY_NOTE) ? 'held.slack' : null;
}

/** In a group the owner approved the Bot answers the people it knows, not every member. true: it knows nobody but the owner. null:
 *  any member is answered, or this page does not know how groups are let in. */
export function onlyOwnerInGroups(c: Pick<Channel, 'view' | 'principals'>): boolean | null {
  const mode = groupMode(c);
  if (mode !== 'owner_approves' && mode !== 'allowlist') return null;
  return !c.principals.some((p) => !p.owner && p.rights.includes('chat'));
}
