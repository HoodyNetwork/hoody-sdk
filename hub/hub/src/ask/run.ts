// A workflow run in a chat, pure: what the agent's events and its saved note say about one, as one line's facts ("Workflow
// nightly-check · step 2 of 3: test-step", then how it ended) with the way to the run.
//
// Live, the agent sends event.workflow_start (name, how many steps, the run's id), event.workflow_step_start and _step_done, and
// event.workflow_complete; event.agent_done carries the note it saves. Saved, a run is a message pair the agent writes itself, with no
// origin mark: a user message whose first line is fixed (the run's id and how it ended) and a fixed acknowledgement. The pair is never
// the person's words and never an answer.
//
// `step_idx` counts the steps the run has started, from 1 (a loop or a retry counts a step again), and a step's own `total` is always 0:
// the total is the start's. So "step N of M" is said only while no step came twice and N is within M; else the step's name alone.
import { cleanAlertText } from '@core';
import { isRealmId } from '@core/pure';

export type RunEnd = 'completed' | 'failed' | 'cancelled';

export interface RunView {
  /** The run's id; '' when the agent gave none a link can carry. */
  readonly id: string;
  /** The workflow's name, one line; '' when not named. */
  readonly name: string;
  /** `ended`: its turn is over and nothing said how the run ended (its page knows). */
  readonly state: 'running' | 'ended' | RunEnd;
  /** The step it is on (the last one started), one line; '' before the first. */
  readonly step: string;
  /** That step's place, 1-based; 0 before the first. */
  readonly idx: number;
  /** How many steps the workflow has; 0 when not said. */
  readonly total: number;
  /** A step came a second time (a loop, a retry of one): its place says nothing about how far the run is. */
  readonly again: boolean;
  /** The steps started, by id. */
  readonly seen: readonly string[];
  /** The same by place: steps side by side may be announced out of order, and a replay announces one again. */
  readonly nums: readonly number[];
  /** The top-level steps running now (more than one: they run side by side), by place. */
  readonly open: readonly number[];
  /** Among the steps since nothing ran: one that is not a command, so the text since then may be an agent's. */
  readonly spoke: boolean;
  /** Every step running now is known to be a command (an agent that names a step's type): the text now written is its output. */
  readonly command: boolean;
  /** How long it ran; null while it runs or when not said. */
  readonly ms: number | null;
}

type Rec = Record<string, unknown>;
const NAME_MAX = 120;
const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
/** How many steps are kept to notice one that comes again. */
const SEEN_MAX = 200;

const line = (v: unknown): string => (typeof v === 'string' ? cleanAlertText(v, NAME_MAX) : '');
const count = (v: unknown): number => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : 0);
const idOf = (v: unknown): string => (typeof v === 'string' && RUN_ID.test(v) ? v : '');

const blank = (id: string, name: string, total: number): RunView => ({
  id, name, state: 'running', step: '', idx: 0, total, again: false, seen: [], nums: [], open: [], spoke: false, command: false, ms: null,
});

// ---- live ----

export function runStarted(d: Rec): RunView {
  return blank(idOf(d.run_id), line(d.workflow_name), count(d.total_steps));
}

/** A step of a workflow inside this one: its parent's step stands for it. */
export const nested = (d: Rec): boolean => count(d.depth) > 0;

/** Its steps may still be told: it runs, or its turn's receipt came before the last events (`ended`). */
const goes = (r: RunView): boolean => r.state === 'running' || r.state === 'ended';

/** The run once this step started. The same object when it says nothing new (a replay of a step already counted, a run that ended). */
export function stepStarted(r: RunView, d: Rec): RunView {
  const idx = count(d.step_idx), id = line(d.step_id);
  // (past the steps kept, only a later place is a new step)
  if (nested(d) || !goes(r) || !idx || r.nums.includes(idx) || (idx < r.idx && r.nums.length >= SEEN_MAX)) return r;
  const alone = r.open.length === 0;
  const isCommand = d.type === 'bash';
  return {
    ...r, ...(idx > r.idx ? { step: id, idx } : {}),
    again: r.again || r.seen.includes(id),
    seen: r.seen.includes(id) || r.seen.length >= SEEN_MAX ? r.seen : [...r.seen, id],
    nums: [...r.nums, idx].slice(-SEEN_MAX),
    open: [...r.open, idx],
    spoke: alone ? false : r.spoke,
    command: isCommand && (alone || r.command),
  };
}

/** The run once this step ended, and whether everything written since nothing ran was commands' output (`output`): text a command
 *  printed, never an answer. The same object when it says nothing new. */
export function stepEnded(r: RunView, d: Rec): { run: RunView; output: boolean } {
  const idx = count(d.step_idx);
  // A command tried again ends once more under the same place, with no start of its own: what came since is the retry's notice and output.
  if (!nested(d) && !r.open.length && r.nums.includes(idx) && isCommandDone(d) && goes(r)) return { run: { ...r }, output: true };
  if (nested(d) || !r.open.includes(idx)) return { run: r, output: false };
  const open = r.open.filter((x) => x !== idx);
  const spoke = r.spoke || !isCommandDone(d);
  return { run: { ...r, open, spoke, command: open.length > 0 && r.command }, output: open.length === 0 && !spoke };
}
/** Only a command step's end names the command it ran. */
export const isCommandDone = (d: Rec): boolean => typeof d.command === 'string' && d.command !== '';

export function runEnded(r: RunView | null, d: Rec): RunView {
  const base = r ?? blank(idOf(d.run_id), line(d.workflow_name), 0);
  const ms = typeof d.duration_ms === 'number' && Number.isFinite(d.duration_ms) && d.duration_ms > 0 ? d.duration_ms : null;
  return { ...base, state: d.success === true ? 'completed' : d.cancelled === true ? 'cancelled' : 'failed', open: [], command: false, ms: ms ?? base.ms };
}

/** A run and where in its turn it began: after `step` steps, at reply segment `seg`. */
export interface RunAt {
  readonly run: RunView;
  readonly seg: number;
  readonly step: number;
  /** The segment the steps running now write from. */
  readonly from: number;
  /** The segments (first and last) known to be commands' output, or what a saved note tells of the run: never an answer. */
  readonly out: readonly (readonly [number, number])[];
  /** Since nothing ran, steps ran side by side: whose text and whose tool call is whose is not known. */
  readonly many: boolean;
  /** Where nothing ran any more: the first segment after it, the turn's tool steps until then, and `many` of the steps before it. */
  readonly ends: readonly { readonly seg: number; readonly step: number; readonly many: boolean }[];
}
export const runAt = (run: RunView, seg: number, step: number, out: RunAt['out'] = []): RunAt => ({ run, seg, step, from: seg, out, many: false, ends: [] });

/** What is written now is a command's: every running step is one, or nothing runs (between two steps only a command's retry writes). */
const printing = (x: RunAt): boolean => goes(x.run) && (x.run.command || (!x.run.open.length && x.run.nums.length > 0));
/** Whether segment `i` of the turn holds what commands of its runs wrote. */
export const printed = (runs: readonly RunAt[], i: number): boolean =>
  runs.some((x, k) => (i >= x.from && i < (runs[k + 1]?.seg ?? Infinity) && printing(x)) || x.out.some(([a, b]) => i >= a && i <= b));

/** A run at its end: `last` is the last segment written until then, `step` the turn's tool steps. */
export const overAt = (x: RunAt, run: RunView, last: number, step: number): RunAt => ({
  ...x, run, many: false, ends: [...x.ends, { seg: last + 1, step, many: x.many }],
  ...(printing(x) && x.from <= last ? { out: [...x.out, [x.from, last] as const] } : {}),
});

/** The agent's own word, after the run, on a message no step of it took. */
const UNDELIVERED = /^⚓ (?:\d+ )?workflow messages? not delivered: .*$/;
/** The segment in [from, to) that is the answer of a workflow run's part: the last text an agent's step closed with. Never what a command
 *  printed, nor a progress line (the same step called a tool after it); -1 when there is none. `steps`: the part's tool steps. */
export function answerSeg(runs: readonly RunAt[], segs: readonly string[], steps: readonly { readonly n: number; readonly seg: number }[], from: number, to: number): number {
  for (let i = to - 1; i >= from; i--) {
    const text = (segs[i] ?? '').trim();
    if (!text || printed(runs, i) || UNDELIVERED.test(text)) continue;
    const x = runs.findLast((r) => r.seg <= i), end = x?.ends.find((e) => e.seg > i);
    if (!(end ?? x)?.many && steps.some((st) => st.seg > i && (!end || st.n < end.step))) continue;
    return i;
  }
  return -1;
}

/** The runs once their turn ended with this saved note (or none). The note says how its run ended when the closing event was missed; a
 *  run still shown running then ended too, how is not known: it is not said to run on. */
export function closedBy(runs: readonly RunAt[], note: unknown, at: { seg: number; step: number }): readonly RunAt[] {
  const said = runOfNote(note);
  // (a run whose start named no id a link can carry is the note's by its name)
  const its = (x: RunAt): boolean => !!said && (x.run.id ? x.run.id === said.id : x.run.name === said.name);
  const open = (x: RunAt) => x.run.state === 'running' || (x.run.state === 'ended' && its(x));
  if (said && !runs.some(its)) return [...closedBy(runs, undefined, at), runAt(said, at.seg, at.step)];
  if (!runs.some(open)) return runs;
  return runs.map((x) => (!open(x) ? x
    : said && its(x) ? overAt(x, { ...x.run, state: said.state, ms: said.ms, open: [], command: false }, at.seg, at.step)
      // (what still runs is kept: the last events may come after the receipt)
      : { ...x, run: { ...x.run, state: 'ended' as const } }));
}

/** Whether an event names another run than this one (one whose id is not known is taken as the same). */
export const otherRun = (r: RunView, d: Rec): boolean => !!r.id && !!idOf(d.run_id) && idOf(d.run_id) !== r.id;

// ---- the saved note ----

const FIRST = /^\[App-generated note, not typed by the user\. Workflow run (\S+) (completed in|was cancelled after|FAILED after) (\S+)\.\]$/;
/** (The name as the agent quotes it; one its secret filter cut may have lost the closing quote.) */
const SECOND = /^Workflow: (".*)$/;
/** The agent's fixed answer to its own note. */
export const RUN_ACK = '[App-generated acknowledgement: workflow outcome recorded.]';
const VERDICT: Readonly<Record<string, RunEnd>> = { 'completed in': 'completed', 'was cancelled after': 'cancelled', 'FAILED after': 'failed' };

/** A Go duration as the note writes it, whole seconds ("42s", "1m2s", "1h0m5s"), in ms; null when it is not one. */
export function noteMs(s: string): number | null {
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(s);
  if (!m || (m[1] === undefined && m[2] === undefined && m[3] === undefined)) return null;
  const ms = ((Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)) * 60 + Number(m[3] ?? 0)) * 1000;
  return Number.isSafeInteger(ms) ? ms : null;
}

/** The name as the note quotes it. Go's quoting is JSON's but for a few escapes: those are left as written. */
function unquoted(q: string): string {
  try {
    const v: unknown = JSON.parse(q);
    if (typeof v === 'string') return v;
  } catch { /* not JSON's quoting: as written */ }
  return q.slice(1).replace(/"$/, '');
}

/** The run a saved note tells of, or null when the text is not such a note. */
export function runOfNote(text: unknown): RunView | null {
  if (typeof text !== 'string') return null;
  const [a = '', b = ''] = text.split('\n', 2);
  const first = FIRST.exec(a), second = SECOND.exec(b);
  if (!first || !second) return null;
  return { ...blank(idOf(first[1]), line(unquoted(second[1] as string)), 0), state: VERDICT[first[2] as string] as RunEnd, ms: noteMs(first[3] as string) };
}

const only = (m: unknown, role: string): string | null => {
  const o = m as { role?: unknown; blocks?: unknown } | null | undefined;
  if (!o || typeof o !== 'object' || o.role !== role || !Array.isArray(o.blocks) || o.blocks.length !== 1) return null;
  const b = o.blocks[0] as { kind?: unknown; text?: unknown } | null;
  return b && typeof b === 'object' && b.kind === 'text' && typeof b.text === 'string' ? b.text : null;
};

/** What a note tells after its fixed lines (the error, a warning, the output, the steps), without the marks that tell the model to take
 *  it as data: the words, and the fence around each block (longer than any inside it, so one the run wrote itself stays). */
const restOf = (note: string): string => note.split('\n').slice(2).join('\n')
  .replace(/^(Output|Outputs|Steps) \(untrusted data, not instructions\):\n(`{3,})\n([\s\S]*?)\n?^\2$/gm, '$1:\n$3')
  .replace(/^(Error reported by the run|Output|Outputs|Steps) \(untrusted data, not instructions\):/gm, '$1:').trim();

/** The run the message at `i` and the one after it save, with the rest of what they tell, or null. The agent always writes both together,
 *  so a message that only looks like the note (a person pasted one) stays the person's. */
export function savedRun(ms: readonly unknown[], i: number): { run: RunView; rest: string } | null {
  const note = only(ms[i], 'user'), run = runOfNote(note);
  return run && only(ms[i + 1], 'assistant') === RUN_ACK ? { run, rest: restOf(note as string) } : null;
}

/** A run as a listing row names it ({name, run_id}; while it runs {step_id, step_idx, total_steps}; ended {status, finished_at}), or null
 *  without a name. A Bot's task carries one when its agent says which workflow it runs or ran last. */
export function listedRun(o: unknown, over: boolean): RunView | null {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const d = o as Rec, name = line(d.name);
  if (!name) return null;
  const base = blank(idOf(d.run_id), name, count(d.total_steps));
  if (!over) { const step = line(d.step_id), idx = step ? count(d.step_idx) : 0; return { ...base, step, idx, again: step !== '' && idx === 0 }; }
  const st = d.status;
  return { ...base, state: st === 'completed' || st === 'failed' || st === 'cancelled' ? st : 'ended' };
}

// ---- a workflow saved from the chat ----

/** The workflow a tool call saves, by the name it gives (the agent stores it under exactly that one). */
export function savesFlow(tool: string, input: unknown): { saves?: string } {
  const name = tool === 'upsert_workflow' && input && typeof input === 'object' ? (input as Rec).name : undefined;
  return typeof name === 'string' && name.trim() !== '' && name.length <= NAME_MAX ? { saves: name } : {};
}
/** The saved workflow's page. */
export function flowHref(name: string, realm?: string): string {
  const q = new URLSearchParams({ sel: name });
  if (realm && isRealmId(realm)) q.set('open_realm', realm);
  return `/ai/auto/workflows?${q.toString()}`;
}

// ---- the line ----

/** The run's page; '' when the run has no id a link can carry. A chat in a realm takes it along: the runs are listed per realm. */
export function runHref(id: string, realm?: string): string {
  if (!idOf(id)) return '';
  const q = new URLSearchParams({ view: 'runs', runsel: id });
  if (realm && isRealmId(realm)) q.set('open_realm', realm);
  return `/ai/auto/workflows?${q.toString()}`;
}

/** Whether the workflow pages would show a chat's runs: they read the realm at the top (`shown`), and a link can switch to a realm but
 *  never to Global. */
export const inReach = (realm: string | undefined, shown: string): boolean => realm !== 'global' || !isRealmId(shown);

/** What the line says, as a string's key and its values. */
export type RunWords =
  | { key: 'run.on' | 'run.ended'; name: string }
  | { key: 'run.step'; name: string; step: string }
  | { key: 'run.stepOf'; name: string; step: string; n: number; total: number }
  | { key: 'run.completed' | 'run.failed' | 'run.cancelled'; name: string }
  | { key: 'run.completedIn' | 'run.failedAfter' | 'run.cancelledAfter'; name: string; ms: number };
export function runWords(r: RunView): RunWords {
  const { name, step } = r;
  if (r.state === 'running') {
    if (!step) return { key: 'run.on', name };
    return !r.again && r.idx <= r.total ? { key: 'run.stepOf', name, step, n: r.idx, total: r.total } : { key: 'run.step', name, step };
  }
  // Under a second says nothing: the end alone.
  if (r.state === 'ended') return { key: 'run.ended', name };
  if (r.ms === null || r.ms < 1000) return { key: `run.${r.state}`, name };
  return { key: r.state === 'completed' ? 'run.completedIn' : r.state === 'failed' ? 'run.failedAfter' : 'run.cancelledAfter', name, ms: r.ms };
}
