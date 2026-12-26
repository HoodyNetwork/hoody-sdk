// web-login.ts: which way each browser is told a login, what the request's address holds, and that nothing of it stays in the
// page. The browsers' own part (that they then remember it) is proven by hand on a real computer.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { handLogin } from './web-login';
import type { LoginDone, LoginJob } from './web-login.worker';

const CHROME = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36';
const FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:150.0) Gecko/20100101 Firefox/150.0';
const SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/150.0.0.0 Mobile/15E148 Safari/604.1';

let jobs: LoginJob[];
let answers: boolean;
/** What the worker says of the login. */
let told: boolean;
let made: string[];
class FakePort {
  onmessage: ((e: { data: LoginDone }) => void) | null = null;
  postMessage(m: LoginJob): void { jobs.push(m); if (answers) queueMicrotask(() => this.onmessage?.({ data: { id: m.id, told } })); }
}
interface Started { onerror: (() => void) | null }
const started = (kind: string, w: Started): void => { made.push(kind); last = w; };
class FakeShared { port = new FakePort(); onerror: (() => void) | null = null; constructor() { started('shared', this); } }
class FakeWorker extends FakePort { onerror: (() => void) | null = null; constructor() { super(); started('own', this); } }
let last: Started;

/** The module as a page in this browser loads it. */
async function hand(ua: string, o: { shared?: false | 'refused' } = {}): Promise<typeof handLogin> {
  vi.resetModules();
  vi.stubGlobal('navigator', { userAgent: ua });
  vi.stubGlobal('SharedWorker', o.shared === false ? undefined : o.shared === 'refused' ? class { constructor() { throw new Error('refused'); } } : FakeShared);
  vi.stubGlobal('Worker', FakeWorker);
  return (await import('./web-login')).handLogin;
}
const HOST = 'p-c-files-1.sv1.computers.cloud.test', PATH = '/api/v1/files/health';
let went: string[];
/** The frame's own text at that moment: what a page script or a saved page could see of it. */
let looked: string[];
beforeEach(() => {
  jobs = []; made = []; went = []; looked = []; answers = true; told = true;
  // A frame that loads nothing: where it is sent, and that it is told by the address alone.
  vi.spyOn(HTMLIFrameElement.prototype, 'contentWindow', 'get').mockImplementation(function (this: HTMLIFrameElement) {
    return { location: { replace: (u: string) => { went.push(u); looked.push(this.outerHTML); if (answers) setTimeout(() => this.dispatchEvent(new Event('load'))); } } } as unknown as Window;
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); document.body.innerHTML = ''; });

describe('telling the browser a login', () => {
  it('Chromium: one socket, away from the page; no frame', async () => {
    const f = await hand(CHROME);
    expect(await f(HOST, PATH, 'a:da', 'pass word@/ö')).toBe(true);
    expect(made).toEqual(['shared']);
    expect(jobs.map((j) => [j.url, j.login])).toEqual([[`wss://a%3Ada:pass%20word%40%2F%C3%B6@${HOST}/`, undefined]]);
    expect(new URL(jobs[0]!.url).hostname).toBe(HOST);
    expect(went).toEqual([]);
    await f(HOST, PATH, 'ada', 'x');
    expect(made).toEqual(['shared']);
  });
  it('a browser that has no shared workers (Chrome on a phone) uses one of the page\'s own', async () => {
    await (await hand(CHROME, { shared: false }))(HOST, PATH, 'ada', 'word');
    expect(made).toEqual(['own']);
    expect(jobs).toHaveLength(1);
  });
  it('Firefox: a read with the user name and password beside the address, never in it; no frame', async () => {
    const f = await hand(FIREFOX);
    expect(await f(HOST, PATH, 'ada', 'word@/ö')).toBe(true);
    expect(jobs.map((j) => [j.url, j.login])).toEqual([[`https://${HOST}${PATH}`, ['ada', 'word@/ö']]]);
    expect(went).toEqual([]);
    told = false;
    expect(await f(HOST, PATH, 'ada', 'old')).toBe(false);
  });
  it.each([['Safari', SAFARI], ['Chrome on an iPhone', IPHONE_CHROME]])('%s: a socket and a hidden frame, with the letters as the bytes of their UTF-8 form', async (_name, ua) => {
    const done = (await hand(ua))(HOST, PATH, 'ada', 'wordö');
    const frame = document.querySelector('iframe')!;
    expect(frame.style.display).toBe('none');
    expect(frame.getAttribute('src')).toBeNull();
    expect(frame.getAttribute('sandbox')).toBe('');
    expect(await done).toBe(true);
    // ö is C3 B6; as letters Ã and ¶.
    expect(jobs.map((j) => [j.url, j.login])).toEqual([[`wss://ada:word%C3%83%C2%B6@${HOST}/`, undefined]]);
    expect(went).toEqual([`https://ada:word%C3%83%C2%B6@${HOST}${PATH}`]);
    expect(looked).toHaveLength(1);
    expect(looked[0]).not.toContain('word');
    expect(document.querySelector('iframe')).toBeNull();
  });
  it('no answer: it says so after a moment, and leaves no frame', async () => {
    const f = await hand(SAFARI);
    vi.useFakeTimers();
    answers = false;
    const over = vi.fn();
    void f(HOST, PATH, 'ada', 'word').then(over);
    await vi.advanceTimersByTimeAsync(2_400);
    expect(over).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(over.mock.calls).toEqual([[false]]);
    expect(document.querySelector('iframe')).toBeNull();
  });
  // The lines of a page's own worker stand in the page's console, with the login in them.
  it.each([['Chromium', CHROME], ['Firefox', FIREFOX]])('%s, a shared worker that does not start: it says so and never takes one of the page\'s own; the next login starts another', async (_name, ua) => {
    const f = await hand(ua);
    answers = false;
    const first = f(HOST, PATH, 'ada', 'word');
    last.onerror!();
    expect(await first).toBe(false);
    answers = true;
    expect(await f(HOST, PATH, 'ada', 'word')).toBe(true);
    expect(made).toEqual(['shared', 'shared']);
  });
  it('a browser that refuses to make a shared worker: it says so', async () => {
    const f = await hand(FIREFOX, { shared: 'refused' });
    expect(await f(HOST, PATH, 'ada', 'word')).toBe(false);
    expect(made).toEqual([]);
  });
});

describe('the worker', () => {
  /** The worker's own file, started by one page. */
  async function start(): Promise<{ said: LoginDone[]; give: (j: LoginJob) => void }> {
    const scope: { onconnect?: ((e: unknown) => void) | null } = { onconnect: null };
    vi.stubGlobal('self', scope);
    vi.resetModules();
    await import('./web-login.worker');
    const said: LoginDone[] = [], port = { postMessage: (m: LoginDone) => { said.push(m); }, onmessage: null as ((e: { data: LoginJob }) => void) | null };
    scope.onconnect!({ ports: [port] });
    return { said, give: (data) => { port.onmessage!({ data }); } };
  }
  it('opens the socket, answers when the browser has its answer, refused or not, and closes it', async () => {
    const closed = vi.fn();
    class FakeSocket {
      static all: FakeSocket[] = [];
      onopen: (() => void) | null = null;
      onerror: (() => void) | null = null;
      close = closed;
      constructor(readonly url: string) { FakeSocket.all.push(this); }
    }
    vi.stubGlobal('WebSocket', FakeSocket);
    const { said, give } = await start();
    give({ id: 1, url: 'wss://a/' });
    give({ id: 2, url: 'wss://b/' });
    expect(FakeSocket.all.map((s) => s.url)).toEqual(['wss://a/', 'wss://b/']);
    FakeSocket.all[1]!.onerror!();
    expect(said).toEqual([{ id: 2, told: true }]);
    FakeSocket.all[0]!.onopen!();
    expect(said).toEqual([{ id: 2, told: true }, { id: 1, told: true }]);
    expect(closed).toHaveBeenCalledTimes(1);
  });
  it('sends the read with the login as its own arguments, and tells a refusal from an answer it may not read', async () => {
    class FakeRead {
      static all: FakeRead[] = [];
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      status = 0;
      withCredentials = false;
      sent = false;
      opened: unknown[] = [];
      constructor() { FakeRead.all.push(this); }
      open(...a: unknown[]): void { this.opened = a; }
      send(): void { this.sent = true; }
    }
    vi.stubGlobal('XMLHttpRequest', FakeRead);
    const { said, give } = await start();
    for (const id of [1, 2, 3]) give({ id, url: 'https://a/health', login: ['ada', 'word'] });
    const [refused, silent, open] = FakeRead.all as [FakeRead, FakeRead, FakeRead];
    expect(refused.opened).toEqual(['GET', 'https://a/health', true, 'ada', 'word']);
    expect([refused.withCredentials, refused.sent]).toEqual([true, true]);
    refused.status = 401; refused.onload!();
    silent.onerror!();
    open.status = 404; open.onload!();
    expect(said).toEqual([{ id: 1, told: false }, { id: 2, told: true }, { id: 3, told: true }]);
  });
});
