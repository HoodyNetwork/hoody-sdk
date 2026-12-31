// Names unsaved changes to the questions that no navigation leads through: a realm switch builds the page anew, a sign-out
// ends it, and `q` leaves the terminal's Hub. Those ask core's switch guards what would be lost. The kit's own "Discard
// changes?" guards (LeaveGuard, a dirty Drawer or Dialog) register here, all of them as one sentence.
import { createContext, useCallback, useContext, useEffect, useRef } from 'react';
import { leaveCount, registerSwitchGuard, switchLosses } from '@core';
import { useStrings } from '../strings';
import strings from './strings.en.json';

/** A place with unsaved changes. `kept`: its page saved the words for the switch that comes now (useWordsKept). */
interface Holder { kept: boolean }
/** Who holds unsaved changes now, with the sentence in the language it was drawn in. */
const holders = new Map<Holder, string>();
let stop: (() => void) | null = null;

function hold(me: Holder, sentence: string): () => void {
  holders.set(me, sentence);
  stop ??= registerSwitchGuard(() => [...holders].filter(([who]) => !who.kept).at(-1)?.[1] ?? null);
  return () => {
    holders.delete(me);
    if (holders.size > 0) return;
    stop?.();
    stop = null;
  };
}

/** A page inside another page (a tile of the Board) tells the one around it while it holds unsaved changes: called when they
 *  begin, its answer when they end. */
export const UnsavedIn = createContext<(() => () => void) | null>(null);

/** How long kept words go unnamed: the switch takes the page away at once, and a page still there after it was not switched. */
const KEPT_MS = 3_000;

/** While `active`, a realm switch, a sign-out and leaving the terminal ask first. The answer is for the parts of a form
 *  (WordsKept): called right before a switch that brings the words back, it names no loss for that one switch.
 *  `names` false: something else names the loss to those. `tells` false: the words outlive the page, so a page around it that
 *  takes it away loses nothing. */
export function useUnsavedLoss(active: boolean, { names = true, tells = true }: { names?: boolean; tells?: boolean } = {}): () => void {
  const sentence = useStrings(strings)('unsavedLoss');
  const me = useRef<Holder>({ kept: false });
  const over = useRef<ReturnType<typeof setTimeout>>(undefined);
  const tell = useContext(UnsavedIn);
  useEffect(() => (active && names ? hold(me.current, sentence) : undefined), [active, names, sentence]);
  useEffect(() => (active && tells && tell ? tell() : undefined), [active, tells, tell]);
  useEffect(() => () => clearTimeout(over.current), []);
  return useCallback(() => {
    clearTimeout(over.current);
    me.current.kept = true;
    // Something else asks before this switch (running work, another form): the page then stays drawn behind the question, and
    // the switch closes the form with what was saved for it. The words do go, so they are named.
    if (leaveCount() > 0 || switchLosses().length > 0) me.current.kept = false;
    else over.current = setTimeout(() => { me.current.kept = false; }, KEPT_MS);
  }, []);
}

/** A drawer gives its body the answer of useUnsavedLoss. */
export const WordsKept = createContext<() => void>(() => undefined);

/** For a button inside a drawer that saves the typed words, starts a realm switch and opens the drawer again with them ("Show
 *  all realms" in a new email address): call it after the words are saved, before the switch. Outside a drawer it does nothing. */
export function useWordsKept(): () => void {
  return useContext(WordsKept);
}
