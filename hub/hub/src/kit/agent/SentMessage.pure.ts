// SentMessage's pure part, shared by the web and the terminal.
import { parseAskMessage, splitAskMessages } from '../ask.pure';
import { mentionsSpoken, mentionsUnpacked } from '../mention/mention.pure';
import { makeT } from '../strings';
import type { Sender } from './messageText';
import { timerSaid } from './timerMessage';
import strings from './SentMessage.strings.en.json';

export function incoming(sender?: Sender): boolean {
  return sender === 'bot' || sender === 'chat' || sender === 'system';
}

export function senderWords(who: Sender | 'agent', name?: string) {
  const t = makeT(strings);
  const bot = name || t('sent.bot');
  const label = who === 'agent' ? name || t('sent.agent') : who === 'bot' ? bot
    : who === 'chat' ? t('sent.chat') : who === 'system' ? t('sent.system') : t('sent.you');
  return { label, hint: who === 'viaBot' ? t('sent.through', { bot }) : undefined };
}

/** What Copy on a sent message writes: its words as it shows them (an action's request is its one line; what is folded under
 *  "Context sent" has a Copy of its own), then the names of its files, one to a line. */
export function sentCopy(text: string, files: readonly string[] = [], sender?: Sender): string {
  const words = splitAskMessages(timerSaid(text, sender)).map((one) => {
    const m = parseAskMessage(one);
    const own = mentionsUnpacked(m.text);
    return m.title ?? own.words + own.rest;
  });
  return [words.join('\n\n'), ...files].filter(Boolean).join('\n');
}

/** A sent message in the list of a chat's requests: the same words, with what "@" mentions by its name alone. */
export function sentLine(text: string, files: readonly string[] = [], sender?: Sender): string {
  const words = splitAskMessages(timerSaid(text, sender)).map((one) => {
    const m = parseAskMessage(one);
    return m.title ?? mentionsSpoken(m.text);
  });
  return [words.join('\n\n'), ...files].filter(Boolean).join('\n');
}
