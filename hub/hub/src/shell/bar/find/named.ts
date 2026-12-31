// Which computer the typed words name, when they ask for a place on one ("files on borealis"). A name that no listed computer has
// must not lead to the computer in use: a page opened without a computer in its address shows that one. Most words beside a place are
// no name ("csv files", "terminal frozen"), so a missing one is only claimed where the words leave little doubt.
import { stem, telling, within, words } from '../../search/match';

export interface Asked<C> {
  /** The listed computers whose whole name is typed. */
  named: readonly C[];
  /** The name typed for a computer that is not listed, as it was typed. */
  missing?: string;
  /** Listed computers one slip away from `missing`. */
  close: readonly C[];
}

/** What stands between a place and the computer it is on. The Hub's own language adds its word (`Known.on`). */
const ON = new Set(['on']);
/** The same, but as often between a place and something else ("list of programs", "files in trash"): a word the Hub knows is no name. */
const OF = new Set(['of', 'in', 'at']);

export interface Known {
  /** The word for "on" in the language the Hub is shown in. */
  on: ReadonlySet<string>;
  /** The words of the places a computer has: its terminal, its files. */
  places: ReadonlySet<string>;
  /** A listed computer, Bot, chat or file is called by the word or by one that starts with it, or it is a word for a computer. */
  thing: (w: string) => boolean;
  /** The same for a name of several parts, as `my-app` is, its words with a space between them. */
  called: (name: string) => boolean;
  /** Anything searched has the word, its help text too. */
  any: (w: string) => boolean;
  /** One page or setting speaks of all these words. */
  together: (list: readonly string[]) => boolean;
}

const strip = (w: string): string => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
/** Shaped as names are, and as "utf-8" is: web-3, devbox-w2-c1. */
const LIKE_A_NAME = /^(?=.*\p{L})(?=.*\p{N})[\p{L}\p{N}]+(?:[-_][\p{L}\p{N}]+)+$/u;

/** The computers whose whole name stands in the words, also with a space for its hyphen ("web 1"). A name inside a longer one
 *  ("web" in "web-2") gives way to it, and is not meant either where the longer one is not listed. */
function standing<C extends { name: string }>(typed: string, computers: readonly C[]): C[] {
  const text = typed.toLowerCase();
  const spaced = (x: string) => x.replace(/[-_]/g, ' ');
  const part = /[\p{L}\p{N}_-]/u;
  const spots = computers.flatMap((c) => {
    const name = c.name.trim().toLowerCase();
    const found: { c: C; from: number; to: number; same: boolean }[] = [];
    const all = spaced(text), own = spaced(name);
    for (let at = name ? all.indexOf(own) : -1; at >= 0; at = all.indexOf(own, at + 1)) {
      const to = at + name.length;
      if (!part.test(text[at - 1] ?? ' ') && !part.test(text[to] ?? ' ')) found.push({ c, from: at, to, same: text.slice(at, to) === name });
    }
    return found;
  });
  // The longer name wins, and among equally long ones the one typed letter by letter.
  const over = (y: (typeof spots)[number], x: (typeof spots)[number]) =>
    y.from <= x.from && y.to >= x.to && (y.to - y.from > x.to - x.from || (y.same && !x.same));
  return [...new Set(spots.filter((x) => !spots.some((y) => over(y, x))).map((x) => x.c))];
}

/** Undefined when no place of a computer is asked for. */
export function askedComputer<C extends { name: string }>(typed: string, computers: readonly C[], known: Known): Asked<C> | undefined {
  const placed = (w: string) => known.places.has(w) || known.places.has(stem(w));
  if (!words(typed).some(placed)) return undefined;
  const all = standing(typed, computers);
  // "web 2" beside a listed web and web-1 is a third one, not web.
  const numbered = all.flatMap((c) => {
    const name = c.name.trim().toLowerCase(), text = ` ${typed.toLowerCase()}`, at = text.indexOf(` ${name} `);
    const n = at < 0 ? undefined : /^ +(\d+)(?![\p{L}\p{N}_-])/u.exec(text.slice(at + 1 + name.length))?.[1];
    return n !== undefined && computers.some((x) => words(x.name).length === words(name).length + 1 && /[-_]\d+$/.test(x.name) && x.name.toLowerCase().startsWith(name)) ? [{ c, missing: `${c.name} ${n}` }] : [];
  });
  if (all.length === 1 && numbered[0]) return { named: [], missing: numbered[0].missing, close: [] };
  const named = all;
  const ofNames = new Set(named.flatMap((c) => words(c.name)));
  if (named.length > 0) return words(typed).some((w) => placed(w) && !ofNames.has(w)) ? { named, close: [] } : undefined;
  // The words as they stand, so that web-3 stays one name.
  const parts = typed.split(/\s+/).map(strip).filter(Boolean);
  const isPlace = (x: string) => words(x).every(placed);
  const says = (x: string) => telling([...words(x), '']).some(Boolean);
  const isAny = (x: string) => words(x).every(known.any);
  const isThing = (x: string) => { const own = words(x); return own.length > 1 ? known.called(own.join(' ')) : known.thing(own[0]!); };
  // "web-3" beside a listed web or web-1.
  const isSibling = (x: string) => computers.some((c) => words(c.name)[0] === words(x)[0]);
  const name = parts.find((x, i) => {
    if (isPlace(x) || !says(x) || isThing(x)) return false;
    const tie = words(parts[i - 1] ?? '').join(' ');
    const on = ON.has(tie) || known.on.has(tie);
    // Without "on" before it, "utf-8" and "gpt-5" are words like any other.
    if (LIKE_A_NAME.test(x) && (on || OF.has(tie) || isSibling(x)) && !known.together(words(x))) return true;
    // "terminal on quokka", with nothing after it that says more: not "files on both computers", "files on my laptop".
    if (i < 2 || !isPlace(parts[i - 2]!) || parts.slice(i + 1).some(says)) return false;
    return on ? !(isAny(x) && known.together(telling(words(typed)))) : OF.has(tie) && !isAny(x);
  });
  if (!name) return { named, close: [] };
  const own = words(name).join(' ');
  const near = (c: C) => own.length > 3 && within(own, words(c.name).join(' '), own.length < 8 ? 1 : 2);
  return { named, missing: name, close: computers.filter(near) };
}
