// A page's goldens in parts: a large page draws several hundred frames, about one a second, in one process. Its cases
// can be drawn in parts instead, each in a process of its own (another computer too), and judged together:
//
//   bun scripts/term/goldens.ts --page <id> --part 2/9 --out <file>      draws every ninth case, from the second on
//   bun scripts/term/goldens.ts --page <id> --join <file>,<file>,...     the page's verdict from all of its parts
//
// goldens.ts drawPage collects what each case showed for that case alone (CaseSeen), and judgePage gives the verdict over
// all of them in the page's own order, so a page drawn whole and a page drawn in parts pass the same rules. What only
// the whole page can say (a golden no case draws, a listed row that no longer happens, a state that draws the default)
// is said by judgePage alone, and only when every case is there.
// Pure: no page, no file, no process is touched here (goldens-parts.term.test.ts).
import type { ListKey, Problem } from './goldens';
import type { TableHit } from './table-gate';
import type { WaitHit } from './wait-text';

/** Part `k` (from 1) of `n`. */
export interface Part { k: number; n: number }

/** A problem of one case. `once`: the same fault in a later case of the page is not named again. */
export type SeenProblem = Problem & { once?: string };

/** What one case showed at all of its sizes: plain data, redacted, with no frame text in it. */
export interface CaseSeen {
  /** Its place in the page's list of cases; a `-no-origin` case has the place of the case it repeats. */
  at: number;
  name: string;
  state?: true;
  noOrigin?: true;
  crash?: string;
  frames: number;
  changed: number;
  problems: SeenProblem[];
  lists: Record<ListKey, string[]>;
  untranslatable: string[];
  tableHits: TableHit[];
  waitHits: WaitHit[];
  waitJudged: boolean;
  layout: Record<string, number>;
  timing: { boot: number; mount: number; settle: number; settleFrames: number };
  /** The frame files the case has to have. */
  files: string[];
  unstored: Record<string, string>;
  /** A state case: the hash of its frame by size (same-as-default.ts asks only whether two are the same). */
  stateFrames: Record<string, string>;
}

/** One process's share of a page: `all` names every case of the page, `cases` holds the ones drawn here. */
export interface PageDrawn { page: string; part?: Part; all: { name: string; state?: true }[]; head: Problem[]; cases: CaseSeen[]; skipped: Record<string, string>; closure: string[]; ms: number }

/** `2/9` as a part; null when it is none (0/9, 10/9, 2/0, words). */
export function parsePart(text: string): Part | null {
  const m = /^([1-9]\d{0,2})\/([1-9]\d{0,2})$/.exec(text);
  if (!m) return null;
  const part = { k: Number(m[1]), n: Number(m[2]) };
  return part.k <= part.n ? part : null;
}

/** The cases a part draws, each with its place in the page: every n-th one, so the parts take about the same time. */
export function casesOfPart<T>(cases: readonly T[], part?: Part): { at: number; c: T }[] {
  const all = cases.map((c, at) => ({ at, c }));
  return part ? all.filter(({ at }) => at % part.n === part.k - 1) : all;
}

/**
 * All parts as one page: every case in the page's order, then its one `-no-origin` case (each part draws one for the first
 * hand-off IT sees; the page's is the earliest of them). `complete` is false, with a problem that says why, when a case
 * was drawn by no part or by two, or when the parts do not name the same cases (they are not of one tree).
 */
export function joinParts(page: string, parts: readonly PageDrawn[], file: string): { all: PageDrawn['all']; drawn: CaseSeen[]; skipped: Record<string, string>; problems: Problem[]; complete: boolean } {
  const all = parts[0]?.all ?? [];
  const bad = (message: string): Problem => ({ file, rule: 'golden-parts', message: `page "${page}": ${message}`, fix: 'Draw the parts again on one tree (scripts/term/goldens-parts.ts); a page is judged only with all of its parts.' });
  const wrong: Problem[] = [];
  if (!all.length) wrong.push(bad('no part says which cases the page has'));
  if (parts.some((p) => p.page !== page)) wrong.push(bad(`a part is of another page: ${[...new Set(parts.map((p) => p.page))].join(', ')}`));
  const names = JSON.stringify(all);
  if (parts.some((p) => JSON.stringify(p.all) !== names)) wrong.push(bad('the parts do not name the same cases'));
  const own = parts.flatMap((p) => p.cases.filter((c) => !c.noOrigin)).sort((a, b) => a.at - b.at);
  const times = new Map<string, number>();
  for (const c of own) times.set(`${c.at} ${c.name}`, (times.get(`${c.at} ${c.name}`) ?? 0) + 1);
  const missing = all.filter((c, at) => !times.has(`${at} ${c.name}`)).map((c) => c.name);
  const twice = own.filter((c) => times.get(`${c.at} ${c.name}`)! > 1).map((c) => c.name);
  if (missing.length) wrong.push(bad(`${missing.length} of ${all.length} cases were drawn by no part: ${missing.slice(0, 6).join(', ')}`));
  if (twice.length) wrong.push(bad(`cases drawn by more than one part: ${[...new Set(twice)].slice(0, 6).join(', ')}`));
  const repeats = parts.flatMap((p) => p.cases.filter((c) => c.noOrigin)).sort((a, b) => a.at - b.at);
  const skipped = Object.assign({}, ...parts.map((p) => p.skipped)) as Record<string, string>;
  for (const c of repeats.slice(1)) if (c.name !== repeats[0]!.name) delete skipped[c.name];
  return { all, drawn: [...own, ...repeats.slice(0, 1)], skipped, problems: [...(parts[0]?.head ?? []), ...wrong], complete: wrong.length === 0 };
}
