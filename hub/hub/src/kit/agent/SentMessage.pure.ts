// SentMessage's pure part, shared by the web and the terminal.
import { parseAskMessage } from '../ask';

/** What Copy on a sent message writes: its words as it shows them (an action's request is its one line; what is folded under
 *  "Context sent" has a Copy of its own), then the names of its files, one to a line. */
export function sentCopy(text: string, files: readonly string[] = []): string {
  const m = parseAskMessage(text);
  return [m.title ?? m.text, ...files].filter(Boolean).join('\n');
}
