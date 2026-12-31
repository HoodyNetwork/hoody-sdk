// firstReads.ts: the answers the page asked for before the Hub's program had loaded (public/auth/hub-reads.js).
//
// Contract:
//   - The real transport asks here first for every Hoody API call. An answer is given only for a plain read of the base
//     host (no bytes, no ETag, no precondition, no signal), with the same address, for the user and the session storage
//     holds now, asked at most FIRST_READ_MS ago, and once. When it arrives the same is looked at again: after a sign-out
//     or another sign-in meanwhile it is dropped, and the call that follows meets the session of now.
//   - Everything else is null: the transport sends the call as always. So does an early read that failed or was refused:
//     its error is never shown; the call that follows meets the server itself, with every rule of its own.
//   - The first change this page sends drops what is left: no answer from before a change is given after it.
import { API_BASE, shared, type ApiCallOpts } from './session';

/** The oldest an early answer may be when it is taken, counted from its send. */
export const FIRST_READ_MS = 15_000;

interface FirstRead { readonly at: number; readonly answer: Promise<unknown> }
interface FirstReads { readonly uid: string; readonly sid: string | null; readonly reads: Record<string, FirstRead | undefined> }

const held = (): { HubFirst?: FirstReads } => globalThis as unknown as { HubFirst?: FirstReads };

/** Whether these options ask for a plain JSON answer of the base host. */
const plain = (o: ApiCallOpts): boolean =>
  (o.base === undefined || o.base === API_BASE) && !o.session && !o.anonymous && !o.binary && !o.signal && !o.onEtag
  && o.ifMatch === undefined && o.ifNoneMatch === undefined && o.idempotencyKey === undefined && o.rawBody === undefined;

/** Whether storage still holds exactly the session these were asked for. */
function holds(first: FirstReads): boolean {
  const s = shared().storedSession();
  return !!s && s.kind === 'account' && s.uid === first.uid && s.sid === first.sid;
}

/** The early answer for this call, or null. The promise rejects when the early read gave none: ask then. */
export function takeFirstRead(method: string, url: string, opts: ApiCallOpts): Promise<unknown> | null {
  const g = held();
  const first = g.HubFirst;
  if (!first) return null;
  if (method !== 'GET' && method !== 'HEAD') { delete g.HubFirst; return null; }
  const read = method === 'GET' && plain(opts) ? first.reads[url] : undefined;
  if (!read) return null;
  delete first.reads[url];
  if (Date.now() - read.at > FIRST_READ_MS) return null;
  if (!holds(first)) { delete g.HubFirst; return null; }
  if (opts.owner !== undefined && opts.owner !== first.uid) return null;
  if (opts.alive && !opts.alive()) return null;
  return read.answer.then((v) => {
    if (!holds(first) || (opts.alive && !opts.alive())) throw new Error('the session changed');
    return v;
  });
}
