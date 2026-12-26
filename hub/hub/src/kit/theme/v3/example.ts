// The example an own data entry may carry (tiles.ts OwnEntry.example): a small answer its tiles show, marked as an example
// by the Hub, until the person connects the entry for the first time. Read here for the reader (tilesRead.ts checkTiles).
//
// - "none", or an object: for `values` an answer as the script gives it, for `computer` what the tiles can say of one.
//   An entry of another shape has none.
// - Held to more than a real answer: at most EXAMPLE_LIMITS.bytes and four levels, keys that are one step of a field
//   name, every text under the document's own text rule (so no markup and no link), no null.
// - It has every field and word its tiles read. A list row's `link` is not asked for: an example never holds an address.
// - Whether it is shown is not said here: only while the entry was never connected (kept.ts everConnected).
//
// The faults, in codes every reader fault has: `enum` (an example on another shape, a word that is not one), `size` (too
// long or too deep), `field` (a key that is no field name, or a field a tile reads that is not in it), `text` and `code:*`,
// `range` (a number outside its range, or one written with an exponent), `shape`.
import { themeText } from '../schema';
import { isCodeLikeText } from './text';
import { COMPUTER_LISTS, COMPUTER_NUMBERS, COMPUTER_STATES, EXAMPLE_LIMITS, fieldOf, isField, STATES, type ComputerNumber, type StateWord } from './tiles';
import { Refused, type Json } from './walk';

type O = Record<string, Json>;
const isObj = (v: unknown): v is O => typeof v === 'object' && v !== null && !Array.isArray(v);

/** What the tiles read of one own entry: fields of the answer, each with the fields of its rows (none for a single value),
 *  or words of a computer. */
export type Needs = { readonly field: string; readonly row: readonly string[] } | { readonly word: string };

/** Gives every own entry that says nothing of an example "none": a theme from before there were any, and a document that
 *  leaves it out. The one key of the contract that may be missing. */
export function fillExamples(doc: O): O {
  if (!Array.isArray(doc.own)) return doc;
  return { ...doc, own: doc.own.map((o) => (isObj(o) && !Object.hasOwn(o, 'example') ? { ...o, example: 'none' } : o)) };
}

function number(v: Json, path: string, most?: { max: number; whole: boolean }): number {
  if (typeof v !== 'number') throw new Refused('shape', path);
  // JSON would write it with an exponent, which the reader of a saved theme refuses.
  if (!Number.isFinite(v) || /e/.test(String(v))) throw new Refused('range', path);
  if (most && (v < 0 || v > most.max || (most.whole && !Number.isInteger(v)))) throw new Refused('range', path);
  return v;
}
function text(v: Json, path: string): string {
  const s = themeText(v, EXAMPLE_LIMITS.text);
  if (s === null) throw new Refused('text', path);
  const c = isCodeLikeText(s);
  if (c) throw new Refused(`code:${c.code}`, path);
  return s;
}

/** One value of a script's answer; `level`: how deep it lies (the answer itself is 1). */
function answer(v: Json, path: string, level: number): Json {
  if (typeof v === 'string') return text(v, path);
  if (typeof v === 'number') return number(v, path);
  if (typeof v === 'boolean') return v;
  if (v === null) throw new Refused('shape', path);
  if (level > EXAMPLE_LIMITS.levels) throw new Refused('size', path);
  if (Array.isArray(v)) return v.map((x, i) => answer(x, `${path}/${i}`, level + 1));
  return Object.fromEntries(
    Object.entries(v).map(([key, x]) => {
      if (key.length > EXAMPLE_LIMITS.key || key === '*' || key.includes('.') || !isField(key)) throw new Refused('field', `${path}/${key}`);
      return [key, answer(x, `${path}/${key}`, level + 1)];
    }),
  );
}

const PERCENT: readonly ComputerNumber[] = ['cpu', 'memory', 'disk'];
function state(v: Json, path: string): StateWord {
  const word = STATES.find((x) => x === v);
  if (word === undefined) throw new Refused('enum', path);
  return word;
}
/** What a computer's tiles can say, by the tiles' own words. */
function computer(v: O, path: string): O {
  const has = (list: readonly string[], key: string): boolean => list.includes(key);
  return Object.fromEntries(
    Object.entries(v).map(([key, x]): [string, Json] => {
      const at = `${path}/${key}`;
      if (has(COMPUTER_STATES, key)) return [key, state(x, at)];
      if (has(COMPUTER_NUMBERS, key)) return [key, number(x, at, has(PERCENT, key) ? { max: 100, whole: false } : { max: EXAMPLE_LIMITS.programs, whole: true })];
      if (!has(COMPUTER_LISTS, key)) throw new Refused('field', at);
      if (!Array.isArray(x)) throw new Refused('shape', at);
      if (x.length > EXAMPLE_LIMITS.rows) throw new Refused('size', at);
      return [
        key,
        x.map((row, i) => {
          const p = `${at}/${i}`;
          if (!isObj(row) || Object.keys(row).length !== 2 || !Object.hasOwn(row, 'name') || !Object.hasOwn(row, 'state')) throw new Refused('shape', p);
          return { name: text(row.name!, `${p}/name`), state: state(row.state!, `${p}/state`) };
        }),
      ];
    }),
  );
}

/** Whether nothing stands at a field: not there, or a "*" list without one item that has it. */
const missing = (v: unknown, star: boolean): boolean => v === undefined || (star && Array.isArray(v) && v.every((x) => x === undefined));
const starred = (field: string): boolean => field.split('.').includes('*');

/** The example of an entry of the shape `shape`, clean, at `path` (".../example"); a fault throws Refused. */
export function readExample(v: Json, shape: string, needs: readonly Needs[], path: string): Json {
  if (v === 'none') return v;
  if (!isObj(v)) throw new Refused('shape', path);
  if (shape !== 'values' && shape !== 'computer') throw new Refused('enum', path);
  if (new TextEncoder().encode(JSON.stringify(v)).length > EXAMPLE_LIMITS.bytes) throw new Refused('size', path);
  const out = shape === 'values' ? (answer(v, path, 1) as O) : computer(v, path);
  for (const need of needs) {
    if ('word' in need) {
      if (!Object.hasOwn(out, need.word)) throw new Refused('field', `${path}/${need.word}`);
      continue;
    }
    // A tile whose field name is none is refused for that name.
    if (!isField(need.field)) continue;
    const at = `${path}/${need.field}`;
    const got = fieldOf(out, need.field);
    if (missing(got, starred(need.field))) throw new Refused('field', at);
    if (need.row.length === 0) continue;
    if (!Array.isArray(got) || got.length === 0) throw new Refused('shape', at);
    for (const f of need.row) if (isField(f) && got.every((row) => missing(fieldOf(row, f), starred(f)))) throw new Refused('field', `${at}/${f}`);
  }
  return out;
}
