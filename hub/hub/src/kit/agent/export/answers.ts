export type Row = Record<string, unknown>;
export const object = (x: unknown): x is Row => !!x && typeof x === 'object' && !Array.isArray(x);
export const str = (x: unknown) => typeof x === 'string' ? x : '';
export const integer = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x);
const id = (x: unknown): x is string => typeof x === 'string' && !!x;
const rows = (x: unknown): x is Row[] => Array.isArray(x) && x.every(object);

export type Step = Row & { kind: string };
export type MessageRow = Row & { role: 'user' | 'assistant'; blocks: Step[] };
export type Transcript = Row & { session_id: string; realm: string; messages: MessageRow[]; turn_boundaries: number[] };
export type Catalog = Row & { items: (Row & { id: string })[] };
export type Task = Row & { session_id: string; task_id: string; task: Row; entries: (Step & { seq: number })[]; trimmed: boolean; complete: boolean };
export type Usage = { items: (Row & { id: number })[]; totals: Row; has_more: boolean; next_after_id: number };
export type Log = { items: (Row & { seq: number; role: string; text: string; at: string })[]; has_more: boolean; next_since: number };

const optionalBoolean = (x: unknown) => x === undefined || typeof x === 'boolean';
const optionalText = (x: unknown) => x === undefined || typeof x === 'string';
const optionalCount = (x: unknown) => x === undefined || (integer(x) && x >= 0);
function step(x: Row) {
  return id(x.kind) && ['text', 'output', 'command', 'tool', 'tool_id', 'tool_name', 'tool_call_id'].every(k =>
    optionalText(x[k])) && (x.input === undefined || object(x.input))
    && optionalBoolean(x.is_error) && optionalBoolean(x.open) && optionalBoolean(x.complete)
    && optionalCount(x.rules_len) && optionalCount(x.bytes) && optionalText(x.media_type) && optionalText(x.image_id);
}

function boundaries(bounds: unknown[], messages: unknown) {
  if (!Array.isArray(messages)) return false;
  let previous = -1;
  for (const b of bounds) {
    if (!integer(b) || b < previous || b >= messages.length) return false;
    previous = b;
  }
  return true;
}

// Adapters can use these guards on the successful response body before handing it to the reader.
export function transcriptOf(x: unknown, sid: string, realm: string): x is Transcript {
  return object(x) && x.session_id === sid && x.after_turn === 0 && x.realm === realm
    && (realm === 'global' || (typeof realm === 'string' && /^[0-9a-f]{24}$/.test(realm)))
    && integer(x.turns_total) && x.turns_total >= 0 && x.turns_returned === x.turns_total
    && Array.isArray(x.turn_boundaries) && x.turn_boundaries.length === x.turns_total
    && boundaries(x.turn_boundaries, x.messages)
    && optionalText(x.model) && optionalText(x.cwd) && optionalText(x.started_at) && optionalText(x.name)
    && rows(x.messages) && x.messages.every(m => (m.role === 'user' || m.role === 'assistant')
      && optionalText(m.provenance) && rows(m.blocks) && m.blocks.length > 0 && m.blocks.every(step));
}
export type Delegates = { items: (Row & { session_id: string })[] };
/** The Bot's list of its agents, asked for whole: with fewer rows than it counts it is no answer. */
export function delegatesOf(x: unknown): x is Delegates {
  return object(x) && rows(x.items) && x.items.every(d => id(d.session_id) && optionalText(d.title))
    && (!object(x.meta) || !integer(x.meta.total) || x.meta.total === x.items.length);
}
export function catalogOf(x: unknown): x is Catalog {
  return object(x) && rows(x.items) && x.items.every(t => id(t.id));
}
export function taskOf(x: unknown, sid: string, tid: string): x is Task {
  return object(x) && x.session_id === sid && x.task_id === tid && x.after_seq === -1
    && object(x.task) && x.task.id === tid && optionalText(x.task.name) && optionalText(x.task.status)
    && optionalText(x.task.computer) && optionalText(x.task.cwd) && optionalText(x.task.started_at)
    && typeof x.trimmed === 'boolean' && typeof x.complete === 'boolean'
    && rows(x.entries) && x.entries.every(e => integer(e.seq) && e.seq >= -1 && step(e));
}
export function usageOf(x: unknown): x is Usage {
  return object(x) && object(x.totals) && typeof x.has_more === 'boolean' && integer(x.next_after_id)
    && rows(x.items) && x.items.every(r => integer(r.id) && r.id >= 0 && optionalText(r.model));
}
function logRow(r: Row) {
  return integer(r.seq) && r.seq >= 0 && id(r.role) && ['user', 'bot', 'event', 'system'].includes(r.role)
    && typeof r.text === 'string' && id(r.at) && Number.isFinite(Date.parse(r.at))
    && optionalText(r.session_id) && optionalText(r.delegate_title) && optionalText(r.producer)
    && (r.from === undefined || (object(r.from) && id(r.from.kind) && optionalText(r.from.id)))
    && (r.peer === undefined || (object(r.peer) && (r.peer.dir === 'in' || r.peer.dir === 'out') && optionalText(r.peer.name)))
    && (r.sender === undefined || (object(r.sender) && optionalText(r.sender.via) && optionalText(r.sender.who) && optionalText(r.sender.name)))
    && (r.files === undefined || (rows(r.files) && r.files.every(f => id(f.name) && optionalText(f.media_type) && optionalCount(f.size))));
}
export function logOf(x: unknown): x is Log {
  // The page's display reader drops next_since, from and producer. Keep the wire rows intact here.
  return object(x) && typeof x.has_more === 'boolean' && integer(x.next_since) && rows(x.items)
    && x.items.every(logRow);
}
