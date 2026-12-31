// The named things of a chat. Which ones: only what the agent's own calls worked on, by their exact ids (calls.pure.ts) and paths, and
// the computer it works on. What a note is called: only what its Notes answers for that id (NoteName). Neither ever comes from the words
// of an answer, a message or a page. A name in an answer is pressable when it is the name of exactly one thing. Pure.
import { computerHref, computerSel } from '@core';
import { splitAskMessages, parseAskMessage } from '../../ask.pure';
import { mentionsUnpacked } from '../../mention/mention.pure';
import type { HostComputer } from '../linkHost';
import { plain, type Inline, type MdBlock } from '../md';
import { eachInline } from '../Reply.pure';
import type { ConvBlock, StepView } from '../source';

export type ThingKind = 'note' | 'file' | 'computer' | 'program';
export interface Thing {
  /** One for each thing: its kind, its computer and its id or path. */
  readonly key: string;
  readonly kind: ThingKind;
  readonly name: string;
  readonly computer: HostComputer;
  /** The Hub's own page of it ('' for a file, which opens by its path). */
  readonly page: string;
  readonly path?: string;
  /** A note's id, and its notebook where the command named it. */
  readonly id?: string;
  readonly notebook?: string;
}
/** A note the agent worked on. `on`: the computer as the command named it; '' for the one the agent works on. */
export interface NoteAt { readonly on: string; readonly id: string; readonly notebook?: string }
/** What one answer's own work did to a thing. */
export interface Touched { readonly thing: Thing; readonly lines: readonly string[] }

/** So many notes of a chat are asked for, the newest ones. */
export const NOTES_MAX = 24;
export const noteKey = (x: { on?: string; id: string }): string => `${x.on ?? ''}|${x.id}`;

const LINES_MAX = 60;
const done = (r: StepView): boolean => r.state === 'ok';

/** What one block says, read once: blocks that did not change stay the same object (sameBlocks.ts). */
interface Said { readonly notes: readonly { at: NoteAt; gone: boolean; changed: boolean }[]; readonly files: readonly { path: string; gone: boolean }[]; readonly names: readonly string[] }
const NOTHING: Said = { notes: [], files: [], names: [] };
const read = new WeakMap<ConvBlock, Said>();
function saidIn(b: ConvBlock): Said {
  if (b.k !== 'steps' && b.k !== 'user') return NOTHING;
  const known = read.get(b);
  if (known) return known;
  let said = NOTHING;
  if (b.k === 'steps') {
    const notes = b.rows.flatMap((r) => (done(r) ? r.notes ?? [] : []).map((c) => ({ at: { on: c.on ?? '', id: c.id, ...(c.notebook ? { notebook: c.notebook } : {}) }, gone: c.did === 'deleted', changed: c.did === 'changed' })));
    const files = b.rows.flatMap((r) => (done(r) && r.changes && !r.cut && !r.text && r.summary?.startsWith('/') ? [{ path: r.summary.trim(), gone: r.removes === true }] : []));
    if (notes.length + files.length > 0) said = { notes, files, names: [] };
  } else if (b.text.includes('[Mentions:')) {
    // What a message mentions can only take a link away: another thing with the same name.
    const names = splitAskMessages(b.text).flatMap((x) => mentionsUnpacked(parseAskMessage(x).text).list).map((x) => `${x.id ?? x.path ?? x.computer.id}|${x.name}`);
    if (names.length > 0) said = { ...NOTHING, names };
  }
  read.set(b, said);
  return said;
}

/** The notes the agent worked on and did not delete, the newest first. */
export function notesAt(turns: readonly (readonly ConvBlock[])[]): readonly NoteAt[] {
  const out = new Map<string, NoteAt | null>();
  for (let t = turns.length - 1; t >= 0; t -= 1) {
    const turn = turns[t] as readonly ConvBlock[];
    for (let i = turn.length - 1; i >= 0; i -= 1) {
      const { notes } = saidIn(turn[i] as ConvBlock);
      for (let n = notes.length - 1; n >= 0; n -= 1) {
        const { at, gone } = notes[n] as Said['notes'][number], key = noteKey(at);
        if (!out.has(key)) out.set(key, gone ? null : at);
      }
    }
  }
  return [...out.values()].filter((x) => x !== null).slice(0, NOTES_MAX);
}

/** How often the agent worked on each note (noteKey), and how many of those times it changed it: a change may have given it a new name. */
export function workOn(turns: readonly (readonly ConvBlock[])[]): ReadonlyMap<string, { readonly times: number; readonly changes: number }> {
  const out = new Map<string, { times: number; changes: number }>();
  for (const turn of turns) for (const b of turn) for (const { at, changed } of saidIn(b).notes) {
    const key = noteKey(at), was = out.get(key) ?? { times: 0, changes: 0 };
    out.set(key, { times: was.times + 1, changes: was.changes + (changed ? 1 : 0) });
  }
  return out;
}

/** The computer a command named: by its id, or by a name only one of them has. '' is the one the agent works on. */
export function computerAt(on: string, runs: HostComputer | null, others: readonly HostComputer[]): HostComputer | null {
  if (on === '' || on === runs?.id) return runs;
  const all = [...(runs ? [runs] : []), ...others.filter((x) => x.id !== runs?.id)];
  const same = all.filter((x) => x.id === on);
  const named = same.length > 0 ? same : all.filter((x) => x.name === on);
  return named.length === 1 ? named[0] as HostComputer : null;
}

const fileName = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

export interface Things {
  /** What a name may lead to. */
  readonly all: readonly Thing[];
  /** A note by the way a command named it. */
  readonly notes: ReadonlyMap<string, Thing>;
  /** Names that more than one thing has. */
  readonly twice: ReadonlySet<string>;
  /** Notes whose name is not known, not yet or not at all (deleted, no access, not reached), by the way a command named them: each with the one note it is. */
  readonly waits: ReadonlyMap<string, string>;
}
const NONE_WAIT: ReadonlyMap<string, string> = new Map();
export const NO_THINGS: Things = { all: [], notes: new Map(), twice: new Set(), waits: NONE_WAIT };

/** Every thing of the chat. `runs`: the computer it works on. `named`: the notes whose Notes gave a name, with their computer. */
export function thingsOf(turns: readonly (readonly ConvBlock[])[], runs: HostComputer | null, named: ReadonlyMap<string, { name: string; computer: HostComputer }>, waits = NONE_WAIT): Things {
  const all = new Map<string, Thing>(), notes = new Map<string, Thing>();
  const add = (x: Thing): Thing => { const was = all.get(x.key); if (was) return was; if (x.name.trim()) all.set(x.key, x); return x; };
  for (const at of notesAt(turns)) {
    const got = named.get(noteKey(at));
    if (!got) continue;
    const cid = got.computer.id;
    notes.set(noteKey(at), add({
      key: `note|${cid}|${at.id}`, kind: 'note', name: got.name, computer: got.computer, id: at.id, ...(at.notebook ? { notebook: at.notebook } : {}),
      page: `/notes?sel=${encodeURIComponent(`${cid}~${at.id}`)}`,
    }));
    add({ key: `program|${cid}|notes`, kind: 'program', name: 'Hoody Notes', computer: got.computer, page: `/notes?computer=${encodeURIComponent(cid)}` });
  }
  if (runs) {
    const files = new Map<string, boolean>();
    for (const turn of turns) for (const b of turn) for (const f of saidIn(b).files) files.set(f.path, f.gone);
    for (const [path, gone] of files) if (!gone) add({ key: `file|${runs.id}|${path}`, kind: 'file', name: fileName(path), computer: runs, page: '', path });
    if (runs.name) add({ key: `computer|${runs.id}`, kind: 'computer', name: runs.name, computer: runs, page: computerHref(computerSel(runs)) });
  }
  const ids = new Map<string, Set<string>>();
  const has = (name: string, id: string) => { const was = ids.get(name); if (was) was.add(id); else ids.set(name, new Set([id])); };
  for (const x of all.values()) has(x.name, x.id ?? x.path ?? x.key.slice(x.key.indexOf('|') + 1));
  for (const turn of turns) for (const b of turn) for (const x of saidIn(b).names) has(x.slice(x.indexOf('|') + 1), x.slice(0, x.indexOf('|')));
  return { all: [...all.values()], notes, twice: new Set([...ids].filter(([, x]) => x.size > 1).map(([name]) => name)), waits };
}

/** How many notes without a known name the steps of one answer changed: each is a row under it, too. */
export function waitingIn(steps: readonly StepView[], things: Things): number {
  if (things.waits.size === 0) return 0;
  return new Set(steps.flatMap((r) => (done(r) ? r.notes ?? [] : []).flatMap((c) => (c.did === 'changed' ? things.waits.get(noteKey(c)) ?? [] : [])))).size;
}

/** The notes the steps of one answer changed, each once, with the lines they added. Files stand in the row of files already. */
export function touchedIn(steps: readonly StepView[], things: Things): readonly Touched[] {
  if (things.notes.size === 0) return [];
  const out = new Map<string, { thing: Thing; lines: string[] }>();
  for (const r of steps) {
    if (!done(r) || !r.notes) continue;
    for (const c of r.notes) {
      const thing = c.did === 'changed' ? things.notes.get(noteKey(c)) : undefined;
      if (!thing) continue;
      const at = out.get(thing.key) ?? { thing, lines: [] };
      if (at.lines.length < LINES_MAX) at.lines.push(...(c.added ?? []));
      out.set(thing.key, at);
    }
  }
  return [...out.values()];
}

/** The names that lead to one thing, put in order once for all answers of the chat: by name, and those of two words or more, the longest first. */
interface Listed { readonly by: ReadonlyMap<string, Thing>; readonly long: readonly Thing[] }
const listed = new WeakMap<Things, Listed>();
function listOf(things: Things): Listed {
  const was = listed.get(things);
  if (was) return was;
  const by = new Map<string, Thing>();
  for (const x of things.all) if (!things.twice.has(x.name) && !by.has(x.name)) by.set(x.name, x);
  const now = { by, long: [...by.values()].filter((x) => /\S\s+\S/u.test(x.name)).sort((a, b) => b.name.length - a.name.length) };
  listed.set(things, now);
  return now;
}

/** The one thing of this name; none when two have it. */
export const oneNamed = (name: string, things: Things): Thing | null => listOf(things).by.get(name) ?? null;

/** The names of an answer that are pressable: written as a name (bold, italic or code) and the whole of it one thing's name. */
export function namesIn(blocks: readonly MdBlock[], things: Things): ReadonlyMap<Inline, Thing> {
  const out = new Map<Inline, Thing>();
  if (things.all.length === 0) return out;
  const inside = new Set<Inline>();
  eachInline(blocks, (x) => {
    if (x.k === 'a' || x.k === 'blocked') { x.c.forEach((y) => inside.add(y)); return; }
    if (inside.has(x)) { if (x.k === 'b' || x.k === 'i') x.c.forEach((y) => inside.add(y)); return; }
    if (x.k !== 'b' && x.k !== 'i' && x.k !== 'code') return;
    const hit = oneNamed(x.k === 'code' ? x.s : plain(x.c), things);
    if (!hit) return;
    out.set(x, hit);
    if (x.k !== 'code') x.c.forEach((y) => inside.add(y));
  });
  return out;
}

const LETTER = /[\p{L}\p{N}_]/u;
/** Plain words cut at the names that need no mark: two words or more, written exactly so ("Hoody Notes"). One word alone may be an
 *  ordinary one ("welcome back"), so it stays text. */
export function piecesOf(text: string, things: Things): readonly (string | Thing)[] {
  const long = listOf(things).long.filter((x) => text.includes(x.name));
  if (long.length === 0) return [text];
  const out: (string | Thing)[] = [];
  let from = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (i > 0 && LETTER.test(text[i - 1] as string)) continue;
    const hit = long.find((x) => text.startsWith(x.name, i) && !LETTER.test(text[i + x.name.length] ?? ''));
    if (!hit) continue;
    if (i > from) out.push(text.slice(from, i));
    out.push(hit);
    from = i + hit.name.length;
    i = from - 1;
  }
  if (from < text.length) out.push(text.slice(from));
  return out;
}

/** The things an answer names, each once, in its order: the terminal lists them under it. */
export function namedIn(blocks: readonly MdBlock[], things: Things): readonly Thing[] {
  if (things.all.length === 0) return [];
  const at = namesIn(blocks, things), out = new Set<Thing>();
  const held = new Set<Inline>();
  eachInline(blocks, (x) => {
    if (x.k === 'a' || x.k === 'blocked' || at.has(x) || (held.has(x) && x.k !== 'text')) {
      if ('c' in x) x.c.forEach((y) => held.add(y));
      const hit = held.has(x) ? undefined : at.get(x);
      if (hit) out.add(hit);
    } else if (x.k === 'text' && !held.has(x)) for (const p of piecesOf(x.s, things)) if (typeof p !== 'string') out.add(p);
  });
  return [...out];
}
