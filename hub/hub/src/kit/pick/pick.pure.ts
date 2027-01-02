// The rules of the Hub's one dropdown that are not drawing: what a row carries, what the search finds, in what order the rows stand.
import type { ReactNode } from 'react';
import { matchesSearch } from '../data/DataTableViewLogic';
import type { PixelSignName } from '../PixelSign';

/** ok: works. soon: comes by itself (starting). wait: not known. bad: failed. off: stopped, paused. */
export type PickTone = 'ok' | 'soon' | 'wait' | 'bad' | 'off';

/** One short fact on a row's second line or at the end of the closed field. Facts stand apart by space, never by dots. */
export interface PickBit {
  text: string;
  /** Draws a state dot before the text. The text names the state: the dot is never the only sign. */
  tone?: PickTone;
  /** A small drawing in the place of the dot, or before a quiet fact. Decorative: the text says it. */
  mark?: ReactNode;
  /** A country (alpha-2 code or its flag) before the text. */
  flag?: string;
  mono?: boolean;
  /** What the tip over its dot says, where the text alone could mean anything ("Computer is running"). */
  tip?: string;
  /** Never cut in a row: another fact gives way. A state is always kept. */
  keep?: boolean;
}

/** A labelled fact of the detail side: "Memory" and "8 GB". */
export interface PickFact {
  label: string;
  value: string;
  flag?: string;
  mark?: ReactNode;
  tone?: PickTone;
  mono?: boolean;
  /** A small bar under the value. */
  meter?: { used: number; max: number; low?: boolean };
  /** A size worth a glance (cores, memory, disk): stands large above the other facts. At most three. */
  big?: boolean;
  /** Explains the label: it gets a dotted line and this text on hover and focus. */
  tip?: string;
  /** The page of what `value` names (usePagesOf.ts): the value is a link to it, and the list closes on the way. */
  href?: string | undefined;
}

export interface PickRow {
  id: string;
  name: string;
  /** Drawn before the name, 24 px: a computer's letter, a Bot's face, a program's mark. */
  mark?: ReactNode;
  /** A country before the name, for rows that are places. */
  flag?: string;
  /** The name is an address, a path or a code. */
  mono?: boolean;
  /** The name is drawn in this font, in the list and in the closed field: the row chooses a font. */
  font?: string;
  /** One word after the name ("Current"). */
  tag?: string;
  bits?: readonly PickBit[];
  /** `bits` stand on the name's own line (OneLine.tsx): computers, servers, realms. */
  flat?: boolean;
  /** A sentence under the name, which wraps, in place of `bits` (a plain choice's one line of help). */
  line?: string;
  /** A reading at the row's end ("$12"). */
  figure?: string;
  /** What the detail is headed with, where the row's name is something else (a server's name; its row names the city). */
  title?: string;
  /** The detail side. No row with facts, note or more: the list has no detail side. */
  facts?: readonly PickFact[];
  /** The detail's last line: what choosing this row means. */
  note?: string;
  /** Anything else in the detail, between its head and its facts (the thinking levels). A function is drawn only as the detail stands. */
  more?: ReactNode | (() => ReactNode);
  /** What one can do with the thing itself, right under its name in the detail: a row of buttons (ComputerPower.tsx). */
  acts?: ReactNode;
  /** A change of it is under way and `acts` says which: the detail's head leaves the state out. */
  busy?: boolean;
  /** The country the detail's map points at. */
  place?: string;
  /** The sign in the detail's scene, where no map is drawn. */
  sign?: PixelSignName;
  /** Its own drawing there, 32 px, in place of the sign (a realm in its colour). */
  scene?: ReactNode;
  group?: string;
  groupLabel?: string;
  /** More words the search finds. */
  keywords?: readonly string[];
  /** Shown, not pickable, and says why. */
  disabledReason?: string;
  /** The way out of a row that can't be picked ("Start it", "Get another"): blue at the row's end, and Enter on the row takes it.
   *  The list closes first; `stays`: it stays open, to see the row change. `whole`: a press anywhere on the row takes it (a sign-in, never
   *  what starts or buys something). `quiet`: seen only while the row is marked, and also on a row that can be picked, where Enter and a
   *  press beside it still pick the row (Start of a computer that is off). */
  way?: { label: string; onPress: () => void; stays?: boolean; whole?: boolean; quiet?: boolean };
  /** Not pickable, where the row's own words say why already. */
  off?: boolean;
}

export const rowOff = (r: PickRow): boolean => !!r.off || !!r.disabledReason;

/** From this many rows on the search box stands there by itself. Typing opens it in a shorter list too. */
export const PICK_SEARCH_FROM = 8;
/** Rows drawn at once; the search finds the others. */
export const PICK_DRAWN = 200;

const words = (r: PickRow): Array<string | undefined> => [
  r.name, r.tag, r.figure, r.groupLabel ?? r.group, r.note, r.line, r.disabledReason,
  ...(r.bits ?? []).map((b) => b.text),
  ...(r.facts ?? []).flatMap((f) => [f.label, f.value]),
  ...(r.keywords ?? []),
];

/** Every typed word is somewhere in the row's shown facts. Rows whose name has it come first. */
export function findRows(rows: readonly PickRow[], query: string): PickRow[] {
  if (!query.trim()) return [...rows];
  const found = rows.filter((r) => matchesSearch(words(r), query));
  const named = new Set(found.filter((r) => matchesSearch([r.name], query)).map((r) => r.id));
  return [...found.filter((r) => named.has(r.id)), ...found.filter((r) => !named.has(r.id))];
}

export interface PickGroup {
  key: string;
  label?: string;
  rows: PickRow[];
}

/** The rows under their headings, last used first. A search shows one plain run, best match on top. */
export function groupRows(rows: readonly PickRow[], recent: readonly string[], recentLabel: string, searching: boolean): PickGroup[] {
  if (searching) return rows.length ? [{ key: 'found', rows: [...rows] }] : [];
  const used = recent.map((id) => rows.find((r) => r.id === id)).filter((r): r is PickRow => !!r && !rowOff(r)).slice(0, 3);
  const top = rows.length > used.length + 2 ? used : [];
  const out: PickGroup[] = top.length ? [{ key: '\u0000used', label: recentLabel, rows: top }] : [];
  for (const r of rows) {
    if (top.includes(r)) continue;
    const key = r.group ?? '';
    const label = r.groupLabel ?? r.group;
    const g = out.find((x) => x.key === key);
    if (g) g.rows.push(r);
    else out.push({ key, ...(label ? { label } : {}), rows: [r] });
  }
  return out;
}

/** A row that the page no longer has: its words stay where they are, and it does nothing. */
const goneRow = ({ way: _way, more: _more, acts: _acts, ...r }: PickRow): PickRow => ({ ...r, off: true });

/** No row of an open list moves (as in the menus, kit/overlays/Menu.still.ts): what was drawn keeps its place, a row that comes late joins
 *  at the end, one that goes stays there, off. `was`: as drawn so far; `now`: as it would be drawn anew, from `rows` (a search leaves some
 *  out); `all`: every row the page has. A list that shares no row with the one before, or whose `rows` leave out some the page still has
 *  (another view of them), is a new one. */
export function stillGroups(was: readonly PickGroup[], now: readonly PickGroup[], rows: readonly PickRow[], all: readonly PickRow[] = rows): { groups: PickGroup[]; fresh: boolean; late: boolean } {
  const here = new Map(rows.map((r) => [r.id, r] as const));
  const known = new Set(all.map((r) => r.id));
  const before = was.flatMap((g) => g.rows.map((r) => r.id));
  if ((now.length > 0 && !before.some((id) => here.has(id))) || before.some((id) => !here.has(id) && known.has(id))) return { groups: [...now], fresh: true, late: false };
  const drawn = new Set(before);
  const groups = was.map((g): PickGroup => ({ ...g, rows: g.rows.map((r) => here.get(r.id) ?? goneRow(r)) }));
  const keys = new Set([...was, ...now].map((g) => g.key));
  let late = false;
  for (const g of now) {
    const more = g.rows.filter((r) => !drawn.has(r.id));
    if (!more.length) continue;
    late = true;
    const last = groups.at(-1);
    if (last && last.label === g.label) {
      last.rows.push(...more);
      continue;
    }
    // Its heading stands further up already, or has none yet: it is said here, over the rows that came.
    let key = was.some((w) => w.key === g.key) ? `${g.key}+` : g.key;
    while (key !== g.key && keys.has(key)) key += '+';
    keys.add(key);
    groups.push({ ...g, key, rows: more });
  }
  return { groups, fresh: false, late };
}

/** The first `max` rows, and after them the chosen ones (`keep`): an open list always shows what is chosen. */
export function cutGroups(groups: readonly PickGroup[], max: number, keep: readonly string[] = []): PickGroup[] {
  let left = max;
  const out: PickGroup[] = [];
  for (const g of groups) {
    const room = Math.max(0, left);
    const rows = g.rows.length > room ? g.rows.filter((r, i) => i < room || keep.includes(r.id)) : g.rows;
    if (rows.length) out.push(rows === g.rows ? g : { ...g, rows });
    left -= g.rows.length;
  }
  return out;
}

/** The room above and below the rows, inside the stepped corners (both together). */
export const PICK_ROOM = 16;
/** A longer list than PICK_WHOLE rows is this tall and scrolls; up to that many all stand there, as far as the page has room. */
export const PICK_TALL = 392;
export const PICK_WHOLE = 12;

/** What the longest detail needs, in px. */
export const detailHeight = (rows: readonly PickRow[]): number => Math.min(PICK_TALL, Math.max(0, ...rows.map((r) => {
  const big = r.facts?.some((f) => f.big) ? 58 : 0;
  return 96 + big + (r.facts?.filter((f) => !f.big).length ?? 0) * 32 + (r.note || r.disabledReason ? 40 : 0) + (r.more ? 100 : 0) + (r.acts ? 48 : 0);
})));

/** How tall list and detail stand, in px: as tall as the longer of the two needs, and the same for every row. A line that wraps makes
 *  its row taller than reckoned here: Pick measures the drawn list too. A heading is 40: its line (18 in the default look) and the room over and under it. */
export function splitHeight(rows: readonly PickRow[]): number {
  const list = PICK_ROOM + rows.reduce((h, r) => h + ((r.bits?.length && !r.flat) || r.line || r.disabledReason ? 48 : 40), 0) + new Set(rows.map((r) => r.group).filter(Boolean)).size * 40;
  return Math.max(200, detailHeight(rows), rows.length > PICK_WHOLE ? Math.min(PICK_TALL, list) : list);
}

/** Where a list that is taller than its `room` starts, and how tall it stands, so that no row is cut at either edge. `tops`: where each
 *  heading and row begins, `full`: where the last one ends, `row`: the one to be seen, in the middle where that is possible,
 *  `from`: where the list stands now, without such a row. */
export function wholeRows(tops: readonly number[], full: number, room: number, row: { top: number; bottom: number } | null, from = 0): { start: number; height: number } {
  if (full <= room) return { start: 0, height: full };
  const last = full - room;
  const wish = Math.max(0, Math.min(last, row ? (row.top + row.bottom - room) / 2 : from));
  let start = (wish >= last ? tops.find((y) => y >= last) : tops.findLast((y) => y <= wish)) ?? 0;
  if (row && (row.top < start || row.bottom > start + room)) start = row.top;
  const end = [...tops, full].findLast((y) => y > start && y <= start + room) ?? start + room;
  return { start, height: end - start };
}

/** What the rows' notes say beyond their own lines, each once. */
export const notesOf = (rows: readonly PickRow[] | undefined): string[] => [...new Set((rows ?? []).filter((r) => r.note && r.note !== r.line).map((r) => r.note!))];

/** A detail side stands only where it says more than the row: facts, something drawn, or many different notes. Up to three notes stand
 *  at the foot of one plain list. */
export const hasDetail = (rows: readonly PickRow[] | undefined): boolean => !!rows?.some((r) => r.facts?.length || r.more) || notesOf(rows).length > 3;

// What was picked during this visit, newest first, for each kind of list. A page that keeps its own record passes `recent`.
const used = new Map<string, string[]>();
export const usedOf = (memory: string | undefined): readonly string[] => (memory ? used.get(memory) ?? [] : []);
export function noteUsed(memory: string | undefined, id: string): void {
  if (memory) used.set(memory, [id, ...(used.get(memory) ?? []).filter((x) => x !== id)].slice(0, 5));
}
