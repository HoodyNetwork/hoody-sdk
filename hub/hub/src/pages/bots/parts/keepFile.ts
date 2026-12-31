// A copy of a file from the Bot's own store in the folder the Bot works in, so that it has a path and an address. The agent keeps a sent
// file under its checksum, readable by itself alone, and deletes it after its days: that place is never handed out.
//
// Nothing is ever written over: a file of that name with the same bytes is the copy (a second press saves nothing new), one with other
// bytes stays, and the copy takes the next free name.
import { safeName, sendFile, type Target } from '@core';
import { blockedPath, readFileBytes, refreshFolders, uploadCall, type FilesComputer } from '../../files/links';

/** The folder in the Bot's folder that holds them. */
const FOLDER = 'from-the-bot';
const TRIES = 20;

/** Where the copy of `name` goes first; '' when there is no such place. */
export function keptPath(folder: string, name: string, n = 1): string {
  const base = folder.replace(/\/+$/u, '');
  if (!base.startsWith('/')) return '';
  const safe = safeName(name);
  const dot = safe.lastIndexOf('.');
  const path = `${base}/${FOLDER}/${n === 1 ? safe : dot > 0 ? `${safe.slice(0, dot)}-${n}${safe.slice(dot)}` : `${safe}-${n}`}`;
  return blockedPath(path) ? '' : path;
}

const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/** Saves the bytes and answers the path they lie at. Rejects with core's rejection, or a code of its own. `signal`: no further try after it. */
export async function keepFile(target: Target, folder: string, name: string, bytes: Uint8Array, signal?: AbortSignal): Promise<string> {
  const c: FilesComputer = { id: target.container.id, name: '', project_id: target.project.id, server_name: target.container.server_name ?? '', status: '', rules: 'unknown' };
  for (let n = 1; n <= TRIES; n++) {
    if (signal?.aborted) throw { code: 'STOPPED' };
    const path = keptPath(folder, name, n);
    const call = path ? uploadCall(c, path) : null;
    if (!call) throw { code: 'PATH_REFUSED' };
    const r = await sendFile(call.route, { target: call.target, params: call.params, file: new Blob([bytes as BlobPart]), create: true, beforeSend: () => undefined });
    if (r.outcome === 'done') { refreshFolders(c.id); return path; }
    const taken = r.outcome === 'refusal' && (r.rejection.status === 412 || r.rejection.status === 409);
    // An answer that was lost may have saved it: the file itself says so.
    if (!taken && r.outcome !== 'unknown') throw r.outcome === 'refusal' ? r.rejection : { code: r.code };
    const there = await readFileBytes(c, path, { maxBytes: bytes.length + 1 }).catch((e: unknown) => { if ((e as { code?: string } | null)?.code === 'too_large') return null; throw e; });
    if (there && same(there, bytes)) return path;
    if (r.outcome === 'unknown') throw { code: r.why };
  }
  throw { code: 'NAME_TAKEN' };
}
