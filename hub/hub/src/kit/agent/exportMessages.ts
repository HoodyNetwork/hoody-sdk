import english from './export/export.strings.en.json';
import { deliveries, replyBody } from './messageText';
import { senderWords } from './SentMessage.pure';
import { timerSaid } from './timerMessage';
import type { ExportDoc, Senders, Speaker } from './export';

type FailureWords = (code: string) => string;
let failureWords: FailureWords | undefined;

/** Ask supplies the same failure wording it shows in the conversation. */
export function provideExportFailure(resolve: FailureWords) {
  failureWords = resolve;
}

const speakers = { you: 'person', viaBot: 'person', bot: 'bot', chat: 'agent', system: 'system' } as const satisfies Record<string, Speaker>;

// Only the persisted transcript goes through this adapter. The composer and snapshot already know their authors.
export function storedSenders(bot?: string): Senders {
  return text => deliveries(text).map(part => {
    const { label, hint } = senderWords(part.sender, bot);
    const instant = new Date(part.at);
    return {
      who: speakers[part.sender], name: hint ? label + ' (' + hint + ')' : label,
      text: timerSaid(part.text, part.sender), at: Number.isFinite(instant.getTime()) ? instant.toISOString() : null,
    };
  });
}

// A closing marker may span text steps. Keep the steps and the failure code in JSON and put the
// same explanation in both formats. Never interpret user text or tool output as a failure.
export function explainReplies(doc: ExportDoc, words = english) {
  for (const message of doc.messages) {
    if (message.ids.role !== 'assistant' && message.ids.role !== 'bot') continue;
    const { text, code } = replyBody(message.text);
    if (text === message.text && !code) continue;
    const explanation = code && failureWords ? failureWords(code) : words.unfinished;
    message.text = [text, explanation].filter(Boolean).join('\n\n');
    let remaining = text.length;
    message.steps = message.steps.map(step => {
      if (step.kind !== 'text' || typeof step.text !== 'string') return step;
      const kept = step.text.slice(0, remaining);
      remaining -= kept.length;
      return { ...step, text: kept };
    });
    if (message.steps.length) message.steps.push({ kind: 'note', diagnostic: true, code, text: explanation });
    else if (code) message.ids = { ...message.ids, failure: code };
  }
  for (const child of doc.helpers) explainReplies(child, words);
}
