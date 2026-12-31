// From a tile of a theme document and what its sources answered to what is drawn. Pure: no reading, no React, no words of
// the Hub (Tile.tsx has them).
// - A value that is missing, of another kind or not readable is a Trouble with its place, never a 0 and never a guess.
// - What a script answers is drawn as text and numbers only: cleaned of control and direction marks, cut to its place,
//   and an address becomes a link only when it is a plain https one, with its host in sight.
// - A tile knows nothing about where it stands or how its sources are read (TileSources is the seam).
import { fieldOf, stateWord, webLink, type ActionId, type ColumnFormat, type HubList, type HubNumber, type HubState, type ComputerNumber, type ComputerRead, type ComputersTile, type OwnEntry, type OwnField, type StateWord, type Tile } from '../theme/v3/tiles';
import { figureOf, PLAIN_FIGURE, type FigureForm } from '../widgets/figures.pure';
import { dayOf } from './today.pure';

/** Why something cannot be drawn. */
export type Trouble =
  /** Nobody has said yet which script, computer or page answers this entry. */
  | { w: 'connect'; id: string; says: string; shape: OwnEntry['shape'] }
  /** The computer it is on is off. `to`: its place in the Hub. */
  | { w: 'asleep'; computer: string; to?: string }
  /** It does not run for another reason, told by the Hub's own word for its state: it may be on its way back. */
  | { w: 'notOn'; computer: string; state: 'starting' | 'paused' | 'failed' | 'reinstalled' | 'unknown'; to?: string }
  /** No answer: the line, the computer or the script. */
  | { w: 'unreachable' }
  | { w: 'slow' }
  /** The script, the computer or the page chosen for it is no longer there. `ask`: the entry it was chosen for, to choose anew. */
  | { w: 'gone'; ask?: { id: string; shape: OwnEntry['shape'] } }
  /** What stands behind the person's entries could not be read yet. */
  | { w: 'unread' }
  /** The script answered with an error of its own. */
  | { w: 'refused'; status: number }
  | { w: 'notJson' }
  | { w: 'tooLarge' }
  /** This session may not read it. */
  | { w: 'noAccess' }
  /** The chosen computer is not in the realm shown now. */
  | { w: 'realm' }
  /** Some of the person's computers did not answer: the value counts the others. */
  | { w: 'part' }
  /** A meter whose full length nobody named. */
  | { w: 'most' }
  /** The answer has no such field. */
  | { w: 'field'; field: string }
  /** It has the field, with something else in it. */
  | { w: 'kind'; field: string; wants: 'number' | 'numbers' | 'rows' | 'word' };

/** The entry a person has to choose something for before this can be drawn, or null when a choice is not what it needs. */
export function toChoose(why: Trouble): { id: string; shape: OwnEntry['shape'] } | null {
  return why.w === 'connect' ? { id: why.id, shape: why.shape } : why.w === 'gone' ? (why.ask ?? null) : null;
}

/** One source at this moment. `at`: when it answered, where that is known. `late`: the last good answer still stands, the
 *  newest try failed for this reason. `part`: some of the computers it counts over did not answer. */
export type Reading<T> = { s: 'loading' } | { s: 'ok'; v: T; at?: number; late?: Trouble; part?: true } | { s: 'no'; why: Trouble };

/** A number the Hub knows, in its own form; `most`: its natural full length (all computers, a computer's memory). `names`: what
 *  it counts, by name, where a person asks "which?" at once (the programs that failed). */
export interface HubFigure {
  v: number;
  form: FigureForm;
  most?: number;
  names?: readonly string[];
  /** The API stopped counting here: it is this many or more, drawn as "99+". */
  atLeast?: true;
}
export interface HubRow {
  id: string;
  name: string;
  small?: string;
  state?: StateWord;
  /** The Hub's own word for the state ("Running", "Waiting for you"). */
  word?: string;
  /** A place in the Hub ('/bots?sel=x'). */
  to?: string;
  /** When it happened (epoch milliseconds). */
  at?: number;
}
export interface HubWord {
  /** null: neither good nor bad (a computer that is starting); it comes with a `word`. */
  state: StateWord | null;
  /** The Hub's own word and sentence, when it has better ones than the three. */
  word?: string;
  says?: string;
}
/** What a page shown in a frame tile is. */
export interface HubPage {
  url: string;
  name: string;
}

/** What a button is for, once the person has chosen it: named by the Hub, never by the document. */
export interface HubButton {
  /** The computer, program, Bot, script or page it is for. */
  name: string;
  /** The computer it is on, for a program and a script. */
  computer?: string;
  /** Opens this place in the Hub, or this page in a new tab; with neither, the press is the host's to carry out. */
  to?: string;
  url?: string;
  /** Whether it can be pressed now (a computer that runs cannot be started). */
  can: boolean;
  /** Its last press is on the way, or how it ended. `unknown`: sent, and no answer says whether it was done. */
  last?: 'busy' | 'done' | 'failed' | 'unknown';
  /** A change was sent and its answer lost: nothing more is sent to the computer or program until that one is settled.
   *  `here`: sent from a dashboard, so it can be settled here; `was`: what was sent; `check`: a read can prove it. */
  held?: { id: string; here: true; was: 'start' | 'stop' | 'restart'; check: boolean } | { id: string; here: false };
}

/** Where a dashboard's values come from: the same shape at Home, on a page of its own, in a preview and in a test. */
export interface TileSources {
  /** The JSON answer behind an own data entry. */
  own: (id: string) => Reading<unknown>;
  page: (id: string) => Reading<HubPage>;
  number: (what: HubNumber) => Reading<HubFigure>;
  list: (what: HubList) => Reading<readonly HubRow[]>;
  state: (what: HubState) => Reading<HubWord>;
  computerNumber: (id: string, what: ComputerNumber) => Reading<HubFigure>;
  computerList: (id: string) => Reading<readonly HubRow[]>;
  computerState: (id: string) => Reading<HubWord>;
  /** What a button stands for. Asking never does it: only TileAct `do`, from a press, does. */
  button: (id: string, act: ActionId) => Reading<HubButton>;
  /** The Hub address of a destination id of the catalogue, or null when this Hub does not serve it. */
  open: (destination: string) => string | null;
  /** The example an own data entry shows while nobody ever connected it, else null (example.read.ts draws it). Every other
   *  source answers as if there were none, so a choice is still asked for and a button never takes a value from it. */
  example?: (id: string) => Exclude<NonNullable<OwnEntry['example']>, 'none'> | null;
}

/** The words the Hub has itself for exactly what a script answered: said in the person's language they still tell what is stopped,
 *  paused or failed. */
export type SameWord = 'running' | 'stopped' | 'paused' | 'failed' | 'waiting' | 'done';
const SAME: Readonly<Record<string, SameWord>> = { running: 'running', stopped: 'stopped', paused: 'paused', failed: 'failed', fail: 'failed', waiting: 'waiting', pending: 'waiting', done: 'done' };
/** What a script answered for a state. A word the lists know (theme/v3/tiles.ts STATE_WORDS) is no text of its own: the Hub says it in
 *  the person's language (tile.words.ts stateSays). Any other word is shown as it is. */
function ownState(v: unknown, most?: number): { tone: Tone; word?: string; same?: SameWord } {
  const tone = stateWord(v);
  if (!tone) { const word = typeof v === 'boolean' ? null : textOf(v, most); return { tone, ...(word ? { word } : {}) }; }
  const same = typeof v === 'string' ? SAME[v.trim().toLowerCase()] : undefined;
  return { tone, ...(same ? { same } : {}) };
}

export type Tone = StateWord | null;
export type Cell = { as: 'text'; text: string } | { as: 'figure'; v: number; form: FigureForm; /** It counts what is broken, and it is not 0. */ look?: true; names?: readonly string[] } | { as: 'trouble'; why: Trouble } | { as: 'time'; at: number; /** A date without a time, as it was answered. */ day?: string } | { as: 'state'; word: string; tone: Tone; same?: SameWord } | { as: 'none' };
export interface DrawnRow extends Omit<HubRow, 'to'> {
  to?: string;
  same?: SameWord;
  /** An address outside the Hub, with the host a person reads beside it. */
  web?: { url: string; host: string };
}
export interface DrawnLink { id: string; name: string; to?: string; web?: { url: string; host: string } }
export type Body =
  | { b: 'number'; v: number; form: FigureForm; /** This many or more (HubFigure). */ atLeast?: true; /** It counts what is broken, and it is not 0. */ look?: true; names?: readonly string[]; change?: { by: number; good: boolean | null }; line?: readonly (number | null)[] }
  | { b: 'meter'; v: number; most: number; form: FigureForm; /** This many or more (HubFigure). */ atLeast?: true; pct: number; tone: 'neutral' | 'warn' | 'danger'; /** A low value is the bad one. */ low: boolean }
  | { b: 'chart'; kind: 'line' | 'bars'; form: FigureForm; series: readonly { id: string; name: string; values: readonly (number | null)[] }[]; times?: readonly number[]; labels?: readonly string[] }
  | { b: 'table'; columns: readonly { id: string; head: string; end: boolean }[]; rows: readonly (readonly Cell[])[]; more: number }
  | { b: 'list'; rows: readonly DrawnRow[]; more: number }
  | { b: 'computers'; reads: readonly ComputerRead[]; rows: readonly ComputerLine[] }
  | { b: 'state'; tone: Tone; word?: string; same?: SameWord; says?: string }
  | { b: 'note'; text: string }
  | { b: 'links'; links: readonly DrawnLink[] }
  | { b: 'frame'; url: string; name: string }
  | { b: 'buttons'; buttons: readonly DrawnButton[] };
/** One computer of a `computers` tile: its values in the order of `reads`, or in place of all of them that they are on their
 *  way (`wait`) or why there are none. `own`: its entry. `to`: its place in the Hub. `late`: the values are older ones. */
export type ComputerLine = { id: string; own: string; name: string; to?: string } & ({ cells: readonly Cell[]; at?: number; late?: Trouble } | { wait: true } | { why: Trouble });
/** A button of an `actions` tile; `why`: what it needs before it can be one. */
export type DrawnButton = { id: string; act: ActionId; own: string } & ({ is: HubButton } | { why: Trouble });
export type Draw =
  | { s: 'loading' }
  | { s: 'no'; why: Trouble }
  | { s: 'empty' }
  /** `also`: the tile is drawn, one part of it (the change, one of the lines) could not be. */
  | { s: 'draw'; body: Body; at?: number; late?: Trouble; also?: Trouble };

// ---------------------------------------------------------------- words out of an answer

const TEXT_MOST = 200;
// Control characters, the marks that turn the reading direction, and the invisible ones that hide a text in another.
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]+/g;
/** A value of an answer as one line of text; null when it is none (nothing, a list, an object). */
export function textOf(v: unknown, most = TEXT_MOST): string | null {
  if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) return String(v);
  if (typeof v !== 'string') return null;
  // Cut before cleaning too: an answer may hold a text of 200 KB, and only its start is ever seen.
  const chars = Array.from(v.slice(0, most * 8).replace(HIDDEN, ' ').replace(/\s+/g, ' ').trim());
  if (chars.length === 0) return null;
  return chars.length > most ? `${chars.slice(0, most - 1).join('').trimEnd()}…` : chars.join('');
}

const ISO = /^\d{4}-\d{2}(-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?\s?(Z|[+-]\d{2}:?\d{2})?)?)?$/;
/** A moment: ISO text, or milliseconds since 1970 (a number of eleven digits and more, so a year stays a number). */
export function timeOf(v: unknown): number | null {
  if (typeof v === 'number') return v >= 1e10 && v < 1e14 ? v : null;
  if (typeof v !== 'string' || !ISO.test(v.trim())) return null;
  const t = Date.parse(v.trim().replace(' ', 'T'));
  return Number.isNaN(t) ? null : t;
}

/** An address a script answered, when a person may follow it: https, no sign-in in it. Else null, and it stays text. */
export function linkOf(v: unknown): { url: string; host: string } | null {
  if (typeof v !== 'string' || v.length > 2000 || v !== v.trim() || !/^https:\/\//i.test(v)) return null;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.username && !u.password && u.hostname !== '' ? { url: u.href, host: u.host } : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- readings

const no = (why: Trouble): Draw => ({ s: 'no', why });
const PART: Trouble = { w: 'part' };
type Written = { as: 'default' | FigureForm['as']; unit: string };
/** The document's form over the source's own: "default" keeps the source's, its unit where the document names none. */
function formOf(w: Written, own: FigureForm = PLAIN_FIGURE): FigureForm {
  if (w.as === 'default') return w.unit ? { as: own.as, unit: w.unit } : own;
  return { as: w.as, unit: w.unit };
}
const isOwn = (r: object): r is OwnField => 'from' in r && 'field' in r;

/** What two sources of one tile say together: the first that cannot be drawn decides, the older time is told. */
function join(a: { at?: number; late?: Trouble }, b: { at?: number; late?: Trouble }): { at?: number; late?: Trouble } {
  const at = a.at === undefined ? b.at : b.at === undefined ? a.at : Math.min(a.at, b.at);
  const late = a.late ?? b.late;
  return { ...(at !== undefined ? { at } : {}), ...(late ? { late } : {}) };
}

function field<T>(src: TileSources, f: OwnField, wants: Extract<Trouble, { w: 'kind' }>['wants'], read: (v: unknown) => T | null): Reading<T> {
  const r = src.own(f.from);
  if (r.s !== 'ok') return r;
  const raw = fieldOf(r.v, f.field);
  if (raw === undefined || raw === null) return { s: 'no', why: { w: 'field', field: f.field } };
  const v = read(raw);
  return v === null ? { s: 'no', why: { w: 'kind', field: f.field, wants } } : { ...r, v };
}
const numbers = (v: unknown): (number | null)[] | null => {
  if (!Array.isArray(v)) return null;
  const out = v.map((x) => figureOf(x));
  // A list in which nothing is a number is another list; one with gaps is drawn with its gaps.
  return v.length > 0 && out.every((x) => x === null) && v.some((x) => x !== null && x !== undefined) ? null : out;
};
const list = (v: unknown): readonly unknown[] | null => (Array.isArray(v) ? v : null);

function numberOf(src: TileSources, reads: Extract<Tile, { number: unknown }>['number']['reads']): Reading<HubFigure> {
  if ('hub' in reads) return src.number(reads.hub);
  if ('computer' in reads) return src.computerNumber(reads.computer, reads.reads);
  return field(src, reads, 'number', (v) => { const n = figureOf(v); return n === null ? null : { v: n, form: PLAIN_FIGURE }; });
}
const stamp = (g: { at?: number; late?: Trouble }) => ({ ...(g.at !== undefined ? { at: g.at } : {}), ...(g.late ? { late: g.late } : {}) });

// ---------------------------------------------------------------- the kinds

function number(t: Extract<Tile, { number: unknown }>['number'], src: TileSources): Draw {
  const got = numberOf(src, t.reads);
  if (got.s !== 'ok') return got;
  let told: { at?: number; late?: Trouble } = stamp(got);
  let also: Trouble | undefined = got.part && PART;
  let change: { by: number; good: boolean | null } | undefined;
  if (t.before !== 'none') {
    const b = field(src, t.before, 'number', figureOf);
    if (b.s === 'ok') {
      const by = got.v.v - b.v;
      change = { by, good: by === 0 || t.better === 'none' ? null : by > 0 === (t.better === 'up') };
      told = join(told, stamp(b));
    } else if (b.s === 'no') also = b.why;
  }
  let line: readonly (number | null)[] | undefined;
  if (t.line !== 'none') {
    const l = field(src, t.line, 'numbers', numbers);
    if (l.s === 'ok') { line = l.v; told = join(told, stamp(l)); } else if (l.s === 'no') also ??= l.why;
  }
  const broken = 'computer' in t.reads && t.reads.reads === 'programs.failed' && got.v.v > 0;
  return { s: 'draw', body: { b: 'number', v: got.v.v, form: formOf(t, got.v.form), ...(got.v.atLeast ? { atLeast: true as const } : {}), ...(broken ? { look: true as const, ...(got.v.names?.length ? { names: got.v.names } : {}) } : {}), ...(change ? { change } : {}), ...(line ? { line } : {}) }, ...told, ...(also ? { also } : {}) };
}

/** Where a level stands: above `warn` and `danger`, or below them when `danger` is the lower one (stock, a battery). */
export function levelOf(pct: number, warn: 'none' | number, danger: 'none' | number): { tone: 'neutral' | 'warn' | 'danger'; low: boolean } {
  const low = warn !== 'none' && danger !== 'none' && danger < warn;
  const past = (edge: 'none' | number) => edge !== 'none' && (low ? pct <= edge : pct >= edge);
  return { tone: past(danger) ? 'danger' : past(warn) ? 'warn' : 'neutral', low };
}

function meter(t: Extract<Tile, { meter: unknown }>['meter'], src: TileSources): Draw {
  const got = numberOf(src, t.reads);
  if (got.s !== 'ok') return got;
  const form = formOf(t, got.v.form);
  let told: { at?: number; late?: Trouble } = stamp(got);
  let most: number;
  if (t.most === 'default') {
    // Only a percentage has a full length of its own; for anything else the source must know it.
    const own = got.v.most ?? (form.as === 'percent' ? 100 : null);
    if (own === null) return no({ w: 'most' });
    most = own;
  } else if (typeof t.most === 'number') most = t.most;
  else {
    const m = field(src, t.most, 'number', figureOf);
    if (m.s !== 'ok') return m;
    most = m.v;
    told = join(told, stamp(m));
  }
  // Of nothing there is no share: a store with no room, a list of none.
  if (!(most > 0)) return { s: 'empty' };
  const pct = (got.v.v / most) * 100;
  return { s: 'draw', body: { b: 'meter', v: got.v.v, most, form, ...(got.v.atLeast ? { atLeast: true as const } : {}), pct, ...levelOf(pct, t.warn, t.danger) }, ...told, ...(got.part ? { also: PART } : {}) };
}

function chart(t: Extract<Tile, { chart: unknown }>['chart'], src: TileSources): Draw {
  const got = t.series.map((x) => field(src, x.reads, 'numbers', numbers));
  if (got.some((g) => g.s === 'loading')) return { s: 'loading' };
  const failed = got.find((g) => g.s === 'no');
  if (got.every((g) => g.s === 'no') && failed?.s === 'no') return failed;
  let told: { at?: number; late?: Trouble } = {};
  for (const g of got) if (g.s === 'ok') told = join(told, stamp(g));
  let also = failed?.s === 'no' ? failed.why : undefined;
  const series = t.series.map((x, i) => {
    const g = got[i]!;
    return { id: `s${i + 1}`, name: textOf(x.name) ?? '', values: g.s === 'ok' ? g.v : [] };
  });
  if (series.every((x) => x.values.every((v) => v === null))) return { s: 'empty' };
  let axis: { times?: readonly number[]; labels?: readonly string[] } = {};
  if (t.labels !== 'none') {
    const l = field(src, t.labels, 'rows', list);
    if (l.s === 'loading') return l;
    if (l.s === 'ok') {
      const times = l.v.map(timeOf);
      axis = times.length > 0 && times.every((x): x is number => x !== null) ? { times } : { labels: l.v.map((x) => textOf(x, 40) ?? '') };
      told = join(told, stamp(l));
    } else also ??= l.why;
  }
  return { s: 'draw', body: { b: 'chart', kind: t.form, form: formOf(t), series, ...axis }, ...told, ...(also ? { also } : {}) };
}

const MIDNIGHT = /^(\d{4}-\d{2}-\d{2})[T ]00:00(:00(\.0+)?)?\s?(Z|[+-]\d{2}:?\d{2})?$/;
/** A column of days as a program writes them: with a midnight behind each that nobody meant as a time.
 *  They are the days as written; where one value has another time of day, midnight is a time too and all stay as they are. */
function daysOf(column: readonly unknown[]): readonly unknown[] {
  const days = column.map((v) => (typeof v === 'string' ? (MIDNIGHT.exec(v.trim())?.[1] ?? v) : v));
  return days.some((v) => dayOf(v) === null && timeOf(v) !== null) ? column : days;
}

const NUMBER_COLUMNS: readonly ColumnFormat[] = ['number', 'percent', 'bytes', 'money', 'seconds'];
function cellOf(v: unknown, as: ColumnFormat, unit: string): Cell {
  const text = textOf(v);
  if (text === null) return { as: 'none' };
  if (as === 'time') {
    // A date alone is that day where the person is, and has no clock time to show.
    const day = dayOf(v);
    if (day !== null) return { as: 'time', at: day, day: text };
    const at = timeOf(v);
    return at === null ? { as: 'text', text } : { as: 'time', at };
  }
  if (as === 'state') return { as: 'state', word: '', ...ownState(v) };
  if (as !== 'text') {
    const n = figureOf(v);
    // "n/a" in a column of numbers is what the script said: it stays that word.
    return n === null ? { as: 'text', text } : { as: 'figure', v: n, form: { as, unit } };
  }
  return { as: 'text', text };
}

function table(t: Extract<Tile, { table: unknown }>['table'], src: TileSources): Draw {
  const got = field(src, t.rows, 'rows', list);
  if (got.s !== 'ok') return got;
  if (got.v.length === 0) return { s: 'empty' };
  const shown = got.v.slice(0, t.show);
  if (shown.every((r) => typeof r !== 'object' || r === null)) return no({ w: 'kind', field: t.rows.field, wants: 'rows' });
  const columns = t.columns.map((c) => { const all = shown.map((r) => fieldOf(r, c.field)); return c.as === 'time' ? daysOf(all) : all; });
  const rows = shown.map((_, i) => t.columns.map((c, k) => cellOf(columns[k]![i], c.as, c.unit)));
  // A column no row has a value for is a field that is not there, said once under the table.
  const gone = t.columns.find((c) => shown.every((r) => fieldOf(r, c.field) === undefined));
  if (gone && rows.every((r) => r.every((c) => c.as === 'none'))) return no({ w: 'field', field: gone.field });
  return {
    s: 'draw',
    body: { b: 'table', columns: t.columns.map((c, i) => ({ id: `c${i + 1}`, head: textOf(c.head) ?? '', end: NUMBER_COLUMNS.includes(c.as) })), rows, more: got.v.length - shown.length },
    ...stamp(got),
    ...(gone ? { also: { w: 'field', field: gone.field } as const } : {}),
  };
}

const named = (name: string): boolean => name !== '' && name !== 'none';
function listTile(t: Extract<Tile, { list: unknown }>['list'], src: TileSources): Draw {
  const r = t.rows;
  if (!('from' in r)) {
    const got = 'hub' in r ? src.list(r.hub) : src.computerList(r.computer);
    if (got.s !== 'ok') return got;
    // "Nothing here" is said only when every computer answered.
    if (got.v.length === 0) return got.part ? no(PART) : { s: 'empty' };
    return { s: 'draw', body: { b: 'list', rows: got.v.slice(0, t.show), more: Math.max(0, got.v.length - t.show) }, ...stamp(got), ...(got.part ? { also: PART } : {}) };
  }
  const got = field(src, r, 'rows', list);
  if (got.s !== 'ok') return got;
  if (got.v.length === 0) return { s: 'empty' };
  const shown = got.v.slice(0, t.show);
  // A list of plain texts is a list of names.
  const plain = shown.every((x) => typeof x !== 'object' || x === null);
  const names = shown.map((x) => textOf(plain ? x : fieldOf(x, r.name)));
  if (names.every((x) => x === null)) return no({ w: 'field', field: r.name });
  const rows = shown.map((x, i): DrawnRow => {
    const part = (f: string) => (plain || !named(f) ? undefined : fieldOf(x, f));
    const { tone, ...says } = ownState(part(r.state), 24);
    const at = timeOf(part(r.small));
    const smallText = at === null ? textOf(part(r.small), 80) : null;
    const web = linkOf(part(r.link));
    return { id: String(i), name: names[i] ?? '', ...(at !== null ? { at } : {}), ...(smallText ? { small: smallText } : {}), ...(tone ? { state: tone } : {}), ...says, ...(web ? { web } : {}) };
  });
  return { s: 'draw', body: { b: 'list', rows, more: got.v.length - shown.length }, ...stamp(got) };
}

/** Troubles of the computer itself: they hold for every value of its row, so the row says them once. */
const OF_COMPUTER: readonly Trouble['w'][] = ['connect', 'gone', 'asleep', 'notOn', 'realm', 'unread'];

/** One value of a computer as a cell. What it uses of its memory or disk is a share, so that the rows can be compared. */
function computerCell(src: TileSources, id: string, what: ComputerRead): Reading<Cell> {
  if (what === 'state') return mapOk(src.computerState(id), (v): Cell => ({ as: 'state', word: v.word ?? '', tone: v.state }));
  return mapOk(src.computerNumber(id, what), (f): Cell => {
    if (what === 'programs.failed' || what === 'programs.running') return { as: 'figure', v: f.v, form: f.form, ...(what === 'programs.failed' && f.v > 0 ? { look: true as const, ...(f.names?.length ? { names: f.names } : {}) } : {}) };
    const share = f.form.as === 'percent' ? f.v : f.most ? (f.v / f.most) * 100 : null;
    return share === null ? { as: 'figure', v: f.v, form: f.form } : { as: 'figure', v: Math.round(share), form: { as: 'percent', unit: '' } };
  });
}
const mapOk = <A, B>(r: Reading<A>, to: (v: A) => B): Reading<B> => (r.s === 'ok' ? { ...r, v: to(r.v) } : r);

function computers(t: ComputersTile, src: TileSources): Draw {
  const rows = t.rows.map((r, i): ComputerLine => {
    const to = placeOf(src, r.computer);
    const line = { id: `r${i + 1}`, own: r.computer, name: r.name, ...(to === null ? {} : { to }) };
    const got = t.reads.map((what) => computerCell(src, r.computer, what));
    const whole = got.find((g) => g.s === 'no' && OF_COMPUTER.includes(g.why.w));
    if (whole?.s === 'no') return { ...line, why: whole.why };
    if (got.some((g) => g.s === 'loading')) return { ...line, wait: true };
    const first = got[0];
    if (first?.s === 'no' && got.every((g) => g.s === 'no' && g.why.w === first.why.w)) return { ...line, why: first.why };
    const told = got.reduce<{ at?: number; late?: Trouble }>((all, g) => (g.s === 'ok' ? join(all, stamp(g)) : all), {});
    return { ...line, ...told, cells: got.map((g): Cell => (g.s === 'ok' ? g.v : g.s === 'no' ? { as: 'trouble', why: g.why } : { as: 'none' })) };
  });
  if (rows.length === 0) return { s: 'empty' };
  if (rows.every((r) => 'wait' in r)) return { s: 'loading' };
  return { s: 'draw', body: { b: 'computers', reads: t.reads, rows } };
}

function state(t: Extract<Tile, { state: unknown }>['state'], src: TileSources): Draw {
  let told: { at?: number; late?: Trouble };
  let body: Extract<Body, { b: 'state' }>;
  let also: Trouble | undefined;
  if (!isOwn(t.reads)) {
    const got = 'hub' in t.reads ? src.state(t.reads.hub) : src.computerState(t.reads.computer);
    if (got.s !== 'ok') return got;
    told = stamp(got);
    also = got.part && PART;
    body = { b: 'state', tone: got.v.state, ...(got.v.word ? { word: got.v.word } : {}), ...(got.v.says ? { says: got.v.says } : {}) };
  } else {
    const got = field(src, t.reads, 'word', (v) => (typeof v === 'boolean' || (typeof v === 'string' && textOf(v) !== null) ? { v } : null));
    if (got.s !== 'ok') return got;
    told = stamp(got);
    body = { b: 'state', ...ownState(got.v.v, 40) };
  }
  if (t.says !== 'none') {
    const says = field(src, t.says, 'word', (v) => textOf(v));
    if (says.s === 'ok') {
      body = { ...body, says: says.v };
      told = join(told, stamp(says));
    } else if (says.s === 'no') also = says.why;
  }
  return { s: 'draw', body, ...told, ...(also ? { also } : {}) };
}

function buttons(t: Extract<Tile, { actions: unknown }>['actions'], src: TileSources): Draw {
  const got = t.buttons.map((b) => src.button(b.on, b.do));
  if (got.length === 0) return { s: 'empty' };
  if (got.some((g) => g.s === 'loading')) return { s: 'loading' };
  const first = got[0]!;
  // One thing is missing for all of them: said once, with its way on, instead of once per button.
  if (first.s === 'no' && got.every((g, i) => g.s === 'no' && g.why.w === first.why.w && t.buttons[i]!.on === t.buttons[0]!.on)) return first;
  const out = t.buttons.flatMap((b, i): DrawnButton[] => {
    const g = got[i]!;
    const at = { id: `b${i + 1}`, act: b.do, own: b.on };
    return g.s === 'ok' ? [{ ...at, is: g.v }] : g.s === 'no' ? [{ ...at, why: g.why }] : [];
  });
  return { s: 'draw', body: { b: 'buttons', buttons: out } };
}

/** What a tile draws now. */
export function drawOf(tile: Tile, src: TileSources): Draw {
  if ('number' in tile) return number(tile.number, src);
  if ('meter' in tile) return meter(tile.meter, src);
  if ('chart' in tile) return chart(tile.chart, src);
  if ('table' in tile) return table(tile.table, src);
  if ('list' in tile) return listTile(tile.list, src);
  if ('computers' in tile) return computers(tile.computers, src);
  if ('state' in tile) return state(tile.state, src);
  if ('actions' in tile) return buttons(tile.actions, src);
  if ('note' in tile) return tile.note.text.trim() === '' ? { s: 'empty' } : { s: 'draw', body: { b: 'note', text: tile.note.text } };
  if ('frame' in tile) {
    const got = src.page(tile.frame.shows);
    return got.s === 'ok' ? { s: 'draw', body: { b: 'frame', ...got.v } } : got;
  }
  const links = tile.links.links.flatMap((l, i): DrawnLink[] => {
    const id = `l${i + 1}`;
    if ('open' in l.to) {
      const to = src.open(l.to.open);
      return to === null ? [] : [{ id, name: l.name, to }];
    }
    const url = webLink(l.to.web);
    return url === null ? [] : [{ id, name: l.name, web: { url, host: l.to.web.split('/')[0]! } }];
  });
  return links.length === 0 ? { s: 'empty' } : { s: 'draw', body: { b: 'links', links } };
}

/** The page of the Hub that holds what a source of the Hub tells, by the source's first word ("bots.waiting"). */
const PAGE_OF: Readonly<Record<string, string>> = { computers: 'computers', bots: 'bots', mail: 'mail', notifications: 'notifications', account: 'billing' };
/** The address of the page behind a tile whose value comes from the Hub itself or from one of the person's computers; null for
 *  own data (it has no page here), for a computer nobody has chosen yet and where this Hub does not serve that page. */
export function pageOf(tile: Tile, src: Pick<TileSources, 'open' | 'button'>): string | null {
  const reads = 'number' in tile ? tile.number.reads : 'meter' in tile ? tile.meter.reads : 'state' in tile ? tile.state.reads : 'list' in tile ? tile.list.rows : null;
  if (!reads) return null;
  if ('computer' in reads) return placeOf(src, reads.computer);
  if (!('hub' in reads)) return null;
  const page = PAGE_OF[reads.hub.split('.')[0]!];
  return page === undefined ? null : src.open(page);
}
/** The page of the computer behind an entry: where its button "Open" leads. */
function placeOf(src: Pick<TileSources, 'button'>, own: string): string | null {
  const b = src.button(own, 'computer.open');
  return b.s === 'ok' ? (b.v.to ?? null) : null;
}

/** The own data entries this tile asks a choice for now. */
export function choicesOf(tile: Tile, src: TileSources): string[] {
  const draw = drawOf(tile, src);
  const parts = draw.s !== 'draw' ? [] : draw.body.b === 'buttons' ? draw.body.buttons : draw.body.b === 'computers' ? draw.body.rows : [];
  const whys = draw.s === 'no' ? [draw.why] : parts.flatMap((x) => ('why' in x ? [x.why] : []));
  return whys.flatMap((why) => toChoose(why)?.id ?? []);
}

/** The own data entries a tile reads, for its "Connect" and "Try again". */
export function ownOf(tile: Tile): string[] {
  const out = new Set<string>();
  const visit = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(visit);
    else if (typeof v === 'object' && v !== null) {
      const o = v as Record<string, unknown>;
      if (typeof o.from === 'string') out.add(o.from);
      if (typeof o.computer === 'string') out.add(o.computer);
      Object.values(o).forEach(visit);
    }
  };
  visit(tile);
  if ('frame' in tile) out.add(tile.frame.shows);
  if ('actions' in tile) for (const b of tile.actions.buttons) out.add(b.on);
  return [...out];
}
