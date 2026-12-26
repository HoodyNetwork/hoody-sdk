// The reader's checks on tiles and own data that the contract's walk cannot make (they compare two places of the
// document). Called by read.ts after the placements are checked. Proposal mode refuses at the fault; stored mode leaves
// the faulty tile out, with its placement, and records it (`why: 'tile'`), so one tile never costs the whole theme.
//   tile    a tile without a place, a placed tile without an entry in `tiles`, or one with nothing to show (a chart
//           without a series, a table without a column, links without a link, actions without a button, computers without a
//           row or a value)
//   source  a tile that names an `own` entry that is not there or has another shape; an `own` entry no tile names
//   field   a field name that is not one (tiles.ts isField)
//   enum    an `own` entry that nothing reads by itself (tiles.ts OWN_READ) with a time in `every`; a saved one gets "default"
//   link    a web address that is not one a theme may hold (tiles.ts webLink)
//   range   (proposal only) a meter left at "default" on a value without a full length of its own (NO_FULL_LENGTH)
//   text    (proposal only) money whose unit is not a currency's three letters
// An entry's example answer is read here too, against the tiles that stayed (example.ts, its own codes); a faulty one in a
// saved theme becomes "none" (`why: 'example'`) and costs no tile.
import { blockOf, type Catalogue } from './catalogue';
import { readExample, type Needs } from './example';
import { ACTIONS, isCurrency, isField, kindOf, NO_FULL_LENGTH, OWN_READ, webLink, type ActionId, type HubNumber, type OwnShape } from './tiles';
import { Refused, type Json, type Mode, type Skipped, type V3Code } from './walk';

type O = Record<string, Json>;
const isObj = (v: unknown): v is O => typeof v === 'object' && v !== null && !Array.isArray(v);
type Fault = { code: V3Code; path: string };

/** The keys under which a tile names a field of the script's answer, or of one row of it ("none" passes: no field). */
const FIELD_KEYS = ['field', 'name', 'small', 'state', 'link'];

/** Every fault inside one tile, the first in document order; `used` gathers the own entries it reads. */
function faultIn(tile: O, path: string, shapes: ReadonlyMap<string, string>, used: Set<string>): Fault | null {
  const kind = kindOf(tile)!;
  const body = tile[kind] as O;
  const base = `${path}/${kind}`;
  const own = (id: Json, want: OwnShape, at: string): Fault | null => {
    used.add(id as string);
    return shapes.get(id as string) === want ? null : { code: 'source', path: at };
  };
  if (kind === 'frame') return own(body.shows!, 'page', `${base}/shows`);
  // `rows` and `reads` are lists in `computers` alone; elsewhere they are one source.
  for (const key of ['series', 'columns', 'links', 'buttons', 'rows', 'reads']) if (Array.isArray(body[key]) && body[key].length === 0) return { code: 'tile', path: `${base}/${key}` };
  const visit = (v: Json, at: string): Fault | null => {
    if (Array.isArray(v)) {
      for (const [i, x] of v.entries()) {
        const f = visit(x, `${at}/${i}`);
        if (f) return f;
      }
      return null;
    }
    if (!isObj(v)) return null;
    if (typeof v.web === 'string') return webLink(v.web) === null ? { code: 'link', path: `${at}/web` } : null;
    if (typeof v.computer === 'string') return own(v.computer, 'computer', `${at}/computer`);
    if (typeof v.do === 'string') return own(v.on!, ACTIONS[v.do as ActionId], `${at}/on`);
    if (typeof v.from === 'string') {
      const f = own(v.from, 'values', `${at}/from`);
      if (f) return f;
    }
    // A column has a `field` too; `name` beside `from` is a field, a series' or a link's `name` is a text.
    for (const key of typeof v.from === 'string' ? FIELD_KEYS : ['field']) {
      const s = v[key];
      if (typeof s === 'string' && !isField(s)) return { code: 'field', path: `${at}/${key}` };
    }
    for (const [key, x] of Object.entries(v)) {
      const f = visit(x, `${at}/${key}`);
      if (f) return f;
    }
    return null;
  };
  return visit(body, base);
}

/** What the tile could only answer with a sentence in place of its value: a meter that names no full length for a value
 *  without one, and money without its currency (the balance has its own). Proposal mode refuses it, so whoever writes the
 *  document puts it right; a saved tile stays and says what is missing. */
function unclearIn(tile: O, path: string): Fault | null {
  const kind = kindOf(tile)!;
  const body = tile[kind] as O;
  const base = `${path}/${kind}`;
  const hub = isObj(body.reads) ? body.reads.hub : undefined;
  if (kind === 'meter' && body.most === 'default' && NO_FULL_LENGTH.includes(hub as HubNumber)) return { code: 'range', path: `${base}/most` };
  const noCurrency = (o: O): boolean => o.as === 'money' && !(o.unit === '' && hub === 'account.balance') && !isCurrency(o.unit as string);
  if (noCurrency(body)) return { code: 'text', path: `${base}/unit` };
  const i = Array.isArray(body.columns) ? (body.columns as O[]).findIndex(noCurrency) : -1;
  return i < 0 ? null : { code: 'text', path: `${base}/columns/${i}/unit` };
}

/** Every slot list the document writes out. */
function slotLists(doc: O): { list: O[]; path: string }[] {
  const out: { list: O[]; path: string }[] = [];
  const visit = (v: Json, path: string): void => {
    if (!isObj(v)) return;
    if (isObj(v.slots)) for (const [slot, list] of Object.entries(v.slots)) out.push({ list: list as O[], path: `${path}/slots/${slot}` });
    for (const [key, x] of Object.entries(v)) if (key !== 'slots') visit(x, `${path}/${key}`);
  };
  if (isObj(doc.layout)) visit(doc.layout.pages!, '/layout/pages');
  return out;
}

export function checkTiles(doc: O, cat: Catalogue, mode: Mode, skipped: Skipped[]): void {
  const tiles = doc.tiles as O[];
  const own = doc.own as O[];
  const shapes = new Map(own.map((o) => [o.id as string, o.shape as string]));
  const lists = slotLists(doc);
  const stop = (f: Fault, id: string, path: string): void => {
    if (mode === 'proposal') throw new Refused(f.code, f.path);
    skipped.push({ id, path, why: 'tile' });
  };
  const tileAt = (p: O): string | undefined => blockOf(cat, p.block as string)?.tile;

  const placed = new Set<string>();
  for (const { list } of lists) for (const p of list) placed.add(tileAt(p) ?? '');
  const used = new Set<string>();
  const keep = tiles.filter((t, i) => {
    const path = `/tiles/${i}`;
    const f = faultIn(t, path, shapes, used) ?? (mode === 'proposal' ? unclearIn(t, path) : null) ?? (placed.has(t.id as string) ? null : { code: 'tile' as const, path });
    if (f) stop(f, t.id as string, path);
    return !f;
  });
  const there = new Set(keep.map((t) => t.id as string));
  const leftOut = new Set(tiles.map((t) => t.id as string).filter((id) => !there.has(id)));
  const seen = new Set<string>();
  for (const { list, path } of lists) {
    const stay = list.filter((p, i) => {
      const tile = tileAt(p);
      if (tile === undefined) return true;
      if (there.has(tile) && !seen.has(tile)) {
        seen.add(tile);
        return true;
      }
      if (mode === 'proposal') throw new Refused(seen.has(tile) ? 'duplicate' : 'tile', `${path}/${i}/block`);
      // A tile left out above is recorded there already, its placement goes with it.
      if (!leftOut.has(tile)) skipped.push({ id: p.block as string, path: `${path}/${i}`, why: seen.has(tile) ? 'duplicate' : 'tile' });
      return false;
    });
    list.splice(0, list.length, ...stay);
  }
  doc.tiles = keep;
  // An entry nobody reads would ask the person to connect something the dashboard never shows. A saved one stays: it
  // only waits.
  own.forEach((o, i) => {
    if (o.every !== 'default' && !OWN_READ.includes(o.shape as OwnShape)) {
      if (mode === 'proposal') throw new Refused('enum', `/own/${i}/every`);
      o.every = 'default'; // nothing reads it, so nothing is lost: no record
    }
    if (mode === 'proposal' && !used.has(o.id as string)) throw new Refused('source', `/own/${i}`);
  });
  const needs = needsOf(keep);
  own.forEach((o, i) => {
    const path = `/own/${i}/example`;
    try {
      o.example = readExample(o.example!, o.shape as string, needs.get(o.id as string) ?? [], path);
    } catch (e) {
      if (!(e instanceof Refused) || mode === 'proposal') throw e;
      o.example = 'none';
      skipped.push({ id: o.id as string, path, why: 'example' });
    }
  });
}

/** What the tiles read of each own entry (example.ts Needs). A row's `link` is left out: an example holds no address. */
function needsOf(tiles: readonly O[]): Map<string, Needs[]> {
  const out = new Map<string, Needs[]>();
  const add = (id: Json | undefined, need: Needs): void => void out.set(id as string, [...(out.get(id as string) ?? []), need]);
  const visit = (v: Json): void => {
    if (Array.isArray(v)) v.forEach(visit);
    else if (!isObj(v)) return;
    else if (typeof v.from === 'string') add(v.from, { field: v.field as string, row: [v.name, v.small, v.state].filter((f): f is string => typeof f === 'string' && f !== 'none') });
    else if (typeof v.computer === 'string' && typeof v.reads === 'string') add(v.computer, { word: v.reads });
    else Object.values(v).forEach(visit);
  };
  for (const tile of tiles) {
    const kind = kindOf(tile)!;
    const body = tile[kind] as O;
    if (kind === 'table') add((body.rows as O).from, { field: (body.rows as O).field as string, row: (body.columns as O[]).map((c) => c.field as string) });
    else if (kind === 'computers') for (const r of body.rows as O[]) for (const word of body.reads as string[]) add(r.computer, { word });
    else visit(body);
  }
  return out;
}
