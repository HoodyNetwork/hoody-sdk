// The Bot log rows a chat app writes: the agent gives them the runtime kind `channel` and leads them with "[channel] " (a group
// asked to be approved, someone paired, a message came in, a reply or an update was not sent). The rows give no code, so the
// delivery failures are told apart by the agent's own words, matched whole. Each failure reads as the chat app's own row: kind
// `channel`, its tag dropped (the row's label says it), in the page's words when the agent's words are known (`say`), else the
// agent's text. A row that leads with the failure words but ends in words this page does not know is still a failure, said as
// the agent wrote it. Every other row (the audits: paired, approved, asked) stays the note it is, its text as written.

/** The words each known failure row is said in (strings.en.json `log.channel.*`), with its values. */
export type ChannelRowSay =
  | { key: 'log.channel.noHome' | 'log.channel.noOwner' | 'log.channel.homeGone' | 'log.channel.refused' | 'log.channel.pushOffKind' | 'log.channel.replyMissingOne' | 'log.channel.replyMissingMany' }
  | { key: 'log.channel.expired' | 'log.channel.pushOff' | 'log.channel.pushOffEvents'; setting: ChannelRowSetting };

/** The chat app settings a row names: the page says each by its own label (strings `set.n.<name>`), never its key. */
export type ChannelRowSetting = 'delivery_expiry_hours' | 'push_events' | 'wake_replies' | 'mirror_other_doors';

const TAG = '[channel] ';
const UPDATE = 'An update was not sent on a chat channel: ';
const REPLY = 'A reply could not be sent on a chat channel: ';
const REPLIES = 'Replies could not be sent on a chat channel: ';

/** The agent's exact rows (without the tag) and the words each is said in. */
const KNOWN: ReadonlyMap<string, ChannelRowSay> = new Map<string, ChannelRowSay>([
  [`${UPDATE}it has no home chat. Choose one in the chat app's settings.`, { key: 'log.channel.noHome' }],
  [`${UPDATE}no owner has paired with it yet. Finish pairing in the chat app to get updates there.`, { key: 'log.channel.noOwner' }],
  [`${UPDATE}its home chat can no longer receive it. Check the chat app's home chat.`, { key: 'log.channel.homeGone' }],
  [`${UPDATE}the chat app refused the message (for example it was too long, or its thread is gone).`, { key: 'log.channel.refused' }],
  [`${UPDATE}it could not be delivered within the chat app's delivery_expiry_hours.`, { key: 'log.channel.expired', setting: 'delivery_expiry_hours' }],
  [`${UPDATE}it was queued, then push_events no longer lists it in the chat app's settings.`, { key: 'log.channel.pushOffEvents', setting: 'push_events' }],
  [`${UPDATE}it was queued, then its kind of update was turned off in the chat app's settings.`, { key: 'log.channel.pushOffKind' }],
  [`${UPDATE}it was queued, then wake_replies was turned off in the chat app's settings.`, { key: 'log.channel.pushOff', setting: 'wake_replies' }],
  [`${UPDATE}it was queued, then mirror_other_doors was turned off in the chat app's settings.`, { key: 'log.channel.pushOff', setting: 'mirror_other_doors' }],
  [`${REPLY}the message it answers is not known there.`, { key: 'log.channel.replyMissingOne' }],
  [`${REPLIES}the messages they answer are not known there.`, { key: 'log.channel.replyMissingMany' }],
]);

/** The no-home row as the agent writes it (tag and all). */
export const NO_HOME_ROW = `${TAG}${UPDATE}it has no home chat. Choose one in the chat app's settings.`;

/** A failure row's text without its tag and, when the agent's words are known, the page's words for it; null for any other
 *  row (which then reads as it always has). Only a runtime row of the kind `channel` that leads with the tag is one. */
export function channelFailure(agentKind: string, text: string): { text: string; say: ChannelRowSay | null } | null {
  if (agentKind !== 'channel' || !text.startsWith(TAG)) return null;
  const body = text.slice(TAG.length);
  if (!body.startsWith(UPDATE) && !body.startsWith(REPLY) && !body.startsWith(REPLIES)) return null;
  return { text: body, say: KNOWN.get(body) ?? null };
}

/** An update the owner stopped by a setting after it was queued: a failure, but their own choice (a calm row). */
export const ownChoice = (say: ChannelRowSay | null | undefined): boolean => say?.key === 'log.channel.pushOff' || say?.key === 'log.channel.pushOffEvents' || say?.key === 'log.channel.pushOffKind';

/** Strip the agent's raw "[channel] " prefix and extract an optional leading chat-app label ("Support chat: Ana paired"). */
export function stripChannelTag(text: string): { app: string | null; body: string } {
  const rest = text.startsWith(TAG) ? text.slice(TAG.length) : text;
  const colon = rest.indexOf(': ');
  if (colon > 0 && colon <= 48 && !rest.startsWith('An update') && !rest.startsWith('A reply') && !rest.startsWith('Replies')) {
    return { app: rest.slice(0, colon), body: rest.slice(colon + 2) };
  }
  return { app: null, body: rest };
}
