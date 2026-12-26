// The theme documents (schema.ts): the corpus of documents to accept or refuse (corpus/documents.json), every valid
// document surviving a write and a read unchanged, one-character edits that are either refused or still whole
// documents (never a throw), the largest valid document of each kind inside its text cap, and the theme id.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEXT_LIMITS } from './json';
import * as S from './schema';

type Doc = Record<string, unknown>;
interface Entry {
  name: string;
  read: 'seeds' | 'record' | 'library' | 'active' | 'proposal' | 'export';
  base?: string;
  set?: Record<string, unknown>;
  delete?: string[];
  text?: string;
  repeat?: { head: string; unit: string; times: number; tail: string };
  expect: string;
  path?: string;
}
const CORPUS = JSON.parse(readFileSync(join(import.meta.dirname, 'corpus', 'documents.json'), 'utf8')) as { bases: Record<string, Doc>; entries: Entry[] };

const READERS: Record<Entry['read'], (raw: unknown) => S.Read<unknown>> = {
  seeds: S.readSeeds,
  record: S.readRecord,
  library: S.readLibrary,
  active: S.readActive,
  proposal: S.readProposal,
  export: S.readExport,
};

/** A base document, its "@name" values replaced by the named base (fresh copies). */
function base(name: string): Doc {
  const fill = (v: unknown): unknown => {
    if (typeof v === 'string' && v.startsWith('@')) return base(v.slice(1));
    if (Array.isArray(v)) return v.map(fill);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)]));
    return v;
  };
  return fill(structuredClone(CORPUS.bases[name])) as Doc;
}

const record = (id: string) => ({ ...base('record'), id });
const SPECIAL: Record<string, () => unknown> = {
  '@thirteen': () => Array.from({ length: 13 }, (_, i) => record(S.newThemeId([i, 1, 2, 3, 4, 5, 6, 7, 8, 9]))),
  '@twins': () => [record('th_aebagbafaydqqcik'), record('th_aebagbafaydqqcik')],
};

function setPath(doc: Doc, path: string, value: unknown): void {
  const keys = path.split('.');
  let o = doc;
  for (const k of keys.slice(0, -1)) o = o[k] as Doc;
  const repeat = typeof value === 'string' ? /^@repeat:(.+):(\d+)$/u.exec(value) : null;
  o[keys.at(-1)!] = repeat ? repeat[1]!.repeat(Number(repeat[2])) : typeof value === 'string' && value in SPECIAL ? SPECIAL[value]!() : value;
}
function deletePath(doc: Doc, path: string): void {
  const keys = path.split('.');
  let o = doc;
  for (const k of keys.slice(0, -1)) o = o[k] as Doc;
  delete o[keys.at(-1)!];
}

function textOf(e: Entry): string {
  if (e.repeat) return e.repeat.head + e.repeat.unit.repeat(e.repeat.times) + e.repeat.tail;
  if (e.text === '@huge') return `{"v":${'9'.repeat(400)}}`;
  if (e.text?.startsWith('@seeds:')) {
    const [path, raw] = e.text.slice('@seeds:'.length).split('=') as [string, string];
    const key = path.split('.').at(-1)!;
    const t = JSON.stringify(base('seeds'));
    const at = t.indexOf(`"${key}":`);
    const end = t.indexOf(',', at);
    return `${t.slice(0, at)}"${key}":${raw}${t.slice(end)}`;
  }
  if (e.text !== undefined) return e.text;
  const doc = base(e.base!);
  for (const [p, v] of Object.entries(e.set ?? {})) setPath(doc, p, v);
  for (const p of e.delete ?? []) deletePath(doc, p);
  return JSON.stringify(doc);
}

describe('theme documents', () => {
  it.each(CORPUS.entries.map((e) => [e.name, e] as const))('corpus: %s', (_, e) => {
    const r = READERS[e.read](textOf(e));
    if (e.expect === 'ok') expect(r).toMatchObject({ ok: true });
    else expect(r).toEqual({ ok: false, code: e.expect, path: e.path ?? '' });
  });

  it('the corpus reaches every refusal code the readers have', () => {
    const codes = new Set(CORPUS.entries.map((e) => e.expect));
    for (const c of ['ok', 'shape', 'version', 'kind', 'colour', 'enum', 'range', 'text', 'id', 'count', 'duplicate-id', 'text:too-big', 'text:too-deep', 'text:syntax', 'text:exponent', 'text:non-finite', 'text:duplicate-key', 'text:reserved-key', 'text:lone-surrogate'])
      expect(codes.has(c), c).toBe(true);
  });

  it('a reader gives back plain objects of its own, not the parsed ones', () => {
    const r = S.readActive(textOf({ name: '', read: 'active', base: 'active', expect: 'ok' }));
    if (!r.ok) throw new Error(r.code);
    for (const o of [r.value, r.value.seeds, r.value.seeds.colours, r.value.seeds.colours.light, r.value.seeds.layout]) expect(Object.getPrototypeOf(o)).toBe(Object.prototype);
  });
});

// ── Random valid documents ─────────────────────────────────────────────────────────────────────────────────────────

const lcg = (seed: number) => {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
};
type Rnd = () => number;
const pick = <T,>(rnd: Rnd, list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
const hex = (rnd: Rnd) => `#${Array.from({ length: 6 }, () => '0123456789abcdef'[Math.floor(rnd() * 16)]).join('')}`;
const NAME_PARTS = ['Night', ' ', 'shift', 'é', 'é', '😀', 'ليل', '夜', '"', '\\', '<b>', 'ß'];

function name(rnd: Rnd, max: number): string {
  for (;;) {
    const s = Array.from({ length: 1 + Math.floor(rnd() * 8) }, () => pick(rnd, NAME_PARTS)).join('');
    const t = S.themeText(s, max);
    if (t !== null) return t;
  }
}

function seeds(rnd: Rnd): S.ThemeSeeds {
  const colours = () => Object.fromEntries(S.ROLES.map((r) => [r, hex(rnd)])) as S.Colours;
  return {
    v: 1,
    colours: { light: colours(), dark: colours() },
    shape: { corner: pick(rnd, S.CORNERS), radius: S.RADIUS.least + Math.floor(rnd() * (S.RADIUS.most - S.RADIUS.least + 1)), lineWeight: pick(rnd, S.LINE_WEIGHTS) },
    type: { scale: pick(rnd, S.SCALES), head: pick(rnd, S.FACES), text: pick(rnd, S.FACES) },
    density: pick(rnd, S.DENSITIES),
    motion: pick(rnd, S.MOTIONS),
    depth: pick(rnd, S.DEPTHS),
    layout: { navPick: pick(rnd, S.NAV_PICKS), headerGround: pick(rnd, S.HEADER_GROUNDS) },
  };
}

const themeRecord = (rnd: Rnd, i: number): S.ThemeRecord => ({
  id: S.newThemeId(Array.from({ length: 10 }, (_, k) => (k === 0 ? i : Math.floor(rnd() * 256)))),
  name: name(rnd, S.NAME_MAX),
  rev: 1 + Math.floor(rnd() * 1000),
  made: pick(rnd, S.MADE),
  seeds: seeds(rnd),
});

interface Kind<T> {
  make: (rnd: Rnd) => T;
  write: (v: T) => string | null;
  read: (raw: unknown) => S.Read<T>;
}
const KINDS: Record<string, Kind<unknown>> = {
  seeds: { make: seeds, write: S.writeSeeds, read: S.readSeeds } as Kind<unknown>,
  record: { make: (r) => themeRecord(r, 0), write: S.writeRecord, read: S.readRecord } as Kind<unknown>,
  library: { make: (r) => ({ v: 1, themes: Array.from({ length: Math.floor(r() * (S.LIBRARY_MAX + 1)) }, (_, i) => themeRecord(r, i)) }), write: S.writeLibrary, read: S.readLibrary } as Kind<unknown>,
  active: { make: (r) => ({ v: 1, on: r() < 0.5, id: themeRecord(r, 0).id, seeds: seeds(r) }), write: S.writeActive, read: S.readActive } as Kind<unknown>,
  proposal: {
    make: (r) => {
      const s: S.ProposalSeeds = seeds(r);
      if (r() < 0.5) delete s.colours.dark;
      if (r() < 0.5) delete s.layout.navPick;
      if (r() < 0.5) delete s.layout.headerGround;
      return { kind: S.PROPOSAL_KIND, v: 1, name: name(r, S.NAME_MAX), reason: name(r, S.REASON_MAX), seeds: s };
    },
    write: S.writeProposal,
    read: S.readProposal,
  } as Kind<unknown>,
  export: { make: (r) => ({ kind: S.EXPORT_KIND, v: 1, name: name(r, S.NAME_MAX), seeds: seeds(r) }), write: S.writeExport, read: S.readExport } as Kind<unknown>,
};

describe('every valid document survives a write and a read', () => {
  it.each(Object.keys(KINDS))('%s', (kind) => {
    const k = KINDS[kind]!;
    const rnd = lcg(7);
    for (let i = 0; i < 300; i++) {
      const doc = k.make(rnd);
      const text = k.write(doc);
      expect(text, JSON.stringify(doc)).not.toBeNull();
      const back = k.read(text);
      expect(back).toEqual({ ok: true, value: doc });
      // Written once more, it is the same text: one key order.
      if (back.ok) expect(k.write(back.value)).toBe(text);
    }
  });
});

describe('a one-character edit gives a refusal or a whole document, never a throw', () => {
  const EDITS = ['', '"', '{', '}', '[', ']', ',', ':', '0', '1', '9', '.', '-', 'e', '#', 'f', 'F', 'a', ' ', '\\', String.fromCharCode(0x202e), String.fromCharCode(0), 'é'];
  it.each(Object.keys(KINDS))('%s', (kind) => {
    const k = KINDS[kind]!;
    const rnd = lcg(11);
    let accepted = 0;
    let refused = 0;
    for (let i = 0; i < 2000; i++) {
      const text = k.write(k.make(rnd))!;
      const at = Math.floor(rnd() * text.length);
      const edited = text.slice(0, at) + pick(rnd, EDITS) + text.slice(at + 1);
      const r = k.read(edited);
      if (r.ok) {
        accepted++;
        // A whole document: it writes back and reads to the same value.
        const again = k.write(r.value);
        expect(again).not.toBeNull();
        expect(k.read(again)).toEqual(r);
      } else refused++;
    }
    expect(accepted + refused).toBe(2000);
    expect(refused).toBeGreaterThan(0);
  });
});

describe('caps', () => {
  it('the largest valid document of each kind fits inside its text cap', () => {
    const wide = '😀'.repeat(S.NAME_MAX);
    const quoted = '"'.repeat(S.NAME_MAX);
    const rnd = lcg(3);
    const s = seeds(rnd);
    const rec = (i: number): S.ThemeRecord => ({ id: S.newThemeId([i, 0, 0, 0, 0, 0, 0, 0, 0, 0]), name: wide, rev: S.REV_MAX, made: 'picture', seeds: s });
    const docs: Array<[keyof typeof TEXT_LIMITS, string | null]> = [
      ['seeds', S.writeSeeds(s)],
      ['record', S.writeRecord(rec(0))],
      ['record', S.writeRecord({ ...rec(0), name: quoted })],
      ['library', S.writeLibrary({ v: 1, themes: Array.from({ length: S.LIBRARY_MAX }, (_, i) => rec(i)) })],
      ['active', S.writeActive({ v: 1, on: true, id: rec(0).id, seeds: s })],
      ['proposal', S.writeProposal({ kind: S.PROPOSAL_KIND, v: 1, name: wide, reason: '😀'.repeat(S.REASON_MAX), seeds: s })],
      ['proposal', S.writeProposal({ kind: S.PROPOSAL_KIND, v: 1, name: quoted, reason: '"'.repeat(S.REASON_MAX), seeds: s })],
      ['export', S.writeExport({ kind: S.EXPORT_KIND, v: 1, name: wide, seeds: s })],
    ];
    for (const [kind, text] of docs) {
      expect(text, kind).not.toBeNull();
      expect(new TextEncoder().encode(text!).length, kind).toBeLessThanOrEqual(TEXT_LIMITS[kind].bytes);
    }
  });

  it('a writer refuses what its reader would refuse', () => {
    const s = seeds(lcg(5));
    expect(S.writeExport({ kind: S.EXPORT_KIND, v: 1, name: 'a'.repeat(S.NAME_MAX + 1), seeds: s })).toBeNull();
    expect(S.writeSeeds({ ...s, colours: { ...s.colours, light: { ...s.colours.light, ink: '#FFFFFF' } } })).toBeNull();
    expect(S.writeLibrary({ v: 1, themes: Array.from({ length: S.LIBRARY_MAX + 1 }, (_, i) => ({ id: S.newThemeId([i, 0, 0, 0, 0, 0, 0, 0, 0, 0]), name: 'x', rev: 1, made: 'ai', seeds: s })) })).toBeNull();
  });
});

describe('exact values the corpus does not reach', () => {
  const doc = (kind: string, edit: (d: Doc) => void): string => {
    const d = base(kind);
    edit(d);
    return JSON.stringify(d);
  };

  it('a library with one more key is refused at that key', () => {
    expect(S.readLibrary(doc('library', (d) => (d.css = 0)))).toEqual({ ok: false, code: 'shape', path: 'css' });
    expect(S.readLibrary(doc('library', (d) => (d.css = 'body{}')))).toEqual({ ok: false, code: 'shape', path: 'css' });
  });

  it('a revision is a whole number from 1 to the cap', () => {
    for (const rev of [1.5, 0.5, -1, S.REV_MAX + 1, S.REV_MAX + 0.5]) expect(S.readRecord(doc('record', (d) => (d.rev = rev))), String(rev)).toEqual({ ok: false, code: 'range', path: 'rev' });
    for (const rev of [1, 2, S.REV_MAX]) expect(S.readRecord(doc('record', (d) => (d.rev = rev))).ok, String(rev)).toBe(true);
  });

  it('a paragraph separator in a name or reason is refused', () => {
    const ps = String.fromCodePoint(0x2029);
    expect(S.readExport(doc('export', (d) => (d.name = `Night${ps}shift`)))).toEqual({ ok: false, code: 'text', path: 'name' });
    expect(S.readProposal(doc('proposal', (d) => (d.reason = `Calm${ps}`)))).toEqual({ ok: false, code: 'text', path: 'reason' });
  });

  it('the text caps of each kind are exactly these', () => {
    expect(TEXT_LIMITS).toEqual({
      seeds: { bytes: 2048, depth: 3 },
      record: { bytes: 2048, depth: 4 },
      active: { bytes: 2048, depth: 4 },
      export: { bytes: 2048, depth: 4 },
      proposal: { bytes: 4096, depth: 4 },
      library: { bytes: 24576, depth: 6 },
      'v3-document': { bytes: 24576, depth: 12 },
      'v3-proposal': { bytes: 32768, depth: 12 },
      'v3-kept': { bytes: 98304, depth: 16 },
    });
  });

  it('the theme in use is read at 2,048 bytes and refused at 2,049', () => {
    const text = S.writeActive({ v: 1, on: true, id: 'th_aebagbafaydqqcik', seeds: seeds(lcg(7)) })!;
    const pad = (n: number) => `${text.slice(0, -1)}${' '.repeat(n - text.length)}}`;
    expect(S.readActive(pad(2048)).ok).toBe(true);
    expect(S.readActive(pad(2049))).toEqual({ ok: false, code: 'text:too-big', path: '' });
  });

  it('the theme in use is read at depth 4 and refused at depth 5', () => {
    const text = JSON.stringify(base('active'));
    expect(S.readActive(text).ok).toBe(true);
    const ink = text.indexOf('"ink":');
    const deeper = (inner: string) => `${text.slice(0, ink)}"x":${inner},${text.slice(ink)}`;
    expect(S.readActive(deeper('1'))).toEqual({ ok: false, code: 'shape', path: 'seeds.colours.light.x' });
    expect(S.readActive(deeper('[]'))).toEqual({ ok: false, code: 'text:too-deep', path: '' });
    expect(S.readActive(deeper('{}'))).toEqual({ ok: false, code: 'text:too-deep', path: '' });
  });
});

describe('visible text', () => {
  const ch = (...cps: number[]) => String.fromCodePoint(...cps);
  const exportNamed = (name: string) => JSON.stringify({ ...base('export'), name });

  it('a name or reason that looks empty is refused', () => {
    expect(S.readExport(exportNamed(ch(0x034f)))).toEqual({ ok: false, code: 'text', path: 'name' });
    expect(S.readExport(exportNamed(ch(0x3164)))).toEqual({ ok: false, code: 'text', path: 'name' });
    expect(S.readProposal(JSON.stringify({ ...base('proposal'), reason: ch(0xfe0f) }))).toEqual({ ok: false, code: 'text', path: 'reason' });
    expect(S.readExport(exportNamed(ch(0x0301, 0x0301)))).toEqual({ ok: false, code: 'text', path: 'name' });
  });

  it('every default-ignorable character is refused, also beside visible ones', () => {
    for (const cp of [0x00ad, 0x034f, 0x115f, 0x1160, 0x17b4, 0x180b, 0x180e, 0x200b, 0x200c, 0x200d, 0x2060, 0x2064, 0x3164, 0xfe00, 0xfe0f, 0xffa0, 0x1d173, 0xe0001, 0xe0100])
      expect(S.themeText(`Night${ch(cp)}`, S.NAME_MAX), cp.toString(16)).toBeNull();
  });

  it('a name needs one character that is not a space, a mark or ignorable', () => {
    expect(S.themeText(ch(0x3000), S.NAME_MAX)).toBeNull();
    expect(S.themeText(`${ch(0x0301)}a`, S.NAME_MAX)).toBe(`${ch(0x0301)}a`);
    expect(S.themeText('a', S.NAME_MAX)).toBe('a');
    expect(S.themeText('Night shift', S.NAME_MAX)).toBe('Night shift');
    expect(S.themeText('ليل هادئ', S.NAME_MAX)).toBe('ليل هادئ');
    expect(S.themeText(ch(0x1f600), S.NAME_MAX)).toBe(ch(0x1f600));
  });

  it('emoji joined with a zero-width joiner or a variation selector are refused', () => {
    expect(S.themeText(ch(0x1f468, 0x200d, 0x1f4bb), S.NAME_MAX)).toBeNull();
    expect(S.themeText(ch(0x2764, 0xfe0f), S.NAME_MAX)).toBeNull();
    expect(S.themeText(ch(0x2764), S.NAME_MAX)).toBe(ch(0x2764));
  });

  it('a blank pattern draws nothing, so it is not a visible character', () => {
    expect(S.readExport(exportNamed(ch(0x2800)))).toEqual({ ok: false, code: 'text', path: 'name' });
    expect(S.readExport(exportNamed(ch(0x2800, 0x2800, 0x2800)))).toEqual({ ok: false, code: 'text', path: 'name' });
    expect(S.readExport(exportNamed(ch(0x1d159)))).toEqual({ ok: false, code: 'text', path: 'name' });
    expect(S.readProposal(JSON.stringify({ ...base('proposal'), reason: ch(0x2800) }))).toEqual({ ok: false, code: 'text', path: 'reason' });
    expect(S.themeText(`a${ch(0x2800)}b`, S.NAME_MAX)).toBe(`a${ch(0x2800)}b`);
  });

  it('the object replacement character and the hieroglyph blanks are not visible characters either', () => {
    for (const cp of [0xfffc, 0x13441, 0x13442]) {
      expect(S.readExport(exportNamed(ch(cp))), cp.toString(16)).toEqual({ ok: false, code: 'text', path: 'name' });
      expect(S.readExport(exportNamed(ch(cp, cp, cp))), cp.toString(16)).toEqual({ ok: false, code: 'text', path: 'name' });
      expect(S.readProposal(JSON.stringify({ ...base('proposal'), reason: ch(cp) })), cp.toString(16)).toEqual({ ok: false, code: 'text', path: 'reason' });
      expect(S.themeText(`a${ch(cp)}b`, S.NAME_MAX), cp.toString(16)).toBe(`a${ch(cp)}b`);
    }
    expect(S.themeText(ch(0x2800, 0xfffc, 0x13441, 0x13442, 0x1d159), S.NAME_MAX)).toBeNull();
  });

  it('a zero-width joiner or non-joiner is kept only between letters', () => {
    const persian = ch(0x0645, 0x06cc, 0x200c, 0x062e, 0x0648, 0x0627, 0x0647, 0x0645);
    const devanagari = ch(0x0915, 0x094d, 0x200d, 0x0937);
    expect(S.themeText(persian, S.NAME_MAX)).toBe(persian);
    expect(S.themeText(devanagari, S.NAME_MAX)).toBe(devanagari);
    expect(S.readExport(exportNamed(persian)).ok).toBe(true);
    for (const refused of [
      ch(0x1f468, 0x200d, 0x1f469),
      ch(0x61, 0x200d),
      ch(0x200c, 0x61),
      ch(0x61, 0x200d, 0x31),
      ch(0x61, 0x200d, 0x200d, 0x62),
      ch(0x61, 0x200c, 0x20, 0x62),
      ch(0x31, 0x200c, 0x61),
    ])
      expect(S.themeText(refused, S.NAME_MAX), [...refused].map((c) => c.codePointAt(0)!.toString(16)).join(' ')).toBeNull();
  });
});

describe('writers keep NFC text', () => {
  it('a writer writes the NFC text its reader returns, so a read then a write gives the same bytes', () => {
    const decomposed = `Cafe${String.fromCodePoint(0x0301)}`;
    const s = seeds(lcg(9));
    const ex = S.writeExport({ kind: S.EXPORT_KIND, v: 1, name: decomposed, seeds: s })!;
    expect(ex).toContain('"name":"Café"');
    expect(ex).not.toContain(decomposed);
    const back = S.readExport(ex);
    expect(back.ok).toBe(true);
    if (back.ok) expect(S.writeExport(back.value)).toBe(ex);
    const pr = S.writeProposal({ kind: S.PROPOSAL_KIND, v: 1, name: decomposed, reason: `${decomposed} at night`, seeds: s })!;
    expect(pr).toContain('"name":"Café","reason":"Café at night"');
    const again = S.readProposal(pr);
    expect(again.ok).toBe(true);
    if (again.ok) expect(S.writeProposal(again.value)).toBe(pr);
    const record = { id: 'th_aebagbafaydqqcik', name: decomposed, rev: 1, made: 'ai' as const, seeds: s };
    expect(S.writeRecord(record)).toContain('"name":"Café"');
    expect(S.writeLibrary({ v: 1, themes: [record] })).toContain('"name":"Café"');
  });

  it('an untyped caller writing a null dark half gets the refusal the reader gives, not a throw', () => {
    const s = seeds(lcg(11));
    const p = { kind: S.PROPOSAL_KIND, v: 1, name: 'Night', reason: 'Calm', seeds: { ...s, colours: { light: s.colours.light, dark: null } } } as unknown as S.Proposal;
    expect(() => S.writeProposal(p)).not.toThrow();
    expect(S.writeProposal(p)).toBeNull();
    expect(S.readProposal(JSON.stringify(p))).toEqual({ ok: false, code: 'shape', path: 'seeds.colours.dark' });
  });
});

describe('text and ids', () => {
  it('a name is held in NFC', () => {
    expect(S.themeText('Café', S.NAME_MAX)).toBe('Café');
  });

  it('counts characters, not code units', () => {
    expect(S.themeText('😀'.repeat(S.NAME_MAX), S.NAME_MAX)).not.toBeNull();
    expect(S.themeText('😀'.repeat(S.NAME_MAX + 1), S.NAME_MAX)).toBeNull();
  });

  it('a theme id is th_ and sixteen base32 letters, from ten bytes', () => {
    expect(S.newThemeId([0, 0, 0, 0, 0, 0, 0, 0, 0, 0])).toBe('th_aaaaaaaaaaaaaaaa');
    expect(S.newThemeId([255, 255, 255, 255, 255, 255, 255, 255, 255, 255])).toBe('th_7777777777777777');
    expect(S.newThemeId([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toBe('th_aebagbafaydqqcik');
    expect(() => S.newThemeId([1, 2, 3])).toThrow();
  });
});
