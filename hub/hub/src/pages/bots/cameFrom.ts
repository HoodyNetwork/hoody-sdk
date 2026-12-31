// Where a message of a Bot's conversation came from, for the small sign beside the name (parts/MessageFrom): the door the agent recorded on
// the row (its `sender`), and for the Bot's answer the doors of the messages it answers (`message_ids`). Only what the agent wrote is
// said: a message written in the Hub has no sign, and a door this page does not know is named by its own word, never by another's sign.
import type { IconName } from '@kit';
import type { Channel, LogRow, LogVoice } from './data';
import { CHAT_DOORS, doorOf, isOwnerRow, plainLine, scrubSecrets, senderWho, type ChatDoor, type Door } from './logic';

export interface CameFrom {
  door: Door | 'other';
  /** The door's own word, for one this page does not know. */
  word: string;
  /** The writer's or the key's name; '' when the agent named none. */
  who: string;
  key: boolean;
  /** The reader's own message, from the terminal or by voice. */
  own: boolean;
  /** The chat app's connection and chat, as the agent refers to them. */
  chat: { channel: string; chat: string } | null;
  voice: LogVoice | null;
}

/** null: written in the Hub (or on a row the agent wrote no door for). */
export function cameFrom(r: Pick<LogRow, 'sender' | 'voice' | 'chat'>): CameFrom | null {
  const via = r.sender?.via ?? '', voice = r.voice ?? null;
  // A call says its own door, also where the agent names it as voice.
  const door = voice?.origin === 'twilio' ? 'twilio' : doorOf(via) === 'direct' && voice ? 'voice' : doorOf(via);
  if (door === 'direct') return null;
  const who = senderWho(r.sender?.who ?? '');
  return { door, word: plainLine(scrubSecrets(via), 24), who: who.name, key: who.key, own: isOwnerRow(r), chat: r.chat ?? null, voice };
}

/** What an answer answers: the doors of those messages, each once, and what tells two such lists apart. */
export interface Answers { id: string; from: readonly CameFrom[] }

/** The answers of a page of the log by their row. A message that is on no loaded page is left out. */
export function answersOf(rows: readonly LogRow[] | undefined): ReadonlyMap<number, Answers> {
  const byId = new Map<string, CameFrom | null>(), out = new Map<number, Answers>();
  for (const r of rows ?? []) if (r.kind === 'user' && r.messageId && !r.peer) byId.set(r.messageId, cameFrom(r));
  for (const r of rows ?? []) {
    if (r.kind !== 'bot' || r.peer || !r.messageIds) continue;
    const from = new Map<string, CameFrom>();
    for (const id of r.messageIds) {
      const one = byId.get(id);
      // What the reader said aloud themselves has its answer here, as what they typed has.
      if (one && !(one.own && one.door === 'voice')) from.set([one.door, one.word, one.chat?.channel, one.chat?.chat].join('\n'), one);
    }
    if (from.size) out.set(r.seq, { id: [...from.keys()].join('\n\n'), from: [...from.values()] });
  }
  return out;
}

const SIGN: Partial<Record<CameFrom['door'], IconName>> = {
  tui: 'terminal', openai: 'key', anthropic: 'key', mcp: 'key', telegram: 'telegram', slack: 'slack', discord: 'discord',
};
/** The door's sign; undefined: it has none, and its name stands there ("Voice", "Phone call"). */
export const signOf = (f: CameFrom): IconName | undefined => SIGN[f.door];

export const isChatDoor = (door: CameFrom['door']): door is ChatDoor => (CHAT_DOORS as readonly string[]).includes(door);

/** The chat a message was written in, by the list of the Bot's chat apps: its kind, and a group's name ('' when it has none). */
export function chatPlace(f: CameFrom, channels: readonly Channel[] | undefined): { kind: 'dm' | 'group'; name: string } | null {
  const at = f.chat;
  const row = at && channels?.find((c) => c.id === at.channel)?.chatRows.find((c) => c.platformChat === at.chat);
  return row ? { kind: row.kind, name: plainLine(scrubSecrets(row.title), 60) } : null;
}
