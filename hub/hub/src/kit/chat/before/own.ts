// A sent message as its writer wrote it: without the page that went along, without what another chat or a Bot delivered, and with the list
// of what its "@" name kept beside it, for sending it again. A page's own request (a title and its instructions) is nobody's words.
import { deliveries } from '../../agent/messageText';
import { askOwnWords, parseAskMessage } from '../../ask.pure';
import { mentionsPacked, mentionsUnpacked } from '../../mention/mention.pure';

export function ownMessages(raw: string): { text: string; /** Absent without anything mentioned. */ sent?: string }[] {
  const parts = deliveries(raw);
  const own = parts.length ? parts.filter((p) => p.sender === 'you').map((p) => p.text) : [raw];
  return own.flatMap((x) => {
    const m = parseAskMessage(x);
    if (m.title !== null) return [];
    const text = askOwnWords(m.context === null ? x : m.text).trim();
    const named = mentionsUnpacked(x).list;
    return text ? [{ text, ...(named.length > 0 ? { sent: mentionsPacked(text, named) } : {}) }] : [];
  });
}
