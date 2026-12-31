// Jump to's matcher: every typed word must find a word of the entry, by its start (prefix), by a
// synonym, or with a typo. Text is folded first (accents and case off), so "Pässcode" finds "passcode". Ranking puts an
// exact label first, then a label that starts with the query, then label words (a keyword a little below), then the place a setting or answer is in,
// then the help and answer words; a page beats a section, a section a setting, a setting a tab, a tab a FAQ question.
// Entries are prepared once (prepare); a keystroke only scans their word lists.

import { abroad, ENGLISH_TOO, FILLER_ABROAD } from './abroad';
import { everyday } from './everyday';

/** NFKD, marks dropped, lowercase: the same fold as hub/scripts/search-index-gen.ts. */
export function fold(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase();
}

/** Splits a search phrase into terms for matching. "mira's files" are the files of mira. */
export function words(text: string): string[] {
  return fold(text)
    .replace(/(\p{L})['’]s(?!\p{L})/gu, '$1')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 0);
}

/** Words a person may type for the same thing. Each group is matched both ways. Keep it short: a wrong synonym floods. */
const GROUPS: readonly (readonly string[])[] = [
  ['passcode', 'pin', 'lock', 'unlock'],
  ['key', 'token', 'secret', 'credential'],
  ['password', 'passphrase'],
  ['signin', 'login', 'logon', 'signedin'],
  ['signout', 'logout', 'logoff'],
  ['computer', 'server', 'machine', 'vm', 'container'],
  ['delete', 'remove', 'erase', 'wipe'],
  ['bill', 'billing', 'invoice', 'payment', 'pay', 'wallet', 'funds', 'money'],
  ['twofa', '2fa', 'mfa', 'otp', 'authenticator'],
  ['notification', 'notifications', 'alert', 'alerts', 'notify'],
  ['ssh', 'shell', 'terminal'],
  ['ai', 'model', 'llm'],
  ['schedule', 'schedules', 'cron', 'timer'],
  ['faq', 'help', 'question'],
  ['session', 'sessions', 'device', 'devices'],
  ['email', 'mail'],
];

const SYN = new Map<string, readonly string[]>();
for (const g of GROUPS) for (const w of g) SYN.set(w, [...(SYN.get(w) ?? []), ...g.filter((x) => x !== w)]);

/** Two words that join to one the table knows ("sign in" → signin, "2 fa" stays two words). A query is scored both ways,
 *  and an entry holds its joined pairs beside its own words, so "sign in", "signin" and "login" all find Sign-in sessions. */
function joined(q: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < q.length; i++) {
    const pair = q[i]! + (q[i + 1] ?? '');
    if (i + 1 < q.length && SYN.has(pair)) {
      out.push(pair);
      i++;
    } else out.push(q[i]!);
  }
  return out;
}

/** Edit distance with one transposition counted as one, given up past `max` (null). */
export function within(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2]! + 1);
      row.push(v);
      if (v < best) best = v;
    }
    if (best > max) return false;
    prev2 = prev;
    prev = row;
  }
  return prev[b.length]! <= max;
}

/** How many typos a typed word may carry: none under 4 letters, one up to 7, two from 8. */
const typos = (w: string): number => (w.length < 4 ? 0 : w.length < 8 ? 1 : 2);

export type SearchKind = 'page' | 'command' | 'section' | 'setting' | 'tab' | 'faq';

/** Lower ranks first among equal matches. */
const KIND_RANK: Readonly<Record<SearchKind, number>> = { page: 0, command: 1, section: 2, setting: 3, tab: 4, faq: 5 };

export interface Searchable {
  kind: SearchKind;
  label: string;
  /** Words a match on counts almost like the label's (a page id, command keywords): 90 to the label's 100. */
  keywords?: string;
  /** A second name (a page's name in the menu): typed whole it counts like the label typed whole. */
  also?: string;
  /** The place the entry is in (its section's title): a match there counts less. */
  under?: string;
  /** Help and answer words: a match there counts least. */
  body?: string;
  /** Where it goes: a sentence lists one address once. */
  to?: string;
}

/** The words plus each adjacent pair that joins to a table word (Sign-in → sign, in, signin). */
function withJoined(list: readonly string[]): string[] {
  const out = [...list];
  for (let i = 0; i + 1 < list.length; i++) if (SYN.has(list[i]! + list[i + 1]!)) out.push(list[i]! + list[i + 1]!);
  return out;
}

export interface Prepared<T extends Searchable> {
  item: T;
  label: string;
  also: string;
  /** The label's own words; the keywords are kept apart (`keyWords`), so a keyword that repeats a label word never
   *  makes an entry look longer or closer than it is. */
  labelWords: readonly string[];
  keyWords: readonly string[];
  /** How many words the label has (at most 9): among equal matches the shorter name comes first. */
  labelCount: number;
  underWords: readonly string[];
  bodyWords: readonly string[];
  /** What a person says for the place without knowing its name (everyday.ts): a sentence reads them, a typed name does not. */
  everydayWords: readonly string[];
  /** The same in other languages (abroad.ts). */
  abroadWords: readonly string[];
}

/** Prepares the searchable text of a palette entry. */
export function prepare<T extends Searchable>(item: T): Prepared<T> {
  const own = words(item.label);
  const place = item.kind !== 'faq' && item.kind !== 'setting';
  return {
    item,
    label: own.join(' '),
    also: words(item.also ?? '').join(' '),
    labelWords: withJoined(own),
    keyWords: withJoined(words(item.keywords ?? '')),
    labelCount: Math.min(own.length, 9),
    underWords: withJoined(words(item.under ?? '')),
    bodyWords: withJoined(words(item.body ?? '')),
    everydayWords: place ? withJoined(words(everyday(item.to))) : [],
    abroadWords: place ? words(abroad(item.to)) : [],
  };
}

/** How well one typed word matches a list: 3 whole word, 2 start of a word, 1 a synonym or a typo, 0 not at all.
 *  `whole`: only a whole word or a synonym counts (a short word of a query that also joins, so "in" of "sign in" never
 *  matches "into" or "invite" on its own). */
function wordScore(q: string, list: readonly string[], whole = false): number {
  let best = 0;
  const syn = SYN.get(q) ?? [];
  const max = typos(q);
  for (const w of list) {
    if (w === q) return 3;
    if (w.startsWith(q)) {
      if (!whole) best = 2;
    }
    else if (best < 1 && (syn.some((x) => w === x || (x.length >= 3 && w.startsWith(x))) || (max > 0 && (within(q, w, max) || (w.length > q.length && within(q, w.slice(0, q.length), max)))))) best = 1;
  }
  return best;
}

/** The entry's score for the typed text, 0 when some typed word matches nothing. */
export function score(p: Prepared<Searchable>, query: string): number {
  const typed = words(query);
  const both = joined(typed);
  if (both.length === typed.length) return scoreWords(p, typed, false);
  return Math.max(scoreWords(p, typed, true), scoreWords(p, both, false));
}

function scoreWords(p: Prepared<Searchable>, q: readonly string[], strictShort: boolean): number {
  if (q.length === 0) return 0;
  const whole = q.join(' ');
  let total = 0;
  for (const w of q) {
    // A word of the label counts a little more than the same match on a keyword; the better of the two counts (a page's
    // own id typed whole, "mail", still beats its label's synonym "Email").
    const l = wordScore(w, p.labelWords, strictShort && w.length < 3);
    const k = wordScore(w, p.keyWords, strictShort && w.length < 3);
    if (l > 0 || k > 0) {
      total += Math.max(100 * l, 90 * k);
      continue;
    }
    const u = wordScore(w, p.underWords, strictShort && w.length < 3);
    if (u > 0) {
      total += 30 * u;
      continue;
    }
    const b = wordScore(w, p.bodyWords, strictShort && w.length < 3);
    if (b === 0) return 0;
    total += 10 * b;
  }
  if (p.label === whole || p.also === whole) total += 1000;
  // One and many are one name: "agents" is the start of "Agent roles" too. The product's own name alone picks out no row:
  // "Hoody SDK on GitHub" is not nearer to "hoody" than "What is Hoody?".
  else if (whole !== 'hoody' && p.label.startsWith(whole.length > 3 ? whole.replace(/([^s])s$/, '$1') : whole)) total += 500;
  // Then by kind, then fewer label words for the same match: the closer name ("Password" before "Ask for a password
  // reset"; the keywords are not counted). Never below 1: a match always counts (the least is 10 points, so 1000 here).
  return total * 100 - KIND_RANK[p.item.kind] * 10 - p.labelCount;
}

/** The entries that match, best first (equal scores keep their order), at most `limit`. */
export function search<T extends Searchable>(entries: readonly Prepared<T>[], query: string, limit = 50): T[] {
  const hits: Array<{ s: number; i: number; item: T }> = [];
  entries.forEach((p, i) => {
    const s = score(p, query);
    if (s > 0) hits.push({ s, i, item: p.item });
  });
  hits.sort((a, b) => b.s - a.s || a.i - b.i);
  // A sentence: what it speaks of comes first, only a name that starts with the very words stays before it.
  // So does a name of several words that no place has (a question about it is not the place).
  const typed = words(query);
  const several = (typed.length > 1 || UNSPACED.test(typed[0] ?? '')) && !hits.some((h) => h.item.kind !== 'faq');
  const spoken = isSentence(query) || several ? said(entries, query) : [];
  if (spoken.length === 0) return hits.slice(0, limit).map((h) => h.item);
  const whole = typed.join(' ');
  const named = hits.filter((h) => entries[h.i]!.label.startsWith(whole)).map((h) => h.item);
  // A question typed as it stands there, or most of it, is meant itself.
  const asked = hits.filter((h) => entries[h.i]!.label === whole || (typed.length > 3 && entries[h.i]!.label.startsWith(whole))).map((h) => h.item);
  if (several) return onePerAddress([...new Set([...asked, ...spoken, ...hits.map((h) => h.item)])]).slice(0, limit);
  return onePerAddress([...new Set([...named, ...spoken, ...hits.map((h) => h.item)])]).slice(0, limit);
}

/** The first entry of each address; one without an address stays. */
function onePerAddress<T extends Searchable>(list: readonly T[]): T[] {
  const seen = new Set<string>();
  return list.filter((x) => {
    if (!x.to) return true;
    if (seen.has(x.to)) return false;
    seen.add(x.to);
    return true;
  });
}

/** Words that only hold a sentence together. They say nothing about what is looked for, so a sentence is read without them. */
const FILLER = new Set(
  ('a an the and or but of to in on at for with by from as if so than then it its this that these those there here is are was were be been am ' +
    'i im ive id me my mine myself we us our you your he she they them their do does did done can could will would shall should may might must has have had having ' +
    'how what where when why who which whose not no dont cant doesnt isnt didnt wont want wants wanted need needs please like just some any something anything all much many own use using find search look show see out up off over about put get got let go doing right now today last week').split(' '),
);

/** Whether the text is said as a sentence, not typed as a name: it holds a filler word, or three words and more. */
export const isSentence = (query: string): boolean => {
  // "sign in" is one word written as two: a name.
  const all = joined(words(query.replace(/['’]/g, '')));
  return all.length > 2 || (all.length === 2 && all.some((w) => FILLER.has(w)));
};

/** The words that say something: without those that only hold a sentence together, in English or another language. If nothing
 *  is left, all of them. */
export function telling(list: readonly string[]): readonly string[] {
  const abroadToo = list.some((w) => FILLER_ABROAD.has(w) && !FILLER.has(w) && !ENGLISH_TOO.has(w));
  const left = list.filter((w) => !FILLER.has(w) && !(FILLER_ABROAD.has(w) && (abroadToo || !ENGLISH_TOO.has(w))));
  return left.length > 0 ? left : list;
}

/** Scripts that write words without a space between them, or with an article in front: a word is looked for inside. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Arabic}]/u;

/** Whether a said word is one of the words of another language: itself, with an ending more, or inside a run of signs. */
function nearAbroad(q: string, list: readonly string[]): number {
  const run = UNSPACED.test(q);
  return list.some((w) => w === q || (run ? w.length > (/\p{Script=Arabic}|\p{Script=Hangul}/u.test(w) ? 2 : 1) && q.includes(w) : w.length > 4 && q.startsWith(w))) ? 1 : 0;
}

/** The word without its ending: invoices → invoice, uploaded → upload, running → run. */
export function stem(w: string): string {
  const s = w.length > 5 ? w.replace(/(?:ing|ed)$/, '') : w;
  if (s !== w) return s.length < 3 ? w : s.replace(/([^aeiouls])\1$/, '$1').replace(/e$/, '');
  return (w.length > 3 ? w.replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : w).replace(/(..)e$/, '$1');
}

/** How well a said word meets a list: 1 the word itself, less for its start, another word for the same, or (`typo`) a slip. */
function near(q: string, list: readonly string[], typo: boolean): number {
  const own = stem(q);
  let best = 0;
  for (const w of list) {
    if (w === q || stem(w) === own) return 1;
    if (q.length > 3 && w.startsWith(q)) best = Math.max(best, 0.8);
  }
  if (best > 0) return best;
  const syn = SYN.get(q) ?? SYN.get(own) ?? [];
  if (syn.length > 0 && list.some((w) => syn.includes(w) || syn.includes(stem(w)))) return 0.6;
  return typo && wordScore(q, list, true) > 0 ? 0.6 : 0;
}

/** What part of a sentence's weight an entry must meet when only its place or its help text speaks of it. */
const ENOUGH = 0.5;
/** The same for a page that what is on it speaks for. */
const ENOUGH_PAGE = 0.3;
/** Shown at all: this part of what the best entry reaches. */
const BESIDE_BEST = 0.45;

/** The page an address is on. */
const pageOf = (to: string | undefined): string => (to ?? '').split(/[?#]/)[0]!;

/** The entries a sentence speaks of. A word few entries have counts more than a common one; a word no entry has cannot say
 *  where to go, so it never empties the list. A page also gains from what is on it: the page whose settings and questions speak
 *  of a word most is a good answer for it, though its own name does not have it. A place comes before a question. */
function said<T extends Searchable>(entries: readonly Prepared<T>[], query: string): T[] {
  const all0 = joined(words(query.replace(/['’](?!s(?!\p{L}))/gu, '')));
  const left = telling(all0);
  // Nothing but filler says nothing.
  const q = left === all0 && all0.every((w) => FILLER.has(w) || FILLER_ABROAD.has(w)) ? [] : [...new Set(left.filter((w) => !/^\d+$/.test(w)))];
  if (q.length === 0) return [];
  const reach = (w: string, typo: boolean) => {
    const name = entries.map((p) => Math.max(near(w, p.labelWords, typo), 0.95 * near(w, p.keyWords, typo), 0.92 * near(w, p.everydayWords, typo), 0.92 * nearAbroad(w, p.abroadWords)));
    return { name, any: entries.map((p, i) => Math.max(name[i]!, 0.6 * near(w, p.underWords, typo), 0.5 * near(w, p.bodyWords, typo))) };
  };
  // A slip is only looked for when no entry has the word as it stands. Where most words are unknown it is another language, not
  // slips: what they happen to look like is no place to go.
  const plain = q.map((w) => reach(w, false));
  const met0 = plain.map((e) => e.any.some((x) => x > 0));
  const slips = q.length < 3 || met0.filter(Boolean).length * 2 >= q.length;
  const each = q.map((w, k) => (met0[k] || !slips ? plain[k]! : reach(w, true)));
  const named = each.map((e) => e.name);
  const met = each.map((e) => e.any);
  // By pages, not by entries: a page with thirty entries on domains does not make the word a common one.
  const pages = new Set(entries.map((p) => pageOf(p.item.to))).size;
  const pagesWith = (m: readonly number[]) => new Set(entries.flatMap((p, i) => (m[i]! > 0 ? [pageOf(p.item.to)] : []))).size;
  // How many pages name it; help texts mention many things in passing, so they count only for a word no name has.
  const count = met.map((m, k) => pagesWith(named[k]!) || pagesWith(m));
  // What several commands begin with (Open …, Change …, Connect …) says what to do, not with what: it counts
  // a third.
  const verb = (w: string) => entries.filter((p) => p.item.kind === 'command' && p.labelWords.length > 1 && stem(p.labelWords[0]!) === stem(w)).length > 1;
  const rare = count.map((n, k) => Math.log(1 + pages / (1 + n)) * (verb(q[k]!) ? 0.33 : 1));
  const known = rare.reduce((a, r, k) => a + (count[k]! > 0 ? r : 0), 0);
  if (known === 0) return [];
  const all = rare.reduce((a, r) => a + r, 0);
  // A question that stands on one of a page's tabs (/notifications/learn) speaks for the page.
  const tabs = new Set(entries.filter((p) => p.item.kind === 'tab').map((p) => pageOf(p.item.to)));
  const paths = new Set(entries.filter((p) => p.item.kind === 'page').map((p) => pageOf(p.item.to)));
  const homes = entries.map((p) => {
    const at = pageOf(p.item.to);
    const above = at.replace(/\/[^/]*$/, '');
    return p.item.kind === 'faq' && tabs.has(at) && !paths.has(at) && paths.has(above) ? above : at;
  });
  const onPage = met.map((m) => {
    const sum = new Map<string, number>();
    entries.forEach((_, i) => { if (m[i]! > 0) sum.set(homes[i]!, (sum.get(homes[i]!) ?? 0) + m[i]!); });
    const most = Math.max(1, ...sum.values());
    return new Map([...sum].map(([at, n]) => [at, n / most]));
  });
  const hits: Array<{ s: number; i: number; item: T }> = [];
  entries.forEach((p, i) => {
    const page = p.item.kind === 'page';
    let sum = 0;
    let name = 0;
    q.forEach((_, k) => {
      const own = met[k]![i]!;
      sum += rare[k]! * (page ? Math.max(own, 0.7 * (onPage[k]!.get(pageOf(p.item.to)) ?? 0)) : own);
      name = Math.max(name, named[k]![i]!);
    });
    if (sum === 0 || (name < 0.9 && sum / all < (page ? ENOUGH_PAGE : ENOUGH))) return;
    hits.push({ s: sum / known - (p.item.kind === 'faq' ? 0.2 : KIND_RANK[p.item.kind] * 0.01) - p.labelCount * 0.002, i, item: p.item });
  });
  hits.sort((a, b) => b.s - a.s || a.i - b.i);
  const shown = hits.filter((h) => h.s >= BESIDE_BEST * hits[0]!.s);
  // Enter opens the first row: a place, when one fits.
  const place = shown.findIndex((h) => h.item.kind !== 'faq');
  if (place > 0) shown.unshift(...shown.splice(place, 1));
  return shown.map((h) => h.item);
}
