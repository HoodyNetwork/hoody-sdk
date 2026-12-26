// What the `hoody` program and the dashboard agent ask of a theme document: the catalogue in words, worked examples, a
// check that names every fault at once with what is allowed there, the Home drawn as text, and changes. Bundled into the
// program (`hoody hub theme`), so the program and the Hub read a document with the same code. All words here are read by
// a model or on a command line, never shown in the Hub.
//
// Pure: a value in, a value out. The JSON is agreed in one page (the program's own help names the actions).
import { ratio } from '../colour';
import { HOODY_SEEDS, type Mode } from '../derive';
import { rgbOf } from '../lab';
import { lookNoteLine, lookNotes, READS_WELL, type LookNoteCode } from '../look/contrast';
import { CORNERS, DEPTHS, FACES, LINE_WEIGHTS, RADIUS, ROLES, SCALES, type Role } from '../schema';
import { CURRENT, SIZE_CLASSES, SPACINGS, TOKENS, ZONE_IDS, blockOf, type SizeClass } from './catalogue';
import { DOCUMENT_CONTRACT, type ContractNode } from './contract';
import { dashboardExamples } from './examples';
import { applyChanges, differences } from './patch';
import { canonicalSize, readProposal } from './read';
import { dashboardRows, homePair, type PlacedCard } from '../../tiles/rows.pure';
import { branchFor, completeDocument, FRAMES, homeSlots, isObj, plainTrack, plainTracks, shortenUsual, USUAL } from './short';
import {
  ACTIONS, ACTION_IDS, ACTION_MEANINGS, COMPUTER_LISTS, COMPUTER_NUMBERS, COMPUTER_STATES, EXAMPLE_LIMITS, NO_FULL_LENGTH, OWN_EVERY, OWN_IDS, OWN_READ, OWN_SHAPES, SOURCE_MEANINGS, STATES,
  TILE_KINDS, TILE_LIMITS, kindOf, type ActionId, type OwnShape, type TileKind,
} from './tiles';
import { copyJson, type Json, type V3Code } from './walk';

type O = Record<string, Json>;
/** The parts of the catalogue, `nav` and `look` by their keys in the document, and what stands in each. */
const PART_HOLDS = {
  tiles: 'the kinds of tiles, their sizes, the buttons and own data',
  sources: 'what a tile can read from the Hub, a computer or an own script',
  cards: 'the Hub\'s own cards, for Home',
  nav: 'the menu and the bar at the bottom of a phone',
  frame: 'the frame around the page, with or without a menu',
  look: 'colours, the size of the letters, spacing and shapes',
  pages: 'the other pages of the Hub',
} as const;
export type Part = keyof typeof PART_HOLDS;
export const PARTS = Object.keys(PART_HOLDS) as readonly Part[];
const FAULTS_MAX = 20;
const ALLOWED_MAX = 40;

export interface Fault {
  path: string;
  problem: string;
  allowed?: Json;
}
export interface Warning {
  path: string;
  says: string;
  needs?: string;
}

// ---------------------------------------------------------------- the document in words

/** A path as the changes take it: dots, and a tile, an own entry or a placed block by its name instead of its number. */
function spoken(doc: Json, path: string): string {
  let at: Json | undefined = doc;
  return path.split('/').filter((p) => p !== '').map((p) => {
    let name = p;
    if (Array.isArray(at)) {
      at = at[Number(p)];
      if (isObj(at) && typeof (at.id ?? at.block) === 'string') name = (at.id ?? at.block) as string;
    } else at = isObj(at) ? at[p] : undefined;
    return name;
  }).join('.');
}

const valueAt = (doc: Json, path: string): Json | undefined =>
  path.split('/').filter((p) => p !== '').reduce<Json | undefined>((at, p) => (Array.isArray(at) ? at[Number(p)] : isObj(at) && Object.hasOwn(at, p) ? at[p] : undefined), doc);

/** The contract's node at a path of a document. */
function nodeAt(doc: Json, path: string): ContractNode | null {
  let n: ContractNode | null = DOCUMENT_CONTRACT;
  let at: Json | undefined = doc;
  for (const p of path.split('/').filter((x) => x !== '')) {
    if (n === null) return null;
    if (n.kind === 'list') n = n.items;
    else if (n.kind === 'map') n = n.value;
    else if (n.kind === 'object' || n.kind === 'choice') n = isObj(at) ? (branchFor(n, at)?.keys[p] ?? null) : null;
    else if (n.kind !== 'idlist') return null;
    at = Array.isArray(at) ? at[Number(p)] : isObj(at) ? at[p] : undefined;
  }
  return n;
}

/** What a node takes: a list of values, or words. */
function allowed(n: ContractNode): Json {
  switch (n.kind) {
    case 'const': return [n.value];
    case 'enum': return n.values.length > ALLOWED_MAX ? [...n.values.slice(0, ALLOWED_MAX), `and ${n.values.length - ALLOWED_MAX} more: see catalogue`] : [...n.values];
    case 'idlist': return `a list of at most ${n.maxItems} of: ${n.values.slice(0, ALLOWED_MAX).join(', ')}`;
    case 'colour': return 'a colour written "#rrggbb"';
    case 'range': return `a number from ${n.min} to ${n.max}${n.step === 1 ? '' : ` in steps of ${n.step}`}`;
    case 'text': return `plain text, ${n.allowEmpty ? 0 : 1} to ${n.max} characters, no markup and no links`;
    case 'list': return `a list of at most ${n.maxItems}`;
    case 'map': return `an object with any of the keys ${n.keys.join(', ')}`;
    case 'json': return `an object with keys of your own, at most ${n.maxBytes} bytes`;
    // A row or column of the frame is written as its plain word (short.ts plainTrack).
    case 'object': if (Object.keys(n.keys).length === 1 && (n.keys.token ?? n.keys.runtime)) return allowed((n.keys.token ?? n.keys.runtime)!);
      return `an object with the keys ${Object.keys(n.keys).join(', ')}`;
    case 'choice': return n.options.map((o) => { const a = allowed(o); return Array.isArray(a) ? a.map((x) => JSON.stringify(x)).join(' or ') : (a as string); });
  }
}

/** Hoody's own colours, for examples and to read on behind a wrong one. */
const OURS = HOODY_SEEDS.colours;
const NOT_PLAIN = 'is empty, too long or not plain text';
const CURRENCY = 'three capital letters, such as "EUR"';
const WORDS: Partial<Record<V3Code, string>> = {
  enum: 'is not one of the values allowed here',
  colour: 'is not a colour',
  range: 'is outside the range',
  text: NOT_PLAIN,
  count: 'has too many entries',
  duplicate: 'is there twice',
  id: 'is not in the catalogue',
  place: 'may not stand here',
  size: 'is a size this one does not take',
  shell: 'gives a frame whose areas do not fit, or leaves the page no room',
  'account-reach': 'leaves no way to the account: keep "account" in the top bar, or the Account entry in a menu that is drawn',
  required: 'must be there: it shows a state the person has to see',
  tile: 'has no place on the page, or nothing to show',
  field: 'is not a field name: letters, digits, "_" and "-", steps joined by dots, "*" for every item of a list',
  link: 'is not an address a theme may hold: a public host and path without "https://", no port, no question mark, never a computer of the person',
  version: 'is a version this program does not know',
  'code:markup': 'holds markup', 'code:scheme': 'holds a link', 'code:css': 'holds CSS',
};

/** The shapes no tile reads by itself: such an entry takes no time in "every". */
const OWN_IDLE: readonly string[] = OWN_SHAPES.filter((s) => !OWN_READ.includes(s));

const shown = (v: Json | undefined): string => {
  const s = JSON.stringify(Array.isArray(v) ? v.map(plainTrack) : v) ?? '';
  return s.length > 60 ? `${s.slice(0, 57)}...` : s;
};

/** A place in the example answer of an own entry: 1 the example itself, 2 the entry's number, 3 what lies below it. */
const EXAMPLE_AT = /^(\/own\/(\d+)\/example)(\/.*)?$/;
/** The words a computer's example takes, as its tiles read them. */
const COMPUTER_WORDS: readonly string[] = [...COMPUTER_STATES, ...COMPUTER_NUMBERS, ...COMPUTER_LISTS];

/** What the tiles read of one own entry: fields of its answer, or words of its computer. */
const readsOfEntry = (doc: Json, id: string): string[] =>
  readsOf(isObj(doc) ? doc.tiles : undefined).flatMap((r) => [`${id}.`, `${id} (computer): `].flatMap((start) => (r.startsWith(start) ? [r.slice(start.length)] : [])));

/** What is wrong in an example answer (example.ts gives the codes). The contract leaves its keys open, so the words are here. */
function exampleFault(doc: Json, code: V3Code, path: string, at: RegExpExecArray): Fault {
  const entry = valueAt(doc, `/own/${at[2]!}`) as O;
  const v = valueAt(doc, path);
  const whole = at[3] === undefined;
  const computer = entry.shape === 'computer';
  const fault = (problem: string, takes: Json): Fault => ({ path: spoken(doc, path), problem: v === undefined ? problem : `${shown(v)} ${problem}`, allowed: takes });
  if (code === 'enum') return whole ? fault(`is an example, and nothing is shown from one for the shape ${String(entry.shape)}`, ['none']) : fault(WORDS.enum!, [...STATES]);
  if (code === 'size') return fault('is too long or too deep for an example', `at most ${EXAMPLE_LIMITS.bytes} bytes for one entry, ${EXAMPLE_LIMITS.levels} lists and objects inside each other, ${EXAMPLE_LIMITS.rows} programs: a few rows are enough`);
  if (code === 'field' && v === undefined) {
    // Below a list it is a field of its rows; else all the tiles read is named at once, so one more draft repairs it.
    return fault('is missing in the example, and a tile reads it', at[3]!.split('/').length > 2 ? 'at least one row that has it' : ['all of these:', ...readsOfEntry(doc, String(entry.id))]);
  }
  if (code === 'field') return fault('stands under a name an example does not take', computer ? [...COMPUTER_WORDS] : `letters, digits, "_" and "-", up to ${EXAMPLE_LIMITS.key} characters, no dot`);
  if (code === 'range') return fault(WORDS.range!, !computer ? 'a number written without an exponent' : path.includes('/programs.') ? `a whole number from 0 to ${EXAMPLE_LIMITS.programs}` : 'a number from 0 to 100');
  if (code === 'shape') {
    if (whole) return fault('is not one object', computer ? `an object with the keys ${COMPUTER_WORDS.join(', ')}, those the tiles read` : 'one object, as the script would answer');
    if (computer) return fault('has the wrong form', path.includes('/programs') && !path.includes('/programs.') ? `a list of at most ${EXAMPLE_LIMITS.rows} programs, each {"name":"Web shop","state":"fine"}` : 'a number');
    return fault('has the wrong form', v === null ? 'a value; a key without one is left out' : 'a list of objects with at least one row: a tile reads rows here');
  }
  return fault(WORDS[code] ?? NOT_PLAIN, `plain text, 1 to ${EXAMPLE_LIMITS.text} characters, no markup and no links`);
}

function explain(doc: Json, code: V3Code, path: string): Fault {
  const example = EXAMPLE_AT.exec(path);
  if (example) return exampleFault(doc, code, path, example);
  const where = spoken(doc, path);
  if (code === 'text:too-big') return { path: where, problem: `the document is ${canonicalSize(doc)} bytes, over the limit: use fewer tiles or shorter texts` };
  if (code.startsWith('text:')) return { path: where, problem: `the text cannot be read (${code.slice(5)})` };
  const up = path.slice(0, path.lastIndexOf('/'));
  const key = path.slice(up.length + 1);
  const parent = valueAt(doc, up);
  const n = nodeAt(doc, path);
  const v = valueAt(doc, path);
  if (path === '/layout/shell' && typeof v === 'string') return { path: where, problem: `${shown(v)} is no frame`, allowed: ['default', ...Object.keys(FRAMES), 'or a frame of its own: catalogue, part frame'] };
  if (v === USUAL && Array.isArray(parent)) return { path: where, problem: '"usual" stands once, and only in the cards of Home: it is every usual card that is not named there' };
  if (code === 'shape' && isObj(parent)) {
    const pn = nodeAt(doc, up);
    const keys = pn ? Object.keys(branchFor(pn, parent)?.keys ?? {}) : [];
    const isTile = /^\/tiles\/\d+$/.test(up);
    if (!Object.hasOwn(parent, key)) {
      if (isTile && !kindOf(parent)) return { path: spoken(doc, up), problem: 'names no kind of tile', allowed: [...TILE_KINDS] };
      return { path: where, problem: 'is missing', ...(n ? { allowed: allowed(n) } : {}) };
    }
    if (!n) return { path: where, problem: isTile && !kindOf(parent) ? 'is no kind of tile' : 'is a key that does not exist here', allowed: isTile ? ['id', 'title', ...TILE_KINDS] : keys };
  }
  if (code === 'tile') {
    const tile = /^\/tiles\/\d+$/.test(path);
    return { path: where, problem: tile ? 'has no place: put {"block":"<its id>","size":"m"} into the cards of Home' : key === 'block' ? `${shown(v)} is a place, but there is no such tile in "tiles"` : 'is empty: it needs at least one entry' };
  }
  if (code === 'source') {
    if (/^\/own\/\d+$/.test(path)) return { path: where, problem: 'is read by no tile: let a tile read it, or take it out' };
    const want = wantedShape(key, parent);
    const own = (isObj(doc) && Array.isArray(doc.own) ? doc.own : []) as O[];
    const had = own.find((o) => o.id === v);
    return {
      path: where, problem: had ? `${shown(v)} has the shape ${String(had.shape)}, here one of the shape ${want} is needed` : `${shown(v)} is not in "own"`,
      allowed: [...own.filter((o) => o.shape === want && o.says !== SPARE).map((o) => o.id!), `or a new entry in "own" with "shape":"${want}"`],
    };
  }
  if ((code === 'id' || code === 'enum') && key === 'block' && path.startsWith('/layout/pages/home/')) return { path: where, problem: `${shown(v)} is no card and no tile`, allowed: ['tile-1 to tile-24, each with its entry in "tiles"', ...Object.keys(CARDS)] };
  if (code === 'enum' && key === 'every' && isObj(parent) && OWN_IDLE.includes(String(parent.shape))) return { path: where, problem: `is a time, but nothing reads an entry of the shape ${String(parent.shape)} by itself`, allowed: ['default'] };
  if (code === 'range' && key === 'most' && v === 'default') return { path: where, problem: 'is missing: this value has no full length of its own', allowed: 'the number at which the meter is full' };
  if (code === 'text' && key === 'unit' && isObj(parent) && parent.as === 'money') return { path: where, problem: `${shown(v)} is no currency: an amount of money needs one`, allowed: CURRENCY };
  if (code === 'size' || code === 'place') {
    const b = blockOf(CURRENT, String(code === 'size' ? valueAt(doc, `${up}/block`) : v));
    if (b) return { path: where, problem: `${shown(v)} ${WORDS[code]}`, allowed: code === 'size' ? [...b.sizes] : `${b.page}, ${b.at.join(' or ')}, slot ${b.slots.join(' or ')}` };
  }
  return { path: where, problem: `${v === undefined ? '' : `${shown(v)} `}${WORDS[code] ?? 'has the wrong form'}`, ...(n && !['tile', 'source', 'field', 'link', 'duplicate', 'shell', 'account-reach'].includes(code) ? { allowed: allowed(n) } : {}) };
}

// ---------------------------------------------------------------- every fault at once

/** A value the node takes, to read on behind a fault. Never leaves this file. */
function anyValue(n: ContractNode): Json {
  switch (n.kind) {
    case 'const': return n.value;
    case 'enum': return n.values[0]!;
    case 'colour': return OURS.light.ink;
    case 'range': return n.min;
    case 'text': return 'x';
    case 'idlist': case 'list': return [];
    case 'json': return {};
    case 'choice': return anyValue(n.options[0]!);
    case 'map': return Object.fromEntries(n.keys.map((key) => [key, anyValue(n.value)]));
    case 'object': return Object.fromEntries(Object.entries(n.keys).map(([key, c]) => [key, anyValue(c)]));
  }
}

/** The shape the own entry named under `key` must have. */
const wantedShape = (key: string, parent: Json | undefined): OwnShape => (key === 'from' ? 'values' : key === 'computer' ? 'computer' : key === 'on' && isObj(parent) ? ACTIONS[parent.do as ActionId] : 'page');
/** `says` of an own entry that only the reading on behind a fault put in. */
const SPARE = 'spare-entry-of-the-check';

/** Puts something readable where the fault is, so the reader comes to the next one. false: it cannot go on. */
function readOn(doc: O, code: V3Code, path: string): boolean {
  const example = EXAMPLE_AT.exec(path);
  if (example) { (valueAt(doc, `/own/${example[2]!}`) as O).example = 'none'; return true; }
  const up = path.slice(0, path.lastIndexOf('/'));
  const key = path.slice(up.length + 1);
  const parent = valueAt(doc, up);
  if (path === '' || parent === undefined) return false;
  const set = (v: Json): boolean => {
    if (Array.isArray(parent)) parent[Number(key)] = v;
    else if (isObj(parent)) parent[key] = v;
    else return false;
    return true;
  };
  if (Array.isArray(parent) && parent[Number(key)] === USUAL) { parent.splice(0, parent.length, ...parent.filter((x) => x !== USUAL)); return true; }
  const m = /^(.*)\/(\d+)\/block$/.exec(path);
  if (m && ['id', 'enum', 'place', 'duplicate', 'tile'].includes(code)) {
    (valueAt(doc, m[1]!) as Json[]).splice(Number(m[2]), 1);
    return true;
  }
  if (code === 'duplicate' && Array.isArray(parent)) { parent.splice(Number(key), 1); return true; }
  if (code === 'size') return set('default');
  if (code === 'field') return set('x');
  if (code === 'link') return set('example.com');
  if (key === 'every') return set('default');
  // Any value the contract takes could be refused again here: "default" has no full length, "x" is no currency.
  if (key === 'most') return set(100);
  if (key === 'unit') return set('EUR');
  if (code === 'shell' || code === 'account-reach') { (doc.layout as O).shell = 'default'; return true; }
  if (code === 'source') {
    const own = doc.own as O[];
    if (/^\/own\/\d+$/.test(path)) { own.splice(Number(key), 1); return true; }
    const id = valueAt(doc, path);
    const shape = wantedShape(key, parent);
    if (!own.some((o) => o.id === id)) { own.push({ id: id!, says: 'x', shape, every: 'default' }); return true; }
    // The entry has another shape, which may be right for the other tiles: this one reads a spare entry from here on.
    const spare = own.find((o) => o.says === SPARE && o.shape === shape)?.id ?? OWN_IDS.find((x) => !own.some((o) => o.id === x));
    if (spare === undefined) return false;
    if (!own.some((o) => o.id === spare)) own.push({ id: spare, says: SPARE, shape, every: 'default' });
    return set(spare);
  }
  if (key === 'do' && isObj(parent)) {
    // The button is judged further as one that fits its entry, so a wrong name brings no second fault.
    const shape = (doc.own as O[]).find((o) => isObj(o) && o.id === parent.on)?.shape;
    return set(ACTION_IDS.find((a) => ACTIONS[a] === shape) ?? ACTION_IDS[0]!);
  }
  if (code === 'tile') {
    const list = valueAt(doc, path);
    const n = nodeAt(doc, path);
    const names = /^(\/tiles\/\d+)\/(?:actions\/buttons|computers\/rows)$/.exec(path);
    if (names) {
      // A button or a row of ours would name an own entry and bring faults of its own.
      const t = valueAt(doc, names[1]!) as O;
      delete t.actions;
      delete t.computers;
      t.note = { text: 'x' };
      return true;
    }
    if (Array.isArray(list) && n?.kind === 'list') { list.push(anyValue(n.items)); return true; }
    const id = isObj(list) ? list.id : undefined;
    const slots = valueAt(doc, '/layout/pages/home/views/main/dashboard/slots/cards');
    if (typeof id !== 'string' || !Array.isArray(slots)) return false;
    slots.push({ block: `home.${id}`, size: 'default', params: 'default' });
    return true;
  }
  if (code === 'shape' && isObj(parent) && /^\/tiles\/\d+$/.test(up) && !kindOf(parent)) {
    for (const k of Object.keys(parent)) if (k !== 'id' && k !== 'title') delete parent[k];
    parent.note = { text: 'x' };
    return true;
  }
  const n = nodeAt(doc, path);
  if (!n) {
    if (!isObj(parent) || !Object.hasOwn(parent, key)) return false;
    delete parent[key];
    return true;
  }
  if (code === 'count') { const l = valueAt(doc, path); if (Array.isArray(l) && (n.kind === 'list' || n.kind === 'idlist')) { l.length = n.maxItems; return true; } }
  // In a list a word that stands there already would be a second fault ("is there twice"), of ours.
  if (Array.isArray(parent) && n.kind === 'enum') return set(n.values.find((x) => !parent.includes(x)) ?? n.values[0]!);
  return set(anyValue(n));
}

function faultsOf(document: Json): { doc: Json; faults: Fault[]; more: boolean } {
  const doc = completeDocument(document);
  if (!isObj(doc)) return { doc, faults: [{ path: '', problem: 'is not a JSON object' }], more: false };
  const work = copyJson(doc);
  const faults: Fault[] = [];
  const seen = new Set<string>();
  let placeGone = false;
  let tileChanged = false;
  for (;;) {
    const r = readProposal(JSON.stringify(work));
    if (r.ok) return { doc, faults, more: false };
    if (faults.length === FAULTS_MAX) return { doc, faults, more: true };
    const at = `${r.code} ${r.path}`;
    const f = explain(work, r.code, r.path);
    if (seen.has(at)) return { doc, faults, more: true };
    seen.add(at);
    // A place taken out to read on leaves its tile without one: that is no fault of the document.
    // The same for an own entry once a tile was changed to read on, and for a field its example then lacks.
    const lacks = r.code === 'field' && EXAMPLE_AT.test(r.path) && valueAt(work, r.path) === undefined;
    const ours = (r.code === 'tile' && /^\/tiles\/\d+$/.test(r.path) && placeGone) || (((r.code === 'source' && /^\/own\/\d+$/.test(r.path)) || lacks) && tileChanged);
    if (/\/slots\/.*\/block$/.test(r.path)) placeGone = true;
    if (/^\/tiles\/\d+\//.test(r.path)) tileChanged = true;
    if (!ours) faults.push(f);
    if (!readOn(work, r.code, r.path)) return { doc, faults, more: false };
  }
}

// ---------------------------------------------------------------- colours

type Colours = Readonly<Record<Mode, Readonly<Record<Role, string>>>>;
const isOwn = (c: Colours, half: Mode, role: Role): boolean => c[half][role].toLowerCase() !== OURS[half][role].toLowerCase();
const PAGE_GROUNDS = ['ground', 'card', 'raised', 'fill'] as const;
const TEXT_OF: Readonly<Partial<Record<LookNoteCode, Role>>> = { 'contrast-text': 'ink', 'contrast-muted': 'muted', 'contrast-link': 'link', 'contrast-ok': 'ok' };

/** The colours that were left out beside changed ones and make a note: they keep the usual colour, which was made for the
 *  usual page. None when the design's own colours do not go with each other. */
function leftOut(c: Colours, half: Mode, code: LookNoteCode): readonly Role[] {
  const own = (r: Role): boolean => isOwn(c, half, r);
  const reads = (t: Role, g: Role): boolean => ratio(rgbOf(c[half][t]), rgbOf(c[half][g])) >= READS_WELL;
  const grounds = PAGE_GROUNDS.filter(own);
  const usual = PAGE_GROUNDS.filter((g) => !own(g));
  // A text of the design's own that reads well on a ground of its own is right: what is missing is the other ground.
  const right = (t: Role): boolean => own(t) && grounds.some((g) => reads(t, g));
  if (code === 'contrast-accent') return own('accent') === own('onAccent') ? [] : [own('accent') ? 'onAccent' : 'accent'];
  if (code === 'contrast-menu') return !own('sidebar') && (right('ink') || right('muted')) ? ['sidebar'] : [];
  const text = TEXT_OF[code];
  if (text === undefined) return [];
  if (own(text)) return right(text) ? usual.filter((g) => !reads(text, g)) : [];
  if (grounds.every((g) => reads(text, g))) return [];
  // Text itself turns from dark to light here, so every ground that was left out turns with it.
  return text === 'ink' ? ['ink', ...usual] : [text];
}

/** Own colours in one half only: a model asked for a dark page writes `dark` and forgets who looks at it by day. */
function oneHalf(c: Colours): Warning[] {
  const own = (half: Mode): boolean => ROLES.some((r) => isOwn(c, half, r));
  if (own('light') === own('dark') || ROLES.every((r) => c.light[r].toLowerCase() === c.dark[r].toLowerCase())) return [];
  const [made, other]: [Mode, Mode] = own('dark') ? ['dark', 'light'] : ['light', 'dark'];
  return [{
    path: `look.colours.${other}`,
    says: `has the usual colours: the design's own stand under ${made} only, so a person whose Hub is ${other} keeps the usual colours and sees nothing of them`,
    needs: `colours under ${other} too: the same ones when the page shall always look like this (the wish says "dark", or names its colours), else ones that read well on a ${other} page. Leave it only when the wish is about the ${made} Hub alone`,
  }];
}

/** What to look at in the colours of a document without faults: a half that was forgotten, and what is hard to read by the
 *  Hub's own check (look/contrast.ts), in its words. */
function colourWarnings(doc: Json): Warning[] {
  const r = readProposal(JSON.stringify(doc));
  if (!r.ok || !isObj(r.canonical)) return [];
  const { look } = r.canonical;
  const c = isObj(look) && isObj(look.colours) ? (look.colours as unknown as Colours) : null;
  const hard = lookNotes(look).map((n): Warning => {
    const names = c && n.half !== 'both' ? leftOut(c, n.half, n.code) : [];
    const w = { path: spoken(doc, n.path), says: lookNoteLine(n) };
    return names.length === 0 ? w : { ...w, needs: `${names.map((x) => `look.colours.${n.half}.${x}`).join(', ')}: left out, so the usual colour stays there, which does not go with the ones you changed` };
  });
  return [...(c ? oneHalf(c) : []), ...hard];
}

// ---------------------------------------------------------------- the Home as text

const SPAN: Readonly<Record<SizeClass, number>> = { xs: 1, s: 1, m: 2, l: 3, xl: 3, full: 4 };
/** Windows, with the menu open, and how many tracks the cards get there. A dashboard on its own page has 4 from 1180 px of
 *  content on, 2 below, 1 on a phone, never 3; the last name stands for every wider window too. */
export const VIEWS: readonly (readonly [name: string, tracks: number])[] = [['phone', 1], ['1280', 2], ['1440', 4]];
/** Home keeps the grid of every other page (kit/layouts/footprint.ts dashTracks), which has 3 in between. */
const HOME_VIEWS: typeof VIEWS = [['phone', 1], ['1280', 2], ['1440', 3], ['1920', 4]];

/** `lined`: a number with a curve under it, which may stand large. `wide`: a table of more columns than half a page holds. */
interface Spot { id: string; what: string; kind: TileKind | null; size: SizeClass; lined: boolean; wide: boolean }
const SHORT_TABLE = 3;
/** Drawn only where the browser offers to install the Hub, so it is no part of the picture. */
const SOMETIMES = 'home.install';
function spots(doc: O): { list: Spot[]; columns: number; dense: boolean } {
  const dash = valueAt(doc, '/layout/pages/home/views/main/dashboard');
  const d = isObj(dash) ? dash : null;
  const tiles = (Array.isArray(doc.tiles) ? doc.tiles : []) as O[];
  const list = ((d && isObj(d.slots) && Array.isArray(d.slots.cards) ? d.slots.cards : []) as O[]).filter((p) => p.block !== SOMETIMES).map((p): Spot => {
    const b = blockOf(CURRENT, String(p.block));
    const tile = b?.tile ? tiles.find((t) => t.id === b.tile) : undefined;
    const size = (p.size === 'default' ? (b?.defaultSize ?? 's') : p.size) as SizeClass;
    const kind = tile ? (kindOf(tile) ?? null) : null;
    return { id: tile ? String(tile.id) : String(p.block), what: tile ? `${String(tile.title)} (${kind})` : (CARDS[String(p.block)] ?? String(p.block)), kind, size, lined: tile !== undefined && isObj(tile.number) && isObj(tile.number.line), wide: tile !== undefined && isObj(tile.table) && Array.isArray(tile.table.columns) && tile.table.columns.length > SHORT_TABLE };
  });
  return { list, columns: d && typeof d.columns === 'number' ? d.columns : 4, dense: d ? d.variant !== 'ordered' && d.variant !== 'centered' : true };
}

/** A row as text; a lead block is one row, its two small tiles one above the other. */
function rowText(row: readonly PlacedCard[], of: (x: PlacedCard) => Spot): string {
  const cell = (x: PlacedCard): string => `${of(x).what}, ${of(x).size}`;
  if (row[0]!.rows === 2) return `| ${cell(row[0]!)}, over two rows | ${row.slice(1).map(cell).join(' / ')} |`;
  return `| ${row.map((x) => (x.shape === 'strip' ? `${of(x).what}, one line` : cell(x))).join(' | ')} |`;
}

const SMALL: readonly (TileKind | null)[] = ['number', 'meter', 'state'];
/** A small value alone in its row on a wide window, drawn wider than its size asks for. The only tile of a page may. */
function aloneWarnings(doc: O, home: boolean): Warning[] {
  const { list, columns, dense } = spots(doc);
  if (list.length < 2) return [];
  const of = (x: PlacedCard): Spot => list.find((y) => y.id === x.id)!;
  // A strip has no room for a curve, so a large number with one is told of the lead block.
  const needs = (x: Spot): string => {
    if (!home && x.lined && x.size === 'l') return 'two tiles of size s right after it, for a lead block';
    return `${home || x.kind === 'meter' ? '' : `{"place":"${x.id}","size":"full"} for a strip of one line, or `}another small tile beside it`;
  };
  return dashboardRows(list, { columns: Math.min(4, columns), home, dense }).flat().filter((x) => x.leftOver && x.shape !== 'strip' && SMALL.includes(of(x).kind)).map((x) => ({
    path: `tiles.${x.id}`, says: 'stands alone in its row on a wide window: a small value in a wide box', needs: needs(of(x)),
  }));
}

/** Tiles as wide as their kind is not made for. The Hub draws them, and a person may want just that, so never a fault.
 *  Home draws no strips, so there a small value over the whole row is as empty as at any large size. */
function sizeWarnings(doc: O, home: boolean): Warning[] {
  return spots(doc).list.flatMap((x) => {
    if (x.kind === null) return [];
    const made = TILES[x.kind].sizes.filter((s) => (x.lined || x.kind !== 'number' || s !== 'l') && !(x.wide && s === 'm') &&!(home && s === 'full' && (x.kind === 'number' || x.kind === 'state')));
    if (made.some((s) => SPAN[s] === SPAN[x.size])) return [];
    const off = (s: SizeClass): number => Math.abs(SPAN[s] - SPAN[x.size]);
    const near = made.reduce((a, b) => (off(b) < off(a) ? b : a));
    return [{ path: `tiles.${x.id}`, says: `is of the kind ${x.kind} at size ${x.size}, which is made for ${made.join(' or ')}: it looks ${SPAN[x.size] > SPAN[made[0]!] ? 'empty' : 'cramped'}`, needs: `{"place":"${x.id}","size":"${near}"}, unless the person asked for this size` }];
  });
}

/** The rows a person sees, as text: on the dashboard's own page, or with `home` in Home's place. */
export function outline(document: Json, home = false): O {
  const { doc, faults } = faultsOf(document);
  if (faults.length > 0) return { ok: false, faults: faults as unknown as Json };
  const { list, columns, dense } = spots(doc as O);
  if (list.length === 0) return { ok: true, views: {}, notes: ['Home keeps the arrangement of the usual Hub: nothing is placed by this document'] };
  // With all usual cards there ("usual", short.ts), only the person's own tiles are for the agent to arrange.
  const isTile = (x: Spot): boolean => x.kind !== null;
  const usual = Object.keys(CARDS).every((id) => id === SOMETIMES || list.some((x) => x.id === id));
  const views: O = {};
  const notes: string[] = [];
  // Home takes four columns in place of its three where two own tiles stand side by side on it.
  const paired = home && homePair(list).some((p) => p !== undefined);
  // A dashboard's own page has no three columns either: a design that asks for three gets four there.
  const across = columns === 3 && (paired || !home) ? 4 : columns;
  for (const [name, usualMost] of home ? HOME_VIEWS : VIEWS) {
    const most = paired && usualMost === 3 ? 4 : usualMost;
    const tracks = Math.min(most, across);
    const rows = dashboardRows(list, { columns: tracks, home, dense });
    const of = (x: PlacedCard): Spot => list.find((y) => y.id === x.id)!;
    views[name] = rows.map((row) => rowText(row, of));
    // Rows that add up to 4 cannot fill 3 as well: said once, not for each row, or an agent would go on trying.
    if (most === 3 && columns > 3) notes.push(`at ${name} Home has 3 columns, so its rows break as "views" shows; arrange for 4`);
    if (tracks === 1 || (most === 3 && columns > 3)) continue;
    for (const row of rows) {
      if (usual && !row.some((x) => isTile(of(x)))) continue;
      const last = row.at(-1)!;
      const free = last.columns - Math.min(SPAN[of(last).size], tracks);
      if (free > 0) notes.push(`at ${name} the row with ${row.map((x) => x.id).join(', ')} leaves ${free} of ${tracks} columns free; ${last.id} is drawn wider to fill it`);
    }
  }
  // A whole row counts like `l`: a table below is wider than the lead, not more important.
  const size = (x: Spot): number => Math.min(SPAN[x.size], SPAN.l);
  if (list.length > 1 && size(list[0]!) < Math.max(...list.map(size))) notes.push(`${list[0]!.id} stands first but is not the largest: right when several small numbers lead, wrong when one thing matters most`);
  const counted = usual ? list.filter(isTile) : list;
  if (counted.length > 9) notes.push(`${counted.length} tiles and cards: more than nine are hard to take in at a glance`);
  const tiles = (doc as O).tiles as O[];
  // Beside the mark "Example" there is less room, which noticed.ts says with the number that fits. Home's tiles are wider.
  const marked = (t: O): boolean => !home && ((doc as O).own as O[]).some((o) => isObj(o.example) && readsOf(t).some((r) => r.startsWith(String(o.id))));
  for (const t of tiles) if (String(t.title).length > 24 && !marked(t) && list.some((x) => x.id === t.id && size(x) === 1)) notes.push(`the title of ${String(t.id)} is long for a small tile: 24 characters or fewer`);
  return { ok: true, views, notes: [...new Set(notes)] };
}

// ---------------------------------------------------------------- check, patch, examples

/** What the tiles read, each once: "computers.running", "own-1.orders_today", "own-2 (computer): cpu". */
function readsOf(v: Json | undefined, out: string[] = []): string[] {
  if (Array.isArray(v)) v.forEach((x) => readsOf(x, out));
  else if (isObj(v) && Array.isArray(v.rows) && Array.isArray(v.reads)) {
    // The kind "computers": every row reads the same values, each of its own computer.
    for (const row of v.rows) for (const reads of v.reads) if (isObj(row)) readsOf({ computer: row.computer!, reads }, out);
  } else if (isObj(v)) {
    const s = typeof v.hub === 'string' ? v.hub : typeof v.computer === 'string' ? `${v.computer} (computer): ${String(v.reads)}` : typeof v.from === 'string' ? `${v.from}.${String(v.field)}` : typeof v.shows === 'string' ? `${v.shows} (page)` : typeof v.do === 'string' ? `${String(v.on)}: ${v.do}` : null;
    if (s !== null && !out.includes(s)) out.push(s);
    Object.values(v).forEach((x) => readsOf(x, out));
  }
  return out;
}

/** Single boxes that read the same value of different computers: said once for the whole design, with every such box. */
function boxesWarnings(doc: O): Warning[] {
  const boxes = (Array.isArray(doc.tiles) ? (doc.tiles as O[]) : []).flatMap((t) => {
    const kind = kindOf(t);
    const at = kind !== undefined && SMALL.includes(kind) ? (t[kind] as O).reads : null;
    return isObj(at) && typeof at.computer === 'string' ? [{ id: String(t.id), computer: at.computer, reads: String(at.reads) }] : [];
  });
  const found = boxes.filter((x) => boxes.some((y) => y.reads === x.reads && y.computer !== x.computer));
  if (found.length === 0) return [];
  const reads = [...new Set(found.map((x) => x.reads))];
  return [{
    path: 'tiles', says: `has a box for each value: ${found.map((x) => x.id).join(', ')} read ${reads.join(', ')} of different computers`,
    needs: `one tile of the kind "computers" in their place: a row for each computer, with ${reads.length > 3 ? '3 of these values, those the person asked for first' : 'these values'}, unless the person asked for a box each`,
  }];
}

/** A frame the reader takes and the shell draws otherwise than an agent would think (shell/controller.ts navMode: beside a
 *  phone only list, rail and none are drawn; shell/regions.tsx: a region without an area is not drawn at all). */
function frameWarnings(doc: O): Warning[] {
  const at = 'layout.shell.tiers.desktop';
  const tier = valueAt(doc, `/${at.replaceAll('.', '/')}`);
  if (!isObj(tier)) return [];
  const out: Warning[] = [];
  if (tier.nav === 'tabs') out.push({ path: `${at}.nav`, says: 'is "tabs": only a phone draws them, a wide window then has no menu', needs: '"rail" for icons, "none" for no menu' });
  if (tier.nav === 'strip' || tier.nav === 'menu') out.push({ path: `${at}.nav`, says: `is ${shown(tier.nav)}, which the Hub draws as the usual list`, needs: '"rail" for icons, "none" for no menu' });
  if (Array.isArray(tier.topbar) && !sameDocument(tier.topbar, [...ZONE_IDS])) {
    // shell/TopBar.tsx: the parts named, each at its own place; the bell and the account menu always.
    const bar = tier.topbar as string[];
    const say = (says: string, needs: string): void => { out.push({ path: `${at}.topbar`, says, needs }); };
    if (ZONE_IDS.every((id) => bar.includes(id))) say('changes nothing: each part of the bar at the top has its own place', 'leave it out, or name fewer parts');
    if (!bar.includes('account')) say('has no "account": the Hub draws the account menu all the same, it is the way back to the full Hub', 'keep "account" in the list');
  }
  if (Array.isArray(tier.areas) &&!(tier.areas as Json[][]).flat().includes('notice')) out.push({ path: `${at}.areas`, says: 'has no area "notice": messages of the Hub would not be shown', needs: 'a first row of "notice", as in the catalogue, part frame' });
  return out;
}

const NEEDS_YOU = 'home.needs-you';
/** A design in Home's place that writes the slot "lead" itself and names no Needs-you strip there: the reader takes it (the
 *  strip is not required, catalogue.ts), and the person is told of nothing that waits for them. */
function needsYouWarnings(doc: O): Warning[] {
  const slots = homeSlots(doc);
  if (!slots || Object.values(slots).some((l) => Array.isArray(l) && l.some((x) => isObj(x) && x.block === NEEDS_YOU))) return [];
  return [{
    path: NEEDS_YOU, says: 'is missing: the strip "Needs you" tells of a computer in trouble, a Bot that waits for an answer and a change that got no answer, and shows only when there is something',
    needs: 'the change {"place":"needs-you","slot":"lead","at":0}, unless the person asked to have it away; the Hub then tells them what they miss, so it does not go into "cannot"',
  }];
}

/** Meters of the person's own data without a full length: the Hub cannot know what 100 % of "food left" is, and says so in the
 *  tile's place. */
function meterWarnings(doc: O): Warning[] {
  return ((Array.isArray(doc.tiles) ? doc.tiles : []) as O[]).flatMap((t) => {
    const m = isObj(t.meter) ? t.meter : null;
    if (!m || !isObj(m.reads) || typeof m.reads.from !== 'string' || m.most !== 'default' || m.as === 'percent') return [];
    return [{ path: `tiles.${String(t.id)}`, says: 'is a meter of own data without its full length: the Hub draws no level, it says that none is set', needs: '"as":"percent" for a percentage, else "most": the number, or the own field, at which it is full' }];
  });
}

/** What to look at in a document without faults. */
function warningsOf(doc: Json, home = false): Json {
  const sizes = sizeWarnings(doc as O, home);
  const alone = aloneWarnings(doc as O, home).filter((w) => !sizes.some((s) => s.path === w.path));
  return [...colourWarnings(doc), ...frameWarnings(doc as O), ...(home ? needsYouWarnings(doc as O) : []), ...boxesWarnings(doc as O), ...meterWarnings(doc as O), ...sizes, ...alone] as unknown as Json;
}

export function check(document: Json, home = false): O {
  const { doc, faults, more } = faultsOf(document);
  if (faults.length > 0) return { ok: false, faults: faults as unknown as Json, ...(more ? { more: true } : {}), warnings: [] };
  const tiles = (doc as O).tiles as Json[];
  return { ok: true, tiles: tiles.length, reads: readsOf(tiles), bytes: canonicalSize(doc), warnings: warningsOf(doc, home) };
}

export function patch(document: Json, changes: Json): O {
  const start = faultsOf(document);
  if (start.faults.length > 0) return { ok: false, faults: start.faults.map((f) => ({ ...f, path: `document.${f.path}` })) as unknown as Json };
  const r = applyChanges(document, changes);
  if (!r.ok) return { ok: false, faults: r.faults as unknown as Json };
  const { faults } = faultsOf(r.document);
  if (faults.length > 0) return { ok: false, faults: faults as unknown as Json };
  return { ok: true, document: r.document, changed: r.changed, warnings: warningsOf(r.document) };
}

const tokens = (s: string): Set<string> => new Set(s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3 || w === 'tv'));
/** The two worked documents nearest to a wish, by the words they share. */
export function examples(wish = ''): O {
  const want = tokens(wish);
  const all = dashboardExamples().map((e, i) => ({ e, i, n: [...tokens(e.words ?? e.wish)].filter((w) => want.has(w)).length }));
  all.sort((a, b) => b.n - a.n || a.i - b.i);
  return { examples: all.slice(0, 2).map(({ e }) => ({ wish: e.wish, place: e.place, document: plain(shorten(e.doc)) })) };
}
/** An example as a person's wish needs it: the view Home opens on anyway is not said. */
function plain(doc: Json): Json {
  const home = valueAt(doc, '/layout/pages/home');
  if (isObj(home) && home.view === CURRENT.pages.home?.defaultView) delete home.view;
  return doc;
}

/** The shortest document that means the same: every key whose left-out value is the one it has, taken away. */
export function shorten(document: Json): Json {
  const whole = completeDocument(document);
  const cut = copyJson(shortenUsual(whole));
  const visit = (v: Json): void => {
    if (Array.isArray(v)) { v.forEach(visit); return; }
    if (!isObj(v)) return;
    for (const key of Object.keys(v)) {
      const kept = v[key]!;
      delete v[key];
      // What a tile reads is said, also where only one thing can be meant.
      if (key !== 'reads' && sameDocument(completeDocument(cut), whole)) continue;
      v[key] = kept;
      // An example answer is the person's own words and numbers: no key of it has a usual value.
      if (key !== 'example') visit(kept);
    }
  };
  visit(cut);
  return plainTracks(cut);
}
const sameDocument = (a: Json, b: Json): boolean => differences(a, b).length === 0;

// ---------------------------------------------------------------- the catalogue in words

const own = { from: 'own-1', field: 'orders_today' };
// The words of an example stand for the person's own, as in a document: no language table holds them.
const said = (text: string): O => ({ text });
const titled = (title: string, does: O): O => ({ id: 'tile-1', title, ...does });
const TILES: Readonly<Record<TileKind,{ means: string; sizes: SizeClass[]; example: Json }>> = {
  number: { means: 'one big value; "before" shows the change against an earlier value, "line" a small curve of a course from old to new, without days or values (a chart has both), "better" which way is good; at full it is a strip, one line; "as":"money" needs "unit", ' + CURRENCY, sizes: ['s', 'm', 'l', 'full'], example: { reads: own, as: 'number', unit: '', before: { from: 'own-1', field: 'orders_yesterday' }, better: 'up', line: { from: 'own-1', field: 'orders_week' } } },
  meter: { means: `a value of a maximum ("most"); "warn" and "danger" are percent of it. Name "most" for ${NO_FULL_LENGTH.join(', ')} and for an own field that is no percentage: they have no full length`, sizes: ['s', 'm'], example: { reads: { computer: 'own-2', reads: 'disk' }, warn: 80, danger: 90 } },
  chart: { means: 'a line or bars of 1 to 3 lists of numbers; "labels" is a list of texts or times as long', sizes: ['m', 'l', 'full'], example: { form: 'bars', series: [{ name: '', reads: { from: 'own-1', field: 'orders_week' } }], labels: { from: 'own-1', field: 'week_days' } } },
  table: { means: `rows of a list of objects, 1 to 6 columns, each naming a field of a row; m holds up to ${SHORT_TABLE} columns`, sizes: ['m', 'l', 'full'], example: { rows: { from: 'own-1', field: 'last_orders' }, columns: [{ head: 'Order', field: 'no' }, { head: 'Total', field: 'total', as: 'money', unit: 'EUR' }, { head: 'Time', field: 'at', as: 'time' }], show: 10 } },
  list: { means: 'rows with a name, a small text and a state: of the Hub, of a computer, or of an own list of objects: {"from","field","name"} and, if there, "small", "state", "link", each a field of a row; "link" holds an https address the row opens. A row starts nothing', sizes: ['s', 'm', 'l', 'full'], example: { rows: { hub: 'computers' }, show: 8 } },
  computers: { means: '1 to 8 computers the person names, or the websites on them, a row each: "name" as the person calls it, never a computer\'s name, and the same 1 to 3 values of its computer. One such tile in place of a box for each value. All computers of the person, with their state, are a list of {"hub":"computers"}', sizes: ['m', 'l', 'full'], example: { rows: [{ name: 'Greenhouse', computer: 'own-2' }, { name: 'Barn', computer: 'own-4' }], reads: ['state', 'disk'] } },
  state: { means: 'one large word with a colour: fine, look or down, for a thing that can be all right or not; "says" an own field with a sentence that tells what is meant; at full a strip, one line', sizes: ['s', 'm', 'full'], example: { reads: { from: 'own-1', field: 'shop_state' }, says: { from: 'own-1', field: 'shop_says' } } },
  note: { means: 'up to 400 characters of plain text the person gave; at full a strip', sizes: ['s', 'm', 'l', 'full'], example: said('Deliveries come on Tuesday.') },
  links: { means: 'up to 8 links: "open" a place in the Hub, or "web" a public address without "https://"; from m on large buttons side by side', sizes: ['s', 'm', 'l', 'full'], example: { links: [{ name: 'Files', to: { open: 'files' } }, { name: 'Shop', to: { web: 'example.com/shop' } }] } },
  frame: { means: 'a web page from the person\'s own computer, an "own" entry of the shape page', sizes: ['l', 'full'], example: { shows: 'own-3' } },
  actions: { means: '1 to 8 buttons: "do" is one of "buttons" below, "on" the own entry it is for. The Hub writes the words on them and asks before a stop or restart; nothing runs without a press; at full a strip', sizes: ['s', 'm', 'full'], example: { buttons: [{ do: 'computer.terminal', on: 'own-2' }, { do: 'computer.restart', on: 'own-2' }] } },
};
/** What stands behind an own entry of each shape, in words. */
const SHAPES: Readonly<Record<OwnShape, string>> = {
  values: 'a script that only reads and answers JSON; the Hub calls it again and again',
  computer: 'one of the person\'s computers',
  page: 'a web page on one of them',
  program: 'a program on one of them',
  bot: 'one of their Bots',
  script: 'a script that does something, called only when its button is pressed; never the same entry as values',
};

/** The cards Home has, in words. program.test.ts holds the ids to the catalogue. */
export const CARDS: Readonly<Record<string, string>> = {
  'home.install': 'the offer to install the Hub as an app',
  'home.w-computers-your-computer': 'your computer: its state, open and start',
  'home.actions': 'quick actions: new computer, new script and the like',
  'home.w-bots-bots': 'your Bots and who waits for you',
  'home.w-billing-billing': 'the balance and what is due',
  'home.w-notifications-notifications': 'the latest notifications',
  'home.w-mail-mail': 'email: how many unread, write an email',
  'home.realms': 'your realms',
  'home.keys': 'shortcut keys',
  'home.url-widgets': 'web cards the person added',
};
/** What each size measures (kit/geometry/frame.ts FRAME_TOKENS). */
const SIZE_WORDS: Readonly<Record<keyof typeof TOKENS, string>> = {
  'sidebar-w': 'the menu, until the person drags it',
  'sidebar-w-collapsed': 'the menu as icons',
  'topbar-h': 'height of the bar at the top',
  'rail-w': 'the side column some pages have, not the menu',
  'content-max': 'widest a page gets',
  'content-max-centered': 'widest Home gets',
};
const FRAME_WORDS:Readonly<Record<keyof typeof FRAMES, string>> = {
  simple: 'the usual menu, and a quiet bar at the top, on a phone too: only the bell and the account menu. The search, AI and the choice of realm and computer are then in the account menu, the language on the page Account, and Hoody\'s own links (Skills / SDK) are not in the bar',
  icons: 'the menu at the left as icons only, always, and the same quiet bar as "simple"; the page gets the room',
  'no-menu': 'no menu beside the page, and the same quiet bar as "simple" with a Home button first, on every page; give a links tile to the other places the person uses. A phone keeps its menu at the bottom, so list in nav only the places the person uses',
  'menu-right': 'the usual menu at the right side, and the whole bar at the top',
};
const PAGE_WORDS ='programs and computers have arrangements of their own; ask "check" what a key takes. Every other page takes only "default".';

function sources(): Json[] {
  const S = SOURCE_MEANINGS;
  const rows = (group: Readonly<Record<string, string>>, fits: string[], read: (id: string) => Json): Json[] => Object.entries(group).map(([id, means]) => ({ id, means, fits, write: read(id) }));
  const hub = (id: string): Json => ({ hub: id });
  const computer = (id: string): Json => ({ computer: 'own-1', reads: id });
  return [
    ...rows(S.hubNumber, ['number', 'meter'], hub), ...rows(S.hubList, ['list'], hub), ...rows(S.hubState, ['state'], hub),
    ...rows(S.computerNumber, ['number', 'meter', 'computers'], computer), ...rows(S.computerList, ['list'], computer), ...rows(S.computerState, ['state', 'computers'], computer),
    { id: 'own values', means: 'a field of the JSON answer of the person\'s script; "days.*.orders" is the orders of each item of days', fits: ['number', 'meter', 'chart', 'table', 'list', 'state'], write: { from: 'own-1', field: 'orders_today' } },
  ];
}

/** Other names a part is asked for by. */
const PART_ALSO: Readonly<Record<string, Part>> = { colours: 'look', colors: 'look', menu: 'nav' };

export function catalogue(part?: string): O {
  const cv = CURRENT.cv;
  const look = DOCUMENT_CONTRACT.kind === 'object' ? DOCUMENT_CONTRACT.keys.look! : null;
  switch ((part !== undefined && Object.hasOwn(PART_ALSO, part) ? PART_ALSO[part] : part) as Part | undefined) {
    case undefined: return { cv, parts: [...PARTS], holds: { ...PART_HOLDS } };
    case 'tiles': return { cv, part: 'tiles', items: TILE_KINDS.map((k) => ({ id: k, means: TILES[k].means, sizes: TILES[k].sizes, example: titled('Title', { [k]: TILES[k].example }) })), buttons: ACTION_IDS.map((id) => ({ do: id, means: ACTION_MEANINGS[id], on: ACTIONS[id] })), own: {
      means: `what the tiles need from the person: "says", its name in 1 to 5 words, never over ${TILE_LIMITS.says} characters, as it stands inside a sentence ("shop orders", not "The orders of my shop"), and a shape; never an address`, shapes: SHAPES,
      every: `seconds between two readings, usually left out; only for ${OWN_READ.join(' and ')}: ${OWN_EVERY.join(', ')}`,
      examples: `"example" of an entry: what its tiles show, marked as an example, until the person connects it. For values one object as the script would answer, for a computer an object with the words its tiles read (state, cpu, disk ...); it has every field its tiles read, a list or table 2 to 4 rows. Small plausible values, made up or given by the person as examples, never taken from a real answer or a file. At most ${EXAMPLE_LIMITS.bytes} bytes, texts up to ${EXAMPLE_LIMITS.text} characters without links, no null`,
      example: { id: 'own-1', says: 'shop orders', shape: 'values', example: { orders_today: 42, orders_week: [31, 28, 40, 35, 44, 39, 42] } },
    } };
    case 'sources': return { cv, part: 'sources', items: sources() };
    case 'cards': return {
      cv, part: 'cards',
      usual: 'To add something to the Home a person has, and lose nothing: the word "usual" in the cards of Home stands for every usual card that is not named, in the usual order, and Ask stays above them: "cards":[{"block":"tile-1","size":"m"},"usual"]. As a change: {"place":"usual"}',
      items: Object.entries(CARDS).map(([id, means]) => ({ id, means, sizes: [...SIZE_CLASSES] })), widths: 'a wide screen has 4 columns, a laptop 2, a phone 1; xs and s take 1, m takes 2, l takes 3, full the whole row' };
    case 'nav': return {
      cv, part: 'nav',destinations: CURRENT.destinationIds.filter((id) => !id.includes('.')),
      means: 'the key "nav" of the document. groups: entries in order, "home" first; an entry is {"id": destination}, its label and icon may be left out. A plainer word for a place: "label":{"text":{"en":"Letters"}}, in the language of the person. Every place you do not list stays in a closed list below the menu. "account" is not needed in it: the bar at the top has it. tabs: up to 5 for the bar at the bottom of a phone; left out, it takes the first four of your menu, or the usual four when your menu has them all',
      example: { nav: { groups: [{ entries: [{ id: 'home' }, { id: 'ai' }, { id: 'mail' }, { id: 'guide' }] }], tabs: ['home', 'ai', 'mail'] } },
    };
    case 'frame': return {
      cv, part: 'frame',
      means: 'the frame around every page, only with "place":"home". layout.shell is one of the words in "frames", or left out for the usual frame. A phone keeps its bar at the bottom. What the menu lists is the part nav, its colour look.colours.<light or dark>.sidebar, its width a size below',
      frames: Object.keys(FRAMES).map((id) => ({ id, means: FRAME_WORDS[id as keyof typeof FRAMES], write: { layout: { shell: id } } })),
      example: { layout: { shell: 'icons' } },
      sizes: { means: 'layout.tokens, in pixels', example: { layout: { tokens: { 'sidebar-w': 280 } } }, allowed: Object.fromEntries(Object.entries(TOKENS).map(([id, t]) => [id, `${SIZE_WORDS[id as keyof typeof TOKENS]}: ${t.min} to ${t.max} in steps of ${t.step}, usually ${t.def}`])) },
      own: { means: 'areas of your own, only when no word fits: side is the menu, dock is where Ask opens, notice and line carry messages and stay. topbar names the parts of the bar at the top: "context" the choice of realm and computer, "palette" the search, "actions" AI, the language and the Free badge, "brand" Hoody\'s own links (Skills / SDK, X, GitHub); a part you do not name is not in the bar, its search, AI or choice is a row of the account menu then, and without topbar all are. So {"tiers":{"desktop":{"nav":"rail"}}} is the menu as icons with the whole bar, for a person who often changes between realms or computers. The bell and the account menu are always there, and without a menu a Home button, with the word and icon nav gives Home. rows and cols take "auto", "fr", "sidebar", "dock" or the word of a size above, such as "topbar-h"', example: { layout: { shell: { tiers: { desktop: plainTracks(FRAMES['menu-right'] as unknown as Json) } } } } },
      cannot: 'a menu as tabs or as a strip along the top of a wide window, several rows of menu, a footer, other things in the bar at the top',
    };
    case 'look': return {
      cv, part: 'look',allowed: look ? allowed(look) : null, contrast: `${READS_WELL} to 1 or more: ink, muted, link and ok on ground, card, raised and fill; ink and muted on sidebar; onAccent on accent`,
      means: 'look.type.scale is the size of all letters: 1 is usual, 1.25 the largest, for a wall screen or a beginner. look.colours.light and look.colours.dark, each part may be left out and keeps the usual colour: ground = the page, card = tiles, raised = menus, fill = soft areas, ink = text, muted = small text, line = borders, accent = the main button and marks, onAccent = text on it, link, ok. "shapes" are the other parts of look: a mood or a style needs them as well as colours',
      shapes: {
        type: { head: [...FACES], text: [...FACES], scale: [...SCALES] }, spacing: [...SPACINGS],
        shape: { corner: [...CORNERS], radius: `${RADIUS.least} to ${RADIUS.most}, only for the corner "round"`, lineWeight: [...LINE_WEIGHTS] }, depth: [...DEPTHS],
        means: 'type.head = titles, type.text = all other letters: geist is plain, geist-mono has letters of one width, as in a terminal, oxanium is technical. spacing = room inside the tiles. depth = shadows',
      },
      example: { look: { colours: { light: { accent: OURS.light.ok, onAccent: OURS.light.card }, dark: { accent: OURS.dark.ok, onAccent: OURS.dark.ground } }, type: { scale: 1.15 } } },
    };
    case 'pages': return { cv, part: 'pages', means: PAGE_WORDS, items: Object.keys(CURRENT.pages) };
    default: return { cv, ok: false, faults: [{ path: 'part', problem: `${shown(part ?? null)} is no part of the catalogue`, allowed: [...PARTS] }], holds: { ...PART_HOLDS } };
  }
}
