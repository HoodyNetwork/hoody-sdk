// A connection that was started with a password or a private key. The computer's terminal holds the password, and a file with the key,
// for as long as that terminal is listed, also after ssh has ended. So the Hub looks after it:
//   - signedIn: right after the start. ssh that ends before it shows anything was refused; the terminal is closed at once.
//   - watchSecret: while this Hub is open, a terminal whose ssh has ended is closed, and the password and the key file go with it.
//     Only one that still belongs to that server and runs nothing; a running one is never touched.
//   - What is noted here is the computer, the number and the server, never the password or the key.
import { api, defineRoute, isRecord, onTeardown } from '@core';
import type { BoardComputer } from '../computers';
import type { Ssh } from '../sshRules';
import { boardTarget, readSessions, sameSsh } from '../termSessions';

const inRange = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= 8000;
/** The one way to close a terminal that runs nothing: it has no incarnation any more, so none can be named. */
export const endedRoute = defineRoute<unknown>({ method: 'DELETE', path: '/api/v1/terminal/:n', scope: 'kit', kit: 'terminal', index: inRange, timeoutMs: 15_000 });
export const screenRoute = defineRoute<unknown>({ method: 'GET', path: '/api/v1/terminal/snapshot', scope: 'kit', kit: 'terminal', index: inRange, query: ['terminal_id', 'include_highlights'], maxBytes: 1 << 20, timeoutMs: 10_000 });

const LOOK_MS = 500;
/** ssh itself gives up on a silent server after 10 s. */
const LOGIN_MS = 12_000;
const WATCH_MS = 15_000;
const SILENT_MAX = 8;
const pause = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

type Now = 'runs' | 'closed' | 'other' | 'unread';
/** Closes it when its ssh has ended. */
async function closeEnded(c: BoardComputer, n: number, ssh: Ssh): Promise<Now> {
  let row;
  try { row = (await readSessions(c)).find((x) => x.n === n); } catch { return 'unread'; }
  if (!row) return 'closed';
  if (!row.offered || !sameSsh(row.sshTo, ssh)) return 'other';
  if (row.running) return 'runs';
  try { await api(endedRoute, { target: boardTarget(c), index: n, params: { n: String(n) }, recovers: true }); return 'closed'; } catch { return 'unread'; }
}

async function showsText(c: BoardComputer, n: number): Promise<boolean> {
  try {
    const a = await api(screenRoute, { target: boardTarget(c), index: n, query: { terminal_id: n, include_highlights: false } });
    return isRecord(a) && Array.isArray(a.lines) && a.lines.some((x) => typeof x === 'string' && x.trim() !== '');
  } catch { return false; }
}

/** false: ssh ended before it was in, and its terminal is closed. true: it is in, or still trying after a while (its terminal says how it goes). */
export async function signedIn(c: BoardComputer, n: number, ssh: Ssh): Promise<boolean> {
  const end = Date.now() + LOGIN_MS;
  let seen = false;
  while (Date.now() < end) {
    await pause(LOOK_MS);
    // Text alone may be the reason it is about to end: it counts only when ssh still runs at the look after.
    const text = await showsText(c, n);
    const now = await closeEnded(c, n, ssh);
    if (now === 'closed') return false;
    if (now === 'other' || (now === 'runs' && seen)) return true;
    seen = text;
  }
  return true;
}

const watched = new Map<string, ReturnType<typeof setTimeout>>();
const keyOf = (c: BoardComputer, n: number) => c.id + '\n' + n;
export function watchSecret(c: BoardComputer, n: number, ssh: Ssh): void {
  const key = keyOf(c, n);
  const old = watched.get(key);
  if (old !== undefined) clearTimeout(old);
  // A computer that has not answered for two minutes is off, and its terminals with it: it is not asked for ever.
  let silent = 0;
  const next = () => {
    const timer = setTimeout(() => {
      void closeEnded(c, n, ssh).then((now) => {
        // Taken over or forgotten meanwhile.
        if (watched.get(key) !== timer) return;
        silent = now === 'unread' ? silent + 1 : 0;
        if (now === 'closed' || now === 'other' || silent >= SILENT_MAX) watched.delete(key); else next();
      });
    }, WATCH_MS);
    watched.set(key, timer);
  };
  next();
}
/** Signed out, or another account: nobody to ask for any more. */
export function forgetWatched(): void {
  for (const t of watched.values()) clearTimeout(t);
  watched.clear();
}
onTeardown((reason) => { if (reason !== 'switch') forgetWatched(); });
