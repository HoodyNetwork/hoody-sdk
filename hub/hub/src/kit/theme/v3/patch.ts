// Changes to a theme document. "Make the sign-ups bigger, without the mail" must leave everything else byte for byte as it
// is. A model that writes the whole document again cannot promise that; a list of changes laid on the document the Hub
// holds can. The Hub and the `hoody` program use this one function, and both check the result with the reader.
//
// A change is one of:
//   {path, value}            set the value at the path (the value may be short: short.ts writes the rest in)
//   {path, remove: true}     leave the key out again (it goes back to what a left-out key means); a list item goes away;
//                            a tile goes with its place, and the own data no tile reads any more goes too
//   {path, insert, at?}      put an item into a list (at the end without `at`)
//   {place, at?, size?, slot?}  the tile or card wherever it stands: move it, resize it, or place it when it is nowhere
//   {place, remove: true}    take the tile's or card's place away
// Paths are written with dots or slashes. In a list a part may be an index, or an item's own id or block.
//
// A path that leads into a part the document leaves to the Hub ("default", "account", "inherit") writes that part out
// first, as the Full Hub draws it: the drawn result of the rest is the same.
import { completeDocument, fullWritten, isObj, plainTrack, USUAL } from './short';
import { copyJson, type Json } from './walk';

type O = Record<string, Json>;
export const CHANGES_MAX = 40;
const SENTINEL = new Set<unknown>(['default', 'account', 'inherit']);
const DASHBOARD = ['layout', 'pages', 'home', 'views', 'main', 'dashboard'];

export interface ChangeFault {
  /** "changes.<index>" and the part of it that is wrong. */
  path: string;
  problem: string;
}
export type Patched =
  | { ok: true; document: Json; changed: string[] }
  | { ok: false; faults: ChangeFault[] };

class Bad extends Error {}
const parts = (path: string): string[] => path.split(/[./]/).filter((p) => p !== '');
const has = (o: object, key: string): boolean => Object.hasOwn(o, key);
const forbidden = new Set(['__proto__', 'constructor', 'prototype']);

const itemIndex = (l: Json[], part: string): number =>
  /^\d{1,3}$/.test(part) ? (Number(part) < l.length ? Number(part) : -1) : l.findIndex((x) => isObj(x) && (x.id === part || x.block === part || x.block === `home.${part}`));

/** The parent of a path's last part inside `doc`, with every part left to the Hub on the way written out. */
function parentOf(doc: O, path: string[]): O | Json[] {
  let at: Json = doc;
  let full: Json | undefined = fullWritten();
  for (let i = 0; i < path.length - 1; i++) {
    const part = path[i]!;
    let next: Json | undefined;
    if (Array.isArray(at)) {
      const k = itemIndex(at, part);
      next = k < 0 ? undefined : at[k];
      full = undefined;
    } else if (isObj(at)) {
      next = has(at, part) ? at[part] : undefined;
      full = isObj(full) && has(full, part) ? full[part] : undefined;
      if (SENTINEL.has(next) && full !== undefined && typeof full === 'object') {
        next = copyJson(full);
        at[part] = next;
      }
    }
    if (next === undefined || next === null || typeof next !== 'object') throw new Bad(`there is nothing at ${path.slice(0, i + 1).join('.')}`);
    at = next;
  }
  return at as O | Json[];
}

const slotsOf = (doc: O): O => {
  const s = parentOf(doc, [...DASHBOARD, 'slots', '*']);
  if (Array.isArray(s)) throw new Bad('Home has no slots');
  return s;
};

/** The block a tile (`tile-2`) or a card named without its page stands at. */
const blockOfTile = (id: string): string => (id.startsWith('home.') ? id : `home.${id}`);

/** The own data entries the tiles read, or act on with a button (`on`). */
function ownRead(v: Json | undefined, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) v.forEach((x) => ownRead(x, out));
  else if (isObj(v))
    for (const [key, x] of Object.entries(v)) {
      if (typeof x === 'string' && (key === 'from' || key === 'computer' || key === 'shows' || key === 'on')) out.add(x);
      else ownRead(x, out);
    }
  return out;
}

/** Where a tile or card stands on Home. */
function spotOf(slots: O, block: string): { list: Json[]; i: number } | null {
  for (const l of Object.values(slots)) {
    if (!Array.isArray(l)) continue;
    const i = l.findIndex((x) => isObj(x) && x.block === block);
    if (i >= 0) return { list: l, i };
  }
  return null;
}

const position = (at: unknown, length: number): number => {
  if (at === undefined) return length;
  if (typeof at !== 'number' || !Number.isInteger(at) || at < 0) throw new Bad('"at" is a whole number from 0');
  return Math.min(at, length);
};

function onePlace(doc: O, c: O): void {
  const id = c.place;
  if (typeof id !== 'string') throw new Bad('"place" is the id of a tile or card');
  // A tile is named by its own id, a card may be named without its page.
  const slots = slotsOf(doc);
  if (id === USUAL) {
    if (c.remove === true || c.size !== undefined || c.slot !== undefined) throw new Bad('"usual" takes only "at": the usual cards come back there; take one away by its own name');
    const cards = slots.cards as Json[];
    cards.splice(position(c.at, cards.length), 0, USUAL);
    return;
  }
  const block = blockOfTile(id);
  const spot = spotOf(slots, block);
  if (c.remove === true) {
    if (!spot) throw new Bad(`${id} has no place`);
    spot.list.splice(spot.i, 1);
    return;
  }
  if (spot && c.at === undefined && c.size === undefined && c.slot === undefined) throw new Bad('say "at", "size", "slot" or "remove"');
  const slot = c.slot === undefined ? null : typeof c.slot === 'string' && Array.isArray(slots[c.slot]) ? (slots[c.slot] as Json[]) : undefined;
  if (slot === undefined) throw new Bad(`unknown slot; there are ${Object.keys(slots).join(', ')}`);
  const item: Json = spot ? spot.list[spot.i]! : { block, size: 'default', params: 'default' };
  if (c.size !== undefined) (item as O).size = c.size;
  const target = slot ?? spot?.list ?? (slots.cards as Json[]);
  if (spot && target === spot.list && c.at === undefined) return;
  if (spot) spot.list.splice(spot.i, 1);
  target.splice(position(c.at, target.length), 0, item);
}

/** A tile that is gone takes its place with it: the reader refuses a place without its tile. */
function tileGone(doc: O, tile: Json | undefined): void {
  if (!isObj(tile) || typeof tile.id !== 'string') return;
  const spot = spotOf(slotsOf(doc), blockOfTile(tile.id));
  if (spot) spot.list.splice(spot.i, 1);
}

/** Own data the tiles read before and none reads now goes too: the reader refuses it. Done after the last change, so a
 *  tile may be taken away first and its successor, which reads the same entry, put in after it. An entry that was new
 *  in these changes and is read by nothing stays, for the reader to name. */
function ownGone(before: O, doc: O): void {
  if (!Array.isArray(doc.own)) return;
  const was = ownRead(before.tiles);
  const still = ownRead(doc.tiles);
  doc.own = doc.own.filter((o) => !isObj(o) || typeof o.id !== 'string' || still.has(o.id) || !was.has(o.id));
}

function one(doc: O, c: O): void {
  if (has(c, 'place')) return onePlace(doc, c);
  if (typeof c.path !== 'string') throw new Bad('a change needs "path" or "place"');
  const path = parts(c.path);
  if (path.length === 0 || path.some((p) => forbidden.has(p))) throw new Bad('the path is empty or not allowed');
  const last = path[path.length - 1]!;
  if (has(c, 'insert')) {
    const holder = parentOf(doc, [...path, '*']);
    if (!Array.isArray(holder)) throw new Bad(`${c.path} is not a list`);
    holder.splice(position(c.at, holder.length), 0, copyJson(c.insert!));
    return;
  }
  const parent = parentOf(doc, path);
  if (c.remove === true) {
    if (Array.isArray(parent)) {
      const i = itemIndex(parent, last);
      if (i < 0) throw new Bad(`there is nothing at ${c.path}`);
      const [gone] = parent.splice(i, 1);
      if (path.length === 2 && path[0] === 'tiles') tileGone(doc, gone);
      return;
    }
    if (!has(parent, last)) throw new Bad(`there is nothing at ${c.path}`);
    delete parent[last];
    return;
  }
  if (!has(c, 'value')) throw new Bad('a change needs "value", "insert" or "remove"');
  const value = copyJson(c.value!);
  if (Array.isArray(parent)) {
    const i = itemIndex(parent, last);
    if (i < 0) throw new Bad(`there is nothing at ${c.path}`);
    parent[i] = value;
  } else parent[last] = value;
}

const brief = (v: Json | undefined): string => {
  if (v === undefined) return 'left out';
  if (Array.isArray(v)) {
    const names = v.map(plainTrack).map((x) => (isObj(x) ? (x.block ?? x.id) : x));
    if (names.every((x) => typeof x === 'string' || typeof x === 'number')) return `[${names.join(', ')}]`.slice(0, 300);
  }
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s.length > 120 ? `${s.slice(0, 117)}...` : s;
};

/** Every difference between two documents, one line per place: "<path>: <before> -> <after>". With `full` (the Full Hub
 *  written out), a part the first document left to the Hub and the second writes out is compared with what the Hub draws
 *  there, so the line names what really changed. */
export function differences(a: Json | undefined, b: Json | undefined, full?: Json, path = ''): string[] {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  const word = (v: Json | undefined): Json | undefined => (v === undefined ? v : plainTrack(v));
  if (word(a) !== a || word(b) !== b) return [`${path}: ${brief(word(a))} -> ${brief(word(b))}`];
  const from = SENTINEL.has(a) && isObj(b) && isObj(full) ? full : a;
  if (isObj(from) && isObj(b)) return [...new Set([...Object.keys(from), ...Object.keys(b)])].flatMap((key) => differences(from[key], b[key], isObj(full) ? full[key] : undefined, path ? `${path}.${key}` : key));
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) {
    const same = a.every((x, i) => { const y = b[i]!; return !isObj(x) || !isObj(y) || (x.block === y.block && x.id === y.id); });
    if (same && a.some(isObj)) return a.flatMap((x, i) => differences(x, b[i], undefined, `${path}.${(isObj(x) && (x.block ?? x.id)) || i}`));
  }
  return [`${path}: ${brief(a)} -> ${brief(b)}`];
}

/** Lays the changes on the document, in order, all or none. The document may be short. The reader has the last word. */
export function applyChanges(document: Json, changes: Json): Patched {
  if (!isObj(document)) return { ok: false, faults: [{ path: 'document', problem: 'is not a document' }] };
  if (!Array.isArray(changes) || changes.length === 0) return { ok: false, faults: [{ path: 'changes', problem: 'is a list with at least one change' }] };
  if (changes.length > CHANGES_MAX) return { ok: false, faults: [{ path: 'changes', problem: `holds more than ${CHANGES_MAX} changes` }] };
  const before = completeDocument(document);
  const doc = copyJson(before) as O;
  const faults: ChangeFault[] = [];
  changes.forEach((c, i) => {
    try {
      if (!isObj(c)) throw new Bad('is not an object');
      one(doc, c);
    } catch (e) {
      if (!(e instanceof Bad)) throw e;
      faults.push({ path: `changes.${i}`, problem: e.message });
    }
  });
  if (faults.length > 0) return { ok: false, faults };
  if (isObj(before)) ownGone(before, doc);
  const after = completeDocument(doc);
  return { ok: true, document: after, changed: differences(before, after, fullWritten()) };
}
