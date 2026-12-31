// The sections of a computer's Notes: which there are, who may add to one, making one, and moving a note into another. Pure rules
// and plain async flows, no React. A section is Notes' own top level: it is shared as a whole, and a note in it is read by whoever
// reads the section.
import type { Api, Settled } from './api';
import { ID, clean, createOutcome, newId, notesCode } from './logic';
import type { Computer, Me, MoveBody, Rejection, Section } from './types';

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** What `me` is in a section, as Notes works it out: named in it, else by the role in the whole notebook. */
function mayAdd(collaborators: unknown, me: Me): boolean {
  const own = obj(collaborators) ? str(collaborators[me.userId]) : '';
  if (own) return own === 'admin' || own === 'editor';
  return me.role === 'owner' || me.role === 'admin' || me.role === 'collaborator';
}

/** The list of sections, by name. null: not an answer the Hub understands. */
export function parseSections(b: unknown, me: Me): Section[] | null {
  if (!obj(b) || !Array.isArray(b.nodes)) return null;
  return b.nodes.flatMap((n: unknown): Section[] => (obj(n) && n.type === 'section' && typeof n.id === 'string' && ID.test(n.id)
    ? [{ id: n.id, name: clean(n.name, 60), canAdd: mayAdd(n.collaborators, me), open: n.visibility === 'public' }] : []));
}

/** The one section with this name. Two of the same name: neither, so nothing goes into the wrong one. */
export function sectionNamed(list: readonly Section[] | undefined, name: string): Section | undefined {
  const found = (list ?? []).filter((x) => x.name === name);
  return found.length === 1 ? found[0] : undefined;
}

export type SectionRefusal = 'notSent' | 'unknown' | 'cant' | 'protected' | 'refused';
export type SectionResult = { k: 'ok'; section: Section } | { k: SectionRefusal };

export const newSectionId = (): string => newId(Date.now(), crypto.getRandomValues(new Uint8Array(5)));

/** Makes a section. The caller keeps `id` for the same name: pressed again after a lost answer, it is the same section, never a second. */
export async function makeSection(api: Api, c: Computer, nb: string, name: string, id: string): Promise<SectionResult> {
  if (!api.addSection) return { k: 'refused' };
  const ok: SectionResult = { k: 'ok', section: { id, name: clean(name, 60), canAdd: true, open: false } };
  const o = createOutcome(await api.addSection(c, nb, { id, type: 'section', attributes: { name } }), id, 'section');
  if (o === 'created') return ok;
  if (o === 'unknown' || o === 'taken') {
    const r = await api.node(c, nb, { id, parentId: '', name });
    if (r.ok && obj(r.body) && r.body.id === id && r.body.type === 'section') return ok;
    return { k: o === 'taken' ? 'refused' : 'unknown' };
  }
  return { k: o === 'notSent' || o === 'protected' ? o : o === 'cantAdd' ? 'cant' : 'refused' };
}

export type MoveRefusal = 'notSent' | 'unknown' | 'cant' | 'threads' | 'gone' | 'again' | 'failed';
export type MoveAnswer = { k: 'ok'; /** The section or folder it was in. */ from: string; gained: string[]; lost: string[] } | { k: MoveRefusal };

const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** What Notes answered to a move, or to the question what a move would change. */
export function moveAnswer(r: Settled): MoveAnswer {
  if (r.ok) {
    const b = r.body;
    if (!obj(b) || !obj(b.previous) || typeof b.previous.parentId !== 'string') return { k: 'unknown' };
    return { k: 'ok', from: b.previous.parentId, gained: ids(b.gainedReaders), lost: ids(b.lostReaders) };
  }
  const x: Rejection = r.err;
  if (x.notSent && !x.pending) return { k: 'notSent' };
  const c = notesCode(x);
  if (x.pending || x.stale || !c) return { k: 'unknown' };
  if (c === 'node_moved') return { k: 'again' };
  if (c === 'threads_stay') return { k: 'threads' };
  if (x.status === 403) return { k: 'cant' };
  if (x.status === 404) return { k: 'gone' };
  return { k: (x.status ?? 0) < 500 ? 'failed' : 'unknown' };
}

/** Moves it, once. A lost answer is read back: the note stands in the new place, or nothing is known. */
export async function moveNote(api: Api, c: Computer, nb: string, id: string, body: MoveBody): Promise<MoveAnswer> {
  if (!api.move) return { k: 'failed' };
  const a = moveAnswer(await api.move(c, nb, id, body));
  return a.k === 'unknown' && (await standsIn(api, c, nb, id, body.parentId)) ? { k: 'ok', from: '', gained: [], lost: [] } : a;
}

export async function standsIn(api: Api, c: Computer, nb: string, id: string, parentId: string): Promise<boolean> {
  const r = await api.node(c, nb, { id, parentId, name: '' });
  return r.ok && obj(r.body) && r.body.id === id && r.body.parentId === parentId;
}

/** Whose names to say: at most two, the rest and the unnamed as a number. */
export function whoOf(list: readonly string[], names: Readonly<Record<string, string>>, me: string, you: string): { named: string[]; more: number } {
  const known = list.flatMap((id) => (id === me ? [you] : names[id] ? [names[id]] : []));
  const named = known.slice(0, known.length === list.length && list.length <= 3 ? 3 : 2);
  return { named, more: list.length - named.length };
}
