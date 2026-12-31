// The way back as plain data: which places a person has been at in this tab, and which of the browser's entries belong to
// each. A place is a page with one thing open on one computer in one realm. Sorting, tabs, filters and windows make new
// browser entries but stay the same place, so one step back is one jump and not one click.
import type { PixelSignName } from '@kit';

export type Sign = { kind: 'bot'; name: string } | { kind: 'agent' } | { kind: 'computer'; name: string; color?: string | undefined } | { kind: 'sign'; sign: PixelSignName };

/** Where the browser stands: its entry, and what the Hub shows there. */
export interface Spot {
  i: number;
  key: string;
  path: string;
  /** The address that opens it again, without windows and unfinished forms; '' for none. */
  to: string;
  /** What is open, by kind; only the kinds the address names. */
  open: Readonly<Record<string, string>>;
  realm: string;
  /** '' for all computers, null while the list is not known. */
  computer: string | null;
  name: string;
  sign: Sign;
  at: number;
  /** The open thing stands in place of its list, not beside it: then opening it is a jump. */
  whole?: boolean;
  /** The page shows every computer at once (listsAll). */
  lists?: boolean;
}

export interface Place extends Omit<Spot, 'i' | 'key'> {
  /** The person picked its computer while on it. */
  named?: boolean;
  /** The browser entries that are this place, first to last, and the one the person stood on last. */
  from: number;
  till: number;
  stood: number;
  scroll: Readonly<Record<string, number>>;
  gone?: boolean;
  /** The list as it was before entry `i` opened a thing from it: the page says `whole` only after that entry is kept. */
  was?: Pick<Spot, 'i' | 'to' | 'open' | 'name' | 'sign'>;
}

export interface Trail {
  list: readonly Place[];
  cur: number;
  /** The key of every entry known, so a step to one is told from a new entry that took its number. */
  keys: Readonly<Record<number, string>>;
}

const PLACES = 24;
export const SHOWN = 10;

/** What an address opens: `rest` is its path below the page's own (a chat). A pane of Files writes a link's `computer` and `select` as `a` and `asel`. */
export function openIn(search: Readonly<Record<string, string | undefined>>, rest = ''): Record<string, string> {
  const out: Record<string, string> = {};
  const thing = rest || search.sel, computer = search.computer ?? search.a, file = search.select ?? search.asel;
  if (thing) out.thing = thing;
  if (computer) out.computer = computer;
  if (file) out.file = file;
  return out;
}

/** The same page, and nothing in one that contradicts the other: opening a thing from its own list is no jump. */
export const sameOpen = (a: Pick<Spot, 'path' | 'open'>, b: Pick<Spot, 'path' | 'open'>): boolean =>
  a.path === b.path && Object.entries(a.open).every(([k, v]) => b.open[k] === undefined || b.open[k] === v);

export const hereAt = (t: Trail): number => t.list.findIndex((p) => p.from <= t.cur && t.cur <= p.till);

const placeOf = ({ i, key: _key, ...rest }: Spot): Place => ({ ...rest, from: i, till: i, stood: i, scroll: {} });
/** The place a new entry begins. `split`: made by the person's own pick, so a computer that is another one now was picked here. */
const begin = (last: Place | undefined, s: Spot, split: boolean): Place =>
  ({ ...placeOf(s), ...(split && last && last.computer !== null && s.computer !== null && last.computer !== s.computer ? { named: true } : {}) });

const LISTS_ALL: ReadonlySet<string> = new Set(['browsers', 'computers', 'bots', 'notes']);
/** Pages that show every computer at once while nothing is open in them. Notes opens its last note by itself, with nothing in
 *  the address: only its list of all notes shows every computer. */
export const listsAll = (page: string, search: Readonly<Record<string, string | undefined>>): boolean =>
  LISTS_ALL.has(page) && (page !== 'notes' || search.all === '1') && !search.sel;

/** The bar says "All computers" at this place: the chosen one stays chosen, but only one picked there is named. */
export const saysAll = (p: Pick<Place, 'lists' | 'named'>): boolean => p.lists === true && !p.named;
const put = (list: readonly Place[], at: number, p: Place) => list.map((x, n) => (n === at ? p : x));

/** While the way back still restores the realm and computer of a place, what the Hub shows is not yet the place's own. */
const seen = (p: Place, s: Spot, owed: boolean): Place => ({
  ...p, path: s.path, to: s.to, open: s.open, name: s.name, sign: s.sign, whole: s.open.thing !== undefined && (s.whole || p.whole || false), lists: s.lists === true,
  ...(owed ? {} : { realm: s.realm, computer: s.computer ?? p.computer }),
});

/** From a thing that stood in place of its list to the list: a jump as well. */
const toList = (p: Place, s: Spot): boolean => p.whole === true && p.path === s.path && s.open.thing === undefined;

const elsewhere = (p: Place, s: Spot): boolean => p.realm !== s.realm || (p.computer !== null && s.computer !== null && p.computer !== s.computer);

/** `split`: the person changed realm or computer on the page, which got an entry of its own for it. */
export function move(t: Trail | null, s: Spot, { owed = false, split = false } = {}): Trail {
  if (!t) return { list: [placeOf(s)], cur: s.i, keys: { [s.i]: s.key } };
  const known = t.keys[s.i] === s.key;
  if (known && s.i !== t.cur) {
    const cur = { ...t, cur: s.i };
    const at = hereAt(cur);
    return at < 0 ? move(null, s) : { ...cur, list: put(t.list, at, { ...t.list[at]!, stood: s.i, at: s.at }) };
  }
  if (s.i === t.cur) {
    const keys = known ? t.keys : { ...t.keys, [s.i]: s.key };
    const at = hereAt(t);
    const p = t.list[at];
    if (!p) return move(null, s);
    // The page says only now that what this entry opened took the place of the list: the list gets its own place back.
    if (s.whole && p.was?.i === s.i && p.from < s.i) {
      const { i, ...list } = p.was;
      return { ...t, keys, list: [...t.list.slice(0, at), { ...p, ...list, till: i - 1, stood: i - 1, whole: false, was: undefined }, { ...placeOf(s), till: p.till }, ...t.list.slice(at + 1)] };
    }
    const other = !sameOpen(p, s) || (split && elsewhere(p, s));
    // Another thing on a later entry of the place: that entry begins a place of its own.
    if (other && p.from < s.i) return { ...t, keys, list: [...t.list.slice(0, at), { ...p, till: s.i - 1, stood: s.i - 1 }, { ...begin(p, s, split), till: p.till }, ...t.list.slice(at + 1)] };
    return { ...t, keys, list: put(t.list, at, seen(p, s, owed)) };
  }
  // A new entry: what lay ahead of it is gone from the browser too.
  const list = t.list.filter((p) => p.from < s.i).map((p) => (p.till < s.i ? p : { ...p, till: s.i - 1, stood: Math.min(p.stood, s.i - 1) }));
  const keys: Record<number, string> = { [s.i]: s.key };
  const last = list[list.length - 1];
  const opens = last && last.open.thing === undefined && s.open.thing !== undefined;
  const was = opens ? { i: s.i, to: last.to, open: last.open, name: last.name, sign: last.sign } : last?.was;
  const next = last && sameOpen(last, s) && !toList(last, s) && !(opens && s.whole) && last.till === s.i - 1 && !(split && elsewhere(last, s)) ? [...list.slice(0, -1), { ...seen(last, s, owed), till: s.i, stood: s.i, ...(was ? { was } : {}) }] : [...list, begin(last, s, split)];
  const kept = next.slice(-PLACES);
  for (const [i, k] of Object.entries(t.keys)) if (Number(i) < s.i && Number(i) >= kept[0]!.from) keys[Number(i)] = k;
  return { list: kept, cur: s.i, keys };
}

/** The places before (nearest first) and after the one shown, without those that are gone. */
export function around(t: Trail | null): { here?: Place; back: readonly Place[]; ahead: readonly Place[] } {
  const at = t ? hereAt(t) : -1;
  if (!t || at < 0) return { back: [], ahead: [] };
  return { here: t.list[at]!, back: t.list.slice(0, at).filter((p) => !p.gone).reverse(), ahead: t.list.slice(at + 1).filter((p) => !p.gone) };
}

/** The place that an arrow back inside a page returns to: the nearest one before with the same address, realm and computer (a list of
 *  every computer is the same list whichever is chosen). `t`: the trail as it was before that press. */
export function leftAt(t: Trail | null, to: Pick<Place, 'to' | 'realm' | 'computer'>): Place | undefined {
  const { here, back } = around(t);
  return [...(here ? [here] : []), ...back].find((p) => p.to !== '' && p.to === to.to && p.realm === to.realm && (p.lists === true || p.computer === to.computer));
}

/** The place left last, before or after the one shown: going there twice leads back here. */
export function lastLeft(t: Trail | null): Place | undefined {
  const { here, back, ahead } = around(t);
  return here && [...back, ...ahead].reduce<Place | undefined>((last, p) => (!last || p.at > last.at ? p : last), undefined);
}

/** What this tab kept over a reload; null for anything else. */
export function parseTrail(raw: string | null, mark: string | null, i: number, key: string): Trail | null {
  if (!raw || !mark) return null;
  try {
    const v = JSON.parse(raw) as { mark?: unknown; trail?: Trail };
    const t = v.trail;
    return v.mark === mark && t && Array.isArray(t.list) && t.cur === i && t.keys[i] === key && hereAt(t) >= 0 ? t : null;
  } catch {
    return null;
  }
}
