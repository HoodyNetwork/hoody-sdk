// What is open and selected in the note's frame, as that computer's Notes tells it (its `views` feature), and what the agent is told
// about it. Pure functions: no React, no requests.
//   viewLabel(bytes)     the name the Hub gives the frame's tab in its address (?view=), so the stream tells that tab alone.
//   viewEvent(name, d)   one event of the stream, checked; null when it is none the page knows.
//   nextViews(m, e)      the tabs with that name after the event (a frame that loads again is a new tab with the same name).
//   nodeOf(body)         a node read's type and name.
//   pageContext(p)       where the page is, how to read it and what is selected, in the agent's words. Never the page's text.
import { ID, clean } from './logic';

export type NoteSelection =
  | { type: 'text'; from: string; fromAt: number; to: string; toAt: number }
  | { type: 'blocks'; ids: string[]; more: boolean }
  | { type: 'cells'; table: string; ids: string[]; more: boolean }
  | { type: 'all' };

/** One open tab of Notes. */
export interface NoteView {
  viewId: string;
  /** The page shown; null: none is (the start page). */
  nodeId: string | null;
  /** null: nothing is selected (a caret alone is nothing). */
  selection: NoteSelection | null;
  revision: string | null;
  saved: boolean;
  focused: boolean;
  usedAt: number;
}
export type NoteViewEvent =
  | { k: 'snapshot'; views: NoteView[] }
  | { k: 'changed'; view: NoteView }
  | { k: 'closed'; viewId: string }
  /** No live word from Notes now; a snapshot follows when it is back. */
  | { k: 'lost' }
  /** Notes does not answer this any more (no access, no such notebook): nothing follows. */
  | { k: 'refused' };

// An id goes into a command as one plain word.
const WORD = /^[A-Za-z0-9_-]{1,64}$/;
const REVISION = /^[0-9]{1,64}$/;
/** The most block ids the agent is given: the message has room for the person's words. */
const IDS_MAX = 20;
/** The most characters all of them take, as they are written there (a program may give a block any id). */
const IDS_ROOM = 1600;

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const word = (v: unknown): v is string => typeof v === 'string' && WORD.test(v);
const offset = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const blockId = (v: unknown): v is string => typeof v === 'string' && v !== '';
const blockIds = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.every(blockId);

export function viewLabel(bytes: ArrayLike<number>): string {
  return 'hub-' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function selectionOf(v: unknown): NoteSelection | null {
  if (!obj(v)) return null;
  if (v.type === 'all') return { type: 'all' };
  if (v.type === 'text' && blockId(v.startBlockId) && offset(v.startOffset) && blockId(v.endBlockId) && offset(v.endOffset)) {
    return { type: 'text', from: v.startBlockId, fromAt: v.startOffset, to: v.endBlockId, toAt: v.endOffset };
  }
  if (v.type === 'blocks' && blockIds(v.blockIds)) return { type: 'blocks', ids: v.blockIds, more: v.truncated === true };
  if (v.type === 'cells' && blockId(v.tableId) && blockIds(v.cellIds)) return { type: 'cells', table: v.tableId, ids: v.cellIds, more: v.truncated === true };
  return null;
}

function viewOf(v: unknown): NoteView | null {
  if (!obj(v) || !word(v.viewId)) return null;
  const id = (x: unknown): string | null => (typeof x === 'string' && ID.test(x) ? x : null);
  const at = typeof v.usedAt === 'string' ? Date.parse(v.usedAt) : NaN;
  return {
    viewId: v.viewId,
    nodeId: id(v.nodeId),
    selection: selectionOf(v.selection),
    revision: typeof v.revision === 'string' && REVISION.test(v.revision) ? v.revision : null,
    saved: v.saved !== false,
    focused: v.focused === true,
    usedAt: Number.isFinite(at) ? at : 0,
  };
}

export function viewEvent(name: string, data: string): NoteViewEvent | null {
  let d: unknown;
  try {
    d = JSON.parse(data);
  } catch {
    return null;
  }
  if (!obj(d)) return null;
  if (name === 'views.snapshot') return Array.isArray(d.views) ? { k: 'snapshot', views: d.views.map(viewOf).filter((v) => v !== null) } : null;
  if (name === 'view.closed') return word(d.viewId) ? { k: 'closed', viewId: d.viewId } : null;
  const view = name === 'view.changed' ? viewOf(d) : null;
  return view && { k: 'changed', view };
}

export function nextViews(views: readonly NoteView[], e: NoteViewEvent): readonly NoteView[] {
  if (e.k === 'snapshot') return e.views;
  if (e.k === 'lost' || e.k === 'refused') return [];
  const id = e.k === 'changed' ? e.view.viewId : e.viewId;
  const rest = views.filter((v) => v.viewId !== id);
  return e.k === 'changed' ? [...rest, e.view] : rest;
}

/** The tab a person used last; of two alike the one told last. */
export function lastUsed(views: readonly NoteView[]): NoteView | null {
  return views.reduce<NoteView | null>((a, b) => (a && a.usedAt > b.usedAt ? a : b), null);
}

/** A page of Notes as far as the Hub knows it: its type (null: not read) and its name. */
export interface NoteNode { type: string | null; title: string }
export function nodeOf(body: unknown): NoteNode | null {
  return obj(body) && typeof body.type === 'string' && word(body.type) ? { type: body.type, title: clean(body.name, 120) } : null;
}

/** What is selected, as the tag names it: running text, or blocks and cells. */
export function partOf(s: NoteSelection | null | undefined): 'text' | 'blocks' | null {
  return !s ? null : s.type === 'text' || s.type === 'all' ? 'text' : 'blocks';
}

export interface PageContext {
  computer: string;
  notebook: string;
  /** The person's role in that notebook. */
  role: string;
  id: string;
  type: string | null;
  /** The live tab, or null: the page alone is known. */
  view: NoteView | null;
}

/** null: an id is not one a command can carry (as agentCommand). */
export function pageContext(p: PageContext): string | null {
  if (![p.computer, p.notebook, p.id].every((x) => ID.test(x))) return null;
  const at = `--notebook-id ${p.notebook} --node-id ${p.id}`;
  const cli = `hoody --computer ${p.computer} notes`;
  const selection = p.view?.selection ?? null;
  // Only a page and a record have a document. A type that is not read yet gets the read that works for each of them; text can be
  // selected in a document alone.
  const doc = p.type === 'page' || p.type === 'record';
  const node = `${cli} nodes get ${at} -o json`;
  const page = (format: 'md' | 'json') => `${cli} document get ${at} --format ${format}`;
  const read = p.type === 'page' ? page('md')
    : p.type === 'record' ? `${page('md')} (its text), ${node} (its fields)`
      : p.type === 'database' ? `${cli} records list --notebook-id ${p.notebook} --database-id ${p.id} -o json (its records), ${node} (its fields)`
        : p.type === 'folder' || p.type === 'section' ? `${cli} nodes children list ${at} -o json`
          : p.type === 'file' ? `${node} (what it is), ${cli} files download --notebook-id ${p.notebook} --file-id ${p.id} --out-file FILE (the file itself)`
            : node;
  const lines = [
    `It is ${p.type ? `a ${p.type}` : 'an item'} in Hoody Notes on computer ${p.computer}: notebook ${p.notebook}, id ${p.id}.`,
    `Command to read it, if the message is about it: ${read}`,
  ];
  if (selection && (doc || p.type === null)) {
    const s = selection;
    // An id that is no plain word is shown in quotes and never put into a command: the whole page is read instead. None is ever cut:
    // half an id could be another block's.
    const name = (id: string) => (WORD.test(id) ? id : JSON.stringify(id));
    const ids = s.type === 'all' ? [] : s.type === 'text' ? [s.from, s.to] : [...(s.type === 'cells' ? [s.table] : []), ...s.ids.slice(0, IDS_MAX)];
    const fits = ids.map(name).join(', ').length <= IDS_ROOM;
    const whole = `Command to read the page with its block ids: ${page('json')}`;
    const get = (ids: readonly string[]) => (ids.every((id) => WORD.test(id))
      ? `Command to read ${ids.length > 1 ? 'them' : 'it'}: ${cli} document get ${at} --block-ids ${ids.join(',')} --format json`
      : `Block ids: ${ids.map(name).join(', ')}. ${whole}`);
    const units = 'Offsets count UTF-16 units; a line break is one, a mention none.';
    const some = (ids: readonly string[], more: boolean) => `${ids.length}${more ? ' or more' : ''}.${more || ids.length > IDS_MAX ? ` Named here are the first ${Math.min(ids.length, IDS_MAX)}.` : ''} ${get(ids.slice(0, IDS_MAX))}`;
    if (s.type === 'all') lines.push('Selected: the whole page.');
    else if (!fits) lines.push(`Something is selected (${s.type}), but where it is cannot be given: the ids of its blocks are too long. ${whole}`);
    else if (s.type === 'text' && s.from === s.to) lines.push(`Selected: the text of block ${name(s.from)} from offset ${s.fromAt} to ${s.toAt}. ${units} ${WORD.test(s.from) ? get([s.from]) : whole}`);
    else if (s.type === 'text') lines.push(`Selected: the text from block ${name(s.from)}, offset ${s.fromAt}, to block ${name(s.to)}, offset ${s.toAt}, with every block between them. ${units} ${whole}`);
    else if (s.type === 'blocks') lines.push(`Selected blocks: ${some(s.ids, s.more)}`);
    else lines.push(`Selected cells of table ${name(s.table)}: ${some(s.ids, s.more)}`);
    if (p.view?.revision) lines.push(`Selected at revision ${p.view.revision}. If the page has another revision now, check that the selection still fits.`);
  }
  if (p.view && !p.view.saved) lines.push('The page has changes that are not saved yet: what a command reads may lack them.');
  lines.push(p.role === 'guest'
    ? 'The person is a guest in this notebook and may only be able to read the page: do not offer to change it.'
    : 'Change the page only when the message asks for it. If Notes refuses a change, say that the page is read-only.');
  return lines.join('\n');
}
