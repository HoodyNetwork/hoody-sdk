// columnText.ts: the conversation column's words as data, with no UI: a reply as drawn, times, and a step trail as the
// kit's steps block. The dock's column (Column.tsx) and the read source pages hold (source.ts, registered at boot) share
// them, so the source does not bring the column's UI into the boot chunk.
import { onBump } from '@core';
import { formatTime, hubLocale, makeT, type useStrings } from '@kit';
import type { ConvBlock, RanView, StepView } from '@kit/agent/source';
import { clean, scrubSecrets } from './code';
import type { DisplayBlock } from './display';
import { maskSecrets, type Step } from './logic';
import runStrings from './run.strings.en.json';
import type strings from './strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;
const runT = makeT(runStrings);

/** shownReply's answers by text, the most recently used last. The source projects every reply of a chat again on each paint of
 *  a streaming one, and the scrub reads each whole text; the answer depends on the text alone. Bounded in characters (each key,
 *  and an answer only where it differs from its key: SAME), so the growing prefixes of a streaming reply push out only one another
 *  and the oldest. The keys are model text as it came, so the cache is emptied whenever the shown account changes or goes (every
 *  core bump): one account's text is never kept for the next. */
const SAME = Symbol('same');
const shown = new Map<string, string | typeof SAME>();
const SHOWN_CHARS = 2_000_000;
let shownChars = 0;
const sizeOf = (k: string, v: string | typeof SAME): number => k.length + (v === SAME ? 0 : v.length);
onBump(() => { shown.clear(); shownChars = 0; });

/** Model text as drawn: controls, escapes and bidi overrides out. Scrubbed first, since cleaning can glue a key to the word before it. */
export function shownReply(text: string): string {
  const hit = shown.get(text);
  if (hit !== undefined) {
    shown.delete(text);
    shown.set(text, hit);
    return hit === SAME ? text : hit;
  }
  const out = clean(scrubSecrets(text)).text;
  const kept = out === text ? SAME : out;
  const size = sizeOf(text, kept);
  if (size > SHOWN_CHARS / 4) return out;
  for (const [k, v] of shown) {
    if (shownChars + size <= SHOWN_CHARS) break;
    shown.delete(k);
    shownChars -= sizeOf(k, v);
  }
  shown.set(text, kept);
  shownChars += size;
  return out;
}

/** The same for one block of the engine, kept with that block and gone with it. A chat with more text than SHOWN_CHARS goes round in the
 *  cache above without ever meeting its own: the oldest text is out first, and each paint begins with the oldest. So a chat of 3,000 messages
 *  was scrubbed whole at every piece of an answer. */
let ofBlock = new WeakMap<object, { text: string; shown: string }>();
/** And a list of steps that is over, per language: its words are the page's own too. */
let ofTrail = new WeakMap<object, { locale: string; steps: Extract<ConvBlock, { k: 'steps' }> }>();
onBump(() => { ofBlock = new WeakMap(); ofTrail = new WeakMap(); });

export function shownText(b: { readonly text: string }): string {
  const was = ofBlock.get(b);
  if (was?.text === b.text) return was.shown;
  const out = shownReply(b.text);
  ofBlock.set(b, { text: b.text, shown: out });
  return out;
}

/** Formats elapsed time for a step in the transcript. */
export function duration(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  if (sec < 60) return `${sec} s`;
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m} m ${sec % 60} s`;
  return `${Math.floor(m / 60)} h ${m % 60} m`;
}
/** Formats a timestamp for a message in the transcript. */
export function clock(iso: string): string {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? formatTime(d) : '';
}

// ---- the step trail ----
// Plain verbs for the agent's own tools; another tool shows its name with spaces for underscores.
const VERBS = {
  bash: 'ask.tool.run', bash_job: 'ask.tool.run', bash_job_wait: 'ask.tool.wait', write_file: 'ask.tool.write', edit_file: 'ask.tool.edit',
  multi_edit: 'ask.tool.edit', read_file: 'ask.tool.read', list_files: 'ask.tool.list', glob: 'ask.tool.find', grep: 'ask.tool.search',
  web_fetch: 'ask.tool.fetch', web_search: 'ask.tool.webSearch', ask_question_to_user: 'ask.tool.ask', todo_write: 'ask.tool.plan',
  upsert_workflow: 'ask.tool.flowSave', run_workflow: 'ask.tool.flowRun', read_workflow: 'ask.tool.flowRead', list_workflows: 'ask.tool.flowList',
  delete_workflow: 'ask.tool.flowDelete', query_logs: 'ask.tool.logs', list_tasks: 'ask.tool.tasks', glob_files: 'ask.tool.find',
} as const;
type Verb = (typeof VERBS)[keyof typeof VERBS];
/** Chooses the action word for a tool step. */
export function toolVerb(name: string, t: T): string {
  const k = (VERBS as Record<string, Verb | undefined>)[name];
  const own = name.replace(/^mcp__[^_]+__/, '').replace(/_/g, ' ');
  return k ? t(k) : own.charAt(0).toUpperCase() + own.slice(1);
}
// A step's words (its summary, why it failed, a note) come from the model and its tools: keys are hidden first, then the text is
// cleaned (cleaning can glue a key to the word before it).
const stepState = (s: Step): StepView['state'] => (s.ok === null ? 'running' : s.unknown ? 'unknown' : s.ok ? 'ok' : s.waits ? 'notDone' : s.denied ? 'denied' : s.notDecided ? 'notDecided' : 'failed');
/** What the tool answered on a failure, cleaned and cut; '' when it said nothing. */
const whyOf = (s: Step): string => (s.why ? clean(scrubSecrets(s.why), 160).text : '');
/** Why a step failed: held hooks (the card below says why), an unknown outcome (it may have run;
 *  never "failed"), or the first line the tool answered, cleaned and cut. A step a person refused did not fail: its word says it. */
function stepNote(s: Step, t: T): string | undefined {
  if (s.ok !== false || s.denied || s.notDecided || s.waits) return undefined;
  if (s.unknown) return t('ask.stepUnknown');
  if (s.held) return t('ask.stepHeld');
  const why = whyOf(s);
  return why ? t('ask.stepFailedWhy', { why }) : t('ask.stepFailed');
}
/** The agent records a summary of a call, not the call: it cuts a command at 500 bytes and ends it with three dots (daemon
 *  SummarizeToolInput, `$ ` or `[bg] $ ` before it). Read on the text as the agent sent it, before any key is hidden. */
const AGENT_COMMAND_BYTES = 500;
/** Recognizes a command summary shortened by the agent. */
export function agentCutCommand(name: string, summary: string): boolean {
  if (name !== 'bash') return false;
  const m = /^(\[bg\] )?\$ /.exec(summary);
  if (!m || !summary.endsWith('...')) return false;
  return new TextEncoder().encode(summary.slice(m[0].length, -3)).length === AGENT_COMMAND_BYTES;
}
/** The host's own bound on a step's text. */
const STEP_TEXT_MAX = 1500;
/** The tools whose call changes the one file its summary names (edits.ts reads the same ones). */
const CHANGES: ReadonlySet<string> = new Set(['write_file', 'write_minified_file', 'edit_file', 'edit_minified_file', 'delete_file']);
/** A command's facts as they are drawn. Kept by the step's own facts: a reply being written reads every step anew with each word. */
const ranKept = new WeakMap<object, RanView>();
function ranOf(s: Step): RanView | undefined {
  if (!s.ran) return undefined;
  let r = ranKept.get(s.ran);
  if (!r) {
    const { cmd, purpose, out, outCut, exit, ms, known } = s.ran;
    r = {
      ...(known ? { known } : {}),
      ...(cmd !== undefined ? { command: clean(scrubSecrets(cmd), 0, { code: true }).text } : {}),
      ...(purpose ? { purpose: clean(scrubSecrets(purpose), 200).text.replace(/\n+/g, ' ') } : {}),
      // An output is masked as the reason of a failure is, line by line: a quote left open in one line hides nothing of the next.
      ...(out ? { output: clean(scrubSecrets(out), 0, { code: true }).text.split('\n').map(maskSecrets).join('\n') } : {}),
      ...(outCut ? { outputCut: outCut } : {}), ...(exit !== undefined ? { exit } : {}), ...(ms !== undefined ? { ms } : {}),
    };
    ranKept.set(s.ran, r);
  }
  const ms = r.ms ?? (s.at !== undefined && s.end !== undefined ? s.end - s.at : undefined);
  return { ...r, ...(ms !== undefined ? { ms } : {}), ...(s.at !== undefined ? { at: s.at } : {}) };
}
function stepRow(s: Step, t: T, waiting: boolean): StepView {
  const ran = ranOf(s);
  const c = clean(scrubSecrets(s.summary), STEP_TEXT_MAX);
  // The row is one line; the open row shows the text as recorded, line breaks kept.
  const summary = c.text.replace(/\n+/g, ' ');
  const note = stepNote(s, t);
  const state = waiting ? 'waits' : stepState(s), why = state === 'failed' && !s.held ? whyOf(s) : '';
  return {
    id: s.id, state, verb: toolVerb(s.name, t),
    ...(why ? { why } : {}),
    ...(CHANGES.has(s.name) ? { changes: true as const } : {}),
    ...(s.name === 'delete_file' ? { removes: true as const } : {}),
    ...(s.notes ? { notes: s.notes } : {}),
    ...(summary ? { summary } : {}),
    ...(c.text !== summary ? { text: c.text } : {}),
    ...(c.cut > 0 || agentCutCommand(s.name, s.summary) ? { cut: true } : {}),
    ...(s.at !== undefined && s.end !== undefined && s.end - s.at >= 1000 ? { time: duration(s.end - s.at) } : {}),
    ...(note ? { note } : {}),
    ...(ran ? { ran } : {}),
    ...(s.pics?.length ? { pictures: s.pics.map((p) => ({ path: p.path, name: p.name, ...(p.bytes !== undefined ? { size: p.bytes } : {}) })) } : {}),
  };
}
/** One trail of the engine's column as the kit's steps block: the dock and the chat page draw the same rows (kit StepTrail). One that is over
 *  is put into words once; the caller gets a block of its own each time (it may give it more rows), with the same rows in it. */
export function trailSteps(b: Extract<DisplayBlock, { k: 'trail' }>, t: T): Extract<ConvBlock, { k: 'steps' }> {
  if (!b.done) return stepsOf(b, t);
  const locale = hubLocale();
  let was = ofTrail.get(b);
  if (was?.locale !== locale) ofTrail.set(b, was = { locale, steps: stepsOf(b, t) });
  return { ...was.steps };
}

function stepsOf(b: Extract<DisplayBlock, { k: 'trail' }>, t: T): Extract<ConvBlock, { k: 'steps' }> {
  // (what a workflow's commands wrote is no step of the agent's: named, not counted)
  const count = b.output ? runT('run.output') : t('ask.steps', { count: b.total });
  // Under a second says nothing ("0 s"): the count alone.
  const counted = b.done && b.ms !== null && Number.isFinite(b.ms) && b.ms >= 1000 ? t('ask.stepsTime', { steps: count, time: duration(b.ms) }) : count;
  const label = b.live ? clean(scrubSecrets(b.live.ran?.purpose || b.live.summary || b.live.name), 200).text : counted;

  let n = 0;
  const rows = b.rows.map((r): StepView => (r.k === 'step' ? stepRow(r.step, t, r === b.waitingRow) : { id: `${b.key}:n${++n}`, state: 'ok', kind: 'note', verb: t('ask.note'), summary: shownReply(r.text) }));
  const notDone = rows.some(r => r.state === 'notDone');
  const state = !b.done && !b.waitingRow && !notDone ? 'running' : b.failed ? 'failed' : b.unknown ? 'unknown'
    : b.waitingRow ? 'waits' : notDone ? 'notDone'
      : b.denied ? 'denied' : rows.some(r => r.state === 'notDecided') ? 'notDecided' : 'ok';
  return { k: 'steps', key: b.key, label, count: counted, state, rows };
}
