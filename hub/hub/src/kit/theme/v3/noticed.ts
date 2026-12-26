// What a person notices first in a finished design, as far as a program can see it for certain: warnings for the agent that
// made it, never a fault. Only what holds for any wish stands here; what depends on the wish stands in the agent's
// instructions. draft.ts adds them to its other warnings.
//
// - At most NOTICED_MAX for one draft, what people see first at the top, and one for each kind, which names the other
//   places too: from a long list a small model changes too much, or gives up.
// - What the picture does not show for certain is not said: a word that may be in another language of the same letters, a
//   wished mood, a list with fewer rows than its box.
// - What is said of boxes and titles holds for the four columns of a wide window, so not for Home, whose tiles are wider.
//
// Pure, and safe on any value: what it does not know it leaves out.
import { oklch } from '../colour';
import { HOODY_SEEDS, type Mode } from '../derive';
import { rgbOf } from '../lab';
import type { Role } from '../schema';
import { blockOf, CURRENT, type SizeClass } from './catalogue';
import type { Place } from './draft';
import type { Warning } from './program';
import { homeSlots, isObj } from './short';
import { fieldOf, kindOf, STATES, type TileKind } from './tiles';
import type { Json } from './walk';

type O = Record<string, Json>;
export const NOTICED_MAX = 4;

/** The kinds, in the order in which people see them. */
const KINDS = ['menu', 'accent', 'tint', 'line', 'twice', 'curve', 'tall', 'title', 'language', 'date', 'state', 'count'] as const;
type Kind = (typeof KINDS)[number];
/** `with`: the other tile, where it is about two. */
interface Found extends Warning {
  kind: Kind;
  needs: string;
  with?: string;
}

/** A placed tile, in the order of the page. */
interface Placed {
  id: string;
  title: string;
  kind: TileKind;
  /** What stands under the key of its kind. */
  body: O;
  size: SizeClass;
}
const listOf = (v: Json | undefined): Json[] => (Array.isArray(v) ? v : []);
const objects = (v: Json | undefined): O[] => listOf(v).filter(isObj);
const at = (v: Json | undefined, ...keys: readonly string[]): Json | undefined => keys.reduce<Json | undefined>((x, key) => (isObj(x) ? x[key] : undefined), v);

function placedOf(doc: Json): Placed[] {
  const tiles = objects(at(doc, 'tiles'));
  return objects(homeSlots(doc)?.cards).flatMap((p): Placed[] => {
    const block = blockOf(CURRENT, String(p.block));
    const tile = block?.tile ? tiles.find((t) => t.id === block.tile) : undefined;
    const kind = tile && kindOf(tile);
    const body = kind && tile[kind];
    return tile && kind && isObj(body) ? [{ id: String(tile.id), title: String(tile.title), kind, body, size: (p.size === 'default' ? (block?.defaultSize ?? 's') : p.size) as SizeClass }] : [];
  });
}

const ownEntry = (doc: Json, id: Json | undefined): O | undefined => objects(at(doc, 'own')).find((o) => o.id === id);
/** What the example of an own entry has at a field; undefined without an example. */
const exampleAt = (doc: Json, v: Json | undefined): unknown => (isObj(v) && typeof v.field === 'string' ? fieldOf(ownEntry(doc, v.from)?.example, v.field) : undefined);
const ONE: readonly SizeClass[] = ['xs', 's'];
const THREE: readonly SizeClass[] = ['l', 'xl'];
const change = (c: Json): string => JSON.stringify(c);

// ---------------------------------------------------------------- the menu

/** Only for a design in Home's place: beside it the menu is the Hub's. */
function menu(doc: Json, tiles: readonly Placed[]): Found[] {
  const nav = at(doc, 'nav');
  if (isObj(nav)) {
    const ids = objects(nav.groups).flatMap((g) => objects(g.entries).map((e) => e.id));
    // Without a menu beside the page nothing stands open.
    if (nav.more !== 'drawer' || ids.length === 0 || ids.includes('home') || at(doc, 'layout', 'shell', 'tiers', 'desktop', 'nav') === 'none') return [];
    return [{ kind: 'menu', path: 'nav.groups', says: 'have no "home", the page the person is on: it then lies in the list of the other pages, and that whole list stands open in the menu', needs: `${change({ path: 'nav.groups.0.entries', insert: { id: 'home' }, at: 0 })}: list "home" first` }];
  }
  if (nav !== 'account' || at(doc, 'layout', 'shell') !== 'default' || tiles.length === 0 || tiles.length !== listOf(homeSlots(doc)?.cards).length || tiles.some((t) => t.kind !== 'links')) return [];
  return [{ kind: 'menu', path: 'nav', says: 'is the usual menu with more than twenty entries, and it stands beside a page that has only links to a few of them', needs: '"nav" with "home" first and then only the places the person uses (catalogue, part nav), unless they asked to keep the menu' }];
}

// ---------------------------------------------------------------- colours

const OURS = HOODY_SEEDS.colours;
const HALVES: readonly Mode[] = ['light', 'dark'];
/** Below this strength (chroma) a page looks grey or white beside a coloured button. Of the pictures, one at 0.010 was seen
 *  as grey and one at 0.024 as coloured. */
const PALE = 0.015;

function colours(doc: Json, place: Place): Found[] {
  const own = (half: Mode, role: Role): boolean => {
    const c = at(doc, 'look', 'colours', half, role);
    // Hoody's dark colours by day are the usual ones too: a person who wants it dark changed no colour.
    return typeof c === 'string' && HALVES.every((h) => OURS[h][role].toLowerCase() !== c.toLowerCase());
  };
  const pale = (half: Mode): boolean => {
    const c = at(doc, 'look', 'colours', half, 'ground');
    return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) && oklch(rgbOf(c))[1] < PALE;
  };
  const AROUND: readonly Role[] = ['ground', 'card', 'fill', 'line', 'ink', 'muted', 'link'];
  const left = HALVES.filter((h) => !own(h, 'accent') && (own(h, 'ground') || own(h, 'card')) && AROUND.filter((r) => own(h, r)).length >= 4);
  const only = HALVES.filter((h) => own(h, 'accent') && !(['card', 'fill', 'muted'] as const).some((r) => own(h, r)) && pale(h) && (place !== 'home' || !own(h, 'sidebar')));
  const under = (halves: readonly Mode[]): string => halves.join(' and ');
  return [
    ...(left.length === 0 ? [] : [{ kind: 'accent' as const, path: `look.colours.${left[0]!}.accent`, says: `is still the usual bright yellow (${under(left)}), and the colours around it are your own: the main button does not belong to them`, needs: '"accent" in a strong colour that goes with yours, and "onAccent" that reads well on it' }]),
    ...(only.length === 0 ? [] : [{ kind: 'tint' as const, path: `look.colours.${only[0]!}`, says: `colours only buttons, links and thin lines (${under(only)}): the page, the tiles and the soft areas look as usual, grey and white`, needs: 'when the person wished for a colour or a mood, give "ground", "card", "fill", "line" and "muted" that colour too, so that one sees it at once; leave it only when they asked for buttons or links' }]),
  ];
}

// ---------------------------------------------------------------- figures

/** What a tile shows, each as one word: figures and series by the place they come from, and rows by their columns. */
interface Shows {
  one: string[];
  rows: string[];
}
const cell = (rows: O, field: Json | undefined): string[] => (typeof field === 'string' && field !== 'none' ? [`${String(rows.from)}.${String(rows.field)}.*.${field}`] : []);
function source(v: Json | undefined, hub: string): string[] {
  if (!isObj(v)) return [];
  if (typeof v.hub === 'string') return [`${hub}:${v.hub}`];
  if (typeof v.computer === 'string') return [`${v.computer}:${String(v.reads)}`];
  return typeof v.from === 'string' ? [`${v.from}.${String(v.field)}`] : [];
}
function showsOf({ kind, body }: Placed): Shows {
  const rows = isObj(body.rows) ? body.rows : null;
  switch (kind) {
    case 'number': return { one: [...source(body.reads, 'number'), ...source(body.line, 'number')], rows: [] };
    case 'meter': return { one: source(body.reads, 'number'), rows: [] };
    case 'state': return { one: source(body.reads, 'state'), rows: [] };
    case 'chart': return { one: objects(body.series).flatMap((s) => source(s.reads, 'number')), rows: [] };
    case 'computers': return { one: [], rows: objects(body.rows).flatMap((r) => listOf(body.reads).map((x) => `${String(r.computer)}:${String(x)}`)) };
    case 'table': return { one: [], rows: rows ? objects(body.columns).flatMap((c) => cell(rows, c.field)) : [] };
    case 'list': return { one: [], rows: !rows ? [] : typeof rows.from === 'string' ? ['name', 'small', 'state'].flatMap((key) => cell(rows, rows[key])) : source(rows, 'list') };
    default: return { one: [], rows: [] };
  }
}
/** Whether two tiles show the same: a figure or a series twice, one that the other has as a column, or rows of which the
 *  other has every column. */
function same(a: Shows, b: Shows): boolean {
  if (a.one.some((x) => b.one.includes(x) || b.rows.includes(x)) || b.one.some((x) => a.rows.includes(x))) return true;
  const [less, more] = a.rows.length < b.rows.length ? [a.rows, b.rows] : [b.rows, a.rows];
  return less.length > 0 && less.every((x) => more.includes(x));
}

/** The names a word may have for one or many: "branches" for "branch", "exams" for "exam". */
const forms = (word: string): string[] => [word, ...(word.endsWith('s') ? [word.slice(0, -1)] : []), ...(word.endsWith('es') ? [word.slice(0, -2)] : []), ...(word.endsWith('ies') ? [`${word.slice(0, -3)}y`] : [])];
/** What a field counts by its name: "branch_count" and "number_of_branches" count branches; null when the name says no
 *  count ("room_number" does not). */
function counted(field: string): string | null {
  const name = field.toLowerCase();
  return /^(.+?)[_-]count$/.exec(name)?.[1] ?? /^(?:count[_-](?:of[_-])?|number[_-]of[_-])(.+)$/.exec(name)?.[1] ?? null;
}
/** The rows a number counts, when that is certain: all computers or Bots of the Hub beside their list, or a field of the
 *  same own entry that is named as the count of the list. `shown`: how many its list shows at most; `rows`: how many the
 *  example has. */
function countOf(doc: Json, n: Placed, l: Placed): { count: unknown; rows: number; shown: number } | null {
  const [r, rows] = [n.body.reads, l.body.rows];
  if (n.kind !== 'number' || (l.kind !== 'list' && l.kind !== 'table') || !isObj(r) || !isObj(rows)) return null;
  const shown = typeof l.body.show === 'number' ? l.body.show : 0;
  if (typeof r.hub === 'string') return rows.hub === 'computers' && r.hub === 'computers.all' ? { count: 0, rows: 0, shown } : rows.hub === 'bots' && r.hub === 'bots.all' ? { count: 0, rows: 0, shown } : null;
  if (typeof r.field !== 'string' || typeof rows.field !== 'string' || r.from !== rows.from) return null;
  const what = counted(r.field);
  const list = exampleAt(doc, rows);
  return what !== null && Array.isArray(list) && forms(what).some((w) => forms(rows.field as string).some((x) => x.toLowerCase() === w)) ? { count: exampleAt(doc, r), rows: list.length, shown } : null;
}

const numbers = (v: unknown): number[] => (Array.isArray(v) && v.every((x) => typeof x === 'number') ? (v as number[]) : []);
/** Why the "line" of a number is no course over time, or null when it may be one. */
function noCourse(doc: Json, n: Placed, tiles: readonly Placed[]): string | null {
  const line = n.body.line;
  if (!isObj(line) || typeof line.field !== 'string') return null;
  const seen = source(line, 'number')[0]!;
  const rows = tiles.find((t) => t.id !== n.id && showsOf(t).rows.includes(seen));
  if (rows) return `has a "line" over the rows of ${rows.id}: separate entries, no course over time`;
  const course = numbers(exampleAt(doc, line));
  const [value, before] = [exampleAt(doc, n.body.reads), exampleAt(doc, n.body.before)];
  // A course runs from old to new and ends at today's value, or at the one before it. A list in order of size that begins
  // at the number is one of separate things, the nearest first; without that order the same first value may be chance.
  const ordered = (sign: 1 | -1): boolean => course.every((x, i) => i === 0 || (x - course[i - 1]!) * sign > 0);
  if (course.length < 3 || course[0] !== value || course.at(-1) === before || !(ordered(1) || ordered(-1))) return null;
  return 'has a "line" that begins at the number and only leads away from it: no course from old to new';
}

function figures(doc: Json, tiles: readonly Placed[]): Found[] {
  const out: Found[] = [];
  const shows = tiles.map(showsOf);
  const noLine = (t: Placed): string => `${change({ path: `tiles.${t.id}.number.line`, value: 'none' })}`;
  tiles.forEach((t, i) => {
    const why = t.kind === 'number' ? noCourse(doc, t, tiles) : null;
    if (why !== null) out.push({ kind: 'line', path: `tiles.${t.id}`, says: `${why}, so the curve means nothing`, needs: `${noLine(t)}, and size s or m for the number` });
    else if (isObj(t.body.line) && THREE.includes(t.size)) out.push({ kind: 'curve', path: `tiles.${t.id}`, says: 'is a large curve without days or values: nobody can read what its points are', needs: 'when the person asked for the course, a "chart" of the same field with "labels" at this size and the number at s after it; else the number alone, without "line", at s or m' });
    for (let j = 0; j < i; j++) {
      const first = tiles[j]!;
      const [a, b] = [shows[j]!, shows[i]!];
      const count = countOf(doc, t, first) ?? countOf(doc, first, t);
      const [number, list] = t.kind === 'number' ? [t, first] : [first, t];
      const twice = (path: string, says: string, needs: string): void => { out.push({ kind: 'twice', path, with: path.endsWith(first.id) ? t.id : first.id, says, needs }); };
      const lined = [first, t].find((x) => isObj(x.body.line) && same({ one: source(x.body.line, 'number'), rows: [] }, x === t ? a : b));
      if (lined) {
        // Rows under a curve are told of as "line".
        if (noCourse(doc, lined, tiles) === null) twice(`tiles.${lined.id}`, `has a "line" of the same figures as ${lined === t ? first.id : t.id}`, `${noLine(lined)}, and size s or m for the number`);
      } else if (same(a, b)) twice(`tiles.${t.id}`, `shows the same figures as ${first.id}`, `keep the one that answers the wish best and take the other away: ${change({ path: `tiles.${t.id}`, remove: true })}`);
      else if (count && count.count === count.rows) twice(`tiles.${number.id}`, `only counts the rows that ${list.id} shows`, `${change({ path: `tiles.${number.id}`, remove: true })}: the list says it already`);
      else if (first.title.toLowerCase() === t.title.toLowerCase()) twice(`tiles.${t.id}`, `has the same title as ${first.id}: "${t.title}"`, 'one tile in place of the two, or a title that says what this one shows');
      if (count && typeof count.count === 'number' && count.count > count.rows && count.count <= count.shown) {
        out.push({ kind: 'count', path: `tiles.${number.id}`, with: list.id, says: `says ${count.count} and the example of ${list.id} has ${count.rows} rows: the page contradicts itself`, needs: `the number ${count.rows} in "example", or as many rows` });
      }
    }
  });
  return out;
}

// ---------------------------------------------------------------- boxes and titles

/** Whether the tiles stand in four columns on a wide window: what is said of rows and widths below holds only there. A page
 *  of its own that asks for three gets four (program.ts outline). */
const inFour = (doc: Json): boolean => {
  const columns = at(doc, 'layout', 'pages', 'home', 'views', 'main', 'dashboard', 'columns');
  return columns !== 1 && columns !== 2;
};
const TALL: readonly TileKind[] = ['chart', 'table', 'list', 'computers', 'frame'];
/** What stands as one line at the size full. A meter does not, so nothing is said of one: there is no sure way out. */
const LINE: readonly TileKind[] = ['number', 'state'];
/** One figure as the only small tile beside a large one: its box is as tall as the large one. Two small ones after a large
 *  one stand one above the other (a lead block). Only on a page of its own: Home draws no lead block and no strip. */
function tall(tiles: readonly Placed[], every: number): Found[] {
  // A card of the Hub among them would shift the rows.
  if (tiles.length !== every) return [];
  const wide = (t: Placed | undefined): boolean => t !== undefined && THREE.includes(t.size) && (TALL.includes(t.kind) || isObj(t.body.line));
  const small = (t: Placed | undefined): boolean => t !== undefined && ONE.includes(t.size);
  const WIDTH: Readonly<Record<SizeClass, number>> = { xs: 1, s: 1, m: 2, l: 3, xl: 3, full: 4 };
  const out: Found[] = [];
  let used = 0;
  for (let i = 0; i < tiles.length; i++) {
    const [t, next] = [tiles[i]!, tiles[i + 1]];
    if (used + WIDTH[t.size] > 4) used = 0;
    if (used === 0 && wide(t) && small(next) && small(tiles[i + 2])) { i += 2; continue; }
    const pair = used === 0 && next && ((wide(t) && small(next)) || (small(t) && wide(next))) ? ([t, next] as const) : null;
    if (!pair) { used += WIDTH[t.size]; continue; }
    const [figure, large] = small(pair[0]) ? pair : [pair[1], pair[0]];
    if (LINE.includes(figure.kind)) out.push({ kind: 'tall', path: `tiles.${figure.id}`, says: `is one figure in a box as tall as ${large.id} beside it: mostly empty`, needs: `${change({ place: figure.id, size: 'full' })} for a strip of one line. Or, if the design has another small tile, both right after ${large.id}: they stand one above the other` });
    i += 1;
    used = 0;
  }
  return out;
}

/** Letters of a title that fit beside the mark "Example" on a tile of size s in a window of 1440, at the usual size of the
 *  letters. Beside the menu: 18 were seen to fit, 19 to be cut. Without the menu: reckoned from the wider tile. */
const ROOM = { beside: 18, screen: 24 } as const;
/** What an agent is told to aim at: a little less, for the wide letters of some words. */
const AIM = 2;
/** Chinese, Japanese and Korean letters are about one and a half times as wide, and their mark is shorter. */
const WIDE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const WIDER = 1.5;
/** The own entries a tile names, wherever in it. */
const namesOwn = (v: Json): string[] => (Array.isArray(v) ? v.flatMap(namesOwn) : isObj(v) ? Object.entries(v).flatMap(([key, x]) => (['from', 'computer', 'shows', 'on'].includes(key) && typeof x === 'string' ? [x] : namesOwn(x))) : []);

function titles(doc: Json, tiles: readonly Placed[], place: keyof typeof ROOM): Found[] {
  const scale = at(doc, 'look', 'type', 'scale');
  const larger = typeof scale === 'number' ? scale : 1;
  return tiles.flatMap((t): Found[] => {
    if (!ONE.includes(t.size) || !namesOwn(t.body).some((id) => isObj(ownEntry(doc, id)?.example))) return [];
    const letters = [...t.title];
    const each = letters.some((c) => WIDE.test(c)) ? WIDER : 1;
    const width = letters.reduce((n, c) => n + (WIDE.test(c) ? WIDER : 1), 0) * larger;
    if (width <= ROOM[place]) return [];
    return [{ kind: 'title', path: `tiles.${t.id}`, says: `has a title that is cut off at size ${t.size} beside the mark "Example": "${t.title}"`, needs: `a title of at most ${Math.floor((ROOM[place] - AIM) / larger / each)} characters, or size m` }];
  });
}

// ---------------------------------------------------------------- words

const LATIN = /\p{Script=Latin}/u;
const OTHER = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Tamil}\p{Script=Thai}]/u;
/** Told by the letters alone: every title is written in other letters than Latin ones, and a sentence of three words or more
 *  has none of them. A name ("Shopify", "Home Assistant") is shorter. */
function language(doc: Json, tiles: readonly Placed[]): Found[] {
  if (tiles.length === 0 || !tiles.every((t) => OTHER.test(t.title))) return [];
  return objects(at(doc, 'own')).flatMap((o): Found[] => {
    const says = String(o.says);
    if (OTHER.test(says) || says.split(/\s+/).filter((w) => LATIN.test(w)).length < 3) return [];
    return [{ kind: 'language', path: `own.${String(o.id)}.says`, says: `is in another language than the titles, and the person reads it at the top of the page: "${says}"`, needs: 'the same words in the language of the titles' }];
  });
}

const ISO = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}.*)?$/;
/** A column of dates that is written as they stand in the answer: year, month and day as numbers. */
function dates(doc: Json, tiles: readonly Placed[]): Found[] {
  return tiles.flatMap((t) => (t.kind !== 'table' || !isObj(t.body.rows) ? [] : objects(t.body.columns).flatMap((c, i): Found[] => {
    const rows = exampleAt(doc, t.body.rows);
    const values = Array.isArray(rows) && typeof c.field === 'string' ? rows.map((r) => fieldOf(r, c.field as string)).filter((v) => v !== undefined) : [];
    if (c.as !== 'text' || values.length === 0 || !values.every((v) => typeof v === 'string' && ISO.test(v))) return [];
    return [{ kind: 'date', path: `tiles.${t.id}.table.columns.${i}`, says: `shows a date as it stands in the data, such as ${String(values[0])}`, needs: `${change({ path: `tiles.${t.id}.table.columns.${i}.as`, value: 'time' })}: the Hub then writes it as the person reads dates` }];
  })));
}

/** One of the Hub's three words for a state, alone in a box. A word of the script's own ("Open") says what it means. */
function states(doc: Json, tiles: readonly Placed[]): Found[] {
  return tiles.flatMap((t): Found[] => {
    const reads = t.body.reads;
    const word = t.kind === 'state' && t.body.says === 'none' ? exampleAt(doc, reads) : undefined;
    if (!isObj(reads) || !STATES.some((x) => x === word)) return [];
    return [{ kind: 'state', path: `tiles.${t.id}`, says: `shows only the word "${String(word)}": nobody sees what it is about`, needs: `"says":{"from":"${String(reads.from)}","field":...} in this tile: a field with a short sentence that tells what is ${String(word)}, in the example too` }];
  });
}

// ---------------------------------------------------------------- together

/** Everything there is to see. Where two are about one tile and the first one's way out settles both, only the first. */
function allFound(doc: Json, place: Place): Found[] {
  const tiles = placedOf(doc);
  const all = [
    ...(place === 'home' ? menu(doc, tiles) : []), ...colours(doc, place), ...figures(doc, tiles),
    ...(place === 'home' || !inFour(doc) ? [] : [...tall(tiles, listOf(homeSlots(doc)?.cards).length), ...titles(doc, tiles, place)]), ...language(doc, tiles), ...dates(doc, tiles), ...states(doc, tiles),
  ];
  const settled: Partial<Record<Kind, readonly Kind[]>> = { curve: ['twice'], tall: ['twice'], title: ['twice', 'tall'] };
  return all.filter((f) => !all.some((g) => g.path === f.path && settled[f.kind]?.includes(g.kind))).sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
}

/**
 * The warnings of a design at a place. `before` is the accepted design a change builds on: what could be seen there too is
 * not said again, because the agent changes only what was asked.
 */
export function noticed(doc: Json, place: Place, before: { document: Json; place: Place } | null = null): Warning[] {
  const key = (f: Found): string => `${f.kind} ${f.path} ${f.with ?? ''}`;
  const known = new Set(before ? allFound(before.document, before.place).map(key) : []);
  const found = allFound(doc, place).filter((f) => !known.has(key(f)));
  return KINDS.flatMap((kind): Warning[] => {
    const [first, ...others] = found.filter((f) => f.kind === kind);
    if (!first) return [];
    const more = [...new Set(others.map((f) => f.path))].filter((p) => p !== first.path);
    return [{ path: first.path, says: more.length === 0 ? first.says : `${first.says}. The same at ${more.join(', ')}`, needs: first.needs }];
  }).slice(0, NOTICED_MAX);
}
