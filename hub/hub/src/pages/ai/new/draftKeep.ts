// New chat's message while it is not sent: kept in memory (never stored), so a look at another page, a computer switch or a sign-in
// on the way never costs the person their words. It goes when the chat it became opens, when it is emptied, and when the account
// goes. A full reload of the Hub empties it, as it empties the panel's drafts (ask/drafts.ts).
import { onBump } from '@core';
import type { Starter } from '@kit';
import { useState } from 'react';

let kept = '';
/** The message a start took, by its place (computer and realm): no draft for another computer. */
const started = new Map<string, string>();
onBump((reason) => {
  if (reason !== 'switch' && reason !== 'fallback') { kept = ''; started.clear(); }
});

/** The chat of the message opened: what was written since stays. */
export const chatOpened = (place: string): void => { started.delete(place); };

/** The box at a place: what is written, else the message its start took, until its outcome is known (`idle`: no start is shown). */
export function useDraft(place: string, idle: boolean) {
  const [typed, setTyped] = useState(kept);
  const setDraft = (text: string) => {
    started.delete(place);
    kept = text;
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
