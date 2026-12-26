// The contract walker: checks a parsed value against a ContractNode and returns a value
// built fresh from known keys. Modes: proposal (an unknown id is refused, code `id` + path; a known block in a slot that
// does not take it, code `place`) and stored (both are skipped: the nearest list item or map entry is dropped, or a
// choice falls back to its "default"/"inherit" sentinel; each skip is recorded with its id and path).
import { themeText } from '../schema';
import type { TextRefusal } from '../json';
import type { ContractNode } from './contract';
import { isCodeLikeText } from './text';

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export type Mode = 'proposal' | 'stored';
export interface Skipped {
  id: string;
  path: string;
  /** id: unknown id; place: a known block where it may not sit; duplicate: a repeat; removed: a block, region or key a
   *  migration removed; account-reach: a stored tier that kept no way to the account (it falls back to "inherit", a tablet
   *  that would have no room then to FULL's); shell: a stored state patch that does not fit such a tier (to "inherit");
   *  required: a required block the document left out (put back at FULL's place); size: a size the block no longer
   *  takes (set to "default"); tile: a tile that cannot be drawn, or a place without its tile (left out; tilesRead.ts);
   *  example: an example answer that does not read (set to "none"; example.ts). */
  why: 'id' | 'place' | 'duplicate' | 'removed' | 'account-reach' | 'shell' | 'required' | 'size' | 'tile' | 'example';
}

/** Every refusal code of the v3 reader, closed. One meaning each (the designer words its own message per code from
 *  its strings files; no user text lives here):
 *    shape          a key missing or extra, or a value of the wrong kind (object, list, text, number)
 *    version        v is not 3, or cv names no catalogue version
 *    enum           a value outside its list (incl. a fixed value changed: the tier edges, phone-only modes)
 *    colour         a colour that is not lower-case #rrggbb
 *    range          a number outside its range or off its step
 *    text           a text empty where it may not be, too long, or not plain text
 *    count          a list with more items than allowed
 *    duplicate      one id twice in a list or an arrangement
 *    id             an id the catalogue does not know (or one a migration removed)
 *    place          a known block where it may not sit
 *    size           a block given a size it does not take, or an example answer that is too long or too deep
 *    shell          a shell grid with non-rectangular areas, tracks that do not match, or no `main`
 *    account-word   a ready-made document says "account" (only a person's own theme may follow the account)
 *    account-reach  a tier with no way to the account (no top bar account zone, no nav listing Account it can open)
 *    required       a required block (loading, error) left out of its screen; it may be moved or resized, never left out
 *    tile           a tile with no place or nothing to show, or a tile's place with no such tile
 *    source         a tile reading an `own` entry that is not there or has another shape, or an entry no tile reads
 *    field          a field name of own data that is not one (letters, digits, "_", "-", steps joined by dots), or a
 *                   field a tile reads that the entry's example has not
 *    link           a web address a theme may not hold (tiles.ts webLink: public host and path only)
 *    code:*         a text holding markup, a link scheme or loading CSS (text.ts isCodeLikeText)
 *    text:*         the json.ts refusal of the whole text (too big, too deep, not JSON, exponent, repeated or reserved
 *                   key, broken character, not text); text:too-big also when the canonical save is over the cap. */
export const V3_CODES = [
  'shape', 'version', 'enum', 'colour', 'range', 'text', 'count', 'duplicate', 'id', 'place', 'size', 'shell',
  'account-word', 'account-reach', 'required', 'tile', 'source', 'field', 'link',
  'code:markup', 'code:scheme', 'code:css',
  'text:not-text', 'text:too-big', 'text:lone-surrogate', 'text:too-deep', 'text:syntax', 'text:exponent', 'text:non-finite', 'text:duplicate-key', 'text:reserved-key',
] as const;
export type V3Code = (typeof V3_CODES)[number];
/** Every json.ts refusal has its text:* code (read.ts parse turns one into the other; tsc checks it there). */
export type TextCode = `text:${TextRefusal}` & V3Code;

export class Refused extends Error {
  constructor(
    readonly code: V3Code,
    readonly path: string,
  ) {
    super(`${code} at ${path || '/'}`);
  }
}
class Skip extends Error {
  constructor(readonly s: Skipped) {
    super(`skip ${s.id}`);
  }
}

export interface WalkCtx {
  mode: Mode;
  skipped: Skipped[];
  /** Every block id the catalogue knows (to tell `id` from `place`). */
  knownBlocks: ReadonlySet<string>;
}

const isObj = (v: unknown): v is Record<string, Json> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Every key test here is an own-key test: `in` and a plain lookup also see Object.prototype (`toString`,
 *  `constructor`, `hasOwnProperty`, `valueOf`), which a document could otherwise name as an extra key. */
const has = (o: object, key: string): boolean => Object.hasOwn(o, key);

/** A deep copy that shares nothing (structuredClone keeps shared subtrees shared; FULL shares arrays between tiers). */
export function copyJson<T extends Json>(v: T): T {
  if (Array.isArray(v)) return v.map((x) => copyJson(x)) as T;
  if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([key, x]) => [key, copyJson(x)])) as T;
  return v;
}
const sentinelOf = (n: ContractNode): string | null => {
  if (n.kind !== 'choice') return null;
  for (const o of n.options) if (o.kind === 'const' && (o.value === 'default' || o.value === 'inherit')) return o.value as string;
  return null;
};
const depth = (p: string) => p.split('/').length;

function unknownId(ctx: WalkCtx, id: string, path: string, place: boolean): never {
  const why = place ? 'place' : 'id';
  if (ctx.mode === 'proposal') throw new Refused(why, path);
  throw new Skip({ id, path, why });
}

export function walk(n: ContractNode, v: unknown, path: string, ctx: WalkCtx): Json {
  switch (n.kind) {
    // Whatever stands there, no object included: example.ts reads it, and a fault in a saved one costs that part alone.
    case 'json':
      return copyJson(v as Json);
    case 'const':
      if (v !== n.value) throw new Refused('enum', path);
      return n.value;
    case 'enum': {
      if ((n.values as readonly unknown[]).includes(v)) return v as Json;
      if (n.id && typeof v === 'string') unknownId(ctx, v, path, n.id === 'block' && ctx.knownBlocks.has(v));
      throw new Refused('enum', path);
    }
    case 'colour':
      if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/.test(v)) throw new Refused('colour', path);
      return v;
    case 'range': {
      if (typeof v !== 'number' || !Number.isFinite(v) || v < n.min || v > n.max) throw new Refused('range', path);
      const q = (v - n.min) / n.step;
      if (Math.abs(q - Math.round(q)) > 1e-9) throw new Refused('range', path);
      return v;
    }
    case 'text': {
      if (n.allowEmpty && v === '') return '';
      const s = themeText(v, n.max);
      if (s === null) throw new Refused('text', path);
      const c = isCodeLikeText(s);
      if (c) throw new Refused(`code:${c.code}`, path);
      return s;
    }
    case 'idlist': {
      if (!Array.isArray(v)) throw new Refused('shape', path);
      if (v.length > n.maxItems) throw new Refused('count', path);
      const out: string[] = [];
      v.forEach((x, i) => {
        const p = `${path}/${i}`;
        if (typeof x !== 'string') throw new Refused('enum', p);
        if (!n.values.includes(x)) {
          if (ctx.mode === 'proposal') throw new Refused('id', p);
          ctx.skipped.push({ id: x, path: p, why: 'id' });
          return;
        }
        if (out.includes(x)) {
          if (ctx.mode === 'proposal') throw new Refused('duplicate', p);
          ctx.skipped.push({ id: x, path: p, why: 'duplicate' });
          return;
        }
        out.push(x);
      });
      return out;
    }
    case 'list': {
      if (!Array.isArray(v)) throw new Refused('shape', path);
      if (v.length > n.maxItems) throw new Refused('count', path);
      const out: Json[] = [];
      const seen = new Set<string>();
      v.forEach((x, i) => {
        const p = `${path}/${i}`;
        let item: Json;
        try {
          item = walk(n.items, x, p, ctx);
        } catch (e) {
          if (e instanceof Skip) {
            ctx.skipped.push(e.s);
            return;
          }
          throw e;
        }
        if (n.unique) {
          const at = n.unique === '=' ? item : (item as Record<string, Json>)[n.unique]!;
          const key = JSON.stringify(at);
          if (seen.has(key)) {
            if (ctx.mode === 'proposal') throw new Refused('duplicate', p);
            ctx.skipped.push({ id: typeof at === 'string' ? at : key, path: p, why: 'duplicate' });
            return;
          }
          seen.add(key);
        }
        out.push(item);
      });
      return out;
    }
    case 'choice': {
      // An object value picks its branch by its keys (object branches differ in a required key: contract.ts `or`).
      // No exact match: the branch sharing the most keys reports the refusal.
      let options = n.options;
      if (isObj(v)) {
        const objs = n.options.filter((o): o is Extract<ContractNode, { kind: 'object' }> => o.kind === 'object');
        const keys = Object.keys(v);
        const exact = objs.filter((o) => Object.keys(o.keys).length === keys.length && keys.every((x) => has(o.keys, x)));
        const overlap = (o: Extract<ContractNode, { kind: 'object' }>) => keys.filter((x) => has(o.keys, x)).length;
        const near = [...objs].sort((a, b) => overlap(b) - overlap(a)).slice(0, 1);
        options = exact.length ? exact : near.length ? near : n.options;
      }
      let best: Refused | null = null;
      for (const o of options) {
        try {
          return walk(o, v, path, ctx);
        } catch (e) {
          if (e instanceof Skip) {
            const s = sentinelOf(n);
            if (s) {
              ctx.skipped.push(e.s);
              return s;
            }
            throw e;
          }
          if (!(e instanceof Refused)) throw e;
          // Keep the most specific refusal: the deepest path; a const miss never beats a structural one.
          if (!best || depth(e.path) > depth(best.path) || (best.code === 'enum' && depth(e.path) === depth(best.path) && o.kind !== 'const')) best = e;
        }
      }
      throw best ?? new Refused('shape', path);
    }
    case 'object': {
      if (!isObj(v)) throw new Refused('shape', path);
      for (const key of Object.keys(v)) if (!has(n.keys, key)) throw new Refused('shape', `${path}/${key}`);
      const out: Record<string, Json> = {};
      // A skip (an unknown id in stored mode drops this entry) waits until every other key is checked: a text beside
      // an unknown id is still refused for what it holds.
      let skip: Skip | null = null;
      const mark = ctx.skipped.length;
      for (const [key, child] of Object.entries(n.keys)) {
        if (!has(v, key)) throw new Refused('shape', `${path}/${key}`);
        try {
          out[key] = walk(child, v[key], `${path}/${key}`, ctx);
        } catch (e) {
          if (!(e instanceof Skip)) throw e;
          skip ??= e;
        }
      }
      if (skip) {
        ctx.skipped.length = mark; // skips inside the dropped entry are not the document's: the entry's own one is
        throw skip;
      }
      return out;
    }
    case 'map': {
      if (!isObj(v)) throw new Refused('shape', path);
      for (const key of Object.keys(v)) if (!n.keys.includes(key)) throw new Refused('shape', `${path}/${key}`);
      const out: Record<string, Json> = {};
      for (const key of n.keys) {
        if (has(v, key)) out[key] = walk(n.value, v[key], `${path}/${key}`, ctx);
        // A saved label from before a locale was added reads as one with that locale left empty. A proposal must
        // write every key.
        else if (ctx.mode === 'stored' && n.value.kind === 'text' && n.value.allowEmpty) out[key] = '';
        else throw new Refused('shape', `${path}/${key}`);
      }
      return out;
    }
  }
}

/** A Skip that escaped every list and choice: in stored mode the whole document is refused with `id`. */
export function walkRoot(n: ContractNode, v: unknown, ctx: WalkCtx): Json {
  try {
    return walk(n, v, '', ctx);
  } catch (e) {
    if (e instanceof Skip) throw new Refused(e.s.why === 'place' ? 'place' : 'id', e.s.path);
    throw e;
  }
}

/** Fill keys a newer contract has and the value lacks with the node's sentinel ("default", "inherit") or [] for a
 *  list; drop keys the current contract lacks (recorded). Used by migrate before the current-catalogue check. */
export function fillToContract(n: ContractNode, v: Json, path: string, dropped: Skipped[]): Json {
  if (n.kind === 'object' && isObj(v)) {
    const out: Record<string, Json> = {};
    for (const key of Object.keys(v)) if (!has(n.keys, key)) dropped.push({ id: key, path: `${path}/${key}`, why: 'removed' });
    for (const [key, child] of Object.entries(n.keys)) {
      if (has(v, key)) out[key] = fillToContract(child, v[key]!, `${path}/${key}`, dropped);
      else {
        const s = sentinelOf(child);
        out[key] = s ?? (child.kind === 'list' || child.kind === 'idlist' ? [] : (null as unknown as Json));
      }
    }
    return out;
  }
  if (n.kind === 'choice') {
    // Recurse into the object option whose keys overlap the value most.
    if (isObj(v)) {
      const objs = n.options.filter((o): o is Extract<ContractNode, { kind: 'object' }> => o.kind === 'object');
      const pick = objs.sort((a, b) => Object.keys(v).filter((x) => has(b.keys, x)).length - Object.keys(v).filter((x) => has(a.keys, x)).length)[0];
      if (pick) return fillToContract(pick, v, path, dropped);
    }
    return v;
  }
  if (n.kind === 'list' && Array.isArray(v)) return v.map((x, i) => fillToContract(n.items, x, `${path}/${i}`, dropped));
  // A map (a text per locale): a key the contract added since gets "" where the text may be empty, so a new locale
  // does not refuse every saved label; a key it dropped is dropped (recorded).
  if (n.kind === 'map' && isObj(v)) {
    const out: Record<string, Json> = {};
    for (const key of Object.keys(v)) if (!n.keys.includes(key)) dropped.push({ id: key, path: `${path}/${key}`, why: 'removed' });
    for (const key of n.keys) {
      if (has(v, key)) out[key] = fillToContract(n.value, v[key]!, `${path}/${key}`, dropped);
      else if (n.value.kind === 'text' && n.value.allowEmpty) out[key] = '';
      else out[key] = sentinelOf(n.value) ?? (null as unknown as Json);
    }
    return out;
  }
  return v;
}
