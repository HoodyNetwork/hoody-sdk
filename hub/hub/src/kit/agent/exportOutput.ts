import { hideForExport } from './export/credentials';
import { clean } from './code';
import { hideSecrets } from './hideSecrets';
import { finishWork } from './export/work';
import { prepareSteps } from './export/secrets';
import { batchJson, packSteps, writeSteps } from './export/write';
import { agentRows, choose, CHOSEN, family, type AgentRow, type Part } from './export/choose';
import { safeName } from './export/names';
import type { Translate } from '../strings';
import type strings from './ChatExport.strings.en.json';
import type { ExportDoc, Format, Missing, Unread, Words } from './export';
import english from './export/export.strings.en.json';
import { reason } from './export/markdown';

function keys(value: string) {
  const text = hideSecrets(value);
  const markers = (s: string) => s.split('[hidden]').length - 1;
  return { text, count: text === value ? 0 : Math.max(1, markers(text) - markers(value)) };
}

export const hide = (value: string) => hideForExport(value, keys);
const writing = { clean: (s: string) => clean(s, undefined, { code: true }).text, hide: keys };
export const safeTitle = (s: string) => writing.clean(hide(s).text).replace(/[a-f\d]{24}/ig, id => id.slice(0, 4) + '…' + id.slice(-4));
export interface Batch { docs: ExportDoc[]; unread: Unread[]; words?: Words }
export interface Choice extends Part { format: Format; hideKeys: boolean; bulk: boolean }

type WindowText = Translate<typeof strings>;

function gapText(m: Missing, t: WindowText) {
  if (m.code === 'skipped' || m.code === 'before' || m.code === 'untimed' || m.code === 'noSteps' || m.code === 'times' || m.code === 'rules' || m.code === 'approvals') return '';
  const parts = [t(m.code === 'failed' ? 'readError' : m.code)];
  if ('part' in m) parts.push(t(m.part));
  if ('id' in m) parts.push(String(m.id));
  if ('after' in m) parts.push(t('after', { n: m.after }));
  return parts.join(' · ');
}

export type { AgentRow };
/** The agents found, their names fit to be shown. */
export const agentsOf = ({ docs }: Batch): AgentRow[] => agentRows(docs).map(a => ({ ...a, title: safeTitle(a.title) }));

const PRIORITY: Missing['code'][] = ['summary', 'trimmed', 'failed', 'stalled', 'incomplete', 'pending', 'unfinished', 'preview', 'files', 'times', 'noArchive', 'noHelpers'];
const messagesIn = (list: readonly ExportDoc[]) => list.reduce((n, d) => n + d.messages.length, 0);

/** What the file will hold as it is chosen now. `gaps`: what could not be had; what the person left out themselves is not among it. */
export function overview({ docs, unread, words = english }: Batch, t?: WindowText, part: Part = { helpers: true }) {
  const chosen = choose(docs, part);
  const all = [...new Map(chosen.flatMap(family).map(d => [d.kind + d.computer + d.id, d])).values()];
  const every = all.flatMap(d => d.missing);
  // What is true of every saved chat is said in its file alone: no times, no standing rules, no word of what was allowed or denied.
  const always: Missing['code'][] = [...CHOSEN, 'times', 'rules', 'approvals'];
  const missing = every.filter(m => !always.includes(m.code)).sort((a, b) => PRIORITY.indexOf(a.code) - PRIORITY.indexOf(b.code));
  return {
    count: messagesIn(all), helpers: all.length - chosen.length, files: all.some(d => d.messages.some(m => m.files.length > 0)),
    gaps: [...new Set(missing.map(m => safeTitle(t ? gapText(m, t) : reason(m, words))))],
    untimed: every.reduce((n, m) => n + (m.code === 'untimed' ? m.count : 0), 0),
    failures: unread.map(u => safeTitle(u.title) + ' · ' + safeTitle(u.reason)), masked: all.some(d => d.agentMasked),
  };
}

export function* countSteps(batch: Batch, part: Part) {
  const options = { ...writing, words: batch.words };
  let count = 0;
  for (const doc of choose(batch.docs, part)) count += (yield* prepareSteps(doc, options)).hidden;
  for (const u of batch.unread) {
    count += hide(u.title).count + hide(u.reason).count;
    yield;
  }
  return count;
}

const withoutEnd = (name: string) => name.replace(/\.(?:md|json)$/, '');

// One chat alone is one file. With its agents it is one ZIP: the chat as its own file and a folder "agents" beside it, one file each,
// because a Bot's work soon runs to thousands of lines and one long file could be neither read nor searched. Copied, the same
// is one text with a chapter for each agent.
export function* outputSteps(batch: Batch, choice: Choice, copy: boolean) {
  const { format, hideKeys, bulk } = choice;
  const words = batch.words ?? english;
  const options = { ...writing, hideKeys, words };
  const docs = choose(batch.docs, choice);
  const day = (docs[0]?.exportedAt ?? new Date().toISOString()).slice(0, 10);
  const name = (d: ExportDoc) => safeName(writing.clean(hideKeys ? hide(d.title).text : d.title) + ' ' + day, 80, words);
  if (!copy && (bulk || docs.some(d => d.helpers.length))) {
    return { name: (bulk ? 'chats ' + day : name(docs[0]!)) + '.zip', data: yield* packSteps(docs, format, options, batch.unread) };
  }
  const show = (s: string) => writing.clean(hideKeys ? hide(s).text : s);
  const unread = batch.unread.map(u => show(u.title) + ' · ' + show(u.reason));
  if (bulk && format === 'json') return { name: 'chats.json', data: yield* batchJson(docs, options, unread) };
  const files = [];
  for (const doc of docs) files.push(yield* writeSteps(doc, format, options));
  if (!bulk) return { name: name(docs[0]!) + files[0]!.name.slice(withoutEnd(files[0]!.name).length), data: files[0]!.text };
  const data = [...files.map(f => f.text), ...(unread.length ? [words.unread, ...unread.map(s => '    ' + s.replace(/\s+/g, ' '))] : [])].join('\n\n');
  return { name: 'chats.' + format, data };
}

export const hiddenCount = (...args: Parameters<typeof countSteps>) => finishWork(countSteps(...args));
export const output = (...args: Parameters<typeof outputSteps>) => finishWork(outputSteps(...args));
