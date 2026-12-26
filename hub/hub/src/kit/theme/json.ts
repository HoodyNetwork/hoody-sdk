// The one reader of theme text: every theme document the Hub keeps, imports or is handed (a kept theme, the theme in
// use, the library, an export file, an AI proposal) is read here and nowhere else. It is strict JSON with a size and a
// depth cap per kind of document, fixed in this file so no caller can widen them. It refuses, before any object of the
// document exists: more bytes than the cap (counted in UTF-8, and cut short as soon as the cap is passed), a lone
// surrogate, nesting deeper than the cap, anything that is not JSON, and four things JSON allows but a theme never
// needs: an exponent, a number too large to be finite, a repeated key in one object, and the keys `__proto__`,
// `constructor` and `prototype`. Objects come back with no prototype. JSON.parse is never used: the grammar is read
// here, so the caps hold before any parsing work is done. Pure: no imports, nothing runs at load.

/** The kinds of theme text, each with its own caps (bytes in UTF-8; depth = containers nested, the outermost is 1). */
export type TextKind = 'seeds' | 'record' | 'active' | 'export' | 'proposal' | 'library' | 'v3-document' | 'v3-proposal' | 'v3-kept';

/** The caps. Seeds alone nest 3 deep (seeds, colours, a mode); a document holding one seed set 4; the library 6
 *  (library, list, record, seeds, colours, a mode). A proposal is an AI tool's whole output, capped at 4 KiB.
 *  HubTheme v3: a saved document 24 KiB, a designer proposal 32 KiB (it may carry spacing the save drops; the
 *  reader then checks the canonical save against the document cap in both modes), both 12 deep (document, layout,
 *  pages, page, views, view, screen, nested, nest, slots, slot, placement). What the account's vault holds of the kept
 *  themes, and a theme as a file (v3/kept.ts): 96 KiB, the room all of them share, with a document up to 3 levels down;
 *  the document in it is then read as a v3-document. */
export const TEXT_LIMITS = {
  seeds: { bytes: 2048, depth: 3 },
  record: { bytes: 2048, depth: 4 },
  active: { bytes: 2048, depth: 4 },
  export: { bytes: 2048, depth: 4 },
  proposal: { bytes: 4096, depth: 4 },
  library: { bytes: 24576, depth: 6 },
  'v3-document': { bytes: 24576, depth: 12 },
  'v3-proposal': { bytes: 32768, depth: 12 },
  'v3-kept': { bytes: 98304, depth: 16 },
} as const satisfies Record<TextKind, { bytes: number; depth: number }>;

/** Why a text is refused. Each has one meaning:
 *  not-text: the input is not a string; too-big: over the byte cap; lone-surrogate: a surrogate code unit with no
 *  partner, written raw or as a \u escape; too-deep: containers nested past the depth cap; syntax: not JSON;
 *  exponent: a number written with e or E; non-finite: a number too large to be finite; duplicate-key: one object
 *  names a key twice; reserved-key: a key is __proto__, constructor or prototype. A text that is not JSON is refused as
 *  syntax even when it also holds one of the last four. */
export type TextRefusal = 'not-text' | 'too-big' | 'lone-surrogate' | 'too-deep' | 'syntax' | 'exponent' | 'non-finite' | 'duplicate-key' | 'reserved-key';

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export type Scanned = { ok: true; value: JsonValue } | { ok: false; refusal: TextRefusal; at: number };

/** Keys a theme document never holds: they name parts of an object's prototype chain. */
export const RESERVED_KEYS: readonly string[] = ['__proto__', 'constructor', 'prototype'];

/** Whether a string holds a surrogate code unit with no partner. */
export function hasLoneSurrogate(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const d = i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
      if (d < 0xdc00 || d > 0xdfff) return true;
      i++;
    } else if (c >= 0xdc00 && c <= 0xdfff) return true;
  }
  return false;
}

interface Stop {
  stop: TextRefusal;
  at: number;
}

const isDigit = (c: number): boolean => c >= 0x30 && c <= 0x39;
const isHex = (c: number): boolean => isDigit(c) || (c >= 0x41 && c <= 0x46) || (c >= 0x61 && c <= 0x66);

/** Read theme text of one kind. */
export function scanBounded(text: unknown, kind: TextKind): Scanned {
  const limit = TEXT_LIMITS[kind];
  if (typeof text !== 'string') return { ok: false, refusal: 'not-text', at: 0 };
  // Every code unit is at least one byte, so a longer string is over the cap without reading it.
  if (text.length > limit.bytes) return { ok: false, refusal: 'too-big', at: limit.bytes };
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const d = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
      if (d < 0xdc00 || d > 0xdfff) return { ok: false, refusal: 'lone-surrogate', at: i };
      bytes += 4;
      i++;
    } else if (c >= 0xdc00 && c <= 0xdfff) return { ok: false, refusal: 'lone-surrogate', at: i };
    else bytes += c < 0x80 ? 1 : c < 0x800 ? 2 : 3;
    if (bytes > limit.bytes) return { ok: false, refusal: 'too-big', at: i };
  }

  let pos = 0;
  // The first refusal JSON itself allows (exponent, non-finite, duplicate-key, reserved-key, an escaped lone
  // surrogate). Reading goes on to the end, so a text that is also not JSON is refused as syntax.
  let pending: Stop | null = null;
  const policy = (stop: TextRefusal, at: number): void => {
    if (!pending) pending = { stop, at };
  };
  const syntax = (): Stop => ({ stop: 'syntax', at: pos });
  const space = (): void => {
    for (;;) {
      const c = text.charCodeAt(pos);
      if (c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d) pos++;
      else return;
    }
  };

  const readString = (): string => {
    // At the opening quote.
    const start = pos;
    pos++;
    let out = '';
    let from = pos;
    for (;;) {
      if (pos >= text.length) throw syntax();
      const c = text.charCodeAt(pos);
      if (c === 0x22) break;
      if (c < 0x20) throw syntax();
      if (c !== 0x5c) {
        pos++;
        continue;
      }
      out += text.slice(from, pos);
      const e = text.charCodeAt(pos + 1);
      if (e === 0x22) out += '"';
      else if (e === 0x5c) out += '\\';
      else if (e === 0x2f) out += '/';
      else if (e === 0x62) out += '\b';
      else if (e === 0x66) out += '\f';
      else if (e === 0x6e) out += '\n';
      else if (e === 0x72) out += '\r';
      else if (e === 0x74) out += '\t';
      else if (e === 0x75) {
        for (let k = 2; k < 6; k++) if (!isHex(text.charCodeAt(pos + k))) throw syntax();
        out += String.fromCharCode(parseInt(text.slice(pos + 2, pos + 6), 16));
        pos += 4;
      } else throw syntax();
      pos += 2;
      from = pos;
    }
    out += text.slice(from, pos);
    pos++;
    if (hasLoneSurrogate(out)) policy('lone-surrogate', start);
    return out;
  };

  const readNumber = (): number => {
    const start = pos;
    if (text.charCodeAt(pos) === 0x2d) pos++;
    const first = text.charCodeAt(pos);
    if (first === 0x30) pos++;
    else if (first >= 0x31 && first <= 0x39) while (isDigit(text.charCodeAt(pos))) pos++;
    else throw syntax();
    if (text.charCodeAt(pos) === 0x2e) {
      pos++;
      if (!isDigit(text.charCodeAt(pos))) throw syntax();
      while (isDigit(text.charCodeAt(pos))) pos++;
    }
    const e = text.charCodeAt(pos);
    if (e === 0x65 || e === 0x45) {
      policy('exponent', pos);
      pos++;
      const sign = text.charCodeAt(pos);
      if (sign === 0x2b || sign === 0x2d) pos++;
      if (!isDigit(text.charCodeAt(pos))) throw syntax();
      while (isDigit(text.charCodeAt(pos))) pos++;
    }
    const n = Number(text.slice(start, pos));
    if (!Number.isFinite(n)) policy('non-finite', start);
    return n;
  };

  const readWord = (word: string): void => {
    if (text.slice(pos, pos + word.length) !== word) throw syntax();
    pos += word.length;
  };

  const readValue = (depth: number): JsonValue => {
    space();
    const c = text.charCodeAt(pos);
    if (c === 0x7b || c === 0x5b) {
      if (depth + 1 > limit.depth) throw { stop: 'too-deep', at: pos } satisfies Stop;
      pos++;
      space();
      if (c === 0x5b) {
        const list: JsonValue[] = [];
        if (text.charCodeAt(pos) === 0x5d) {
          pos++;
          return list;
        }
        for (;;) {
          list.push(readValue(depth + 1));
          space();
          const n = text.charCodeAt(pos);
          pos++;
          if (n === 0x5d) return list;
          if (n !== 0x2c) {
            pos--;
            throw syntax();
          }
        }
      }
      const object = Object.create(null) as { [key: string]: JsonValue };
      const seen = new Set<string>();
      if (text.charCodeAt(pos) === 0x7d) {
        pos++;
        return object;
      }
      for (;;) {
        space();
        if (text.charCodeAt(pos) !== 0x22) throw syntax();
        const at = pos;
        const key = readString();
        if (RESERVED_KEYS.includes(key)) policy('reserved-key', at);
        if (seen.has(key)) policy('duplicate-key', at);
        seen.add(key);
        space();
        if (text.charCodeAt(pos) !== 0x3a) throw syntax();
        pos++;
        object[key] = readValue(depth + 1);
        space();
        const n = text.charCodeAt(pos);
        pos++;
        if (n === 0x7d) return object;
        if (n !== 0x2c) {
          pos--;
          throw syntax();
        }
      }
    }
    if (c === 0x22) return readString();
    if (c === 0x2d || isDigit(c)) return readNumber();
    if (c === 0x74) {
      readWord('true');
      return true;
    }
    if (c === 0x66) {
      readWord('false');
      return false;
    }
    if (c === 0x6e) {
      readWord('null');
      return null;
    }
    throw syntax();
  };

  try {
    const value = readValue(0);
    space();
    if (pos !== text.length) throw syntax();
    const stop = pending as Stop | null;
    if (stop) return { ok: false, refusal: stop.stop, at: stop.at };
    return { ok: true, value };
  } catch (e) {
    // Only a refusal of this reader is answered as one; anything else is a fault and is thrown on.
    if (typeof e !== 'object' || e === null || !('stop' in e)) throw e;
    const stop = e as Stop;
    return { ok: false, refusal: stop.stop, at: stop.at };
  }
}
