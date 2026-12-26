// The list's search: which ready-made Bots fit what the person typed, best match first. A person may type a word or a
// whole sentence, in any of the Hub's twelve languages. Telling words ("invoice") show a Bot alone, weak ones ("letter")
// need a second one, small ones ("please") and words nobody knows are passed over. When no Bot has enough of them, nothing
// is found. Upper case, accents, endings and one wrong letter in a word of five letters or more do not matter.
import type { Kind, ReadyBot } from './catalogue';
import { WISH_WORDS, type WishLang } from './wish-words';

/** Words that say nothing about the job. They are passed over; while only they are typed, the whole list stays. One that is
 *  a Bot's word too counts as the Bot's word. */
const SMALL_WORDS: Readonly<Record<WishLang, string>> = {
  en: 'i a an me my we you to of for is it in on can do and if the tell want need please when every that this with from have would like know give help always should into what which where them your about will does bot',
  ar: 'أنا أريد أحتاج فضلك عندما أخبرني أرسل هذا هذه كل هل لي في من على إذا دائما',
  de: 'ich mir die der das ein ist es zu im am bitte möchte brauche soll kann mein meine meinen meiner wenn dass jeden jede jedes eine einen einer mich sag immer nicht',
  es: 'mi un una que el la los de en si quiero necesito puedes para cuando cada avísame dime esta este esto tengo favor siempre',
  fr: 'je moi mon une le les des qui est veux voudrais besoin pour quand chaque préviens avec cette dans tous toutes plaît',
  id: 'aku mau ini di saya ingin tolong kalau jika setiap untuk dari yang beri tahu beritahu semua bisa kita',
  it: 'il che lo di se io voglio vorrei bisogno quando ogni dimmi avvisami miei questo questa sono sempre tutti favore',
  ja: '教えて 知らせて 欲しい 私 自分 通知 ボット',
  ko: '알려 줘 주세요 싶어 필요 내 우리 매일 전에 때 봇',
  pt: 'eu um uma os no na quero preciso toda todo todos avise minha meus você pode',
  tr: 'bir bu ve her istiyorum lütfen bana benim için haber olunca zaman bunu',
  zh: '我 的 帮 给 告诉 通知 提醒 请 想 要 了 在 时候 每天 一个 这个 把 机器人 吗',
};

/** What a word of a Bot is worth: telling, in its name, weak, or only somewhere in its line or its kind's name. */
const TELLING = 1;
const NAME = 0.65;
const WEAK = 0.5;
const FAINT = 0.25;
/** So much of a sentence has to fit: a telling word, also with a wrong letter, or two weak ones. */
const ENOUGH = 0.7;
/** A Bot that fits less than this part of the best one is left out. */
const SHARE = 0.5;
/** From this length on, one wrong letter is forgiven. In shorter words it would find too much. */
const FORGIVING_FROM = 5;
/** From this length on, a word with a wrong letter shows a Bot also between words nobody knows. */
const SURE_FROM = 7;
/** Nobody types a longer wish; of a pasted text only the start is read, so a key never takes long. */
const MOST_CHARACTERS = 400;

/** Lower case without accents. Not the kit's foldText: this one has to join the Turkish i and ı and the forms of Arabic
 *  letters, and to keep the marks of Japanese kana, which make another word. */
const fold = (text: string): string =>
  text.normalize('NFKC').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u0640\u064b-\u065f\u0670]/g, '').normalize('NFC')
    .replace(/ı/g, 'i').replace(/ß/g, 'ss').replace(/œ/g, 'oe').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}ー]+/gu;
const isUnspaced = (word: string): boolean => /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}ー]/u.test(word);
const isArabic = (word: string): boolean => /^\p{Script=Arabic}/u.test(word);

/** The words of a text. Japanese, Chinese and Korean stay in one piece as they were written, apart from other letters. */
const wordsOf = (text: string): string[] => fold(text).replace(UNSPACED, ' $& ').split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);

/** Words as one line that can be looked for inside another one, only from word to word. */
const whole = (words: readonly string[]): string => ` ${words.join(' ')} `;

const SMALL: ReadonlySet<string> = new Set(Object.values(SMALL_WORDS).flatMap(wordsOf));

/** At most one letter changed, missing, too many, or swapped with its neighbour. */
export function oneLetterApart(a: string, b: string): boolean {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (long.length - short.length > 1) return false;
  let i = 0;
  while (i < short.length && short[i] === long[i]) i += 1;
  if (long.length > short.length) return short.slice(i) === long.slice(i + 1);
  return short.slice(i + 1) === long.slice(i + 1) || (short[i] === long[i + 1] && short[i + 1] === long[i] && short.slice(i + 2) === long.slice(i + 2));
}

interface Word {
  /** What it is worth for each Bot, in the order of the catalogue. */
  readonly worth: number[];
  /** 1: only one Bot has it. The more have it, the less it says about which one is meant. */
  rare: number;
}
interface Index {
  /** The kinds' names it was made with: they change with the language. */
  readonly names: string;
  readonly words: ReadonlyMap<string, Word>;
  readonly longest: number;
  /** The sentences people ask with, whole, and whose they are. */
  readonly sentences: readonly { readonly at: number; readonly text: string }[];
}
/** A word of the Bots that a typed word fits, and how well: 1 is the same word. */
type Hit = readonly [Word, number];

/** An Arabic word without its article, as the index holds it. */
const bare = (word: string): string => (isArabic(word) ? word.replace(/^(?:ال|لل)(?=..)/, '') : word);
/** What an Arabic word may be without the small words written onto its front ("and", "for", "the") or the letter of its
 *  person ("it stops"), and with its last ة, which turns into ت before "my" and "your". */
function formsOf(word: string): string[] {
  if (!isArabic(word)) return [word];
  const forms = [word, word.replace(/^[وف]?(?:[بك]?ال|لل)(?=...)/, ''), word.replace(/^[وفبكل](?=...)/, ''), word.replace(/^[يتن](?=....)/, '')];
  return [...forms, ...forms.map((form) => form.replace(/ت(?:ي|ك|ه|نا|ها|هم|كم)$/, 'ه'))];
}

function makeIndex(bots: readonly ReadyBot[], kindName: (kind: Kind) => string, names: string): Index {
  const words = new Map<string, Word>();
  bots.forEach((bot, at) => {
    const put = (word: string, worth: number, weaker = false): void => {
      const key = bare(word);
      const entry = words.get(key) ?? { worth: bots.map(() => 0), rare: 1 };
      words.set(key, entry);
      entry.worth[at] = weaker ? worth : Math.max(worth, entry.worth[at] ?? 0);
    };
    const say = (text: string, alone: number, among: number): void => {
      const said = wordsOf(text);
      const [only = ''] = said;
      if (said.length === 1) put(only, alone);
      else for (const w of said) if (!SMALL.has(w) && (w.length > 3 || isUnspaced(w))) put(w, among);
    };
    say(bot.line, FAINT, FAINT);
    say(kindName(bot.kind), FAINT, FAINT);
    for (const text of [...bot.tags, ...bot.askedAs]) say(text, TELLING, WEAK);
    say(bot.title, TELLING, NAME);
    const lists = Object.values(WISH_WORDS[bot.id] ?? {}).map((list) => list.split('|'));
    for (const [, weak = ''] of lists) for (const w of wordsOf(weak)) put(w, WEAK, true);
    for (const [telling = ''] of lists) for (const w of wordsOf(telling)) put(w, TELLING);
  });
  let longest = 1;
  for (const [text, word] of words) {
    const have = word.worth.filter((n) => n >= WEAK).length;
    word.rare = Math.log(1 + bots.length / Math.max(1, have)) / Math.log(1 + bots.length);
    longest = Math.max(longest, text.length);
  }
  const sentences = bots.flatMap((bot, at) => bot.askedAs.map((asked) => ({ at, text: whole(wordsOf(asked)) })).filter((s) => s.text.trim().includes(' ')));
  return { names, words, longest, sentences };
}

const made = new WeakMap<readonly ReadyBot[], Index>();

/** Made once for a catalogue and a language, not on every key. */
function indexOf(bots: readonly ReadyBot[], kindName: (kind: Kind) => string): Index {
  const names = [...new Set(bots.map((b) => b.kind))].map(kindName).join('\n');
  const had = made.get(bots);
  if (had?.names === names) return had;
  const index = makeIndex(bots, kindName, names);
  made.set(bots, index);
  return index;
}

/** The Bots' words that one typed word fits: the same one, or one it is the start of while it is still being typed; if
 *  there is none, one with another ending, one inside it, or one with a wrong letter. */
function hitsOf({ words }: Index, typed: string, unfinished: boolean): Hit[] {
  const hits: Hit[] = [];
  const forms = formsOf(typed);
  for (const form of forms) {
    const same = words.get(form);
    if (same) hits.push([same, 1]);
  }
  if (unfinished) for (const [text, word] of words) if (text.length > typed.length && text.startsWith(typed)) hits.push([word, typed.length / text.length]);
  if (hits.length > 0 || isUnspaced(typed)) return hits;
  // Another ending: up to six letters more, after a word of four letters up to three ("shop" is not in "shopping").
  const least = isArabic(typed) ? 3 : 4;
  for (const form of forms) {
    for (let cut = form.length - 1; cut >= least && form.length - cut <= (cut > 4 ? 6 : 3); cut -= 1) {
      const word = words.get(form.slice(0, cut));
      if (word) return [[word, form.length - cut > 3 ? 0.7 : 0.9]];
    }
  }
  if (typed.length < FORGIVING_FROM) return hits;
  // Words written together ("Vereinswebsite"): a Bot's word at the end or the start, not in the middle.
  for (let size = typed.length - 1; size >= FORGIVING_FROM; size -= 1) {
    const word = words.get(typed.slice(-size)) ?? words.get(typed.slice(0, size));
    if (word) return [[word, 0.7]];
  }
  // One letter off, a short word is often a real word of another language, and so is one that has an ending as well
  // ("Rechnugen" for "Rechnungen"): 0.6 is not enough alone in a sentence.
  const sure = typed.length >= SURE_FROM;
  const cuts = sure ? [typed.slice(0, -1), typed.slice(0, -2)] : [];
  for (const [text, word] of words) {
    if (text.length < FORGIVING_FROM) continue;
    if (oneLetterApart(typed, text)) hits.push([word, sure ? 0.7 : 0.6]);
    else if (cuts.some((cut) => oneLetterApart(cut, text))) hits.push([word, 0.6]);
  }
  return hits;
}

/** How much a typed word speaks for one Bot. A guess at a word that is not telling counts for little. */
const speaksFor = (at: number, hits: readonly Hit[], weigh: (word: Word) => number): number =>
  Math.max(...hits.map(([word, well]) => {
    const worth = word.worth[at] ?? 0;
    return (worth === TELLING ? well : worth * well * well) * weigh(word);
  }));

/** How much a sentence speaks for one Bot. Of the telling words only the strongest counts in full, the others as weak ones:
 *  "site web" is one thing said in two words, and "mon site web est en panne" is about the word that says what is wrong. */
function scoreFor(at: number, known: readonly Hit[][]): number {
  const telling: number[] = [];
  let rest = 0;
  for (const hits of known) {
    const says = speaksFor(at, hits, (word) => word.rare);
    if (hits.some(([word]) => word.worth[at] === TELLING)) telling.push(says);
    else rest += says;
  }
  const most = Math.max(0, ...telling);
  return rest + most + WEAK * (telling.reduce((a, b) => a + b, 0) - most);
}

/** What a sentence says, as far as the Bots' words go. */
interface Said {
  readonly known: Hit[][];
  /** The last word is only the start of a Bot's word so far: it may still become any other one. */
  open: boolean;
  /** Words that no Bot has. The short ones may be small words of any language. */
  unknown: number;
  short: number;
}

/** Inside a word of Hangul or Katakana no other word begins: "ドリンク" (drink) is no "リンク" (link). */
const goesOn = (before: string, next: string): boolean => /^(?:\p{Script=Hangul}{2}|[\p{Script=Katakana}ー]{2})$/u.test(before.slice(-1) + next);

/** Reads a run of signs written without spaces: always the longest word known from here on. */
function readRun(index: Index, run: string, unfinished: boolean, said: Said): void {
  let rest = '';
  let found = false;
  const leave = (last: boolean): void => {
    if (rest === '') return;
    const hits = last ? hitsOf(index, rest, true) : [];
    if (hits.length > 0) {
      said.known.push(hits);
      said.open = true;
    } else if (/^[\p{Script=Hiragana}ー]+$/u.test(rest)) {
      // Hiragana is mostly endings, but alone it may be a word.
      if (!found) said.short += 1;
    } else if (!found || !/^\p{Script=Hangul}+$/u.test(rest)) said.unknown += 1; // After a Korean word stand its particles.
    rest = '';
  };
  for (let at = 0; at < run.length; ) {
    let size = goesOn(rest, run[at] ?? '') ? 0 : Math.min(index.longest, run.length - at);
    while (size > 0 && !index.words.has(run.slice(at, at + size)) && !SMALL.has(run.slice(at, at + size))) size -= 1;
    if (size === 0) {
      rest += run[at] ?? '';
      at += 1;
      continue;
    }
    leave(false);
    const word = index.words.get(run.slice(at, at + size));
    if (word && !said.known.some((hits) => hits.some(([had]) => had === word))) said.known.push([[word, 1]]);
    found = true;
    at += size;
  }
  leave(unfinished);
}

function read(index: Index, typed: readonly string[], unfinished: boolean): Said {
  const said: Said = { known: [], open: false, unknown: 0, short: 0 };
  const last = typed.length - 1;
  typed.forEach((word, i) => {
    if (typed.indexOf(word) < i) return;
    const open = unfinished && i === last;
    if (isUnspaced(word)) return readRun(index, word, open, said);
    if (SMALL.has(word) && !index.words.has(word)) return;
    if (open && word.length === 1) return;
    const hits = hitsOf(index, word, open);
    if (hits.length > 0) {
      said.known.push(hits);
      said.open = open && word.length < 4 && !index.words.has(word);
    } else if (open && [...SMALL].some((small) => small.startsWith(word))) return;
    else if (word.length > 3) said.unknown += 1;
    else said.short += 1;
  });
  return said;
}

/** One letter says nothing yet: every Bot stays, those with a word that starts with it come first. */
function startingWith(bots: readonly ReadyBot[], { words }: Index, letter: string): readonly ReadyBot[] {
  const order = bots.map((bot, at) => {
    const inTitle = wordsOf(bot.title).some((w) => w.startsWith(letter));
    return { bot, n: inTitle ? 2 : [...words].some(([text, word]) => (word.worth[at] ?? 0) >= WEAK && text.startsWith(letter)) ? 1 : 0 };
  });
  return order.sort((a, b) => b.n - a.n).map((x) => x.bot);
}

export interface Answer {
  /** The Bots that fit, best first; those that fit equally well keep the order of the catalogue. */
  readonly fits: readonly ReadyBot[];
  /** Bots that have some word of it, too little to say that they fit, closest first. They belong before all the others: when
   *  nothing fits, the Bot that is meant is mostly the first of them. */
  readonly near: readonly ReadyBot[];
}

/** What the search says to `typed`. Nothing typed, or nothing but small words so far ("I want a"): all of them fit, in the
 *  order of the catalogue. */
export function searchBots(bots: readonly ReadyBot[], typed: string, kindName: (kind: Kind) => string): Answer {
  const text = typed.slice(0, MOST_CHARACTERS);
  const words = wordsOf(text);
  // Only signs typed ("??"): that is a search, and nothing fits it.
  if (words.length === 0) return { fits: typed.trim() === '' ? bots : [], near: [] };
  const index = indexOf(bots, kindName);
  const [first = ''] = words;
  if (words.length === 1 && first.length === 1) return { fits: startingWith(bots, index, first), near: [] };
  const { known, open, unknown, short } = read(index, words, /[\p{L}\p{N}\p{M}]$/u.test(text));
  const typedWhole = whole(words);
  const asked = new Set(index.sentences.filter((s) => typedWhole.includes(s.text)).map((s) => s.at));
  if (known.length === 0 && asked.size === 0) return { fits: unknown + short === 0 ? bots : [], near: [] };
  const needed = open && known.length > 1 ? known.length - 1 : known.length;
  const scored = bots.map((bot, at) => {
    const parts = known.map((hits) => speaksFor(at, hits, () => 1));
    const start = asked.has(at) ? TELLING : 0;
    // Enough of it fits, or all of it does: "letters" alone is a wish, "translate a letter" is another one.
    const enough = parts.reduce((a, b) => a + b, start) >= ENOUGH || (unknown === 0 && !parts.slice(0, needed).includes(0));
    return { bot, enough, score: start + scoreFor(at, known) };
  }).sort((a, b) => b.score - a.score);
  const best = Math.max(0, ...scored.filter((s) => s.enough).map((s) => s.score));
  const isFit = (s: (typeof scored)[number]): boolean => s.enough && s.score >= SHARE * best;
  return { fits: scored.filter(isFit).map((s) => s.bot), near: scored.filter((s) => !isFit(s) && s.score > 0).map((s) => s.bot) };
}

/** Only the Bots that fit. */
export const findBots = (bots: readonly ReadyBot[], typed: string, kindName: (kind: Kind) => string): readonly ReadyBot[] => searchBots(bots, typed, kindName).fits;
