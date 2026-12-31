// One command that ran, in the one shape every place draws (RunRow). Pure: a page fills it from what it has.
import { scrubSecrets as hideKeys } from '../../agent/code';
import type { StepView } from '../../agent/source';
import { stepText } from '../../agent/stepText';

export interface Run {
  readonly id: string;
  readonly state: StepView['state'];
  /** What it is for, in the words of whoever started it. Absent: the row shows the command's own first line. */
  readonly purpose?: string | undefined;
  readonly command: string;
  /** `command` is only its start: never offered to copy or to run. */
  readonly cut?: boolean | undefined;
  readonly background?: boolean | undefined;
  readonly output?: string | undefined;
  /** Its result was read: no `output` then means it wrote nothing. */
  readonly known?: boolean | undefined;
  /** Lines before `output` that are not here. */
  readonly outputCut?: number | undefined;
  /** Its exit code, when that is not 0. */
  readonly exit?: number | undefined;
  readonly ms?: number | undefined;
  /** How long it took, in words, where no `ms` is known. */
  readonly time?: string | undefined;
  /** When it started (Unix ms). */
  readonly at?: number | undefined;
  /** Why it failed, where there is no output that says it. */
  readonly note?: string | undefined;
}
/** The commands of one request, under the words of that request. */
export interface RunGroup { readonly key: string; readonly title: string; readonly runs: readonly Run[] }

/** The command on one line, from its first line that says something (not an empty one, not a comment). The lines after it follow: of a
 *  script handed to a program (`node <<'JS'`) the first line alone says nothing. The row cuts it where its room ends. */
export function firstLine(command: string): string {
  const lines = command.split('\n').map((l) => l.trim()).filter((l) => l !== '');
  const from = lines.findIndex((l) => !l.startsWith('#'));
  return lines.slice(Math.max(0, from)).join(' ').slice(0, 300);
}

/** A step of a talk as a command, or null for any other step. */
export function runOf(r: StepView): Run | null {
  const x = stepText(r.summary);
  if (!x.command) return null;
  const whole = r.ran?.command;
  return {
    id: r.id, state: r.state, background: x.background,
    command: whole ?? hideKeys(stepText(r.text ?? r.summary).text), cut: whole === undefined && !!r.cut,
    purpose: r.ran?.purpose, output: r.ran?.output, known: r.ran?.known, outputCut: r.ran?.outputCut, exit: r.ran?.exit, ms: r.ran?.ms, time: r.time, at: r.ran?.at, note: r.note,
  };
}
/** The same facts: a reply being written reads every command anew with each word, and only one that changed is drawn again. */
export const sameRun = (a: Run, b: Run): boolean => a === b || [...new Set([...Object.keys(a), ...Object.keys(b)] as (keyof Run)[])].every((k) => a[k] === b[k]);

/** It could not run, was stopped by a time limit, or its agent says that it failed. An exit code alone is no failure: a search that finds
 *  nothing has one too. */
export const failedRun = (r: Run): boolean => r.state === 'failed';

/** What a step worked on, without the lines it read of it (`/a/b.ts:1-200`). */
export const targetOf = (r: StepView): string => (r.summary ?? '').replace(/:\d+-\d*$/u, '');
/** Steps that say the same one after the other are one line: the first, and how many there are. A command, a failure, a change and a
 *  picture always stand by themselves. */
export function sameSteps(rows: readonly StepView[]): { r: StepView; all: readonly StepView[] }[] {
  const plain = (r: StepView) => r.kind !== 'note' && r.state === 'ok' && r.ran?.exit === undefined && !r.note && !r.changes && !r.pictures?.length && !stepText(r.summary).command;
  const out: { r: StepView; all: StepView[] }[] = [];
  for (const r of rows) {
    const last = out.at(-1);
    if (last && plain(r) && plain(last.r) && last.r.verb === r.verb && targetOf(last.r) === targetOf(r) && last.r.ran?.purpose === r.ran?.purpose) last.all.push(r);
    else out.push({ r, all: [r] });
  }
  return out;
}

/** The runs that hold these words, in their purpose, command or output. */
export function findRuns(groups: readonly RunGroup[], words: string, failed: boolean): RunGroup[] {
  const w = words.trim().toLowerCase();
  if (w === '' && !failed) return groups.filter((g) => g.runs.length > 0);
  const has = (r: Run) => (!failed || failedRun(r)) && (w === '' || `${r.purpose ?? ''}\n${r.command}\n${r.output ?? ''}`.toLowerCase().includes(w));
  return groups.map((g) => ({ ...g, runs: g.runs.filter(has) })).filter((g) => g.runs.length > 0);
}

/** How much of an output's end is shown first. */
export const OUT_LINES = 24, OUT_CHARS = 3000;

/** The lines of a text as they are counted: a line break at its very end begins no further one. */
export const linesIn = (text: string): readonly string[] => text.replace(/\n$/u, '').split('\n');

/** Where a text may be cut near `at`: never inside a colour code (its rest would stand there as letters) or between the two halves of a
 *  sign. `back`: rather before it than after it. */
function cutNear(text: string, at: number, back: boolean): number {
  const esc = text.lastIndexOf('\u001b', at - 1);
  if (esc >= 0) {
    const rest = text.slice(esc + 1);
    const bell = rest.indexOf('\u0007'), slash = rest.indexOf('\u001b\\');
    const title = Math.min(bell < 0 ? Infinity : bell + 1, slash < 0 ? Infinity : slash + 2);
    const length = 1 + (rest.startsWith(']') && title < Infinity ? title : /^\[[0-?]*[ -/]*[@-~]/u.exec(rest)?.[0].length ?? 1);
    if (esc + length > at) return back ? esc : esc + length;
  }
  const code = text.charCodeAt(at);
  return code >= 0xdc00 && code <= 0xdfff ? at + (back ? -1 : 1) : at;
}

/** A long text's part that is shown first: a command its start, an output its end. */
export function foldText(text: string, lines: number, chars: number, end: boolean): { text: string; folded: boolean } {
  const all = linesIn(text);
  let part = (end ? all.slice(-lines) : all.slice(0, lines)).join('\n');
  const few = part.length > chars;
  if (few) part = end ? part.slice(cutNear(part, part.length - chars, false)) : part.slice(0, cutNear(part, chars, true));
  return few || all.length > lines ? { text: part, folded: true } : { text, folded: false };
}

/** How long it took: tenths under ten seconds, whole seconds after that. `live`: it still runs, and only whole seconds are counted. */
export function tookOf(ms: number, live = false): { k: 'sec'; n: string } | { k: 'min'; m: number; n: string } | { k: 'hour'; h: number; m: number } {
  if (!live && ms < 9950) return { k: 'sec', n: (Math.max(100, ms) / 1000).toFixed(1).replace(/\.0$/u, '') };
  const s = live ? Math.floor(ms / 1000) : Math.round(ms / 1000), m = Math.floor(s / 60);
  return s < 60 ? { k: 'sec', n: String(s) } : m < 60 ? { k: 'min', m, n: String(s % 60) } : { k: 'hour', h: Math.floor(m / 60), m: m % 60 };
}
