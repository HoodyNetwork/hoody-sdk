// Typed string lookup. Every user-visible string is a key in the
// strings.en.json beside the code that shows it (its translations are the strings.<tag>.json files next to it); `t('key', vars)` is typed from that JSON,
// so an unknown key is a compile error.
//
//   {{name}} placeholders; plurals are `key_one` / `key_other`, picked by vars.count through
//   Intl.PluralRules and looked up as t('key', { count }).
import { Fragment, createElement, useMemo, type ReactElement, type ReactNode } from 'react';
import { byLocale, hubDir, pluralReadsInEnglish } from './lang';

export type StringTable = Readonly<Record<string, string>>;
export type StringVars = Readonly<Record<string, string | number>>;

type PluralBase<K extends string> = K extends `${infer B}_one`
  ? B
  : K extends `${infer B}_other`
    ? B
    : K extends `${infer B}_zero` | `${infer B}_two` | `${infer B}_few` | `${infer B}_many`
      ? B
      : K;

/** The keys `t` accepts for a table: every key, with plural suffixes folded into their base. */
export type StringKey<S extends StringTable> = PluralBase<keyof S & string>;

export type Translate<S extends StringTable> = (key: StringKey<S>, vars?: StringVars) => string;

// The table a component imports is already in the language in use (kit/lang.ts `localized`): English with every
// translated key over it, plus the plural forms that language needs (`key_few`, `key_many`).
const plural = byLocale((locale) => new Intl.PluralRules(locale));
const englishPlural = new Intl.PluralRules('en');

/** Replace {{name}} placeholders; an unknown placeholder stays visible so it is noticed. */
export function interpolate(text: string, vars?: StringVars): string {
  if (!vars) return text;
  return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (match, name: string) => {
    const value = vars[name];
    return value === undefined ? match : String(value);
  });
}

/** The template a key resolves to (the plural form when vars.count is a number) and whether its {{x}} slots are filled;
 *  an unknown key resolves to the key itself, unfilled. The one choice `lookup` and `lookupParts` share. */
function templateOf(table: StringTable, key: string, vars?: StringVars | PartVars): { text: string; fill: boolean } {
  const count = vars?.count;
  if (typeof count === 'number') {
    // A family the translation lacks reads in English: English decides its form (kit/lang.ts `localized`).
    const rules = pluralReadsInEnglish(table, key) ? englishPlural : plural();
    const form = table[`${key}_${rules.select(count)}`] ?? table[`${key}_other`];
    if (form !== undefined) return { text: form, fill: true };
  }
  const text = table[key];
  if (text === undefined) {
    // eslint-disable-next-line no-console -- dev-only hint; production shows the key
    if (import.meta.env.DEV) console.warn(`hub strings: missing key "${key}"`);
    return { text: key, fill: false };
  }
  return { text, fill: true };
}

const LRI = '\u2066';
const PDI = '\u2069';
// What an RTL sentence must keep in reading order: a web address with its scheme ("https://"), an email address or the
// start of one ("you+shop@…"), a count or a tag with its sign ("+1", "+github"), and a name that starts with a mark: a
// dotfile or extension (".env", ".iso"), a path ("/data/app", "~/x", "../up"), a flag or command ("--port", "/fork").
// Their neutral marks (+ @ : / . ~ - …) at the edge of the Latin run take the sentence's direction and draw backwards
// ("//:https", "…@you+shop", "1+", "env.", "data/app/", "port--") unless the run is isolated. A mark inside a Latin word
// ("e-mail", "file.env", "and/or") starts nothing, and such a run ends on a letter, digit, / or ~, so the sentence's
// full stop stays outside it.
const LATIN_RUN = /[A-Za-z][A-Za-z0-9+.-]*:\/\/(?:[^\s)»"'،؛]*[^\s)»"'،؛.,:!?])?|[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9._-]*[A-Za-z0-9…])|(?<![\w\u2066])\+[A-Za-z0-9][A-Za-z0-9._-]*(?![\w])|(?<![\w./~-])[./~-]{1,3}[A-Za-z](?:[\w./~=:?&%#-]*[\w/~])?/g;
// An isolate already in the text (a value that went through `t()` before it was filled into this sentence) is passed
// through whole, so a run is never isolated twice and nothing inside one is cut into a second run.
const RUN_OR_ISOLATE = new RegExp(`${LRI}[^${LRI}${PDI}]*${PDI}|${LATIN_RUN.source}`, 'g');
/** The text with each such run in a left-to-right isolate (U+2066 … U+2069): invisible, and the run reads in order inside
 *  a right-to-left sentence. The marks are for the eye: a copy, a draft and a prompt take them out again (`unisolateShown`, kit/bidiCopy.ts). */
export function isolateLatin(text: string): string {
  return text.replace(RUN_OR_ISOLATE, (run) => (run.startsWith(LRI) ? run : `${LRI}${run}${PDI}`));
}
// A page in an RTL language draws these runs isolated. Only the web boot installs a language (app/lang-start.ts): a terminal
// stays English and left-to-right, so it never takes this path, and every other language gets the text as it is.
const rtlWeb = (): boolean => hubDir() === 'rtl';

// The isolate `isolateLatin` makes: LRI, exactly one whole run, PDI. Only such an isolate is the Hub's own.
const SHOWN_ISOLATE = new RegExp(`${LRI}([^${LRI}${PDI}]*)${PDI}`, 'g');
const WHOLE_RUN = new RegExp(`^(?:${LATIN_RUN.source})$`);
/** The text without the isolates the page drew its Latin runs with, for a copy, a draft or a prompt built from shown
 *  text: only on a page in an RTL language (no other page makes them), and only an isolate that holds exactly one run
 *  `isolateLatin` would wrap. Every other directional mark is the text's own and stays. */
export function unisolateShown(text: string): string {
  if (!rtlWeb() || !text.includes(LRI)) return text;
  return text.replace(SHOWN_ISOLATE, (all, run: string) => (WHOLE_RUN.test(run) ? run : all));
}

/** Look a key up, choosing the plural form when vars.count is a number. */
export function lookup(table: StringTable, key: string, vars?: StringVars): string {
  const { text, fill } = templateOf(table, key, vars);
  const out = fill ? interpolate(text, vars) : text;
  return fill && rtlWeb() ? isolateLatin(out) : out;
}

/** A slot value that is an element (a link, a name in a link) goes in as it is; anything else is text, as `interpolate` makes it. */
export type PartVars = Readonly<Record<string, string | number | ReactElement>>;

/** Like `lookup`, with element values kept as elements: the same template choice and the same text for every other value
 *  (an unknown slot stays visible), returned as the pieces in order with adjacent text joined. */
export function lookupParts(table: StringTable, key: string, vars?: PartVars): Array<string | ReactElement> {
  const { text, fill } = templateOf(table, key, vars);
  if (!fill || !vars) return [text];
  const out: Array<string | ReactElement> = [];
  const put = (piece: string | ReactElement): void => {
    const last = out[out.length - 1];
    if (typeof piece === 'string' && typeof last === 'string') out[out.length - 1] = last + piece;
    else if (typeof piece !== 'string' || piece !== '') out.push(piece);
  };
  let at = 0;
  for (const m of text.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)) {
    put(text.slice(at, m.index));
    const value = vars[m[1] as string];
    put(value === undefined ? m[0] : typeof value === 'object' ? value : String(value));
    at = (m.index ?? 0) + m[0].length;
  }
  put(text.slice(at));
  return out;
}

/** Bind a translations table to its formatting function. */
export function makeT<S extends StringTable>(table: S): Translate<S> {
  return (key, vars) => lookup(table, key, vars);
}

/** `const t = useStrings(strings)` in a component; `strings` is the imported strings.en.json. */
export function useStrings<S extends StringTable>(table: S): Translate<S> {
  return useMemo(() => makeT(table), [table]);
}

/** `const tp = useStringParts(strings)`: `t` for a line that holds a link (a computer's name). It returns the same text as
 *  `t` when no value is an element, and otherwise a fragment of the line's pieces; never string-concatenate around a link. */
export function useStringParts<S extends StringTable>(table: S): (key: StringKey<S>, vars?: PartVars) => ReactNode {
  return useMemo(
    () => (key, vars) => {
      const parts = lookupParts(table, key, vars);
      return parts.every((p) => typeof p === 'string') ? parts.join('') : createElement(Fragment, null, ...parts);
    },
    [table],
  );
}
