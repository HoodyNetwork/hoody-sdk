// What the search window lists, as plain data: the shell's own lists, a page's finds and the search's entries are all
// turned into this one shape, and only FindWindow.tsx draws it.
import type { PixelSignName } from '@kit';
import { stem, telling } from '../../search/match';

export const SCOPES = ['all', 'bots', 'computers', 'files', 'notes', 'mail', 'pages'] as const;
export type Scope = (typeof SCOPES)[number];
export const GROUPS = ['bots', 'computers', 'files', 'notes', 'mail', 'pages', 'settings', 'actions'] as const;
export type Group = (typeof GROUPS)[number];

export type FaceNow = 'rest' | 'working' | 'needs' | 'failed';
export type Mark =
  | { kind: 'bot'; name: string; state: FaceNow }
  | { kind: 'agent'; state: FaceNow }
  | { kind: 'computer'; name: string; color?: string | undefined }
  | { kind: 'sign'; sign: PixelSignName };
export type Tone = 'ok' | 'wait' | 'bad' | 'off';

export interface Thing {
  id: string;
  group: Group;
  name: string;
  to: string;
  mark: Mark;
  /** Second line: where it is, who sent it. */
  line?: string;
  state?: { tone: Tone; word: string };
  flag?: string;
  /** The computer it is, for its readings at the right. */
  computer?: string;
  /** Read out at the right: a label and a value each. `href`: the page of what the value names. */
  facts?: readonly { label: string; value: string; href?: string | undefined }[];
  /** A place: other words people say for it, never shown. */
  says?: string;
  /** One sentence at the right (the question a Bot waits with). */
  text?: string;
}

/** The words a place of a Bot or a computer is found by: it is listed only when both are typed ("mira files", "the files of mira"),
 *  so a name alone finds the Bot and "files" alone does not list every Bot's. A word of neither is let through only where both
 *  stand there whole ("why are the files of mira gone"). */
export function saysPlace(all: readonly string[], owner: readonly string[], place: readonly string[]): boolean {
  const begins = (w: string, list: readonly string[]) => list.some((x) => x.startsWith(w));
  const is = (w: string, list: readonly string[]) => list.some((x) => x === w || stem(x) === stem(w));
  const ofPlace = (w: string) => begins(w, place) || is(w, place);
  // Two words are a name being typed: a short one may be the start of the place, not filler.
  const typed = all.length < 3 ? all : telling(all);
  if (!typed.some((w) => begins(w, owner)) || !typed.some((w) => ofPlace(w) && !begins(w, owner))) return false;
  if (typed.every((w) => begins(w, owner) || ofPlace(w))) return true;
  return owner.length > 0 && owner.every((w) => typed.includes(w)) && typed.some((w) => is(w, place) && !owner.includes(w));
}

/** The one listed computer whose whole name stands in the words; undefined for none, and for two (which of them is meant is not
 *  known). A name inside another ("web" in "web 2") gives way to the longer one. */
export function namedIn<C extends { name: string }>(words: string, computers: readonly C[]): C | undefined {
  const text = words.toLowerCase();
  const letter = /[\p{L}\p{N}_-]/u;
  const spots = computers.flatMap((c) => {
    const name = c.name.trim().toLowerCase();
    const found: { c: C; from: number; to: number }[] = [];
    for (let at = name ? text.indexOf(name) : -1; at >= 0; at = text.indexOf(name, at + 1)) {
      if (!letter.test(text[at - 1] ?? ' ') && !letter.test(text[at + name.length] ?? ' ')) found.push({ c, from: at, to: at + name.length });
    }
    return found;
  });
  const own = new Set(spots.filter((x) => !spots.some((y) => y.from <= x.from && y.to >= x.to && y.to - y.from > x.to - x.from)).map((x) => x.c));
  return own.size === 1 ? [...own][0] : undefined;
}

/** What a page's found.ts answers. `at`: epoch ms. */
export interface PageFound { id: string; name: string; to: string; line?: string; computer?: string; text?: string; at?: number | null }
/** The hook in pages/<page>/found.ts. `query` '': what was used last. null: nothing known (yet). */
export type FindReader = (query: string) => readonly PageFound[] | null;

export const inScope = (scope: Scope, group: Group): boolean =>
  scope === 'all' || scope === group || (scope === 'pages' && (group === 'settings' || group === 'actions'));

/** The next kind of thing to search, forwards or back. */
export const nextScope = (scope: Scope, back: boolean): Scope =>
  SCOPES[(SCOPES.indexOf(scope) + (back ? SCOPES.length - 1 : 1)) % SCOPES.length]!;

// Where one was.

/** The parts of an address that say which thing is open. A window, a question or an unfinished form is not reopened. */
const SAYS = ['sel', 'computer', 'cid', 'path', 'realm', 'idend', 'tab', 'view', 'box', 'mb'];

/** The address to go back to, or '' for one that is no place. */
export function placeOf(path: string, search: Readonly<Record<string, string | undefined>>): string {
  if (!/^\/(?!\/)/.test(path) || path === '/') return '';
  const q = new URLSearchParams();
  for (const k of SAYS) {
    const v = search[k];
    if (v) q.set(k, v);
  }
  const s = q.toString();
  const to = s ? `${path}?${s}` : path;
  return to.length > 600 ? '' : to;
}

/** Whether the place `b` shows the thing at `a`: the same page, and everything `a` says is said by `b` too. */
export function sameThing(a: string, b: string): boolean {
  const [pa, qa = ''] = a.split('?');
  const [pb, qb = ''] = b.split('?');
  if (pa !== pb) return false;
  const have = new URLSearchParams(qb);
  return [...new URLSearchParams(qa)].every(([k, v]) => k === 'open_realm' || have.get(k) === v);
}
