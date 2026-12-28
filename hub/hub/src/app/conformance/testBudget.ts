// What the test files of each folder cost in kind, not in seconds: how many draw, how many wait a fixed time, how many
// judge the clock. conformance.testbudget.test.ts holds the counts against testbudget.allow.json. Test-only.
import type { Table } from './ratchet';

export const BUDGET_RULES = ['drawnFiles', 'fixedWaits', 'clockLimits'] as const;
export type BudgetRule = (typeof BUDGET_RULES)[number];

export const BUDGET_FIX: Record<BudgetRule, string> = {
  drawnFiles:
    'a rule (which words, which rows, which request) belongs in a logic test, which costs a tenth; a press or focus belongs in a drawn test file that exists. If neither fits, say why in one line of the new file: // drawn: <the reason>',
  fixedWaits: 'wait for what must appear (findBy…, waitFor, a promise the test holds) or use fake timers; a fixed wait is too short on a busy computer and too long on every other',
  clockLimits: 'count the work (calls, draws, files read) in place of milliseconds; a busy computer is no fault of the program',
};

// The library's own calls, the terminal's (drawTest, openTerm), the shared word test of the pages (keepsWords), and a
// file's own mount… helper. The last three names are about folders of a computer, not about drawing.
const DRAWS = /\b(?:render|renderPage|renderPageRaw|renderHook|renderToStaticMarkup|createRoot|openTerm|drawTest|keepsWords|mount(?!PathOk|sOf|Proved)\w*)\s*(?:<[^(]*>)?\(/;
/** The line a drawn file gives its reason in; the reader of the change judges the words. */
const REASON = /^\/\/ drawn: (.+)$/m;
/** Shorter than this is no reason ("needed", "see above"). */
export const REASON_LENGTH = 40;
/** A wait of this many milliseconds and more counts. Shorter ones only let the queue run. */
const WAIT_MS = 50;
const NAMED = /\b(sleep|wait|pause|delay|nap|settle)\(\s*([\d_]*)\s*\)/g;
const BY_HAND = /\bsetTimeout\(\s*(?:\(\)\s*=>\s*)?\w+(?:\([^()]*\))?\s*,\s*([\d_]+)\s*\)/g;
/** A helper of that name the file makes itself, with its first lines. */
const HELPER = /\b(?:const|let|function)\s+(sleep|wait|pause|delay|nap|settle)\b(?=((?:[^\n]*\n){1,5}))/g;
const DEFAULT_MS = /\(\s*\w+(?::\s*number)?\s*=\s*([\d_]+)/;
// A limit under a minute. 0 or a minute and more compares two times of day, it does not judge speed.
const CLOCK = /\bexpect(?:\.soft)?\([^\n]*(?:performance\.now\(\)|Date\.now\(\)|\b(?:elapsed|took|ms|cpuMs)\b)[^\n]*\)\s*\.toBeLessThan(?:OrEqual)?\(\s*([\d_]+)\s*\)/g;

const num = (digits: string | undefined): number => Number((digits || '0').replaceAll('_', ''));

/** Waits of a fixed length. A helper the file makes itself counts only when it waits on a real timer (one that moves
 *  fake timers or counts rounds costs no time), and `pause()` waits as long as its helper says. */
function fixedWaits(text: string): number {
  const own = new Map<string, { real: boolean; usual: number }>();
  for (const [, name, head] of text.matchAll(HELPER)) {
    own.set(name!, { real: /\bsetTimeout\b|\bsleep\(/.test(head!) && !head!.includes('advanceTimers'), usual: num(DEFAULT_MS.exec(head!)?.[1]) });
  }
  const named = [...text.matchAll(NAMED)].filter(([, name, ms]) => {
    const helper = own.get(name!);
    return (helper?.real ?? true) && (ms ? num(ms) : (helper?.usual ?? 0)) >= WAIT_MS;
  });
  return named.length + [...text.matchAll(BY_HAND)].filter((m) => num(m[1]) >= WAIT_MS).length;
}
const clockLimits = (text: string): number => [...text.matchAll(CLOCK)].filter((m) => num(m[1]) > 0 && num(m[1]) < 60_000).length;

/** `pages/<page>` for a page's file, else the first folder under src. */
export const folderOf = (file: string): string => /^pages\/[^/]+(?=\/)/.exec(file)?.[0] ?? file.split('/')[0]!;

export const draws = (text: string): boolean => DRAWS.test(text);
export const reasonOf = (text: string): string | undefined => REASON.exec(text)?.[1]?.trim();

/** counts: rule -> folder -> count, as the table holds them. files: rule -> file -> count, to name them. */
export function budgetCounts(tests: Readonly<Record<string, string>>): { counts: Table; files: Table } {
  const counts: Table = { drawnFiles: {}, fixedWaits: {}, clockLimits: {} };
  const files: Table = { drawnFiles: {}, fixedWaits: {}, clockLimits: {} };
  const add = (rule: BudgetRule, file: string, n: number) => {
    if (!n) return;
    const folder = folderOf(file);
    counts[rule]![folder] = (counts[rule]![folder] ?? 0) + n;
    files[rule]![file] = n;
  };
  for (const [file, text] of Object.entries(tests)) {
    add('drawnFiles', file, draws(text) && (reasonOf(text)?.length ?? 0) < REASON_LENGTH ? 1 : 0);
    add('fixedWaits', file, fixedWaits(text));
    add('clockLimits', file, clockLimits(text));
  }
  return { counts, files };
}
