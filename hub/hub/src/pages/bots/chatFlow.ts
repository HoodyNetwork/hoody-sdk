// Chat apps: what waits on the person in each app (a group that asks to be approved, no owner yet, a failed sign-in,
// Telegram privacy on), the per-platform words of the group flow (the command as the app accepts it), and the app's
// Setup track (setupSteps, nextStep). Pure: everything is read from the channel list the Bot pane already fetches.
import { effectiveOf } from './chatSettings';
import { HOME_MISSING_NOTE, NO_HOME_ERROR, RESULT_LOST_ERROR, homeInForce, ownerless, type Channel, type ChatRow } from './data';

/** The note the agent attaches while the Telegram bot's privacy mode is on: in groups it gets only commands and replies to it. */
export const PRIVACY_NOTE = 'telegram_privacy_on';

export type Waiting =
  | { kind: 'requested'; count: number; section: 'chats' }
  | { kind: 'owner'; section: 'setup' }
  | { kind: 'signin'; section: 'setup' }
  | { kind: 'webhook'; section: 'setup' }
  | { kind: 'privacy'; section: 'setup' }
  | { kind: 'home'; section: 'chats' };

export const privacyOn = (c: Pick<Channel, 'kind' | 'notes'>): boolean => c.kind === 'telegram' && c.notes.some((n) => n.code === PRIVACY_NOTE);

/** This computer is a copy and the app belongs to the computer it was copied from: the agent pauses it here with this reason
 *  while its own `enabled` still reads true, and only an update with enabled true makes it run here. */
export const onOtherComputer = (c: Pick<Channel, 'state' | 'reason'>): boolean => c.state === 'paused' && c.reason === 'other_computer';

type HomeRead = Pick<Channel, 'notes' | 'lastError' | 'homeChat' | 'home' | 'homeUnclear' | 'chatRows'>;

/** Why the app's updates are not sent. While no home is in force: the agent's note (updates that need one are on: `missing`),
 *  else its last error (one was dropped: `dropped`). With a home in force, a no_home_chat last error is still a drop the agent
 *  recorded (the home could not take that update: a person without the right to chat, a muted chat; the agent clears it once
 *  an update lands): `undelivered`. null otherwise, and on an agent that says neither. */
export function homeLack(c: HomeRead): 'missing' | 'dropped' | 'undelivered' | null {
  const dropped = c.lastError?.code === NO_HOME_ERROR;
  if (homeInForce(c) !== null) return dropped ? 'undelivered' : null;
  if (c.notes.some((n) => n.code === HOME_MISSING_NOTE)) return 'missing';
  return dropped ? 'dropped' : null;
}

/** Last errors this page says nothing of: a chat the app refused reads Muted in its row, a group that moved comes as a chat of
 *  its own, and a reply whose message is gone has its row in the Bot's messages. */
const SAID_IN_PLACE: readonly string[] = ['chat_refused', 'chat_migrated', 'origin_missing'];

/** What else the app's last error tells: a result that was not sent (`result`), or a code this page does not know
 *  (`other`). Neither is about the home chat, so the page offers no home chat for it. The agent keeps a last error until the next
 *  one, so only its time says how old it is: without one, nothing is told. */
export function lostSend(c: Pick<Channel, 'lastError'>): 'result' | 'other' | null {
  const code = c.lastError?.code;
  if (!code || code === NO_HOME_ERROR || SAID_IN_PLACE.includes(code) || Number.isNaN(Date.parse(c.lastError?.at ?? ''))) return null;
  return code === RESULT_LOST_ERROR ? 'result' : 'other';
}

const ids = (v: unknown): readonly string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** Would the agent send the app's updates to this chat if it were the home chat? The agent's recipient check for a home
 *  push, as far as the read tells: an approved
 *  chat (`unmuted`: judged as if a muted one were approved again), not in blocked_chats, in allowed_chats when that lists
 *  any; a direct message also needs its person (requested_by, else the person whose user id the chat is) not in
 *  blocked_users and with the chat right; a group needs group_mode to admit it (owner_approves: approved; allowlist: also in
 *  allowed_chats; open; off and an unknown mode admit none). */
export function homeCanTake(c: Pick<Channel, 'view' | 'principals'>, chat: Pick<ChatRow, 'kind' | 'state' | 'platformChat' | 'requestedBy'>, unmuted = false): boolean {
  if (chat.platformChat === '' || !(chat.state === 'approved' || (unmuted && chat.state === 'muted'))) return false;
  if (ids(effectiveOf(c.view, 'blocked_chats')).includes(chat.platformChat)) return false;
  const allowed = ids(effectiveOf(c.view, 'allowed_chats'));
  if (allowed.length > 0 && !allowed.includes(chat.platformChat)) return false;
  if (chat.kind === 'group') {
    const mode = groupMode(c);
    return mode === 'open' || mode === 'owner_approves' || (mode === 'allowlist' && allowed.includes(chat.platformChat));
  }
  const person = chat.requestedBy !== undefined ? c.principals.find((p) => p.id === chat.requestedBy) : c.principals.find((p) => p.platformUser === chat.platformChat);
  if (!person || person.platformUser === '' || ids(effectiveOf(c.view, 'blocked_users')).includes(person.platformUser)) return false;
  return person.rights.includes('chat');
}

/** The group the app's updates go to, while a Feed keeps the Bot out of it: the agent keeps it as the home chat and sends nothing there. */
export const homeKeptOut = (c: Pick<Channel, 'home' | 'homeChat' | 'chatRows'>): boolean => {
  const id = c.home?.chatId ?? c.homeChat;
  return c.chatRows.some((x) => x.id === id && x.feedOut === true);
};

/** Whether a group asks to join and its owner has not answered yet. Under open group access a group needs no approval: its state stays
 *  `requested` after the owner's yes or no about a Feed. */
export const asksToJoin = (c: Pick<Channel, 'view'>, x: Pick<ChatRow, 'kind' | 'state' | 'feedAnswer'>): boolean =>
  x.kind === 'group' && x.state === 'requested' && !(groupMode(c) === 'open' && x.feedAnswer !== undefined);

/** How many groups wait for the owner's answer: those that ask to join (/bind; a private chat never waits for approval), and the
 *  approved ones where a Feed still needs its yes or no. */
export function groupsAsking(c: Pick<Channel, 'chatRows' | 'view'>): number {
  return c.chatRows.filter((x) => (x.kind === 'group' && x.asksFeed === true) || asksToJoin(c, x)).length;
}

/** What waits on the person in one app, most urgent first. A paused app asks nothing (the person paused it), and while the
 * Bot has its chat apps paused no app asks anything. */
export function waitingOf(c: Channel, botPaused = false): Waiting[] {
  const out: Waiting[] = [];
  if (botPaused || c.state === 'paused') return out;
  if (c.state === 'auth_failed') out.push({ kind: 'signin', section: 'setup' });
  if (c.reason === 'webhook_set') out.push({ kind: 'webhook', section: 'setup' });
  if (ownerless(c)) out.push({ kind: 'owner', section: 'setup' });
  const asks = groupsAsking(c);
  if (asks > 0) out.push({ kind: 'requested', count: asks, section: 'chats' });
  if (privacyOn(c)) out.push({ kind: 'privacy', section: 'setup' });
  // Updates with nowhere to go: said once the app has an owner (before that the owner step is the fix, and pairing makes a home).
  // A drop the agent recorded while nothing that needs a home is on any more (no note) is past: it waits on nobody.
  if (!ownerless(c) && homeLack(c) === 'missing') out.push({ kind: 'home', section: 'chats' });
  return out;
}

/** The Chat apps tab badge: one per thing to do (each group that asks counts once); 0 while the Bot has its apps paused. */
export function badgeCount(channels: readonly Channel[] | undefined, botPaused = false): number {
  let n = 0;
  for (const c of channels ?? []) for (const w of waitingOf(c, botPaused)) n += w.kind === 'requested' ? w.count : 1;
  return n;
}

const DEFAULT_PREFIX: Record<Channel['kind'], string> = { telegram: '/', slack: '!', discord: '!' };
const ALL_COMMANDS = ['status', 'stop', 'bind', 'unbind', 'help'];

/** A chat command as the app accepts it now (its prefix and its command list), or null when the app has it turned off. */
export function commandText(c: Pick<Channel, 'kind' | 'view'>, cmd: string): string | null {
  const p = effectiveOf(c.view, 'command_prefix');
  const prefix = typeof p === 'string' && p !== '' ? p : DEFAULT_PREFIX[c.kind];
  const list = effectiveOf(c.view, 'chat_commands');
  const on = Array.isArray(list) ? list.includes(cmd) : ALL_COMMANDS.includes(cmd);
  return on ? `${prefix}${cmd}` : null;
}

/** The same command as it must stand in a group. Telegram with privacy mode on passes on a command that names the bot (/bind@name);
 *  a bare one only after that bot wrote there last. The other apps take the mention after it (`at`: words for it without a known name). */
export function groupCommandText(c: Pick<Channel, 'kind' | 'view' | 'identity'>, cmd: string, at: string): string | null {
  const text = commandText(c, cmd);
  const name = botAddress(c)?.at;
  if (text === null || c.kind !== 'telegram') return text && `${text} ${name ?? at}`;
  return name && text.startsWith('/') ? `${text}${name}` : text;
}

/** In groups the Bot reads only messages for it (a mention, a reply, a command) unless the app turned that off. */
export const mentionOnly = (c: Pick<Channel, 'view'>): boolean => effectiveOf(c.view, 'mention_only') !== false;

export type GroupMode = 'off' | 'owner_approves' | 'allowlist' | 'open';
const GROUP_MODES: readonly GroupMode[] = ['off', 'owner_approves', 'allowlist', 'open'];

/**
 * How the app admits groups (its group_mode): off ignores groups, owner_approves needs the owner's approval, allowlist needs the
 * group listed in allowed_chats and approved, open reads any group where the Bot is addressed. Absent = the agent's default;
 * a value this page does not know = null, and the steps then make no claim about it.
 */
export function groupMode(c: Pick<Channel, 'view'>): GroupMode | null {
  const v = effectiveOf(c.view, 'group_mode');
  if (v === undefined || v === null) return 'owner_approves';
  return GROUP_MODES.find((m) => m === v) ?? null;
}

/** How long an owner or invite code works, in minutes. */
export function pairingMinutes(c: Pick<Channel, 'view'>): number {
  const v = effectiveOf(c.view, 'pairing_ttl_minutes');
  return typeof v === 'number' && v > 0 ? v : 15;
}

/** The Bot's @name and a link to open a private chat with it, when the app knows them (Telegram: t.me). */
export function botAddress(c: Pick<Channel, 'kind' | 'identity'>): { at: string; link: string } | null {
  const u = c.identity?.username ?? '';
  if (!/^[A-Za-z0-9_]{3,64}$/.test(u)) return null;
  return { at: `@${u}`, link: c.kind === 'telegram' ? `https://t.me/${u}` : '' };
}

// What Telegram takes as a chat link's start parameter: 1 to 64 letters, digits, _ and -. A code outside it gets no link,
// so a code is never re-encoded or cut on its way into one.
const START_PARAM = /^[A-Za-z0-9_-]{1,64}$/;

/** The one-tap pairing link of an issued code: the Bot's Telegram chat with the code as its start parameter. Opening it
 *  and tapping Start sends the Bot "/start" followed by the code, which the agent redeems as if the code were typed. The
 *  code goes in exactly as issued. Telegram only, with a username botAddress accepts; null otherwise (Discord and Slack
 *  have no such link). The link is as secret as the code: whoever opens it pairs. */
export function pairLink(c: Pick<Channel, 'kind' | 'identity'>, code: string): string | null {
  if (c.kind !== 'telegram' || !START_PARAM.test(code)) return null;
  const addr = botAddress(c);
  return addr?.link ? `${addr.link}?start=${code}` : null;
}

/** The Setup track's steps: a webhook that blocks connecting comes first, then the token,
 * the owner, Telegram's privacy, a group and a home chat. Each step says its state for the kit Track and its segment for the
 * Verdict: blocking (needed and not done), limited (works, with a standing condition), optional (may be skipped), unknown
 * (nothing the agent sends says: never drawn as done or as a warning). */
export type SetupStepId = 'webhook' | 'token' | 'owner' | 'privacy' | 'group' | 'home';
export interface SetupStep {
  id: SetupStepId;
  state: 'done' | 'now' | 'later' | 'wait' | 'unknown';
  tone?: 'warn' | 'danger';
  optional: boolean;
  segment: 'done' | 'limited' | 'blocking' | 'optional' | 'todo' | 'unknown';
}

// Connected and reading messages: only these let a person do the owner step now. A paused app's token was accepted (it
// ran), but it reads nothing, so an owner code sent to it waits; every other state says nothing sure about the connection.
const CONNECTED: readonly Channel['state'][] = ['running', 'needs_owner'];

export function setupSteps(c: Channel): SetupStep[] {
  const out: SetupStep[] = [];
  const hook = c.reason === 'webhook_set';
  if (hook) out.push({ id: 'webhook', state: 'now', tone: 'danger', optional: false, segment: 'blocking' });
  const connected = CONNECTED.includes(c.state);
  // A refused token is its own action now: the token step opens with the fields. Starting waits on the agent;
  // stopped, standby, conflict, realm-unserved, stopping and degraded say nothing sure about the connection (unknown,
  // never done and never "connecting").
  if (connected || c.state === 'paused') out.push({ id: 'token', state: 'done', optional: false, segment: 'done' });
  else if (c.state === 'auth_failed') out.push({ id: 'token', state: 'now', tone: 'danger', optional: false, segment: 'blocking' });
  else if (hook) out.push({ id: 'token', state: 'later', optional: false, segment: 'todo' });
  else if (c.state === 'starting') out.push({ id: 'token', state: 'wait', optional: false, segment: 'todo' });
  else out.push({ id: 'token', state: 'unknown', optional: false, segment: 'unknown' });
  if (!ownerless(c)) out.push({ id: 'owner', state: 'done', optional: false, segment: 'done' });
  else out.push({ id: 'owner', state: connected && !hook ? 'now' : 'later', optional: false, segment: 'blocking' });
  // Privacy: the agent's note says it is on; without the note the page cannot tell (it never says off).
  if (c.kind === 'telegram')
    out.push(privacyOn(c) ? { id: 'privacy', state: 'now', tone: 'warn', optional: true, segment: 'limited' } : { id: 'privacy', state: 'unknown', optional: true, segment: 'unknown' });
  const group = c.chatRows.some((x) => x.kind === 'group' && x.state === 'approved');
  out.push(group ? { id: 'group', state: 'done', optional: true, segment: 'done' } : { id: 'group', state: 'later', optional: true, segment: 'optional' });
  // The automatic home (the owner's direct message) is a home too: done, until the agent says there is none.
  // While the agent says updates are not sent for want of one, the step is a standing condition to fix now (as privacy is).
  out.push(
    homeInForce(c) !== null
      ? { id: 'home', state: 'done', optional: true, segment: 'done' }
      : !ownerless(c) && homeLack(c) === 'missing'
        ? { id: 'home', state: 'now', tone: 'warn', optional: true, segment: 'limited' }
        : { id: 'home', state: 'later', optional: true, segment: 'optional' },
  );
  return out;
}

/** The one step the track opens: the first blocking step, else the first limited one, else the first optional one
 * not done, else none. A step whose state cannot be known is never opened by itself. */
export function nextStep(steps: readonly SetupStep[]): SetupStepId | null {
  const blocking = steps.find((x) => x.segment === 'blocking' && x.state === 'now');
  if (blocking) return blocking.id;
  // A blocking step the agent must finish first (connecting), or a required one nobody can tell, holds the track.
  if (steps.some((x) => x.segment === 'blocking' || (!x.optional && (x.segment === 'todo' || x.segment === 'unknown')))) return null;
  const limited = steps.find((x) => x.segment === 'limited');
  if (limited) return limited.id;
  return steps.find((x) => x.segment === 'optional')?.id ?? null;
}
