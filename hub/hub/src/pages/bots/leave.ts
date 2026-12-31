// Words written on another page (Home) for a Bot that is there. Its chat opens next and has them: it sends them by itself, once
// (firstWords.ts). While the Bot waits with a question a message would answer it, so they only stand in its box then, under what was
// written there, and the person sends them.
import { leaveWords } from './firstWords';
import { joinDraft } from './sayDrafts';

export interface LeaveFor {
  account: string | null | undefined;
  botKey: string;
  uid: string;
  /** It waits with a question or an approval. */
  asks: boolean;
  /** With the list of what they mention under them (mention/links withMentions). */
  words: string;
}

/** `sends`: its chat sends them. `stands`: they stand in its box. `before`: the message before is not known to have arrived, so
 *  nothing was taken. */
export function leaveForBot({ account, botKey, uid, asks, words }: LeaveFor): 'sends' | 'stands' | 'before' {
  if (asks) {
    joinDraft(account, botKey, uid, words.trim());
    return 'stands';
  }
  return leaveWords(botKey, words) ? 'sends' : 'before';
}
