/**
 * Wire rules the browser HttpClient shares with the generated Node client. The Node client
 * inlines the same functions, and a parity test holds the two equal.
 *
 * No Node imports: this module is in the browser bundle.
 */

/**
 * Error codes whose refusal says nothing was done (a path held by another write), so any method
 * may be sent again. The same list as RETRY_SAFE_CODES in the emitted errors.ts; it lives here as
 * well because the checked-in generated/errors.ts predates it.
 */
export const RETRY_SAFE_CODES: readonly string[] = ['FILE_PATH_BUSY', 'PATH_BUSY'];

/**
 * Error codes after which the client never sends the request again, whatever its method and status.
 * DOMAIN_CHANGE_UNCONFIRMED: a domain change was sent to the registry and its result is not known. It may have been
 * made, so the caller reads the resource first.
 * BROWSER_DISCONNECTED: the tab or browser closed during the call. The same request would be answered from another
 * tab, or from a new, empty browser started for it, and look like a success.
 * The same list as RETRY_FINAL_CODES in the emitted errors.ts.
 */
export const RETRY_FINAL_CODES: readonly string[] = ['DOMAIN_CHANGE_UNCONFIRMED', 'BROWSER_DISCONNECTED'];

/** Methods the retry rule may send again after a lost connection. */
export const IDEMPOTENT_METHODS: readonly string[] = ['GET', 'HEAD', 'OPTIONS', 'PUT', 'DELETE'];

/**
 * Methods that change nothing: the only ones the retry rule sends again after the server
 * answered with success and the client then failed (see shouldRetryFailure, rule 2).
 */
export const READ_METHODS: readonly string[] = ['GET', 'HEAD', 'OPTIONS'];

/**
 * True when the request carries a non-empty value under the idempotency-key header its
 * operation declares (IRequestData.declaredIdempotencyKeyHeader). Header names are compared ignoring
 * case. A header the operation does not declare counts for nothing: the server would not
 * deduplicate on it.
 */
export function sendsIdempotencyKey(headers: Record<string, string> | undefined, declared: string | undefined): boolean {
  if (typeof declared !== 'string' || declared.length === 0 || !headers) return false;
  const wanted = declared.toLowerCase();
  return Object.entries(headers).some(([name, value]) => name.toLowerCase() === wanted && typeof value === 'string' && value.trim().length > 0);
}

/** A keyed request as attempt 1 dispatched it; see keyedReplayOf. */
export interface IKeyedReplay {
  /** The idempotency-key header's name, spelled as it went out. */
  name: string;
  /** Its value. */
  value: string;
  /** The body as it went on the wire, sent unchanged by every attempt. */
  body: unknown;
  /** The multipart Content-Type, boundary included, of a form encoded once (encodedFormOf). */
  contentType?: string;
}

/**
 * The request every attempt of a keyed request sends (IRequestData.declaredIdempotencyKeyHeader): the key
 * header as the first keyed attempt dispatched it, after request middleware, and the body as it
 * went on the wire. The server deduplicates on the key and compares the body: a retry under
 * another key runs the operation a second time, and another body under the same key is refused
 * (idempotency_key_reused). So a retry sends these two, whatever request middleware does on that
 * attempt.
 *
 * The body is fixed here: bytes are copied (the caller may reuse its buffer), a Blob is
 * immutable, a string is itself, a FormData was encoded once by encodedFormOf (its bytes and
 * contentType, the boundary in it, go out on every attempt), and a value the transport would
 * JSON-encode is encoded once with
 * `encode`, the transport's own encoder, so every attempt carries the same text. Returns
 * undefined when the body cannot be sent twice byte for byte: a stream or an async iterable (read
 * once), a FormData not encoded first (fetch writes a new multipart boundary each time), or a
 * value `encode` refuses. Such a request is not retried. Also undefined when the request sends no
 * key.
 *
 * `headers` are the ones applyRequestMiddleware returned, folded by case (one spelling per name,
 * the last value set), so the key found here is the only key fetch sends.
 */
export function keyedReplayOf(
  headers: Record<string, string>,
  declared: string | undefined,
  wire: unknown,
  encode: (value: unknown) => string,
  contentType?: string,
): IKeyedReplay | undefined {
  if (typeof declared !== 'string' || declared.length === 0) return undefined;
  const wanted = declared.toLowerCase();
  const name = Object.keys(headers).find((key) => key.toLowerCase() === wanted && typeof headers[key] === 'string' && headers[key]!.trim().length > 0);
  if (name === undefined) return undefined;
  const value = headers[name]!;
  const replay = (body: unknown): IKeyedReplay => (contentType === undefined ? { name, value, body } : { name, value, body, contentType });
  if (wire === undefined || wire === null || typeof wire === 'string') return replay(wire);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g: any = globalThis as any;
  if (typeof g.FormData !== 'undefined' && wire instanceof g.FormData) return undefined;
  if (typeof g.ReadableStream !== 'undefined' && wire instanceof g.ReadableStream) return undefined;
  if (typeof (wire as { [Symbol.asyncIterator]?: unknown })[Symbol.asyncIterator] === 'function') return undefined;
  if (typeof g.Blob !== 'undefined' && wire instanceof g.Blob) return replay(wire);
  if (wire instanceof Uint8Array) return replay(new Uint8Array(wire));
  if (wire instanceof ArrayBuffer) return replay(wire.slice(0));
  if (wire instanceof URLSearchParams) return replay(new URLSearchParams(wire));
  try {
    const text = encode(wire);
    return typeof text === 'string' ? replay(text) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The wire body of a request keyed in its body (bodyCarriesIdempotencyKey), fixed as its first attempt
 * sent it, so every later attempt sends the same bytes and so the same key: the same fixing as
 * keyedReplayOf, without a header. `keyed` is read from those bytes, not from the body object: an
 * object whose key does not reach the text (a `toJSON` that leaves it out, a non-enumerable key)
 * sends no key, and such a request is not retried. undefined for a body that cannot be sent twice
 * byte for byte; such a request is not retried either.
 */
export function pinnedWireOf(wire: unknown, encode: (value: unknown) => string, field: string | undefined): { body: unknown; keyed: boolean } | undefined {
  const g: any = globalThis as any;
  if (typeof g.FormData !== 'undefined' && wire instanceof g.FormData) return undefined;
  if (typeof g.ReadableStream !== 'undefined' && wire instanceof g.ReadableStream) return undefined;
  if (wire !== undefined && wire !== null && typeof (wire as { [Symbol.asyncIterator]?: unknown })[Symbol.asyncIterator] === 'function') return undefined;
  let body: unknown;
  if (wire === undefined || wire === null || typeof wire === 'string') body = wire;
  else if (typeof g.Blob !== 'undefined' && wire instanceof g.Blob) body = wire;
  else if (wire instanceof Uint8Array) body = new Uint8Array(wire);
  else if (wire instanceof ArrayBuffer) body = wire.slice(0);
  else if (wire instanceof URLSearchParams) body = new URLSearchParams(wire);
  else {
    try {
      body = encode(wire);
    } catch {
      return undefined;
    }
    if (typeof body !== 'string') return undefined;
  }
  let keyed = false;
  if (typeof body === 'string') {
    try {
      keyed = bodyCarriesIdempotencyKey(JSON.parse(body), field);
    } catch {
      keyed = false;
    }
  }
  return { body, keyed };
}

/**
 * The headers of a later attempt of a keyed request: every spelling of the declared header is
 * removed and the first keyed attempt's name and value put back (keyedReplayOf). A form
 * encoded once goes out under its own multipart Content-Type (every other spelling removed),
 * the boundary its bytes were written with.
 */
export function withKeyedReplayHeader(headers: Record<string, string>, declared: string, replay: IKeyedReplay): Record<string, string> {
  const wanted = declared.toLowerCase();
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    const lower = name.toLowerCase();
    if (lower !== wanted && !(replay.contentType !== undefined && lower === 'content-type')) out[name] = value;
  }
  out[replay.name] = replay.value;
  if (replay.contentType !== undefined) out['Content-Type'] = replay.contentType;
  return out;
}

/**
 * A keyed FormData body, encoded once: its bytes (a Blob) and the multipart Content-Type with the
 * boundary they were written with. fetch writes a new boundary for every send of a FormData, so
 * a retry of the form itself is other bytes under the same key; these bytes, sent again under
 * this Content-Type, are the same request. Every entry of a FormData is a string or a Blob (a
 * File), and the platform's own Response encodes it, in Node and in a browser. undefined for any
 * other body, or when encoding fails: the request then keeps its old rule (a keyed form is not
 * retried).
 */
export async function encodedFormOf(wire: unknown): Promise<{ body: Blob; contentType: string } | undefined> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g: any = globalThis as any;
  if (typeof g.FormData === 'undefined' || !(wire instanceof g.FormData) || typeof g.Response !== 'function') return undefined;
  try {
    const encoded = new g.Response(wire);
    const contentType = encoded.headers.get('content-type');
    if (typeof contentType !== 'string' || !/^multipart\/form-data;/i.test(contentType)) return undefined;
    return { body: await encoded.blob(), contentType };
  } catch {
    return undefined;
  }
}

/**
 * True when the request body carries the caller's own idempotency key under `field` (the
 * operation's `x-idempotency-body-field`, set by the generated method or command): a non-blank
 * string or a finite number on a plain JSON object. Its server answers a repeat with the first
 * result, so the call is retried as a call keyed by header is. No key is ever filled in for it.
 */
export function bodyCarriesIdempotencyKey(body: unknown, field: string | undefined): boolean {
  if (typeof field !== 'string' || field.length === 0 || body === null || typeof body !== 'object') return false;
  const proto = Object.getPrototypeOf(body);
  if (proto !== Object.prototype && proto !== null) return false;
  const value = (body as Record<string, unknown>)[field];
  return (typeof value === 'string' && value.trim().length > 0) || (typeof value === 'number' && Number.isFinite(value));
}

/**
 * A fresh idempotency key (a random UUID). A generated POST method that declares an
 * `Idempotency-Key` header sends one per call when the caller gives none. Falls back to
 * getRandomValues where randomUUID is missing (a page served over plain http).
 */
export function newIdempotencyKey(): string {
  const c = globalThis.crypto;
  if (typeof c.randomUUID === 'function') return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * The headers of a request that carries an idempotency key under `name`: one key per call,
 * kept across its retries. A non-blank key the caller set wins, per call or client-wide
 * (`clientHeaders`); a blank one counts as none, since the server ignores it. Otherwise the
 * call gets a fresh key.
 */
export function withIdempotencyKey(
  callHeaders: Record<string, string> | undefined,
  clientHeaders: Record<string, string> | undefined,
  name: string,
): Record<string, string> {
  const lower = name.toLowerCase();
  const named = (headers: Record<string, string> | undefined) =>
    Object.entries(headers ?? {}).filter(([header]) => header.toLowerCase() === lower);
  const isSet = (headers: Record<string, string> | undefined) =>
    named(headers).some(([, value]) => String(value).trim() !== '');
  if (isSet(callHeaders)) return callHeaders!;
  const out = Object.fromEntries(Object.entries(callHeaders ?? {}).filter(([header]) => header.toLowerCase() !== lower));
  // Under the client's own spelling of a blank one, so the fresh key replaces it.
  if (!isSet(clientHeaders)) out[named(clientHeaders)[0]?.[0] ?? name] = newIdempotencyKey();
  return out;
}

/**
 * The default retry policy, used when neither the request nor the client sets `retries`: up to
 * DEFAULT_RETRIES more attempts (none for a responseIsFinal request), spent as
 * shouldRetryFailure(..., byDefault = true) allows, DEFAULT_RETRY_DELAY_MS as the backoff base
 * (1-2 s, then 2-4 s: retryDelay) unless `retryDelayMs` is set, and at most
 * DEFAULT_RETRY_WAIT_CAP_MS of waiting in all: a wait that would pass it (a long Retry-After)
 * ends the retries instead of being cut short.
 */
export const DEFAULT_RETRIES = 2;
export const DEFAULT_RETRY_DELAY_MS = 2000;
export const DEFAULT_RETRY_WAIT_CAP_MS = 10_000;

/** The longest single retry wait, whatever the policy. */
export const MAX_RETRY_DELAY_MS = 30_000;

/**
 * The wait before retry `attempt` (1-based), or undefined: do not retry.
 *
 * A server's Retry-After (`retryAfterMs`) is honoured as sent, 0 included (RFC 9110 §10.2.3 allows
 * "now"); one asking for more than MAX_RETRY_DELAY_MS ends the retries, because sending sooner than
 * the server asked is not honouring it. Otherwise the step is `baseDelayMs` doubled per attempt,
 * capped at MAX_RETRY_DELAY_MS, and the wait is drawn with equal jitter: at least half the step,
 * at most all of it, so clients that failed together do not come back together.
 */
export function retryDelay(baseDelayMs: number, attempt: number, retryAfterMs?: number, random: () => number = Math.random): number | undefined {
  if (typeof retryAfterMs === 'number' && Number.isFinite(retryAfterMs) && retryAfterMs >= 0) {
    return retryAfterMs <= MAX_RETRY_DELAY_MS ? retryAfterMs : undefined;
  }
  const step = Math.min(baseDelayMs * Math.pow(2, Math.max(0, attempt - 1)), MAX_RETRY_DELAY_MS);
  return Math.round(step / 2 + random() * (step / 2));
}

/**
 * A keyed request whose key the server is still working on (its first request has not finished)
 * is answered 409 IDEMPOTENCY_REQUEST_IN_PROGRESS with a Retry-After. The client asks again with
 * the same key and body after that wait (KEYED_IN_PROGRESS_DEFAULT_WAIT_MS when absent, at most
 * KEYED_IN_PROGRESS_MAX_WAIT_MS), and the answer it gets is the first request's. These waits spend
 * no retry; they stop once the call's own deadline (its timeoutMs; KEYED_IN_PROGRESS_MAX_TOTAL_MS
 * when it has none) would pass, and the 409 is then the call's answer. That deadline runs from the
 * first attempt: once the call has waited, each later attempt gets only what is left of it
 * (keyedAttemptTimeoutMs), and no attempt or retry wait of any kind runs past it (keyedDeadlinePassed). A request that must not go twice (responseIsFinal) never waits, and an
 * abort ends a wait at once (sleepUnlessAborted).
 */
export const KEYED_IN_PROGRESS = 'IDEMPOTENCY_REQUEST_IN_PROGRESS';
export const KEYED_IN_PROGRESS_DEFAULT_WAIT_MS = 5_000;
export const KEYED_IN_PROGRESS_MAX_WAIT_MS = 30_000;
export const KEYED_IN_PROGRESS_MAX_TOTAL_MS = 420_000;

/** The deadline keyedInProgressWaitMs measures against: the call's timeout, or the 7 min cap without one. */
export function keyedInProgressLimitMs(timeoutMs: number): number {
  return Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : KEYED_IN_PROGRESS_MAX_TOTAL_MS;
}

/** How long to wait before asking again, or undefined: not that answer, or the deadline would pass. */
export function keyedInProgressWaitMs(
  error: { status?: number | undefined; code?: string | undefined },
  retryAfterMs: number | undefined,
  elapsedMs: number,
  deadlineMs: number,
): number | undefined {
  if (error.status !== 409 || error.code !== KEYED_IN_PROGRESS) return undefined;
  const asked = typeof retryAfterMs === 'number' && Number.isFinite(retryAfterMs) && retryAfterMs >= 0 ? retryAfterMs : KEYED_IN_PROGRESS_DEFAULT_WAIT_MS;
  const waitMs = Math.min(asked, KEYED_IN_PROGRESS_MAX_WAIT_MS);
  return elapsedMs + waitMs <= keyedInProgressLimitMs(deadlineMs) ? waitMs : undefined;
}

/** The timeout of an attempt: `timeoutMs`, or, once the call has waited, what is left until `deadlineAt`. */
export function keyedAttemptTimeoutMs(timeoutMs: number, deadlineAt: number | undefined, now: number): number {
  if (deadlineAt === undefined) return timeoutMs;
  const leftMs = Math.max(1, deadlineAt - now);
  return Number.isFinite(timeoutMs) && timeoutMs > 0 ? Math.min(timeoutMs, leftMs) : leftMs;
}

/** Whether a call whose deadline is fixed (it has waited on IN_PROGRESS) would be past it after `delayMs`. */
export function keyedDeadlinePassed(deadlineAt: number | undefined, now: number, delayMs = 0): boolean {
  return deadlineAt !== undefined && now + delayMs >= deadlineAt;
}

/** Wait `ms`, or less when `signal` aborts first (the next attempt then fails as an aborted request). */
export function sleepUnlessAborted(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => { clearTimeout(timer); signal?.removeEventListener('abort', done); resolve(); };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done, { once: true });
  });
}

/**
 * A kit of a computer that has just come up answers 502 BACKEND_GATEWAY_ERROR (503 COMPUTER_STARTING
 * while its first start is still running) until it is
 * listening, about 10 s after the computer reports `running`. Under the default policy a failure
 * isKitStarting() accepts may go again, at most KIT_STARTING_MAX_DELAY_MS apart (a Retry-After is
 * honoured as sent), within the client's `kitStartingWaitMs` of waiting in all
 * (KIT_STARTING_WAIT_MS unless set; 0 turns the wait off). Which requests may go again is still
 * shouldRetryFailure's answer: an idempotent method, never a responseIsFinal request. When the
 * wait runs out, the request fails with KIT_NOT_READY (kitNotReadyMessage), keeping the answer's status.
 */
export const KIT_STARTING_MAX_DELAY_MS = 5000;
export const KIT_STARTING_WAIT_MS = 20_000;
export const KIT_NOT_READY = 'KIT_NOT_READY';

/**
 * The code of a request a request middleware (or a finalizer) refused by throwing: status 0,
 * `outcome` `not_sent`, the thrown value as `cause`. It is final: the request is not sent again and
 * the middleware is not asked a second time. An ApiError the middleware throws is the answer as it
 * is (also final).
 */
export const REQUEST_REFUSED = 'REQUEST_REFUSED';

/**
 * True for the answer a kit gives while it is still starting: a 502 with code `BACKEND_GATEWAY_ERROR`,
 * or the edge's 503 `COMPUTER_STARTING` (a program's first start is still running; it sends Retry-After).
 */
export function isKitStarting(error: RetryableFailure): boolean {
  return (error.status === 502 && error.code === 'BACKEND_GATEWAY_ERROR') || (error.status === 503 && error.code === 'COMPUTER_STARTING');
}

/** The `kitStartingWaitMs` a client runs with: KIT_STARTING_WAIT_MS when unset, else a whole number of milliseconds, 0 or more. */
export function resolveKitStartingWaitMs(value: unknown): number {
  if (value === undefined) return KIT_STARTING_WAIT_MS;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`kitStartingWaitMs must be a number of milliseconds, 0 or more (0 turns the wait off); got ${String(value)}`);
  }
  return Math.floor(value);
}

/** How many more attempts a kit still starting may take within `waitMs`: one per KIT_STARTING_MAX_DELAY_MS, plus one. */
export function kitStartingRetries(waitMs: number): number {
  return waitMs > 0 ? Math.ceil(waitMs / KIT_STARTING_MAX_DELAY_MS) + 1 : 0;
}

/** The message of a `KIT_NOT_READY` failure, naming how long the client waited (in whole seconds). */
export function kitNotReadyMessage(waitedMs: number): string {
  return `The kit did not answer within ${Math.round(waitedMs / 1000)} s; it may still be starting, stopped or not installed.`;
}

/**
 * True in a web browser's page or worker. Its fetch hides where a manual redirect leads (an
 * opaqueredirect response) and reports every network failure as a bare TypeError, so there a
 * request without credentials is left to the browser's own redirect following: "never
 * dispatched" cannot be claimed for it anyway.
 */
export function inWebBrowser(): boolean {
  const scope = globalThis as { document?: unknown; WorkerGlobalScope?: unknown };
  return (typeof scope.document === 'object' && scope.document !== null) || typeof scope.WorkerGlobalScope === 'function';
}

/** Failures of opening the connection: the request was never written, so no server ran it. */
const CONNECT_FAILURE_CODES = ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'EHOSTDOWN', 'ENETUNREACH', 'ENETDOWN', 'UND_ERR_CONNECT_TIMEOUT'];

function isConnectFailure(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const failure = error as { code?: unknown; syscall?: unknown };
  return (typeof failure.code === 'string' && CONNECT_FAILURE_CODES.includes(failure.code)) || failure.syscall === 'connect';
}

/**
 * The request never reached a server: somewhere in the cause chain the connection failed to
 * open. A host with several addresses fails as one AggregateError; it counts when every attempt
 * in it failed that way. A failure marked `afterDispatch` (a redirect hop after an answered first
 * hop, see sendConfined) never counts.
 *
 * Only a runtime whose fetch reports the cause (Node, Bun, Deno) gives an answer here. A browser's
 * fetch rejects with a bare TypeError ("Failed to fetch") for every network failure, so there this
 * is always false and the ordinary rule for a lost connection applies.
 */
export function neverDispatched(error: unknown): boolean {
  let current: unknown = (error as { cause?: unknown } | null)?.cause;
  for (let depth = 0; depth < 6 && current && typeof current === 'object'; depth++) {
    if ((current as { afterDispatch?: unknown }).afterDispatch === true) return false;
    if (isConnectFailure(current)) return true;
    const attempts = (current as { errors?: unknown }).errors;
    if (Array.isArray(attempts) && attempts.length > 0 && attempts.every(isConnectFailure)) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

function isAbortError(error: unknown): boolean {
  if (error instanceof Error && error.name === 'AbortError') return true;
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'ABORT_ERR';
}

/** Every reason {@link deadlineReason} has made. */
const DEADLINE_REASONS = new WeakSet<object>();
/**
 * The reason a client's deadline aborts a request with: a new one per call, which {@link isDeadlineReason}
 * recognises later. fetch rejects with the signal's reason, so toApiError can tell its own timeout from a
 * caller abort that landed after the timer fired.
 */
export function deadlineReason(message = 'The operation timed out'): Error {
  const reason = new DOMException(message, 'AbortError');
  DEADLINE_REASONS.add(reason);
  return reason;
}
/** True when `error` is a reason {@link deadlineReason} made, that is, the client's own timeout and not a caller's abort. */
export function isDeadlineReason(error: unknown): boolean {
  return typeof error === 'object' && error !== null && DEADLINE_REASONS.has(error);
}

/** The message of a request the caller's signal aborted, with the reason it gave (if any). */
export function callerAbortMessage(reason: unknown): string {
  const detail = typeof reason === 'string' ? reason
    : reason instanceof Error && reason.name !== 'AbortError' ? reason.message
    : '';
  return detail ? `Request aborted by the caller: ${detail}` : 'Request aborted by the caller';
}

/**
 * A change the server answered with success (`answeredOk`: a 2xx status), that then failed in
 * the client (its body could not be read or parsed, a response middleware threw, whatever the
 * status of the error it threw): it is never sent again, by the retry rule or by an onError hook
 * that asks for a replay. The server did the work. An answer with an error status whose body
 * then failed to read is not one of these: the server said the change failed. GET, HEAD and
 * OPTIONS change nothing, and a `keyed` request (it sends the idempotency key its server
 * honours) is answered from the server's record of the first, so those may go again.
 */
export function answeredWriteIsFinal(method: string, answeredOk: boolean, keyed: boolean): boolean {
  return answeredOk && !keyed && !READ_METHODS.includes(method.toUpperCase());
}

/**
 * fetch options the client forwards when the caller asks for them (IHttpClientConfig.fetchCredentials,
 * fetchCache). Only these values are passed on; anything else is ignored, so a typo cannot reach
 * fetch (which throws a TypeError on an unknown mode). `only-if-cached` is left out: fetch accepts
 * it only for same-origin requests.
 */
export type FetchCredentialsMode = 'omit' | 'same-origin' | 'include';
export type FetchCacheMode = 'default' | 'no-store' | 'reload' | 'no-cache' | 'force-cache';
export const FETCH_CREDENTIALS_MODES: readonly string[] = ['omit', 'same-origin', 'include'];
export const FETCH_CACHE_MODES: readonly string[] = ['default', 'no-store', 'reload', 'no-cache', 'force-cache'];

/** The fetch `credentials` policy of a client: one mode for every request, or one per namespace. */
export type FetchCredentialsPolicy = FetchCredentialsMode | Readonly<Record<string, FetchCredentialsMode | undefined>>;

/** The mode `value` names, or undefined. */
export function fetchCredentialsMode(value: unknown): FetchCredentialsMode | undefined {
  return typeof value === 'string' && FETCH_CREDENTIALS_MODES.includes(value) ? value as FetchCredentialsMode : undefined;
}

/** The mode `value` names, or undefined. */
export function fetchCacheMode(value: unknown): FetchCacheMode | undefined {
  return typeof value === 'string' && FETCH_CACHE_MODES.includes(value) ? value as FetchCacheMode : undefined;
}

/**
 * The `credentials` a request goes out with. A call's own value wins; else the client's policy: a
 * mode applies to every request, a map applies its entry for the request's namespace (the kit's
 * name: `agent`, `terminal`, ...; `api` for the account API and for a request made on the
 * transport directly), else its `'*'` entry. Undefined: the request sets none and fetch uses its
 * own default (`same-origin`).
 */
export function resolveFetchCredentials(
  own: unknown,
  policy: FetchCredentialsPolicy | undefined,
  namespace: unknown,
): FetchCredentialsMode | undefined {
  const call = fetchCredentialsMode(own);
  if (call !== undefined) return call;
  if (policy === undefined || policy === null) return undefined;
  if (typeof policy === 'string') return fetchCredentialsMode(policy);
  const name = typeof namespace === 'string' && namespace.length > 0 ? namespace : 'api';
  const table = policy as Readonly<Record<string, unknown>>;
  return fetchCredentialsMode(Object.prototype.hasOwnProperty.call(table, name) ? table[name] : undefined)
    ?? fetchCredentialsMode(Object.prototype.hasOwnProperty.call(table, '*') ? table['*'] : undefined);
}

/**
 * A byte limit: the first of `values` that is set (not undefined), which must be a whole number
 * above 0, else `invalid` is called with a message for `name` (the clients pass a function that
 * throws their ValidationError). No set value gives undefined (no limit). A bad value is an error,
 * never a cap that quietly turns itself off: 0, negatives, fractions, NaN, Infinity, strings.
 */
export function byteLimit(name: string, invalid: (message: string) => never, ...values: unknown[]): number | undefined {
  for (const value of values) {
    if (value === undefined) continue;
    if (typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value) && value > 0) return value;
    return invalid(name + ' must be a whole number of bytes above 0');
  }
  return undefined;
}

/**
 * The code of a response whose body outgrew the call's `maxResponseBytes`, and of an event stream
 * that outgrew `maxStreamBytes`. Status 0 with `outcome` `answered`: the server answered, the
 * client stopped reading. Neither is sent again (shouldRetryFailure).
 */
export const RESPONSE_TOO_LARGE = 'RESPONSE_TOO_LARGE';
export const STREAM_TOO_LARGE = 'STREAM_TOO_LARGE';

/** The fields of a failed attempt that shouldRetry() reads. */
export interface RetryableFailure {
  status: number;
  code?: string | undefined;
  cause?: unknown;
}

/**
 * Whether a failed attempt may be sent again. One rule, in this order:
 *   1. The caller's abort, this client's own timeout, a refused redirect, a missing fetch and a
 *      refusal whose code says the change may have been made (RETRY_FINAL_CODES) are final.
 *   2. A request that never reached a server (the connection could not be opened) ran
 *      nothing: any method goes again. A request the server answered with a 2xx, that then
 *      failed in the client (its body could not be read or parsed, a response middleware threw,
 *      whatever status that error has), is final for every method but GET, HEAD and OPTIONS
 *      (answeredWriteIsFinal): the server did the work, and a repeat would do it again or answer
 *      differently (a DELETE that worked answers 404). A `keyed` request is the exception: the
 *      server answers its repeat from the record of the first, so it goes by the rules below.
 *   3. A refusal whose code says nothing was done (RETRY_SAFE_CODES): any method goes again.
 *   4. A request marked responseIsFinal stops here: its handler is arbitrary code, so a status
 *      it returned is an answer, and a lost connection may have followed a run.
 *   5. Otherwise the request may have been handled. An idempotent method (GET, HEAD, OPTIONS,
 *      PUT, DELETE) goes again on a lost connection or a status in retryOnStatuses; any
 *      other method only on 429, which refuses before handling.
 * `byDefault` (nobody set `retries`): a method that is not idempotent goes again only by rule 2.
 * `keyed`: the request sends the idempotency key its server honours (the header its operation declares),
 * so any method counts as idempotent in rule 5 and under `byDefault`: a repeat is answered from the
 * server's record.
 * `answered`: the attempt had an answer, so a status-0 failure after it is never "not sent" (rule 2).
 * `answeredOk`: that answer had a 2xx status, so a failure after it is final for a change (rule 2).
 */
export function shouldRetryFailure(
  error: RetryableFailure,
  method: string,
  retryOnStatuses: readonly number[],
  responseIsFinal = false,
  byDefault = false,
  keyed = false,
  answered = false,
  answeredOk = false,
): boolean {
  // The caller's abort (ABORTED) and this client's own deadline (ETIMEDOUT from its timer's
  // AbortError) are final; a body stall is ETIMEDOUT too, and goes by the rules below.
  if (error.status === 0 && error.code === 'ABORTED') return false;
  if (error.status === 0 && error.code === 'ETIMEDOUT' && isAbortError(error.cause)) return false;
  if (error.code === 'REDIRECT_REFUSED') return false;
  // The body outgrew the limit the caller set: a second download would outgrow it again.
  if (error.code === RESPONSE_TOO_LARGE || error.code === REQUEST_REFUSED) return false;
  // The change may have been made: it is read again before anything is sent again.
  if (error.status > 0 && typeof error.code === 'string' && RETRY_FINAL_CODES.includes(error.code)) return false;
  // A runtime with no fetch: the same answer on every attempt.
  if (error.status === 0 && (error.cause as { code?: unknown } | undefined)?.code === 'FETCH_UNAVAILABLE') return false;
  if (error.status === 0 && !answered && neverDispatched(error)) return true;
  if (answeredWriteIsFinal(method, answeredOk, keyed)) return false;
  const idempotentMethod = keyed || IDEMPOTENT_METHODS.includes(method);
  if (byDefault && !idempotentMethod) return false;
  if (error.status > 0 && !responseIsFinal && typeof error.code === 'string' && RETRY_SAFE_CODES.includes(error.code)) return true;
  if (responseIsFinal) return false;
  if (error.status === 0) return idempotentMethod;
  if (!idempotentMethod && error.status !== 429) return false;
  return retryOnStatuses.includes(error.status);
}

const TEXT_SUBTYPES: ReadonlySet<string> = new Set([
  'json', 'x-ndjson', 'ndjson', 'jsonl', 'x-jsonlines', 'json-seq', 'json5',
  'xml', 'javascript', 'x-javascript', 'ecmascript', 'yaml', 'x-yaml', 'yml', 'x-yml', 'csv',
  'x-www-form-urlencoded',
]);
const TEXT_SUFFIXES = ['+json', '+xml', '+yaml'];

/**
 * True for a media type whose body is text: text/*, or one of the subtypes or structured
 * suffixes above. Matched on the exact subtype or suffix, never on a substring: `openxmlformats`
 * (.docx, .xlsx, .pptx) contains "xml" and is a zip archive.
 */
export function isTextMediaType(contentType: string | null | undefined): boolean {
  const type = (contentType ?? '').split(';')[0]!.trim().toLowerCase();
  if (type.startsWith('text/')) return true;
  const slash = type.indexOf('/');
  if (slash === -1) return false;
  const subtype = type.slice(slash + 1);
  return TEXT_SUBTYPES.has(subtype) || TEXT_SUFFIXES.some((suffix) => subtype.endsWith(suffix));
}

const BYTE_FAMILIES = ['application/', 'image/', 'audio/', 'video/', 'font/'];

/**
 * True for a media type whose body is bytes: any application/* type that is not text
 * (isTextMediaType), and image/*, audio/*, video/*, font/*. Bytes are the default for
 * application/*: an Office or other vendor file (vnd.openxmlformats-*, vnd.ms-*,
 * vnd.oasis.opendocument.*) served without Content-Disposition: attachment was decoded as UTF-8
 * and corrupted. text/*, the text subtypes and a missing type are not bytes.
 */
export function isBinaryMediaType(contentType: string | null | undefined): boolean {
  if (isTextMediaType(contentType)) return false;
  const type = (contentType ?? '').split(';')[0]!.trim().toLowerCase();
  return BYTE_FAMILIES.some((family) => type.startsWith(family) && type.length > family.length);
}

/**
 * For a call that declares only JSON answers (IRequestData.answersJson): throws when the body is an
 * HTML page, by its Content-Type, or by its first tag when it has none. Such a page comes from
 * something between the program and Hoody (the sign-in page of a hotel network, a company proxy)
 * and was handed out as the call's data. A SyntaxError, as JSON.parse throws: PARSE_ERROR.
 */
export function refuseHtmlPage(contentType: string | null | undefined, body: string): void {
  const type = (contentType ?? '').split(';')[0]!.trim().toLowerCase();
  const html = type === '' ? /^\s*<(?:!doctype\s+html|html)\b/i.test(body) : type === 'text/html' && body.trim() !== '';
  if (html) throw new SyntaxError('The answer is an HTML page instead of JSON: a proxy or the sign-in page of a network may have answered');
}

/** An integer literal JSON.parse cannot hold exactly needs at least 16 digits. */
const LONG_DIGIT_RUN = /\d{16}/;

/**
 * JSON.parse, except that an integer literal outside the safe range becomes a bigint instead of
 * the nearest double. Fractions and exponents are numbers, as in JSON.parse. A text with no
 * 16-digit run goes straight to JSON.parse.
 *
 * The text is scanned once outside its strings; each unsafe integer is swapped for a tagged
 * string that the reviver turns into the bigint. The tag carries a per-call random part, so a
 * string of the document cannot be mistaken for one.
 */
export function parseJsonLossless(text: string): unknown {
  if (!LONG_DIGIT_RUN.test(text)) return JSON.parse(text);
  const tag = '\u0000int:' + Math.random().toString(36).slice(2) + ':';
  let out = '';
  let copied = 0;
  let swapped = false;
  const length = text.length;
  for (let i = 0; i < length;) {
    const ch = text.charCodeAt(i);
    if (ch === 0x22) {
      i += 1;
      while (i < length) {
        const inner = text.charCodeAt(i);
        if (inner === 0x5c) { i += 2; continue; }
        i += 1;
        if (inner === 0x22) break;
      }
      continue;
    }
    if (ch === 0x2d || (ch >= 0x30 && ch <= 0x39)) {
      const start = i;
      if (ch === 0x2d) i += 1;
      while (i < length && text.charCodeAt(i) >= 0x30 && text.charCodeAt(i) <= 0x39) i += 1;
      const next = i < length ? text.charCodeAt(i) : 0;
      if (next === 0x2e || next === 0x65 || next === 0x45) {
        while (i < length) {
          const c = text.charCodeAt(i);
          if ((c >= 0x30 && c <= 0x39) || c === 0x2e || c === 0x65 || c === 0x45 || c === 0x2b || c === 0x2d) i += 1;
          else break;
        }
        continue;
      }
      if (i - start >= 16) {
        const literal = text.slice(start, i);
        if (/^-?(0|[1-9]\d*)$/.test(literal) && !Number.isSafeInteger(Number(literal))) {
          out += text.slice(copied, start) + JSON.stringify(tag + literal);
          copied = i;
          swapped = true;
        }
      }
      continue;
    }
    i += 1;
  }
  if (!swapped) return JSON.parse(text);
  out += text.slice(copied);
  return JSON.parse(out, (_key, value: unknown) =>
    typeof value === 'string' && value.startsWith(tag) ? BigInt(value.slice(tag.length)) : value);
}

/**
 * JSON.stringify, except that a bigint is written as a plain integer literal instead of
 * throwing.
 */
export function stringifyJsonLossless(value: unknown): string {
  const tag = '\u0000int:' + Math.random().toString(36).slice(2) + ':';
  const text = JSON.stringify(value, (_key, entry: unknown) => typeof entry === 'bigint' ? tag + entry.toString() : entry);
  if (text === undefined) return text as unknown as string;
  const quoted = JSON.stringify(tag).slice(1, -1);
  return text.split('"' + quoted).map((part, index) => {
    if (index === 0) return part;
    const end = part.indexOf('"');
    return part.slice(0, end) + part.slice(end + 1);
  }).join('');
}

/** A JSON request body: JSON.stringify, and the lossless writer when the value holds a bigint. */
export function stringifyBody(body: unknown): string {
  try {
    return JSON.stringify(body);
  } catch (error) {
    // JSON.stringify refuses a bigint with a TypeError; anything else (a cycle) is the caller's.
    if (error instanceof TypeError && /bigint/i.test(error.message)) return stringifyJsonLossless(body);
    throw error;
  }
}

/**
 * Adds query pairs to the parameters a URL already carries. A key the path holds itself (a route
 * marker: `/{archive}?extract`, `/{directory}?zip`) is never sent twice: a non-empty value from
 * the caller replaces the bare marker (`?extract=src%2F`), an empty one leaves it as it is.
 * Returns false when there was nothing to add.
 */
export function mergeQueryPairs(target: URLSearchParams, pairs: ReadonlyArray<readonly [string, string]>): boolean {
  if (pairs.length === 0) return false;
  const inPath = new Set<string>();
  for (const key of target.keys()) inPath.add(key);
  const replaced = new Set<string>();
  for (const [key, value] of pairs) {
    if (inPath.has(key)) {
      if (value === '') continue;
      if (!replaced.has(key)) {
        target.delete(key);
        replaced.add(key);
      }
    }
    target.append(key, value);
  }
  return true;
}
