// New chat's message while it is not sent: kept in memory, so a look at another page, a computer switch or a sign-in
// on the way never costs the person their words. It goes when the chat it became opens, when it is emptied, and when the account
// goes. A reload of this tab finds the words again (core/words.ts), with what they mention; the files that stood beside them cannot
// be kept, and the box says so (filesKeep.ts).
import { capture, onBump, words as stored } from '@core';
import type { Starter } from '@kit';
import { mentionsKept } from '@kit/mention/mention.kept';
import { mentionsUnpacked } from '@kit/mention/mention.pure';
import { useState } from 'react';
import { filesHere, filesLost, onFiles } from './filesKeep';

/** A message without the list of what it mentions. Not mention/links' ownWords: this file is part of the Hub's start (putDraft, by
 *  ai/links), and those links bring the Files page with them. */
const ownWords = (sent: string): string => { const m = mentionsUnpacked(sent); return m.words + m.rest; };

/** The name of this box: of its mentions (NewChat's useMentionHost) and of its words over a reload. */
const DRAFT = 'new';

let kept = '';
/** Whose words these are, once what a reload left was looked for; null: not looked yet. */
let owner: string | null = null;
/** The message a start took, by its place (computer and realm): no draft for another computer. */
const started = new Map<string, string>();
onBump((reason) => {
  if (reason !== 'switch' && reason !== 'fallback') { kept = ''; owner = null; started.clear(); }
});

/** Once for each account: what a reload of this tab left. */
function look(): void {
  const { account } = capture();
  if (!account || owner === account) return;
  owner = account;
  const back = kept === '' ? stored.wordsKept(account, DRAFT) : null;
  if (!back) return;
  // The mentions belong to a sign-in: named first, or the box, naming it as it opens, would drop them.
  mentionsKept.signIn(account);
  kept = mentionsKept.takenBack(DRAFT, back.words, ownWords(back.words), '');
  if (back.files) filesLost();
  store();
}
const store = (): void => {
  if (owner !== null && owner === capture().account) stored.keepWords(owner, DRAFT, mentionsKept.leaving(DRAFT, kept), { files: filesHere() });
};
const keep = (text: string): void => { kept = text; store(); };
onFiles(store);
mentionsKept.subscribe(store);

/** Words written elsewhere for a new chat (Home, the start of AI & Bots): New chat shows them when it opens, under what stands there. What
 *  they mention may come with them as its list (mention/links withMentions): the box shows the words and knows the rest. */
export const putDraft = (words: string): void => {
  look();
  mentionsKept.signIn(capture().account ?? '');
  const own = mentionsKept.takenBack(DRAFT, words, ownWords(words), kept);
  keep(kept.trim() ? `${kept.trimEnd()}\n\n${own}` : own);
};

/** The chat of the message opened: what was written since stays. */
export const chatOpened = (place: string): void => { started.delete(place); };

/** The box at a place: what is written, else the message its start took, until its outcome is known (`idle`: no start is shown). */
export function useDraft(place: string, idle: boolean) {
  const [typed, setTyped] = useState(() => { look(); return kept; });
  const setDraft = (text: string) => {
    started.delete(place);
    keep(text);
    setTyped(text);
  };
  return {
    draft: typed || (idle ? '' : started.get(place) ?? ''),
    setDraft,
    /** A start took the message. How it ends is heard here, also while no New chat is open: once its chat opened, its words are done,
     *  and another page's start in this place never brings them back. */
    took: (text: string, starter: Starter) => {
      setDraft('');
      started.set(place, text);
      const off = starter.subscribe(() => {
        const { k } = starter.state().phase;
        if (k === 'waiting' || k === 'starting' || k === 'unknown') return;
        off();
        if (k === 'opened') started.delete(place);
      });
    },
    /** It was not sent, or it is not followed any more: it comes back, under what was written since. False: no start took anything here. */
    giveBack: (): boolean => {
      const back = started.get(place);
      if (back) setDraft(kept ? `${kept}\n\n${back}` : back);
      return !!back;
    },
  };
}
