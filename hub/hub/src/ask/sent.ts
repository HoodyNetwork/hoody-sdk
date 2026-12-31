// The messages a person sent in one chat, from its transcript (GET /sessions/{id}/transcript): the engine's own reading of it (historyFrom),
// so the agent's notes, its summaries and the results of tools are never taken for the person's words. A message another chat or a Bot
// delivered is not theirs either. The page the panel sent along with a message is left out: it is added anew when they send.
import { ownMessages } from '../kit/chat/before/own';
import { historyFrom } from './conv';

export interface SentMessage {
  text: string;
  /** The same words with the list of what their "@" name, for sending them again; absent without one. */
  sent?: string;
  /** Names of the pictures that went with it. */
  files: string[];
}

/** Oldest first. The agent keeps no time per message: the chat's own time is all there is. */
export function sentIn(transcript: unknown): SentMessage[] {
  const { users } = historyFrom(transcript, { liveTail: false, idOf: String, at: 0 });
  return users.flatMap((u) => {
    const files = (u.pics ?? []).map((p) => p.name).filter(Boolean);
    return ownMessages(u.text).map((m) => ({ ...m, files }));
  });
}
