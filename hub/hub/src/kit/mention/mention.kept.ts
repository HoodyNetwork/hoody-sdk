// What each draft mentions, by the text that stands in it. Kept in memory only, as long as the page is open, and dropped with the sign-in. A
// pick adds one; a message that comes back to its box brings those it was sent with.
import { askOwnWords } from '../ask.pure';
import { mentionsBeside, mentionsIn, mentionsPacked, mentionsUnpacked, type Mention } from './mention.pure';

/** `realm`: the chat's as it was picked; absent on one that came back with its message. */
export type KeptMention = Mention & { realm?: string };
type Known = ReadonlyMap<string, KeptMention>;
const NONE: Known = new Map();
const byDraft = new Map<string, Known>();
const subs = new Set<() => void>();
let signedIn: string | null = null;

export const mentionsKept = {
  /** The words of a draft that moves into another box, with the list of what they mention: takenBack reads it there. */
  leaving: (draft: string, words: string): string => mentionsPacked(words, mentionsIn(words, mentionsKept.of(draft))),
  /** The same with sent messages behind the draft's words, each as a part of its own, as far as `max` characters hold them: a place with a
   *  limit must not refuse the draft for what stands behind it. */
  leavingWith: (draft: string, words: string, sent: readonly string[], max: number): string => {
    let all = words, known = mentionsKept.of(draft);
    for (const x of sent) {
      if (mentionsPacked(all, mentionsIn(all, known)).length + x.length + 2 > max) break;
      const back = mentionsBeside(askOwnWords(x), mentionsUnpacked(x).list, mentionsIn(all, known));
      all = all.trim() ? `${all}\n\n${back.words}` : back.words;
      known = new Map([...known, ...back.add]);
    }
    return mentionsPacked(all, mentionsIn(all, known));
  },
  /** Another sign-in starts with nothing. */
  signIn: (who: string): void => {
    if (signedIn !== who) byDraft.clear();
    signedIn = who;
  },
  of: (draft: string): Known => byDraft.get(draft) ?? NONE,
  add: (draft: string, items: readonly (readonly [string, KeptMention])[]): void => {
    if (items.length === 0) return;
    byDraft.set(draft, new Map([...mentionsKept.of(draft), ...items]));
    for (const f of [...subs]) f();
  },
  /** `sent` comes back to this draft, beside `standing` (its text now): the person's `words` of it, as they are to be written there. */
  takenBack: (draft: string, sent: string, words: string, standing: string): string => {
    const back = mentionsBeside(words, mentionsUnpacked(sent).list, mentionsIn(standing, mentionsKept.of(draft)));
    mentionsKept.add(draft, back.add);
    return back.words;
  },
  subscribe: (cb: () => void): (() => void) => { subs.add(cb); return () => { subs.delete(cb); }; },
};
