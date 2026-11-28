// One place Jump to can land that only a page's view draws (shell/search/index.gen.ts, made by hub/scripts/search-index-gen.ts).
export type DeepKind = 'section' | 'setting' | 'tab' | 'faq';

/** Where a text of the index is read from: its strings file (relative to src) and its key. */
export type DeepRef = readonly [file: string, key: string];

export interface DeepEntry {
  /** The page's id. */
  page: string;
  kind: DeepKind;
  label: string;
  /** Appended to the page's path: '?section=passcode', '?tab=storage', '#faq-lockScope', '/learn?section=kinds'. */
  to: string;
  /** The section a setting row sits in (its title). */
  under?: string;
  /** Folded search words from the row's help or the answer: matched, never shown. */
  words: string;
  /** Where `label`, `under` and the texts behind `words` come from: the palette reads them in the language in use
   *  (search/deep.ts). */
  refs?: { label: DeepRef; under?: DeepRef; words?: readonly DeepRef[] };
}
