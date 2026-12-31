// A person's words to an agent in Browsers with what it has to know of them (brief.ts), as one first message. The agent takes 4,000
// characters in all: a long task leaves the ready commands out, never the rules.
import { agentStartText, askStartRoom, composerCount } from '@kit';
import type { Item } from '../logic';
import { briefOf } from './brief';

/** `at`: where the agent runs. Null: the words are too long to be sent at all. */
export function firstMessage(words: string, rows: readonly Item[], at: { id: string; name: string }, contextLabel: string): string | null {
  return agentStartText(words, briefOf(rows, at.id, at.name, askStartRoom({ contextLabel }) - composerCount(words.trim())), { contextLabel });
}
