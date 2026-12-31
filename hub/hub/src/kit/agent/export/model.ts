import { integer, object, str, type Log, type Row, type Step, type Task, type Transcript } from './answers.js';
import type { Attachment, ExportDoc, Message, Senders, Source } from './types.js';
import { who } from './who.js';

// Wire markers shared with ask/conv.ts. The kit cannot import the Ask engine.
const summaryPrefix = '[Summary of earlier conversation, compacted to save context]\n\n';
function images(text: string, steps: Step[]) {
  const pics = steps.filter(b => b.kind === 'image');
  if (!pics.length) return [];
  const names: string[] = [];
  for (const line of text.split('\n')) {
    const name = /^\[Image: ([^\]\n]{1,200})\]$/.exec(line)?.[1];
    if (!name) break;
    names.push(name);
  }
  return pics.map((b, i) => file(b, names.length === pics.length ? names[i] : undefined));
}
function file(b: Row, fallback?: string): Attachment {
  const size = b.bytes ?? b.size;
  return { name: str(b.name) || fallback || '', id: str(b.image_id ?? b.id) || undefined,
    type: str(b.media_type) || str(b.kind) || undefined, size: integer(size) ? size : undefined };
}
export function empty(s: Source, exportedAt: string): ExportDoc {
  return { ...s, title: s.title || s.bot || '', exportedAt, messages: [], helpers: [],
    metadata: {}, missing: [], hidden: 0, agentMasked: false };
}

function message(d: ExportDoc, row: Row, steps: Step[], ids: Row, at: string | null = null): Message {
  const text = at ? str(row.text) : steps.filter(b => ['text', 'usage', 'note'].includes(b.kind))
    .map(b => str(b.text)).join(row.role === 'user' ? '\n' : '');
  const files = Array.isArray(row.files) ? row.files.filter(object).map(b => file(b)) : images(text, steps);
  const summary = row.role === 'user' && !at && !files.length && text.startsWith(summaryPrefix);
  const author = who(d, row, steps, summary);
  if (summary && !d.missing.some(r => r.code === 'summary')) d.missing.push({ code: 'summary' });
  const answer = row.role === 'assistant' || row.role === 'bot';
  return { ...author, at: at || str(row.at) || null, text, thinking: steps.filter(b => b.kind === 'thinking').map(b => str(b.text)).join(''), steps, ids, files, tools: [],
    model: str(row.model) || undefined,
    thinkingLevel: str(row.thinking_level ?? row.effort) || undefined,
    tokens: answer && integer(row.tokens) ? row.tokens : undefined,
    cost: answer && typeof row.cost_usd === 'number' ? row.cost_usd : undefined };
}

export function finish(d: ExportDoc) {
  if (d.messages.some(m => !m.at)) d.missing.push({ code: 'times' });
  if (d.messages.some(m => m.files.length)) d.missing.push({ code: 'files' });
  return d;
}

/** A Bot hands its agent the task with its standing rules before it (`rules_len`, UTF-16 units). They are the same some pages in every
 *  agent's file and nobody said them: the task itself stays, and the file names what is left out. */
function withoutRules(d: ExportDoc, blocks: Step[]) {
  return blocks.map(b => {
    const text = str(b.text), rules = b.kind === 'text' && integer(b.rules_len) ? b.rules_len : 0;
    if (!rules || !text.slice(rules).trim()) return b;
    if (!d.missing.some(r => r.code === 'rules')) d.missing.push({ code: 'rules' });
    return { ...b, text: text.slice(rules).trimStart(), rules_len: 0 };
  });
}

export function sessionDoc(s: Source, time: string, body: Transcript, senders?: Senders) {
  const { messages, ...meta } = body;
  const d = empty(s, time);
  d.title = s.title || str(body.name) || '';
  d.model = str(body.model) || undefined;
  d.folder = str(body.cwd) || s.folder;
  d.started = str(body.started_at) || s.started;
  d.metadata = meta;
  for (const { blocks: whole, ...row } of messages) {
    const blocks = withoutRules(d, whole);
    const m = message(d, row, blocks, row);
    const parts = row.role === 'user' && m.text ? senders?.(m.text) : null;
    if (!parts?.length) {
      d.messages.push(m);
      continue;
    }
    // Keep non-text steps once. Replaying the original text would repeat every sender.
    const ids: Row = { ...row };
    delete ids.files;
    const other = blocks.filter(b => !['text', 'usage', 'note'].includes(b.kind));
    parts.forEach((part, i) => d.messages.push({ ...m, ...part, ids, at: part.at ?? m.at,
      files: i ? [] : m.files, thinking: i ? '' : m.thinking,
      steps: [...(i ? [] : other), { kind: 'text', text: part.text }] }));
  }
  if ((body.turn_boundaries.at(-1) ?? -1) < messages.length - 1) d.missing.push({ code: 'unfinished' });
  // The page shows who allowed or denied a step, the agent does not keep it: no saved chat can say whether there was one.
  d.missing.push({ code: 'approvals' });
  return d;
}

export function taskDoc(parent: ExportDoc, body: Task) {
  const { entries, task, ...meta } = body;
  const name = str(task.name) || body.task_id;
  const d = empty({ id: body.task_id, kind: 'task', title: name, agent: name, realm: parent.realm,
    computer: str(task.computer) || parent.computer, folder: str(task.cwd) || parent.folder,
    started: str(task.started_at) || undefined, bot: parent.bot }, parent.exportedAt);
  d.metadata = { ...meta, task };
  if (body.trimmed) d.missing.push({ code: 'trimmed' });
  if (!body.complete) d.missing.push({ code: 'pending' });
  if (task.status === 'running' || entries.some(e => e.open === true)) d.missing.push({ code: 'unfinished' });
  for (const e of entries) {
    if (e.kind === 'tool_result' && e.complete !== true) d.missing.push({ code: 'preview', id: str(e.tool_call_id) || e.seq });
    const role = e.kind === 'note' || e.kind === 'usage' || e.kind === 'tool_result' ? 'system' : 'assistant';
    d.messages.push(message(d, { ...e, role }, [e], { seq: e.seq, turn_id: e.turn_id }));
  }
  return finish(d);
}

export function logMessage(d: ExportDoc, row: Log['items'][number], archived: boolean) {
  const { text: whole, at, ...ids } = row;
  // A report begins with ids for the machine (`head_len`, UTF-16 units). Its agent is named over it; how it ended is kept with its cause,
  // in the head's own words ("failed (network)"), unless it went well.
  const report = object(row.report) ? row.report : {}, head = integer(report.head_len) ? report.head_len : 0;
  const said = head > 0 ? whole.slice(head).trimStart() : '', ended = str(report.outcome);
  if (!said) return message(d, { text: whole, ...ids }, [], { ...ids, archived }, at);
  const how = /" \([^()]*\) (.+?):?\s*$/s.exec(whole.slice(0, head))?.[1] ?? ended;
  return message(d, { text: (ended && ended !== 'completed' ? how + ': ' : '') + said, ...ids }, [],
    { ...ids, report: { ...report, head_len: 0 }, archived }, at);
}
