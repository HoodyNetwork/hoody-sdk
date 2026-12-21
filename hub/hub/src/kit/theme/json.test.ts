// The theme text reader (json.ts) against JSON.parse. Every text it accepts must read exactly as JSON.parse reads it,
// with no refusal reason present; every text it refuses must carry the reason it names, shown by a witness taken from
// JSON.parse or from a plain scan of the text (never from the reader itself); and every text JSON.parse reads with no
// reason present must be accepted. A seeded generator makes the texts: JSON-like values, written with random spacing,
// half of them then broken by a few random edits. Knobs for a longer run: THEME_JSON_FUZZ_N, THEME_JSON_FUZZ_SEED, and
// THEME_JSON_FUZZ_OUT (a file that receives every text and its verdict, one JSON line each).
import { appendFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { scanBounded, TEXT_LIMITS, type JsonValue, type TextKind, type TextRefusal } from './json';

const KINDS = Object.keys(TEXT_LIMITS) as TextKind[];
const utf8 = (s: string) => new TextEncoder().encode(s).length;
const LONE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;
const RESERVED = ['__proto__', 'constructor', 'prototype'];
/** A line separator, a paragraph separator and a byte-order mark, made from their code points (never written raw). */
const LS = String.fromCharCode(0x2028);
const PS = String.fromCharCode(0x2029);
const BOM = String.fromCharCode(0xfeff);

interface Lexed {
  /** the deepest nesting of { and [ outside strings */
  depth: number;
  /** a number written with an exponent: an e or E right after a digit, outside strings */
  exponent: boolean;
  /** every key, decoded by JSON.parse of its own string literal (null when that literal is not JSON) */
  keys: Array<string | null>;
  /** one object names a key twice (decoded keys, per object) */
  duplicate: boolean;
  /** the text with every key renamed k0, k1, ..., so JSON.parse keeps every value (a repeated key keeps only its last) */
  renamed: string;
}

/** A plain scan of the text, string-aware. A string followed (after spacing) by a colon is a key. */
function lex(text: string): Lexed {
  let depth = 0;
  let deepest = 0;
  let exponent = false;
  const keys: Array<string | null> = [];
  let duplicate = false;
  const scopes: Array<Set<string> | null> = [];
  let renamed = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      const literal = text.slice(i, j + 1);
      let k = j + 1;
      while (k < text.length && ' \t\n\r'.includes(text[k]!)) k++;
      if (text[k] === ':') {
        let key: string | null = null;
        try {
          key = JSON.parse(literal) as string;
        } catch {
          key = null;
        }
        keys.push(key);
        const scope = scopes.at(-1);
        if (scope && key !== null) {
          if (scope.has(key)) duplicate = true;
          scope.add(key);
        }
        renamed += `"k${keys.length - 1}"`;
      } else renamed += literal;
      i = j;
      continue;
    }
    renamed += ch;
    if (ch === '{' || ch === '[') {
      deepest = Math.max(deepest, ++depth);
      scopes.push(ch === '{' ? new Set() : null);
    } else if (ch === '}' || ch === ']') {
      depth--;
      scopes.pop();
    } else if ((ch === 'e' || ch === 'E') && i > 0 && /[0-9]/.test(text[i - 1]!)) exponent = true;
  }
  return { depth: deepest, exponent, keys, duplicate, renamed };
}

interface Reference {
  threw: boolean;
  value?: unknown;
  nonFinite: boolean;
  lone: boolean;
}

/** JSON.parse, with a reviver that notes non-finite numbers and lone surrogates in strings. */
function reference(text: string): Reference {
  const r: Reference = { threw: false, nonFinite: false, lone: false };
  try {
    r.value = JSON.parse(text, (_key: string, value: unknown) => {
      if (typeof value === 'number' && !Number.isFinite(value)) r.nonFinite = true;
      if (typeof value === 'string' && LONE.test(value)) r.lone = true;
      return value;
    });
  } catch {
    r.threw = true;
  }
  return r;
}

/** Deep equality with key order and Object.is on numbers (so -0 is told from 0). */
function same(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' || typeof b === 'number') return Object.is(a, b);
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return a === b;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) return false;
  return ka.every((k) => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** The verdict on one text: '' when the reader is right, else what is wrong. */
function judge(text: string, kind: TextKind): { verdict: string; result: ReturnType<typeof scanBounded> } {
  const limit = TEXT_LIMITS[kind];
  const result = scanBounded(text, kind);
  const ref = reference(text);
  const lx = lex(text);
  // Every value, a repeated key's too: the same text with each key renamed (it is JSON exactly when the text is).
  const all = ref.threw ? ref : reference(lx.renamed);
  const tooBig = utf8(text) > limit.bytes;
  const keys = lx.keys.filter((k): k is string => k !== null);
  const witness: Record<TextRefusal, boolean> = {
    'not-text': false,
    'too-big': tooBig,
    'lone-surrogate': LONE.test(text) || (!ref.threw && (all.lone || keys.some((k) => LONE.test(k)))),
    'too-deep': lx.depth > limit.depth,
    syntax: ref.threw,
    exponent: !ref.threw && lx.exponent,
    'non-finite': !ref.threw && all.nonFinite,
    'duplicate-key': !ref.threw && lx.duplicate,
    'reserved-key': !ref.threw && keys.some((k) => RESERVED.includes(k)),
  };
  if (!ref.threw && all.threw) return { verdict: 'the renamed text is not JSON (a fault of this test)', result };
  const anyReason = Object.values(witness).some(Boolean);
  if (result.ok) {
    if (anyReason) return { verdict: `accepted, but ${Object.keys(witness).filter((k) => witness[k as TextRefusal]).join(', ')}`, result };
    if (!same(result.value, ref.value)) return { verdict: 'accepted, but reads differently from JSON.parse', result };
    if (typeof result.value === 'object' && result.value !== null && !Array.isArray(result.value) && Object.getPrototypeOf(result.value) !== null) return { verdict: 'an object with a prototype', result };
    return { verdict: '', result };
  }
  if (!witness[result.refusal]) return { verdict: `refused as ${result.refusal} with no witness`, result };
  return { verdict: '', result };
}

// ── The generator ───────────────────────────────────────────────────────────────────────────────────────────────────

const lcg = (seed: number) => {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
};
type Rnd = () => number;
const pick = <T,>(rnd: Rnd, list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;

const SPACES = ['', '', '', ' ', '\n', '\t', '\r', '  '];
const KEYS = ['v', 'a', 'b', 'colours', 'light', 'ink', '', '__proto__', 'constructor', 'prototype', 'toString', '0', '10', '2', 'x\\u0041', '\\u005f_proto__', 'é', '\\ud83d\\ude00', '\\ud800'];
const STRING_PARTS = ['a', 'Night', ' ', 'é', '😀', '\\n', '\\"', '\\\\', '\\/', '\\b', '\\f', '\\r', '\\t', '\\u00e9', '\\u0000', '\\ud83d\\ude00', '\\ud800', '\\udc00', '\\uD83D\\uDE00', '#ffe600', LS, PS, BOM];
const NUMBERS = ['0', '-0', '1', '12', '-7', '1.5', '-0.25', '0.0', '6', '1.10', '1e3', '1E-2', '2e+5', '-0e0', '1'.repeat(320), `0.${'0'.repeat(30)}1`, '9007199254740993', '1.7976931348623157', '123456789012345678901234567890'];

function value(rnd: Rnd, depth: number): string {
  const sp = () => pick(rnd, SPACES);
  const r = rnd();
  if (depth < 8 && r < 0.3) {
    const n = Math.floor(rnd() * 4);
    const keys = Array.from({ length: n }, () => `"${pick(rnd, KEYS)}"`);
    return `{${sp()}${keys.map((k) => `${k}${sp()}:${sp()}${value(rnd, depth + 1)}${sp()}`).join(',')}}`;
  }
  if (depth < 8 && r < 0.5) {
    const n = Math.floor(rnd() * 4);
    return `[${sp()}${Array.from({ length: n }, () => `${value(rnd, depth + 1)}${sp()}`).join(',')}]`;
  }
  if (r < 0.7) return `"${Array.from({ length: Math.floor(rnd() * 4) }, () => pick(rnd, STRING_PARTS)).join('')}"`;
  if (r < 0.9) return pick(rnd, NUMBERS);
  return pick(rnd, ['true', 'false', 'null']);
}

const EDITS = ['{', '}', '[', ']', '"', ',', ':', '\\', 'e', 'E', '.', '-', '+', '0', '1', ' ', String.fromCharCode(0), String.fromCharCode(0x1f), String.fromCharCode(0xd800), String.fromCharCode(0xdc00), BOM, '/', '*', 'x', 'NaN', 'Infinity', "'", 'tru', 'nul'];

function text(rnd: Rnd): string {
  let t = `${pick(rnd, SPACES)}${value(rnd, 0)}${pick(rnd, SPACES)}`;
  // Some texts sit near a cap: a long string beside the value, in one-, two-, three- or four-byte characters.
  if (rnd() < 0.04) t = `[${t},"${pick(rnd, ['x', 'é', '€', '😀']).repeat(pick(rnd, [500, 1015, 2040, 4090, 6140, 24570, 25000]))}"]`;
  if (rnd() < 0.5) {
    const n = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const at = Math.floor(rnd() * (t.length + 1));
      const op = rnd();
      if (op < 0.3) t = t.slice(0, at) + t.slice(at + 1);
      else if (op < 0.75) t = t.slice(0, at) + pick(rnd, EDITS) + t.slice(at);
      else if (op < 0.9) t = t.slice(0, at) + t.slice(at, at + 1 + Math.floor(rnd() * 8)) + t.slice(at);
      else t = t.slice(0, at);
    }
  }
  return t;
}

const kindOf = (rnd: Rnd): TextKind => (rnd() < 0.7 ? 'library' : pick(rnd, KINDS));

// ── Tests ───────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('theme text is read as strict JSON, within its caps', () => {
  const cases: Array<[string, string, TextKind, TextRefusal | 'ok']> = [
    ['an object', '{"a":[1,2.5,-0,true,null,"x"]}', 'seeds', 'ok'],
    ['spacing JSON allows', ' \t\r\n{ "a" : 1 }\n', 'seeds', 'ok'],
    ['an exponent', '{"a":1e5}', 'seeds', 'exponent'],
    ['an upper-case exponent', '{"a":2E-1}', 'seeds', 'exponent'],
    ['a number too large to be finite', `{"a":${'9'.repeat(400)}}`, 'library', 'non-finite'],
    ['a repeated key', '{"a":1,"a":1}', 'seeds', 'duplicate-key'],
    ['a key repeated through an escape', '{"a":1,"\\u0061":2}', 'seeds', 'duplicate-key'],
    ['__proto__', '{"__proto__":{"x":1}}', 'seeds', 'reserved-key'],
    ['__proto__ through an escape', '{"\\u005f_proto__":1}', 'seeds', 'reserved-key'],
    ['constructor', '{"constructor":1}', 'seeds', 'reserved-key'],
    ['prototype', '{"a":{"prototype":1}}', 'seeds', 'reserved-key'],
    ['a lone surrogate written raw', `{"a":"${String.fromCharCode(0xd800)}"}`, 'seeds', 'lone-surrogate'],
    ['a lone surrogate escaped', '{"a":"\\udc00"}', 'seeds', 'lone-surrogate'],
    ['a lone surrogate in a key', '{"\\ud800":1}', 'seeds', 'lone-surrogate'],
    ['a pair of escaped surrogates', '{"a":"\\ud83d\\ude00"}', 'seeds', 'ok'],
    ['a raw line separator in a string (JSON allows it)', `{"a":"${LS}"}`, 'seeds', 'ok'],
    ['seeds nested 4 deep', '{"a":{"b":{"c":{}}}}', 'seeds', 'too-deep'],
    ['seeds nested 3 deep', '{"a":{"b":{"c":1}}}', 'seeds', 'ok'],
    ['a library nested 7 deep', '[[[[[[[]]]]]]]', 'library', 'too-deep'],
    ['deep nesting far past the cap', '['.repeat(100000), 'library', 'too-big'],
    ['a trailing comma', '{"a":1,}', 'seeds', 'syntax'],
    ['a comment', '{"a":1/*x*/}', 'seeds', 'syntax'],
    ['single quotes', "{'a':1}", 'seeds', 'syntax'],
    ['a leading zero', '{"a":01}', 'seeds', 'syntax'],
    ['NaN', '{"a":NaN}', 'seeds', 'syntax'],
    ['Infinity', '{"a":Infinity}', 'seeds', 'syntax'],
    ['a raw control character in a string', `{"a":"${String.fromCharCode(1)}"}`, 'seeds', 'syntax'],
    ['a byte-order mark', `${BOM}{}`, 'seeds', 'syntax'],
    ['two values', '{}{}', 'seeds', 'syntax'],
    ['nothing', '', 'seeds', 'syntax'],
    ['a syntax error after an exponent', '{"a":1e5,}', 'seeds', 'syntax'],
  ];
  it.each(cases)('%s', (_, t, kind, want) => {
    const r = scanBounded(t, kind);
    expect(r.ok ? 'ok' : r.refusal).toBe(want);
    expect(judge(t, kind).verdict).toBe('');
  });

  it('refuses what is not text', () => {
    for (const v of [undefined, null, 1, {}, ['{}'], new String('{}')]) expect(scanBounded(v, 'seeds')).toMatchObject({ ok: false, refusal: 'not-text' });
  });

  it('counts the cap in UTF-8 bytes, exactly at its edge, for every kind', () => {
    for (const kind of KINDS) {
      const cap = TEXT_LIMITS[kind].bytes;
      for (const ch of ['a', 'é', '€', '😀']) {
        const room = cap - 2;
        const fill = ch.repeat(Math.floor(room / utf8(ch))) + 'a'.repeat(room % utf8(ch));
        const exact = `"${fill}"`;
        expect(utf8(exact)).toBe(cap);
        expect(scanBounded(exact, kind).ok, `${kind} ${ch}`).toBe(true);
        expect(scanBounded(`"${fill}a"`, kind), `${kind} ${ch}`).toMatchObject({ ok: false, refusal: 'too-big' });
      }
    }
  });

  it('stops counting at the cap: five megabytes are refused without being read whole', () => {
    const t = `{"a":"${'x'.repeat(5 * 1024 * 1024)}"}`;
    const began = performance.now();
    expect(scanBounded(t, 'proposal')).toMatchObject({ ok: false, refusal: 'too-big' });
    expect(performance.now() - began).toBeLessThan(50);
  });

  it('gives back objects with no prototype, so no key reaches one', () => {
    const r = scanBounded('{"a":{"b":[{"c":1}]}}', 'library');
    if (!r.ok) throw new Error(r.refusal);
    const a = (r.value as Record<string, JsonValue>).a as Record<string, JsonValue>;
    expect(Object.getPrototypeOf(r.value)).toBeNull();
    expect(Object.getPrototypeOf(a)).toBeNull();
    expect(Object.getPrototypeOf((a.b as JsonValue[])[0])).toBeNull();
  });

  it('agrees with JSON.parse on every generated text (differential fuzz)', () => {
    const n = Number(process.env.THEME_JSON_FUZZ_N ?? 40000);
    const seed = Number(process.env.THEME_JSON_FUZZ_SEED ?? 20261221);
    const out = process.env.THEME_JSON_FUZZ_OUT;
    if (out) writeFileSync(out, '');
    const rnd = lcg(seed);
    const seen: Record<string, number> = {};
    const wrong: string[] = [];
    let lines: string[] = [];
    for (let i = 0; i < n; i++) {
      const kind = kindOf(rnd);
      const t = text(rnd);
      const { verdict, result } = judge(t, kind);
      const key = result.ok ? 'ok' : result.refusal;
      seen[key] = (seen[key] ?? 0) + 1;
      if (verdict && wrong.length < 20) wrong.push(`${JSON.stringify(t).slice(0, 160)} (${kind}): ${verdict}`);
      if (out) {
        // A text near a cap is kept as its start and length (the seed makes it again).
        const kept = t.length > 8192 ? { head: t.slice(0, 200), length: t.length } : { text: t };
        lines.push(JSON.stringify({ seed, i, kind, ...kept, result: key, verdict }));
        if (lines.length >= 1000) {
          appendFileSync(out, `${lines.join('\n')}\n`);
          lines = [];
        }
      }
    }
    if (out && lines.length) appendFileSync(out, `${lines.join('\n')}\n`);
    expect(wrong).toEqual([]);
    // The generator reaches every answer but not-text (tested above), so each verdict above was really exercised.
    for (const k of ['ok', 'too-big', 'lone-surrogate', 'too-deep', 'syntax', 'exponent', 'non-finite', 'duplicate-key', 'reserved-key']) expect(seen[k] ?? 0, `${k} in ${JSON.stringify(seen)}`).toBeGreaterThan(n > 10000 ? 20 : 0);
  });
});
