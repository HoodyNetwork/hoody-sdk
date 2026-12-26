// web-login.ts: tells the browser the login of one address, so that a frame or a tab of its own opens there without the
// browser's box (login-door.ts decides when; webHostEnv.handLogin).
//
// How: a browser keeps a login for an address, until it is closed, once a request that carried it in the browser's own way was
// let in.
//   - Chromium: a short socket whose address carries it. It takes no login in a frame's address, and none from XMLHttpRequest.
//   - Firefox: XMLHttpRequest with the user name and password as its own arguments. With them in an address it goes on with an
//     older password it keeps for the same user name, and asks with its box once that one is refused.
//   - Safari: a socket and a hidden frame (its sockets and its pages keep separate logins).
// Firefox keeps the logins of each website apart: a one-file Hub on another website than the computers' has told its frames, not a
// tab of its own, which asks there itself.
// The login is in that one request only. The frame gets it by location.replace, so it stands in no attribute and no history,
// and is gone when it has loaded; the other two are sent by a shared worker (web-login.worker.ts), because a browser prints them,
// login and all, in the console of the page that sends them. Only where a browser has no shared workers (Chrome on a phone, which
// shows no console) it is one of the page's own.
import type { LoginDone, LoginJob } from './web-login.worker';

const WAIT_MS = 2_500;

interface Port { postMessage(m: LoginJob): void; onmessage: ((e: MessageEvent<LoginDone>) => void) | null }
// The one-file build knows these two lines word for word (vite.single.config.mts): it has no worker file beside it, so there
// both are made from the page itself.
const shared = typeof SharedWorker === 'function' ? () => new SharedWorker(new URL('./web-login.worker.ts', import.meta.url), { type: 'module', name: 'hub-login' }) : null;
const own = () => new Worker(new URL('./web-login.worker.ts', import.meta.url), { type: 'module', name: 'hub-login' });

let port: Port | null = null;
let ids = 0;
/** Who waits for an answer: whether the browser took the login. */
const waits = new Map<number, (told: boolean) => void>();

function thePort(): Port {
  if (port) return port;
  const s = shared?.(), w = s ?? own();
  // It did not start: whoever waits goes on, so the browser asks there itself, and the next login starts another. A shared one
  // is never replaced by the page's own.
  w.onerror = () => { port = null; for (const end of [...waits.values()]) end(false); };
  port = s ? s.port : w as Worker;
  port.onmessage = (e) => { waits.get(e.data.id)?.(e.data.told); };
  return port;
}

function byWorker(url: string, login?: readonly [string, string]): Promise<boolean> {
  return new Promise((r) => {
    const id = ++ids, timer = setTimeout(() => { end(false); }, WAIT_MS);
    const end = (told: boolean): void => { clearTimeout(timer); waits.delete(id); r(told); };
    waits.set(id, end);
    try { thePort().postMessage({ id, url, ...(login ? { login } : {}) }); } catch { end(false); }
  });
}
function byFrame(url: string): Promise<boolean> {
  return new Promise((r) => {
    const f = document.createElement('iframe');
    // Nothing of the answer runs or shows.
    f.setAttribute('sandbox', '');
    f.setAttribute('aria-hidden', 'true');
    f.tabIndex = -1;
    f.style.display = 'none';
    f.referrerPolicy = 'no-referrer';
    document.body.append(f);
    const end = (told: boolean): void => { clearTimeout(timer); f.remove(); r(told); };
    const timer = setTimeout(() => { end(false); }, WAIT_MS);
    // A turn later: some browsers report a load of the empty page first.
    setTimeout(() => {
      f.addEventListener('load', () => { end(true); });
      try { f.contentWindow!.location.replace(url); } catch { end(false); }
    });
  });
}

/** `host`: the address's host name; `path`: something small it answers. True once the browser has the login; false: refused, or
 *  no answer within WAIT_MS. */
export async function handLogin(host: string, path: string, user: string, password: string): Promise<boolean> {
  const ua = navigator.userAgent, part = encodeURIComponent;
  if (/\bFirefox\//.test(ua)) return byWorker(`https://${host}${path}`, [user, password]);
  if (/\bChrom(?:e|ium)\//.test(ua)) return byWorker(`wss://${part(user)}:${part(password)}@${host}/`);
  // Safari sends the letters of an address's login in Latin-1. Given the bytes of their UTF-8 form as letters, it sends UTF-8
  // like every other browser and the Hub's own calls.
  const bytes = (s: string): string => part(String.fromCharCode(...new TextEncoder().encode(s)));
  const at = `${bytes(user)}:${bytes(password)}@${host}`;
  const told = await Promise.all([byWorker(`wss://${at}/`), byFrame(`https://${at}${path}`)]);
  return !told.includes(false);
}
