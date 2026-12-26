// Short documents. A whole v3 document names every page, every slot, twelve languages per label and the state blocks of
// Home that may never be missing: far more than a person's wish decides, and more than a model writes without a slip.
// A short document is the SAME document with keys left out; completeDocument writes them in. It is no second kind of
// document and no second reader: the result goes through readProposal like any other text, which alone decides.
//
// What a left-out key becomes, in this order:
//   - a fixed value (v, cv): that value;
//   - a key that takes a sentinel: the first one its node offers ("account" for look, nav and layout, "default" or
//     "inherit" below);
//   - a key of something the Full Hub writes out (a slot, a colour, a size): the Full Hub's value there;
//   - a list with neither: empty; a text that may be empty: empty; a part that offers "none": "none";
//   - the usual form of a tile (TILE_USUAL);
//   - anything else stays left out, and the reader names it.
// Values may be shorter too: a frame by its word (FRAMES), a row or column of one by its own (plainTrack), the usual cards
// of Home by "usual".
// Nothing a person sees is invented: no tile, no card, no word.
//
// Pure, and the identity on a document that is already whole (short.test.ts).
import { HOODY_SEEDS } from '../derive';
import { CURRENT, requiredBlocks, type Catalogue } from './catalogue';
import { DOCUMENT_CONTRACT, type ContractNode } from './contract';
import { buildFull, fullPages } from './documents';
import { lookFromV1 } from './seeds';
import { copyJson, type Json } from './walk';

type O = Record<string, Json>;
type ObjectNode = Extract<ContractNode, { kind: 'object' }>;
export const isObj = (v: unknown): v is O => typeof v === 'object' && v !== null && !Array.isArray(v);
const has = (o: object, key: string): boolean => Object.hasOwn(o, key);

let written: O | null = null;
/** The Full Hub with every part written out: its look as values, and each shell tier and state as what it follows. */
export function fullWritten(): O {
  if (written) return written;
  const full = copyJson(buildFull()) as O;
  full.look = lookFromV1(HOODY_SEEDS);
  const shell = (full.layout as O).shell as O;
  const tiers = shell.tiers as O;
  for (const t of ['tablet', 'wide']) if (!isObj(tiers[t])) tiers[t] = copyJson(tiers.desktop!);
  written = full;
  return full;
}

/** The sentinel a node offers: a choice's first one, an enum's "default". */
export function sentinelOf(n: ContractNode): string | null {
  if (n.kind === 'enum') return n.values.includes('default') ? 'default' : null;
  if (n.kind !== 'choice') return null;
  for (const o of n.options) if (o.kind === 'const' && (o.value === 'account' || o.value === 'default' || o.value === 'inherit')) return o.value;
  return null;
}

const offersNone = (n: ContractNode): boolean =>
  (n.kind === 'enum' && n.values.includes('none')) || (n.kind === 'choice' && n.options.some((o) => o.kind === 'const' && o.value === 'none'));

/** What a tile draws where it does not say: a line, plain text in a column, ten rows. */
const TILE_USUAL: Readonly<Record<string, string | number>> = { form: 'line', as: 'text', show: 10 };

/** The value of the key `id` that was left out, or undefined when nothing stands for it. */
function leftOut(id: string, n: ContractNode, full: Json | undefined): Json | undefined {
  if (n.kind === 'const') return n.value;
  if (n.kind === 'enum' && n.values.length === 1) return n.values[0]!;
  const s = sentinelOf(n);
  if (s !== null) return s;
  if (full !== undefined) return copyJson(full);
  if (n.kind === 'list' || n.kind === 'idlist') return [];
  if (n.kind === 'text' && n.allowEmpty) return '';
  if (offersNone(n)) return 'none';
  const usual = TILE_USUAL[id];
  if (n.kind === 'enum') return n.values.includes(usual!) ? usual : undefined;
  return n.kind === 'range' && typeof usual === 'number' ? Math.min(usual, n.max) : undefined;
}

/** The object branch of a choice an object value means: the one sharing the most keys (as walk.ts picks it). */
export function branchFor(n: ContractNode, v: O): ObjectNode | null {
  if (n.kind === 'object') return n;
  if (n.kind !== 'choice') return null;
  let best: ObjectNode | null = null;
  let most = 0;
  // A choice may hold a choice (a label or "default").
  for (const x of n.options) {
    const o = x.kind === 'choice' ? branchFor(x, v) : x;
    if (o?.kind !== 'object') continue;
    const n1 = Object.keys(v).filter((key) => has(o.keys, key)).length;
    if (n1 > most) [best, most] = [o, n1];
  }
  return best;
}

/** A row or column of the frame may be the plain word: "topbar-h" for {"token":"topbar-h"}, "dock" for {"runtime":"dock"}.
 *  Short documents are written so, because the agent stores a session with the value of every key named "token" blacked
 *  out, and a design is read from there. */
const TRACK_KEYS = ['token', 'runtime'] as const;
const trackOf = (n: ContractNode, word: string): Json => {
  if (n.kind !== 'choice') return word;
  for (const key of TRACK_KEYS) if (n.options.some((o) => o.kind === 'object' && o.keys[key]?.kind === 'enum' && o.keys[key].values.includes(word))) return { [key]: word };
  return word;
};
/** The plain word of a row or column that is written as an object; anything else as it is. */
export function plainTrack(v: Json): Json {
  const [key, more] = isObj(v) ? Object.keys(v) : [];
  const word = isObj(v) && more === undefined && TRACK_KEYS.some((k) => k === key) ? v[key!] : undefined;
  return typeof word === 'string' ? word : v;
}
/** The same for every list of rows and columns in a value; a new value. An example answer stays as it is: its "rows" are
 *  the person's, not the frame's. */
export function plainTracks(v: Json, key = ''): Json {
  if (key === 'example') return v;
  if (Array.isArray(v)) return v.map((x) => (key === 'rows' || key === 'cols' ? plainTrack(x) : plainTracks(x)));
  return isObj(v) ? Object.fromEntries(Object.entries(v).map(([id, x]) => [id, plainTracks(x, id)])) : v;
}

const blockIn = (x: Json): string | null => (isObj(x) && typeof x.block === 'string' ? x.block : null);

function fill(n: ContractNode, v: Json, full: Json | undefined, key: string): Json {
  if (n.kind === 'colour' && typeof v === 'string') {
    // "#1A7F37" and "#abc" mean one colour each; the reader takes one spelling.
    const s = v.trim().toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(s)) return `#${[...s.slice(1)].map((c) => c + c).join('')}`;
    return /^#[0-9a-f]{6}$/.test(s) ? s : v;
  }
  // A tile's place may be named as the tile is ("tile-1" for "home.tile-1"), a card without its page.
  if (n.kind === 'enum' && n.id === 'block' && typeof v === 'string' && !n.values.includes(v) && n.values.includes(`${n.place}.${v}`)) return `${n.place}.${v}`;
  if (n.kind === 'choice' && typeof v === 'string') return trackOf(n, v);
  // A state of the frame offers "inherit" or lists of its own.
  if (n.kind === 'choice' && Array.isArray(v)) {
    const list = n.options.find((o) => o.kind === 'list');
    return list ? fill(list, v, undefined, key) : v;
  }
  if (n.kind === 'list') return Array.isArray(v) ? v.map((x) => fill(n.items, x, undefined, '')) : v;
  if (n.kind === 'map') {
    if (!isObj(v)) return v;
    const text = n.value.kind === 'text' && n.value.allowEmpty;
    const out: O = { ...v };
    if (!text) return Object.fromEntries(Object.entries(v).map(([id, x]) => [id, fill(n.value, x, undefined, '')]));
    // A label in one language: the Hub falls back to English, so English is never left empty.
    const first = Object.values(v).find((x) => typeof x === 'string' && x !== '');
    for (const id of n.keys) if (!has(v, id)) out[id] = id === 'en' && first !== undefined ? first : '';
    return out;
  }
  if (!isObj(v)) return v;
  const node = branchFor(n, v);
  if (!node) return v;
  const base = isObj(full) ? full : undefined;
  const out: O = {};
  const added: string[] = [];
  for (const [id, child] of Object.entries(node.keys)) {
    if (has(v, id)) out[id] = fill(child, v[id]!, base?.[id], id);
    else {
      const x = leftOut(id, child, base?.[id]);
      if (x === undefined) continue;
      out[id] = x;
      added.push(id);
    }
  }
  // Keys the contract does not know stay, so the reader names them.
  for (const id of Object.keys(v)) if (!has(out, id)) out[id] = v[id]!;
  // A block the document placed itself is not placed a second time by a slot that was left out.
  if (key === 'slots' && added.length > 0) {
    const placed = new Set(Object.entries(out).flatMap(([id, l]) => (added.includes(id) || !Array.isArray(l) ? [] : l.map(blockIn))));
    for (const id of added) if (Array.isArray(out[id])) out[id] = (out[id] as Json[]).filter((x) => !placed.has(blockIn(x)));
  }
  return out;
}

/** The template a document writes out at "<view>/<screen>[/<nest>]" of a page, or null. */
function templateAt(page: Json | undefined, addr: string): O | null {
  const [view, screen, nest] = addr.split('/');
  let at: Json | undefined = isObj(page) && isObj(page.views) ? page.views[view!] : undefined;
  at = isObj(at) ? at[screen!] : undefined;
  if (nest) at = isObj(at) && isObj(at.nested) ? at.nested[nest] : undefined;
  return isObj(at) && isObj(at.slots) ? at : null;
}

/** The blocks that may never be missing, put back at the Full Hub's place where a written arrangement lacks them. */
function putBackRequired(doc: O, cat: Catalogue): void {
  const pages = isObj(doc.layout) && isObj(doc.layout.pages) ? doc.layout.pages : null;
  if (!pages) return;
  const full = fullPages(cat);
  for (const b of requiredBlocks(cat))
    for (const addr of b.at) {
      const t = templateAt(pages[b.page], addr);
      const f = templateAt(full[b.page], addr);
      if (!t || !f) continue;
      const slots = t.slots as O;
      if (Object.values(slots).some((l) => Array.isArray(l) && l.some((x) => blockIn(x) === b.id))) continue;
      for (const [slot, list] of Object.entries(f.slots as O)) {
        const i = (list as Json[]).findIndex((x) => blockIn(x) === b.id);
        const mine = slots[slot];
        if (i >= 0 && Array.isArray(mine)) putIn(mine, list as Json[], i);
      }
    }
}

/** Puts the block at `i` of the Full Hub's list into a written one: right after the nearest block that stands before it
 *  there, else first. */
function putIn(mine: Json[], list: readonly Json[], i: number): void {
  let to = 0;
  for (let j = i - 1; j >= 0 && to === 0; j--) to = mine.findIndex((x) => blockIn(x) === blockIn(list[j]!)) + 1;
  mine.splice(to, 0, copyJson(list[i]!));
}

const dashboardOf = (doc: Json): O | null => templateAt(isObj(doc) && isObj(doc.layout) && isObj(doc.layout.pages) ? doc.layout.pages.home : undefined, 'main/dashboard');
/** What Home greets with and a dashboard does without, unless the document names it (examples.ts leaves out the same). */
export const GREETINGS: readonly string[] = ['home.start', 'home.welcome', 'home.ask'];

/** In the cards of Home: every usual card the document does not place itself, in the usual order. */
export const USUAL = 'usual';
export const homeSlots = (doc: Json): O | null => (dashboardOf(doc)?.slots as O | undefined) ?? null;

/** Writes "usual" out. It means the Home the person knows with something added, so what Home greets with and its questions
 *  come back too, also where an earlier design had taken them away. Said twice it stays as it is, for the reader. */
function writeUsual(doc: O): void {
  const slots = homeSlots(doc);
  const at = Array.isArray(slots?.cards) ? slots.cards.indexOf(USUAL) : -1;
  if (!slots || at < 0 || (slots.cards as Json[]).lastIndexOf(USUAL) !== at) return;
  const full = homeSlots(fullWritten())!;
  const placed = new Set(Object.values(slots).flatMap((l) => (Array.isArray(l) ? l.map(blockIn) : [])).map((id) => (id === null || id.includes('.') ? id : `home.${id}`)));
  const others = (slot: string): Json[] => copyJson((full[slot] as Json[]).filter((x) => !placed.has(blockIn(x)))) as Json[];
  (slots.cards as Json[]).splice(at, 1, ...others('cards'));
  if (Array.isArray(slots.lead)) {
    const list = full.lead as Json[];
    for (const [i, x] of list.entries()) if (GREETINGS.includes(blockIn(x)!) && !placed.has(blockIn(x))) putIn(slots.lead, list, i);
  } else if (!has(slots, 'lead')) slots.lead = others('lead');
  if (!has(slots, 'faq') || (Array.isArray(slots.faq) && slots.faq.length === 0)) slots.faq = others('faq');
}

/** A whole document with "usual" in place of the usual cards of its Home, or as it is when they are not all there. */
export function shortenUsual(whole: Json): Json {
  const cards = homeSlots(whole)?.cards;
  if (!Array.isArray(cards)) return whole;
  const order = (homeSlots(fullWritten())!.cards as Json[]).map((x) => JSON.stringify(x));
  const nr = cards.map((x) => order.indexOf(JSON.stringify(x)));
  // The longest run of them that keeps their order.
  let [from, most] = [0, 0];
  for (let i = 0; i < nr.length; i++) {
    let j = i;
    while (j < nr.length && nr[j]! >= 0 && (j === i || nr[j]! > nr[j - 1]!)) j++;
    if (j - i > most) [from, most] = [i, j - i];
  }
  if (most < 2) return whole;
  const cut = copyJson(whole);
  (homeSlots(cut)!.cards as Json[]).splice(from, most, USUAL);
  return JSON.stringify(completeDocument(cut)) === JSON.stringify(whole) ? cut : whole;
}

let beside: O | null = null;
/** What left-out keys of a document with tiles become: the Full Hub without the greetings and the questions, its cards in
 *  the order they are written. */
function dashboardWritten(): O {
  if (beside) return beside;
  const full = copyJson(fullWritten()) as O;
  const slots = dashboardOf(full)!.slots as O;
  slots.lead = (slots.lead as Json[]).filter((x) => !GREETINGS.includes(blockIn(x)!));
  slots.faq = [];
  beside = full;
  return full;
}

const usualTiers = (): Record<'phone' | 'tablet' | 'desktop', O> => ((fullWritten().layout as O).shell as O).tiers as Record<'phone' | 'tablet' | 'desktop', O>;
/** The usual frame with the menu on the other side: every row keeps its regions, notices and Ask included. */
const MENU_RIGHT: O = {
  areas: [['notice', 'notice', 'notice'], ['top', 'top', 'side'], ['line', 'line', 'side'], ['main', 'dock', 'side']],
  cols: ['fr', { runtime: 'dock' }, { runtime: 'sidebar' }],
};
/** The bar at the top of a frame somebody asks for to have less around the page: the account menu, and the bell, which every
 *  bar has. The realm and the computer, the search and AI are rows of that menu then (shell/TopBar.tsx). */
const QUIET_BAR = ['account'];
/** Frames a short document may name with one word as `layout.shell`: the usual one with this much changed from the tablet
 *  on. A phone keeps its menu at the bottom and takes only the bar at the top. nav "rail" and not railDefault: that one
 *  gives way to what the person folded or unfolded before. No word for "tabs": a wider window draws none, so it would be a
 *  Hub without a menu. A word is written out when the design is made, so a design kept before a word's meaning changed
 *  stays as it was. */
export const FRAMES = {
  simple: { topbar: QUIET_BAR },
  icons: { nav: 'rail', topbar: QUIET_BAR },
  'no-menu': { nav: 'none', topbar: QUIET_BAR },
  'menu-right': MENU_RIGHT,
} as const satisfies Record<string, O>;

/** Writes a frame's word out. A tablet the document does not name is the usual one with what the desktop names, but for
 *  how Ask opens and how the menu is folded: following the desktop there, the columns would have no room. */
function writeFrame(doc: O): void {
  const layout = isObj(doc.layout) ? doc.layout : null;
  if (!layout) return;
  // In a whole document "simple" is the ready-made theme's own frame (documents.ts BUILTIN_SHELLS), which stays as it is.
  if (layout.shell === 'simple' && has(doc, 'v') && has(layout, 'tokens') && has(layout, 'density') && has(layout, 'pages')) return;
  const named = typeof layout.shell === 'string' && has(FRAMES, layout.shell) ? (FRAMES as Record<string, O>)[layout.shell]! : null;
  if (named) {
    const usual = usualTiers();
    layout.shell = {
      tiers: {
        ...(has(named, 'topbar') ? { phone: { ...copyJson(usual.phone), topbar: copyJson(named.topbar!) } } : {}),
        tablet: { ...copyJson(usual.tablet), ...copyJson(named) },
        desktop: { ...copyJson(usual.desktop), ...copyJson(named) },
      },
    };
    return;
  }
  const tiers = isObj(layout.shell) && isObj(layout.shell.tiers) ? layout.shell.tiers : null;
  if (!tiers || !isObj(tiers.desktop) || has(tiers, 'tablet')) return;
  const usual = copyJson(usualTiers().tablet) as O;
  tiers.tablet = { ...usual, ...copyJson(tiers.desktop), ask: usual.ask!, railDefault: usual.railDefault! };
}

/** The whole document a short one means. Anything that is not an object comes back as it is (the reader refuses it). */
export function completeDocument(short: Json, cat: Catalogue = CURRENT): Json {
  if (!isObj(short)) return short;
  const tiles = Array.isArray(short.tiles) && short.tiles.length > 0;
  const framed = copyJson(short) as O;
  writeFrame(framed);
  writeUsual(framed);
  const doc = fill(DOCUMENT_CONTRACT, framed, tiles ? dashboardWritten() : fullWritten(), '');
  if (!isObj(doc)) return doc;
  if (tiles) {
    const said = dashboardOf(short);
    const dash = dashboardOf(doc);
    if (said && dash && !has(said, 'variant')) dash.variant = 'ordered';
  }
  putBackRequired(doc, cat);
  return doc;
}
