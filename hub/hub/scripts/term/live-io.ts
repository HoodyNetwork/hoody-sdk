// The development launcher's terminal I/O for mountTerminalHub (scripts/term/live.ts): cells to stdout, keys from
// stdin, the size and its changes, and the colour tier by the shipped runner's rule (build/hub-main.ts tierOf: NO_COLOR,
// HUB_TERM_COLOUR, COLORTERM, a TERM ending -direct or -truecolor). Its own module so a test builds it as live.ts does.
import { tierOf } from './build/hub-main';
// Type only (erased): the part of the CLI's HttpClient the launcher hands to the Hub's adapter. No Hub module loads here.
import type { CliHttp } from '../../src/term/app/cli-http';

interface Out { write(s: string): unknown; columns?: number; rows?: number; on(e: 'resize', cb: () => void): unknown; off(e: 'resize', cb: () => void): unknown }
interface In { on(e: 'data', cb: (b: Buffer) => void): unknown; off(e: 'data', cb: (b: Buffer) => void): unknown }

export function liveIo(stdout: Out, stdin: In, env: Readonly<Record<string, string | undefined>>) {
  return {
    cells: { write: (s: string) => { stdout.write(s); } },
    input: { onData: (cb: (s: string) => void) => { const on = (b: Buffer): void => cb(b.toString('utf8')); stdin.on('data', on); return () => { stdin.off('data', on); }; } },
    size: () => ({ cols: stdout.columns ?? 100, rows: stdout.rows ?? 30 }),
    onResize: (cb: () => void) => { stdout.on('resize', cb); return () => { stdout.off('resize', cb); }; },
    colourTier: tierOf(env),
  };
}

/**
 * The CLI client as the Hub's adapter takes it (CliHttp), for the launcher: EVERY method the adapter calls is forwarded
 * (a renewal that resolves with no token is classified by `getRefreshFailure`: without it the adapter threw a
 * TypeError instead of saying "did not answer"), and the transport is wrapped: `line` gets one entry per request (host,
 * path and status only: never a query, header or body), `unanswered` is told when the API origin itself gave no
 * answer (not a call the Hub gave up).
 */
export function launcherHttp(
  http: CliHttp,
  o: { apiOrigin: string; send: (url: string, init?: RequestInit) => Promise<Response>; line?: (entry: string) => void; unanswered: () => void },
): CliHttp {
  return {
    getAuthToken: () => http.getAuthToken(),
    forceRefreshToken: () => http.forceRefreshToken(),
    getRefreshFailure: () => http.getRefreshFailure(),
    getFetch: () => async (url, init) => {
      const u = new URL(url);
      const line = (s: string): void => { o.line?.(`${String(init?.method ?? 'GET')} ${u.host} ${u.pathname} ${s}`); };
      try { const r = await o.send(url, init); line(String(r.status)); return r; } catch (e) {
        if (u.origin === o.apiOrigin && !init?.signal?.aborted) o.unanswered();
        line('no-answer'); throw e;
      }
    },
    ...(http.adoptReissuedSession ? { adoptReissuedSession: (pair: { token: string; refreshToken: string }) => http.adoptReissuedSession!(pair) } : {}),
  };
}
