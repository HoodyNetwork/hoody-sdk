// What a finished turn's own steps say about its result: how many lines a file gained and lost, and which checks ran. Read from the
// steps and the chat's edit list, nothing else. Lines are given only where the list holds that very change: the turn touched the file
// once, and the kept texts are whole.
import type { EditView, StepView } from './source';

export interface Check { id: string; command: string; ok: boolean; time?: string }

const linesOf = (x: string): string[] => (x === '' ? [] : x.replace(/\n$/u, '').split('\n'));

/** The lines that are really new or gone: what both texts start and end with is not counted. */
export function lineChange(d: { old: string; new: string }): { plus: number; minus: number } {
  const a = linesOf(d.old), b = linesOf(d.new);
  let s = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s += 1;
  let e = 0;
  while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e += 1;
  return { plus: b.length - s - e, minus: a.length - s - e };
}

/** The lines of one file's change in this turn; null where they are not known for sure. */
export function linesIn(e: EditView, steps: readonly StepView[]): { plus: number; minus: number } | null {
  if (!e.diff || e.diff.all || e.cut || e.unsure) return null;
  const times = steps.filter((r) => r.changes && r.state === 'ok' && r.summary?.trim() === e.path).length;
  return times === 1 ? lineChange(e.diff) : null;
}

/** The files a turn changed, once each, in their order, named by its own steps. Two files of one name get their folder before it. None
 *  where a step's path was cut short: a wrong name is worse than the count alone. */
export function changedIn(steps: readonly StepView[]): readonly { path: string; name: string }[] {
  const rows = steps.filter((r) => r.changes && (r.state === 'ok' || r.state === 'unknown'));
  if (rows.some((r) => r.cut || !r.summary?.trim())) return [];
  const parts = [...new Set(rows.map((r) => r.summary!.trim()))].map((path) => ({ path, at: path.split('/') }));
  const last = (at: readonly string[]) => at.at(-1) ?? '';
  return parts.map(({ path, at }) => ({ path, name: parts.some((x) => x.path !== path && last(x.at) === last(at)) ? at.slice(-2).join('/') : last(at) }));
}

/** A command that starts a test runner, a type check, a linter or a build, by the program it starts (never by words in its text). */
const RUNNER = /^(?:npx |bunx |pnpm exec |yarn )?(?:vitest|jest|pytest|playwright test|tsc|eslint|ruff|mypy|go (?:test|vet)|cargo (?:test|check|clippy|build)|(?:npm|pnpm|yarn|bun)(?: run)? (?:test|lint|typecheck|check|build)|make (?:test|check|lint))(?=$|[\s:])/u;

/** The checks of a turn, each once with how it went the last time. One without a known outcome is left out. */
export function checksOf(steps: readonly StepView[]): readonly Check[] {
  const seen = new Map<string, Check>();
  for (const r of steps) {
    const command = /^\$ ([\s\S]+)$/u.exec(r.summary ?? '')?.[1];
    if (!command || r.cut || (r.state !== 'ok' && r.state !== 'failed')) continue;
    if (!command.split(/&&|;/u).some((x) => RUNNER.test(x.trim()))) continue;
    seen.delete(command);
    // A check that ends with a code other than 0 did not pass, also where that code is said as a fact only (StepView `ran.exit`).
    seen.set(command, { id: r.id, command, ok: r.state === 'ok' && r.ran?.exit === undefined,...(r.time ? { time: r.time } : {}) });
  }
  return [...seen.values()];
}
