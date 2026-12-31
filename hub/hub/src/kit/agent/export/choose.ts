// What of the chats that were read goes into the file: which agents, from which day, with or without the steps. Whatever is left out
// is named in the file, in the chat it belongs to.
import type { ExportDoc, Message, Missing } from './types.js';

export interface Part {
  /** The agents' work with it. */
  helpers: boolean;
  /** Ids of agents left out, each with everything it started itself. */
  skip?: readonly string[];
  /** Nothing said before this moment (ISO). */
  from?: string;
  /** False: only what was said, without steps, command outputs and thinking. */
  steps?: boolean;
}

/** Codes of Missing that the person chose: said in the file, and not a fault to name in the window. */
export const CHOSEN: readonly Missing['code'][] = ['noHelpers', 'skipped', 'before', 'untimed', 'noSteps'];

const SAID = ['text', 'usage', 'note'];

/** The messages from that moment on. One without a time is left out only when a later one is known to be too early as well: then it
 *  is too. Otherwise nobody knows, so it stays, and is counted. */
function since(messages: readonly Message[], from: string) {
  const start = Date.parse(from);
  let first = 0;
  messages.forEach((m, i) => { if (m.at && Date.parse(m.at) < start) first = i + 1; });
  const kept = messages.filter((m, i) => m.at ? Date.parse(m.at) >= start : i >= first);
  return { kept, untimed: kept.filter(m => !m.at).length };
}

function plain(messages: readonly Message[]) {
  return messages.flatMap(m => {
    if (!m.steps.length) return [m];
    const steps = m.steps.filter(b => SAID.includes(b.kind));
    return steps.length || m.files.length ? [{ ...m, steps, tools: [], thinking: '' }] : [];
  });
}

function part(d: ExportDoc, p: Part): ExportDoc {
  const missing = p.steps === false ? d.missing.filter(m => m.code !== 'preview') : [...d.missing];
  let messages = d.messages;
  if (p.from) {
    const { kept, untimed } = since(messages, p.from);
    if (kept.length < messages.length) missing.push({ code: 'before', since: p.from, count: messages.length - kept.length });
    if (untimed) missing.push({ code: 'untimed', count: untimed });
    messages = kept;
  }
  if (p.steps === false) {
    const said = plain(messages);
    if (said.length < messages.length || messages.some(m => m.steps.some(b => !SAID.includes(b.kind)))) missing.push({ code: 'noSteps' });
    messages = said;
  }
  const helpers: ExportDoc[] = [];
  if (!p.helpers) {
    if (d.helpers.length) missing.push({ code: 'noHelpers' });
  } else for (const child of d.helpers) {
    if (p.skip?.includes(child.id)) missing.push({ code: 'skipped', id: child.title || child.id });
    else helpers.push(part(child, p));
  }
  return messages === d.messages && missing.length === d.missing.length && helpers.length === d.helpers.length && helpers.every((h, i) => h === d.helpers[i])
    ? d : { ...d, messages, missing, helpers };
}

export const choose = (docs: readonly ExportDoc[], p: Part) => docs.map(d => part(d, p));

export function family(doc: ExportDoc): ExportDoc[] {
  return [doc, ...doc.helpers.flatMap(family)];
}

export interface AgentRow { id: string; title: string; count: number; depth: number; parents: readonly string[] }
/** Every agent below these chats, each under the one that started it. The same agent below two chats is one row. */
export function agentRows(docs: readonly ExportDoc[]): AgentRow[] {
  const seen = new Set<string>();
  const rows: AgentRow[] = [];
  const walk = (d: ExportDoc, parents: readonly string[]) => {
    for (const child of d.helpers) {
      if (!seen.has(child.id)) {
        seen.add(child.id);
        rows.push({ id: child.id, title: child.title, count: child.messages.length, depth: parents.length, parents });
      }
      walk(child, [...parents, child.id]);
    }
  };
  for (const d of docs) walk(d, []);
  return rows;
}
