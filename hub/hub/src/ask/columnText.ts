// columnText.ts: the conversation column's words as data, with no UI: a reply as drawn, times, and a step trail as the
// kit's steps block. The dock's column (Column.tsx) and the read source pages hold (source.ts, registered at boot) share
// them, so the source does not bring the column's UI into the boot chunk.
import { formatTime, type useStrings } from '@kit';
import type { ConvBlock, StepView } from '@kit/agent/source';
import { clean, scrubSecrets } from './code';
import * as C from './conv';
import type { Step } from './logic';
import type strings from './strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;

/** Model text as drawn: controls, escapes and bidi overrides out. Scrubbed first, since cleaning can glue a key to the word before it. */
export function shownReply(text: string): string {
  return clean(scrubSecrets(text)).text;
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
} as const;
type Verb = (typeof VERBS)[keyof typeof VERBS];
/** Chooses the action word for a tool step. */
export function toolVerb(name: string, t: T): string {
  const k = (VERBS as Record<string, Verb | undefined>)[name];
  return k ? t(k) : name.replace(/^mcp__[^_]+__/, '').replace(/_/g, ' ');
}
// A step's words (its summary, why it failed, a note) come from the model and its tools: keys are hidden first, then the text is
// cleaned (cleaning can glue a key to the word before it).
const stepState = (s: Step): StepView['state'] => (s.ok === null ? 'running' : s.unknown ? 'unknown' : s.ok ? 'ok' : 'failed');
/** Why a step failed: held hooks (the card below says why), an unknown outcome (it may have run;
 *  never "failed"), or the first line the tool answered, cleaned and cut. */
function stepNote(s: Step, t: T): string | undefined {
  if (s.ok !== false) return undefined;
  if (s.unknown) return t('ask.stepUnknown');
  if (s.held) return t('ask.stepHeld');
  const why = s.why ? clean(scrubSecrets(s.why), 160).text : '';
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
function stepRow(s: Step, t: T): StepView {
  const c = clean(scrubSecrets(s.summary), STEP_TEXT_MAX);
  // The row is one line; the open row shows the text as recorded, line breaks kept.
  const summary = c.text.replace(/\n+/g, ' ');
  const note = stepNote(s, t);
  return {
    id: s.id, state: stepState(s), verb: toolVerb(s.name, t),
    ...(summary ? { summary } : {}),
    ...(c.text !== summary ? { text: c.text } : {}),
    ...(c.cut > 0 || agentCutCommand(s.name, s.summary) ? { cut: true } : {}),
    ...(s.at !== undefined && s.end !== undefined && s.end - s.at >= 1000 ? { time: duration(s.end - s.at) } : {}),
    ...(note ? { note } : {}),
    ...(s.pics?.length ? { pictures: s.pics.map((p) => ({ path: p.path, name: p.name, ...(p.bytes !== undefined ? { size: p.bytes } : {}) })) } : {}),
  };
}
/** One trail of the engine's column as the kit's steps block: the dock and the chat page draw the same rows (kit StepTrail). */
export function trailSteps(b: Extract<C.Block, { k: 'trail' }>, t: T): Extract<ConvBlock, { k: 'steps' }> {
  const count = t('ask.steps', { count: b.total });
  // Under a second says nothing ("0 s"): the count alone.
  const counted = b.done && b.ms !== null && Number.isFinite(b.ms) && b.ms >= 1000 ? t('ask.stepsTime', { steps: count, time: duration(b.ms) }) : count;
  const label = b.live ? clean(scrubSecrets(b.live.summary || b.live.name), 200).text : counted;
  const state = !b.done ? 'running' : b.failed ? 'failed' : b.unknown ? 'unknown' : 'ok';
  let n = 0;
  const rows = b.rows.map((r): StepView => (r.k === 'step' ? stepRow(r.step, t) : { id: `${b.key}:n${++n}`, state: 'ok', kind: 'note', verb: t('ask.note'), summary: shownReply(r.text) }));
  return { k: 'steps', key: b.key, label, count: counted, state, rows };
}
