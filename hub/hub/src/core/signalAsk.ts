// The live signal's one request (signal.ts says when it is sent and what counts), and where this browser is, for the card that names both ends.
//   - GET https://ping.<server>.<proxy domain>/ : the edge of that server answers it itself. No cookie, no login, no referrer; nothing of it is kept.
//   - The figure is the browser's own responseStart - requestStart for exactly this request. Without it (a browser that gives none, an
//     answer that does not allow it) the request says nothing; the time of the whole download never stands in for it.
//   - A server may not have this address yet, and each try there is a red line in the browser's console. So one that never answered is left
//     alone for six hours (or until the page is loaded anew) after two failures at least 30 s apart. One that answered once has the address:
//     its failures are only a pause. Without a connection nothing is sent, and a failure says nothing about the server.
//   - Samples and tests in fixture mode ask no server.
import { useQuery } from '@tanstack/react-query';
import { api, type HubError } from './api';
import { capture, snapshot } from './ctx';
import { proxyDomain } from './hosts';
import { myIpRoute } from './ipv4';
import { prefix, queryClient, useCore } from './query';
import { readSignalAnswer, type SignalSample } from './signal';
import { fixtureModeActive } from './transport';

/** The name every server answers the signal under. */
const SIGNAL_NAME = 'ping';
/** An answer that takes longer is none. */
const ANSWER_MS = 5_000;
/** The browser tells a request's times a moment after its end. */
const TIMES_MS = 1_000;
const DAY = 86_400_000;
/** ms: two failures this far apart, and how long the server is then left alone. */
const APART_MS = 30_000;
const LEFT_MS = 6 * 3_600_000;

/** '' without a server or a proxy domain. */
export function signalAddress(server: string): string {
  const domain = proxyDomain();
  return server && domain ? `https://${SIGNAL_NAME}.${encodeURIComponent(server)}.${domain}/` : '';
}

/** The browser's figure for the one request to `url`; undefined where it has none. Begun before the request, ended by `stop`. */
function timesOf(url: string): { figure: () => Promise<number | undefined>; stop: () => void } {
  let tell: (ms: number | undefined) => void = () => undefined;
  const told = new Promise<number | undefined>((done) => { tell = done; });
  const seen = new PerformanceObserver((list) => {
    const at = list.getEntriesByName(url)[0] as PerformanceResourceTiming | undefined;
    if (at) tell(at.requestStart > 0 && at.responseStart > 0 ? at.responseStart - at.requestStart : undefined);
  });
  seen.observe({ type: 'resource' });
  let late: ReturnType<typeof setTimeout> | undefined;
  return {
    figure: () => { late = setTimeout(() => tell(undefined), TIMES_MS); return told; },
    stop: () => { clearTimeout(late); seen.disconnect(); },
  };
}

/** What this page knows of a server: that it has the address, since when its tries fail, until when it is left alone. */
interface Known { has: boolean; failed: number | null; until: number }
const servers = new Map<string, Known>();
const knownOf = (address: string): Known => servers.get(address) ?? { has: false, failed: null, until: 0 };
const offline = (): boolean => typeof navigator !== 'undefined' && navigator.onLine === false;

/** On another network the silent ones are tried anew: the one before may have let nothing through (a hotel's sign-in page). */
export function askAnew(): void {
  network += 1;
  for (const [address, known] of servers) if (!known.has) servers.delete(address);
}

/** One more failure of a server that never answered. */
function noteFailure(address: string): void {
  const was = knownOf(address), now = Date.now();
  if (was.has || offline()) return;
  if (was.failed === null) servers.set(address, { ...was, failed: now });
  else if (now - was.failed >= APART_MS) servers.set(address, { has: false, failed: null, until: now + LEFT_MS });
}

/** Counts the networks: a failure that began on the one before says nothing about this one. */
let network = 0;
const NOTHING = { sample: 'busy', ip: '' } as const;
const NO_ANSWER = { sample: null, ip: '' } as const;
let asked = 0;

/** Asks once. A server without this address, no connection and a slow answer are all null. */
export async function askSignal(address: string): Promise<{ sample: SignalSample; ip: string }> {
  if (fixtureModeActive() || typeof PerformanceObserver === 'undefined' || Date.now() < knownOf(address).until) return NOTHING;
  if (offline()) return NO_ANSWER;
  // A name of its own for each request: no answer from a store, and its times are found by it.
  const url = `${address}?n=${Date.now().toString(36)}-${(asked += 1)}`;
  const times = timesOf(url), on = network;
  const end = new AbortController();
  const limit = setTimeout(() => end.abort(), ANSWER_MS);
  try {
    const r = await globalThis.fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', redirect: 'error', signal: end.signal });
    if (r.status === 429) return NOTHING;
    if (r.status !== 200) throw new Error('NO_SIGNAL_ADDRESS');
    const body: unknown = await r.json();
    const ip = body && typeof body === 'object' ? (body as { ip?: unknown }).ip : undefined;
    if (typeof ip !== 'string' || !ip) throw new Error('NO_SIGNAL_ADDRESS');
    servers.set(address, { has: true, failed: null, until: 0 });
    return readSignalAnswer(await times.figure(), body);
  } catch {
    if (on === network) noteFailure(address);
    return NO_ANSWER;
  } finally {
    clearTimeout(limit);
    times.stop();
  }
}

const ipOf = (answer: unknown): string => {
  const at = (v: unknown, k: string): unknown => (v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined);
  const ip = at(at(answer, 'data') ?? answer, 'ip');
  return typeof ip === 'string' ? ip : '';
};
/** An answer about another address than the one that was measured tells nothing about this line. One of each family (IPv4, IPv6) may be the same browser. */
const ofAnother = (answer: unknown, seen: string): boolean => {
  const ip = ipOf(answer);
  return !!ip && !!seen && ip !== seen && ip.includes(':') === seen.includes(':');
};

/** What the API says about the address this browser comes from (GET /ip), asked once `enabled`. Kept for a day in this page alone, under the
 *  account and `seen`, the address the server of the signal saw: with another one it is asked again. One about another address is not
 *  taken, and asked for again the next time. */
export function useMyAddress(enabled: boolean, seen: string): unknown {
  useCore();
  const { data, dataUpdatedAt } = useQuery<unknown, HubError>({
    queryKey: [...prefix(snapshot()), myIpRoute.id, 'signal', seen], queryFn: ({ signal }) => api(myIpRoute, { ctx: capture(), signal, timeoutMs: 15_000 }),
    enabled, staleTime: (q) => (ofAnother(q.state.data, seen) ? 0 : DAY), gcTime: DAY, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
  }, queryClient);
  return ofAnother(data, seen) || Date.now() - dataUpdatedAt > DAY ? undefined : data;
}
