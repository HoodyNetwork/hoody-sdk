// web-login.worker.ts: sends the one request of web-login.ts away from the page. A browser prints the whole address of a socket
// that was refused, or of a read whose answer is for no other website, with the password in it, in the console of the page
// that sent it, or whose own Worker did; a SharedWorker's lines are in no page. Runs as a Worker only in a browser that has no
// SharedWorker.
// In: a LoginJob. Out: its id, and whether the browser took the login, when it has an answer from that address. Nothing is
// kept or sent anywhere else.

/** `login`: a read of `url` with this user name and password; without it a socket, whose address carries them itself. */
export interface LoginJob { readonly id: number; readonly url: string; readonly login?: readonly [user: string, password: string] }
export interface LoginDone { readonly id: number; readonly told: boolean }
interface Port { postMessage(m: LoginDone): void; onmessage: ((e: MessageEvent<LoginJob>) => void) | null }

function serve(port: Port): void {
  port.onmessage = (e) => {
    const { id, url, login } = e.data, done = (told: boolean): void => { port.postMessage({ id, told }); };
    try {
      if (login) {
        const x = new XMLHttpRequest();
        x.open('GET', url, true, ...login);
        x.withCredentials = true;
        x.onload = () => { done(x.status !== 401); };
        // Let in: the program's own answer is not for this page to read. A refusal is.
        x.onerror = () => { done(true); };
        x.send();
        return;
      }
      const s = new WebSocket(url);
      s.onopen = () => { s.close(); done(true); };
      // The program behind the address takes no sockets: it was asked with the login all the same.
      s.onerror = () => { done(true); };
    } catch { done(false); }
  };
}

const scope = self as unknown as Port & { onconnect?: ((e: MessageEvent) => void) | null };
if ('onconnect' in scope) scope.onconnect = (e) => { serve(e.ports[0] as unknown as Port); };
else serve(scope);
