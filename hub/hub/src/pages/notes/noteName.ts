// What a note is called, asked of its own Notes by its ids: for a chat that names what its agent worked on (kit/agent/things). A note that
// is deleted or not for this person has no name (null); where Notes does not answer it is not known (it throws, and may be asked again).
import type { NotesApi } from './api';
import { notesApi } from './data';
import { nodeOf } from './aware';
import { ID } from './logic';
import { presentOf } from './remove';
import type { Computer } from './types';

export interface NotePlace { readonly id: string; readonly project: string; readonly name: string; readonly server?: string }
export const computerAt = (c: NotePlace): Computer => ({ id: c.id, projectId: c.project, name: c.name, ...(c.server ? { serverName: c.server } : {}), state: 'running' });

/** The look at a computer's Notes that is under way: all notes of a chat that are asked for at once share it. Nothing is kept after it. */
const looks = new Map<string, ReturnType<NotesApi['load']>>();
function lookAt(c: Computer, api: NotesApi): ReturnType<NotesApi['load']> {
  const key = `${c.projectId}|${c.id}`, under = looks.get(key);
  if (under) return under;
  const look = api.load(c).finally(() => { if (looks.get(key) === look) looks.delete(key); });
  looks.set(key, look);
  return look;
}

export async function noteName(at: NotePlace, notebook: string | undefined, id: string): Promise<string | null> {
  if (!ID.test(id)) return null;
  const c = computerAt(at), api = notesApi();
  let nb = notebook;
  if (nb === undefined) {
    // Only looks: a computer whose Notes was never used is not set up by it.
    const here = await lookAt(c, api);
    if (here?.state !== 'ok') throw new Error('NOTES_NOT_ANSWERED');
    nb = here.me?.notebookId;
    if (nb === undefined) return null;
  }
  const r = await api.present(c, nb, id);
  if (!r.ok) {
    if (presentOf(r, id) === 'unsure' && r.err.status !== 403) throw new Error('NOTES_NOT_ANSWERED');
    return null;
  }
  if (presentOf(r, id) !== 'there') return null;
  const node = nodeOf(r.body);
  // Only a page opens as a note: a section, a file or a row of a table does not.
  return node?.type === 'page' && node.title ? node.title : null;
}
