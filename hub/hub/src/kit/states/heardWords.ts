// "Nothing waits", "All is well", "Nobody works": such a sentence stands only once everything it speaks about has answered.
// Until then its place is held, empty for the first moment, then "Catching up…". What could not be read is named instead: from a
// part that did not answer nobody can say that there is nothing.
import { useEffect, useState } from 'react';
import { namesOf } from '../data/ShutOut.pure';
import { byLocale } from '../lang';
import { useStrings } from '../strings';
import strings from './Heard.strings.en.json';

export interface Heard {
  /** Something has not answered yet. */
  readonly reading: boolean;
  /** The names of what could not be read, or was not asked. */
  readonly unread: readonly string[];
  /** Whether a payment is due could not be read. */
  readonly dueUnread?: boolean;
  /** Something else is not known, and it has no name here: then nothing is said at all. */
  readonly unsure?: boolean;
}

/** So long the place stays empty: most answers are there sooner, and no word comes and goes. */
export const WORDS_MS = 1_500;
/** More names than this are cut to the first three and a number. */
const NAMES = 4;

/** Everything has answered: "nothing" may be said. */
export const allHeard = (h: Heard): boolean => !h.reading && h.unread.length === 0 && !h.dueUnread && !h.unsure;

// No "and" before the last of the three: the number goes on after it. What stands between the first names of a longer list is the
// language's own comma, made on first use (a call here would run at load: kitpure.conformance.test.ts).
let listComma: (() => string) | undefined;
const comma = (): string => (listComma ??= byLocale((l) => new Intl.ListFormat(l, { type: 'conjunction' }).formatToParts(['a', 'b', 'c', 'd'])[1]?.value ?? ', '))();
export const fewNames = (all: readonly string[]): string => (all.length > NAMES ? `${all.slice(0, 3).map((n) => namesOf([n])).join(comma())} +${all.length - 3}` : namesOf(all));

/** What stands in place of the sentence; undefined where the sentence itself may stand. */
export function useHeardWords(heard: Heard): string | undefined {
  const t = useStrings(strings);
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!heard.reading) { setLate(false); return undefined; }
    const id = setTimeout(() => setLate(true), WORDS_MS);
    return () => clearTimeout(id);
  }, [heard.reading]);
  if (allHeard(heard)) return undefined;
  if (heard.reading) return late ? t('reading') : '';
  return [heard.unread.length > 0 ? t('missing', { names: fewNames(heard.unread) }) : '', heard.dueUnread ? t('due') : ''].filter(Boolean).join(' · ');
}
