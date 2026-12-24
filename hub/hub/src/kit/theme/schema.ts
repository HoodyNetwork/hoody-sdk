// The theme documents: a seed set (the only input a made theme has), a kept theme, the library of kept themes, the
// theme in use, an AI proposal and an export file. Every one is read from text through scanBounded (json.ts), then
// held to its exact shape here: every key it must have, no key it may not, each value from a closed list or a fixed
// range, colours as "#rrggbb" in lower case. A name or a reason is NFC text of a bounded length with no control,
// format, bidi, zero-width, default-ignorable, private-use or unassigned character (a zero-width joiner or
// non-joiner only between letters), no space at either end, and at least one visible character; it is only ever
// shown as text. What a reader returns is built fresh from known keys,
// never the parsed object. A writer writes a document in one key order, reads its own text back and writes what the
// reader returned, so nothing is kept that a reader would refuse and a read then write gives the same bytes. Pure:
// nothing runs at load.
import { scanBounded, type JsonValue, type TextKind, type TextRefusal } from './json';

/** The twelve colour roles of one mode. */
export const ROLES = ['ground', 'sidebar', 'card', 'raised', 'fill', 'ink', 'muted', 'line', 'accent', 'onAccent', 'link', 'ok'] as const;
export type Role = (typeof ROLES)[number];
export type Colours = Record<Role, string>;

export const CORNERS = ['cut', 'square', 'round'] as const;
/** The corner radius in px, read only when the corner is round (whole numbers). */
export const RADIUS = { least: 2, most: 12 } as const;
/** The line weight in px: Hoody's 1 or heavier. */
export const LINE_WEIGHTS = [1, 1.5, 2] as const;
/** The type scale over Hoody's sizes: 1.00 to 1.25 in steps of 0.05. */
export const SCALES = [1, 1.05, 1.1, 1.15, 1.2, 1.25] as const;
export const FACES = ['geist', 'geist-mono', 'oxanium'] as const;
export const DENSITIES = ['regular', 'roomy'] as const;
export const MOTIONS = ['full', 'calm', 'none'] as const;
export const DEPTHS = ['flat', 'soft'] as const;
/** How the current page's row and tab are marked. */
export const NAV_PICKS = ['plate', 'solid'] as const;
/** The top bar's ground. */
export const HEADER_GROUNDS = ['card', 'ground'] as const;
/** How a kept theme was made. */
export const MADE = ['ai', 'editor', 'import', 'picture'] as const;

export const NAME_MAX = 32;
export const REASON_MAX = 200;
export const LIBRARY_MAX = 12;
export const REV_MAX = 1000000000;
export const PROPOSAL_KIND = 'hub_theme_proposal';
export const EXPORT_KIND = 'hoody-hub-theme';

export interface ThemeSeeds {
  v: 1;
  colours: { light: Colours; dark: Colours };
  shape: { corner: (typeof CORNERS)[number]; radius: number; lineWeight: (typeof LINE_WEIGHTS)[number] };
  type: { scale: (typeof SCALES)[number]; head: (typeof FACES)[number]; text: (typeof FACES)[number] };
  density: (typeof DENSITIES)[number];
  motion: (typeof MOTIONS)[number];
  depth: (typeof DEPTHS)[number];
  layout: { navPick: (typeof NAV_PICKS)[number]; headerGround: (typeof HEADER_GROUNDS)[number] };
}

/** A proposal's seeds: the dark colours and either layout key may be left out (filled in before any check). */
export interface ProposalSeeds extends Omit<ThemeSeeds, 'colours' | 'layout'> {
  colours: { light: Colours; dark?: Colours };
  layout: { navPick?: (typeof NAV_PICKS)[number]; headerGround?: (typeof HEADER_GROUNDS)[number] };
}

export interface ThemeRecord {
  id: string;
  name: string;
  rev: number;
  made: (typeof MADE)[number];
  seeds: ThemeSeeds;
}
export interface Library {
  v: 1;
  themes: ThemeRecord[];
}
export interface Active {
  v: 1;
  on: boolean;
  id: string;
  seeds: ThemeSeeds;
}
export interface Proposal {
  kind: typeof PROPOSAL_KIND;
  v: 1;
  name: string;
  reason: string;
  seeds: ProposalSeeds;
}
export interface ExportFile {
  kind: typeof EXPORT_KIND;
  v: 1;
  name: string;
  seeds: ThemeSeeds;
}

/** Why a document is refused: its text (`text:<refusal>`, json.ts), or its shape at `path`. shape: not an object or
 *  list where one must be, a key missing or not allowed; version: v is not 1; kind: the kind string is wrong; colour:
 *  not "#rrggbb" in lower case; enum: not one of its list; range: a number out of its range or step; text: a name or
 *  reason that breaks the text rule; id: not a theme id; count: more themes than the library holds; duplicate-id: two
 *  kept themes share an id. */
export type SchemaCode = `text:${TextRefusal}` | 'shape' | 'version' | 'kind' | 'colour' | 'enum' | 'range' | 'text' | 'id' | 'count' | 'duplicate-id';
export type Read<T> = { ok: true; value: T } | { ok: false; code: SchemaCode; path: string };

const COLOUR = /^#[0-9a-f]{6}$/;
const THEME_ID = /^th_[a-z2-7]{16}$/;
/** Refused anywhere in a name or reason: every control, format, surrogate, private-use and unassigned code point, the
 *  line and paragraph separators, and (written out, whatever the engine's Unicode tables) the bidi marks, embeddings,
 *  overrides and isolates, the zero-width characters and the byte-order mark (the two JOINERS only outside a word). */
const REFUSED_CLASSES = /[\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u;
/** A character a reader sees: not white space, not default-ignorable, not a combining mark, and not one of
 *  BLANK_POINTS. A name or reason needs one (a filler, a joiner, a blank pattern or marks alone look empty). */
const VISIBLE = /^[^\p{White_Space}\p{Default_Ignorable_Code_Point}\p{M}]$/u;
/** Drawn blank though they are neither white space nor ignorable: the braille pattern blank, the musical null
 *  notehead, the object replacement character and the two Egyptian hieroglyph full and half blanks. A list like this
 *  cannot be complete (what draws blank depends on the font), so a screen that shows a name still needs its own
 *  fallback for a name that draws nothing. */
const BLANK_POINTS: readonly number[] = [0x2800, 0x1d159, 0xfffc, 0x13441, 0x13442];
/** The zero-width non-joiner and joiner, which some scripts need inside a word (Persian, the Indic scripts). Each is
 *  kept only between letters: after a letter or a combining mark and before a letter. Anywhere else (an emoji
 *  sequence, the end of a name) it is refused like every other default-ignorable character. */
const JOINERS: readonly number[] = [0x200c, 0x200d];
const LETTER = /^\p{L}$/u;
const LETTER_OR_MARK = /^[\p{L}\p{M}]$/u;
/** The same marks by code point range (inclusive), so no invisible character is written in this file. */
const REFUSED_POINTS: readonly (readonly [number, number])[] = [
  [0x061c, 0x061c],
  [0x200b, 0x200f],
  [0x202a, 0x202e],
  [0x2060, 0x2069],
  [0xfeff, 0xfeff],
];
const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';

class Refused {
  readonly code: SchemaCode;
  readonly path: string;
  constructor(code: SchemaCode, path: string) {
    this.code = code;
    this.path = path;
  }
}

type Obj = { readonly [key: string]: JsonValue };

/** A key's path under its parent's ('' is the document itself). */
const at = (path: string, key: string): string => (path ? `${path}.${key}` : key);

const isObject = (v: JsonValue | undefined): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The value as an object holding exactly the required keys and none but the optional ones. */
function object(v: JsonValue | undefined, path: string, required: readonly string[], optional: readonly string[] = []): Obj {
  if (!isObject(v)) throw new Refused('shape', path);
  for (const k of required) if (!(k in v)) throw new Refused('shape', at(path, k));
  for (const k of Object.keys(v)) if (!required.includes(k) && !optional.includes(k)) throw new Refused('shape', at(path, k));
  return v;
}

function oneOf<T extends string | number | boolean>(v: JsonValue | undefined, list: readonly T[], path: string): T {
  if ((typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') || !list.includes(v as T)) throw new Refused('enum', path);
  return v as T;
}

function version(v: JsonValue | undefined, path: string): 1 {
  if (v !== 1) throw new Refused('version', path);
  return 1;
}

function colours(v: JsonValue | undefined, path: string): Colours {
  const o = object(v, path, ROLES);
  const out = {} as Colours;
  for (const role of ROLES) {
    const c = o[role];
    if (typeof c !== 'string' || !COLOUR.test(c)) throw new Refused('colour', at(path, role));
    out[role] = c;
  }
  return out;
}

/** A name or a reason, NFC, or null when it breaks the text rule. */
export function themeText(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const s = v.normalize('NFC');
  const chars = [...s];
  if (chars.length < 1 || chars.length > max || s.trim() !== s) return null;
  let visible = false;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    const cp = ch.codePointAt(0)!;
    if (JOINERS.includes(cp)) {
      if (i > 0 && i < chars.length - 1 && LETTER_OR_MARK.test(chars[i - 1]!) && LETTER.test(chars[i + 1]!)) continue;
      return null;
    }
    if (REFUSED_CLASSES.test(ch) || REFUSED_POINTS.some(([from, to]) => cp >= from && cp <= to)) return null;
    if (VISIBLE.test(ch) && !BLANK_POINTS.includes(cp)) visible = true;
  }
  return visible ? s : null;
}

function text(v: JsonValue | undefined, max: number, path: string): string {
  const s = themeText(v, max);
  if (s === null) throw new Refused('text', path);
  return s;
}

function themeId(v: JsonValue | undefined, path: string): string {
  if (typeof v !== 'string' || !THEME_ID.test(v)) throw new Refused('id', path);
  return v;
}

/** The parts every seed set holds whole (all but the colours and the layout). */
function seedParts(o: Obj, path: string): Omit<ThemeSeeds, 'colours' | 'layout'> {
  const v = version(o.v, at(path, 'v'));
  const sp = at(path, 'shape');
  const shape = object(o.shape, sp, ['corner', 'radius', 'lineWeight']);
  const corner = oneOf(shape.corner, CORNERS, at(sp, 'corner'));
  const radius = shape.radius;
  if (typeof radius !== 'number' || !Number.isInteger(radius) || radius < RADIUS.least || radius > RADIUS.most) throw new Refused('range', at(sp, 'radius'));
  if (typeof shape.lineWeight !== 'number' || !LINE_WEIGHTS.includes(shape.lineWeight as (typeof LINE_WEIGHTS)[number])) throw new Refused('range', at(sp, 'lineWeight'));
  const tp = at(path, 'type');
  const type = object(o.type, tp, ['scale', 'head', 'text']);
  if (typeof type.scale !== 'number' || !SCALES.includes(type.scale as (typeof SCALES)[number])) throw new Refused('range', at(tp, 'scale'));
  return {
    v,
    shape: { corner, radius, lineWeight: shape.lineWeight as (typeof LINE_WEIGHTS)[number] },
    type: { scale: type.scale as (typeof SCALES)[number], head: oneOf(type.head, FACES, at(tp, 'head')), text: oneOf(type.text, FACES, at(tp, 'text')) },
    density: oneOf(o.density, DENSITIES, at(path, 'density')),
    motion: oneOf(o.motion, MOTIONS, at(path, 'motion')),
    depth: oneOf(o.depth, DEPTHS, at(path, 'depth')),
  };
}

const SEED_KEYS = ['v', 'colours', 'shape', 'type', 'density', 'motion', 'depth', 'layout'] as const;

function seeds(v: JsonValue | undefined, path: string): ThemeSeeds {
  const o = object(v, path, SEED_KEYS);
  const parts = seedParts(o, path);
  const cp = at(path, 'colours');
  const lp = at(path, 'layout');
  const c = object(o.colours, cp, ['light', 'dark']);
  const light = colours(c.light, at(cp, 'light'));
  const dark = colours(c.dark, at(cp, 'dark'));
  const layout = object(o.layout, lp, ['navPick', 'headerGround']);
  return {
    v: parts.v,
    colours: { light, dark },
    shape: parts.shape,
    type: parts.type,
    density: parts.density,
    motion: parts.motion,
    depth: parts.depth,
    layout: { navPick: oneOf(layout.navPick, NAV_PICKS, at(lp, 'navPick')), headerGround: oneOf(layout.headerGround, HEADER_GROUNDS, at(lp, 'headerGround')) },
  };
}

function proposalSeeds(v: JsonValue | undefined, path: string): ProposalSeeds {
  const o = object(v, path, SEED_KEYS);
  const parts = seedParts(o, path);
  const cp = at(path, 'colours');
  const lp = at(path, 'layout');
  const c = object(o.colours, cp, ['light'], ['dark']);
  const out: ProposalSeeds = { v: parts.v, colours: { light: colours(c.light, at(cp, 'light')) }, shape: parts.shape, type: parts.type, density: parts.density, motion: parts.motion, depth: parts.depth, layout: {} };
  if ('dark' in c) out.colours.dark = colours(c.dark, at(cp, 'dark'));
  const layout = object(o.layout, lp, [], ['navPick', 'headerGround']);
  if ('navPick' in layout) out.layout.navPick = oneOf(layout.navPick, NAV_PICKS, at(lp, 'navPick'));
  if ('headerGround' in layout) out.layout.headerGround = oneOf(layout.headerGround, HEADER_GROUNDS, at(lp, 'headerGround'));
  return out;
}

function record(v: JsonValue | undefined, path: string): ThemeRecord {
  const o = object(v, path, ['id', 'name', 'rev', 'made', 'seeds']);
  const id = themeId(o.id, at(path, 'id'));
  const name = text(o.name, NAME_MAX, at(path, 'name'));
  const rev = o.rev;
  if (typeof rev !== 'number' || !Number.isInteger(rev) || rev < 1 || rev > REV_MAX) throw new Refused('range', at(path, 'rev'));
  return { id, name, rev, made: oneOf(o.made, MADE, at(path, 'made')), seeds: seeds(o.seeds, at(path, 'seeds')) };
}

/** Read text of one kind and hold it to its shape. */
function readAs<T>(raw: unknown, kind: TextKind, shape: (v: JsonValue) => T): Read<T> {
  const scanned = scanBounded(raw, kind);
  if (!scanned.ok) return { ok: false, code: `text:${scanned.refusal}`, path: '' };
  try {
    return { ok: true, value: shape(scanned.value) };
  } catch (e) {
    if (e instanceof Refused) return { ok: false, code: e.code, path: e.path };
    throw e;
  }
}

export const readSeeds = (raw: unknown): Read<ThemeSeeds> => readAs(raw, 'seeds', (v) => seeds(v, ''));

export const readRecord = (raw: unknown): Read<ThemeRecord> => readAs(raw, 'record', (v) => record(v, ''));

export function readLibrary(raw: unknown): Read<Library> {
  return readAs(raw, 'library', (v) => {
    const o = object(v, '', ['v', 'themes']);
    version(o.v, 'v');
    const list = o.themes;
    if (!Array.isArray(list)) throw new Refused('shape', 'themes');
    if (list.length > LIBRARY_MAX) throw new Refused('count', 'themes');
    const themes = list.map((t, i) => record(t, `themes.${i}`));
    const ids = new Set<string>();
    themes.forEach((t, i) => {
      if (ids.has(t.id)) throw new Refused('duplicate-id', `themes.${i}.id`);
      ids.add(t.id);
    });
    return { v: version(o.v, 'v'), themes };
  });
}

export function readActive(raw: unknown): Read<Active> {
  return readAs(raw, 'active', (v) => {
    const o = object(v, '', ['v', 'on', 'id', 'seeds']);
    if (typeof o.on !== 'boolean') throw new Refused('enum', 'on');
    return { v: version(o.v, 'v'), on: o.on, id: themeId(o.id, 'id'), seeds: seeds(o.seeds, 'seeds') };
  });
}

export function readProposal(raw: unknown): Read<Proposal> {
  return readAs(raw, 'proposal', (v) => {
    const o = object(v, '', ['kind', 'v', 'name', 'reason', 'seeds']);
    if (o.kind !== PROPOSAL_KIND) throw new Refused('kind', 'kind');
    return { kind: PROPOSAL_KIND, v: version(o.v, 'v'), name: text(o.name, NAME_MAX, 'name'), reason: text(o.reason, REASON_MAX, 'reason'), seeds: proposalSeeds(o.seeds, 'seeds') };
  });
}

export function readExport(raw: unknown): Read<ExportFile> {
  return readAs(raw, 'export', (v) => {
    const o = object(v, '', ['kind', 'v', 'name', 'seeds']);
    if (o.kind !== EXPORT_KIND) throw new Refused('kind', 'kind');
    return { kind: EXPORT_KIND, v: version(o.v, 'v'), name: text(o.name, NAME_MAX, 'name'), seeds: seeds(o.seeds, 'seeds') };
  });
}

// ── Writing ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** One mode's colours in role order. A value that is not an object (an untyped caller's null) is written as it is, so
 *  the reader refuses it and the writer returns null rather than throwing. */
const coloursOut = (c: Colours): Colours => {
  if (typeof c !== 'object' || c === null) return c;
  const out = {} as Colours;
  for (const role of ROLES) out[role] = c[role];
  return out;
};

/** A seed set in the one key order (the proposal form keeps only the keys it holds). */
function seedsOut(s: ThemeSeeds | ProposalSeeds): object {
  const layout: Record<string, string> = {};
  if (s.layout.navPick !== undefined) layout.navPick = s.layout.navPick;
  if (s.layout.headerGround !== undefined) layout.headerGround = s.layout.headerGround;
  const c: Record<string, Colours> = { light: coloursOut(s.colours.light) };
  if (s.colours.dark !== undefined) c.dark = coloursOut(s.colours.dark);
  return {
    v: s.v,
    colours: c,
    shape: { corner: s.shape.corner, radius: s.shape.radius, lineWeight: s.shape.lineWeight },
    type: { scale: s.type.scale, head: s.type.head, text: s.type.text },
    density: s.density,
    motion: s.motion,
    depth: s.depth,
    layout,
  };
}

const recordOut = (r: ThemeRecord): object => ({ id: r.id, name: r.name, rev: r.rev, made: r.made, seeds: seedsOut(r.seeds) });

/** The document's text as its reader returns it (names NFC), or null when the reader of its kind would refuse it. */
function written<T>(doc: T, out: (d: T) => object, read: (raw: unknown) => Read<T>): string | null {
  const back = read(JSON.stringify(out(doc)));
  return back.ok ? JSON.stringify(out(back.value)) : null;
}

const libraryOut = (l: Library): object => ({ v: l.v, themes: l.themes.map(recordOut) });
const activeOut = (a: Active): object => ({ v: a.v, on: a.on, id: a.id, seeds: seedsOut(a.seeds) });
const proposalOut = (p: Proposal): object => ({ kind: p.kind, v: p.v, name: p.name, reason: p.reason, seeds: seedsOut(p.seeds) });
const exportOut = (e: ExportFile): object => ({ kind: e.kind, v: e.v, name: e.name, seeds: seedsOut(e.seeds) });

export const writeSeeds = (s: ThemeSeeds): string | null => written(s, seedsOut, readSeeds);
export const writeRecord = (r: ThemeRecord): string | null => written(r, recordOut, readRecord);
export const writeLibrary = (l: Library): string | null => written(l, libraryOut, readLibrary);
export const writeActive = (a: Active): string | null => written(a, activeOut, readActive);
export const writeProposal = (p: Proposal): string | null => written(p, proposalOut, readProposal);
export const writeExport = (e: ExportFile): string | null => written(e, exportOut, readExport);

/** A new theme id from ten random bytes the caller draws (crypto.getRandomValues), so this module stays pure. */
export function newThemeId(bytes: ArrayLike<number>): string {
  if (bytes.length < 10) throw new RangeError('a theme id needs ten random bytes');
  let bits = 0;
  let value = 0;
  let out = 'th_';
  for (let i = 0; i < 10; i++) {
    value = (value << 8) | (bytes[i]! & 0xff);
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    value &= (1 << bits) - 1;
  }
  return out;
}
