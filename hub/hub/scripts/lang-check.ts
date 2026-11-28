// What a translated strings table must hold, for the gate (src/app/languages.conformance.test.ts) and
// scripts/lang-status.ts. A translation is data: same keys as its English file, same {{placeholders}}, plain text.
// The placeholders rule is exact parity with ONE written exception (slotsVerdict below): Arabic's `_zero`, `_one` and
// `_two` plural forms may leave `{{count}}` out, because the word says the number. Nothing else: no other language,
// form or slot, and a slot the English lacks is never added. scripts/lang-status.ts counts the accepted exceptions.
const PLURAL = /^(.*)_(zero|one|two|few|many|other)$/;
const SLOT = /\{\{\s*[\w.]+\s*\}\}/g;
const SINGLE = /(?<!\{)\{[A-Za-z_]\w*\}(?!\})/g;
const NUMBERED = /<\/?\d+\/?>/g;
const ANGLED = /<\/?[^\s<>\d][^<>]*>/g;
const ENTITY = /&(?:[a-z]+|#\d+|#x[0-9a-f]+);/gi;
// Characters no strings value holds: C0/C1 controls (a line feed is text), line and paragraph separators, and the
// bidi embedding, override and isolate controls (a right-to-left language needs none: the page sets the direction).
const CONTROL = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u2028\u2029\u202A-\u202E\u2066-\u2069\uFEFF]/;

export type Table = Readonly<Record<string, string>>;

/** The plural base of a key, when the English table has that base's `_other` form. */
export function pluralBase(en: Table, key: string): string | null {
  const m = PLURAL.exec(key);
  return m && en[`${m[1]}_other`] !== undefined ? (m[1] as string) : null;
}

/** The keys a translation of `en` into `tag` has: the English keys, each plural base in that language's own forms. */
export function expectedKeys(en: Table, tag: string): string[] {
  const forms = new Intl.PluralRules(tag).resolvedOptions().pluralCategories;
  const out = new Set<string>();
  for (const k of Object.keys(en)) {
    const base = pluralBase(en, k);
    if (base === null) out.add(k);
    else for (const f of forms) out.add(`${base}_${f}`);
  }
  return [...out];
}

const bag = (text: string, re: RegExp, tidy: (x: string) => string = (x) => x): string => (text.match(re) ?? []).map((x) => tidy(x.replace(/\s+/g, ''))).filter(Boolean).sort().join(' ');
// A web address as written: the scheme (in any case) and the ASCII characters an address is made of (a {{slot}} may be part of it),
// so text in another script that follows it without a space is not taken for a part. The punctuation a sentence puts
// after it is not the address.
const URL_TEXT = /https?:\/\/[A-Za-z0-9{[][A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%{}]*/gi;
const trimUrl = (x: string): string => {
  let out = x.replace(/[.,;:!?'*]+$/, '');
  while (out.endsWith(')') && out.split('(').length <= out.split(')').length - 1) out = out.slice(0, -1).replace(/[.,;:!?'*]+$/, '');
  return out;
};
const slotCounts = (text: string): Map<string, number> => {
  const out = new Map<string, number>();
  for (const slot of text.match(SLOT) ?? []) {
    const name = slot.replace(/\s+/g, '');
    out.set(name, (out.get(name) ?? 0) + 1);
  }
  return out;
};

/** How a translated value's {{slots}} stand against the English: the same, the named exception, or a problem. */
export type SlotVerdict = { ok: true; exception: null | 'count-in-the-word' } | { ok: false; problem: string };

/**
 * The {{slots}} rule. Exact parity: every slot of the English counterpart (the same key, or the family's `_other` for
 * a plural form English lacks) is there, as often as there, and none is added. ONE exception: in Arabic, the `_zero`,
 * `_one` and `_two` forms of a plural family may leave `{{count}}` out (its singular and dual say the number in the
 * word). Anything else is a problem: another language's `_one` keeps `{{count}}` where the English has it, no other
 * slot is left out, and a slot the English counterpart lacks or writes less often is never written.
 */
export function slotsVerdict(en: Table, key: string, value: string, tag: string): SlotVerdict {
  const source = englishOf(en, key) ?? '';
  const slots = bag(source, SLOT);
  const mine = bag(value, SLOT);
  if (slots === mine) return { ok: true, exception: null };
  const differ = { ok: false as const, problem: `placeholders differ from the English ([${slots}] against [${mine}])` };
  const m = PLURAL.exec(key);
  // English also writes a pair as `key` + `key_one`: that is a plural family too.
  const family = m ? (en[`${m[1]}_other`] ?? en[m[1] as string]) : undefined;
  if (!m || family === undefined) return differ;
  const wordSaysIt = tag.split('-')[0] === 'ar' && ['zero', 'one', 'two'].includes(m[2] as string);
  const theirs = slotCounts(source);
  const own = slotCounts(value);
  for (const name of new Set([...theirs.keys(), ...own.keys()])) {
    const has = own.get(name) ?? 0;
    const want = theirs.get(name) ?? 0;
    if (has === want) continue;
    if (has > want || name !== '{{count}}' || !wordSaysIt) return differ;
  }
  return { ok: true, exception: 'count-in-the-word' };
}

// An angle-bracket token a translation may not introduce: HTML. A hint such as "<your key>" is text, and may be
// translated; a token that is an element's name, a closing or self-closing tag, or one with an attribute is markup.
const HTML_NAMES = new Set(
  'a abbr address area article aside audio b base bdi bdo blockquote body br button canvas caption cite code col colgroup data datalist dd del details dfn dialog div dl dt em embed fieldset figcaption figure font footer form frame frameset h1 h2 h3 h4 h5 h6 head header hr html i iframe img input ins kbd label legend li link main map mark marquee math menu meta meter nav noscript object ol optgroup option output p param picture pre progress q rp rt ruby s samp script section select slot small source span strong style sub summary sup svg table tbody td template textarea tfoot th thead time title tr track u ul var video wbr'.split(' '),
);
const isMarkup = (token: string): boolean => {
  const inner = token.slice(1, -1).trim();
  return inner.startsWith('/') || inner.endsWith('/') || inner.startsWith('!') || inner.startsWith('?') || /[=]/.test(inner) || HTML_NAMES.has((inner.split(/\s/)[0] ?? '').toLowerCase());
};

/**
 * What is wrong with a translated value's angle-bracket text, or null. A token of the English with no space in it
 * (`<state>`, `<id>`) is a literal a person types or reads elsewhere: it stays as written, as often. A token with a
 * space (`<your key>`) is a hint, and may be translated: the translation has as many, and none of them is markup the
 * English token was not.
 */
function angledProblem(source: string, value: string): string | null {
  const theirs = source.match(ANGLED) ?? [];
  const mine = [...(value.match(ANGLED) ?? [])];
  const hints: string[] = [];
  for (const token of theirs) {
    if (/\s/.test(token.slice(1, -1).trim())) { hints.push(token); continue; }
    const at = mine.indexOf(token);
    if (at < 0) return `the angle-bracket text ${token} of the English is not there as written`;
    mine.splice(at, 1);
  }
  if (mine.length !== hints.length) return 'angle-bracket text the English does not have (strings are plain text)';
  const markup = mine.find((token) => isMarkup(token) && !hints.includes(token));
  return markup ? `${markup} is markup (strings are plain text)` : null;
}

/** The English a translated key is checked against: its own key, or its base's `_other` for a form English lacks. */
export function englishOf(en: Table, key: string): string | undefined {
  if (en[key] !== undefined) return en[key];
  const base = pluralBase(en, key);
  return base === null ? undefined : en[`${base}_other`];
}

/** Everything wrong with one translated table; an empty list is a pass. Missing keys are not wrong (missingKeys). */
export function tableProblems(en: Table, its: Readonly<Record<string, unknown>>, tag: string): string[] {
  const bad: string[] = [];
  const want = new Set(expectedKeys(en, tag));
  for (const [key, value] of Object.entries(its)) {
    if (!want.has(key)) {
      bad.push(`${key}: not a key of the English file`);
      continue;
    }
    if (typeof value !== 'string' || value.trim() === '') {
      bad.push(`${key}: not a text`);
      continue;
    }
    const source = englishOf(en, key) as string;
    const slots = slotsVerdict(en, key, value, tag);
    if (!slots.ok) bad.push(`${key}: ${slots.problem}`);
    // A few English values use {name} slots their code fills itself: those stay as written too.
    if (bag(source, SINGLE) !== bag(value, SINGLE)) bad.push(`${key}: {single} slots differ from the English`);
    if (bag(source, NUMBERED) !== bag(value, NUMBERED)) bad.push(`${key}: numbered tags differ from the English`);
    const angled = angledProblem(source, value);
    if (angled) bad.push(`${key}: ${angled}`);
    if (bag(source, URL_TEXT, trimUrl) !== bag(value, URL_TEXT, trimUrl)) bad.push(`${key}: a web address differs from the English ([${bag(source, URL_TEXT, trimUrl)}] against [${bag(value, URL_TEXT, trimUrl)}])`);
    if (bag(source, ENTITY) !== bag(value, ENTITY)) bad.push(`${key}: an HTML entity the English does not have`);
    if (CONTROL.test(value) && !CONTROL.test(source)) bad.push(`${key}: a control character`);
  }
  return bad;
}

/** The expected keys a translation lacks: each reads in English until it is translated. */
export const missingKeys = (en: Table, its: Readonly<Record<string, unknown>>, tag: string): string[] => expectedKeys(en, tag).filter((k) => !(k in its));
