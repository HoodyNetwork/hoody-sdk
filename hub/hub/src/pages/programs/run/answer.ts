// Whether a program's port answers as a web page. The computer's own curl program asks the port's web address for its head
// (never its body), and the proxy in front of the computer says so itself when the program gives it no HTTP answer: 502 with
// its own code. A program that sends any HTTP answer, an error too, is a web page here. Everything else (the address is
// closed to the computer, the check could not be made) says nothing, and the picture stays as it is.
import { defineQuery, defineRoute, type Target } from '@core';

export type PortAnswer = 'web' | 'none' | 'unknown';

const TIMEOUT_S = '4';

/** One request to one address of the computer's own, its head only, no redirect followed. */
export const portAnswerRoute = defineRoute<unknown>({
  method: 'GET', path: '/api/v1/curl/request', scope: 'kit', kit: 'curl', index: 1, query: ['url', 'method', 'response', 'timeout', 'follow_redirects'],
  maxBytes: 64 * 1024, timeoutMs: 6000,
  guard: (r) => /^https:\/\/[^/@\s]+\/?$/u.test(String(r.query.url)) && r.query.method === 'HEAD' && r.query.response === 'json' && r.query.timeout === TIMEOUT_S && r.query.follow_redirects === 'false',
});

const rec = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** What the curl program's answer says of the port. */
export function readPortAnswer(raw: unknown): PortAnswer {
  const a = rec(raw);
  const status = a?.status_code;
  if (!a || typeof status !== 'number' || status < 100 || status > 599) return 'unknown';
  const code = rec(a.headers)?.['x-hoody-error-code'];
  if (code === undefined) return 'web';
  return status === 502 && code === 'BACKEND_GATEWAY_ERROR' ? 'none' : 'unknown';
}

const answerQ = defineQuery<unknown, PortAnswer, { target: Target | null; url: string }>(portAnswerRoute, {
  input: (p) => ({ ...(p.target ? { target: p.target } : {}), query: { url: p.url, method: 'HEAD', response: 'json', timeout: TIMEOUT_S, follow_redirects: 'false' } }),
  select: readPortAnswer,
  staleTime: 5 * 60_000,
});

/** The address as it is asked: its site only, never a path or a key in it. */
const siteOf = (url: string): string => { try { return `${new URL(url).origin}/`; } catch { return ''; } };

/** What the port says now; 'waiting' while it is asked. Asked only for a program that runs and has its picture drawn. */
export function usePortAnswer(target: Target | null, url: string, on: boolean): PortAnswer | 'waiting' {
  const site = siteOf(url);
  const ask = on && target !== null && site.startsWith('https://');
  const q = answerQ.use({ target, url: site }, { enabled: ask });
  if (!ask) return 'unknown';
  return q.data ?? (q.error ? 'unknown' : 'waiting');
}

/** Asks again what is shown (Refresh of the list). */
export const askPortsAgain = (): void => void answerQ.invalidate();
