// Jump to's deep index, loaded on the palette's first open (never in boot): one import shared by every open, and a
// failed load is forgotten so the next open tries again. Until it answers, the palette lists pages and commands only.
// The index is made from the English tables; in another language each entry is read through that language here, by
// the strings file and key its text came from, so results show, and are found by, the words the page itself shows.
import { translated } from '@kit/lang';
import type { DeepEntry, DeepRef } from './types';

let loading: Promise<readonly DeepEntry[]> | undefined;

/** An entry in the language in use. A text the translation lacks stays English; the English label and words stay
 *  findable (a person may type the name they know from a guide). */
export function inLanguage(e: DeepEntry): DeepEntry {
  if (!e.refs) return e;
  const read = (r: DeepRef | undefined): string | undefined => (r ? translated(r[0], r[1]) : undefined);
  const label = read(e.refs.label);
  const under = read(e.refs.under);
  const more = (e.refs.words ?? []).map(read).filter((t): t is string => t !== undefined);
  if (label === undefined && under === undefined && more.length === 0) return e;
  const words = [e.words, ...(label !== undefined && label !== e.label ? [e.label] : []), ...more.map((t) => t.replace(/\{\{[^}]*\}\}/g, ' '))].filter(Boolean).join(' ');
  return { ...e, label: label ?? e.label, ...(e.under !== undefined ? { under: under ?? e.under } : {}), words };
}

/** Loads the page search index on demand. */
export function loadDeep(): Promise<readonly DeepEntry[]> {
  loading ??= import('virtual:hub-search-index').then(
    (m) => m.DEEP.map(inLanguage),
    (e: unknown) => {
      loading = undefined;
      throw e;
    },
  );
  return loading;
}
