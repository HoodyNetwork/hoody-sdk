// Searching what a terminal printed, its scrolled-off lines included (its terminal program does the search).
//
// Contract, in plain words:
//   - The words are searched as they were typed, capitals or not: never as a pattern.
//   - foundOf(body) → whole lines, the newest first, one per line of the terminal; null when the answer is no such list.
//   - `cut`: there are more lines than these. The program counts from the oldest, so the newest are the ones that miss.
//   - `part`: the program gave up before it had read every line.
import { coreSource, defineRoute, subjectOf, targetOf, type SourceTable, type Subject } from '@core';
import type { BoardComputer } from './computers';

/** Asked at the terminal's own address: the number there is the one that counts. */
const own = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= 65535;
export const findRoute = defineRoute({ method: 'GET', path: '/api/v1/terminal/find', scope: 'kit', kit: 'terminal', index: own, timeoutMs: 15000, query: ['terminal_id', 'pattern', 'scope', 'limit', 'case_insensitive'], maxBytes: 4 << 20 });

/** The most the program gives in one answer. */
export const FIND_LIMIT = 1000;
/** Letters of a search: far under the program's 1,024 bytes, whatever the letters are. */
export const FIND_MAX = 200;

export interface Found { readonly lines: readonly { readonly row: number; readonly text: string }[]; readonly cut: boolean; readonly part: boolean }
type Vars = Subject & { n: number; words: string };

/** The whole line around the words; \Q...\E takes them literally, and an \E among them ends that and starts it again. */
export const patternOf = (words: string): string => `.*\\Q${words.split('\\E').join('\\E\\\\E\\Q')}\\E.*`;

export function foundOf(body: unknown): Found | null {
  const b = body as { hits?: unknown; truncated?: unknown; deadline_exceeded?: unknown; search_error?: unknown } | null;
  if (!Array.isArray(b?.hits)) return null;
  const rows = new Map<number, string>();
  for (const x of b.hits as unknown[]) {
    const h = (x && typeof x === 'object' ? x : {}) as { row?: unknown; text?: unknown };
    if (typeof h.row !== 'number' || !Number.isInteger(h.row) || typeof h.text !== 'string') continue;
    const text = h.text.replace(/[\u0000-\u001f\u007f]+/g, ' ').trimEnd();
    if (text && text.length > (rows.get(h.row)?.length ?? 0)) rows.set(h.row, text);
  }
  return { lines: [...rows].sort((a, z) => z[0] - a[0]).map(([row, text]) => ({ row, text })), cut: b.truncated === true, part: b.deadline_exceeded === true || b.search_error === true };
}

const table: SourceTable = {
  reads: {
    find: {
      route: findRoute,
      input: (v: Vars) => (v.id && v.project && v.server && v.words
        ? { target: targetOf(v), index: v.n, query: { terminal_id: v.n, pattern: patternOf(v.words), scope: 'all', limit: FIND_LIMIT, case_insensitive: true } }
        : {}),
      select: (raw) => ({ found: foundOf(raw) }),
    },
  },
  changes: {},
};
const source = coreSource('board-terminal-find', table);

export function useTerminalSearch(computer: BoardComputer, n: number, words: string) {
  const subject = subjectOf(computer);
  const q = source.useQuery<{ found: Found | null }, Vars>('find', { ...subject, n, words }, { enabled: !!words && !!subject.id && !!subject.project && !!subject.server });
  return { ...q, found: q.data?.found };
}
