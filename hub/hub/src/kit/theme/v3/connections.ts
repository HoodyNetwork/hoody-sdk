// connections.ts: what a person chose behind each own data entry of a theme document ("sign-ups for the app" is this script
// on that computer), and its one strict reader. It is kept beside the document (kept.ts) and never part of it, so a theme
// that is handed on names no computer. A computer by its id, a script by its folder and path: never an address, a query
// or a key. Pure, so the Hub and the `hoody` program read it the same way.
import { EXEC_DEFAULT, execIndex } from '../../../core/exec';
import { isRealmOrGlobal } from '../../../core/realm-id';
import { isPlainRecord } from '../../../core/shape';
import type { OwnEntry } from './tiles';

/** What the person chose behind one own data entry. `computer`: the computer's id. */
export type OwnConnection =
  | { readonly shape: 'values'; readonly computer: string; readonly folder: number; readonly path: string }
  | { readonly shape: 'script'; readonly computer: string; readonly folder: number; readonly path: string }
  | { readonly shape: 'computer'; readonly computer: string }
  | { readonly shape: 'page'; readonly computer: string; readonly at: { readonly exec: number } | { readonly http: number }; readonly path: string }
  | { readonly shape: 'program'; readonly computer: string; readonly program: string }
  | { readonly shape: 'bot'; readonly computer: string; readonly realm: string; readonly bot: string };
/** By own data entry id ("own-1"). */
export type OwnConnections = Readonly<Record<string, OwnConnection>>;

const ID = /^[0-9a-f]{24}$/;
const OWN = /^own-\d{1,2}$/;
/** An own data entry's id as a stored theme may name it. */
export const isOwnId = (v: unknown): v is string => typeof v === 'string' && OWN.test(v);
const PATH_MAX = 512;
/** A path as run() takes it: normalised, no query, never the kit's own API. */
const pathOk = (p: unknown): p is string =>
  typeof p === 'string' && p.length <= PATH_MAX && /^\/[A-Za-z0-9._~/-]*$/.test(p) && !/^\/api\/v1(\/|$)/i.test(p) && !p.split('/').some((x) => x === '.' || x === '..') && !p.includes('//');
const portOk = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 65535;

/** A stored connection, or null for anything that is not exactly one. */
export function connectionOf(raw: unknown): OwnConnection | null {
  if (!isPlainRecord(raw)) return null;
  const { shape, computer } = raw;
  if (typeof computer !== 'string' || !ID.test(computer)) return null;
  switch (shape) {
    case 'values':
    case 'script':
      return typeof raw.folder === 'number' && execIndex(raw.folder) && pathOk(raw.path) ? { shape, computer, folder: raw.folder, path: raw.path } : null;
    case 'computer':
      return { shape, computer };
    case 'page': {
      const at = isPlainRecord(raw.at) ? raw.at : {};
      if (!pathOk(raw.path)) return null;
      if (typeof at.exec === 'number' && execIndex(at.exec)) return { shape, computer, at: { exec: at.exec }, path: raw.path };
      return portOk(at.http) ? { shape, computer, at: { http: at.http }, path: raw.path } : null;
    }
    case 'program':
      return typeof raw.program === 'string' && /^\d{1,10}$/.test(raw.program) ? { shape, computer, program: raw.program } : null;
    case 'bot':
      return isRealmOrGlobal(raw.realm) && typeof raw.bot === 'string' && /^[^~\s\u0000-\u001f\u007f-\u009f]{1,64}$/.test(raw.bot) ? { shape, computer, realm: raw.realm as string, bot: raw.bot } : null;
    default:
      return null;
  }
}

/** The connections of a stored theme; an entry that does not read is left out (its tile asks again). */
export function connectionsOf(raw: unknown): OwnConnections {
  const out: Record<string, OwnConnection> = {};
  if (isPlainRecord(raw)) for (const [id, v] of Object.entries(raw)) {
    const c = OWN.test(id) ? connectionOf(v) : null;
    if (c) out[id] = c;
  }
  return out;
}

/** The connections that hold for these own entries: each only for the shape it was chosen for. A script that DOES
 *  something is so never read again and again because its entry was changed into `values`. */
export function connectionsFor(own: readonly Pick<OwnEntry, 'id' | 'shape'>[], all: OwnConnections): OwnConnections {
  return Object.fromEntries(own.flatMap(({ id, shape }) => (Object.hasOwn(all, id) && all[id]!.shape === shape ? [[id, all[id]!]] : [])));
}

/** What an agent's draft names behind an entry (draft.ts bindings), as a connection; null while it does not say enough
 *  (a program without its id, a Bot without its realm): the person is then asked to choose. */
export function connectionFromBinding(raw: unknown): OwnConnection | null {
  if (!isPlainRecord(raw)) return null;
  const { port, folder = EXEC_DEFAULT, ...rest } = raw;
  if (raw.shape === 'values' || raw.shape === 'script') return connectionOf({ ...rest, folder });
  if (raw.shape === 'page' && raw.at === undefined) return connectionOf({ ...rest, at: port === undefined ? { exec: folder } : { http: port } });
  return connectionOf(raw);
}

/** A draft's bindings as connections, for the entries of its document. */
export function connectionsFromBindings(own: readonly Pick<OwnEntry, 'id' | 'shape'>[], bindings: unknown): OwnConnections {
  const all: Record<string, OwnConnection> = {};
  for (const b of Array.isArray(bindings) ? (bindings as unknown[]) : []) {
    const c = connectionFromBinding(b);
    const id = isPlainRecord(b) ? b.own : undefined;
    if (c && typeof id === 'string' && OWN.test(id)) all[id] = c;
  }
  return connectionsFor(own, all);
}
