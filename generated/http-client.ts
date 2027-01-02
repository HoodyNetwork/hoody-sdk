
/**
 * HTTP Client
 * Handles API requests with authentication, middleware, retries, and timeouts.
 */

import {
  ApiError,
  isApiError,
  refuseRetiredOptions,
  RETRY_FINAL_CODES,
  RETRY_SAFE_CODES,
  ValidationError,
  type ApiErrorOutcome,
  type ApiErrorRequestContext,
  type ApiErrorResponseDetails,
} from './errors.js';

export interface IHttpClientMiddlewareRequestContext {
  requestId: string;
  attempt: number;
  method: string;
  path: string;
  url: string;
  query?: Record<string, unknown>;
  headers: Record<string, string>;
  body?: unknown;
  timeoutMs: number;
  retries: number;
  middlewareContext?: Record<string, unknown>;
}

export interface IHttpClientMiddlewareResponseContext<T = unknown>
  extends IHttpClientMiddlewareRequestContext {
  /**
   * The response, with an UNREAD body: the client parses its own copy, so a
   * middleware may read this one (`await context.response.text()`).
   */
  response: Response;
  data: T;
  /**
   * The exact response bytes, before any parsing. Present only when
   * `captureRawBody` is set on the client config or the request: what a
   * signature check over the body needs (lib/signing.ts), since re-serialising
   * the parsed data does not reproduce the signed bytes.
   */
  rawBody?: Uint8Array;
}

export interface IHttpClientMiddlewareErrorContext
  extends IHttpClientMiddlewareRequestContext {
  error: ApiError;
}

/**
 * Request, response and error hooks. An onRequest hook may change the request,
 * its destination included. A middleware that sends a request to another host
 * sends it there with whatever body the call carries (a new password, for
 * instance): the client withholds only credentials it adds itself (the
 * bearer and kit credentials it set for the original destination, and the
 * refresh token), and refuses its own login, 2FA and token calls outside the
 * API. Routing a request elsewhere is the middleware's decision, and so is
 * what that destination receives.
 */
export interface IHttpClientMiddleware {
  onRequest?: (
    context: IHttpClientMiddlewareRequestContext
  ) =>
    | IHttpClientMiddlewareRequestContext
    | void
    | Promise<IHttpClientMiddlewareRequestContext | void>;
  onResponse?: <T = unknown>(
    context: IHttpClientMiddlewareResponseContext<T>
  ) =>
    | IHttpClientMiddlewareResponseContext<T>
    | void
    | Promise<IHttpClientMiddlewareResponseContext<T> | void>;
  onError?: (
    context: IHttpClientMiddlewareErrorContext
  ) => void | Promise<void>;
}

/**
 * Per-client HTTP transport.
 *
 * Structurally a subset of the WHATWG `fetch` signature, so `globalThis.fetch`
 * is assignable without a cast and any interceptor that wraps it stays typed.
 * Every request the client issues — JSON, binary and the streaming seam —
 * goes through the instance's transport, never through the global directly.
 */
export type HoodyFetch = (
  input: string | URL | Request,
  init?: RequestInit
) => Promise<Response>;

export interface IHttpClientConfig {
  baseURL?: string;
  token?: string;
  /**
   * Transport used for every request this client issues. Defaults to the
   * runtime's global `fetch`, bound to `globalThis`. Supplying one here is
   * the ONLY supported injection point: the client never reads the global
   * again after construction, so a test double, a proxy-aware dispatcher
   * wrapper or a metrics interceptor applies to every HTTP, binary and
   * streaming request without monkey-patching the global.
   */
  fetch?: HoodyFetch;
  /**
   * How long a request waits for its answer, in milliseconds. Default 30000; 0 waits without a
   * limit. A call's own `timeoutMs` goes first. When the limit passes without any answer, the
   * connections kept open from earlier requests are not used again: after a change of network they
   * may all be dead. With the default limit, a read (GET, HEAD) that waited on such a connection is
   * then sent once more, on a new one, unless `retries` is 0. A limit you set is never exceeded this way.
   * A large body (1 MiB or more, or a stream) gets more time: on Node this limit starts again with
   * every piece sent. In a browser, on Bun and with your own `fetch`, where that cannot be seen, it
   * is longer by the body's size at 32 KiB a second, and 6 hours for a stream. A call's own
   * `timeoutMs` always counts from the start and gets no such time.
   */
  timeout?: number;
  /**
   * How many more times a failed request may be sent. Absent (here and on the
   * request): the default policy. An idempotent method (GET, HEAD, OPTIONS,
   * PUT, DELETE), or a request that sends the idempotency key its operation
   * declares, goes again up to 2 times on a status in `retryOnStatuses` and
   * when it never reached a server; any other method only when it never
   * reached a server; a `responseIsFinal` request and a streamed body never.
   * Backoff about 2 s, then 4 s, plus jitter (`retryDelayMs` sets the base),
   * Retry-After honoured, at most 10 s of waiting in all (a longer
   * Retry-After ends the retries rather than being cut short); onError does
   * not replay. Set it (0 included) and that budget applies under the full
   * rule (see shouldRetry), 250 ms base, no total cap.
   */
  retries?: number;
  retryDelayMs?: number;
  /**
   * How long, under the default policy, a request waits for a kit that is still starting (a
   * computer that has just come up answers 502 BACKEND_GATEWAY_ERROR, or 503 COMPUTER_STARTING, until its kits listen):
   * the retries are at most 5 s apart and wait this many milliseconds in all. Default 20000;
   * 0 turns the wait off. When it runs out the request fails with code KIT_NOT_READY. Only the
   * requests the default policy may send again wait (no POST without its declared idempotency
   * key, no responseIsFinal request).
   */
  kitStartingWaitMs?: number;
  retryOnStatuses?: number[];
  headers?: Record<string, string>;
  /**
   * GET response cache. OFF unless `enabled: true`: a cached GET never reaches
   * the server, and kit GETs that change state or report it (a browser
   * start, a command's status, a screenshot) returned the first answer for
   * five seconds. A request's own `cache` option (true, false, or
   * a TTL in milliseconds) overrides this per call. A GET to another origin
   * than the API (a kit host) is never cached, also when a request middleware
   * moved the request there.
   */
  cache?: {
    enabled?: boolean;
    ttl?: number; // milliseconds
  };
  /**
   * Hand response middleware the exact response bytes as `rawBody`. Off by
   * default; a request can opt in alone with `captureRawBody: true`.
   */
  captureRawBody?: boolean;
  transport?: IHttpClientTransportConfig;
  forceIpv4?: boolean;
  forceIpv4Cache?: IForceIpv4CacheConfig;
  middlewares?: IHttpClientMiddleware[];
  /**
   * Request steps that run after every middleware, including middleware
   * added later with use() or setMiddlewares(), neither of which can remove or
   * reorder them. Credential confinement runs after each step, as after a
   * middleware. Each receives the request's routeTag (IRequestData.routeTag).
   *
   * Read once, at construction, into a private field: the client's config
   * does not carry them afterwards, so changing or copying config does not
   * reach them, and a new HttpClient built from another one's config has
   * none (it is a plain transport, without the SDK's routing policy).
   * HoodyClient sets this itself (realm scope, refresh credential); a value
   * passed in HoodyClientConfig is replaced.
   */
  finalizers?: Array<(
    context: IHttpClientMiddlewareRequestContext,
    routeTag: object | undefined
  ) => IHttpClientMiddlewareRequestContext | Promise<IHttpClientMiddlewareRequestContext>>;
  /**
   * Global error hook — called on a request error before the retry loop
   * decides whether to continue. Return `true` to force one more retry (beyond
   * status-based retry policy); return `false` to let shouldRetry decide.
   *
   * It does not see every failure: a failure the retry policy, the keyed
   * in-progress poll or a 401 replay sends again goes back without it, and a
   * call that ends during that wait (the session changed, an abort, the keyed
   * deadline) rejects with an error the hook may not have seen. Read a call's
   * outcome where it is awaited. For 401-specific refresh, prefer
   * `onTokenExpired`/`onKitAuthExpired`, which trigger a one-shot replay outside
   * the retry budget. Middleware `onError` hooks are a finer-grained
   * alternative for cross-cutting transforms.
   */
  onError?: (error: ApiError) => Promise<boolean>;
  /**
   * Called when a 401 is received. Return a fresh token to auto-retry once.
   */
  onTokenExpired?: (error: ApiError) => Promise<string | undefined>;
  /**
   * Called when a Kit 401 is received. Return fresh ProxyAuth to auto-retry once.
   */
  onKitAuthExpired?: (namespace: string, error: ApiError) => Promise<unknown>;
  /**
   * Two-factor step-up. Called when a request answers 400 OTP_REQUIRED and its operation takes
   * the one-time code in its body (otp_code): the account API's token, token-copy and
   * token-update, add-realm and remove-realm routes, an email change request, and the Bot URL
   * routes that guard a key. Return the code and the request is sent once more with it in
   * otp_code; return undefined, null or an empty string to give up and let the error
   * through. Opt-in, and bounded: one resend per call, so a wrong code is the call's error
   * (INVALID_OTP_CODE). The server refuses before it changes anything, so the resend never
   * repeats a change. Nothing is resent for a body that is not a plain object. A hook that
   * throws is logged and the original error goes to the caller. The caller keeps asking for the
   * code, the SDK never does.
   */
  onStepUp?: (error: ApiError) => string | null | undefined | Promise<string | null | undefined>;
  /**
   * The largest event-stream frame a stream from this client holds, in UTF-8
   * bytes. Default DEFAULT_MAX_STREAM_FRAME_BYTES (16 MiB); a call's
   * `maxFrameBytes` overrides it. Only a whole number above 0 is used;
   * anything else keeps the default. A larger frame ends the stream with an
   * ApiError of code STREAM_FRAME_TOO_LARGE.
   */
  maxStreamFrameBytes?: number;
  /**
   * The fetch credentials mode: whether cookies and HTTP authentication go with a request. Absent: none
   * is set, and fetch uses same-origin. A mode ('include', 'same-origin', 'omit') applies to every
   * request; a map gives one mode per namespace (the kit's name, agent, terminal, ...; api for the
   * account API and for a raw request on the transport) with '*' for the rest:
   * { agent: 'include', '*': 'omit' }. A call's own fetchCredentials overrides it. Only a browser
   * runtime acts on it: Node's fetch has no cookie jar. A request sent with 'include' is treated as
   * one that carries a credential: it follows no redirect to another place. Unlike the top-level
   * credentials of HoodyClient (a username and password), this is the fetch option.
   */
  fetchCredentials?: FetchCredentialsPolicy;
  /**
   * The fetch cache mode: how a request uses an HTTP cache ('no-store', 'reload', 'no-cache',
   * 'force-cache', 'default'). Named apart from cache, the SDK's own GET response cache. Absent:
   * none is set. A call's own fetchCache overrides it. Node's fetch acts on it too. A mode other
   * than 'default' makes fetch add Cache-Control and Pragma request headers.
   */
  fetchCache?: FetchCacheMode;
  /**
   * The most bytes a buffered response body may have. A successful body over it is refused with an ApiError of
   * code RESPONSE_TOO_LARGE as soon as a declared Content-Length shows it, or as soon as the bytes
   * read pass it, and reading stops (the rest is cancelled). Absent: no limit. A set value that is not a whole number above 0 throws a ValidationError. A call's own maxResponseBytes overrides it. Not applied to stream() (the caller reads
   * that body) or to an event stream (see maxStreamBytes).
   */
  maxResponseBytes?: number;
  /**
   * The most bytes an event stream (streamEvents and the generated stream methods) may read in all,
   * frames and separators included. Past it the stream ends with an ApiError of code
   * STREAM_TOO_LARGE. Absent: no budget. A set value that is not a whole number above 0 throws a ValidationError (each frame is still bounded
   * by maxStreamFrameBytes). A call's own maxStreamBytes overrides it.
   */
  maxStreamBytes?: number;
  /**
   * Receives the original of every error an event stream from this client
   * replaces with fixed text, when the call passes no
   * `onDiagnostic` of its own (the generated event-stream methods pass
   * none). Route it to a diagnostic sink, redacted; never to a user, a View
   * or a model. A sink that throws is ignored.
   */
  onStreamDiagnostic?: (error: unknown) => void;
  /**
   * Fallback refresh callback when onTokenExpired is not provided.
   * Return a fresh token to auto-retry once.
   */
  refreshToken?: () => Promise<string | undefined>;
  /**
   * Asked synchronously, right before a token returned by onTokenExpired or
   * refreshToken is installed and the request replayed. Return false to drop
   * it (the request then fails with the original 401): the owner of the
   * token can decide at the last moment that the recovery it came from is no
   * longer current (HoodyClient: logout, adoptSession or setToken happened
   * while the recovery was awaiting). Defaults to accepting every token.
   */
  acceptRefreshedToken?: (token: string) => boolean;
  /**
   * The session a call is made in, read once when the call starts. While it returns the same value
   * (Object.is) the call runs as before. Once it returns another one, no further attempt of the
   * call starts: a retry, a keyed in-progress poll, a step-up or kit-auth resend and a 401 replay
   * fail with the error they would have retried, the 401 is not refreshed, and a token a refresh
   * brings back for the old session is not installed. HoodyClient returns its session generation,
   * so a request made under one session (before setToken, adoptSession, setSessionToken, login or
   * logout) never runs with the token of the next one, which may belong to another account.
   * Absent: nothing is held back.
   */
  sessionMark?: () => unknown;
  /**
   * Enables one-time auth retry on 401 responses.
   */
  autoRetryAuth?: boolean;
  /**
   * A keyed request (one that sends the idempotency key its operation declares) that the server
   * answers 409 IDEMPOTENCY_REQUEST_IN_PROGRESS is asked again, with the same key and body, after
   * the answer's Retry-After, until the first request's answer comes back or the call's timeout
   * would pass. These repeats spend no retry, so `retries: 0` does not stop them. Default true;
   * `false` makes the 409 the answer. A request's own `keyedInProgressWait` overrides this.
   */
  keyedInProgressWait?: boolean;
  /**
   * Request body keys whose values never appear in an ApiError, at any depth: their values read
   * "[REDACTED]" in `error.request.body`, `error.request.query` and the query of
   * `error.url`. Matched ignoring case, on
   * top of the names the SDK always redacts (password, token, secret, ...). A request's own
   * `redactBodyKeys` adds to these.
   */
  redactBodyKeys?: string[];
  /**
   * Header names that carry a credential, beyond those the SDK recognises by name (Authorization,
   * Cookie, X-*-Token, ...). A request that sends one is treated as one that sends Authorization:
   * it never follows a redirect to another origin with the header, a request middleware that
   * moves it to another origin drops the header, and an ApiError shows the value as
   * "[REDACTED]". Use it for a secret in `headers` or one a middleware adds.
   */
  credentialHeaders?: string[];
  /**
   * Unique client instance identifier. Sent as X-Hoody-Client-ID header on every request.
   */
  clientId?: string;
  /**
   * Human-readable client name. Sent as X-Hoody-Client-Name header on every request.
   */
  clientName?: string;
  /**
   * What baseURL points at: 'account' (the default), the Hoody account API; 'kit', a kit or daemon
   * reached directly (HoodyClient passes its own target). Only an 'account' client names the SDK
   * version in X-Hoody-Client-Version: kit CORS allow-lists do not list it.
   */
  target?: 'account' | 'kit';
}

export interface IHttpClientTransportConfig {
  /**
   * Connection reuse. On by default; `false` sends `Connection: close` with
   * every request.
   */
  keepAlive?: boolean;
  /**
   * Node only. `true` sends every request through the runtime's built-in
   * fetch and whatever dispatcher the process has installed
   * (setGlobalDispatcher), never through the SDK's own connection pool. The
   * SDK already steps aside when it sees an application dispatcher; set this
   * when yours is one it cannot tell from Node's default (an Agent that
   * differs only by a custom `factory`, or a compose() wrapper, installed
   * before the SDK was imported). Ignored when `fetch` is given.
   */
  useGlobalDispatcher?: boolean;
}

export interface IForceIpv4CacheConfig {
  /**
   * Cache DNS lookups used by forceIpv4.
   */
  enabled?: boolean;
  /**
   * DNS cache TTL in milliseconds.
   */
  ttlMs?: number;
}

/** Client config keys an earlier release took, each with the key that replaced it (refused by the constructor). */
const RETIRED_CLIENT_CONFIG_KEYS: ReadonlyArray<readonly [string, string]> = [['forceIPv4', 'forceIpv4'], ['forceIPv4Cache', 'forceIpv4Cache']];

export interface IRequestData {
  query?: Record<string, unknown>;
  headers?: Record<string, string>;
  body?: unknown;
  /**
   * This GET's cache: `true` caches (client TTL), a number caches for that many
   * milliseconds, `false` bypasses. Absent → the client's `cache.enabled`.
   * A GET to a kit host is never cached, whatever this says.
   */
  cache?: boolean | number;
  /** Hand response middleware the exact response bytes as `rawBody`. */
  captureRawBody?: boolean;
  /**
   * A string body is a JSON value: it is JSON-encoded once when the request is
   * sent as JSON, and sent verbatim under any other Content-Type.
   */
  jsonStringBody?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
  /**
   * The least deadline this call gets: a deadline below it (the client's, or the operation's
   * x-request-timeout) is raised to it, and 0 (none) stays none. A generated method sets it 5 s
   * past the body's own deadline for the server (timeout_ms), only when the caller passes no
   * timeoutMs, so the client waits for the server's answer.
   */
  timeoutFloorMs?: number;
  retries?: number;
  retryDelayMs?: number;
  retryOnStatuses?: number[];
  middlewareContext?: Record<string, unknown>;
  authRetry?: boolean;
  /**
   * The body field that takes the one-time code of a two-factor step-up (otp_code), set by a
   * generated method whose spec declares both an OTP_REQUIRED answer and that body field. With
   * onStepUp on the client, a 400 OTP_REQUIRED is answered by one resend carrying the code.
   */
  stepUpField?: string;
  /**
   * The fetch credentials mode of this call (cookies and HTTP authentication): overrides the client's
   * fetchCredentials. A call that sends 'include' is treated as one that carries a credential (see
   * IHttpClientConfig.fetchCredentials).
   */
  fetchCredentials?: FetchCredentialsMode;
  /**
   * The fetch cache mode of this call: overrides the client's fetchCache. Not the cache option
   * above, which is the SDK's own GET response cache.
   */
  fetchCache?: FetchCacheMode;
  /**
   * The most bytes this call's buffered response body may have, over the client's maxResponseBytes.
   * A longer body is refused with an ApiError of code RESPONSE_TOO_LARGE (status 0, outcome
   * answered, never sent again), and reading stops. A whole number above 0.
   */
  maxResponseBytes?: number;
  /**
   * When true, skip ApiResponse envelope normalization and return the raw
   * parsed body directly.
   *
   * WARNING — TYPE LIE: the declared return type of every generated SDK
   * method is the ENVELOPED shape. When rawResponse is true, the runtime
   * return value is the UNWRAPPED body (object for responseType=json,
   * string for text, ArrayBuffer for arrayBuffer, Blob for blob). Callers
   * MUST cast to unknown (or the real raw shape) after the call — the
   * TypeScript declaration cannot discriminate on a runtime boolean.
   */
  rawResponse?: boolean;
  /**
   * Put the parsed body in `data` as it is: a body shaped like an envelope
   * (`{ statusCode, data }`) is not unwrapped. Set by generated methods that
   * return another party's body (curl.run's transparent response).
   */
  bodyAsData?: boolean;
  responseType?: 'auto' | 'json' | 'text' | 'arrayBuffer' | 'blob';
  /**
   * The operation declares only JSON answers: with `responseType` `auto`, an HTML page is
   * refused with code PARSE_ERROR instead of being handed out as the data. Set by generated methods.
   */
  answersJson?: boolean;
  /**
   * Put the answer's ETag header in `etag`, beside `data`; an answer without the header has no `etag`.
   * Set by the generated reads whose resource a later call can change with `ifMatch`.
   */
  answersEtag?: boolean;
  /**
   * Opaque tag a HoodyClient generated service attaches to its own request.
   * The transport hands it to the finalizers and to nothing else: request
   * middleware does not see it, so a middleware cannot copy it onto another
   * request. Code that replaces the client's request methods sees the
   * request data and so the tag; that is instrumenting the SDK's internals.
   * HoodyClient accepts a tag only from the client that issued it, and only
   * until the call it was issued for has settled (see _RouteDecision there).
   */
  routeTag?: object;
  /**
   * The idempotency-key header the operation declares (`Idempotency-Key` or
   * `X-Idempotency-Key`), set by the generated method. A request that sends a non-empty value
   * under it is retried as an idempotent method is, whatever its method: the server answers a
   * repeat with the same key from its record of the first one instead of doing the work again.
   * Every attempt sends the first attempt's key and body (see _keyedReplayOf). The client mints a
   * key only under idempotencyKeyHeader (a create); here a call that sends none keeps its
   * method's rule.
   */
  declaredIdempotencyKeyHeader?: string;
  /**
   * The body field that carries the caller's own idempotency key (the operation's
   * `x-idempotency-body-field`), set by the generated method. A request whose body has a
   * non-blank value there is retried as a request keyed by header is; no key is filled in.
   */
  idempotencyBodyField?: string;
  /**
   * The X-Expected-Length header the operation declares, set by the generated method. Each attempt
   * whose body is bytes or a Blob, and carries no header of that name, declares the body's length
   * under it, read after request middleware (see _withExpectedLength).
   */
  expectedLengthHeader?: string;
  /**
   * Any HTTP answer to this request is final, whatever its status. For a call whose handler is
   * arbitrary code (an exec script): a 500, 502 or 429 it returned cannot be told from a
   * platform failure, and sending the request again runs the code again. With this set,
   * `retries` covers only a request that never reached a server (the connection could not be
   * opened). A generated method sets it for an operation its spec marks x-non-idempotent; a
   * caller can set it on any call, never unset it on those.
   */
  responseIsFinal?: boolean;
  /**
   * Run none of the caller's middleware (request, response and error hooks) for this request, also any added while it
   * runs; the SDK's own kit authentication middleware still runs. For calls that carry a credential (a key or a
   * two-factor code): no hook of the application sees them.
   */
  skipCallerMiddlewares?: boolean;
  /**
   * Whether a keyed request answered 409 IDEMPOTENCY_REQUEST_IN_PROGRESS is asked again after
   * the answer's Retry-After (see IHttpClientConfig.keyedInProgressWait). Absent: the client's
   * setting, default true.
   */
  keyedInProgressWait?: boolean;
  /**
   * Body keys whose values never appear in an ApiError from this call, added to the client's
   * `redactBodyKeys`.
   */
  redactBodyKeys?: string[];
  /**
   * The query parameters that make this call one a repeat would apply again (the operation's
   * x-non-idempotent `when`, set by the generated method). When the URL an attempt goes out to
   * carries one of them, read after request middleware, the request is responseIsFinal from that
   * attempt on.
   */
  nonIdempotentQuery?: string[];
  /**
   * The header of the idempotency key its server honours (the generated method of a POST that
   * declares `Idempotency-Key` sets this). The request carries one key per call (see
   * withIdempotencyKey), and a repeat is answered with the first result, so a lost connection or
   * a status in retryOnStatuses is retried as for an idempotent method.
   */
  idempotencyKeyHeader?: string;
  /**
   * Read the JSON answer without rounding its integers. JSON.parse turns every
   * number into a double, so an integer past Number.MAX_SAFE_INTEGER (2^53 - 1)
   * comes back as a neighbouring value: 9007199254740993 reads as
   * 9007199254740992. With this set, such an integer comes back as a
   * `bigint`; every other number is a `number` as before. A `bigint` in a
   * JSON request body is sent as a plain integer, so the value can go back.
   * Generated methods of a service whose values are 64-bit integers (sqlite)
   * set it.
   */
  losslessIntegers?: boolean;
  /**
   * fetch redirect mode. 'error' refuses every redirect, same-origin ones
   * included (the request fails instead): HoodyClient sends credential-bearing
   * auth calls this way, so a redirect cannot replay their body to another
   * origin. The API does not redirect those routes. 'manual' gives a redirect
   * back as the answer (a web request sent by a computer: the redirect is the
   * page's). Absent: follow.
   * request(), stream() and streamEvents() all honour it.
   */
  redirect?: 'follow' | 'error' | 'manual';
}

interface ICacheEntry {
  data: unknown;
  timestamp: number;
}

interface IIpv4DnsCacheEntry {
  address: string;
  expiresAt: number;
}

interface IResolvedHttpClientTransportConfig {
  keepAlive: boolean;
}

interface IResolvedForceIpv4CacheConfig {
  enabled: boolean;
  ttlMs: number;
}

type NodeDnsLookup = (
  hostname: string,
  options: { family: 4 }
) => Promise<{ address: string }>;

/**
 * The SDK's own HTTP transport on Node.
 *
 * Node's built-in fetch runs on a process-wide undici dispatcher with fixed
 * defaults, and three of them fail SDK calls: a 300 s headers timeout that
 * cuts any longer timeoutMs short as an uncoded "fetch failed"; HTTP/2 on
 * Node 26, where 10 MiB of buffered request bodies in flight break the
 * session and every later call to that host; and no way to drop a broken
 * connection. So on Node the client sends through undici's own fetch on an
 * Agent it owns: HTTP/1.1 only, the headers and body timeouts taken from the
 * request's timeoutMs, and replaced when an HTTP/2 failure is seen.
 *
 * undici is imported on first use, through a specifier no bundler follows, so
 * nothing here reaches a browser bundle. The built-in fetch is used instead
 * (returns null) when:
 *   - the runtime is not Node, or is a Node below 22.19 (undici 8's floor);
 *   - the process's global dispatcher is not Node's default Agent: one the
 *     application installed (a proxy agent, a mock agent, --use-env-proxy)
 *     keeps carrying the SDK's requests;
 *   - undici cannot be imported.
 * A client constructed with its own `fetch` never uses it either.
 */
export interface NodeTransport {
  /**
   * Send one request. `timeoutMs` is the request's budget (0 = none): the
   * headers timeout follows it and the body idle timeout is never below it.
   * Left out, undici's defaults apply. `init.dispatcher` (an undici dispatcher
   * built from `undici` below, e.g. a ProxyAgent) replaces the SDK's Agent for
   * this request and gets the same timeouts. `onSent` is called after each piece of
   * the body the connection has taken.
   */
  fetch: (input: string | URL, init?: RequestInit, timeoutMs?: number, onSent?: () => void) => Promise<Response>;
  /** Stop using the pooled connections: the next request opens new ones. In-flight requests finish. */
  reset: () => void;
  /** The undici module this transport loaded, for building a dispatcher of the same version. */
  readonly undici: unknown;
}

interface _UndiciDispatcher {
  compose(interceptor: (dispatch: (opts: Record<string, unknown>, handler: unknown) => boolean) => (opts: Record<string, unknown>, handler: unknown) => boolean): _UndiciDispatcher;
  close(): Promise<void>;
}

interface _UndiciModule {
  fetch: (input: string | URL, init?: Record<string, unknown>) => Promise<Response>;
  Agent: new (options: Record<string, unknown>) => _UndiciDispatcher;
  FormData: new () => { append(name: string, value: unknown, filename?: string): void };
}

/** What the transport uses of a MessageChannel of node:worker_threads. */
interface _TurnChannel {
  port1: { postMessage(value: null): void; close(): void };
  port2: { once(event: 'message', run: () => void): unknown };
}

/** undici 8, the version the SDK depends on, needs Node 22.19. */
const _NODE_TRANSPORT_MIN_NODE: readonly [number, number] = [22, 19];
/** undici's own timers answer a little after the client's, so the client's timeout error is the one seen. */
const _NODE_TRANSPORT_TIMEOUT_GRACE_MS = 1000;
/** undici's default body idle timeout: a quiet stream keeps at least this long. */
const _NODE_TRANSPORT_MIN_BODY_TIMEOUT_MS = 300000;
/**
 * A test has replaced the timers, or there is no setImmediate. By the marks of the test tools (`clock`: Jest, Vitest and
 * Sinon; `_isMockFunction`: Jest's older kind), not by comparing: zone.js and tracing tools wrap setImmediate, and it runs.
 */
function _timersReplaced(): boolean {
  const now = (globalThis as unknown as { setImmediate?: unknown }).setImmediate;
  return typeof now !== 'function' || 'clock' in now || '_isMockFunction' in now;
}
/** The global fetch when this module loaded: a later replacement (a test double, an interceptor) is the caller's transport. */
const _FETCH_AT_LOAD: unknown = (globalThis as { fetch?: unknown }).fetch;

let _nodeTransport: Promise<NodeTransport | null> | undefined;
let _nodeTransportLoaded = false;

/**
 * The request as it is now, for a call that waits before it is sent: the caller may change its object or its headers
 * meanwhile. `dispatcher` and `body` are read by name, as they may come from a getter of a class, which a copy leaves out.
 */
function _ownInit(init: RequestInit | undefined): RequestInit & { dispatcher?: _UndiciDispatcher } {
  const given = init as (RequestInit & { dispatcher?: _UndiciDispatcher }) | undefined;
  const own = { ...(given ?? {}), dispatcher: given?.dispatcher, body: given?.body } as RequestInit & { dispatcher?: _UndiciDispatcher };
  const headers: unknown = own.headers;
  if (headers !== null && typeof headers === 'object') {
    own.headers = Symbol.iterator in headers
      ? Array.from(headers as Iterable<[string, string]>, (pair) => [...pair] as [string, string])
      : { ...(headers as Record<string, string>) };
  }
  return own;
}

/** A form of exactly the platform's own class. A class of the caller, or a form with a method of its own, may send more than a copy would hold. */
function _isPlainForm(body: unknown, kind: { prototype: object }): boolean {
  return typeof body === 'object' && body !== null && Object.getPrototypeOf(body) === kind.prototype && Object.getOwnPropertyNames(body).length === 0
    && !Object.prototype.hasOwnProperty.call(body, Symbol.iterator);
}

/** The same with a body of its own, where the caller may write over it: bytes and plain forms. A Blob does not change, a stream is read once. */
function _ownBody<T extends RequestInit>(init: T): T {
  const body: unknown = init.body;
  let own: unknown = body;
  if (body instanceof ArrayBuffer) own = new Uint8Array(new Uint8Array(body)).buffer;
  else if (ArrayBuffer.isView(body)) own = new Uint8Array(body.buffer as ArrayBuffer, body.byteOffset, body.byteLength).slice();
  else if (_isPlainForm(body, URLSearchParams)) own = new URLSearchParams(body as URLSearchParams);
  else if (typeof FormData !== 'undefined' && _isPlainForm(body, FormData)) {
    const form = new FormData();
    (body as unknown as { forEach(run: (value: string | Blob, name: string) => void): void }).forEach((value, name) => { form.append(name, value as Blob); });
    own = form;
  }
  return { ...init, body: own as RequestInit['body'] };
}

/** True on a Node that can load the SDK's transport (22.19 or later; not Bun, not Deno). */
export function nodeTransportSupported(): boolean {
  const runtime = globalThis as { process?: { versions?: Record<string, string | undefined> }; Deno?: unknown };
  const versions = runtime.process?.versions;
  if (!versions || typeof versions.node !== 'string' || versions.bun !== undefined || runtime.Deno !== undefined) return false;
  const parts = versions.node.split('.');
  const major = Number.parseInt(parts[0] ?? '', 10);
  const minor = Number.parseInt(parts[1] ?? '', 10);
  if (!Number.isFinite(major) || !Number.isFinite(minor)) return false;
  return major > _NODE_TRANSPORT_MIN_NODE[0] || (major === _NODE_TRANSPORT_MIN_NODE[0] && minor >= _NODE_TRANSPORT_MIN_NODE[1]);
}

const _GLOBAL_DISPATCHER_KEYS = [Symbol.for('undici.globalDispatcher.2'), Symbol.for('undici.globalDispatcher.1')] as const;

/** The slot the built-in fetch reads its dispatcher from, and what it holds. */
function _readGlobalDispatcher(key?: symbol): { key: symbol; dispatcher: unknown } | undefined {
  const slots = globalThis as unknown as Record<symbol, unknown>;
  for (const candidate of key !== undefined ? [key] : _GLOBAL_DISPATCHER_KEYS) {
    const dispatcher = slots[candidate];
    if (dispatcher !== undefined && dispatcher !== null) return { key: candidate, dispatcher };
  }
  return undefined;
}

/**
 * A plain undici Agent constructed with no options: what Node creates for
 * itself. Read off the instance (its class name and the options it kept), so
 * it cannot see an Agent whose only difference is a custom `factory`, or a
 * compose() wrapper around one.
 */
function _looksLikeUntouchedAgent(dispatcher: unknown): boolean {
  if (dispatcher === null || typeof dispatcher !== 'object') return false;
  if ((dispatcher as { constructor?: { name?: string } }).constructor?.name !== 'Agent') return false;
  const optionsKey = Object.getOwnPropertySymbols(dispatcher).find((symbol) => symbol.description === 'options');
  if (optionsKey === undefined) return false;
  const options = (dispatcher as Record<symbol, unknown>)[optionsKey];
  if (options === null || typeof options !== 'object') return false;
  // What a no-argument Agent keeps (Node 22.19 to 26): `{ connect: undefined, interceptors: undefined }`
  // or `{ maxOrigins: Infinity, connect: undefined }`. Any option that is set is the application's.
  return Object.entries(options as Record<string, unknown>).every(([name, value]) =>
    value === undefined || value === null || (name === 'maxOrigins' && value === Infinity));
}

/**
 * The dispatcher of the built-in fetch as this module found it. The SDK's own
 * transport stands in for the built-in fetch only while that dispatcher is
 * Node's default, so that an application's dispatcher (a private CA, a client
 * certificate, a proxy, interceptors) is never sent around.
 *
 * Node creates its dispatcher the first time a fetch class is touched. If the
 * slot was empty when this module loaded, the object that appears when it
 * touches one is Node's own (`ownedByNode`). If something was already there,
 * it is judged by its look (_looksLikeUntouchedAgent). Either way a later
 * replacement is a different object and is seen on the next request.
 *
 * With NODE_USE_ENV_PROXY and a proxy variable, Node's own dispatcher is an
 * EnvHttpProxyAgent: not a plain Agent, so the built-in fetch (and the proxy)
 * is used.
 *
 * The limit: a dispatcher that looks like an untouched Agent, installed before
 * this module loaded and after something had touched fetch, is taken for the
 * default. `transport: { useGlobalDispatcher: true }` (or an injected
 * `fetch`) is the way to say so.
 */
const _DISPATCHER_AT_LOAD: { key: symbol; dispatcher: unknown; isDefault: boolean } | undefined = (() => {
  if (!nodeTransportSupported()) return undefined;
  try {
    const emptyBefore = _readGlobalDispatcher() === undefined;
    void (globalThis as { Response?: unknown }).Response;
    const found = _readGlobalDispatcher();
    if (!found) return undefined;
    const plainAgent = (found.dispatcher as { constructor?: { name?: string } }).constructor?.name === 'Agent';
    return { ...found, isDefault: plainAgent && (emptyBefore || _looksLikeUntouchedAgent(found.dispatcher)) };
  } catch {
    return undefined;
  }
})();

/** The dispatcher the built-in fetch uses is still the default one this module found at load. */
function _globalDispatcherIsDefault(): boolean {
  if (_DISPATCHER_AT_LOAD === undefined || !_DISPATCHER_AT_LOAD.isDefault) return false;
  return _readGlobalDispatcher(_DISPATCHER_AT_LOAD.key)?.dispatcher === _DISPATCHER_AT_LOAD.dispatcher;
}

/** Whether a request sent now, by a client with no injected fetch, goes through the SDK's own transport. */
export function nodeTransportInUse(): boolean {
  return nodeTransportSupported() && _globalDispatcherIsDefault();
}

/** An HTTP/2 session or stream failure anywhere in the cause chain. */
function _isHttp2Failure(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 6 && current && typeof current === 'object'; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === 'string' && code.startsWith('ERR_HTTP2_')) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/** undici's own timeout, anywhere in the cause chain: which one. */
function _undiciTimeoutOf(error: unknown): 'headers' | 'body' | 'connect' | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 6 && current && typeof current === 'object'; depth++) {
    const code = (current as { code?: unknown }).code;
    if (code === 'UND_ERR_HEADERS_TIMEOUT') return 'headers';
    if (code === 'UND_ERR_BODY_TIMEOUT') return 'body';
    if (code === 'UND_ERR_CONNECT_TIMEOUT') return 'connect';
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

/** What the runtimes call a lost or refused connection: Node's system codes, undici's, and Bun's two own words. */
const _NETWORK_CODE = /^(?:E(?!RR_)[A-Z_]+|UND_ERR_[A-Z_]+|ConnectionRefused|FailedToOpenSocket)$/;

/**
 * Why the network failed, for an error that says it only in its cause: Node's fetch throws "fetch failed" (or
 * "terminated") and keeps the ECONNREFUSED, ENOTFOUND or ECONNRESET one or two causes down. Undefined for any other error.
 */
function _networkReasonOf(error: unknown): { code: string; message: string } | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 6 && current && typeof current === 'object'; depth++) {
    const { code, message, errors, cause } = current as { code?: unknown; message?: unknown; errors?: unknown; cause?: unknown };
    if (typeof code === 'string' && _NETWORK_CODE.test(code)) {
      // A host with several addresses fails as one AggregateError without a message of its own.
      const first = Array.isArray(errors) ? (errors[0] as { message?: unknown } | undefined)?.message : undefined;
      const said = [message, first].find((text): text is string => typeof text === 'string' && text !== '');
      return { code: code === 'ConnectionRefused' ? 'ECONNREFUSED' : code, message: said ?? code };
    }
    current = cause;
  }
  return undefined;
}

/** Methods shouldRetry() may send again after a lost connection. */
const _IDEMPOTENT_METHODS = ['GET', 'HEAD', 'OPTIONS', 'PUT', 'DELETE'];

/**
 * Methods that change nothing: the only ones shouldRetry() sends again after the server
 * answered with success and the client then failed (rule 2).
 */
const _READ_METHODS = ['GET', 'HEAD', 'OPTIONS'];

/**
 * A change the server answered with success (`answeredOk`: a 2xx status), that then failed in
 * the client (its body could not be read or parsed, a response middleware threw, whatever the
 * status of the error it threw): it is never sent again, by the retry rule or by an onError hook
 * that asks for a replay. The server did the work. An answer with an error status whose body
 * then failed to read is not one of these: the server said the change failed. GET, HEAD and
 * OPTIONS change nothing, and a `keyed` request (it sends the idempotency key its server
 * honours) is answered from the server's record of the first, so those may go again.
 */
function _answeredWriteIsFinal(method: string, answeredOk: boolean, keyed: boolean): boolean {
  return answeredOk && !keyed && !_READ_METHODS.includes(method.toUpperCase());
}

/**
 * True when the request body carries the caller's own idempotency key under `field` (the
 * operation's `x-idempotency-body-field`, IRequestData.idempotencyBodyField): a non-blank string
 * or a finite number on a plain JSON object. Its server answers a repeat with the first result, so
 * the call is retried as a call keyed by header is. No key is ever filled in for it. Same rule as
 * bodyCarriesIdempotencyKey in lib/http-wire.ts.
 */
function _bodyCarriesIdempotencyKey(body: unknown, field: string | undefined): boolean {
  if (typeof field !== 'string' || field.length === 0 || body === null || typeof body !== 'object') return false;
  const proto = Object.getPrototypeOf(body);
  if (proto !== Object.prototype && proto !== null) return false;
  const value = (body as Record<string, unknown>)[field];
  return (typeof value === 'string' && value.trim().length > 0) || (typeof value === 'number' && Number.isFinite(value));
}

/**
 * True when the request carries a non-empty value under the idempotency-key header its
 * operation declares (IRequestData.declaredIdempotencyKeyHeader). Header names are compared ignoring
 * case. A header the operation does not declare counts for nothing: the server would not
 * deduplicate on it.
 */
function _sendsIdempotencyKey(headers: Record<string, string> | undefined, declared: string | undefined): boolean {
  if (typeof declared !== 'string' || declared.length === 0 || !headers) return false;
  const wanted = declared.toLowerCase();
  return Object.entries(headers).some(([name, value]) => name.toLowerCase() === wanted && typeof value === 'string' && value.trim().length > 0);
}

/**
 * A keyed request whose key the server is still working on (its first request has not finished)
 * is answered 409 IDEMPOTENCY_REQUEST_IN_PROGRESS with a Retry-After. The client asks again with
 * the same key and body after that wait (_KEYED_IN_PROGRESS_DEFAULT_WAIT_MS when absent, at most
 * _KEYED_IN_PROGRESS_MAX_WAIT_MS), and the answer it gets is the first request's. These waits spend
 * no retry; they stop once the call's own deadline (its timeoutMs; _KEYED_IN_PROGRESS_MAX_TOTAL_MS
 * when it has none) would pass, and the 409 is then the call's answer. That deadline runs from the
 * first attempt: once the call has waited, each later attempt gets only what is left of it
 * (_keyedAttemptTimeoutMs), and no attempt or retry wait of any kind runs past it (_keyedDeadlinePassed). A request that must not go twice (responseIsFinal) never waits, and an
 * abort ends a wait at once (_sleepUnlessAborted). Same rule as lib/http-wire.ts.
 */
const _KEYED_IN_PROGRESS = 'IDEMPOTENCY_REQUEST_IN_PROGRESS';
const _KEYED_IN_PROGRESS_DEFAULT_WAIT_MS = 5_000;
const _KEYED_IN_PROGRESS_MAX_WAIT_MS = 30_000;
const _KEYED_IN_PROGRESS_MAX_TOTAL_MS = 420_000;

/** The deadline _keyedInProgressWaitMs measures against: the call's timeout, or the 7 min cap without one. */
function _keyedInProgressLimitMs(timeoutMs: number): number {
  return Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : _KEYED_IN_PROGRESS_MAX_TOTAL_MS;
}

/** How long to wait before asking again, or undefined: not that answer, or the deadline would pass. */
function _keyedInProgressWaitMs(
  error: { status?: number | undefined; code?: string | undefined },
  retryAfterMs: number | undefined,
  elapsedMs: number,
  deadlineMs: number,
): number | undefined {
  if (error.status !== 409 || error.code !== _KEYED_IN_PROGRESS) return undefined;
  const asked = typeof retryAfterMs === 'number' && Number.isFinite(retryAfterMs) && retryAfterMs >= 0 ? retryAfterMs : _KEYED_IN_PROGRESS_DEFAULT_WAIT_MS;
  const waitMs = Math.min(asked, _KEYED_IN_PROGRESS_MAX_WAIT_MS);
  return elapsedMs + waitMs <= _keyedInProgressLimitMs(deadlineMs) ? waitMs : undefined;
}

/** The timeout of an attempt: `timeoutMs`, or, once the call has waited, what is left until `deadlineAt`. */
function _keyedAttemptTimeoutMs(timeoutMs: number, deadlineAt: number | undefined, now: number): number {
  if (deadlineAt === undefined) return timeoutMs;
  const leftMs = Math.max(1, deadlineAt - now);
  return Number.isFinite(timeoutMs) && timeoutMs > 0 ? Math.min(timeoutMs, leftMs) : leftMs;
}

/** Whether a call whose deadline is fixed (it has waited on IN_PROGRESS) would be past it after `delayMs`. */
function _keyedDeadlinePassed(deadlineAt: number | undefined, now: number, delayMs = 0): boolean {
  return deadlineAt !== undefined && now + delayMs >= deadlineAt;
}

/** Wait `ms`, or less when `signal` aborts first (the next attempt then fails as an aborted request). */
function _sleepUnlessAborted(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => { clearTimeout(timer); signal?.removeEventListener('abort', done); resolve(); };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done, { once: true });
  });
}

/**
 * x-non-idempotent `when`: judged on the URL the attempt goes out to, after middleware. A request
 * that carries one of the names is final from that attempt on (_carriesQuery).
 */
function _finalWhenSent<T extends { responseIsFinal?: boolean; nonIdempotentQuery?: string[] }>(data: T, url: string): T {
  return data.responseIsFinal !== true && _carriesQuery(url, data.nonIdempotentQuery) ? { ...data, responseIsFinal: true } : data;
}

/**
 * The request one attempt sends, after middleware (which may itself have taken time) and the keyed
 * replay: `expectedLengthHeader` set to the length of `wire` (_withExpectedLength), and, once the
 * in-progress waits fixed the call's deadline, only what is left of it as the timeout. Past that
 * deadline nothing more is sent: `lastError` is thrown, inside the attempt's try.
 */
function _attemptRequest<T extends { headers: Record<string, string>; timeoutMs: number }>(
  request: T,
  wire: unknown,
  expectedLengthHeader: string | undefined,
  deadlineAt: number | undefined,
  lastError: ApiError | undefined,
): T {
  let out = request;
  if (expectedLengthHeader !== undefined) out = { ...out, headers: _withExpectedLength(out.headers, expectedLengthHeader, wire) };
  if (_keyedDeadlinePassed(deadlineAt, Date.now()) && lastError !== undefined) throw lastError;
  if (deadlineAt !== undefined) out = { ...out, timeoutMs: _keyedAttemptTimeoutMs(out.timeoutMs, deadlineAt, Date.now()) };
  return out;
}

/** A keyed request as attempt 1 dispatched it; see _keyedReplayOf. */
interface _IKeyedReplay {
  name: string;
  value: string;
  body: unknown;
  /** The multipart Content-Type, boundary included, of a form encoded once (_encodedFormOf). */
  contentType?: string;
}

/**
 * The request every attempt of a keyed request sends (IRequestData.declaredIdempotencyKeyHeader): the key
 * header as the first keyed attempt dispatched it, after request middleware, and the body as it
 * went on the wire. The server deduplicates on the key and compares the body: a retry under
 * another key runs the operation a second time, and another body under the same key is refused
 * (idempotency_key_reused). So a retry sends these two, whatever request middleware does on that
 * attempt. Same rule as keyedReplayOf in lib/http-wire.ts.
 *
 * The body is fixed here: bytes are copied (the caller may reuse its buffer), a Blob is
 * immutable, a string is itself, a FormData was encoded once by _encodedFormOf (its bytes and
 * contentType, the boundary in it, go out on every attempt), and a value the transport would
 * JSON-encode is encoded once with
 * the transport's own encoder, so every attempt carries the same text. Returns undefined when the
 * body cannot be sent twice byte for byte: a stream or an async iterable (read once), a FormData
 * not encoded first (fetch writes a new multipart boundary each time), or a value the encoder
 * refuses. Such a request is not retried. Also undefined when the request sends no key.
 *
 * The headers are the ones applyRequestMiddleware returned, folded by case (one spelling per
 * name, the last value set), so the key found here is the only key fetch sends.
 */
function _keyedReplayOf(
  headers: Record<string, string>,
  declared: string | undefined,
  wire: unknown,
  encode: (value: unknown) => string,
  contentType?: string,
): _IKeyedReplay | undefined {
  if (typeof declared !== 'string' || declared.length === 0) return undefined;
  const wanted = declared.toLowerCase();
  const name = Object.keys(headers).find((key) => key.toLowerCase() === wanted && typeof headers[key] === 'string' && headers[key]!.trim().length > 0);
  if (name === undefined) return undefined;
  const value = headers[name]!;
  const replay = (body: unknown): _IKeyedReplay => (contentType === undefined ? { name, value, body } : { name, value, body, contentType });
  if (wire === undefined || wire === null || typeof wire === 'string') return replay(wire);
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
 * The wire body of a request keyed in its body (_bodyCarriesIdempotencyKey), fixed as its first attempt
 * sent it, so every later attempt sends the same bytes and so the same key: the same fixing as
 * _keyedReplayOf, without a header. `keyed` is read from those bytes, not from the body object: an
 * object whose key does not reach the text (a `toJSON` that leaves it out, a non-enumerable key)
 * sends no key, and such a request is not retried. undefined for a body that cannot be sent twice
 * byte for byte; such a request is not retried either.
 */
function _pinnedWireOf(wire: unknown, encode: (value: unknown) => string, field: string | undefined): { body: unknown; keyed: boolean } | undefined {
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
      keyed = _bodyCarriesIdempotencyKey(JSON.parse(body), field);
    } catch {
      keyed = false;
    }
  }
  return { body, keyed };
}

/**
 * The headers of a later attempt of a keyed request: every spelling of the declared header is
 * removed and the first keyed attempt's name and value put back (_keyedReplayOf). A form
 * encoded once goes out under its own multipart Content-Type (every other spelling removed),
 * the boundary its bytes were written with.
 */
function _withKeyedReplayHeader(headers: Record<string, string>, declared: string, replay: _IKeyedReplay): Record<string, string> {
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
async function _encodedFormOf(wire: unknown): Promise<{ body: Blob; contentType: string } | undefined> {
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
 * The default retry policy, used when neither the request nor the client sets `retries`
 * (IHttpClientConfig.retries): 2 more attempts (none for responseIsFinal), a 2 s backoff base,
 * at most 10 s of waiting in all. Same values as lib/http-wire.ts.
 */
const _DEFAULT_RETRIES = 2;
const _DEFAULT_RETRY_DELAY_MS = 2000;
const _DEFAULT_RETRY_WAIT_CAP_MS = 10_000;

/**
 * A kit of a computer that has just come up answers 502 BACKEND_GATEWAY_ERROR (503 COMPUTER_STARTING
 * while its first start is still running) until it is
 * listening, about 10 s after the computer reports `running`. Under the default policy such a
 * failure may go again, at most _KIT_STARTING_MAX_DELAY_MS apart (a Retry-After is honoured as
 * sent), within the client's kitStartingWaitMs of waiting in all (_KIT_STARTING_WAIT_MS unless
 * set; 0 turns the wait off); shouldRetry() still decides which requests may go again. When the
 * wait runs out the request fails with KIT_NOT_READY, keeping the answer's status. Same values and rules as lib/http-wire.ts.
 */
const _KIT_STARTING_MAX_DELAY_MS = 5000;
const _KIT_STARTING_WAIT_MS = 20_000;
const _KIT_NOT_READY = 'KIT_NOT_READY';

/**
 * The code of a request a request middleware (or a finalizer) refused by throwing: status 0,
 * `outcome` `not_sent`, the thrown value as `cause`. It is final: the request is not sent again
 * and the middleware is not asked a second time. An ApiError the middleware throws is the answer
 * as it is (also final). Same value as lib/http-wire.ts.
 */
const _REQUEST_REFUSED = 'REQUEST_REFUSED';

/** The request contexts a request middleware (or finalizer) refused by throwing (applyRequestMiddleware marks, request() reads). */
const _requestRefusals = new WeakSet<object>();

/**
 * fetch options the client forwards when the caller asks for them (IHttpClientConfig.fetchCredentials,
 * fetchCache). Only these values are passed on; anything else is ignored, so a typo cannot reach
 * fetch (which throws a TypeError on an unknown mode). only-if-cached is left out: fetch accepts
 * it only for same-origin requests. Same values and rules as lib/http-wire.ts.
 */
export type FetchCredentialsMode = 'omit' | 'same-origin' | 'include';
export type FetchCacheMode = 'default' | 'no-store' | 'reload' | 'no-cache' | 'force-cache';
export type FetchCredentialsPolicy = FetchCredentialsMode | Readonly<Record<string, FetchCredentialsMode | undefined>>;
const _FETCH_CREDENTIALS_MODES: readonly string[] = ['omit', 'same-origin', 'include'];
const _FETCH_CACHE_MODES: readonly string[] = ['default', 'no-store', 'reload', 'no-cache', 'force-cache'];

/** The fetch options fetchExtrasFor adds to a request. */
interface IFetchExtras {
  credentials?: FetchCredentialsMode;
  cache?: FetchCacheMode;
  /** The time limit is the client's general one, not the call's own: it makes room for a large body (executeRequest). */
  generalLimit?: true;
}

/** The size of a body that may take long to send: its bytes from 1 MiB on, Infinity for a stream, else 0. */
function _largeBodyBytes(body: unknown): number {
  let bytes = 0;
  const size = (text: string): number => new TextEncoder().encode(text).byteLength;
  if (typeof body === 'string') bytes = size(body);
  else if (body instanceof URLSearchParams) bytes = String(body).length;
  else if (typeof Blob !== 'undefined' && body instanceof Blob) bytes = body.size;
  else if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) bytes = body.byteLength;
  else if (typeof FormData !== 'undefined' && body instanceof FormData) body.forEach((value) => { bytes += typeof value === 'string' ? size(value) : value.size; });
  else if (_isNonReplayableBody(body)) return Infinity;
  return bytes >= 1024 * 1024 ? bytes : 0;
}

/** The limit of a large body whose way cannot be watched: the client's plus its size at 32 KiB a second; 6 hours for a stream. */
function _blindLimitMs(timeoutMs: number, bytes: number): number {
  return bytes === Infinity ? Math.max(timeoutMs, 6 * 3_600_000) : Math.min(timeoutMs + Math.ceil(bytes / 32.768), 2 ** 31 - 1);
}

function _fetchCredentialsMode(value: unknown): FetchCredentialsMode | undefined {
  return typeof value === 'string' && _FETCH_CREDENTIALS_MODES.includes(value) ? value as FetchCredentialsMode : undefined;
}

function _fetchCacheMode(value: unknown): FetchCacheMode | undefined {
  return typeof value === 'string' && _FETCH_CACHE_MODES.includes(value) ? value as FetchCacheMode : undefined;
}

/**
 * The credentials a request goes out with. A call's own value wins; else the client's policy: a mode
 * applies to every request, a map applies its entry for the request's namespace (api for the
 * account API and for a request made on the transport directly), else its '*' entry.
 */
function _resolveFetchCredentials(own: unknown, policy: FetchCredentialsPolicy | undefined, namespace: unknown): FetchCredentialsMode | undefined {
  const call = _fetchCredentialsMode(own);
  if (call !== undefined) return call;
  if (policy === undefined || policy === null) return undefined;
  if (typeof policy === 'string') return _fetchCredentialsMode(policy);
  const name = typeof namespace === 'string' && namespace.length > 0 ? namespace : 'api';
  const table = policy as Readonly<Record<string, unknown>>;
  return _fetchCredentialsMode(Object.prototype.hasOwnProperty.call(table, name) ? table[name] : undefined)
    ?? _fetchCredentialsMode(Object.prototype.hasOwnProperty.call(table, '*') ? table['*'] : undefined);
}

/**
 * A byte limit: the first of values that is set (not undefined), which must be a whole number
 * above 0, else a ValidationError names the option. No set value gives undefined (no limit). A bad
 * value is an error, never a cap that quietly turns itself off.
 */
function _byteLimit(name: string, ...values: unknown[]): number | undefined {
  for (const value of values) {
    if (value === undefined) continue;
    if (typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value) && value > 0) return value;
    throw new ValidationError(name + ' must be a whole number of bytes above 0', name);
  }
  return undefined;
}

/**
 * The code of a response whose body outgrew the call's maxResponseBytes, and of an event stream
 * that outgrew maxStreamBytes. Status 0 with outcome answered: the server answered, the client
 * stopped reading. Neither is sent again (shouldRetry). Same values as lib/http-wire.ts.
 */
const _RESPONSE_TOO_LARGE = 'RESPONSE_TOO_LARGE';
const _STREAM_TOO_LARGE = 'STREAM_TOO_LARGE';

/**
 * The error readBufferedBody throws for a body over maxResponseBytes (toApiError makes it the
 * ApiError of code RESPONSE_TOO_LARGE). Fixed text and numbers only.
 */
function _responseTooLargeError(limit: number, read: number | undefined, declared?: number): Error {
  return Object.assign(
    new Error(
      declared !== undefined
        ? 'The response body declares ' + declared + ' bytes, over the limit of ' + limit + ' bytes (maxResponseBytes); none of it was read'
        : 'The response body is over the limit of ' + limit + ' bytes (maxResponseBytes); reading stopped after ' + read + ' bytes',
    ),
    { name: 'ResponseTooLargeError' },
  );
}

export function isKitStarting(error: { status: number; code?: string | undefined }): boolean {
  return (error.status === 502 && error.code === 'BACKEND_GATEWAY_ERROR') || (error.status === 503 && error.code === 'COMPUTER_STARTING');
}

/** The kitStartingWaitMs a client runs with: _KIT_STARTING_WAIT_MS when unset, else a whole number of milliseconds, 0 or more. */
export function resolveKitStartingWaitMs(value: unknown): number {
  if (value === undefined) return _KIT_STARTING_WAIT_MS;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError('kitStartingWaitMs must be a number of milliseconds, 0 or more (0 turns the wait off); got ' + String(value));
  }
  return Math.floor(value);
}

/** How many more attempts a kit still starting may take within waitMs: one per _KIT_STARTING_MAX_DELAY_MS, plus one. */
export function kitStartingRetries(waitMs: number): number {
  return waitMs > 0 ? Math.ceil(waitMs / _KIT_STARTING_MAX_DELAY_MS) + 1 : 0;
}

export function kitNotReadyMessage(waitedMs: number): string {
  return 'The kit did not answer within ' + Math.round(waitedMs / 1000) + ' s; it may still be starting, stopped or not installed.';
}

/** Failures of opening the connection: the request was never written, so no server ran it. */
const _CONNECT_FAILURE_CODES = ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'EHOSTDOWN', 'ENETUNREACH', 'ENETDOWN', 'UND_ERR_CONNECT_TIMEOUT'];

function _isConnectFailure(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const failure = error as { code?: unknown; syscall?: unknown };
  return (typeof failure.code === 'string' && _CONNECT_FAILURE_CODES.includes(failure.code)) || failure.syscall === 'connect';
}

/**
 * The request never reached a server: somewhere in the cause chain the connection failed to
 * open. Node reports a host with several addresses as one AggregateError; it counts when every
 * attempt in it failed that way.
 */
function _neverDispatched(error: unknown): boolean {
  let current: unknown = (error as { cause?: unknown } | null)?.cause;
  for (let depth = 0; depth < 6 && current && typeof current === 'object'; depth++) {
    // A failure on a redirect hop: the first hop was answered (sendConfined marks it).
    if ((current as { afterDispatch?: unknown }).afterDispatch === true) return false;
    if (_isConnectFailure(current)) return true;
    const attempts = (current as { errors?: unknown }).errors;
    if (Array.isArray(attempts) && attempts.length > 0 && attempts.every(_isConnectFailure)) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/**
 * The cause of an ETIMEDOUT that is this client's own deadline: the AbortError its timer raised,
 * or undici's headers timeout (the same wait, answered by the transport). Neither is retried, but
 * for the one repeat of a read whose connection was at fault (_KEPT_CONNECTION_DEAD).
 */
function _isDeadline(cause: unknown): boolean {
  if (cause instanceof Error && cause.name === 'AbortError') return true;
  if (typeof cause === 'object' && cause !== null && (cause as { code?: unknown }).code === 'ABORT_ERR') return true;
  return _undiciTimeoutOf(cause) === 'headers';
}

/**
 * The reason this client's deadline aborts a request with. fetch rejects with the signal's reason,
 * so toApiError can tell its own timeout from a caller abort that landed after the timer fired.
 */
const _DEADLINE_REASONS = new WeakSet<object>();
function _deadlineReason(message = 'The operation timed out'): Error {
  const reason = new DOMException(message, 'AbortError');
  _DEADLINE_REASONS.add(reason);
  return reason;
}
/** The reason of this client's deadline when that is what aborted `signal`. */
function _deadlineOf(signal: AbortSignal | null | undefined): object | undefined {
  const reason: unknown = signal?.aborted === true ? signal.reason : undefined;
  return typeof reason === 'object' && reason !== null && _DEADLINE_REASONS.has(reason) ? reason : undefined;
}
/**
 * The deadlines that passed without any answer while connections from earlier requests were kept
 * open. After a change of network (a laptop that slept, another Wi-Fi) such connections never
 * answer again and new ones work at once. The default transport stops using them, and request()
 * sends a read once more.
 */
const _KEPT_CONNECTION_DEAD = new WeakSet<object>();

/** The message of a request the caller's signal aborted, with the reason it gave (if any). */
function _callerAbortMessage(reason: unknown): string {
  const detail = typeof reason === 'string' ? reason
    : reason instanceof Error && reason.name !== 'AbortError' ? reason.message
    : '';
  return detail ? `Request aborted by the caller: ${detail}` : 'Request aborted by the caller';
}

const _TEXT_SUBTYPES: ReadonlySet<string> = new Set([
  'json', 'x-ndjson', 'ndjson', 'jsonl', 'x-jsonlines', 'json-seq', 'json5',
  'xml', 'javascript', 'x-javascript', 'ecmascript', 'yaml', 'x-yaml', 'yml', 'x-yml', 'csv',
  'x-www-form-urlencoded',
]);
const _TEXT_SUFFIXES = ['+json', '+xml', '+yaml'];

/**
 * True for a media type whose body is text: text/*, or one of the subtypes or
 * structured suffixes above. Matched on the exact subtype or suffix, never on
 * a substring: `openxmlformats` (.docx, .xlsx, .pptx) contains "xml" and is a
 * zip archive, which a substring test decoded as UTF-8 and corrupted. The same
 * rule as the CLI client (cli/http-client.ts isTextMediaType).
 */
export function isTextMediaType(contentType: string | null | undefined): boolean {
  const type = (contentType ?? '').split(';')[0]!.trim().toLowerCase();
  if (type.startsWith('text/')) return true;
  const slash = type.indexOf('/');
  if (slash === -1) return false;
  const subtype = type.slice(slash + 1);
  return _TEXT_SUBTYPES.has(subtype) || _TEXT_SUFFIXES.some((suffix) => subtype.endsWith(suffix));
}

const _BYTE_FAMILIES = ['application/', 'image/', 'audio/', 'video/', 'font/'];

/**
 * True for a media type whose body is bytes: any application/* type that is
 * not text (isTextMediaType), and image/*, audio/*, video/*, font/*. Bytes are
 * the default for application/*: an Office or other vendor file
 * (vnd.openxmlformats-*, vnd.ms-*, vnd.oasis.opendocument.*) served without
 * Content-Disposition: attachment is bytes, never decoded as UTF-8. text/*,
 * the text subtypes and a missing type are not bytes. The same rule as
 * lib/http-wire.ts isBinaryMediaType.
 */
export function isBinaryMediaType(contentType: string | null | undefined): boolean {
  if (isTextMediaType(contentType)) return false;
  const type = (contentType ?? '').split(';')[0]!.trim().toLowerCase();
  return _BYTE_FAMILIES.some((family) => type.startsWith(family) && type.length > family.length);
}

/**
 * For a call that declares only JSON answers (IRequestData.answersJson): throws
 * when the body is an HTML page, by its Content-Type, or by its first tag when
 * it has none. A SyntaxError, as JSON.parse throws: PARSE_ERROR. The same rule
 * and text as lib/http-wire.ts refuseHtmlPage.
 */
function _refuseHtmlPage(contentType: string | null | undefined, body: string): void {
  const type = (contentType ?? '').split(';')[0]!.trim().toLowerCase();
  const html = type === '' ? /^\s*<(?:!doctype\s+html|html)\b/i.test(body) : type === 'text/html' && body.trim() !== '';
  if (html) throw new SyntaxError('The answer is an HTML page instead of JSON: a proxy or the sign-in page of a network may have answered');
}

/** An integer literal JSON.parse cannot hold exactly needs at least 16 digits. */
const _LONG_DIGIT_RUN = /\d{16}/;

/**
 * JSON.parse, except that an integer literal outside the safe range becomes a
 * bigint instead of the nearest double. Fractions and exponents are numbers,
 * as in JSON.parse. A text with no 16-digit run goes straight to JSON.parse.
 *
 * The text is scanned once outside its strings; each unsafe integer is swapped
 * for a tagged string that the reviver turns into the bigint. The tag carries
 * a per-call random part, so a string of the document cannot be mistaken for
 * one.
 */
export function parseJsonLossless(text: string): unknown {
  if (!_LONG_DIGIT_RUN.test(text)) return JSON.parse(text);
  const tag = '\u0000int:' + Math.random().toString(36).slice(2) + ':';
  let out = '';
  let copied = 0;
  let swapped = false;
  const length = text.length;
  for (let i = 0; i < length;) {
    const ch = text.charCodeAt(i);
    if (ch === 0x22) {
      // A string: skip to its closing quote, minding escapes.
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
        // A fraction or an exponent: a double, as JSON.parse reads it.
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
 * JSON.stringify, except that a bigint is written as a plain integer literal
 * instead of throwing. Only reached when the value holds a bigint.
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

function _stringifyBody(body: unknown): string {
  try {
    return JSON.stringify(body);
  } catch (error) {
    // JSON.stringify refuses a bigint with a TypeError; anything else (a cycle) is the caller's.
    if (error instanceof TypeError && /bigint/i.test(error.message)) return stringifyJsonLossless(body);
    throw error;
  }
}

/**
 * For an HTML document, a one-line message: the status line plus the page's
 * <title> (or its first heading). undefined for anything that is not HTML.
 */
function _htmlErrorTitle(body: string, statusLine: string): string | undefined {
  const head = body.slice(0, 512).trimStart().toLowerCase();
  if (!head.startsWith('<!doctype html') && !head.startsWith('<html')) return undefined;
  const found = /<title[^>]*>([^<]*)<\/title>/i.exec(body) ?? /<h1[^>]*>([^<]*)<\/h1>/i.exec(body);
  const title = found ? found[1]!.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
  if (title.length === 0) return statusLine;
  return statusLine.endsWith(': ') || statusLine.endsWith(':') ? statusLine.trimEnd() + ' ' + title : statusLine + ' (' + title + ')';
}

/** Statuses whose Response takes no body. */
const _NULL_BODY_STATUSES = [101, 103, 204, 205, 304];

/**
 * undici's Response as the runtime's own class, so `instanceof Response` and
 * middleware written against the global keep working. The body is passed on
 * unread.
 */
function _asRuntimeResponse(response: Response): Response {
  const RuntimeResponse = (globalThis as { Response?: typeof Response }).Response;
  // (Checked through unknown: to the type checker both are Response, and a plain instanceof
  // would leave nothing to wrap.)
  if (typeof RuntimeResponse !== 'function' || (response as unknown) instanceof RuntimeResponse) return response;
  let wrapped: Response;
  try {
    // A status the constructor refuses (below 200) throws: that response is passed on as it is.
    wrapped = new RuntimeResponse(_NULL_BODY_STATUSES.includes(response.status) ? null : response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers as unknown as HeadersInit,
    });
  } catch {
    return response;
  }
  Object.defineProperty(wrapped, 'url', { value: response.url });
  Object.defineProperty(wrapped, 'redirected', { value: response.redirected });
  Object.defineProperty(wrapped, 'type', { value: response.type });
  return wrapped;
}

/**
 * After the undici import: undo what the import itself installed, and nothing else.
 *
 * undici 8 installs a default only when its own slot (`.2`) is empty: a fresh no-option Agent
 * there, and a Dispatcher1Wrapper of it in the legacy slot (`.1`), which is where the built-in
 * fetch of Node 22 to 24 reads its dispatcher. The legacy slot is put back only when that is what
 * it holds. Anything else in it was set by the application while the import was pending (or by an
 * earlier undici load), and is left. The limit: an application dispatcher set in the legacy slot
 * BEFORE undici evaluated is overwritten by undici itself, and what is put back is the one seen
 * before the import.
 */
function _restoreDispatcherSlots(before: ReadonlyArray<readonly [symbol, unknown]>, loaded: Record<string, unknown>): void {
  const slots = globalThis as unknown as Record<symbol, unknown>;
  const [ownKey, legacyKey] = _GLOBAL_DISPATCHER_KEYS;
  const ownBefore = before.find(([key]) => key === ownKey)?.[1];
  const legacyBefore = before.find(([key]) => key === legacyKey)?.[1];
  if (ownBefore !== undefined || legacyBefore === undefined) return;
  const undiciModule = (typeof loaded.Agent === 'function' ? loaded : loaded.default) as Record<string, unknown> | undefined;
  const Agent = undiciModule?.Agent;
  const Wrapper = undiciModule?.Dispatcher1Wrapper;
  if (typeof Agent !== 'function' || typeof Wrapper !== 'function') return;
  const installed = slots[ownKey];
  if (!(installed instanceof Agent) || !_looksLikeUntouchedAgent(installed)) return;
  const legacy = slots[legacyKey];
  if (legacy !== legacyBefore && legacy instanceof Wrapper) {
    try { slots[legacyKey] = legacyBefore; } catch { /* not writable: left as undici set it */ }
  }
}

async function _createNodeTransport(): Promise<NodeTransport | null> {
  if (!nodeTransportSupported() || !_globalDispatcherIsDefault()) return null;

  // Importing undici 8 on a Node that bundles an older one re-points the
  // built-in fetch's dispatcher slot at undici 8's default Agent (HTTP/2 on).
  // The built-in fetch belongs to the rest of the process: put its dispatcher back.
  const slots = globalThis as unknown as Record<symbol, unknown>;
  const before = _GLOBAL_DISPATCHER_KEYS.map((key) => [key, slots[key]] as const);
  const specifier = 'undici';
  const loaded = await import(specifier) as { default?: unknown } & Record<string, unknown>;
  _restoreDispatcherSlots(before, loaded);
  const candidate = (typeof loaded.fetch === 'function' ? loaded : loaded.default) as Partial<_UndiciModule> | undefined;
  if (!candidate || typeof candidate.fetch !== 'function' || typeof candidate.Agent !== 'function' || typeof candidate.FormData !== 'function') {
    return null;
  }
  const undici = candidate as _UndiciModule;

  // HTTP/1.1 only. The timeouts are set per request (below); 0 here means a
  // request sent with no budget has none.
  const newPool = (): { agent: _UndiciDispatcher; answered: boolean } => ({ agent: new undici.Agent({ allowH2: false }), answered: false });
  let pool = newPool();
  // One turn of the event loop. Not setImmediate: a test that replaces the timers would hold the call up, and a test
  // environment may not have it. Where Node's own modules cannot be had, no wait: the call may open a connection.
  const Channel = (globalThis as unknown as { process?: { getBuiltinModule?(id: string): { MessageChannel?: new () => _TurnChannel } | undefined } })
    .process?.getBuiltinModule?.('node:worker_threads')?.MessageChannel;
  const nextTurn = (): Promise<void> => new Promise((resolve) => {
    if (typeof Channel !== 'function') { resolve(); return; }
    const { port1, port2 } = new Channel();
    port2.once('message', () => { port1.close(); resolve(); });
    port1.postMessage(null);
  });

  const withTimeouts = (dispatcher: _UndiciDispatcher, timeoutMs: number | undefined): _UndiciDispatcher => {
    if (timeoutMs === undefined) return dispatcher;
    const budget = Number.isFinite(timeoutMs) && timeoutMs > 0;
    const headersTimeout = budget ? timeoutMs + _NODE_TRANSPORT_TIMEOUT_GRACE_MS : 0;
    const bodyTimeout = budget ? Math.max(timeoutMs + _NODE_TRANSPORT_TIMEOUT_GRACE_MS, _NODE_TRANSPORT_MIN_BODY_TIMEOUT_MS) : 0;
    return dispatcher.compose((dispatch) => (opts, handler) => dispatch({ ...opts, headersTimeout, bodyTimeout }, handler));
  };

  // undici's fetch reads only its own FormData: the runtime's would go out as
  // the text "[object FormData]".
  const toUndiciBody = (body: unknown): unknown => {
    if (typeof FormData === 'undefined' || !(body instanceof FormData) || body instanceof undici.FormData) return body;
    const form = new undici.FormData();
    for (const [name, value] of (body as unknown as { entries(): IterableIterator<[string, string | { name?: string }]> }).entries()) {
      if (typeof value === 'string') form.append(name, value);
      else form.append(name, value, typeof value.name === 'string' ? value.name : undefined);
    }
    return form;
  };

  // undici's fetch keeps a second copy of all it sends of a Blob (it tees a body it could send again), so a
  // large file from openAsBlob() would fill the memory. As a stream with its length it is let go piece by
  // piece. Only where undici follows no redirect itself: it does not send a stream twice, the client's
  // retries and redirects hand over the Blob again.
  const streamLargeBlob = (options: Record<string, unknown>): void => {
    const body = options.body;
    if (typeof Blob === 'undefined' || !(body instanceof Blob) || body.size < 1024 * 1024 || options.redirect !== 'manual') return;
    const headers = new Headers(options.headers as HeadersInit | undefined);
    headers.set('Content-Length', String(body.size));
    if (body.type !== '' && !headers.has('Content-Type')) headers.set('Content-Type', body.type);
    Object.assign(options, { headers, body: body.stream(), duplex: 'half' });
  };

  // The body in pieces of 64 KiB, each told after the connection took it (the next one is asked for then).
  const telling = (dispatcher: _UndiciDispatcher, onSent: () => void): _UndiciDispatcher =>
    dispatcher.compose((dispatch) => (opts, handler) => {
      const body = (opts as { body?: unknown }).body as AsyncIterable<Uint8Array> | null | undefined;
      if (body === null || body === undefined || typeof body[Symbol.asyncIterator] !== 'function') return dispatch(opts, handler);
      const pieces = async function* (): AsyncGenerator<Uint8Array> {
        for await (const chunk of body) {
          for (let at = 0; at < chunk.byteLength; at += 65536) {
            yield chunk.subarray(at, at + 65536);
            onSent();
          }
        }
      };
      return dispatch({ ...opts, body: pieces() }, handler);
    });

  const reset = (): void => {
    const stale = pool.agent;
    pool = newPool();
    void stale.close().catch(() => undefined);
  };

  return {
    undici,
    reset,
    fetch: async (input, init, timeoutMs, onSent) => {
      const own = _ownInit(init);
      const options: Record<string, unknown> = { ...own };
      const address = String(input);
      // undici frees a connection one turn of the event loop after the end of its answer. A call made
      // right after another one would not wait for that and open a connection of its own. Only a call without
      // a body or with text waits: bytes and forms can be written over by the caller meanwhile, and undici
      // copies them when it gets them.
      const fixed = own.body === undefined || own.body === null || typeof own.body === 'string';
      if (fixed && own.dispatcher === undefined && pool.answered && !_timersReplaced()) await nextTurn();
      // Ended before anything was sent: that says nothing about the connections.
      const unsent = own?.signal?.aborted === true;
      // undici sends over a kept connection only after a setImmediate: with a replaced one the call would hang.
      // Asked after the wait: a test may have replaced it meanwhile.
      const alone = _timersReplaced();
      const used = alone ? { agent: new undici.Agent({ allowH2: false, pipelining: 0 }), answered: false } : pool;
      const hadKept = used.answered;
      const dispatcher = withTimeouts(own?.dispatcher ?? used.agent, timeoutMs);
      options.dispatcher = onSent ? telling(dispatcher, onSent) : dispatcher;
      if (own?.body !== undefined && own.body !== null) options.body = toUndiciBody(own.body);
      streamLargeBlob(options);
      try {
        const response = _asRuntimeResponse(await undici.fetch(address, options));
        if (own?.dispatcher === undefined) used.answered = true;
        return response;
      } catch (error) {
        if (own?.dispatcher === undefined && !unsent) {
          // The deadline passed without any answer: the kept connections may all be dead (see _KEPT_CONNECTION_DEAD).
          const unanswered = _deadlineOf(own?.signal);
          if (unanswered !== undefined) {
            if (used === pool) reset();
            if (hadKept) _KEPT_CONNECTION_DEAD.add(unanswered);
          } else if (_isHttp2Failure(error)) {
            // A broken HTTP/2 session is reused for every later request to its
            // host: stop using the pool that holds it.
            reset();
          }
        }
        throw error;
      }
    },
  };
}

/**
 * The SDK's Node transport, created once per process; null where the built-in
 * fetch is used instead (see NodeTransport).
 */
export function loadNodeTransport(): Promise<NodeTransport | null> {
  if (_nodeTransport === undefined) {
    _nodeTransport = _createNodeTransport().catch(() => null);
    void _nodeTransport.then(() => { _nodeTransportLoaded = true; });
  }
  return _nodeTransport;
}

/** `onSent` as NodeTransport.fetch calls it; called with true once when this send cannot tell what was sent. */
type _BudgetedFetch = (input: string | URL | Request, init: RequestInit | undefined, timeoutMs: number | undefined, onSent?: (blind?: boolean) => void) => Promise<Response>;

/** The default transports that take a request's timeoutMs, by the fetch function the client holds. */
const _BUDGETED_FETCH = new WeakMap<HoodyFetch, _BudgetedFetch>();

/**
 * The default transport on Node: the SDK's own (NodeTransport) once it has
 * loaded, the built-in fetch where it cannot be used.
 */
function _nodeDefaultFetch(builtin: HoodyFetch): HoodyFetch {
  const send: _BudgetedFetch = async (input, init, timeoutMs, onSent) => {
    const blind = (): Promise<Response> => {
      onSent?.(true);
      return builtin(input, init);
    };
    // undici's fetch does not read the runtime's Request class.
    if (typeof input !== 'string' && !(input instanceof URL)) return blind();
    // Asked on every request: an application that installs its own dispatcher
    // later is sent through it from then on.
    if (!_globalDispatcherIsDefault()) return blind();
    // The first calls of a process wait until undici is loaded: what the caller may write over is copied before.
    if (!_nodeTransportLoaded) {
      init = _ownBody(_ownInit(init));
      input = String(input);
    }
    const transport = await loadNodeTransport();
    return transport ? transport.fetch(input, init, timeoutMs, onSent) : blind();
  };
  const defaultFetch: HoodyFetch = (input, init) => send(input, init, undefined);
  _BUDGETED_FETCH.set(defaultFetch, send);
  return defaultFetch;
}

/** How long Bun keeps a connection nobody uses. */
const _BUN_KEPT_CONNECTION_MS = 5 * 60_000;
/** Per host, on Bun: whether a connection may be kept, and until when requests open their own (_bunDefaultFetch). */
const _BUN_HOSTS = new Map<string, { answered: boolean; newUntil: number }>();

/**
 * Size and time of the local file behind a Blob of Bun (Bun.file(), openAsBlob()); undefined for any
 * other body, for a file of Bun's S3 client (asking costs a request) and once the signal aborts.
 */
async function _bunFileState(body: unknown, signal: AbortSignal | null | undefined): Promise<string | undefined> {
  if (!(body instanceof Blob) || 'presign' in body || signal?.aborted) return undefined;
  const blob = body as { stat?: () => Promise<{ size: number; mtimeMs: number; isFile(): boolean } | undefined> };
  return new Promise((resolve) => {
    const none = (): void => resolve(undefined);
    signal?.addEventListener('abort', none, { once: true });
    void (async () => {
      const file = await blob.stat?.();
      return file?.isFile() ? file.size + ' ' + file.mtimeMs : undefined;
    })().then(resolve, none).finally(() => signal?.removeEventListener('abort', none));
  });
}

/**
 * Bun sends a local file that grows or is rewritten meanwhile without an error, old and new bytes
 * mixed. Node refuses it, so this does too, once the server has accepted it: by size and time, all
 * there is to see. shouldRetry does not send it again: which form of the file is meant, the caller knows.
 */
function _bunRefusesChangedFile(send: HoodyFetch): HoodyFetch {
  return async (input, init) => {
    const before = await _bunFileState(init?.body, init?.signal);
    init?.signal?.throwIfAborted();
    const response = await send(input, init);
    const after = before !== undefined && response.ok ? await _bunFileState(init?.body, init?.signal) : undefined;
    init?.signal?.throwIfAborted();
    if (after === undefined || after === before) return response;
    void response.body?.cancel().catch(() => undefined);
    throw Object.assign(new TypeError('The file changed while it was being uploaded'), { code: 'FILE_CHANGED' });
  };
}

/**
 * The default transport on Bun: the built-in fetch. Its kept connections cannot be dropped, only
 * passed by: once a deadline has passed without any answer (see _KEPT_CONNECTION_DEAD), requests to
 * the hosts used before open a connection of their own (what fetch's `keepalive` off means on Bun)
 * until Bun has closed the unused ones.
 */
function _bunDefaultFetch(builtin: HoodyFetch): HoodyFetch {
  return async (input, init) => {
    let origin: string;
    try { origin = new URL(input instanceof Request ? input.url : String(input)).origin; } catch { return builtin(input, init); }
    const host = _BUN_HOSTS.get(origin) ?? { answered: false, newUntil: 0 };
    _BUN_HOSTS.set(origin, host);
    const own = Date.now() < host.newUntil;
    const hadKept = !own && host.answered;
    try {
      const response = await builtin(input, own ? { ...init, keepalive: false } : init);
      if (!own) host.answered = true;
      return response;
    } catch (error) {
      const unanswered = _deadlineOf(init?.signal);
      if (unanswered !== undefined && !own) {
        host.answered = false;
        host.newUntil = Date.now() + _BUN_KEPT_CONNECTION_MS;
        if (hadKept) {
          _KEPT_CONNECTION_DEAD.add(unanswered);
          // Each kit has a host of its own, and a change of network takes the connections to all of them.
          for (const other of _BUN_HOSTS.values()) {
            if (other.answered) { other.answered = false; other.newUntil = host.newUntil; }
          }
        }
      }
      throw error;
    }
  };
}

/**
 * Resolve the default transport once, at construction time.
 *
 * Bound to `globalThis` because an unbound reference to `globalThis.fetch`
 * throws "Illegal invocation" in browsers when called as a bare function.
 * When the runtime has no `fetch` at all we do NOT silently no-op: the
 * returned transport throws on first use with an actionable message, so a
 * missing transport surfaces at the request, not as an undefined call.
 */
function resolveDefaultFetch(useGlobalDispatcher = false): HoodyFetch {
  const globalFetch = (globalThis as { fetch?: HoodyFetch }).fetch;
  if (typeof globalFetch === 'function') {
    const builtin = globalFetch.bind(globalThis) as HoodyFetch;
    if (useGlobalDispatcher) return builtin;
    // On Node the SDK sends through its own transport (NodeTransport), unless
    // the global fetch was replaced after this module loaded: that replacement
    // is the transport the caller chose.
    if (globalFetch !== _FETCH_AT_LOAD) return builtin;
    if (nodeTransportSupported()) return _nodeDefaultFetch(builtin);
    const versions = (globalThis as { process?: { versions?: Record<string, string | undefined> } }).process?.versions;
    return versions?.bun !== undefined ? _bunRefusesChangedFile(_bunDefaultFetch(builtin)) : builtin;
  }
  return () => {
    // FETCH_UNAVAILABLE: the same answer on every attempt, so shouldRetry treats it as final.
    throw Object.assign(new Error(
      'No fetch implementation available in this runtime. Pass one explicitly: new HttpClient({ fetch: myFetch }).'
    ), { code: 'FETCH_UNAVAILABLE' });
  };
}

type RequiredHttpClientConfig = Required<Omit<IHttpClientConfig, 'middlewares' | 'finalizers' | 'transport' | 'forceIpv4Cache' | 'onKitAuthExpired' | 'onStepUp' | 'onStreamDiagnostic' | 'retries' | 'retryDelayMs' | 'fetchCredentials' | 'fetchCache' | 'maxResponseBytes' | 'maxStreamBytes'>> & {
  /** What `timeout` was filled in with; absent when the caller chose it. A derived client copies only a chosen one. */
  defaultTimeout?: number;
  /** Absent: the default policy (IHttpClientConfig.retries). */
  retries?: number;
  retryDelayMs?: number;
  onStepUp?: (error: ApiError) => string | null | undefined | Promise<string | null | undefined>;
  fetchCredentials?: FetchCredentialsPolicy;
  fetchCache?: FetchCacheMode;
  maxResponseBytes?: number;
  maxStreamBytes?: number;
  onStreamDiagnostic?: (error: unknown) => void;
  middlewares: IHttpClientMiddleware[];
  transport: IResolvedHttpClientTransportConfig;
  forceIpv4Cache: IResolvedForceIpv4CacheConfig;
  onKitAuthExpired?: (namespace: string, error: ApiError) => Promise<unknown>;
};

/**
 * Stable 32-bit FNV-1a over a string, returned as hex. Used only to partition
 * the GET cache by caller identity — NOT a security primitive. Collisions are
 * not observable since we also key by method + URL.
 */
function hashIdentity(token: string): string {
  if (!token) return '0';
  let hash = 0x811c9dc5;
  for (let i = 0; i < token.length; i++) {
    hash ^= token.charCodeAt(i);
    hash = (hash + ((hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24))) >>> 0;
  }
  return hash.toString(16);
}

// Extract values of auth-like headers so they contribute to the GET cache
// partition key. Without this, only config.token is keyed, so a caller
// supplying Authorization via config.headers / data.headers could receive
// a cached response baked under a different identity.
function hashAuthHeaders(
  configHeaders: Record<string, string> | undefined,
  requestHeaders: Record<string, string> | undefined,
  credentialHeaders: readonly string[] | undefined,
): string {
  // Headers the caller declared as credentials count whatever their name.
  const declared = new Set((credentialHeaders ?? []).map((n) => n.toLowerCase()));
  const merged: Record<string, string> = {};
  for (const src of [configHeaders, requestHeaders]) {
    if (!src) continue;
    for (const [k, v] of Object.entries(src)) merged[k.toLowerCase()] = v;
  }
  // Every credential-bearing header contributes to the cache partition: the one
  // secret-header rule (_SECRET_HEADER_RE, lib/redact.ts SECRET_HEADER_RE), not a list of its own.
  const parts: string[] = [];
  for (const k of Object.keys(merged).sort()) {
    if (_SECRET_HEADER_RE.test(k) || declared.has(k)) parts.push(k + '=' + merged[k]);
  }
  return parts.length ? parts.join('\n') : '';
}

/**
 * Detect one-shot request bodies (ReadableStream, async iterable) that
 * cannot be replayed safely on retry. Matches the same check in the
 * browser http-client.
 */
function _isNonReplayableBody(body: unknown): boolean {
  if (body === undefined || body === null) return false;
  const g: any = globalThis as any;
  if (typeof g.ReadableStream !== 'undefined' && body instanceof g.ReadableStream) return true;
  if (typeof (body as { [Symbol.asyncIterator]?: unknown })[Symbol.asyncIterator] === 'function') return true;
  return false;
}

/**
 * The header that names the SDK version on control-plane requests (see buildHeaders), and the version it
 * names: the package.json version of the run that generated this file (the same value as generated/version.ts,
 * which the browser client reads). A literal here, not an import, so this file stays self-contained.
 */
const _CLIENT_VERSION_HEADER = 'X-Hoody-Client-Version';
const SDK_VERSION = "1.0.13";

/**
 * Tells the agent from which of its chats this program was started, as the hoody command does (fromChatHeader in
 * cli/http-client.ts): the chat's id, `none` outside every chat, nothing when an agent's shell has no id. Only where
 * there is an environment to read: a page in a browser never sends it (the agent's CORS list doesn't name it).
 * A hint for the agent, never a credential.
 */
function _fromChatHeader(): Record<string, string> {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined>; versions?: { node?: string } } }).process;
  if (!proc?.versions?.node || !proc.env) return {};
  const chat = (proc.env.HOODY_SESSION_ID ?? '').trim();
  if (/^[\w.-]{1,128}$/.test(chat)) return { 'X-Hoody-From-Chat': chat };
  return chat === '' && !proc.env.HOODY_AGENT_MODE ? { 'X-Hoody-From-Chat': 'none' } : {};
}

/**
 * Redaction helpers — keep in sync with lib/redact.ts.
 * Inlined here because generated/http-client.ts is self-contained.
 * The header rule is lib/redact.ts SECRET_HEADER_RE itself, written out by the generator.
 */
const _SECRET_HEADER_RE = /^(x-hoody-(?:computer|container)-claim|authorization|cookie|proxy-authorization|x-(?:.*-)?tokens?|x-(?:.*-)?keys?|x-(?:.*-)?secrets?|x-(?:.*-)?credential(?:s)?|x-.*-lease|x-auth(?:-.*)?|api[-_]?key|apikey|bearer|access[-_]?token|refresh[-_]?token|id[-_]?token|session[-_]?token|bearer[-_]?token|secret[-_]?key|client[-_]?secret|private[-_]?key|proxy[-_]?authorization|set[-_]?cookie)$/i;
/**
 * Headers that carry a credential, for the credential-scope check in
 * applyRequestMiddleware(): the redaction set plus the kit computer claim under
 * both of its header spellings (X-Hoody-Computer-Claim and X-Hoody-Container-Claim).
 * The browser client defines the same predicate over lib/redact.ts.
 */
function _isCredentialHeader(name: string): boolean {
  const lower = name.toLowerCase();
  return _SECRET_HEADER_RE.test(name) || lower === 'x-hoody-computer-claim' || lower === 'x-hoody-container-claim';
}

/**
 * The body sendConfined sends on every hop of a redirect chain. A value executeRequest would
 * encode as JSON becomes that text once, so every hop that keeps the body carries the same text
 * (a toJSON() or a getter runs once). Any other body (text, bytes, a Blob, a form, a stream)
 * is returned as given and handed to fetch as before. Same rule as the browser client's
 * _bodyForHops.
 */
function _bodyForHops(body: unknown): unknown {
  if (body === undefined || body === null || typeof body === 'string' || body instanceof Blob
    || body instanceof FormData || body instanceof URLSearchParams || body instanceof ArrayBuffer || body instanceof Uint8Array
    || (typeof ReadableStream !== 'undefined' && body instanceof ReadableStream)) {
    return body;
  }
  return _stringifyBody(body);
}

/**
 * One query value as wire text.
 *
 * A plain object or an array item that is an object is sent as JSON, never as
 * String(value), which would put "[object Object]" on the wire (hoody-browser's
 * restart({ viewport }) answers that with 400 "Invalid viewport format").
 * The generated methods serialise a parameter the spec declares as deepObject
 * or form-exploded before it gets here; this is the floor for everything else.
 */
function _queryString(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object' && value !== null) return JSON.stringify(value);
  return String(value);
}

/**
 * The machine code of an error body: an explicit string code wins, then the
 * computers edge's errorCode (BACKEND_GATEWAY_ERROR), then a code-shaped error
 * field (the API puts its code there: TOKEN_CEILING_EXCEEDED,
 * SIGNING_NOT_CONFIGURED), then a nested error object's code, then the one word
 * of data.error (a waiting device sign-in: authorization_pending). Prose in error
 * ("Bad Request", "key not found") is never promoted to a code.
 */
function _apiErrorCode(record: Record<string, unknown>): string | undefined {
  if (typeof record.code === 'string' && record.code.length > 0) return record.code;
  if (typeof record.errorCode === 'string' && record.errorCode.length > 0) return record.errorCode;
  const error = record.error;
  if (typeof error === 'string' && /^[A-Z][A-Z0-9_]{1,63}$/.test(error)) return error;
  if (error !== null && typeof error === 'object' && !Array.isArray(error)) {
    const nested = (error as Record<string, unknown>).code;
    if (typeof nested === 'string' && nested.length > 0) return nested;
  }
  const word = _dataErrorText(record);
  return word !== undefined && error === undefined && /^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/.test(word) ? word : undefined;
}

/** The text of an error body that carries it in data.error only: {"statusCode":400,"data":{"error":"slow_down"}}. */
function _dataErrorText(record: Record<string, unknown>): string | undefined {
  const text = (record.data as { error?: unknown } | null | undefined)?.error;
  return typeof text === 'string' && text.length > 0 ? text : undefined;
}

/**
 * Response headers as a plain record, lower-cased names: what a HEAD request
 * returns as its data, since a HEAD answer is its headers.
 */
function _headerRecord(headers: Headers): Record<string, string> {
  const record: Record<string, string> = {};
  headers.forEach((value, name) => {
    record[name.toLowerCase()] = value;
  });
  return record;
}

/**
 * The error code a response carries in its X-Hoody-Error-Code header, when it is
 * code-shaped. A HEAD answer has no body, so this is the only place its code can be.
 */
function _headerErrorCode(headers: Headers): string | undefined {
  const value = headers.get('x-hoody-error-code');
  const code = value === null ? '' : value.trim();
  return /^[A-Z][A-Z0-9_]{1,63}$/.test(code) ? code : undefined;
}

/**
 * One entry per header name, compared case-insensitively: the first spelling is
 * kept and the value set last wins. The same object comes back when nothing folds.
 */
function _foldHeaderCase(headers: Record<string, string>): Record<string, string> {
  const spelling = new Map<string, string>();
  const out: Record<string, string> = {};
  let folded = false;
  for (const [name, value] of Object.entries(headers)) {
    const lower = name.toLowerCase();
    const first = spelling.get(lower);
    if (first === undefined) {
      spelling.set(lower, name);
      out[name] = value;
    } else {
      out[first] = value;
      folded = true;
    }
  }
  return folded ? out : headers;
}

function _withFoldedHeaders<T extends { headers: Record<string, string> }>(context: T): T {
  const headers = context.headers ? _foldHeaderCase(context.headers) : context.headers;
  return headers === context.headers ? context : { ...context, headers };
}

/** True when path is an absolute http(s) URL, the scheme in any case. */
function _isFullUrl(path: string): boolean {
  return /^https?:[/][/]/i.test(path);
}

/**
 * The base this runtime's fetch resolves a relative URL against: the
 * document's base URL in a page, the location in a worker (its origin, when
 * that is all it carries), none elsewhere (Node's fetch refuses a relative
 * URL). Only an http(s) base counts.
 */
function _transportBase(): string | undefined {
  const g = globalThis as { document?: { baseURI?: unknown }; location?: { href?: unknown; origin?: unknown } };
  const candidates = [g.document ? g.document.baseURI : undefined, g.location ? g.location.href : undefined, g.location ? g.location.origin : undefined];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && /^https?:/i.test(candidate)) return candidate;
  }
  return undefined;
}

/**
 * True when url is relative and stays on the origin of whatever base it is
 * resolved against: resolved against two unrelated bases, one per scheme, it
 * keeps each base's host. An absolute URL, a scheme-relative one, and every
 * spelling the URL parser turns into one (a backslash for a slash, a tab or
 * newline inside it, a scheme with no slashes) takes a host of its own.
 */
function _isOriginRelative(url: string): boolean {
  try {
    return new URL(url, 'https://a.invalid/').host === 'a.invalid'
      && new URL(url, 'http://b.invalid/').host === 'b.invalid';
  } catch {
    return false;
  }
}

/**
 * The credential names a request recorded in its middlewareContext: header
 * names (_credentialHeaders) and query parameter names
 * (_credentialQueryParams), copied.
 */
function _credentialNamesOf(middlewareContext: unknown): { headers: string[]; params: string[] } {
  return {
    headers: _credentialHeadersOf(middlewareContext),
    params: _credentialQueryParamsOf(middlewareContext),
  };
}

/**
 * next, with every credential name recorded before a middleware step still
 * recorded after it. A step that returns a new middlewareContext without the
 * names does not make the credential ordinary: it is still confined, and
 * still redacted from an ApiError.
 */
function _carryCredentialNames<T extends { middlewareContext?: Record<string, unknown> }>(
  before: { headers: string[]; params: string[] },
  next: T
): T {
  const headers = _credentialHeadersOf(next.middlewareContext);
  const params = _credentialQueryParamsOf(next.middlewareContext);
  const lostHeaders = before.headers.filter((name) => !headers.includes(name));
  const lostParams = before.params.filter((name) => !params.includes(name));
  if (lostHeaders.length === 0 && lostParams.length === 0) return next;
  const middlewareContext: Record<string, unknown> = { ...(next.middlewareContext ?? {}) };
  if (lostHeaders.length > 0) middlewareContext._credentialHeaders = [...headers, ...lostHeaders];
  if (lostParams.length > 0) middlewareContext._credentialQueryParams = [...params, ...lostParams];
  return { ...next, middlewareContext };
}

/**
 * Remove every spelling of Content-Type. Header names are case-insensitive, so
 * a delete of "Content-Type" alone would leave a configured or per-request
 * "content-type" to go out on a request with no body.
 */
function _deleteContentType(headers: Record<string, string>): void {
  for (const name of Object.keys(headers)) {
    if (name.toLowerCase() === 'content-type') {
      delete headers[name];
    }
  }
}

/**
 * Remove every spelling of Content-Type that still holds the default
 * application/json. A raw byte body is not JSON, but a type the caller chose
 * for it is kept.
 */
function _deleteDefaultJsonContentType(headers: Record<string, string>): void {
  for (const name of Object.keys(headers)) {
    if (name.toLowerCase() === 'content-type' && headers[name] === 'application/json') {
      delete headers[name];
    }
  }
}

/**
 * The headers as fetch takes them when one names a folder (X-Hoody-Cwd, X-Hoody-Config-Dir). The server reads UTF-8
 * there, while fetch sends each character as one byte and refuses one above 255: the path goes as its UTF-8 bytes, one
 * character per byte. A value that already is such bytes stays, for a caller that encoded it before this client did.
 */
function _folderHeadersAsBytes(headers: Record<string, string>): Record<string, string> {
  let out = headers;
  for (const [name, value] of Object.entries(headers)) {
    const lower = name.toLowerCase();
    if ((lower !== 'x-hoody-cwd' && lower !== 'x-hoody-config-dir') || typeof value !== 'string') continue;
    const codes = Array.from(value, (c) => c.codePointAt(0) ?? 0);
    if (codes.every((c) => c < 128)) continue;
    if (codes.every((c) => c < 256)) {
      try {
        new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(codes));
        continue;
      } catch { /* a letter such as U+00DC, not yet encoded */ }
    }
    out = { ...out, [name]: Array.from(new TextEncoder().encode(value), (b) => String.fromCharCode(b)).join('') };
  }
  return out;
}

/**
 * Refuses a body that JSON would write as {} or as the inside of a stream object, so the server
 * would act on something the caller did not send: a stream that is no ReadableStream (Node's
 * createReadStream, an async generator), a Map, a Set, a class instance without fields or a
 * toJSON(), a function. Same rule as the browser client's.
 */
function _refuseUnsendableBody(body: unknown): void {
  if (typeof body === 'function' || typeof body === 'symbol') {
    throw new ValidationError('The request body is a ' + typeof body + ', which cannot be sent.', 'body');
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body) || ArrayBuffer.isView(body)
    || body instanceof Blob || body instanceof FormData || body instanceof URLSearchParams || body instanceof ArrayBuffer
    || (typeof ReadableStream !== 'undefined' && body instanceof ReadableStream)
    || typeof (body as { toJSON?: unknown }).toJSON === 'function') return;
  if (typeof (body as { [Symbol.asyncIterator]?: unknown })[Symbol.asyncIterator] === 'function') {
    throw new ValidationError('The request body is a stream of another kind than ReadableStream. Convert it first, in Node with Readable.toWeb(stream) or ReadableStream.from(iterable).', 'body');
  }
  const proto: unknown = Object.getPrototypeOf(body);
  // A plain object, of this realm or another one, may be empty.
  if (proto === null || Object.getPrototypeOf(proto) === null || Object.keys(body).length > 0) return;
  const name = (body as { constructor?: { name?: unknown } }).constructor?.name;
  throw new ValidationError('The request body is a ' + (typeof name === 'string' && name !== '' ? name : 'class instance')
    + ' that has no fields to send as JSON. Pass a plain object, text, bytes, a Blob, a FormData or a ReadableStream.', 'body');
}

/**
 * The body as it goes on the wire. A string the generated method marked as a
 * JSON value is JSON-encoded here, exactly once, and only when the
 * Content-Type actually being sent (after request middleware) is JSON. A
 * string sent as text (evalPost's text/plain script) or raw goes verbatim:
 * quoting it changed the program. Any view of bytes (a DataView, a Float32Array) goes out as
 * its bytes; JSON would write it as {"0":1,...}.
 */
function _wireBody(body: unknown, headers: Record<string, string>, jsonString: boolean | undefined): unknown {
  _refuseUnsendableBody(body);
  if (ArrayBuffer.isView(body) && !(body instanceof Uint8Array)) return new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
  if (jsonString !== true || typeof body !== 'string') return body;
  const name = Object.keys(headers).find((key) => key.toLowerCase() === 'content-type');
  return name !== undefined && isJsonContentType(String(headers[name])) ? JSON.stringify(body) : body;
}

/**
 * The headers with the body's length declared under name (the operation's
 * X-Expected-Length), read from the bytes that actually go out. Only a body
 * of bytes or a Blob has a known length here; a stream, a form or text adds
 * nothing and goes out as before. A header of that name already set, in any
 * case, is left as it is: the caller, the client's config or a middleware
 * chose it. hoody-files refuses a body that is not this long, so an upload
 * cut off on the way (some HTTP/2 clients end the body normally when aborted)
 * leaves the file as it was instead of replacing it with the part that came.
 */
function _withExpectedLength(headers: Record<string, string>, name: string | undefined, body: unknown): Record<string, string> {
  if (name === undefined) return headers;
  const lower = name.toLowerCase();
  if (Object.keys(headers).some((key) => key.toLowerCase() === lower)) return headers;
  const length = body instanceof Uint8Array || body instanceof ArrayBuffer ? body.byteLength
    : typeof Blob !== 'undefined' && body instanceof Blob ? body.size
    : undefined;
  return length === undefined ? headers : { ...headers, [name]: String(length) };
}

/**
 * Whether the URL a request goes out to carries any of `names` as a query parameter, with any
 * value (`?append` with none included): the x-non-idempotent `when` test, read after request
 * middleware, which may add or drop one. An unreadable URL counts as carrying them.
 */
function _carriesQuery(url: string, names: readonly string[] | undefined): boolean {
  if (names === undefined || names.length === 0) return false;
  let params: URLSearchParams;
  try {
    params = new URL(url, 'http://relative.invalid').searchParams;
  } catch {
    return true;
  }
  return names.some((name) => params.has(name));
}

/**
 * Whether a Content-Type names JSON: application/json or a structured-syntax
 * +json type (application/problem+json, application/manifest+json), parameters
 * and case aside. application/json-seq, application/jsonx, text/json and two
 * types folded into one header are not JSON: such a body is read as text.
 */
export function isJsonContentType(contentType: string | null | undefined): boolean {
  if (!contentType) return false;
  const type = contentType.split(';')[0]!.trim().toLowerCase();
  return type === 'application/json' || /^application[/][a-z0-9_.+-]+[+]json$/.test(type);
}

// Extended credential key set; keep in sync with lib/redact.ts.
const _SECRET_FIELD_RE = /^((?:computer|container)[-_]?claim(?:[-_]?signed[-_]?data)?|token|hdy[-_]?token|api[-_]?key|apikey|password|passwd|pwd|secret|auth|access[-_]?token|refresh[-_]?token|id[-_]?token|bearer[-_]?token|session[-_]?token|temp[-_]?token|kit[-_]?token|otp|device[-_]?code|code[-_]?verifier|code[-_]?challenge|authorization|cookie|private[-_]?key|client[-_]?secret|secret[-_]?access[-_]?key|aws[-_]?secret|ssh[-_]?pass(?:word)?|socks5[-_]?pass(?:word)?|proxy[-_]?pass(?:word)?|db[-_]?pass(?:word)?|kit[-_]?pass(?:word)?|local[-_]?pass(?:word)?|auth[-_]?pass(?:word)?|cur[-_]?pass(?:word)?|credential|credentials|key|jwt)$/i;
// (Keep in sync with lib/redact.ts isSecretFieldName.) _SECRET_FIELD_RE is a list of whole names, so it knows only the names someone
// wrote down. The specs name credentials in many more ways (current_password,
// key_file_pass, client_credentials, sse_customer_key, confirm_token, …), all
// built the same way: qualifiers, then the noun that says what the value is.
// _isSecretFieldName reads the noun.
const _SECRET_NOUNS: readonly string[] = ['password', 'passwd', 'pwd', 'pass', 'passphrase', 'secret', 'secrets', 'token', 'credential', 'credentials', 'cookie', 'cookies', 'jwt'];
// A leading verb makes the field a switch about the secret, not the secret (has_password, persist_credentials).
const _FLAG_PREFIXES: readonly string[] = ['has', 'is', 'ask', 'persist', 'require', 'requires', 'cors', 'use', 'allow', 'remember'];
// "..._token" that is a paging cursor.
const _CURSOR_QUALIFIERS: readonly string[] = ['page', 'next', 'prev', 'previous', 'continuation', 'pagination', 'cursor'];
// "..._key" that is not key material.
const _PLAIN_KEY_QUALIFIERS: readonly string[] = ['public', 'idempotency', 'cache', 'logical', 'action', 'sort', 'partition', 'primary', 'foreign', 'host'];
// "..._code" that is a one-time credential (a bare `code` is an error code; see _isOauthCodeContext).
const _SECRET_CODE_QUALIFIERS: readonly string[] = ['otp', 'totp', 'mfa', 'auth', 'authorization', 'device', 'verification', 'recovery', 'backup'];
// "..._seed" that is key material (private_key_seed, privateKeySeedBase64); a bare or random seed is not.
const _KEY_SEED_QUALIFIERS: readonly string[] = ['private', 'key'];
// A trailing encoding says how the value is written, not what it is (sse_customer_key_base64, key_pem).
const _ENCODING_SUFFIXES: readonly string[] = ['base64', 'b64', 'b64url', 'hex', 'pem'];
// Keys that sit beside an OAuth authorization `code`.
const _OAUTH_CODE_SIBLINGS: readonly string[] = ['state', 'redirect_uri', 'redirecturi', 'code_verifier', 'codeverifier', 'grant_type', 'granttype', 'client_id', 'clientid'];

/** snake_case, kebab-case and camelCase names as lower-case words. */
function _nameWords(name: string): string[] {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 0);
}

/**
 * True for a body field or query parameter name that carries a credential:
 * a name in _SECRET_FIELD_RE, or one whose last word is a secret noun
 * (`current_password`, `key_file_pass`, `client_credentials`, `confirm_token`,
 * `sse_customer_key`, `otp_code`, `approver_lease`, `private_key_seed`). Names that only mention a
 * secret are not (`has_password`, `token_url`, `max_tokens`, `public_key`,
 * `idempotency_key`, `next_page_token`).
 */
function _isSecretFieldName(name: string): boolean {
  if (typeof name !== 'string' || name.length === 0) return false;
  if (_SECRET_FIELD_RE.test(name)) return true;
  const words = _nameWords(name);
  while (words.length > 1 && _ENCODING_SUFFIXES.includes(words[words.length - 1]!)) words.pop();
  if (words.length < 2) return words.length === 1 && (words[0] === 'key' || _SECRET_NOUNS.includes(words[0]!));
  if (_FLAG_PREFIXES.includes(words[0]!)) return false;
  const noun = words[words.length - 1]!;
  const qualifiers = words.slice(0, -1);
  if (noun === 'token') return !qualifiers.some((word) => _CURSOR_QUALIFIERS.includes(word));
  if (_SECRET_NOUNS.includes(noun)) return true;
  if (noun === 'key') return !qualifiers.some((word) => _PLAIN_KEY_QUALIFIERS.includes(word));
  if (noun === 'code') return qualifiers.some((word) => _SECRET_CODE_QUALIFIERS.includes(word));
  if (noun === 'lease') return qualifiers.includes('approver');
  if (noun === 'seed') return qualifiers.some((word) => _KEY_SEED_QUALIFIERS.includes(word));
  return false;
}

/** In a URL a signature is the credential too (a presigned link: X-Amz-Signature, sig). */
function _isSecretUrlParam(name: string): boolean {
  if (_isSecretFieldName(name)) return true;
  const words = _nameWords(name);
  const noun = words[words.length - 1];
  return noun === 'signature' || noun === 'sig';
}

/**
 * A bare `code` is an error code almost everywhere, and masking it hid every
 * server error code that was printed through the redactor. It is a credential
 * only as an OAuth authorization code, which travels with `state`,
 * `redirect_uri`, `code_verifier`, `grant_type` or `client_id`.
 */
function _isOauthCodeContext(keys: readonly string[]): boolean {
  return keys.some((key) => _OAUTH_CODE_SIBLINGS.includes(key.toLowerCase()));
}

/**
 * A string that is one absolute URL carrying userinfo or a secret parameter is redacted as a URL.
 * So is a relative one (it starts with `/` or `?`, has no whitespace and carries a query): its
 * query gets _redactUrl's relative rule, the OAuth-context `code` included.
 */
function _scrubUrlValue(text: string, extra: readonly string[] | undefined): string {
  if (/^[/?]\S*$/.test(text) && text.includes('?')) return _redactUrl(text, extra);
  if (!/^[a-z][a-z0-9+.-]*:\/\/\S+$/i.test(text)) return text;
  if (text.length > 8192) return _scrubLongUrl(text);
  try {
    const u = new URL(text);
    const keys = Array.from(u.searchParams.keys());
    const oauth = _isOauthCodeContext(keys);
    const secret = u.username !== '' || u.password !== ''
      || keys.some((key) => _isSecretUrlParam(key) || _isExtraName(key, extra) || (oauth && key.toLowerCase() === 'code'));
    return secret ? _redactUrl(text, extra) : text;
  } catch {
    return text;
  }
}

// URL autologin token value-shape; keep in sync with lib/redact.ts HDY_TOKEN_VALUE_RE.
// Scrubs an hdy_ token wherever it appears (path segment, non-secret param, or a
// secret param the field-name pass missed) so a launch token is never logged whole.
const _HDY_TOKEN_VALUE_RE = /hdy_[A-Za-z0-9_-]{20,}/g;
// Bot URL key secret (`hbk_` + 43 alphanumerics); group 1 is the 12-character prefix,
// which stays. Keep in sync with lib/redact.ts BOT_KEY_VALUE_RE.
const _BOT_KEY_VALUE_RE = /(hbk_[A-Za-z0-9]{8})[A-Za-z0-9]{35}/g;
/** Both value shapes, hdy_ tokens and Bot keys (12-character prefix kept). */
function _scrubValueShapes(text: string): string {
  return text.replace(_HDY_TOKEN_VALUE_RE, _REDACT_PLACEHOLDER).replace(_BOT_KEY_VALUE_RE, '$1' + _REDACT_PLACEHOLDER);
}
/**
 * The one console sink of this client. Every diagnostic is formatted to text here and
 * scrubbed by value shape (hdy_ tokens, Bot keys) before it is written, so text a server,
 * middleware or callback chose never reaches the console whole. Objects are serialised
 * first, so their property names are scrubbed with their values.
 */
function _diag(...parts: unknown[]): void {
  const text = parts.map((p) => {
    if (typeof p === 'string') return p;
    if (p instanceof Error) return p.message;
    try { return JSON.stringify(p) ?? String(p); } catch { return String(p); }
  }).join(' ');
  console.error(_scrubValueShapes(text));
}
const _REDACT_PLACEHOLDER = '[REDACTED]';
const _REDACT_MAX_DEPTH = 6;

/**
 * extraNames: header names recorded as carrying a credential (kitAuth under an
 * operator-chosen header name, lib/redact.ts redactHeaders), matched case-insensitively.
 */
function _redactHeaders(headers: Record<string, string>, extraNames?: readonly string[]): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers).map(([k, v]) =>
      _SECRET_HEADER_RE.test(k) || _isExtraName(k, extraNames) ? [k, _REDACT_PLACEHOLDER] : [k, v],
    ),
  );
}

/** The credential query parameter names a request recorded (lib/redact.ts credentialQueryParamsOf). */
function _credentialQueryParamsOf(middlewareContext: unknown): string[] {
  const v = (middlewareContext as Record<string, unknown> | null | undefined)?.['_credentialQueryParams'];
  return Array.isArray(v) ? v.filter((n): n is string => typeof n === 'string' && n.length > 0) : [];
}

/** The credential header names a request recorded (lib/redact.ts credentialHeadersOf). */
function _credentialHeadersOf(middlewareContext: unknown): string[] {
  const v = (middlewareContext as Record<string, unknown> | null | undefined)?.['_credentialHeaders'];
  return Array.isArray(v) ? v.filter((n): n is string => typeof n === 'string' && n.length > 0) : [];
}

/** A request body the step-up resend can add a field to: a plain object, not a form, a stream or an array. */
function _isPlainBody(body: unknown): body is Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return false;
  const proto = Object.getPrototypeOf(body);
  return proto === Object.prototype || proto === null;
}

/** A non-empty string. */
function _hasText(value: unknown): boolean {
  return typeof value === 'string' && value.length > 0;
}

/** A caller's list of names (redactBodyKeys, credentialHeaders): its non-empty strings, copied. */
function _nameList(names: readonly unknown[] | undefined): string[] {
  return Array.isArray(names) ? names.filter((n): n is string => typeof n === 'string' && n.length > 0) : [];
}

/**
 * middlewareContext with the client's credentialHeaders recorded under _credentialHeaders, beside
 * the names already there, so confinement and redaction treat them as kitAuth's own headers.
 * Unchanged (the same object, or undefined) when the client names none.
 */
function _withCredentialHeaders(
  middlewareContext: Record<string, unknown> | undefined,
  names: readonly string[]
): Record<string, unknown> | undefined {
  if (names.length === 0) return middlewareContext;
  const recorded = _credentialHeadersOf(middlewareContext);
  const missing = names.filter((name) => !recorded.some((r) => r.toLowerCase() === name.toLowerCase()));
  if (missing.length === 0) return middlewareContext;
  return { ...(middlewareContext ?? {}), _credentialHeaders: [...recorded, ...missing] };
}

/**
 * The attempt facts of an ApiError (retryAfterMs, outcome, attempts), for an error that
 * re-wraps it (KIT_NOT_READY, a renewed kit auth, an event stream's fixed text).
 */
function _attemptFactsOf(error: ApiError): { retryAfterMs?: number; outcome?: ApiErrorOutcome; attempts?: number } {
  return {
    ...(typeof error.retryAfterMs === 'number' ? { retryAfterMs: error.retryAfterMs } : {}),
    ...(error.outcome !== undefined ? { outcome: error.outcome } : {}),
    ...(typeof error.attempts === 'number' ? { attempts: error.attempts } : {}),
  };
}

/**
 * The ApiErrors this client makes inside an attempt (a refused redirect). toApiError adds the
 * attempt facts and the call's redaction names to these; an ApiError a middleware threw passes
 * through untouched.
 */
const _SDK_MADE_ERRORS = new WeakSet<object>();

/** What toApiError and buildApiErrorFromResponse know about the attempt that failed. */
interface _IAttemptFacts {
  /** The server answered this attempt; the failure came after (see shouldRetry's answered). */
  answered?: boolean;
  /**
   * The outcome of the call's last earlier attempt that may have reached a server: an attempt
   * that never went out after it does not make the call `not_sent` (ApiError.outcome).
   */
  mayHaveRun?: 'answered' | 'unknown' | undefined;
  /** The attempt was handed to fetch with a live signal. */
  dispatched?: boolean;
  /** How many times the call has sent the request (ApiError.attempts). */
  attempts?: number;
  /** Body keys to redact beyond the default names (redactBodyKeys). */
  bodyKeys?: readonly string[];
}

/** Case-insensitive membership in the extra secret names (lib/redact.ts isExtraName). */
function _isExtraName(name: string, extra: readonly string[] | undefined): boolean {
  if (!extra || extra.length === 0) return false;
  const lower = _wellFormed(name).toLowerCase();
  return extra.some((n) => typeof n === 'string' && _wellFormed(n).toLowerCase() === lower);
}

/**
 * Lone surrogates → U+FFFD, as a URL serialiser writes them, so a configured
 * name compares equal to the key URLSearchParams decodes back (lib/redact.ts wellFormed).
 */
function _wellFormed(s: string): string {
  const f = (s as { toWellFormed?: () => string }).toWellFormed;
  return typeof f === 'function' ? f.call(s) : s;
}

function _escapeRegExp(s: string): string {
  return s.replace(/[.*+?^(){}$|[\]\\]/g, '\\$&');
}

/**
 * Scrub name=value pairs for the given names anywhere in a string (lib/redact.ts
 * scrubNamedParams): raw, percent-encoded and form-encoded (a+b) spellings, matched
 * case-insensitively. It runs while an error is being built, so it never throws: a
 * failure redacts the whole value instead of masking the real error.
 */
function _scrubNamedParams(text: string, extra: readonly string[] | undefined): string {
  if (!extra || extra.length === 0 || typeof text !== 'string') return text;
  try {
    let out = text;
    for (const name of extra) {
      if (typeof name !== 'string' || name.length === 0) continue;
      const forms = new Set<string>([
        name,
        // URLSearchParams never throws: a lone surrogate becomes U+FFFD, as a URL
        // serialiser writes it.
        new URLSearchParams([[name, '']]).toString().slice(0, -1),
      ]);
      try {
        forms.add(encodeURIComponent(name));
      } catch {
        // Lone surrogate: no URL spells the name this way.
      }
      const alternatives = [...forms].map(_escapeRegExp).join('|');
      const re = new RegExp('([?&])(' + alternatives + ')=([^&#\\s"\']*)', 'gi');
      out = out.replace(re, '$1$2=' + encodeURIComponent(_REDACT_PLACEHOLDER));
    }
    return out;
  } catch {
    return _REDACT_PLACEHOLDER;
  }
}

/**
 * An absolute URL too long to parse cheaply: its userinfo and its whole query
 * string go, the rest stays. One pass over the text.
 */
function _scrubLongUrl(text: string): string {
  const authorityStart = text.indexOf('//') + 2;
  let authorityEnd = authorityStart;
  while (authorityEnd < text.length && text[authorityEnd] !== '/' && text[authorityEnd] !== '?' && text[authorityEnd] !== '#') authorityEnd++;
  const at = text.lastIndexOf('@', authorityEnd - 1);
  const userinfo = at >= authorityStart;
  const queryAt = text.indexOf('?', authorityEnd);
  const hashAt = text.indexOf('#', authorityEnd);
  const hasQuery = queryAt >= 0 && (hashAt < 0 || queryAt < hashAt);
  if (!userinfo && !hasQuery) return text.replace(_HDY_TOKEN_VALUE_RE, _REDACT_PLACEHOLDER).replace(_BOT_KEY_VALUE_RE, '$1' + _REDACT_PLACEHOLDER);
  const head = text.slice(0, authorityStart) + (userinfo ? _REDACT_PLACEHOLDER + '@' + text.slice(at + 1, authorityEnd) : text.slice(authorityStart, authorityEnd));
  const pathEnd = hasQuery ? queryAt : hashAt >= 0 ? hashAt : text.length;
  const path = text.slice(authorityEnd, pathEnd);
  const query = hasQuery ? '?' + encodeURIComponent(_REDACT_PLACEHOLDER) : '';
  const fragment = hashAt >= 0 ? text.slice(hashAt) : '';
  return (head + path + query + fragment).replace(_HDY_TOKEN_VALUE_RE, _REDACT_PLACEHOLDER).replace(_BOT_KEY_VALUE_RE, '$1' + _REDACT_PLACEHOLDER);
}

function _redactUrl(url: string, extraParamNames?: readonly string[]): string {
  if (typeof url !== 'string' || url.length === 0) return url;
  try {
    const u = new URL(url);
    if (u.username) u.username = _REDACT_PLACEHOLDER;
    if (u.password) u.password = _REDACT_PLACEHOLDER;
    const keys = Array.from(u.searchParams.keys());
    const oauth = _isOauthCodeContext(keys);
    for (const key of keys) {
      if (_isSecretUrlParam(key) || _isExtraName(key, extraParamNames) || (oauth && key.toLowerCase() === 'code')) u.searchParams.set(key, _REDACT_PLACEHOLDER);
    }
    // Belt-and-suspenders: scrub any hdy_-shaped value by shape (path segments,
    // renamed params) that the field-name pass above would miss.
    return u.toString().replace(_HDY_TOKEN_VALUE_RE, _REDACT_PLACEHOLDER).replace(_BOT_KEY_VALUE_RE, '$1' + _REDACT_PLACEHOLDER);
  } catch {
    // Relative URLs throw from the URL constructor; fall back to textual
    // query scrub so verbose logs with an empty baseURL still redact
    // secret query params.
    // Every return scrubs the value shapes: a key pasted where an id goes
    // (`/bot-urls/<key>`, `…/<key>?`, `/p?#key=<key>`) has no query value to catch it.
    const qIdx = url.indexOf('?');
    if (qIdx < 0) return _scrubValueShapes(url);
    const hashIdx = url.indexOf('#', qIdx);
    const queryEnd = hashIdx >= 0 ? hashIdx : url.length;
    const base = url.slice(0, qIdx + 1);
    const queryRaw = url.slice(qIdx + 1, queryEnd);
    const tail = hashIdx >= 0 ? url.slice(hashIdx) : '';
    if (queryRaw.length === 0) return _scrubValueShapes(url);
    const pairs = queryRaw.split('&');
    // The same OAuth-context rule as the absolute branch: a code beside state, redirect_uri, ...
    // is a one-time credential.
    const decodedKeys: string[] = [];
    for (const pair of pairs) {
      const eq = pair.indexOf('=');
      try { decodedKeys.push(decodeURIComponent((eq < 0 ? pair : pair.slice(0, eq)).replace(/\+/g, ' '))); } catch { /* not a key this rule can read */ }
    }
    const oauth = _isOauthCodeContext(decodedKeys);
    const parts = pairs.map(pair => {
      const eq = pair.indexOf('=');
      if (eq < 0) return pair;
      const k = pair.slice(0, eq);
      try {
        const dk = decodeURIComponent(k);
        if (_isSecretUrlParam(dk) || _isExtraName(dk, extraParamNames) || (oauth && dk.toLowerCase() === 'code')) return k + '=' + encodeURIComponent(_REDACT_PLACEHOLDER);
      } catch { /* leave as-is on decode failure */ }
      return pair;
    });
    return (base + parts.join('&') + tail).replace(_HDY_TOKEN_VALUE_RE, _REDACT_PLACEHOLDER).replace(_BOT_KEY_VALUE_RE, '$1' + _REDACT_PLACEHOLDER);
  }
}

// A byte or stream value is never walked: Object.entries gives a typed array
// one key per byte, and an error answer to a 4 MiB upload ran the process out
// of memory. Only its type and size are kept, read through the built-in
// getters (internal-slot checks), with a label from a fixed set (keep in sync
// with lib/redact.ts binaryPlaceholder).
const _TYPED_ARRAY_PROTO = Object.getPrototypeOf(Uint8Array.prototype) as object;
const _typedArrayName = Object.getOwnPropertyDescriptor(_TYPED_ARRAY_PROTO, Symbol.toStringTag)!.get!;
const _typedArrayByteLength = Object.getOwnPropertyDescriptor(_TYPED_ARRAY_PROTO, 'byteLength')!.get!;
const _dataViewByteLength = Object.getOwnPropertyDescriptor(DataView.prototype, 'byteLength')!.get!;
const _arrayBufferByteLength = Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, 'byteLength')!.get!;
const _sharedArrayBufferByteLength = typeof SharedArrayBuffer === 'function'
  ? Object.getOwnPropertyDescriptor(SharedArrayBuffer.prototype, 'byteLength')?.get
  : undefined;

/** The getter's answer for `v`, or undefined when `v` is not the type the getter belongs to. */
function _brandedSize(get: (() => unknown) | undefined, v: object): unknown {
  if (get === undefined) return undefined;
  try { return get.call(v); } catch { return undefined; }
}

function _binaryPlaceholder(v: object): string | undefined {
  if (ArrayBuffer.isView(v)) {
    const name = _typedArrayName.call(v);
    return typeof name === 'string'
      ? `[binary ${name}, ${Number(_typedArrayByteLength.call(v))} bytes]`
      : `[binary DataView, ${Number(_dataViewByteLength.call(v))} bytes]`;
  }
  // An async iterable is a stream body whatever its prototype (an object literal can be one).
  if (typeof (v as { [Symbol.asyncIterator]?: unknown })[Symbol.asyncIterator] === 'function') return '[stream]';
  // A JSON body is made of plain objects: no other byte or stream type to look for.
  const proto = Object.getPrototypeOf(v);
  if (proto === Object.prototype || proto === null) return undefined;
  const ab = _brandedSize(_arrayBufferByteLength, v);
  if (ab !== undefined) return `[binary ArrayBuffer, ${Number(ab)} bytes]`;
  const sab = _brandedSize(_sharedArrayBufferByteLength, v);
  if (sab !== undefined) return `[binary SharedArrayBuffer, ${Number(sab)} bytes]`;
  const g = globalThis as unknown as { Blob?: { prototype: object }; File?: abstract new (...args: never[]) => unknown; ReadableStream?: abstract new (...args: never[]) => unknown };
  const blob = g.Blob === undefined ? undefined : _brandedSize(Object.getOwnPropertyDescriptor(g.Blob.prototype, 'size')?.get, v);
  if (blob !== undefined) return `[binary ${g.File !== undefined && v instanceof g.File ? 'File' : 'Blob'}, ${Number(blob)} bytes]`;
  if (g.ReadableStream !== undefined && v instanceof g.ReadableStream) return '[stream]';
  return undefined;
}

function _redactSensitiveValue(v: unknown, _depth = 0, _seen: WeakSet<object> = new WeakSet(), extraFieldNames?: readonly string[]): unknown {
  if (_depth > _REDACT_MAX_DEPTH) return '[depth-limit]';
  if (v === null || v === undefined) return v;
  // Value-shape scrub for hdy_ launch tokens embedded in string values, and the
  // recorded credential parameters in any URL-like string (keep in sync with
  // lib/redact.ts redactSensitiveValue).
  if (typeof v === 'string') return _scrubNamedParams(_scrubUrlValue(v.replace(_HDY_TOKEN_VALUE_RE, _REDACT_PLACEHOLDER).replace(_BOT_KEY_VALUE_RE, '$1' + _REDACT_PLACEHOLDER), extraFieldNames), extraFieldNames);
  if (typeof v !== 'object') return v;
  // An object that throws while it is read becomes [unreadable]: this runs
  // while an error is being built, and must not replace that error.
  try {
    const binary = _binaryPlaceholder(v);
    if (binary !== undefined) return binary;
    if (_seen.has(v as object)) return '[Circular]';
    _seen.add(v as object);
    if (Array.isArray(v)) return v.map((x) => _redactSensitiveValue(x, _depth + 1, _seen, extraFieldNames));
    const out: Record<string, unknown> = {};
    const oauth = _isOauthCodeContext(Object.keys(v as Record<string, unknown>));
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      // A key used as a property name is printed too: the name is scrubbed like a value.
      out[typeof k === 'string' ? k.replace(_BOT_KEY_VALUE_RE, '$1' + _REDACT_PLACEHOLDER) : k] = _isSecretFieldName(k) || _isExtraName(k, extraFieldNames) || (oauth && k.toLowerCase() === 'code')
        ? _REDACT_PLACEHOLDER
        : _redactSensitiveValue(val, _depth + 1, _seen, extraFieldNames);
    }
    return out;
  } catch {
    return '[unreadable]';
  }
}

// Cap the Node GET cache. Node has more memory than a browser tab, but an
// unbounded Map still leaks over long-running daemon processes. LRU
// eviction on insert when the cap is reached.
const _NODE_CACHE_MAX_ENTRIES = 1024;

/**
 * One decoded server-sent event.
 *
 * `event` is the SSE event name, defaulting to `message` exactly as the
 * WHATWG spec does. `raw` is the event's data payload with its `data:`
 * prefixes stripped and multi-line payloads rejoined with newlines — the
 * bytes a caller would JSON.parse. `seq` is the `id:` line when it is a
 * plain integer: the hoody-agent gateway writes its monotonic cursor there,
 * and that cursor is what a resume passes back as `since`.
 */
export interface IStreamEvent {
  /** Numeric `id:` — the gateway's replay cursor, when the server sends one. */
  seq?: number;
  /** Raw `id:` line, numeric or not. Mirrors Last-Event-ID semantics. */
  id?: string;
  /** SSE event name; `message` when the server sends no `event:` line. */
  event: string;
  /** The event's data payload, `data:` prefixes stripped. */
  raw: string;
  /** The server's reconnection hint in milliseconds, from a `retry:` line. */
  retry?: number;
}

/**
 * A frame of a stream whose operation declares its event types (`TFrames`:
 * event name to payload type, from the spec's x-async-api messages). Such a
 * stream is an `IEventStream<TDocumented, ITypedStreamEvent<TFrames>>`.
 *
 * `data` is the payload parsed as JSON (undefined when it is not JSON);
 * `raw` is still the text. `declared` is true when the frame's name is one
 * the spec declares and its payload parsed: narrow on it and on `event`,
 * and `data` has the spec's type for that event:
 *
 *   if (frame.declared && frame.event === 'row') frame.data.text;
 *
 * Any other frame (a name the spec does not list, or a payload that is not
 * JSON) is still yielded, with `declared: false`. The payload is parsed, not
 * validated: the type is the spec's promise, as for a response body.
 */
export type ITypedStreamEvent<TFrames extends object> = Omit<IStreamEvent, 'event'> & (
  | { [K in keyof TFrames & string]: { declared: true; event: K; data: TFrames[K] } }[keyof TFrames & string]
  | { declared: false; event: string; data: unknown }
);

/**
 * Adds `data` and `declared` to a frame (see ITypedStreamEvent). `lossless`
 * is the request's losslessIntegers: a 64-bit integer is not rounded.
 */
function _decodeStreamEvent(event: IStreamEvent, declared: ReadonlySet<string>, lossless: boolean): IStreamEvent & { declared: boolean; data: unknown } {
  let data: unknown;
  let parsed = false;
  try {
    data = lossless ? parseJsonLossless(event.raw) : JSON.parse(event.raw);
    parsed = true;
  } catch {
    data = undefined;
  }
  return { ...event, declared: parsed && declared.has(event.event), data };
}

export interface IStreamEventsOptions {
  /**
   * Cancels the stream. Aborting after the response headers have arrived
   * cancels the body reader and makes the iteration throw, so a consumer that
   * wraps the loop in try/finally always runs its cleanup.
   */
  signal?: AbortSignal;
  /**
   * Replay cursor. Sent as the `Last-Event-ID` request header (the header the
   * WHATWG EventSource reconnect uses, and the one the proxy log stream
   * documents) unless `sinceParam` names a query parameter instead.
   */
  since?: string | number;
  /**
   * Send `since` as this QUERY parameter instead of the `Last-Event-ID`
   * header — the hoody-agent gateway and hoody-watch both resume that way.
   */
  sinceParam?: string;
  /**
   * The response headers the operation's spec documents, as
   * `{ name: 'Header-Name' }`. Each one the server sends is copied onto
   * `response.documented[name]`. Generated stream methods fill this in.
   */
  documentedHeaders?: Record<string, string>;
  /**
   * The error codes the operation's spec documents (x-error-codes), as
   * `{ CODE: 'its title in the spec' }`. Generated stream methods fill this
   * in. It does not change what is raised: an HTTP error keeps the server's
   * own code and message (see _toStreamError).
   */
  documentedErrorCodes?: Record<string, string>;
  /**
   * The largest frame this stream holds, in UTF-8 bytes of its field lines
   * (the `data:` payload and the rest of the frame). Overrides the client's
   * `maxStreamFrameBytes` when it is a whole number above 0 (anything else
   * is passed over). A frame over it ends the stream with an
   * `ApiError` of code `STREAM_FRAME_TOO_LARGE`; see
   * DEFAULT_MAX_STREAM_FRAME_BYTES.
   */
  maxFrameBytes?: number;
  /**
   * The most bytes this stream reads in all, over the client's `maxStreamBytes`. Past it the stream
   * ends with an `ApiError` of code `STREAM_TOO_LARGE`. A whole number above 0.
   */
  maxStreamBytes?: number;
  /**
   * Receives the original of every error the stream replaces. Apart from an
   * HTTP error answer (raised with the server's code, message and body, as
   * the request path raises it), a stream raises only fixed-text errors (a
   * code, a fixed sentence, the status): never a transport exception's
   * message, a 2xx body that is not an event stream, a content type or an
   * abort reason, any of which can hold a credential.
   * Route what this receives to a diagnostic sink, redacted; never to a
   * user, a View or a model. A sink that throws is ignored. Without it the
   * client's `onStreamDiagnostic` receives them.
   */
  onDiagnostic?: (error: unknown) => void;
  /**
   * The event names whose payload types the operation's spec declares. When
   * set, every frame also carries `data` and `declared` (see
   * ITypedStreamEvent); no frame is dropped or refused for its name or its
   * payload. Generated stream methods fill this in.
   */
  declaredEvents?: readonly string[];
  /**
   * Closes a stream that sends nothing for this many ms, with an `ApiError`
   * of code `ETIMEDOUT`. Any bytes count, a heartbeat comment included, so
   * set it above the server's heartbeat period (a few missed heartbeats): a
   * stream that stops sending without closing (a dead peer behind a proxy
   * that holds the connection open) otherwise waits forever. The clock runs
   * only while the stream waits for the network, never while the caller is
   * handling a frame. Unset, 0 or not a finite number: no bound.
   */
  idleTimeoutMs?: number;
  /**
   * Ends the stream when the turn its request dispatched ends, and closes the
   * body then: the frame that ends it is the last one yielded. Generated
   * methods fill this in for an operation whose event stream documents the
   * turn id header and declares the turn-end frame (hoody-agent's
   * prompt:stream, which keeps delivering the session after the turn), unless
   * the caller passes `followSession: true`. Unset, the stream runs until the
   * server closes it, sends an `end` frame, or the caller closes it. See
   * IStreamTurnEnd.
   */
  turnEnd?: IStreamTurnEnd;
}

/**
 * Which frames end a stream's own turn (IStreamEventsOptions.turnEnd).
 *
 * The turn is the one `header` names on the response. Without that header
 * (a browser the server did not expose it to), it is the `turn_id` of the
 * `boundary` frame. The `done` frame whose turn id is that turn ends the
 * stream; one that names another turn (another client's, on the same session)
 * does not. So does a `discarded` frame that names it: the dispatch was
 * dropped unrun and gets no done frame. A done or discarded frame's turn id is
 * its payload's `event.data.turn_id`, else its envelope's `turn_id`.
 *
 * Without the header, the frames before the boundary are the replay, which can
 * hold another turn's done frame (this dispatch queued behind it): none of
 * them ends the stream. When the boundary names a turn the replay already
 * ended or discarded, the stream ends at the boundary. When nothing names a
 * turn (no header, and a boundary without one, or no boundary declared), the
 * first done frame after the boundary ends it. A `sessionEnd` frame ends it
 * whatever turn is running, as an `end` frame always does.
 */
export interface IStreamTurnEnd {
  /** The response header that names the dispatched turn (`X-Hoody-Turn-Id`). */
  header: string;
  /** The frame that ends a turn and names it (`agent_done`). */
  done: string;
  /** The frame that ends the replay and names the watched turn as `turn_id` (`replay_boundary`). */
  boundary?: string;
  /** The frame that closes a dispatch dropped unrun, naming it (`turn_discarded`). */
  discarded?: string;
  /** Frames that end the session, and with it every turn (`quit`, `session_closed`). */
  sessionEnd?: readonly string[];
}

/** A frame's payload as a JSON object, or undefined. */
function _streamPayloadObject(raw: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
  } catch {
    return undefined;
  }
}

/** The turn a done or discarded frame closes: `event.data.turn_id`, else the envelope's `turn_id`. */
function _streamDoneTurn(payload: Record<string, unknown> | undefined): string | undefined {
  const inner = payload?.['event'] as { data?: { turn_id?: unknown } } | undefined;
  const named = inner !== null && typeof inner === 'object' && inner.data !== null && typeof inner.data === 'object'
    ? inner.data.turn_id
    : undefined;
  if (typeof named === 'string' && named !== '') return named;
  const envelope = payload?.['turn_id'];
  return typeof envelope === 'string' && envelope !== '' ? envelope : undefined;
}

/**
 * The rule of IStreamTurnEnd, applied one frame at a time: returns true for
 * the frame after which the stream ends. `headerTurn` is the response's
 * header value, null when it has none.
 */
function _streamTurnTracker(rule: IStreamTurnEnd, headerTurn: string | null): (event: IStreamEvent) => boolean {
  let turn = headerTurn !== null && headerTurn !== '' ? headerTurn : undefined;
  // Without the header, frames before the boundary are the replay: the turns it closed wait here.
  let replay = turn === undefined && rule.boundary !== undefined;
  const closedInReplay = new Set<string>();
  const sessionEnd = new Set(rule.sessionEnd ?? []);
  return (event: IStreamEvent): boolean => {
    if (sessionEnd.has(event.event)) return true;
    if (replay && event.event === rule.boundary) {
      replay = false;
      const named = _streamPayloadObject(event.raw)?.['turn_id'];
      if (typeof named !== 'string' || named === '') return false;
      turn = named;
      return closedInReplay.has(named);
    }
    const isDone = event.event === rule.done;
    if (!isDone && (rule.discarded === undefined || event.event !== rule.discarded)) return false;
    const closed = _streamDoneTurn(_streamPayloadObject(event.raw));
    if (replay) {
      if (closed !== undefined) closedInReplay.add(closed);
      return false;
    }
    // With no turn named, only a done frame ends it: a discarded one may be another dispatch's.
    return turn === undefined ? isDone : closed === turn;
  };
}

/**
 * The frame size a stream holds when neither the call nor the client sets
 * one: 16 MiB. Without a bound a server that never ends a line, or never
 * ends a frame, grows the parser's buffer until the process runs out of
 * memory. The check runs as each chunk is parsed, so what is held at once
 * is at most this plus one read of the body.
 */
export const DEFAULT_MAX_STREAM_FRAME_BYTES = 16 * 1024 * 1024;

/**
 * The frame limit a stream uses: the call's `maxFrameBytes`, else the
 * client's `maxStreamFrameBytes`, else DEFAULT_MAX_STREAM_FRAME_BYTES. Only
 * a whole number above 0 counts: NaN, 0, a negative, a fraction, Infinity or a
 * non-number from untyped config is passed over, so a bad setting keeps a
 * bound instead of ending every stream or holding frames without limit.
 */
function resolveMaxFrameBytes(perCall: unknown, client?: unknown): number {
  for (const value of [perCall, client]) {
    if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return value;
  }
  return DEFAULT_MAX_STREAM_FRAME_BYTES;
}

/**
 * The errors an event stream raises: built here, from constants and numbers,
 * or from the server's answer to the request (an HTTP error, as the request
 * path raises it). Everything else is replaced by one of them before it
 * leaves the stream (_toStreamError).
 */
const _cleanStreamErrors = new WeakSet<object>();

/**
 * The ApiErrors stream() built for an HTTP error answer (status 400 and up,
 * not an event stream) with buildApiErrorFromResponse: the request path's own
 * builder, redaction and body read (bounded by boundedErrorResponse).
 * _toStreamError raises these as they are.
 */
const _httpErrorAnswers = new WeakSet<object>();

/** A fixed-text error with a fixed name (StreamClosedError, AbortError). */
function _streamError(name: string, message: string): Error {
  const error = new Error(message);
  error.name = name;
  _cleanStreamErrors.add(error);
  return error;
}

/**
 * What an event-stream error built after the response arrived says about the call
 * (ApiError.outcome, attempts): the server answered, and stream() sends one request per
 * opening (it never retries), so the call was sent once.
 */
const _STREAM_ANSWERED = { outcome: 'answered', attempts: 1 } as const;

/** An ApiError built here from fixed text and numbers only (STREAM_FRAME_TOO_LARGE). */
function _cleanApiError(params: ConstructorParameters<typeof ApiError>[0]): ApiError {
  const error = new ApiError(params);
  _cleanStreamErrors.add(error);
  return error;
}

/** The fixed sentence for each code an event-stream ApiError may carry. */
const _STREAM_ERROR_SENTENCES: Record<string, string> = {
  ABORTED: 'The event stream request was aborted by the caller',
  REQUEST_REFUSED: 'The event stream request was refused by a request middleware',
  ETIMEDOUT: 'The event stream request timed out',
  REDIRECT_REFUSED: 'The event stream request was redirected, and redirects are refused',
  NOT_AN_EVENT_STREAM: 'Expected an event stream, got a response of another content type',
  STREAM_HTTP_ERROR: 'The event stream request failed with an HTTP error status',
  STREAM_REQUEST_FAILED: 'The event stream request failed',
  STREAM_READ_FAILED: 'Reading the event stream failed',
};

/**
 * What an event stream raises in place of `error`.
 *
 * An HTTP error answer (status 400 and up, not an event stream) is raised as
 * the request path raises it: the ApiError stream() built for it with the
 * request path's builder (_httpErrorAnswers), so the server's code and
 * message, its parsed body on `response`, the redacted URL, method and
 * request, and Retry-After. A code-less answer gets code STREAM_HTTP_ERROR. A voice or
 * completions caller has to tell "this model does not stream" or
 * "unsupported_setting" (fix the request) from a 503 stream cap (wait), and
 * a resuming client "your cursor is too old" (HISTORY_GAP) from any other
 * refusal.
 *
 * Every other failure is replaced by fixed text: a transport exception, a
 * body error, a 2xx that is not an event stream (its body may be a job ack),
 * a refused redirect, an abort reason's message and name. Those can hold a
 * credential or a user's data the server never meant as an error message,
 * and a stream's errors reach logs, Views and models. The replacement keeps
 * what is safe to act on (a fixed code from _STREAM_ERROR_SENTENCES, the
 * status, the client-redacted URL and the method, Retry-After) with a fixed
 * sentence. The original goes only to `options.onDiagnostic`.
 */
function _toStreamError(error: unknown, acceptedStatus: number | undefined): unknown {
  if (typeof error === 'object' && error !== null && _cleanStreamErrors.has(error)) return error;
  if (isApiError(error)) {
    const status = Number.isInteger(error.status) && error.status > 0 ? error.status : 0;
    const retryAfterMs = (error as { retryAfterMs?: unknown }).retryAfterMs;
    if (_httpErrorAnswers.has(error)) {
      if (typeof error.code !== 'string') (error as { code: string | undefined }).code = 'STREAM_HTTP_ERROR';
      return error;
    }
    const code = typeof error.code === 'string' && Object.prototype.hasOwnProperty.call(_STREAM_ERROR_SENTENCES, error.code)
      ? error.code
      : status > 0 ? 'STREAM_HTTP_ERROR' : 'STREAM_REQUEST_FAILED';
    const clean = new ApiError({
      message: _STREAM_ERROR_SENTENCES[code]!,
      status,
      code,
      ...(typeof error.url === 'string' ? { url: error.url } : {}),
      ...(typeof error.method === 'string' ? { method: error.method } : {}),
      ..._attemptFactsOf(error),
      ...(typeof retryAfterMs === 'number' && Number.isFinite(retryAfterMs) ? { retryAfterMs } : {}),
    });
    _cleanStreamErrors.add(clean);
    return clean;
  }
  const code = acceptedStatus === undefined ? 'STREAM_REQUEST_FAILED' : 'STREAM_READ_FAILED';
  const clean = new ApiError({
    message: _STREAM_ERROR_SENTENCES[code]!,
    status: acceptedStatus ?? 0,
    code,
    // After accept() the server had answered; before it nothing here says whether it did.
    ...(acceptedStatus !== undefined ? _STREAM_ANSWERED : {}),
  });
  _cleanStreamErrors.add(clean);
  return clean;
}

/**
 * What an event stream's response said before its first frame.
 *
 * A stream's headers never reach response middleware (the body is still
 * open when the method returns), so this is the only place a caller can
 * read them: hoody-agent's prompt:stream sends the dispatched turn's id in
 * `X-Hoody-Turn-Id`, and that id is what a scoped cancel names.
 */
export interface IStreamResponse<TDocumented extends object = Record<never, string>> {
  /** The HTTP status of the accepted stream (a 2xx). */
  status: number;
  /**
   * Every response header the runtime lets the caller read. A browser
   * shows only the CORS-safelisted ones and those the server lists in
   * `Access-Control-Expose-Headers`.
   */
  headers: Headers;
  /**
   * The headers the operation's spec documents, by parameter-style name
   * (`X-Hoody-Turn-Id` is `XHoodyTurnId`). A header the server did not
   * send, or the browser did not expose, is absent.
   */
  documented: TDocumented;
}

/**
 * The iterator an event-stream method returns.
 *
 * It is still lazy: the request goes out on the first `next()` or the
 * first read of `response`, whichever comes first (reading `response`
 * first holds the first frame for the first `next()`). `response`
 * resolves as soon as the stream is accepted, before the first event is
 * yielded, so it can be awaited before the loop or inside it. It rejects with
 * the error the iteration throws when the request fails, and with an error
 * named `StreamClosedError` when the iterator is closed or ends before any
 * response was accepted. A rejection nobody awaits is never reported as
 * unhandled: the iteration raises it anyway. `return()` and `throw()`
 * cancel the body at once, even while a read is waiting for a frame.
 *
 * `TEvent` is what the stream yields: IStreamEvent, or for an operation
 * whose spec declares its frames ITypedStreamEvent (see there). Each is an
 * IStreamEvent, so a typed stream is also an IEventStream<TDocumented>.
 */
export interface IEventStream<TDocumented extends object = Record<never, string>, TEvent extends IStreamEvent = IStreamEvent> extends AsyncIterableIterator<TEvent> {
  /** Settles once the stream is accepted or has failed; see the interface. */
  readonly response: Promise<IStreamResponse<TDocumented>>;
  next(): Promise<IteratorResult<TEvent, void>>;
  return(value?: void): Promise<IteratorResult<TEvent, void>>;
  throw(error?: unknown): Promise<IteratorResult<TEvent, void>>;
}

/** How streamEvents() closes its frames from outside a pending read. */
interface IStreamFramesControl {
  /** Set by return()/throw(): the frames end without yielding more, and raise nothing. */
  closed: boolean;
  /** Aborts the transport's signal: a request in flight, the error-body read, the body. */
  abort: () => void;
  /** Cancels the reader that is reading the body now; a no-op until one exists. */
  cancel: () => void;
}

/**
 * Parser state, carried across chunk boundaries.
 *
 * The partially-built EVENT lives here, not just the partially-read line: a
 * frame split between two TCP segments has its `event:` line in one chunk and
 * its `data:` line in the next, and state held in a local would lose the first
 * half on every split.
 */
export interface IStreamFrameBuffer {
  /**
   * The line read so far that no line break has ended yet, as the pieces it
   * arrived in. They are joined once, when the line ends, so a long line fed
   * in many small chunks is scanned and copied once rather than on every
   * chunk.
   */
  pendingParts: string[];
  /**
   * True when the last character read was a CR. It ended its line at once;
   * an LF that arrives next, in this chunk or the next one, belongs to the
   * same line break and is skipped. Where a chunk ends therefore never
   * changes what is parsed or what it costs.
   */
  afterCR: boolean;
  /** True when the last pending piece ends in a high surrogate that the next piece may pair. */
  pendingHighSurrogate: boolean;
  /** True until the first character has been inspected for a BOM. */
  atStart: boolean;
  /** The `event:` name of the frame being built. */
  eventName: string;
  /** The `data:` lines of the frame being built. */
  dataLines: string[];
  /** The `id:` of the frame being built. */
  id?: string;
  /**
   * The server's current reconnection hint, in milliseconds.
   *
   * Persists across events, as the WHATWG spec requires: `retry:` sets the
   * connection's reconnection time, and the gateway sends it once as the very
   * first frame of a stream.
   */
  retry?: number;
  /** The frame size limit in UTF-8 bytes; no limit when absent. */
  maxFrameBytes?: number;
  /** UTF-8 bytes of the lines the frame being built has ended so far, one byte per line break. */
  frameBytes: number;
  /** UTF-8 bytes of the pending pieces. */
  pendingBytes: number;
  /**
   * Set once a frame outgrew `maxFrameBytes`: the size it had reached. The
   * parser then stops, returning the events it completed before, and every
   * later call returns none.
   */
  overflowBytes?: number;
}

/** A fresh parser state, holding frames of at most `maxFrameBytes` when given. */
export function createStreamFrameBuffer(maxFrameBytes?: number): IStreamFrameBuffer {
  const buffer: IStreamFrameBuffer = {
    pendingParts: [],
    afterCR: false,
    pendingHighSurrogate: false,
    atStart: true,
    eventName: '',
    dataLines: [],
    frameBytes: 0,
    pendingBytes: 0,
  };
  if (maxFrameBytes !== undefined) buffer.maxFrameBytes = maxFrameBytes;
  return buffer;
}

/** UTF-8 length of a string, without encoding it. A lone surrogate counts 3, as TextEncoder writes it. */
function utf8Length(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length && (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
      bytes += 4;
      i++;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

/**
 * Adds one unterminated piece to the pending line and counts its bytes. A
 * surrogate pair split between two pieces counts 4 bytes, not 3 + 3.
 */
function holdPiece(buffer: IStreamFrameBuffer, piece: string): void {
  if (piece.length === 0) return;
  let bytes = utf8Length(piece);
  if (buffer.pendingHighSurrogate && (piece.charCodeAt(0) & 0xfc00) === 0xdc00) bytes -= 2;
  buffer.pendingParts.push(piece);
  buffer.pendingBytes += bytes;
  // A high surrogate can only end a piece unpaired: its pair, if any, is the next piece's first unit.
  buffer.pendingHighSurrogate = (piece.charCodeAt(piece.length - 1) & 0xfc00) === 0xd800;
}

/** The pending line plus `tail`, and the pending state cleared. */
function takeLine(buffer: IStreamFrameBuffer, tail: string): string {
  let line = tail;
  if (buffer.pendingParts.length > 0) {
    buffer.pendingParts.push(tail);
    line = buffer.pendingParts.join('');
    buffer.pendingParts = [];
  }
  buffer.pendingBytes = 0;
  buffer.pendingHighSurrogate = false;
  return line;
}

/** Ends parsing for good: past the limit nothing more is held. */
function overflowFrame(buffer: IStreamFrameBuffer, bytes: number): void {
  buffer.overflowBytes = bytes;
  buffer.pendingParts = [];
  buffer.pendingBytes = 0;
  buffer.pendingHighSurrogate = false;
  buffer.dataLines = [];
  buffer.frameBytes = 0;
}

/** Dispatches the frame being built, when it has data, onto `events`. */
function dispatchFrame(buffer: IStreamFrameBuffer, events: IStreamEvent[]): void {
  // A dispatch with no data line is not an event (WHATWG: an empty data
  // buffer means "return", not "fire"). An id-only or retry-only frame
  // therefore advances state without producing one.
  if (buffer.dataLines.length > 0) {
    const event: IStreamEvent = {
      event: buffer.eventName.length > 0 ? buffer.eventName : 'message',
      raw: buffer.dataLines.join('\n'),
    };
    if (buffer.id !== undefined) {
      event.id = buffer.id;
      const numeric = Number(buffer.id);
      if (buffer.id.length > 0 && Number.isInteger(numeric)) {
        event.seq = numeric;
      }
    }
    if (buffer.retry !== undefined) {
      event.retry = buffer.retry;
    }
    events.push(event);
  }
  buffer.eventName = '';
  buffer.dataLines = [];
  buffer.frameBytes = 0;
  delete buffer.id;
}

/**
 * One ended line: a blank one dispatches the frame, any other is charged
 * `breakBytes` for its line break and applied. False once the frame is over
 * the limit.
 */
function applyLine(buffer: IStreamFrameBuffer, line: string, breakBytes: number, events: IStreamEvent[]): boolean {
  if (line.length === 0) {
    dispatchFrame(buffer, events);
    return true;
  }
  buffer.frameBytes += utf8Length(line) + breakBytes;
  const limit = buffer.maxFrameBytes;
  if (limit !== undefined && buffer.frameBytes > limit) {
    overflowFrame(buffer, buffer.frameBytes);
    return false;
  }
  if (line.charCodeAt(0) === 58) {
    // Comment / heartbeat.
    return true;
  }
  const colon = line.indexOf(':');
  const field = colon === -1 ? line : line.slice(0, colon);
  let value = colon === -1 ? '' : line.slice(colon + 1);
  if (value.charCodeAt(0) === 32) {
    value = value.slice(1);
  }
  if (field === 'event') {
    buffer.eventName = value;
  } else if (field === 'data') {
    buffer.dataLines.push(value);
  } else if (field === 'id') {
    // A NULL in an id is ignored per spec; everything else, including a
    // non-numeric id, is retained.
    if (value.indexOf(String.fromCharCode(0)) === -1) {
      buffer.id = value;
    }
  } else if (field === 'retry') {
    const ms = Number(value);
    if (Number.isInteger(ms) && ms >= 0) {
      buffer.retry = ms;
    }
  }
  // Unknown fields are ignored, as the spec requires.
  return true;
}

/**
 * Feed one decoded chunk in, get whole events out.
 *
 * Incremental by construction: a chunk that ends mid-event leaves the partial
 * line and the partially-built event on `buffer` and yields nothing, so a
 * frame split across any number of TCP segments is assembled rather than
 * dropped. Line endings may be LF, CRLF or bare CR and may differ between
 * lines of the same event. Only the new chunk is scanned, so the work is
 * linear in the bytes received however the server splits them, and the
 * result does not depend on where the chunks end.
 *
 * The frame limit counts the UTF-8 bytes of the frame's lines, one byte per
 * line break (a CRLF counts one), and the line still being read. It is
 * checked as each line ends and once more when the chunk is used up.
 *
 * Comment lines (a leading colon, which is how every heartbeat on the platform
 * is written) advance the stream without producing an event. A field with no
 * colon is a field with an empty value, per the spec.
 *
 * One deliberate departure from WHATWG: `id` is NOT inherited by a later frame
 * that carries none. On this platform `id` is the gateway's replay cursor, and
 * reporting a previous frame's cursor as this frame's `seq` would make a
 * consumer resume from the wrong place. The reconnection hint (`retry`) does
 * persist, because it describes the connection rather than an event.
 */
export function parseSseChunk(buffer: IStreamFrameBuffer, chunk: string): IStreamEvent[] {
  const events: IStreamEvent[] = [];
  if (buffer.overflowBytes !== undefined || chunk.length === 0) return events;
  let text = chunk;
  if (buffer.atStart) {
    buffer.atStart = false;
    if (text.charCodeAt(0) === 0xfeff) {
      text = text.slice(1);
    }
  }
  let start = 0;
  if (buffer.afterCR && text.length > 0) {
    buffer.afterCR = false;
    if (text.charCodeAt(0) === 10) start = 1;
  }
  const breaks = /[\r\n]/g;
  breaks.lastIndex = start;
  for (let match = breaks.exec(text); match !== null; match = breaks.exec(text)) {
    const at = match.index;
    const line = takeLine(buffer, text.slice(start, at));
    if (text.charCodeAt(at) === 13) {
      if (at + 1 === text.length) {
        buffer.afterCR = true;
      } else if (text.charCodeAt(at + 1) === 10) {
        breaks.lastIndex = at + 2;
      }
    }
    start = breaks.lastIndex;
    if (!applyLine(buffer, line, 1, events)) return events;
  }
  holdPiece(buffer, text.slice(start));
  const limit = buffer.maxFrameBytes;
  if (limit !== undefined && buffer.frameBytes + buffer.pendingBytes > limit) {
    overflowFrame(buffer, buffer.frameBytes + buffer.pendingBytes);
  }
  return events;
}

/**
 * End of the body: the frame the server ended by closing rather than with a
 * blank line is dispatched, its last line charged the bytes it had (no line
 * break arrived for it). Check `overflowBytes` afterwards: a frame over the
 * limit here is refused like any other, never dropped without a word.
 */
export function finishSseStream(buffer: IStreamFrameBuffer): IStreamEvent[] {
  const events: IStreamEvent[] = [];
  if (buffer.overflowBytes !== undefined) return events;
  buffer.afterCR = false;
  if (buffer.pendingParts.length > 0) {
    if (!applyLine(buffer, takeLine(buffer, ''), 0, events)) return events;
  }
  dispatchFrame(buffer, events);
  return events;
}

export class HttpClient {
  private readonly config: RequiredHttpClientConfig;
  private cache: Map<string, ICacheEntry> = new Map();
  /** How often the cache was emptied: a read from before that is not stored. */
  private cacheCleared = 0;
  private readonly ipv4DnsCache: Map<string, IIpv4DnsCacheEntry> = new Map();
  private requestCounter = 0;

  /**
   * The transport the CALLER injected, or null. Kept beside `config.fetch` (which is always set,
   * to the resolved global when nothing was injected) so `getInjectedFetch()` can answer the only
   * question a derivation may ask: was one injected?
   */
  private readonly injectedFetch: HoodyFetch | null;

  /**
   * The transport options the CALLER passed, or null. `config.transport` holds them normalised
   * (defaults filled in), which is not what a derived client should be told the caller asked for.
   */
  private readonly configuredTransport: IHttpClientTransportConfig | null;

  constructor(config: IHttpClientConfig = {}) {
    // The keys an earlier release took (spelled with an all-caps acronym): refused by name, never dropped.
    refuseRetiredOptions(config, 'HttpClient', RETIRED_CLIENT_CONFIG_KEYS);
    const transport = config.transport || {};
    const forceIpv4Cache = config.forceIpv4Cache || {};
    this.injectedFetch = config.fetch ?? null;
    this.configuredTransport = config.transport ? { ...config.transport } : null;

    this.#finalizers = config.finalizers ? [...config.finalizers] : [];
    this.config = {
      baseURL: config.baseURL || '',
      token: config.token || '',
      // Resolved ONCE. Every later request reads this field, so the client's
      // transport cannot drift from the one the caller injected even if the
      // global is replaced mid-process.
      fetch: config.fetch || resolveDefaultFetch(config.transport?.useGlobalDispatcher === true),
      // Use ?? so explicit timeout: 0 (caller opt-out) survives the
      // constructor instead of being clobbered into 30s.
      timeout: config.timeout ?? 30000,
      ...(config.timeout === undefined ? { defaultTimeout: 30000 } : {}),
      ...(config.retries !== undefined ? { retries: config.retries } : {}),
      ...(config.retryDelayMs !== undefined ? { retryDelayMs: config.retryDelayMs } : {}),
      kitStartingWaitMs: resolveKitStartingWaitMs(config.kitStartingWaitMs),
      retryOnStatuses: config.retryOnStatuses || [408, 425, 429, 500, 502, 503, 504],
      headers: config.headers || {},
      cache: config.cache || {},
      captureRawBody: config.captureRawBody === true,
      maxStreamFrameBytes: resolveMaxFrameBytes(config.maxStreamFrameBytes),
      ...(typeof config.onStreamDiagnostic === 'function' ? { onStreamDiagnostic: config.onStreamDiagnostic } : {}),
      forceIpv4: config.forceIpv4 || false,
      forceIpv4Cache: {
        enabled: forceIpv4Cache.enabled !== false,
        ttlMs: forceIpv4Cache.ttlMs ?? 60000,
      },
      transport: {
        keepAlive: transport.keepAlive !== false,
      },
      middlewares: config.middlewares ? [...config.middlewares] : [],
      onError: config.onError || (async () => false),
      onTokenExpired: config.onTokenExpired || (async () => undefined),
      ...(config.onKitAuthExpired ? { onKitAuthExpired: config.onKitAuthExpired } : {}),
      ...(typeof config.onStepUp === 'function' ? { onStepUp: config.onStepUp } : {}),
      // fetch options, validated here so a typo is ignored rather than thrown by fetch on every request.
      ...(typeof config.fetchCredentials === 'string' || (typeof config.fetchCredentials === 'object' && config.fetchCredentials !== null)
        ? { fetchCredentials: typeof config.fetchCredentials === 'string' ? config.fetchCredentials : { ...config.fetchCredentials } }
        : {}),
      ...(_fetchCacheMode(config.fetchCache) !== undefined ? { fetchCache: _fetchCacheMode(config.fetchCache)! } : {}),
      ...(_byteLimit('maxResponseBytes', config.maxResponseBytes) !== undefined ? { maxResponseBytes: _byteLimit('maxResponseBytes', config.maxResponseBytes)! } : {}),
      ...(_byteLimit('maxStreamBytes', config.maxStreamBytes) !== undefined ? { maxStreamBytes: _byteLimit('maxStreamBytes', config.maxStreamBytes)! } : {}),
      refreshToken: config.refreshToken || (async () => undefined),
      acceptRefreshedToken: config.acceptRefreshedToken || (() => true),
      sessionMark: config.sessionMark || (() => undefined),
      autoRetryAuth: config.autoRetryAuth !== false,
      keyedInProgressWait: config.keyedInProgressWait !== false,
      redactBodyKeys: _nameList(config.redactBodyKeys),
      credentialHeaders: _nameList(config.credentialHeaders),
      clientId: config.clientId || '',
      clientName: config.clientName || '',
      target: config.target === 'kit' ? 'kit' : 'account',
    };

  }

  clearCache(): void {
    this.cacheCleared++;
    this.cache.clear();
  }

  async close(): Promise<void> {
    this.clearCache();
    this.ipv4DnsCache.clear();
  }

  getBaseURL(): string {
    return this.config.baseURL;
  }

  setToken(token: string): void {
    this.config.token = token;
  }

  /**
   * The transport this client was constructed with (or the resolved global
   * default). Exposed so callers can assert the injection took effect and so
   * higher layers can compose on the SAME transport instead of the global.
   */
  getFetch(): HoodyFetch {
    return this.config.fetch;
  }

  /**
   * The transport the CALLER injected, or `undefined` when none was.
   *
   * The one accessor every derivation uses (`withRealm`, `withComputer`, the realm-error
   * introspection client). It exists because the two HTTP implementations store the injection
   * differently — this one resolves it into `config.fetch`, the browser build keeps it out of
   * `config` on purpose — so a derivation that reads `config.fetch` silently drops the injection
   * in the browser build.
   */
  getInjectedFetch(): HoodyFetch | undefined {
    return this.injectedFetch ?? undefined;
  }

  /**
   * The transport options the CALLER passed, or `undefined` when none were.
   *
   * What every derivation (`withRealm`, `withComputer`, the realm-error introspection client)
   * copies, never the normalised `config.transport`: the browser build warns about every
   * Node-only knob it is handed, and a normalised copy hands it all of them.
   */
  getConfiguredTransport(): IHttpClientTransportConfig | undefined {
    return this.configuredTransport === null ? undefined : { ...this.configuredTransport };
  }

  use(middleware: IHttpClientMiddleware): void {
    this.config.middlewares.push(middleware);
  }

  setMiddlewares(middlewares: IHttpClientMiddleware[]): void {
    this.config.middlewares = [...middlewares];
  }

  async request<T = unknown>(
    method: string,
    path: string,
    data: IRequestData = {}
  ): Promise<T> {
    if (data.idempotencyKeyHeader !== undefined) {
      data = { ...data, headers: withIdempotencyKey(data.headers, this.config.headers, data.idempotencyKeyHeader) };
    }
    // A body that cannot be sent as given is the caller's mistake: said before anything else runs.
    _refuseUnsendableBody(data.body);
    // An invalid byte limit is an error whether or not a cached answer would have been returned.
    _byteLimit('maxResponseBytes', data.maxResponseBytes, this.config.maxResponseBytes);
    const upperMethod = method.toUpperCase();
    const isFullUrl = _isFullUrl(path);
    const url = isFullUrl
      ? this.buildUrlFromFull(path, data.query)
      : this.buildUrl(path, data.query);
    const isVerbose = this.isVerboseLoggingEnabled();
    // Kit service URLs are full URLs that don't match the API baseURL origin.
    // Never send the API JWT to Kit services — they have their own auth.
    // Treat every full-URL request as external when baseURL is empty:
    // a truthy short-circuit on this.config.baseURL would skip the same-
    // origin check, so Authorization would ride out to arbitrary hosts
    // whenever the consumer omitted baseURL from HoodyClientConfig.
    // Judged on the built URL wherever it resolves (isExternalDestination), so
    // a path spelled //elsewhere is elsewhere.
    const isExternalUrl = this.isExternalDestination(isFullUrl, url);

    // Cache identity partitioning: the cache key (made after request middleware, in the attempt
    // loop) includes a hash of the token and every credential header the request goes out with,
    // so token rotation / cross-identity reuse of a single HttpClient instance cannot serve a
    // response baked to a different identity.
    const isGet = upperMethod === 'GET';
    // Cache key must disambiguate envelope vs. raw body AND response parser
    // (json/text/arrayBuffer/blob). Without this a GET with rawResponse:true
    // followed by the same GET without it can serve the wrong shape to the
    // second caller (cache-shape poisoning).
    const cacheShape = isGet
      // ...and the integer reading: a lossless answer holds bigints, a plain one rounded numbers.
      ? (data.rawResponse === true ? 'R' : 'E') + ':' + (data.responseType || 'auto') + (data.losslessIntegers === true ? ':L' : '') + (data.bodyAsData === true ? ':B' : '') + (data.answersEtag === true ? ':T' : '')
      : '';
    // Opt-in. A default-on cache answered repeated state reads and state-
    // changing kit GETs from memory for five seconds.
    const cacheEnabled = this.config.cache.enabled === true;
    // Never for a GET to another origin than the API (a kit host); checked again after middleware.
    const requestCache = isExternalUrl ? false : data.cache !== undefined ? data.cache : cacheEnabled;
    // ?? preserves explicit ttl:0.
    const ttl = typeof requestCache === 'number'
      ? requestCache
      : (this.config.cache.ttl ?? 5000);

    // Treat HEAD + OPTIONS as non-mutating (parity with the browser
    // http-client). A HEAD for existence-check or an OPTIONS preflight
    // must not flush the GET response cache.
    const isNonMutating = isGet || upperMethod === 'HEAD' || upperMethod === 'OPTIONS';
    if (!isNonMutating) {
      this.clearCache();
    }

    // Nobody set retries: the default policy (_DEFAULT_RETRIES, see IHttpClientConfig.retries).
    const explicitRetries = data.retries ?? this.config.retries;
    const retryByDefault = explicitRetries === undefined;
    const retries = Math.max(0, explicitRetries ?? (data.responseIsFinal === true ? 0 : _DEFAULT_RETRIES));
    // A kit still starting may take more attempts than `retries` (decided per failure below).
    const kitStartingWaitMs = this.config.kitStartingWaitMs;
    const attemptBudget = retryByDefault ? Math.max(retries, kitStartingRetries(kitStartingWaitMs)) : retries;
    const requestedTimeoutMs = data.timeoutMs ?? this.config.timeout;
    // A deadline below the call's floor (timeoutFloorMs) is raised to it; 0 (none) stays none.
    const timeoutMs = typeof data.timeoutFloorMs === 'number' && Number.isFinite(data.timeoutFloorMs) && requestedTimeoutMs > 0
      ? Math.max(requestedTimeoutMs, data.timeoutFloorMs)
      : requestedTimeoutMs;
    // A 0 for the whole client counts beside a chosen number of retries only: the default ones would
    // be used up at once, before a kit that is starting is there.
    const retryDelayMs = data.retryDelayMs ?? (retryByDefault ? this.config.retryDelayMs || _DEFAULT_RETRY_DELAY_MS : this.config.retryDelayMs ?? 250);
    // The keyed in-progress waits (_keyedInProgressWaitMs): counted from here, against timeoutMs.
    const callStartedAt = Date.now();
    let keyedInProgressWaitedMs = 0;
    // Set by the first in-progress wait: the call's deadline, which every later attempt shares.
    let keyedDeadlineAt: number | undefined;
    let retryWaitedMs = 0;
    const retryOnStatuses = data.retryOnStatuses ?? this.config.retryOnStatuses;
    const authRetryEnabled = data.authRetry ?? this.config.autoRetryAuth;
    const rawResponse = data.rawResponse === true;
    const responseType = data.responseType || 'auto';

    // A read whose deadline passed on a kept connection goes once more (_KEPT_CONNECTION_DEAD), but
    // never past a deadline the caller chose, for the call or for the client, or one the call's floor has raised.
    let mayRepeatOnNewConnection = this.config.timeout === this.config.defaultTimeout && data.timeoutMs === undefined && timeoutMs === requestedTimeoutMs
      && retries > 0 && data.responseIsFinal !== true;
    let authRetried = false;
    let kitAuthRetried = false;
    // The step-up resend (onStepUp) is spent at most once per call.
    let stepUpTried = false;
    // Set once a step-up code has been added to the request: that resend's answer is the call's answer (below).
    let stepUpSent = false;
    let lastError: ApiError | undefined;
    // Stash the new Kit auth returned by onKitAuthExpired so the NEXT retry
    // actually uses it. Without this the callback's return value would be
    // checked only for truthiness, the replay would re-use the expired
    // creds, and 401s would loop until the retry budget drained.
    let pendingKitAuthOverride: unknown = undefined;
    // Pre-detect non-replayable bodies so auth retries skip replay when
    // the body would be empty on retry.
    const bodyIsNonReplayable = _isNonReplayableBody(data.body);
    // A keyed request's key and wire body as its first keyed attempt sent them; every later
    // attempt sends exactly these (_keyedReplayOf). keyedUnreplayable: it sent a key with a body
    // that cannot go out twice byte for byte, so it is not retried.
    let keyedReplay: _IKeyedReplay | undefined;
    let keyedUnreplayable = false;
    // A request keyed in its body (IRequestData.idempotencyBodyField) and not by header: the wire
    // body its first attempt sent, which every later attempt sends again (_pinnedWireOf), so a
    // request middleware that rewrites the body cannot send the retry under another key.
    let bodyKeyedWire: { body: unknown; keyed: boolean } | undefined;
    let bodyKeyedUnreplayable = false;
    const keyHeader = data.declaredIdempotencyKeyHeader ?? data.idempotencyKeyHeader;
    // How many times this call has sent the request (ApiError.attempts), and the body keys its
    // errors redact beyond the default names (redactBodyKeys).
    let sends = 0;
    // The outcome of the last failed attempt that may have reached a server (ApiError.outcome).
    let mayHaveRun: 'answered' | 'unknown' | undefined;
    const bodyKeys = this.bodyRedactionKeys(data);
    // The keyed in-progress poll (below): the call's choice, else the client's.
    const keyedInProgressWait = data.keyedInProgressWait ?? this.config.keyedInProgressWait;
    // The most bytes the response body may have (maxResponseBytes): the call's, else the client's.
    const maxResponseBytes = _byteLimit('maxResponseBytes', data.maxResponseBytes, this.config.maxResponseBytes);

    // The session the call is made in (sessionMark).
    const callMark = this.config.sessionMark();
    for (let attempt = 1; attempt <= attemptBudget + 1; attempt++) {
      // No attempt after the first starts once the session moved on: its token would be the next
      // session's, possibly another account's. The error in hand is the answer.
      if (lastError !== undefined && !Object.is(this.config.sessionMark(), callMark)) throw lastError;
      // The token this attempt goes out with: a 401 is about THIS token, which may no longer be
      // the client's by the time the answer arrives.
      const tokenSent = this.config.token;
      const headers = this.buildHeaders(data.headers, isExternalUrl, data.middlewareContext?._kitNamespace);
      // Whose header it is is decided here, before any middleware can change the header maps it is read from.
      const sdkAddedVersion = this.addsClientVersion(data.headers, isExternalUrl);
      if (isExternalUrl) {
        // Every spelling: an exact-case delete would leave a lower-case
        // authorization.
        this.deleteAuthorization(headers, data.headers);
      }
      // No body, nothing to describe: the default JSON content type on an
      // empty DELETE or POST is refused by servers that parse by the type
      // (Fastify answers 400). Parity with stream() and prepareUpgrade(). Every
      // spelling: an exact-case delete would leave a caller-set lower-case
      // content-type.
      if (data.body === undefined) {
        _deleteContentType(headers);
      }

      // Inject pendingKitAuthOverride into middlewareContext on retry so
      // proxy-auth middleware picks up the fresh creds instead of
      // reinjecting the stale ones.
      // The client's credentialHeaders are recorded in it as kitAuth records its own.
      const mergedMiddlewareContext = _withCredentialHeaders((data.middlewareContext || pendingKitAuthOverride !== undefined)
        ? { ...(data.middlewareContext ?? {}), ...(pendingKitAuthOverride !== undefined ? { kitAuth: pendingKitAuthOverride } : {}) }
        : undefined, this.config.credentialHeaders);

      const requestContext: IHttpClientMiddlewareRequestContext = {
        requestId: this.nextRequestId(),
        attempt,
        method: upperMethod,
        path,
        url,
        headers,
        timeoutMs: _keyedAttemptTimeoutMs(timeoutMs, keyedDeadlineAt, Date.now()),
        retries,
        ...(data.query !== undefined ? { query: data.query } : {}),
        ...(data.body !== undefined ? { body: data.body } : {}),
        ...(mergedMiddlewareContext !== undefined ? { middlewareContext: mergedMiddlewareContext } : {}),
      };

      // Wrap applyRequestMiddleware INSIDE the shared try/catch (parity
      // with the browser http-client). A throwing onRequest middleware
      // must flow through applyErrorMiddleware + retry + onError hooks,
      // not bypass them — without this, observability hooks never see
      // request-side middleware failures.
      let middlewareRequest: IHttpClientMiddlewareRequestContext = requestContext;
      // Set once this attempt has an answer: a failure after it (reading the body, a response
      // middleware) is never "the request did not go out", whatever its cause says.
      let answered = false;
      // Set once that answer has a 2xx status: a failure after it, whatever its status, is final
      // for an unkeyed change (_answeredWriteIsFinal). An error status says the change failed.
      let answeredOk = false;
      // Set once this attempt is handed to fetch with a live signal: a failure before it (a
      // request middleware, an abort) provably sent nothing (ApiError.outcome).
      let dispatched = false;
      // Set when a request middleware (or a finalizer) threw: that is its refusal, final (REQUEST_REFUSED).
      let refused = false;

      try {
        // A later attempt of a call the caller aborted (its retry wait ended on the abort) is not
        // sent: the abort is the answer, ABORTED, not the earlier error. Checked again
        // after the request middleware, before the keyed deadline would answer with that error.
        if (lastError !== undefined && data.signal?.aborted === true) throw data.signal.reason;
        middlewareRequest = await this.applyRequestMiddleware(requestContext, data.routeTag, data.skipCallerMiddlewares === true);
        // A middleware that moved a control-plane request to a kit host: the version header stays behind.
        middlewareRequest = this.withoutMovedClientVersion(middlewareRequest, url, sdkAddedVersion);
        // The GET cache is read and written under the request as middleware left it: a middleware
        // may move it to a kit host (never cached) or set its credentials, which key the entry.
        // The method the middleware left is the one sent: a GET it turned into another method is
        // neither read from nor written to the GET cache, and empties it as any change does.
        const sentMethod = middlewareRequest.method.toUpperCase();
        if (isNonMutating && sentMethod !== 'GET' && sentMethod !== 'HEAD' && sentMethod !== 'OPTIONS') this.clearCache();
        // One reading of the fetch options, from the context the middleware left: the entry is keyed
        // with the credentials mode this attempt is sent with.
        const fetchExtras = this.fetchExtrasFor(data, middlewareRequest.method, middlewareRequest.middlewareContext);
        data = _finalWhenSent(data, middlewareRequest.url);
        if (middlewareRequest.timeoutMs !== timeoutMs) mayRepeatOnNewConnection = false; // a middleware chose the limit
        // A final call (a GET with an effect, x-non-idempotent) is never answered from the cache, nor stored in it.
        // Neither is a part of a file (Range): the address does not say which part it is.
        const partial = Object.keys(middlewareRequest.headers).some((name) => name.toLowerCase() === 'range');
        const clearedBefore = this.cacheCleared;
        const cacheKey = isGet && sentMethod === 'GET' && requestCache && !partial && data.responseIsFinal !== true && this.credentialScope(middlewareRequest.url) === 'api'
          // The fetch credentials mode too: an answer fetched with the browser's cookies is not one
          // fetched without them.
          ? `${sentMethod}:${hashIdentity((tokenSent ?? '') + '|' + hashAuthHeaders(middlewareRequest.headers, undefined, this.config.credentialHeaders))}:${fetchExtras?.credentials ?? ''}:${cacheShape}:${middlewareRequest.url}`
          : undefined;
        if (cacheKey !== undefined && this.cache.has(cacheKey)) {
          const entry = this.cache.get(cacheKey)!;
          if (Date.now() - entry.timestamp < ttl) {
            return entry.data as T;
          }
          this.cache.delete(cacheKey);
        }
        if (isVerbose) {
          // Route through _redactUrl so HTTP_VERBOSE never dumps
          // tokens/apikeys/ssh_passwords in query strings or userinfo.
          _diag(`[HttpClient] ${middlewareRequest.method} ${_redactUrl(middlewareRequest.url, this.redactedFieldNames(_credentialQueryParamsOf(middlewareRequest.middlewareContext), bodyKeys))} (attempt ${attempt}/${retries + 1})`);
        }
        let wire = _wireBody(middlewareRequest.body, middlewareRequest.headers, data.jsonStringBody);
        if (keyedReplay !== undefined) {
          middlewareRequest = { ...middlewareRequest, headers: _withKeyedReplayHeader(middlewareRequest.headers, keyHeader!, keyedReplay) };
          wire = keyedReplay.body;
        } else if (!keyedUnreplayable && _sendsIdempotencyKey(middlewareRequest.headers, keyHeader)) {
          // A form goes out as bytes encoded once, under their boundary (_encodedFormOf).
          const form = await _encodedFormOf(wire);
          keyedReplay = _keyedReplayOf(middlewareRequest.headers, keyHeader, form?.body ?? wire, _stringifyBody, form?.contentType);
          if (keyedReplay === undefined) keyedUnreplayable = true;
          else {
            wire = keyedReplay.body;
            if (keyedReplay.contentType !== undefined) {
              middlewareRequest = { ...middlewareRequest, headers: _withKeyedReplayHeader(middlewareRequest.headers, keyHeader!, keyedReplay) };
            }
          }
        }
        if (keyedReplay === undefined && !keyedUnreplayable) {
          if (bodyKeyedWire !== undefined) {
            wire = bodyKeyedWire.body;
          } else if (!bodyKeyedUnreplayable && _bodyCarriesIdempotencyKey(middlewareRequest.body, data.idempotencyBodyField)) {
            bodyKeyedWire = _pinnedWireOf(wire, _stringifyBody, data.idempotencyBodyField);
            if (bodyKeyedWire === undefined) bodyKeyedUnreplayable = true;
            else wire = bodyKeyedWire.body;
          }
        }
        // This body's expected length (none for a form, encoded or not), and the keyed deadline
        // (_attemptRequest).
        if (lastError !== undefined && data.signal?.aborted === true) throw data.signal.reason;
        middlewareRequest = _attemptRequest(middlewareRequest, keyedReplay?.contentType !== undefined ? undefined : wire, data.expectedLengthHeader, keyedDeadlineAt, lastError);
        const startedAt = Date.now();
        // fetch rejects an already-aborted signal before it sends anything.
        if (data.signal?.aborted !== true) {
          dispatched = true;
          sends += 1;
        }
        const received = await this.sendConfined(
          middlewareRequest.method,
          middlewareRequest.url,
          middlewareRequest.headers,
          wire,
          middlewareRequest.timeoutMs,
          data.signal,
          data.redirect,
          middlewareRequest.middlewareContext,
          // Follow redirects here, where a failure after an answered hop is marked, whenever
          // "never dispatched" would send the request again where shouldRetry otherwise would not.
          data.responseIsFinal === true || !_IDEMPOTENT_METHODS.includes(middlewareRequest.method.toUpperCase()),
          fetchExtras
        );
        answered = true;
        answeredOk = received.ok;
        // The body is read inside the caller's signal and the timeout; the
        // transport lets go of both once the headers are in.
        // An operation's own long deadline (timeoutFloorMs, up to 12 h) is for its work. An answer that
        // says its length is finished: silence in the middle of it is a dead line, given up after 5 minutes.
        // Only after a success, which is never sent again: a change cut off in its error answer would be.
        const quietMs = received.ok && middlewareRequest.timeoutMs === timeoutMs && timeoutMs > requestedTimeoutMs && received.headers.has('content-length')
          ? Math.min(timeoutMs, Math.max(requestedTimeoutMs, 300_000))
          : middlewareRequest.timeoutMs;
        const chunks = await this.readBufferedBody(received, data.signal, quietMs, startedAt, maxResponseBytes);
        const response = this.replayResponse(received, chunks);

        if (!response.ok) {
          throw await this.buildApiErrorFromResponse(response, middlewareRequest, { attempts: sends, bodyKeys });
        }

        // A HEAD answer is its headers (size, modification time, ETag); the
        // body parser can only say null.
        const parsedResult = upperMethod === 'HEAD' && responseType === 'auto'
          ? _headerRecord(response.headers)
          : await this.parseResponseBody(response, responseType, upperMethod, data.losslessIntegers === true, data.answersJson === true);
        const normalized = rawResponse
          ? (parsedResult as T)
          : this.normalizeResponseEnvelope(
              parsedResult,
              response.status,
              response.statusText,
              data.bodyAsData === true,
              data.answersEtag === true ? response.headers.get('etag') : null
            ) as T;

        const middlewareResponse = await this.applyResponseMiddleware<T>({
          ...middlewareRequest,
          response: this.replayResponse(received, chunks),
          data: normalized,
          ...((data.captureRawBody ?? this.config.captureRawBody) ? { rawBody: this.joinChunks(chunks) } : {}),
        }, data.skipCallerMiddlewares === true);

        const result = middlewareResponse.data;

        // A read that began before a change was done may hold what was there before it.
        if (sentMethod !== 'GET' && sentMethod !== 'HEAD' && sentMethod !== 'OPTIONS') this.clearCache();
        if (cacheKey !== undefined && clearedBefore === this.cacheCleared) {
          // LRU eviction: Map iteration preserves insertion order, so the
          // first key is the oldest entry we haven't re-inserted.
          if (this.cache.size >= _NODE_CACHE_MAX_ENTRIES) {
            const oldest = this.cache.keys().next();
            if (!oldest.done) this.cache.delete(oldest.value);
          }
          this.cache.set(cacheKey, {
            data: result,
            timestamp: Date.now(),
          });
        }

        return result;
      } catch (error) {
        if (!isNonMutating) this.clearCache(); // it may have been done all the same
        // A refusal by request middleware is the call's answer, never a failure to retry: running
        // the middleware again would only ask it the same question (unless the caller aborted).
        // applyRequestMiddleware marks the request it refused (_requestRefusals); it is read here, not in a try of its own
        // around the call, so a request middleware failure stays inside this block with the send.
        refused = _requestRefusals.has(requestContext) && data.signal?.aborted !== true;
        // No replay of any kind follows a refusal, or the answer to a step-up resend (it carries the one-time code).
        const noReplay = refused || stepUpSent;
        let apiError = refused
          ? this.requestRefusedError(error, middlewareRequest, { attempts: sends, bodyKeys, mayHaveRun })
          : this.toApiError(error, middlewareRequest, data.signal, { answered, dispatched, attempts: sends, bodyKeys, mayHaveRun });
        lastError = apiError;
        if (apiError.outcome === 'answered' || apiError.outcome === 'unknown') mayHaveRun = apiError.outcome;

        // An error-middleware throw must NOT replace the normalized
        // apiError. Swallow its failure so consumers always see the real
        // error from the request path.
        try {
          await this.applyErrorMiddleware({
            ...middlewareRequest,
            error: apiError,
          }, data.skipCallerMiddlewares === true);
        } catch (mwErr) {
          const msg = mwErr instanceof Error ? mwErr.message : String(mwErr);
          _diag('[HttpClient] error-middleware threw (suppressed to preserve original error):', msg);
        }

        // Every decision below reads the request as it was dispatched: a request middleware may
        // have sent it to another destination (an API path to a kit host, whose 401 is the
        // script's answer, not the account token's), with another method (a GET made a POST
        // that ran) or with another body (one that cannot be sent twice).
        const sentMethod = middlewareRequest.method.toUpperCase();
        const sentExternal = middlewareRequest.url === url
          ? isExternalUrl
          : this.isExternalDestination(_isFullUrl(middlewareRequest.url), middlewareRequest.url);
        const sentNonReplayable = bodyIsNonReplayable || keyedUnreplayable || bodyKeyedUnreplayable || _isNonReplayableBody(middlewareRequest.body);
        const sentKeyed = _sendsIdempotencyKey(middlewareRequest.headers, keyHeader)
          || bodyKeyedWire?.keyed === true;

        // The ways back into this loop, and what each does with responseIsFinal:
        //   a. 401, API scope, token already replaced  -> replay once, same session only (below)
        //   b. 401, API scope, token refreshed         -> replay once (below)
        //   c. 401, kit host, onKitAuthExpired         -> replay once; NOT for responseIsFinal
        //   d. shouldRetry(): status, network, RETRY_SAFE_CODES -> honours responseIsFinal itself
        //   e. onError returned true                   -> refused when responseIsFinal
        // a and b replay a responseIsFinal request on purpose: the API's auth layer answers
        // the 401 before any handler runs. Each happens at most once per call, and only with a
        // NEW token in hand. c does not: on a kit host the 401 may be the script's own answer,
        // given after it did its work, so the renewed auth is stored (onKitAuthExpired ran) and
        // the 401 goes back to the caller, who decides whether to send the request again.
        // A 401 a response middleware threw after a 2xx answer is not the server refusing the
        // token: the change was made, so neither auth branch sends it again (_answeredWriteIsFinal).
        const answeredFinal = _answeredWriteIsFinal(sentMethod, answeredOk, sentKeyed);
        // A call whose session has since been replaced or ended (sessionMark) is neither replayed
        // nor refreshed: the token now in hand is the other session's, possibly another account's.
        // Its 401 is the answer.
        const sameSession = Object.is(this.config.sessionMark(), callMark);
        // On a kit client every request goes to a kit: like c, its 401 may come after the work was
        // done, so a responseIsFinal request is not replayed there either.
        const kitAnswerIsFinal = this.config.target === 'kit' && data.responseIsFinal === true;
        // A 401 that refuses a proof the request itself carried (a wrong password or two-factor code given for a sensitive
        // action) is not a refused token: the sign-in is still good. Neither a refresh nor a replay follows (a resend
        // would spend another attempt of the same budget). The CLI's list (render.ts PROOF_REFUSAL_CODES).
        const proofRefused = apiError.status === 401 && typeof apiError.code === 'string'
          && ['INVALID_OTP_CODE', 'CURRENT_PASSWORD_INCORRECT', 'OTP_REQUIRED', 'ACCOUNT_CHANGED'].includes(apiError.code);
        if (authRetryEnabled && !authRetried && !noReplay && apiError.status === 401 && !proofRefused && !sentExternal && !kitAnswerIsFinal && !sentNonReplayable && !answeredFinal && sameSession) {
          // The token that was refused has already been replaced: a sibling request's refresh
          // landed while this one was in flight. Replay with the current token; refreshing again
          // would spend a second refresh call (and, on a server that rotates the refresh token,
          // invalidate the pair the sibling just stored). A burst of 20 requests at expiry made
          // 2-3 refresh calls for this reason: the in-flight promise only joins the 401s that
          // arrive while the refresh is still running.
          if (typeof tokenSent === 'string' && tokenSent.length > 0
              && typeof this.config.token === 'string' && this.config.token.length > 0
              && this.config.token !== tokenSent) {
            authRetried = true;
            attempt -= 1;
            continue;
          }
          const refreshedToken = await this.tryRefreshToken(apiError);
          // A refresh that ended after the session changed brought back the old session's token.
          if (refreshedToken && Object.is(this.config.sessionMark(), callMark) && this.config.acceptRefreshedToken(refreshedToken)) {
            this.setToken(refreshedToken);
            authRetried = true;
            // Do not consume retry budget for auth recovery replay.
            attempt -= 1;
            continue;
          }
        }

        let renewedNotReplayed: ApiError | undefined;
        if (!kitAuthRetried && !noReplay && apiError.status === 401 && sentExternal
            && middlewareRequest.middlewareContext?._kitNamespace
            && this.config.onKitAuthExpired
            && !sentNonReplayable && !answeredFinal) {
          try {
            const ns = middlewareRequest.middlewareContext._kitNamespace as string;
            const newAuth = await this.config.onKitAuthExpired(ns, apiError);
            if (newAuth && data.responseIsFinal === true) {
              renewedNotReplayed = new ApiError({
                message: apiError.message + ' (kit auth was renewed; the request was not repeated because it may have run)',
                status: apiError.status,
                ...(apiError.code !== undefined ? { code: apiError.code } : {}),
                ...(apiError.url !== undefined ? { url: apiError.url } : {}),
                ...(apiError.method !== undefined ? { method: apiError.method } : {}),
                ...(apiError.request !== undefined ? { request: apiError.request } : {}),
                response: apiError.response,
                cause: apiError,
                ..._attemptFactsOf(apiError),
              });
            } else if (newAuth) {
              // Actually apply the returned auth for the next attempt.
              // Without this the branch sets kitAuthRetried + continues
              // with no hint to the middleware that credentials changed,
              // so the retry replays with the same expired creds.
              pendingKitAuthOverride = newAuth;
              kitAuthRetried = true;
              // Do not consume retry budget for auth recovery replay.
              attempt -= 1;
              continue;
            }
          } catch (cbErr) {
            // Callback failure: the caller-facing error stays as the
            // original apiError (we don't want the callback's error to
            // clobber the 401), but surface the callback failure via
            // _diag so observability isn't black-boxed.
            const msg = cbErr instanceof Error ? cbErr.message : String(cbErr);
            _diag('[HttpClient] onKitAuthExpired callback failed:', msg);
          }
          if (renewedNotReplayed) throw renewedNotReplayed;
        }

        // Two-factor step-up (onStepUp): the server refused before it changed anything, so the same
        // request goes once more with the code the hook returns, merged into the body. No retry spent.
        // A 400 a response middleware threw after a 2xx is not that refusal: the change was made.
        if (!stepUpTried && !noReplay && this.config.onStepUp && data.stepUpField !== undefined
            && apiError.status === 400 && apiError.code === 'OTP_REQUIRED'
            && !sentExternal && !sentNonReplayable && !sentKeyed && !answeredFinal
            // A body-optional route sent with no body (getAuthCode(domain)) gets one that holds just the code.
            && (data.body === undefined || (_isPlainBody(data.body) && !_hasText((data.body as Record<string, unknown>)[data.stepUpField])))) {
          stepUpTried = true;
          let otp: string | null | undefined;
          try {
            otp = await this.config.onStepUp(apiError);
          } catch (cbErr) {
            // The hook handles the one-time code: its error text could hold it, so only the error name is logged.
            _diag('[HttpClient] onStepUp callback failed:', cbErr instanceof Error ? cbErr.name : 'non-Error');
          }
          if (typeof otp === 'string' && otp.length > 0) {
            data = { ...data, body: { ...((data.body ?? {}) as Record<string, unknown>), [data.stepUpField]: otp } };
            stepUpSent = true;
            attempt -= 1;
            continue;
          }
        }

        // The server is still running this key's first request: ask again after its Retry-After
        // with the same key and body (keyedReplay); the answer is the first request's. No retry spent.
        // Never for a request that must not go twice. An abort ends the wait (at once if it came
        // first), and the next attempt fails as an aborted request does.
        if (keyedInProgressWait && keyedReplay !== undefined && sentKeyed && !sentNonReplayable && !noReplay && data.responseIsFinal !== true) {
          const pollMs = _keyedInProgressWaitMs(apiError, apiError.retryAfterMs,
            Math.max(Date.now() - callStartedAt, keyedInProgressWaitedMs), timeoutMs);
          if (pollMs !== undefined) {
            keyedInProgressWaitedMs += pollMs;
            if (keyedDeadlineAt === undefined) keyedDeadlineAt = callStartedAt + _keyedInProgressLimitMs(timeoutMs);
            await this.sleep(pollMs, data.signal);
            attempt -= 1;
            continue;
          }
        }

        // Match browser http-client: both status-retry and onError-retry
        // skip replay when the body is a single-consumption stream.
        if (mayRepeatOnNewConnection && !noReplay && data.responseIsFinal !== true && ['GET', 'HEAD'].includes(sentMethod) && _KEPT_CONNECTION_DEAD.has(apiError.cause as object)) {
          mayRepeatOnNewConnection = false;
          // Does not consume the retry budget, and needs no wait: the connection was at fault.
          attempt -= 1;
          continue;
        }
        // A kit still starting gets the longer default budget (kitStartingWaitMs).
        const kitStarting = retryByDefault && kitStartingWaitMs > 0 && data.responseIsFinal !== true && !noReplay && isKitStarting(apiError);
        if (!noReplay && attempt <= (kitStarting ? attemptBudget : retries) && !sentNonReplayable && this.shouldRetry(apiError, sentMethod, retryOnStatuses, data.responseIsFinal === true, retryByDefault, sentKeyed, answered, answeredOk)) {
          const retryAfterMs = apiError.retryAfterMs;
          let delayMs = this.getRetryDelayMs(retryDelayMs, attempt, retryAfterMs);
          if (kitStarting && retryAfterMs === undefined) delayMs = Math.min(delayMs, _KIT_STARTING_MAX_DELAY_MS);
          // The default policy waits at most _DEFAULT_RETRY_WAIT_CAP_MS in all. A wait past it
          // (a long Retry-After) ends the retries: sending sooner than the server asked is not
          // honouring it.
          // An abort ends this wait, and the hook's below, at once: the next attempt then fails as
          // an aborted request does, before anything is sent.
          if ((!retryByDefault || retryWaitedMs + delayMs <= (kitStarting ? kitStartingWaitMs : _DEFAULT_RETRY_WAIT_CAP_MS))
            && !_keyedDeadlinePassed(keyedDeadlineAt, Date.now(), delayMs)) {
            retryWaitedMs += delayMs;
            await this.sleep(delayMs, data.signal);
            continue;
          }
        }
        // The kit-starting wait ran out on a request it covered: say so, with a code to match.
        if (kitStarting && !sentNonReplayable && this.shouldRetry(apiError, sentMethod, retryOnStatuses, false, true, sentKeyed, answered, answeredOk)) {
          apiError = new ApiError({
            message: kitNotReadyMessage(retryWaitedMs),
            status: apiError.status,
            code: _KIT_NOT_READY,
            ...(apiError.url !== undefined ? { url: apiError.url } : {}),
            ...(apiError.method !== undefined ? { method: apiError.method } : {}),
            ...(apiError.request !== undefined ? { request: apiError.request } : {}),
            response: apiError.response,
            cause: apiError,
            ..._attemptFactsOf(apiError),
          });
        }

        // Invoke onError on every failure that gets here (terminal ones included)
        // so observability hooks see the final outcome; a failure resent above,
        // and a call that ends during its wait, do not (see the onError doc). shouldRetry result
        // still controls whether we actually replay; onError is
        // informational unless it returns true AND we still have retry
        // budget AND the body can be replayed.
        if (this.config.onError) {
          try {
            const shouldRetry = await this.config.onError(apiError);
            // The hook asks; it does not overrule responseIsFinal. An answer (or a lost
            // connection) from a handler that is arbitrary code may follow a run, and a
            // hook that returns true for every error would run an exec script twice on its 500.
            // The one replay such a request may have, never dispatched, was taken above.
            // Nor does it spend the default budget.
            // A caller's abort is never replayed: its signal stays aborted.
            const callerAborted = apiError.status === 0 && apiError.code === 'ABORTED';
            const hookDelayMs = this.getRetryDelayMs(retryDelayMs, attempt);
            // Nor does it replay a change the server answered with success (_answeredWriteIsFinal).
            // Nor a refusal whose code says the change may have been made (RETRY_FINAL_CODES): the caller reads first.
            const finalCode = apiError.status > 0 && typeof apiError.code === 'string' && RETRY_FINAL_CODES.includes(apiError.code);
            if (shouldRetry && attempt <= retries && !sentNonReplayable && !noReplay && apiError.code !== _RESPONSE_TOO_LARGE && data.responseIsFinal !== true && !retryByDefault && !callerAborted && !finalCode
              && !_answeredWriteIsFinal(sentMethod, answeredOk, sentKeyed)
              && !_keyedDeadlinePassed(keyedDeadlineAt, Date.now(), hookDelayMs)) {
              await this.sleep(hookDelayMs, data.signal);
              continue;
            }
          } catch (cbErr) {
            // Log suppressed middleware error for observability.
            const msg = cbErr instanceof Error ? cbErr.message : String(cbErr);
            _diag('[HttpClient] onError callback threw:', msg);
          }
        }

        throw apiError;
      }
    }

    throw lastError ?? new ApiError({ message: 'Request failed without error context' });
  }

  async get<T = unknown>(path: string, data: IRequestData = {}): Promise<T> {
    return this.request<T>('GET', path, data);
  }

  async post<T = unknown>(path: string, data: IRequestData = {}): Promise<T> {
    return this.request<T>('POST', path, data);
  }

  async put<T = unknown>(path: string, data: IRequestData = {}): Promise<T> {
    return this.request<T>('PUT', path, data);
  }

  async patch<T = unknown>(path: string, data: IRequestData = {}): Promise<T> {
    return this.request<T>('PATCH', path, data);
  }

  async delete<T = unknown>(path: string, data: IRequestData = {}): Promise<T> {
    return this.request<T>('DELETE', path, data);
  }

  async head<T = unknown>(path: string, data: IRequestData = {}): Promise<T> {
    return this.request<T>('HEAD', path, data);
  }

  async options<T = unknown>(path: string, data: IRequestData = {}): Promise<T> {
    return this.request<T>('OPTIONS', path, data);
  }

  async mkcol<T = unknown>(path: string, data: IRequestData = {}): Promise<T> {
    return this.request<T>('MKCOL', path, data);
  }

  async copy<T = unknown>(path: string, data: IRequestData = {}): Promise<T> {
    return this.request<T>('COPY', path, data);
  }

  async move<T = unknown>(path: string, data: IRequestData = {}): Promise<T> {
    return this.request<T>('MOVE', path, data);
  }

  async lock<T = unknown>(path: string, data: IRequestData = {}): Promise<T> {
    return this.request<T>('LOCK', path, data);
  }

  async unlock<T = unknown>(path: string, data: IRequestData = {}): Promise<T> {
    return this.request<T>('UNLOCK', path, data);
  }

  async propfind<T = unknown>(path: string, data: IRequestData = {}): Promise<T> {
    return this.request<T>('PROPFIND', path, data);
  }

  async proppatch<T = unknown>(path: string, data: IRequestData = {}): Promise<T> {
    return this.request<T>('PROPPATCH', path, data);
  }

  async checkauth<T = unknown>(path: string, data: IRequestData = {}): Promise<T> {
    return this.request<T>('CHECKAUTH', path, data);
  }

  /**
   * Streaming seam — issue one request through the SAME injected transport,
   * URL builder and header/auth policy as request(), and hand back the raw
   * Response with its body UNDRAINED so the caller can read response.body
   * incrementally (SSE, chunked NDJSON, large downloads).
   *
   * Deliberately outside the retry / cache / envelope machinery: a stream is
   * consumed once, so replaying it is not meaningful and normalising it would
   * force a full buffer. A non-2xx response IS read here (at most 64 KiB,
   * bounded by the caller's signal and the timeout) and raised as an ApiError,
   * so callers only ever receive a readable stream.
   *
   * Cancellation is the caller's data.signal, and it keeps working after the
   * headers arrive: aborting then cancels the body and makes a pending read
   * reject. data.timeoutMs bounds the time to RESPONSE HEADERS only, never
   * the lifetime of the stream — pass timeoutMs: 0 to opt out of the header
   * budget entirely.
   *
   * Request middleware runs exactly as it does for request(): kit credentials
   * (kitAuth on withComputer()) are injected by middleware, so a stream that
   * skipped it reached a permission-guarded kit with no credentials. Error
   * middleware sees a non-2xx. Response middleware does not run: it receives
   * a parsed body, and a stream has none to give it.
   */
  async stream(
    method: string,
    path: string,
    data: IRequestData = {}
  ): Promise<Response> {
    _refuseUnsendableBody(data.body);
    const upperMethod = method.toUpperCase();
    const isFullUrl = _isFullUrl(path);
    const url = isFullUrl
      ? this.buildUrlFromFull(path, data.query)
      : this.buildUrl(path, data.query);
    const isExternalUrl = this.isExternalDestination(isFullUrl, url);

    const headers = this.buildHeaders(data.headers, isExternalUrl, data.middlewareContext?._kitNamespace);
    // Whose header it is is decided here, before any middleware can change the header maps it is read from.
    const sdkAddedVersion = this.addsClientVersion(data.headers, isExternalUrl);
    if (isExternalUrl) {
      this.deleteAuthorization(headers, data.headers);
    }
    // A GET/HEAD stream has no body; the default JSON content type would be
    // a lie on the wire.
    if (data.body === undefined) {
      _deleteContentType(headers);
    }

    const requestedTimeoutMs = data.timeoutMs ?? this.config.timeout;
    // A deadline below the call's floor (timeoutFloorMs) is raised to it; 0 (none) stays none.
    const timeoutMs = typeof data.timeoutFloorMs === 'number' && Number.isFinite(data.timeoutFloorMs) && requestedTimeoutMs > 0
      ? Math.max(requestedTimeoutMs, data.timeoutFloorMs)
      : requestedTimeoutMs;
    const streamContext = _withCredentialHeaders(data.middlewareContext, this.config.credentialHeaders);
    const initialContext: IHttpClientMiddlewareRequestContext = {
      requestId: this.nextRequestId(),
      attempt: 1,
      method: upperMethod,
      path,
      url,
      headers,
      timeoutMs,
      retries: 0,
      ...(data.query !== undefined ? { query: data.query } : {}),
      ...(data.body !== undefined ? { body: data.body } : {}),
      ...(streamContext !== undefined ? { middlewareContext: streamContext } : {}),
    };
    // Opening the stream fails the way request() fails: a throwing request
    // middleware, a transport error, a refused connection or the header
    // timeout reaches the caller as an ApiError (status 0, redacted request
    // context, the original on cause), after error middleware saw it. It
    // escaped as a raw TypeError before, so an isApiError() catch that handled
    // the same failure on a plain GET missed it on a stream.
    let requestContext = initialContext;
    let response: Response;
    // As in request(): whether the stream's one attempt was handed to fetch, and the body keys
    // its errors redact.
    let dispatched = false;
    const bodyKeys = this.bodyRedactionKeys(data);
    try {
      requestContext = this.withoutMovedClientVersion(
        await this.applyRequestMiddleware(initialContext, data.routeTag, data.skipCallerMiddlewares === true), url, sdkAddedVersion
      );
      const wire = _wireBody(requestContext.body, requestContext.headers, data.jsonStringBody);
      // The length of the body that goes out, after middleware (see _withExpectedLength).
      if (data.expectedLengthHeader !== undefined) {
        requestContext = { ...requestContext, headers: _withExpectedLength(requestContext.headers, data.expectedLengthHeader, wire) };
      }
      if (data.signal?.aborted !== true) dispatched = true;
      response = await this.sendConfined(
        requestContext.method,
        requestContext.url,
        requestContext.headers,
        wire,
        requestContext.timeoutMs,
        data.signal,
        data.redirect,
        requestContext.middlewareContext,
        false,
        this.fetchExtrasFor(data, requestContext.method)
      );
    } catch (error) {
      // A request middleware that threw refused the stream (REQUEST_REFUSED), as it refuses request(); the
      // caller's abort keeps its own error.
      const streamRefused = _requestRefusals.has(initialContext) && data.signal?.aborted !== true;
      const openError = streamRefused
        ? this.requestRefusedError(error, requestContext, { attempts: 0, bodyKeys })
        : this.toApiError(error, requestContext, data.signal, { dispatched, attempts: dispatched ? 1 : 0, bodyKeys });
      try {
        await this.applyErrorMiddleware({ ...requestContext, error: openError }, data.skipCallerMiddlewares === true);
      } catch {
        // Middleware errors must not mask the original error
      }
      throw openError;
    }

    if (!response.ok) {
      // Bounded: an error body that never ends cannot hang here past the
      // abort or the timeout, and error middleware still runs.
      const errorResponse = await this.boundedErrorResponse(response, data.signal, requestContext.timeoutMs);
      const error = await this.buildApiErrorFromResponse(errorResponse, requestContext, { attempts: 1, bodyKeys });
      // An HTTP error answer that is not an event stream: streamEvents raises it as built here,
      // as the request path does (_httpErrorAnswers).
      const answerType = (response.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
      if (response.status >= 400 && answerType !== 'text/event-stream') _httpErrorAnswers.add(error);
      try {
        await this.applyErrorMiddleware({ ...requestContext, error }, data.skipCallerMiddlewares === true);
      } catch {
        // Middleware errors must not mask the original API error
      }
      throw error;
    }

    return data.signal && response.body
      ? this.abortableResponse(response, data.signal)
      : response;
  }

  /**
   * The same response, with a body that a later abort still reaches.
   *
   * The transport stops forwarding the caller's signal once the headers arrive
   * (its own timeout must not cut a live stream), so an abort after that point
   * reached nothing: a consumer parked in read() waited forever and the
   * connection stayed open. This wrapper cancels the source body and
   * makes the consumer's pending read reject with the abort reason.
   */
  private abortableResponse(response: Response, signal: AbortSignal): Response {
    const source = response.body!.getReader();
    let settled = false;
    let onAbort: (() => void) | undefined;
    const detach = (): void => {
      if (onAbort) {
        signal.removeEventListener('abort', onAbort);
        onAbort = undefined;
      }
    };
    // Every exit releases the source reader, so the transport's body is left
    // unlocked, as streamEvents() leaves it.
    const release = (): void => {
      try {
        source.releaseLock();
      } catch {
        // Already released; nothing to do.
      }
    };
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        onAbort = (): void => {
          detach();
          if (!settled) {
            settled = true;
            let reason: unknown = signal.reason;
            if (reason === undefined) {
              const aborted = new Error('The stream was aborted');
              aborted.name = 'AbortError';
              reason = aborted;
            }
            controller.error(reason);
          }
          void source.cancel(signal.reason).catch(() => undefined);
          release();
        };
        if (signal.aborted) {
          onAbort();
        } else {
          signal.addEventListener('abort', onAbort, { once: true });
        }
      },
      async pull(controller) {
        try {
          const chunk = await source.read();
          if (settled) return;
          if (chunk.done) {
            settled = true;
            detach();
            release();
            controller.close();
            return;
          }
          controller.enqueue(chunk.value);
        } catch (error) {
          if (settled) return;
          settled = true;
          detach();
          release();
          controller.error(error);
        }
      },
      cancel(reason) {
        settled = true;
        detach();
        const cancelling = source.cancel(reason);
        release();
        return cancelling;
      },
    });
    const wrapped = new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
    // Response.url cannot be passed to the constructor; keep the original so
    // error messages still name the real endpoint.
    Object.defineProperty(wrapped, 'url', { value: response.url });
    return wrapped;
  }

  /**
   * A non-2xx response with its body read to at most 64 KiB, within the
   * caller's signal and the request timeout (5 s when the timeout is 0), so
   * building the ApiError cannot hang on a body that never ends.
   * An abort surfaces as the abort, not as a protocol error.
   */
  private async boundedErrorResponse(
    response: Response,
    signal: AbortSignal | undefined,
    timeoutMs: number
  ): Promise<Response> {
    const body = response.body;
    if (!body || response.status === 204 || response.status === 205 || response.status === 304) {
      return response;
    }
    const reader = body.getReader();
    const stop = (): void => {
      void reader.cancel().catch(() => undefined);
    };
    const budgetMs = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 5000;
    const timer = setTimeout(stop, budgetMs);
    if (signal) {
      if (signal.aborted) {
        stop();
      } else {
        signal.addEventListener('abort', stop, { once: true });
      }
    }
    const limit = 65536;
    const chunks: Uint8Array[] = [];
    let taken = 0;
    try {
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        const room = limit - taken;
        if (chunk.value.length >= room) {
          chunks.push(chunk.value.subarray(0, room));
          taken = limit;
          break;
        }
        chunks.push(chunk.value);
        taken += chunk.value.length;
      }
    } catch {
      // A body that fails mid-read still yields what arrived.
    } finally {
      clearTimeout(timer);
      if (signal) {
        signal.removeEventListener('abort', stop);
      }
      stop();
      try {
        reader.releaseLock();
      } catch {
        // A read still settling holds the lock; nothing to do.
      }
    }
    if (signal && signal.aborted) {
      if (signal.reason !== undefined) throw signal.reason;
      const aborted = new Error('The stream was aborted');
      aborted.name = 'AbortError';
      throw aborted;
    }
    const bytes = new Uint8Array(taken);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    const bounded = new Response(bytes, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
    Object.defineProperty(bounded, 'url', { value: response.url });
    return bounded;
  }

  /**
   * Incremental event stream.
   *
   * Issues one request through `stream()` (same injected transport, URL
   * builder, auth policy and non-2xx handling) and yields each server-sent
   * event as it arrives. Nothing is buffered beyond one partial frame, so a
   * stream that never ends is consumed in constant memory — the ordinary
   * request path awaits the whole body and would never return on one.
   *
   * Laziness is deliberate: the request is issued on the first iteration, not
   * at the call. A caller that builds the iterable and drops it issues no
   * request at all.
   *
   * Cancellation: pass `options.signal` (or `data.signal`). Aborting cancels
   * the body reader and the iteration throws. Leaving the loop with `break`,
   * `return` or a thrown error cancels the reader too, through the generator's
   * `finally`.
   *
   * Replay: `options.since` is sent as the `Last-Event-ID` request header, or
   * as a query parameter when `options.sinceParam` names one. Every yielded
   * event carries back the server's cursor as `seq`/`id`, so a consumer
   * resumes by passing the last one it saw.
   *
   * Termination: an event named `end` is yielded and then ends the iteration
   * — the hoody-agent gateway writes it when a session closes, and a consumer
   * that only watched for the socket to drop would otherwise hang until the
   * read timed out.
   *
   * Turn end: with `options.turnEnd` the stream also ends after the frame
   * that ends its own turn or the session; see IStreamTurnEnd. A body still
   * open when such a frame or an `end` frame arrives is closed before that
   * frame is yielded.
   *
   * A non-2xx never yields: `stream()` drains it and raises `ApiError`, a
   * 4xx or 5xx with the server's code, message and body, as the request path
   * does. Neither does a 2xx whose content-type is not `text/event-stream`: it
   * raises `ApiError` with code `NOT_AN_EVENT_STREAM` and the HTTP status.
   * That error holds only a fixed code, a fixed sentence and the status;
   * the server's body (for example a 202 job ack) goes to
   * `options.onDiagnostic` (or the client's `onStreamDiagnostic`), with the
   * original error.
   *
   * Response: `stream.response` resolves with the accepted stream's status
   * and headers before the first event is yielded, and carries the headers
   * `options.documentedHeaders` names on `documented`; see IEventStream.
   *
   * Typed frames: with `options.declaredEvents` each frame also carries its
   * parsed `data` and `declared`, and `TEvent` (an ITypedStreamEvent) types
   * them; see ITypedStreamEvent.
   */
  streamEvents<TDocumented extends object = Record<never, string>, TEvent extends IStreamEvent = IStreamEvent>(
    method: string,
    path: string,
    data: IRequestData = {},
    options: IStreamEventsOptions = {}
  ): IEventStream<TDocumented, TEvent> {
    // A bad budget is refused before anything is opened (a stream cut short by it would otherwise leave the response unread).
    _byteLimit('maxStreamBytes', options.maxStreamBytes);
    let settled = false;
    // The accepted response's status, once accept() has resolved response.
    let acceptedStatus: number | undefined;
    let resolveResponse: (value: IStreamResponse<TDocumented>) => void = () => undefined;
    let rejectResponse: (reason: unknown) => void = () => undefined;
    const response = new Promise<IStreamResponse<TDocumented>>((resolve, reject) => {
      resolveResponse = resolve;
      rejectResponse = reject;
    });
    // The iteration raises every failure itself, so a caller that never reads
    // response must not see it reported as an unhandled rejection.
    response.catch(() => undefined);
    // Built in full before anything is settled: when reading a documented
    // header throws, response is still open, and the iteration's error
    // (raised through next()) rejects it.
    const accept = (accepted: Response): void => {
      if (settled) return;
      const documented: Record<string, string> = {};
      for (const [name, header] of Object.entries(options.documentedHeaders ?? {})) {
        const value = accepted.headers.get(header);
        if (value !== null) documented[name] = value;
      }
      const value: IStreamResponse<TDocumented> = { status: accepted.status, headers: accepted.headers, documented: documented as TDocumented };
      settled = true;
      acceptedStatus = accepted.status;
      resolveResponse(value);
    };
    const refuse = (reason: unknown): void => {
      if (settled) return;
      settled = true;
      rejectResponse(reason);
    };
    const closedError = (): Error => _streamError('StreamClosedError', 'The event stream was closed before a response was accepted');
    // Every error the iteration raises is replaced by a fixed-text one; the
    // original goes only to onDiagnostic, which must not break the stream.
    const diagnostic = options.onDiagnostic ?? this.config.onStreamDiagnostic;
    const toStreamError = (error: unknown): unknown => {
      const clean = _toStreamError(error, acceptedStatus);
      if (clean !== error && diagnostic) {
        try {
          diagnostic(error);
        } catch {
          // A failing diagnostic sink is not the stream's error.
        }
      }
      return clean;
    };
    // Lets return() and throw() cancel the body under a read in flight. A
    // generator queues return() behind a pending next(), so after
    // `await stream.response` (which starts the first read) a close on an
    // idle stream would wait for a frame that may never come.
    const control: IStreamFramesControl = { closed: false, abort: () => undefined, cancel: () => undefined };
    const close = (): void => {
      control.closed = true;
      control.abort();
      control.cancel();
    };
    const frames = this.streamEventFrames(method, path, data, options, accept, control);
    const declaredEvents = options.declaredEvents ? new Set(options.declaredEvents) : undefined;
    const lossless = data.losslessIntegers === true;
    // One step of the iteration, with every failure made fixed-text and
    // response settled by it.
    const step = async (): Promise<IteratorResult<TEvent, void>> => {
      let result: IteratorResult<IStreamEvent, void>;
      try {
        result = await frames.next();
      } catch (error) {
        const clean = toStreamError(error);
        refuse(clean);
        throw clean;
      }
      if (result.done) {
        refuse(closedError());
        return result;
      }
      const value = declaredEvents ? _decodeStreamEvent(result.value, declaredEvents, lossless) : result.value;
      return { done: false, value: value as TEvent };
    };
    // Reading response before the first next() sends the request: the first
    // step runs then, and its result is held for that next(). Otherwise
    // `await stream.response` ahead of the loop would wait for a request
    // nothing had sent.
    let started = false;
    let held: Promise<IteratorResult<TEvent, void>> | undefined;
    const stream: IEventStream<TDocumented, TEvent> = {
      get response() {
        if (!started && !settled) {
          started = true;
          held = step();
          held.catch(() => undefined);
        }
        return response;
      },
      [Symbol.asyncIterator]() {
        return stream;
      },
      async next() {
        started = true;
        if (held) {
          const first = held;
          held = undefined;
          return first;
        }
        return step();
      },
      async return(value?: void) {
        refuse(closedError());
        // A held first frame is not given to a next() after the close.
        held = undefined;
        close();
        return (await frames.return(value)) as IteratorResult<TEvent, void>;
      },
      async throw(error?: unknown) {
        refuse(error);
        held = undefined;
        close();
        return (await frames.throw(error)) as IteratorResult<TEvent, void>;
      },
    };
    return stream;
  }

  /**
   * The frames of streamEvents(); accept() is told the response before the first one.
   *
   * The transport gets a signal of its own, aborted by the caller's signal or by
   * return()/throw(): a close then also reaches a request still in flight and
   * the reads of a body that is no event stream (a 200 JSON reply, a non-2xx
   * error body), which no reader of this method holds.
   */
  private async *streamEventFrames(
    method: string,
    path: string,
    data: IRequestData,
    options: IStreamEventsOptions,
    accept: (response: Response) => void,
    control: IStreamFramesControl
  ): AsyncGenerator<IStreamEvent, void, undefined> {
    const signal = options.signal ?? data.signal;
    const transport = new AbortController();
    const forward = (): void => {
      transport.abort(signal?.reason);
    };
    control.abort = () => transport.abort();
    if (signal) {
      if (signal.aborted) {
        forward();
      } else {
        signal.addEventListener('abort', forward, { once: true });
      }
    }
    try {
      yield* this.openedEventFrames(method, path, data, options, accept, control, signal, transport.signal);
    } finally {
      if (signal) {
        signal.removeEventListener('abort', forward);
      }
    }
  }

  /** streamEventFrames() behind its transport signal. */
  private async *openedEventFrames(
    method: string,
    path: string,
    data: IRequestData,
    options: IStreamEventsOptions,
    accept: (response: Response) => void,
    control: IStreamFramesControl,
    signal: AbortSignal | undefined,
    transportSignal: AbortSignal
  ): AsyncGenerator<IStreamEvent, void, undefined> {
    // A middlewareContext object the request middleware mutates in place, so the
    // credential query parameter names it records are known here for redaction.
    const requestData: IRequestData = { ...data, middlewareContext: data.middlewareContext ?? {} };
    requestData.signal = transportSignal;

    if (options.since !== undefined && options.since !== null && String(options.since).length > 0) {
      const since = String(options.since);
      if (options.sinceParam) {
        requestData.query = { ...(requestData.query ?? {}), [options.sinceParam]: since };
      } else {
        requestData.headers = { ...(requestData.headers ?? {}), 'Last-Event-ID': since };
      }
    }
    // Ask for frames explicitly unless the caller already set Accept. This is a
    // preference, not a switch: a route that answers either JSON or SSE may
    // choose from the request body instead (hoody-agent's headless run streams
    // only when the body sets format:"stream-json" or stream:true, and answers
    // 202 {job_id} otherwise). The content-type check below catches that case.
    if (!requestData.headers || !Object.keys(requestData.headers).some((h) => h.toLowerCase() === 'accept')) {
      requestData.headers = { ...(requestData.headers ?? {}), Accept: 'text/event-stream' };
    }

    let response: Response;
    try {
      response = await this.stream(method, path, requestData);
    } catch (error) {
      // A close aborted the request or its error-body read: an end, not a failure.
      if (control.closed) return;
      throw error;
    }
    const body = response.body;
    // Closed while the request was in flight: nothing is read or yielded.
    if (control.closed) {
      if (body) void body.cancel().catch(() => undefined);
      return;
    }
    if (!body) {
      // A 2xx with no body is an empty stream, not an error: nothing to yield.
      accept(response);
      return;
    }

    // Cancelling a reader makes the pending read() RESOLVE as done, which is
    // indistinguishable from the server finishing. A consumer would treat an
    // aborted stream as a completed one and stop reconnecting, so an abort is
    // raised explicitly instead.
    // Always this fixed error, never the signal's reason: a reason is the
    // caller's value, and its message and name reach wherever the error goes.
    // The caller still holds the signal and its reason.
    const abortError = (): Error => _streamError('AbortError', 'The event stream was aborted');
    // A 2xx that is not an event stream is refused rather than framed. Framing
    // a JSON reply as SSE yields nothing (no line starts with a known field),
    // so the iteration would end cleanly and the payload would be lost (a
    // headless run's 202 {job_id}, for one). The caller's error carries the
    // status only; the original, with the parsed body, goes to onDiagnostic.
    // A reply with no content-type at all is framed.
    const contentType = (response.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
    if (contentType !== '' && contentType !== 'text/event-stream') {
      // Read the diagnostic body HERE rather than through parseResponseBody:
      // by this point the transport has dropped its own timeout and abort
      // forwarding, so a body that never ends (a mislabelled live stream)
      // would hang the caller and grow without bound. Take at most 64 KiB of
      // BYTES and five seconds, release the reader either way, and let a real
      // abort surface as an abort rather than as this error.
      let payload: unknown;
      let truncated = false;
      const diagnosticReader = body.getReader();
      const cancelDiagnostic = (): void => {
        void diagnosticReader.cancel().catch(() => undefined);
      };
      control.cancel = cancelDiagnostic;
      const diagnosticTimer = setTimeout(cancelDiagnostic, 5000);
      if (signal) {
        if (signal.aborted) {
          cancelDiagnostic();
        } else {
          signal.addEventListener('abort', cancelDiagnostic, { once: true });
        }
      }
      try {
        const diagnosticDecoder = new TextDecoder('utf-8');
        const diagnosticLimit = 65536;
        let taken = 0;
        let text = '';
        for (;;) {
          const chunk = await diagnosticReader.read();
          if (chunk.done) {
            // Flush, so a body cut mid-character still decodes as one.
            text += diagnosticDecoder.decode();
            break;
          }
          const bytes = chunk.value;
          if (taken + bytes.length >= diagnosticLimit) {
            text += diagnosticDecoder.decode(bytes.subarray(0, diagnosticLimit - taken), { stream: true });
            taken = diagnosticLimit;
            truncated = true;
            cancelDiagnostic();
            break;
          }
          taken += bytes.length;
          text += diagnosticDecoder.decode(bytes, { stream: true });
        }
        if (text.length > 0) {
          if (truncated) {
            payload = text;
          } else {
            try {
              payload = JSON.parse(text);
            } catch {
              payload = text;
            }
          }
        }
      } catch {
        payload = undefined;
      } finally {
        clearTimeout(diagnosticTimer);
        if (signal) {
          signal.removeEventListener('abort', cancelDiagnostic);
        }
        cancelDiagnostic();
        try {
          diagnosticReader.releaseLock();
        } catch {
          // Already released, or a read is still settling: nothing to do.
        }
      }
      // An abort is the caller's own decision and must not be reported as a
      // protocol error, the same way the framing loop below reports it.
      if (signal && signal.aborted) {
        throw abortError();
      }
      // return()/throw() cut the read short: the caller ended the stream itself.
      if (control.closed) {
        return;
      }
      throw new ApiError({
        message: 'Expected an event stream, got ' + contentType + ' (HTTP ' + response.status + '); the' + (truncated ? ' first 64 KiB of the' : ' parsed') + ' body is on error.response',
        status: response.status,
        code: 'NOT_AN_EVENT_STREAM',
        url: _redactUrl(response.url || path, this.redactedFieldNames(_credentialQueryParamsOf(requestData.middlewareContext), this.bodyRedactionKeys(requestData))),
        method: method.toUpperCase(),
        response: payload,
        ..._STREAM_ANSWERED,
      });
    }

    try {
      accept(response);
    } catch (error) {
      void body.cancel().catch(() => undefined);
      throw error;
    }
    let turnHeader: string | null = null;
    if (options.turnEnd) {
      try {
        turnHeader = response.headers.get(options.turnEnd.header);
      } catch {
        // A header name Headers refuses names no header: the turn comes from the boundary.
      }
    }
    const endsTurn = options.turnEnd ? _streamTurnTracker(options.turnEnd, turnHeader) : undefined;
    const reader = body.getReader();
    const decoder = new TextDecoder('utf-8');
    const maxFrameBytes = resolveMaxFrameBytes(options.maxFrameBytes, this.config.maxStreamFrameBytes);
    const buffer = createStreamFrameBuffer(maxFrameBytes);
    const frameTooLarge = (): ApiError => _cleanApiError({
      message: 'An event stream frame exceeded ' + maxFrameBytes + ' bytes (maxFrameBytes); the stream was closed',
      status: response.status,
      code: 'STREAM_FRAME_TOO_LARGE',
      url: _redactUrl(response.url || path, this.redactedFieldNames(_credentialQueryParamsOf(requestData.middlewareContext), this.bodyRedactionKeys(requestData))),
      method: method.toUpperCase(),
      response: { maxFrameBytes, frameBytes: buffer.overflowBytes },
      ..._STREAM_ANSWERED,
    });
    const maxStreamBytes = _byteLimit('maxStreamBytes', options.maxStreamBytes, this.config.maxStreamBytes);
    let streamedBytes = 0;
    const streamTooLarge = (): ApiError => _cleanApiError({
      message: 'The event stream read more than ' + maxStreamBytes + ' bytes (maxStreamBytes); the stream was closed',
      status: response.status,
      code: _STREAM_TOO_LARGE,
      url: _redactUrl(response.url || path, this.redactedFieldNames(_credentialQueryParamsOf(requestData.middlewareContext), this.bodyRedactionKeys(requestData))),
      method: method.toUpperCase(),
      response: { maxStreamBytes, streamedBytes },
      ..._STREAM_ANSWERED,
    });
    // A timer holds 2^31 - 1 ms; a longer wait (or Infinity) means no limit, not one that is over at once.
    const idleMs = typeof options.idleTimeoutMs === 'number' && options.idleTimeoutMs < 2 ** 31 && options.idleTimeoutMs > 0
      ? options.idleTimeoutMs
      : undefined;
    let idled = false;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    const idleTimedOut = (): ApiError => _cleanApiError({
      message: 'The event stream sent nothing for ' + idleMs + ' ms (idleTimeoutMs); the stream was closed',
      status: response.status,
      code: 'ETIMEDOUT',
      url: _redactUrl(response.url || path, this.redactedFieldNames(_credentialQueryParamsOf(requestData.middlewareContext), this.bodyRedactionKeys(requestData))),
      method: method.toUpperCase(),
      ..._STREAM_ANSWERED,
    });
    const onAbort = (): void => {
      void reader.cancel().catch(() => undefined);
    };
    control.cancel = onAbort;
    if (signal) {
      if (signal.aborted) {
        onAbort();
      } else {
        signal.addEventListener('abort', onAbort, { once: true });
      }
    }

    try {
      for (;;) {
        if (signal && signal.aborted) {
          throw abortError();
        }
        // Typed by the assignment: whatever this environment's reader returns.
        // A declared DOM ReadableStreamReadResult is refused under @types/bun
        // with exactOptionalPropertyTypes (its done result omits value).
        let read;
        // The idle clock covers this read only: a caller still handling the
        // last frame is not the stream going quiet.
        if (idleMs !== undefined) {
          idleTimer = setTimeout(() => {
            idled = true;
            onAbort();
          }, idleMs);
        }
        try {
          read = await reader.read();
        } catch (error) {
          // A read the abort cancelled may reject rather than resolve done.
          if (signal && signal.aborted) throw abortError();
          if (control.closed) return;
          if (idled) throw idleTimedOut();
          throw error;
        } finally {
          clearTimeout(idleTimer);
        }
        const { done, value } = read;
        if (signal && signal.aborted) {
          throw abortError();
        }
        // return() or throw() cancelled this read: the close wins over
        // whatever the cancel left in the buffer.
        if (control.closed) {
          return;
        }
        // The idle bound cancelled it: not the server ending the stream.
        if (idled) {
          throw idleTimedOut();
        }
        if (done) {
          // The decoder's last bytes (a character cut by the close), then the
          // frame the server ended by closing rather than with a blank line.
          const events = parseSseChunk(buffer, decoder.decode());
          if (buffer.overflowBytes === undefined) events.push(...finishSseStream(buffer));
          for (const event of events) {
            if (endsTurn && endsTurn(event)) {
              yield event;
              return;
            }
            yield event;
            if (event.event === 'end') {
              return;
            }
          }
          if (buffer.overflowBytes !== undefined) {
            throw frameTooLarge();
          }
          return;
        }
        if (maxStreamBytes !== undefined) {
          streamedBytes += value.byteLength;
          if (streamedBytes > maxStreamBytes) throw streamTooLarge();
        }
        const chunk = decoder.decode(value, { stream: true });
        if (chunk.length === 0) {
          continue;
        }
        for (const event of parseSseChunk(buffer, chunk)) {
          if (event.event === 'end' || (endsTurn && endsTurn(event))) {
            // The stream is over: close the body now, so a caller that stops
            // reading at this frame holds no connection open.
            void reader.cancel().catch(() => undefined);
            yield event;
            return;
          }
          yield event;
        }
        if (buffer.overflowBytes !== undefined) {
          throw frameTooLarge();
        }
      }
    } finally {
      if (signal) {
        signal.removeEventListener('abort', onAbort);
      }
      // Idempotent: cancelling an already-cancelled or finished reader resolves.
      void reader.cancel().catch(() => undefined);
      // Release the lock as well: cancel() alone left the body locked, so
      // anything that inspected it afterwards got a TypeError.
      try {
        reader.releaseLock();
      } catch {
        // A read still settling holds the lock; nothing to do.
      }
    }
  }

  /**
   * The body of a buffered response, read whole inside the caller's signal and
   * an IDLE timeout: timeoutMs bounds the wait for the headers (the transport),
   * and here the same length bounds the gap between two chunks, reset on every
   * chunk. A slow but flowing download of any length completes; one that goes
   * quiet for timeoutMs fails with a body-stalled error (code ETIMEDOUT, as the
   * CLI reports it). It is not a total deadline: a large file, a zip or a
   * pipe receive never fails after timeoutMs while data is still arriving.
   *
   * The transport stops forwarding the caller's signal and clears its timer as
   * soon as the headers arrive, so a body that never ends (an event stream
   * reached through the buffered path, a stalled download) would keep request()
   * pending past both, and curl sseJobEvents() would ignore its abort. The
   * body is read here instead; an abort or the idle timer cancels the reader,
   * which settles a pending read on every transport, including an injected one
   * that ignores the fetch signal. A caller's abort always wins, and rejects as
   * an abort.
   *
   * Returns the chunks, or null when the response has no body. replayResponse()
   * turns them into a fresh, unread Response, so the parser, the error builder
   * and response middleware each read their own copy of the same bytes.
   */
  private async readBufferedBody(
    response: Response,
    signal: AbortSignal | undefined,
    timeoutMs: number,
    _startedAt: number,
    maxBytes?: number
  ): Promise<Uint8Array[] | null> {
    const body = response.body;
    if (!body || response.status === 204 || response.status === 205 || response.status === 304) {
      return null;
    }
    // maxResponseBytes: a body that declares more than the limit (and is not compressed, so the
    // length is the body's own) is refused before any of it is read. An error answer (not 2xx) is
    // never refused for its size: its status and code decide the retry, the 401 refresh and the
    // error the caller sees, so its body is read up to the limit and cut there (below).
    if (maxBytes !== undefined && response.ok) {
      const declared = Number(response.headers.get('content-length'));
      const encoded = (response.headers.get('content-encoding') ?? '').trim().toLowerCase();
      if (Number.isFinite(declared) && declared > maxBytes && (encoded === '' || encoded === 'identity')) {
        void body.cancel().catch(() => undefined);
        throw _responseTooLargeError(maxBytes, undefined, declared);
      }
    }
    const reader = body.getReader();
    let stopped: 'stall' | 'abort' | undefined;
    const stop = (why: 'stall' | 'abort'): void => {
      if (stopped === undefined || why === 'abort') stopped = why;
      void reader.cancel().catch(() => undefined);
    };
    const onAbort = (): void => stop('abort');
    const hasBudget = Number.isFinite(timeoutMs) && timeoutMs > 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = (): void => {
      if (!hasBudget) return;
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(() => stop('stall'), timeoutMs);
    };
    if (signal) {
      if (signal.aborted) {
        onAbort();
      } else {
        signal.addEventListener('abort', onAbort, { once: true });
      }
    }
    const chunks: Uint8Array[] = [];
    let received = 0;
    let overLimit = false;
    try {
      arm();
      for (;;) {
        if (stopped !== undefined) break;
        const chunk = await reader.read();
        if (chunk.done) break;
        received += chunk.value.length;
        if (maxBytes !== undefined && received > maxBytes) {
          // Stop reading and let the rest go: the rest of the body is not kept.
          void reader.cancel().catch(() => undefined);
          if (response.ok) {
            overLimit = true;
          } else {
            // An error answer keeps its status; its body is cut at the limit.
            const room = maxBytes - (received - chunk.value.length);
            if (room > 0) chunks.push(chunk.value.slice(0, room));
          }
          break;
        }
        chunks.push(chunk.value);
        arm();
      }
    } catch (error) {
      if (stopped === undefined) throw error;
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
      try {
        reader.releaseLock();
      } catch {
        // A read still settling holds the lock; nothing to do.
      }
    }
    if (overLimit && stopped !== 'abort') throw _responseTooLargeError(maxBytes!, received);
    if (stopped === 'abort') {
      const aborted = new Error('The request was aborted while its response body was being read');
      aborted.name = 'AbortError';
      throw aborted;
    }
    if (stopped === 'stall') {
      throw Object.assign(
        new Error('Response body stalled: the server answered HTTP ' + response.status + ', then sent no data for ' + timeoutMs + 'ms (after ' + received + ' bytes). The transfer stopped mid-body; retry, or raise the timeout.'),
        { name: 'BodyStallError', code: 'ETIMEDOUT' }
      );
    }
    return chunks;
  }

  /**
   * A fresh, unread Response over chunks readBufferedBody() already read, with
   * the original status, headers and url. The chunks are enqueued, not copied.
   */
  private replayResponse(response: Response, chunks: Uint8Array[] | null): Response {
    if (chunks === null) return response;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk);
        controller.close();
      },
    });
    const replay = new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
    Object.defineProperty(replay, 'url', { value: response.url });
    return replay;
  }

  /** The chunks as one byte array: the rawBody response middleware receives. */
  private joinChunks(chunks: Uint8Array[] | null): Uint8Array {
    let total = 0;
    for (const chunk of chunks ?? []) total += chunk.length;
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks ?? []) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return bytes;
  }

  /**
   * The URL and headers a WebSocket upgrade to url must carry, built exactly
   * as request() builds a GET: the same URL builder and query encoding, the
   * API bearer only inside the API's credential scope, and the same request
   * middleware, so kitAuth (injected by middleware, per namespace) reaches the
   * upgrade. Generated WebSocket clients open their socket with what this
   * returns; before, they skipped the middleware and a kit gated by a proxy
   * permission refused them even with kitAuth configured.
   *
   * Nothing is sent. Response and error middleware do not run.
   *
   * A browser WebSocket cannot send headers. The URL is the part that survives
   * there: a proxy token credential configured with a query parameter
   * (kitAuth type 'token' with param) is carried in it.
   */
  async prepareUpgrade(
    url: string,
    data: IRequestData = {}
  ): Promise<{ url: string; headers: Record<string, string> }> {
    const isFullUrl = _isFullUrl(url);
    const target = isFullUrl
      ? this.buildUrlFromFull(url, data.query)
      : this.buildUrl(url, data.query);
    const isExternalUrl = this.isExternalDestination(isFullUrl, target);
    const headers = this.buildHeaders(data.headers, isExternalUrl, data.middlewareContext?._kitNamespace);
    // Whose header it is is decided here, before any middleware can change the header maps it is read from.
    const sdkAddedVersion = this.addsClientVersion(data.headers, isExternalUrl);
    if (isExternalUrl) {
      this.deleteAuthorization(headers, data.headers);
    }
    // An upgrade has no body to describe.
    _deleteContentType(headers);
    const upgradeContext = _withCredentialHeaders(data.middlewareContext, this.config.credentialHeaders);
    const upgradeRequest = {
      requestId: this.nextRequestId(),
      attempt: 1,
      method: 'GET',
      path: url,
      url: target,
      headers,
      timeoutMs: data.timeoutMs ?? this.config.timeout,
      retries: 0,
      ...(data.query !== undefined ? { query: data.query } : {}),
      ...(upgradeContext !== undefined ? { middlewareContext: upgradeContext } : {}),
    };
    let context: IHttpClientMiddlewareRequestContext;
    try {
      context = this.withoutMovedClientVersion(await this.applyRequestMiddleware(upgradeRequest, data.routeTag, data.skipCallerMiddlewares === true), target, sdkAddedVersion);
    } catch (error) {
      // A request middleware that threw refused the upgrade: the same REQUEST_REFUSED as request(). A caller
      // abort keeps its own error (the raw reason, as before).
      if (_requestRefusals.has(upgradeRequest) && data.signal?.aborted !== true) throw this.requestRefusedError(error, upgradeRequest, { attempts: 0, bodyKeys: this.bodyRedactionKeys(data) });
      throw error;
    }
    return { url: context.url, headers: { ...context.headers } };
  }

  async logout<T = unknown>(path: string, data: IRequestData = {}): Promise<T> {
    return this.request<T>('LOGOUT', path, data);
  }

  private async parseResponseBody(
    response: Response,
    responseType: 'auto' | 'json' | 'text' | 'arrayBuffer' | 'blob' = 'auto',
    method?: string,
    losslessIntegers = false,
    answersJson = false
  ): Promise<unknown> {
    // Parity with the browser http-client: HEAD / 204 / 205 / 304 /
    // Content-Length:0 have no body; calling response.json() on them
    // throws SyntaxError: Unexpected end of JSON input and surfaces as a
    // failure to the caller instead of a successful empty response.
    const upperMethod = method ? method.toUpperCase() : undefined;
    const contentType = response.headers.get('content-type');
    // A value of length 0 (an empty file, an empty KV value) is that value, not null: its type says which,
    // and the branches below read it as '' or as no bytes.
    const isEmptyValue = responseType === 'auto' && contentType !== null && !isJsonContentType(contentType);
    const hasNoBody =
      upperMethod === 'HEAD' ||
      response.status === 204 ||
      response.status === 205 ||
      response.status === 304 ||
      (response.headers.get('content-length') === '0' && !isEmptyValue);
    if (hasNoBody) {
      if (responseType === 'text') return '';
      if (responseType === 'arrayBuffer') return new ArrayBuffer(0);
      if (responseType === 'blob') return new Blob([]);
      return null;
    }

    if (responseType === 'json') {
      return losslessIntegers ? parseJsonLossless(await response.text()) : response.json();
    }

    if (responseType === 'text') {
      return response.text();
    }

    if (responseType === 'arrayBuffer') {
      return response.arrayBuffer();
    }

    if (responseType === 'blob') {
      return response.blob();
    }

    if (isJsonContentType(contentType)) {
      // An empty body under a JSON type reads as null, as in the CLI client.
      const text = await response.text();
      if (text.trim() === '') return null;
      return losslessIntegers ? parseJsonLossless(text) : JSON.parse(text);
    }

    if (this.isBinaryResponse(response, contentType)) {
      return response.arrayBuffer();
    }

    const text = await response.text();
    if (answersJson) _refuseHtmlPage(contentType, text);
    return text;
  }

  private isBinaryResponse(response: Response, contentType: string | null): boolean {
    // A text type is text however it is served: hoody-agent's log export is NDJSON
    // with Content-Disposition: attachment, typed string in the spec, and comes
    // back as a string, never an ArrayBuffer.
    if (isTextMediaType(contentType)) {
      return false;
    }

    const contentDisposition = response.headers.get('content-disposition');
    if (contentDisposition && /attachment/i.test(contentDisposition)) {
      return true;
    }

    return isBinaryMediaType(contentType);
  }

  /**
   * Query parameters as wire pairs. An array value is sent as one pair per
   * item (`?source=nix&source=system`): the OpenAPI default for a query array
   * (style `form`, explode `true`), and the form every kit that declares an
   * array query parameter parses. `String()` on an array comma-joins it into
   * ONE value (`?source=nix,system`), which hoody-run rejects as an unknown
   * source and hoody-browser passes to Chromium as one launch argument.
   * `undefined` and `null` (the value or an item) send nothing.
   */
  private queryPairs(query?: Record<string, unknown>): Array<[string, string]> {
    const pairs: Array<[string, string]> = [];
    if (!query) return pairs;
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) continue;
      if (Array.isArray(value)) {
        for (const item of value) {
          if (item !== undefined && item !== null) pairs.push([key, _queryString(item)]);
        }
      } else {
        pairs.push([key, _queryString(value)]);
      }
    }
    return pairs;
  }

  private buildUrl(path: string, query?: Record<string, unknown>): string {
    const baseUrl = this.config.baseURL.replace(/\/$/, '');
    const cleanPath = path.replace(/^\//, '');
    const normalizedPath = cleanPath ? `/${cleanPath}` : '/';

    if (!baseUrl || !this.hasAbsoluteUrlOrigin(baseUrl)) {
      return this.appendQueryParameters(this.joinRelativeUrl(baseUrl, normalizedPath), query);
    }

    const url = new URL(`${baseUrl}${normalizedPath}`);
    this.mergeQueryPairs(url.searchParams, query);
    return url.toString();
  }

  /**
   * Adds the query to the parameters the path already carries. A key the path
   * holds itself (a route marker: `/{archive}?extract`, `/{directory}?zip`)
   * is never sent twice: a non-empty value from the caller replaces the bare
   * marker (`?extract=src%2F`), an empty one leaves it as it is. The request
   * never goes out as `?extract=&extract=src%2F`, which only reads right on a
   * server that keeps the last value of a repeated key.
   */
  private mergeQueryPairs(target: URLSearchParams, query?: Record<string, unknown>): boolean {
    const pairs = this.queryPairs(query);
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

  private hasAbsoluteUrlOrigin(value: string): boolean {
    return /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(value);
  }

  private joinRelativeUrl(basePath: string, normalizedPath: string): string {
    if (!basePath) {
      return normalizedPath;
    }

    const trimmedBase = basePath.endsWith('/')
      ? basePath.slice(0, -1)
      : basePath;

    return `${trimmedBase}${normalizedPath}`;
  }

  private appendQueryParameters(pathOrUrl: string, query?: Record<string, unknown>): string {
    if (!query) {
      return pathOrUrl;
    }

    const mark = pathOrUrl.indexOf('?');
    const searchParams = new URLSearchParams(mark === -1 ? '' : pathOrUrl.slice(mark + 1));
    if (!this.mergeQueryPairs(searchParams, query)) {
      return pathOrUrl;
    }

    const queryString = searchParams.toString();
    const head = mark === -1 ? pathOrUrl : pathOrUrl.slice(0, mark);
    return queryString ? `${head}?${queryString}` : head;
  }

  private isVerboseLoggingEnabled(): boolean {
    const processRef = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
    return processRef?.env?.HTTP_VERBOSE === 'true';
  }

  private buildUrlFromFull(fullUrl: string, query?: Record<string, unknown>): string {
    const url = new URL(fullUrl);
    this.mergeQueryPairs(url.searchParams, query);
    return url.toString();
  }

  private sanitizeHeaderValue(value: string, maxLength = 128): string {
    return value
      .replace(/[^ -~]/g, '')
      .trim()
      .slice(0, maxLength);
  }

  /**
   * `external`: the request goes outside the API's credential scope (a kit, a proxy or a browser-kit
   * host). Only a control-plane request (the API base URL and its realm hosts, on a client whose target is
   * 'account') names the SDK version in X-Hoody-Client-Version: kit CORS allow-lists do not list it, so a
   * kit request never carries it, a direct-kit client's included. A value the caller or the client's
   * configured headers set for that header is kept.
   * `kitNamespace`: the service the request goes to; the agent is told from which chat (_fromChatHeader).
   */
  private buildHeaders(customHeaders?: Record<string, string>, external = true, kitNamespace?: unknown): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(kitNamespace === 'agent' ? _fromChatHeader() : {}),
      ...this.config.headers,
      ...customHeaders,
    };
    if (this.addsClientVersion(customHeaders, external)) {
      headers[_CLIENT_VERSION_HEADER] = SDK_VERSION;
    }

    if (this.config.token) {
      headers['Authorization'] = `Bearer ${this.config.token}`;
    }

    if (this.config.clientId) {
      const v = this.sanitizeHeaderValue(this.config.clientId);
      if (v) headers['X-Hoody-Client-ID'] = v;
    }
    if (this.config.clientName) {
      const v = this.sanitizeHeaderValue(this.config.clientName);
      if (v) headers['X-Hoody-Client-Name'] = v;
    }

    return headers;
  }

  /**
   * The fetch options a request adds beyond the method, headers, signal and body: its credentials
   * mode (the call's, else the client's policy for the request's namespace) and its cache mode (the
   * call's, else the client's). None is set by default: Node's fetch has no cookie jar or HTTP cache.
   */
  private fetchExtrasFor(data: IRequestData, _method: string, context = data.middlewareContext): IFetchExtras | undefined {
    const credentials = _resolveFetchCredentials(data.fetchCredentials, this.config.fetchCredentials, context?._kitNamespace);
    const cache = _fetchCacheMode(data.fetchCache) ?? this.config.fetchCache;
    const generalLimit = data.timeoutMs === undefined && data.body !== undefined && data.body !== null;
    if (credentials === undefined && cache === undefined && !generalLimit) return undefined;
    return { ...(generalLimit ? { generalLimit } : {}), ...(credentials !== undefined ? { credentials } : {}), ...(cache !== undefined ? { cache } : {}) };
  }

  private async executeRequest(
    method: string,
    url: string,
    headers: Record<string, string>,
    body: unknown,
    timeoutMs: number,
    externalSignal?: AbortSignal,
    redirect?: 'follow' | 'error' | 'manual',
    extras?: IFetchExtras
  ): Promise<Response> {
    const controller = new AbortController();
    // 0-ms setTimeout aborts immediately on the next tick (before fetch
    // has even dispatched). timeout: 0 means "no timeout" (caller opting
    // out of our budget). Only arm the abort timer for positive finite
    // budgets.
    const hasBudget = Number.isFinite(timeoutMs) && timeoutMs > 0;
    const budgeted = _BUDGETED_FETCH.get(this.config.fetch);
    let largeBytes = 0;
    let settled = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    // A large body under the client's general limit: the limit starts again with every piece the connection
    // takes, so a slow line is not cut while bytes move. Only the SDK's Node transport tells the pieces; with
    // any other fetch (blind) the limit grows with the size instead, so a dead line still ends in an error.
    const arm = (blind = false): void => {
      if (timeout) clearTimeout(timeout);
      if (!hasBudget || settled) return;
      const limit = blind ? _blindLimitMs(timeoutMs, largeBytes) : timeoutMs;
      const message = largeBytes === 0 ? undefined : 'Request timed out: ' + (blind ? 'no answer after ' : 'nothing was sent or answered for ') + limit + 'ms';
      timeout = setTimeout(() => controller.abort(_deadlineReason(message)), limit);
    };
    arm();
    let externalAbortListener: (() => void) | undefined;

    let requestUrl = url;
    let resolvedIP: string | undefined;

    try {
      if (this.config.forceIpv4) {
        try {
          const urlObj = new URL(url);
          const hostname = urlObj.hostname;

          // Skip host rewrite for HTTPS URLs. Rewriting the URL to
          // https://<IP>/... breaks TLS
          // SNI and cert validation against any DNS-name certificate.
          // For HTTPS we still resolve (for attachment to error.resolvedIP
          // diagnostics) but leave the URL hostname intact; Node's resolver
          // will follow the system preference. Use a native undici dispatcher
          // at a higher layer if strict IPv4-only routing over TLS is needed.
          if (urlObj.protocol === 'https:' && !/^(\d{1,3}\.){3}\d{1,3}$/.test(hostname)) {
            try {
              resolvedIP = await this.resolveIPv4Hostname(hostname);
            } catch { /* diagnostic-only */ }
          } else if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(hostname)) {
            const address = await this.resolveIPv4Hostname(hostname);
            resolvedIP = address;
            urlObj.hostname = address;
            requestUrl = urlObj.toString();
            if (!headers['Host']) {
              headers['Host'] = hostname;
            }
          }
        } catch {
          // ignore resolution failures and allow fetch to attempt hostname
        }
      }

      if (externalSignal) {
        if (externalSignal.aborted) {
          controller.abort();
        } else {
          externalAbortListener = () => controller.abort();
          externalSignal.addEventListener('abort', externalAbortListener, { once: true });
        }
      }

      const bodyValue = body !== undefined
        ? (body instanceof Blob || body instanceof FormData || body instanceof URLSearchParams || typeof body === 'string' || body instanceof ArrayBuffer || body instanceof Uint8Array || (typeof ReadableStream !== 'undefined' && body instanceof ReadableStream)
          ? body as BodyInit
          : _stringifyBody(body))
        : undefined;
      // Header names are case-insensitive: a request middleware that hands
      // back another spelling (a Headers round-trip lower-cases every name)
      // would survive an exact-case delete, and a FormData upload would go out
      // as application/json with no multipart boundary.
      if (body instanceof FormData) {
        _deleteContentType(headers);
      } else if (
        (typeof ReadableStream !== 'undefined' && body instanceof ReadableStream)
        || body instanceof Blob
        || body instanceof ArrayBuffer
        || body instanceof Uint8Array
        || body instanceof URLSearchParams
      ) {
        // Only strip the DEFAULT application/json for a raw byte body or a form given as URLSearchParams (an
        // application/json in any spelling counts as that default); any other
        // Content-Type is preserved, the generated method's declared one
        // included. A Blob with no header goes out with the Blob's own type
        // (fetch sends it).
        //
        // ArrayBuffer and Uint8Array are in this list, so bytes (pipe.send)
        // never go out labelled application/json.
        _deleteDefaultJsonContentType(headers);
      }
      // transport.keepAlive: false asks the server to close the connection.
      // The fetch `keepalive` flag is never set: it is a browser's "outlive
      // the page" switch, not connection reuse, and with it Node refuses
      // every ReadableStream body outright.
      const requestHeaders = (!this.config.transport.keepAlive && !headers['Connection'])
        ? { ...headers, Connection: 'close' }
        : headers;
      const fetchOptions: RequestInit = {
        method: method.toUpperCase(),
        headers: _folderHeadersAsBytes(requestHeaders),
        signal: controller.signal,
      };
      if (redirect) fetchOptions.redirect = redirect;
      if (extras?.credentials !== undefined) fetchOptions.credentials = extras.credentials;
      if (extras?.cache !== undefined) fetchOptions.cache = extras.cache;

      if (bodyValue !== undefined) {
        fetchOptions.body = bodyValue;
        // undici / Node fetch requires duplex: 'half' for streaming
        // request bodies.
        if (typeof ReadableStream !== 'undefined' && bodyValue instanceof ReadableStream) {
          (fetchOptions as { duplex?: string }).duplex = 'half';
        }
      }

      // Instance transport, never the global. JSON, binary and streaming
      // requests all land here, so the injected transport sees all of them.
      // The SDK's own Node transport takes the request's budget, so undici's
      // timeouts follow timeoutMs instead of capping it at their defaults.
      if (extras?.generalLimit) largeBytes = _largeBodyBytes(bodyValue);
      if (largeBytes > 0) arm(!budgeted);
      if (budgeted) return await budgeted(requestUrl, fetchOptions, timeoutMs, largeBytes > 0 ? arm : undefined);
      return await this.config.fetch(requestUrl, fetchOptions);
    } catch (fetchError) {
      if (fetchError && typeof fetchError === 'object' && resolvedIP !== undefined) {
        (fetchError as { resolvedIP?: string }).resolvedIP = resolvedIP;
      }
      throw fetchError;
    } finally {
      settled = true;
      if (timeout) clearTimeout(timeout);
      if (externalSignal && externalAbortListener) {
        externalSignal.removeEventListener('abort', externalAbortListener);
      }
    }
  }

  private async resolveIPv4Hostname(hostname: string): Promise<string> {
    const shouldUseCache = this.config.forceIpv4Cache.enabled && this.config.forceIpv4Cache.ttlMs > 0;
    const now = Date.now();

    if (shouldUseCache) {
      const cached = this.ipv4DnsCache.get(hostname);
      if (cached && cached.expiresAt > now) {
        return cached.address;
      }
    }

    const lookup = await this.loadNodeDnsLookup();
    const { address } = await lookup(hostname, { family: 4 });

    if (shouldUseCache) {
      this.ipv4DnsCache.set(hostname, {
        address,
        expiresAt: now + this.config.forceIpv4Cache.ttlMs,
      });

      if (this.ipv4DnsCache.size > 1024) {
        this.pruneExpiredIPv4Cache(now);
      }
    }

    return address;
  }

  private async loadNodeDnsLookup(): Promise<NodeDnsLookup> {
    const specifier = 'node:dns/promises';
    const dnsModule = await import(specifier) as { lookup?: NodeDnsLookup };

    if (typeof dnsModule.lookup !== 'function') {
      throw new Error('node:dns/promises lookup is unavailable in this runtime');
    }

    return dnsModule.lookup;
  }

  private pruneExpiredIPv4Cache(now: number): void {
    for (const [hostname, entry] of this.ipv4DnsCache.entries()) {
      if (entry.expiresAt <= now) {
        this.ipv4DnsCache.delete(hostname);
      }
    }
  }

  private async buildApiErrorFromResponse(
    response: Response,
    request: IHttpClientMiddlewareRequestContext,
    facts: _IAttemptFacts = {}
  ): Promise<ApiError> {
    let responseDetails: ApiErrorResponseDetails | unknown = undefined;
    let message = `HTTP ${response.status}: ${response.statusText}`;
    let code: string | undefined;
    // A redirect given back as the answer (IRequestData.redirect 'manual'); every other one was followed or refused. It keeps
    // its body also when that is not what its type says.
    const place = [301, 302, 303, 307, 308].includes(response.status) ? response.headers?.get('location') ?? null : null;
    const whole = place !== null ? response.clone() : undefined;

    try {
      const parsed = await this.parseResponseBody(response);
      responseDetails = parsed;

      if (parsed && typeof parsed === 'object') {
        const record = parsed as Record<string, unknown>;
        const nested = record.error !== null && typeof record.error === 'object' && !Array.isArray(record.error)
          ? record.error as Record<string, unknown>
          : undefined;
        if (typeof record.message === 'string' && record.message.length > 0) {
          message = record.message;
        } else if (typeof record.error === 'string' && record.error.length > 0) {
          message = record.error;
        } else if (nested && typeof nested.message === 'string' && nested.message.length > 0) {
          // { error: { code, message } }: the message is one level down.
          message = nested.message;
        } else {
          message = _dataErrorText(record) ?? message;
        }

        code = _apiErrorCode(record);
      } else if (typeof parsed === 'string' && parsed.trim().length > 0) {
        // An HTML error page (hoody-exec's 404 and 500) is not a message: its
        // title is. The page itself stays on error.response.
        message = _htmlErrorTitle(parsed, message) ?? parsed;
      }
    } catch {
      // keep default message
      if (whole !== undefined && responseDetails === undefined) responseDetails = await whole.text().catch(() => undefined);
    }
    // No body (a HEAD answer) or no code in it: the code may be in the
    // X-Hoody-Error-Code response header (hoody-sqlite's KV HEAD 404).
    if (code === undefined) code = _headerErrorCode(response.headers);

    // Redact URL + body + query in both the ApiError and its attached
    // request context. Parity with the browser http-client.
    // The recorded credential query parameters are redacted too, whatever
    // name the operator gave them (kitAuth token rule with a param).
    const credentialParams = _credentialQueryParamsOf(request.middlewareContext);
    const fieldNames = this.redactedFieldNames(credentialParams, facts.bodyKeys);
    const redactedUrl = _redactUrl(request.url, fieldNames);
    const apiRequest: ApiErrorRequestContext = {
      method: request.method,
      url: redactedUrl,
      ...(request.body !== undefined ? { body: _redactSensitiveValue(request.body, 0, undefined, fieldNames) } : {}),
      ...(request.query !== undefined ? { query: _redactSensitiveValue(request.query, 0, undefined, fieldNames) as Record<string, unknown> } : {}),
      ...(request.headers !== undefined ? { headers: _redactHeaders(request.headers, _credentialHeadersOf(request.middlewareContext)) } : {}),
    };

    // Retry-After on the error, so the retry loop honours server-directed backoff instead of
    // hammering with local exponential delay, and the caller can read it.
    const retryAfterMs = this.parseRetryAfter(response.headers);
    // Where it leads, without what may hold a secret: a sign-in in the address and what follows '#'. `headers` has it whole.
    if (place) message = `HTTP ${response.status}: a redirect to ${_redactUrl(place.replace(/#.*$/s, '').replace(/^([a-z][a-z0-9+.-]*:)?\/\/[^/?]*@/i, '$1//'), fieldNames)}, not followed`;
    return new ApiError({
      message,
      status: response.status,
      ...(code !== undefined ? { code } : {}),
      url: redactedUrl,
      method: request.method,
      request: apiRequest,
      response: responseDetails,
      ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
      outcome: 'answered',
      ...(place !== null ? { headers: response.headers } : {}),
      ...(facts.attempts !== undefined ? { attempts: facts.attempts } : {}),
    });
  }

  /**
   * The extra names an ApiError's URL query, body and query are redacted by, beside the default
   * secret names: the recorded credential parameters and the call's redactBodyKeys.
   */
  private redactedFieldNames(credentialParams: string[], bodyKeys: readonly string[] = []): string[] {
    return bodyKeys.length > 0 ? [...credentialParams, ...bodyKeys] : credentialParams;
  }

  /** The body keys a call's errors redact beyond the default names: the client's, then the call's. */
  private bodyRedactionKeys(data: IRequestData): string[] {
    const own = _nameList(data.redactBodyKeys);
    return own.length === 0 ? this.config.redactBodyKeys : [...this.config.redactBodyKeys, ...own];
  }

  /**
   * ApiError.outcome from what a request loop knows (facts): answered, then failed here;
   * never handed to fetch, or the connection could not be opened (`not_sent`, unless an
   * earlier attempt may have reached the server: then that attempt's outcome); otherwise it may
   * have reached the server. An error built without facts says nothing.
   */
  private outcomeOf(error: unknown, facts: _IAttemptFacts): ApiErrorOutcome | undefined {
    const last: ApiErrorOutcome | undefined = facts.answered === true ? 'answered'
      : facts.dispatched === false || (facts.dispatched === true && _neverDispatched({ cause: error })) ? 'not_sent'
      : facts.dispatched === true ? 'unknown'
      : undefined;
    return last === 'not_sent' && facts.mayHaveRun !== undefined ? facts.mayHaveRun : last;
  }

  /**
   * An ApiError this client made inside an attempt (_SDK_MADE_ERRORS: a refused redirect), with
   * the call's attempt facts (an HTTP status is an answer) and its URLs redacted by the call's
   * redactBodyKeys too.
   */
  private withAttemptFacts(error: ApiError, request: IHttpClientMiddlewareRequestContext, facts: _IAttemptFacts): ApiError {
    if (error.outcome !== undefined) return error;
    const fieldNames = this.redactedFieldNames(_credentialQueryParamsOf(request.middlewareContext), facts.bodyKeys);
    const outcome = error.status > 0 ? 'answered' : this.outcomeOf(error.cause, facts);
    const made = new ApiError({
      message: error.message,
      status: error.status,
      ...(error.code !== undefined ? { code: error.code } : {}),
      ...(error.url !== undefined ? { url: _redactUrl(error.url, fieldNames) } : {}),
      ...(error.method !== undefined ? { method: error.method } : {}),
      ...(error.request !== undefined ? { request: { ...error.request, url: _redactUrl(error.request.url, fieldNames) } } : {}),
      ...(error.response !== undefined ? { response: error.response } : {}),
      ...(error.cause !== undefined ? { cause: error.cause } : {}),
      ...(error.retryAfterMs !== undefined ? { retryAfterMs: error.retryAfterMs } : {}),
      ...(outcome !== undefined ? { outcome } : {}),
      ...(facts.attempts !== undefined ? { attempts: facts.attempts } : {}),
    });
    _SDK_MADE_ERRORS.add(made);
    return made;
  }

  private toApiError(
    error: unknown,
    request: IHttpClientMiddlewareRequestContext,
    callerSignal?: AbortSignal,
    facts: _IAttemptFacts = {}
  ): ApiError {
    if (isApiError(error)) {
      return _SDK_MADE_ERRORS.has(error) ? this.withAttemptFacts(error, request, facts) : error;
    }

    const isAbortError =
      (error instanceof Error && error.name === 'AbortError')
      || (typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'ABORT_ERR');
    // The caller's own signal fired: fetch rejects with an AbortError, or with the signal's
    // reason when the caller gave one. ABORTED, never the timeout, so a cancel is not taken for a
    // deadline. Any other AbortError is this client's deadline: ETIMEDOUT, as in the CLI client.
    // The deadline's own reason (see _deadlineReason) wins a race with a later caller abort.
    const callerAbort = !_DEADLINE_REASONS.has(error as object)
      && callerSignal?.aborted === true && (isAbortError || error === callerSignal.reason);
    const deadline = isAbortError && !callerAbort;

    // undici's own timeouts arrive as "fetch failed" (or "terminated") with
    // the reason two causes down: name them, with the client's timeout codes.
    const transportTimeout = isAbortError || callerAbort ? undefined : _undiciTimeoutOf(error);
    const network = isAbortError || callerAbort || transportTimeout !== undefined ? undefined : _networkReasonOf(error);
    const own = error instanceof Error ? error.message : 'Request failed';
    const message = callerAbort
      ? _callerAbortMessage(callerSignal!.reason)
      : deadline ? (own.startsWith('Request timed out') ? own : `Request timed out after ${request.timeoutMs}ms`)
      : transportTimeout === 'headers' ? 'Request timed out: the server sent no response headers in time'
      : transportTimeout === 'body' ? 'Request timed out: the response body stalled'
      : transportTimeout === 'connect' ? 'Request timed out: the connection could not be opened in time'
      : network !== undefined && !own.includes(network.message) ? `${own}: ${network.message}`
      : own;

    // Redact URL/body/query; attach PARSE_ERROR code for SyntaxError
    // (parity with the browser http-client).
    const isParseError = error instanceof SyntaxError;
    const isTooLarge = error instanceof Error && error.name === 'ResponseTooLargeError';
    // The recorded credential query parameters are redacted too, whatever
    // name the operator gave them (kitAuth token rule with a param).
    const credentialParams = _credentialQueryParamsOf(request.middlewareContext);
    const fieldNames = this.redactedFieldNames(credentialParams, facts.bodyKeys);
    const redactedUrl = _redactUrl(request.url, fieldNames);
    const apiRequest: ApiErrorRequestContext = {
      method: request.method,
      url: redactedUrl,
      ...(request.body !== undefined ? { body: _redactSensitiveValue(request.body, 0, undefined, fieldNames) } : {}),
      ...(request.query !== undefined ? { query: _redactSensitiveValue(request.query, 0, undefined, fieldNames) as Record<string, unknown> } : {}),
      ...(request.headers !== undefined ? { headers: _redactHeaders(request.headers, _credentialHeadersOf(request.middlewareContext)) } : {}),
    };

    // A body that stalled after the headers (readBufferedBody): the CLI's code for it.
    const isBodyStall = error instanceof Error && error.name === 'BodyStallError';
    // Answered, then failed here; never handed to fetch, or the connection could not be opened;
    // otherwise it may have reached the server. Only a request loop knows (facts): an error
    // built without them says nothing.
    const outcome = this.outcomeOf(error, facts);
    return new ApiError({
      message,
      status: 0,
      ...(callerAbort ? { code: 'ABORTED' }
        : isParseError ? { code: 'PARSE_ERROR' }
        : isTooLarge ? { code: _RESPONSE_TOO_LARGE }
        : deadline || isBodyStall || transportTimeout !== undefined ? { code: 'ETIMEDOUT' }
        : network !== undefined ? { code: network.code }
        : {}),
      url: redactedUrl,
      method: request.method,
      request: apiRequest,
      cause: error,
      ...(outcome !== undefined ? { outcome } : {}),
      ...(facts.attempts !== undefined ? { attempts: facts.attempts } : {}),
    });
  }

  /**
   * The ApiError for a request middleware (or finalizer) that threw: its refusal. An ApiError it
   * threw is the answer as it is. Anything else becomes status 0, code REQUEST_REFUSED, with the
   * thrown value as `cause`, and `outcome` `not_sent` (nothing went out). The request loop
   * does not send a refused request again.
   */
  private requestRefusedError(error: unknown, request: IHttpClientMiddlewareRequestContext, facts: _IAttemptFacts): ApiError {
    if (isApiError(error)) return this.toApiError(error, request, undefined, facts);
    const base = this.toApiError(error, request, undefined, { ...facts, dispatched: false });
    return new ApiError({
      message: error instanceof Error && error.message ? error.message : 'Refused by a request middleware',
      status: 0,
      code: _REQUEST_REFUSED,
      ...(base.url !== undefined ? { url: base.url } : {}),
      ...(base.method !== undefined ? { method: base.method } : {}),
      ...(base.request !== undefined ? { request: base.request } : {}),
      cause: error,
      ...(base.outcome !== undefined ? { outcome: base.outcome } : {}),
      ...(base.attempts !== undefined ? { attempts: base.attempts } : {}),
    });
  }

  /**
   * Whether a failed attempt may be sent again. One rule, in this order:
   *   1. The caller's abort, this client's own timeout, a refused redirect, a missing fetch and a
   *      refusal whose code says the change may have been made (RETRY_FINAL_CODES) are final.
   *   2. A request that never reached a server (the connection could not be opened) ran
   *      nothing: any method goes again. A request the server answered with a 2xx, that then
   *      failed in the client (its body could not be read or parsed, a response middleware threw,
   *      whatever status that error has), is final for every method but GET, HEAD and OPTIONS
   *      (_answeredWriteIsFinal): the server did the work, and a repeat would do it again or answer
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
  private shouldRetry(
    error: ApiError,
    method: string,
    retryOnStatuses: number[],
    responseIsFinal = false,
    byDefault = false,
    keyed = false,
    answered = false,
    answeredOk = false
  ): boolean {
    // ABORTED at status 0 is the caller's abort, and an ETIMEDOUT from this client's
    // deadline (or the transport's headers timer) is its own timeout: both final. A
    // server's answer that names the code (body or X-Hoody-Error-Code) is retried
    // by its status like any other.
    if (error.status === 0 && error.code === 'ABORTED') {
      return false;
    }
    if (error.status === 0 && error.code === 'ETIMEDOUT' && _isDeadline(error.cause)) {
      return false;
    }
    // A redirect this client refused to follow is the same answer on every attempt.
    if (error.code === 'REDIRECT_REFUSED') {
      return false;
    }
    // The body outgrew the limit the caller set: a second download would outgrow it again. A request
    // middleware's refusal is the call's answer, not a failure to retry.
    if (error.code === _RESPONSE_TOO_LARGE || error.code === _REQUEST_REFUSED) {
      return false;
    }
    // A change that may have been made (DOMAIN_CHANGE_UNCONFIRMED): the caller reads the resource
    // before anything is sent again.
    if (error.status > 0 && typeof error.code === 'string' && RETRY_FINAL_CODES.includes(error.code)) {
      return false;
    }
    // So is a runtime with no fetch, and a file that changed while it was sent (_bunRefusesChangedFile).
    if (error.status === 0 && ['FETCH_UNAVAILABLE', 'FILE_CHANGED'].includes((error.cause as { code?: string } | undefined)?.code ?? '')) {
      return false;
    }

    if (error.status === 0 && !answered && _neverDispatched(error)) {
      return true;
    }
    if (_answeredWriteIsFinal(method, answeredOk, keyed)) {
      return false;
    }
    const idempotentMethod = keyed || _IDEMPOTENT_METHODS.includes(method);
    if (byDefault && !idempotentMethod) {
      return false;
    }
    if (error.status > 0 && !responseIsFinal && typeof error.code === 'string' && RETRY_SAFE_CODES.includes(error.code)) {
      return true;
    }
    if (responseIsFinal) {
      return false;
    }

    // Any other network-level failure (status=0) may or may not have reached
    // the server. For idempotent methods retrying is safe. For POST/PATCH and
    // other non-idempotent methods the request may already have mutated
    // state — retrying can double-apply. Gate on idempotency.
    if (error.status === 0) {
      return idempotentMethod;
    }

    if (!idempotentMethod && error.status !== 429) {
      return false;
    }

    return retryOnStatuses.includes(error.status);
  }

  /**
   * Exponential backoff with bounded cap + optional server-directed
   * Retry-After delay. Without the cap, `retries: 15` with persistent 503
   * produces multi-minute sleeps; without Retry-After, we violate RFC 9110
   * §10.2.3 by ignoring server-directed backoff.
   */
  private getRetryDelayMs(baseDelayMs: number, attempt: number, retryAfterMs?: number): number {
    const MAX_RETRY_DELAY_MS = 30000;
    if (typeof retryAfterMs === 'number' && Number.isFinite(retryAfterMs) && retryAfterMs >= 0) {
      return Math.min(retryAfterMs, MAX_RETRY_DELAY_MS);
    }
    const exponentialDelay = baseDelayMs * Math.pow(2, Math.max(0, attempt - 1));
    const jitter = Math.floor(Math.random() * 50);
    return Math.min(exponentialDelay + jitter, MAX_RETRY_DELAY_MS);
  }

  /**
   * Parse Retry-After header (delta-seconds or HTTP-date) into milliseconds.
   */
  private parseRetryAfter(headers: Headers | undefined, nowMs: number = Date.now()): number | undefined {
    if (!headers) return undefined;
    const raw = headers.get('retry-after');
    if (!raw) return undefined;
    const trimmed = raw.trim();
    if (/^\d+$/.test(trimmed)) {
      const secs = parseInt(trimmed, 10);
      if (Number.isFinite(secs) && secs >= 0) return secs * 1000;
      return undefined;
    }
    const dateMs = Date.parse(trimmed);
    if (Number.isFinite(dateMs)) {
      const delta = dateMs - nowMs;
      return delta > 0 ? delta : 0;
    }
    return undefined;
  }

  /**
   * Single-flight token refresh. Without this, N concurrent 401s each run
   * onTokenExpired/refreshToken independently — servers that rotate tokens
   * per refresh call see last-setToken-wins races with in-flight retries
   * stranded on stale tokens. Cache the in-flight refresh Promise so
   * siblings share one round-trip.
   */
  /** config.finalizers, taken at construction (see IHttpClientConfig.finalizers). */
  #finalizers: NonNullable<IHttpClientConfig['finalizers']>;
  private refreshTokenPromise: Promise<string | undefined> | null = null;
  private tryRefreshToken(error: ApiError): Promise<string | undefined> {
    if (this.refreshTokenPromise) return this.refreshTokenPromise;
    // Clear the slot only if it still holds THIS flight: an owner may have
    // dropped it (HoodyClient does on a new session generation) and a newer
    // flight may occupy it by the time this one settles.
    const flight: Promise<string | undefined> = this.doRefreshToken(error).finally(() => {
      if (this.refreshTokenPromise === flight) this.refreshTokenPromise = null;
    });
    this.refreshTokenPromise = flight;
    return flight;
  }

  private async doRefreshToken(error: ApiError): Promise<string | undefined> {
    const fromTokenExpiredHook = await this.config.onTokenExpired(error);
    if (typeof fromTokenExpiredHook === 'string' && fromTokenExpiredHook.length > 0) {
      return fromTokenExpiredHook;
    }

    const fromRefreshCallback = await this.config.refreshToken();
    if (typeof fromRefreshCallback === 'string' && fromRefreshCallback.length > 0) {
      return fromRefreshCallback;
    }

    return undefined;
  }

  /**
   * True when url is inside the API's credential scope: the baseURL's origin
   * and path, or a realm host of it ({realmId}.api.hoody.com).
   *
   * The path matches on a segment boundary: a base of /v1/ covers /v1 and
   * /v1/x but not /v10/x. The realm exception requires the base's scheme AND
   * port: a realm name on another port is another service.
   *
   * A realm host is exactly one label, a 24-hex realm id, in front of the
   * base host. No other subdomain is in scope, the kit hosts withComputer()
   * derives from a base with no api. label (computers.<base host>) included,
   * so a kit request never carries the account bearer.
   *
   * Both URLs are resolved as the transport resolves them (resolveDestination),
   * and an omitted baseURL is the page's origin, where the browser transport
   * sends a same-origin request. A URL that does not resolve is outside.
   */
  private isSameOriginAndPath(url: string, baseURL: string): boolean {
    const target = this.resolveDestination(url);
    const base = this.resolveDestination(baseURL === '' ? '/' : baseURL);
    return target !== undefined && base !== undefined && this.withinBase(target, base);
  }

  /** The scope rule of isSameOriginAndPath, over two resolved URLs. */
  private withinBase(target: URL, base: URL): boolean {
    if (target.protocol !== 'http:' && target.protocol !== 'https:') {
      return false;
    }
    const sameOrigin = target.origin === base.origin;
    const realmSubdomain = target.protocol === base.protocol
      && target.port === base.port
      && target.hostname.endsWith('.' + base.hostname)
      && /^[0-9a-f]{24}$/i.test(target.hostname.slice(0, -base.hostname.length - 1));
    if (!sameOrigin && !realmSubdomain) {
      return false;
    }
    let basePath = base.pathname;
    while (basePath.endsWith('/')) {
      basePath = basePath.slice(0, -1);
    }
    return basePath === ''
      || target.pathname === basePath
      || target.pathname.startsWith(basePath + '/');
  }

  /**
   * url resolved the way this runtime's fetch resolves it: against the page
   * (_transportBase) when there is one, as an absolute URL otherwise;
   * undefined when it does not resolve. Every scope decision goes through
   * this, so a spelling the URL parser rewrites (HTTPS://, //host, a
   * backslash for a slash, a tab inside the scheme) is judged by where the
   * request actually goes: HTTPS://elsewhere and //elsewhere are never
   * API-relative, and the API bearer never goes with them.
   */
  private resolveDestination(url: string): URL | undefined {
    try {
      const base = _transportBase();
      return base === undefined ? new URL(url) : new URL(url, base);
    } catch {
      return undefined;
    }
  }

  /**
   * True when a request must not carry the API bearer: the URL it was built
   * into resolves outside the API's credential scope, or it was given as a
   * full URL to a client without a baseURL. Judged on the built URL, not on
   * how the path was spelled: a path of //elsewhere, joined onto the page's
   * origin, is elsewhere.
   */
  private isExternalDestination(isFullUrl: boolean, url: string): boolean {
    return (isFullUrl && !this.config.baseURL) || this.credentialScope(url) !== 'api';
  }

  /**
   * Remove the client's own Authorization, in every spelling. Header names are
   * case-insensitive, so a delete of "Authorization" alone would leave a
   * configured "authorization" to ride out to an external host. `callHeaders` are the
   * request's own headers: an Authorization there is put back (see below).
   */
  private deleteAuthorization(headers: Record<string, string>, callHeaders?: Record<string, string>): void {
    for (const name of Object.keys(headers)) {
      if (name.toLowerCase() === 'authorization') {
        delete headers[name];
      }
    }
    // What is withheld from another host is the client's own credential (the
    // account token, a configured Authorization header). An Authorization the
    // caller put on THIS request is for this request's destination: a script
    // behind hoody-exec that reads a Bearer token has no other way to get it.
    if (callHeaders) {
      for (const [name, value] of Object.entries(callHeaders)) {
        if (name.toLowerCase() === 'authorization' && typeof value === 'string' && value.length > 0) {
          headers.Authorization = value;
        }
      }
    }
  }

  /**
   * Whether buildHeaders adds the SDK's own X-Hoody-Client-Version to a request: only on one built for the API
   * (`external` false) of a client whose target is 'account' (on a 'kit' client the base URL is a kit or
   * daemon), and only when neither the client's configured headers nor the call's own headers name the
   * header in any case. A value the caller set is the caller's, whatever it is, the SDK version included.
   */
  private addsClientVersion(customHeaders: Record<string, string> | undefined, external: boolean): boolean {
    if (external || this.config.target === 'kit') return false;
    const name = _CLIENT_VERSION_HEADER.toLowerCase();
    const named = (h: Record<string, string> | undefined) => Object.keys(h ?? {}).some((n) => n.toLowerCase() === name);
    return !named(this.config.headers) && !named(customHeaders);
  }

  /**
   * The request a middleware sent, without the X-Hoody-Client-Version the SDK itself added (`sdkAdded`, from
   * addsClientVersion) when the middleware moved it from `url` to a destination outside the API's scope.
   * request(), stream() and prepareUpgrade() all apply it, so no route lets the SDK's header reach a kit host.
   * A header the caller set is never removed; neither is one a middleware put in place of the SDK's.
   */
  private withoutMovedClientVersion(
    sent: IHttpClientMiddlewareRequestContext,
    url: string,
    sdkAdded: boolean
  ): IHttpClientMiddlewareRequestContext {
    if (!sdkAdded || sent.url === url || !this.isExternalDestination(_isFullUrl(sent.url), sent.url)) {
      return sent;
    }
    const headers: Record<string, string> = {};
    for (const [name, value] of Object.entries(sent.headers)) {
      if (name.toLowerCase() === _CLIENT_VERSION_HEADER.toLowerCase() && value === SDK_VERSION) continue;
      headers[name] = value;
    }
    return { ...sent, headers };
  }

  /**
   * The credential scope a URL belongs to: 'api' for the API (the baseURL and
   * its realm hosts), otherwise the origin the URL resolves to.
   *
   * A URL that does not resolve (a relative URL with no page to resolve it
   * against, which Node's fetch refuses) is the API's only when it provably
   * stays on whatever origin it is resolved against (_isOriginRelative);
   * any other has no scope and matches no other URL. A non-HTTP URL is its
   * own scope: every opaque origin serialises as "null".
   */
  private credentialScope(url: string): string {
    const target = this.resolveDestination(url);
    if (target === undefined) {
      return _isOriginRelative(url) ? 'api' : 'unresolved ' + url;
    }
    if (this.isSameOriginAndPath(target.href, this.config.baseURL)) {
      return 'api';
    }
    if (target.protocol !== 'http:' && target.protocol !== 'https:') {
      return 'opaque ' + target.href;
    }
    return target.origin;
  }

  /**
   * A credential header set for one destination never follows a middleware's
   * URL rewrite to another.
   *
   * When one middleware step moves the request into another credential scope,
   * every credential header that step did not set itself (same name, same
   * value as before the step) is dropped. The step's own credential headers
   * are kept, because it chose them for the new destination, and later steps
   * may add more. Without this, the API bearer (set before any middleware)
   * and a kit credential (kit auth is the FIRST middleware) rode out to
   * whatever origin a later middleware pointed the request at.
   *
   * A credential header is one the redaction set names (_isCredentialHeader)
   * or one recorded under middlewareContext._credentialHeaders: kitAuth sent
   * under a header name the operator chose, which no pattern can know. The
   * names recorded before the step (namesBefore) are carried into the context
   * it returns, so a middleware that replaces middlewareContext cannot erase
   * them from confinement or from the ApiError redaction.
   */
  private confineCredentials(
    urlBefore: string,
    headersBefore: Record<string, string>,
    namesBefore: { headers: string[]; params: string[] },
    next: IHttpClientMiddlewareRequestContext
  ): IHttpClientMiddlewareRequestContext {
    const context = _carryCredentialNames(namesBefore, next);
    if (context.url === urlBefore
      || this.credentialScope(context.url) === this.credentialScope(urlBefore)) {
      return context;
    }
    const recorded = new Set<string>();
    for (const name of _credentialHeadersOf(context.middlewareContext)) {
      recorded.add(name.toLowerCase());
    }
    // Every value per lower-cased name: a header can be present in two
    // casings (config 'Authorization' plus per-request 'authorization'), and
    // a single-value map let the losing casing's credential through.
    const before = new Map<string, Set<string>>();
    for (const [name, value] of Object.entries(headersBefore)) {
      const key = name.toLowerCase();
      const values = before.get(key) ?? new Set<string>();
      values.add(value);
      before.set(key, values);
    }
    const headers: Record<string, string> = { ...context.headers };
    for (const [name, value] of Object.entries(headers)) {
      const credential = _isCredentialHeader(name) || recorded.has(name.toLowerCase());
      if (credential && before.get(name.toLowerCase())?.has(value)) {
        delete headers[name];
      }
    }
    // A credential carried as a query parameter (a kitAuth token rule with a
    // param, recorded by the proxy-auth middleware under
    // middlewareContext._credentialQueryParams) follows the same rule: a value
    // that was on the URL before this step does not travel to the new origin.
    const names = _credentialQueryParamsOf(context.middlewareContext);
    let url = context.url;
    const nextUrl = names.length > 0 ? this.resolveDestination(context.url) : undefined;
    const prevUrl = names.length > 0 ? this.resolveDestination(urlBefore) : undefined;
    if (nextUrl !== undefined && prevUrl !== undefined) {
      let changed = false;
      for (const name of names) {
        const prevValues = prevUrl.searchParams.getAll(name);
        if (prevValues.length === 0) continue;
        const current = nextUrl.searchParams.getAll(name);
        const kept = current.filter((value) => !prevValues.includes(value));
        if (kept.length !== current.length) {
          nextUrl.searchParams.delete(name);
          for (const value of kept) nextUrl.searchParams.append(name, value);
          changed = true;
        }
      }
      if (changed) url = nextUrl.toString();
    }
    return { ...context, url, headers };
  }

  private async applyRequestMiddleware(
    initialContext: IHttpClientMiddlewareRequestContext,
    routeTag?: object,
    skipCaller = false
  ): Promise<IHttpClientMiddlewareRequestContext> {
    // A request middleware (or finalizer) that throws has refused the request: request() reads the mark to answer
    // REQUEST_REFUSED and not to retry. Cleared on entry, because the context is reused by the next attempt.
    _requestRefusals.delete(initialContext);
    try {
      return await this.runRequestMiddlewares(initialContext, routeTag, skipCaller);
    } catch (error) {
      _requestRefusals.add(initialContext);
      throw error;
    }
  }

  private async runRequestMiddlewares(
    initialContext: IHttpClientMiddlewareRequestContext,
    routeTag?: object,
    skipCaller = false
  ): Promise<IHttpClientMiddlewareRequestContext> {
    // Header names are case-insensitive: a middleware that sets content-type next to
    // the default Content-Type replaces it, it does not add a second one (which fetch
    // would join into application/json, text/plain).
    let context = _withFoldedHeaders(initialContext);

    for (const middleware of this.middlewaresFor(skipCaller)) {
      if (!middleware.onRequest) continue;
      // Snapshot what this step starts from: a middleware may edit the context
      // in place rather than return a new one.
      const urlBefore = context.url;
      const headersBefore: Record<string, string> = { ...context.headers };
      const namesBefore = _credentialNamesOf(context.middlewareContext);
      const nextContext = await middleware.onRequest(context);
      if (nextContext) {
        context = nextContext;
      }
      context = _withFoldedHeaders(context);
      // Scope is checked after EVERY step, so the final URL never carries a
      // credential that was chosen for a different destination.
      context = this.confineCredentials(urlBefore, headersBefore, namesBefore, context);
    }

    // Finalizers run last, whatever use() and setMiddlewares() did to the
    // middleware list, with the same confinement after each step.
    for (const finalize of this.#finalizers) {
      const urlBefore = context.url;
      const headersBefore: Record<string, string> = { ...context.headers };
      const namesBefore = _credentialNamesOf(context.middlewareContext);
      const nextContext = await finalize(context, routeTag);
      if (nextContext) {
        context = nextContext;
      }
      context = _withFoldedHeaders(context);
      context = this.confineCredentials(urlBefore, headersBefore, namesBefore, context);
    }

    return context;
  }

  /**
   * True when a request carries a credential: a header the redaction set names
   * (Authorization, Cookie, X-*-Token, the computer claim, ...), a header
   * recorded as a kit credential under a name the operator chose, or a
   * recorded credential query parameter on its URL.
   */
  private carriesCredential(
    url: string,
    headers: Record<string, string>,
    middlewareContext: unknown
  ): boolean {
    const recorded = new Set<string>();
    for (const name of _credentialHeadersOf(middlewareContext)) {
      recorded.add(name.toLowerCase());
    }
    for (const name of Object.keys(headers)) {
      if (_isCredentialHeader(name) || recorded.has(name.toLowerCase())) {
        return true;
      }
    }
    const params = _credentialQueryParamsOf(middlewareContext);
    if (params.length === 0) {
      return false;
    }
    const target = this.resolveDestination(url);
    return target === undefined || params.some((name) => target.searchParams.has(name));
  }

  /**
   * Send one request through executeRequest; a request that carries a
   * credential never follows a redirect blindly.
   *
   * fetch follows a redirect by default and strips only Authorization, Cookie
   * and Proxy-Authorization on a cross-origin hop, so a kit credential under
   * any other header name (X-Hoody-Token, X-Hoody-Computer-Claim, a kitAuth
   * header the operator named) and a credential query parameter reached
   * whatever origin a server's Location named. A credentialed request is sent
   * with redirect: 'manual' and its hops are followed here, at most
   * MAX_CREDENTIALED_HOPS of them, and only while each one stays in the
   * credential scope the request was addressed to (credentialScope: the API
   * and its realm hosts, or one origin). A hop anywhere else is refused with
   * an ApiError (code REDIRECT_REFUSED) and nothing is sent there. A browser
   * does not reveal where a manual redirect leads (an opaqueredirect
   * response), so there every redirect of a credentialed request is refused.
   *
   * A redirect that would send a request body to another origin (a 307 or
   * 308, or a 301 or 302 of anything but a POST) is refused the same way,
   * whatever the body holds and whether or not the request carries a
   * credential: a sign-in POST sends its password in the body with no
   * credential header. A request with a body is therefore always followed
   * here hop by hop. A redirect that turns the request into a body-less GET
   * (303, or 301 and 302 of a POST) is followed as before, and so is one that
   * stays on the same origin. In a web browser's page or worker, which does
   * not reveal where a manual redirect leads, a request with a body is
   * refused on every redirect, as a credentialed one is: there is no way to
   * tell a harmless one from one that would forward the body.
   *
   * A value sent as JSON is encoded once, before the first hop
   * (_bodyForHops), and every hop that keeps the body sends that same text: a
   * toJSON() or a getter runs once. Any other body (text, bytes, a Blob, a
   * FormData, a stream) is handed to fetch as given on every hop.
   *
   * Methods follow fetch: 303 turns anything but HEAD into a body-less GET,
   * 301 and 302 turn a POST into one, and 307 and 308 resend the method and
   * body (a streamed body, which cannot be sent twice, is refused).
   * One sent with redirect: 'error' goes out with 'manual', and any redirect it gets is refused.
   * One sent with 'manual' gets a redirect back as its answer (in a web browser, which hides it, a refusal).
   *
   * `trackHops` (request() sets it for a method that is not idempotent and
   * for a responseIsFinal request): a request without credentials follows its
   * redirects here too, wherever they lead, as fetch would (at most 20). A
   * failure after the first hop was answered is marked `afterDispatch`: a
   * script that ran and answered 3xx, whose destination then refused the
   * connection, is not "never dispatched" and is not sent again. Any other
   * request without credentials goes out unchanged.
   */
  private async sendConfined(
    method: string,
    url: string,
    headers: Record<string, string>,
    body: unknown,
    timeoutMs: number,
    signal: AbortSignal | undefined,
    redirect: 'follow' | 'error' | 'manual' | undefined,
    middlewareContext: unknown,
    trackHops = false,
    extras?: IFetchExtras
  ): Promise<Response> {
    if (redirect === 'manual') {
      const response = await this.executeRequest(method, url, headers, body, timeoutMs, signal, 'manual', extras);
      if (response.type === 'opaqueredirect') {
        throw this.redirectRefusal(
          "The page answered with a redirect, and a browser does not show it. With response: 'json' you get its status and headers.",
          response.status, method.toUpperCase(), url, middlewareContext, true
        );
      }
      return response;
    }
    // A request that sends the browser's cookies (credentials 'include') carries a credential too.
    const confined = redirect !== 'error'
      && (this.carriesCredential(url, headers, middlewareContext) || extras?.credentials === 'include');
    // A body is never resent to another origin: such a request follows its redirects here
    // (in a web browser's page or worker, an opaque redirect is refused).
    const bodyHops = body !== undefined && body !== null;
    if (redirect === 'error') {
      // Sent with 'manual' and refused here: fetch's own redirect error reads as a network
      // failure (status 0, "fetch failed"), and a caller could retry it as one.
      const response = await this.executeRequest(method, url, headers, body, timeoutMs, signal, 'manual', extras);
      const status = response.status;
      const isRedirect = status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
      if (response.type === 'opaqueredirect'
        || (isRedirect && (response.headers?.get('location') ?? null) !== null)) {
        try {
          await response.body?.cancel();
        } catch {
          // Discarded either way.
        }
        throw this.redirectRefusal(
          'this request never follows a redirect', status, method.toUpperCase(), url, middlewareContext
        );
      }
      return response;
    }
    if (!confined && !trackHops && !bodyHops) {
      return this.executeRequest(method, url, headers, body, timeoutMs, signal, redirect, extras);
    }
    const MAX_CREDENTIALED_HOPS = confined ? 5 : 20;
    // One budget for the whole chain, not one per hop: each hop gets what is
    // left of timeoutMs, and a hop with nothing left is not sent.
    const hasBudget = Number.isFinite(timeoutMs) && timeoutMs > 0;
    const deadline = hasBudget ? Date.now() + timeoutMs : 0;
    let hopMethod = method.toUpperCase();
    let hopUrl = url;
    let hopHeaders: Record<string, string> = { ...headers };
    // A JSON value is encoded once: every hop that keeps the body sends the same text.
    let hopBody = _bodyForHops(body);
    // The limit of a large body follows its way (executeRequest): each hop has the whole of it.
    const largeBody = extras?.generalLimit === true && _largeBodyBytes(hopBody) > 0;
    for (let hops = 0; ; hops++) {
      const hopTimeoutMs = hasBudget && !largeBody ? deadline - Date.now() : timeoutMs;
      if (hasBudget && hopTimeoutMs <= 0) {
        const expired = new Error('The request timed out before redirect ' + hops + ' could be followed');
        expired.name = 'AbortError';
        throw expired;
      }
      let response: Response;
      try {
        response = await this.executeRequest(
          hopMethod, hopUrl, { ...hopHeaders }, hopBody, hopTimeoutMs, signal, 'manual', extras
        );
      } catch (error) {
        // A server already answered this request (the redirect): a failure on a later hop,
        // even a refused connection, is after dispatch, never "nothing was sent".
        if (hops > 0 && error !== null && typeof error === 'object') {
          try { Object.defineProperty(error, 'afterDispatch', { value: true, configurable: true }); } catch { /* frozen */ }
        }
        throw error;
      }
      if (response.type === 'opaqueredirect') {
        throw this.redirectRefusal(
          'the server answered with a redirect, and a browser does not reveal where it leads',
          response.status, hopMethod, hopUrl, middlewareContext
        );
      }
      const status = response.status;
      const isRedirect = status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
      // Read only on a redirect: an injected transport may answer with a bare
      // response-like object that has no headers.
      const location = isRedirect ? response.headers?.get('location') ?? null : null;
      if (location === null) {
        return response;
      }
      try {
        await response.body?.cancel();
      } catch {
        // The hop's body is discarded either way.
      }
      const current = this.resolveDestination(hopUrl);
      let next: URL | undefined;
      try {
        next = current === undefined ? undefined : new URL(location, current);
      } catch {
        next = undefined;
      }
      if (next === undefined || (next.protocol !== 'http:' && next.protocol !== 'https:')
        || (confined && this.credentialScope(next.href) !== this.credentialScope(hopUrl))) {
        throw this.redirectRefusal(
          'HTTP ' + status + ' points outside the destination the request was addressed to',
          status, hopMethod, hopUrl, middlewareContext
        );
      }
      if (hops + 1 > MAX_CREDENTIALED_HOPS) {
        throw this.redirectRefusal(
          'more than ' + MAX_CREDENTIALED_HOPS + ' redirects', status, hopMethod, hopUrl, middlewareContext
        );
      }
      const toGet = status === 303
        ? hopMethod !== 'HEAD'
        : (status === 301 || status === 302) && hopMethod === 'POST';
      if (!toGet && hopBody !== undefined && hopBody !== null && next.origin !== current?.origin) {
        throw this.redirectRefusal(
          'HTTP ' + status + ' would send the request body to another origin',
          status, hopMethod, hopUrl, middlewareContext
        );
      }
      if (toGet) {
        hopMethod = 'GET';
        hopBody = undefined;
        const kept: Record<string, string> = {};
        for (const [name, value] of Object.entries(hopHeaders)) {
          const lower = name.toLowerCase();
          if (lower !== 'content-type' && lower !== 'content-length' && lower !== 'content-encoding'
            && lower !== 'content-language' && lower !== 'content-location') {
            kept[name] = value;
          }
        }
        hopHeaders = kept;
      } else if (typeof ReadableStream !== 'undefined' && hopBody instanceof ReadableStream) {
        throw this.redirectRefusal(
          'HTTP ' + status + ' asks for the streamed request body again, which cannot be sent twice',
          status, hopMethod, hopUrl, middlewareContext
        );
      }
      hopUrl = next.href;
    }
  }

  /**
   * The ApiError sendConfined throws; the URL is redacted, the credentials never leave. It is one
   * of _SDK_MADE_ERRORS: toApiError adds the attempt facts and the call's redactBodyKeys.
   */
  private redirectRefusal(
    reason: string,
    status: number,
    method: string,
    url: string,
    middlewareContext: unknown,
    reasonIsAll = false
  ): ApiError {
    const redactedUrl = _redactUrl(url, _credentialQueryParamsOf(middlewareContext));
    const refusal = new ApiError({
      message: reasonIsAll ? reason : 'Refused to follow a redirect: ' + reason + '. The request carries credentials, '
        + 'which are sent only to the destination it was addressed to.',
      status,
      code: 'REDIRECT_REFUSED',
      url: redactedUrl,
      method,
      request: { method, url: redactedUrl },
    });
    _SDK_MADE_ERRORS.add(refusal);
    return refusal;
  }

  private async applyResponseMiddleware<T>(
    initialContext: IHttpClientMiddlewareResponseContext<T>,
    skipCaller = false
  ): Promise<IHttpClientMiddlewareResponseContext<T>> {
    let context = initialContext;

    for (const middleware of this.middlewaresFor(skipCaller)) {
      if (!middleware.onResponse) continue;
      const nextContext = await middleware.onResponse(context);
      if (nextContext) {
        context = nextContext;
      }
    }

    return context;
  }

  private async applyErrorMiddleware(
    context: IHttpClientMiddlewareErrorContext,
    skipCaller = false
  ): Promise<void> {
    for (const middleware of this.middlewaresFor(skipCaller)) {
      if (!middleware.onError) continue;
      await middleware.onError(context);
    }
  }

  /**
   * The middleware a request runs: every one, or (skipCallerMiddlewares) only the SDK's own kit authentication
   * middleware, taken when the request starts each step, so a caller hook added meanwhile is not among them.
   */
  private middlewaresFor(skipCaller: boolean): IHttpClientMiddleware[] {
    if (!skipCaller) return this.config.middlewares;
    return this.config.middlewares.filter((m) => (m as { _proxyAuthMiddleware?: unknown })._proxyAuthMiddleware === true);
  }

  /** With a signal, an abort ends the wait early (_sleepUnlessAborted). */
  private async sleep(ms: number, signal?: AbortSignal): Promise<void> {
    if (signal !== undefined) return _sleepUnlessAborted(ms, signal);
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  private nextRequestId(): string {
    this.requestCounter += 1;
    return `req-${Date.now()}-${this.requestCounter}`;
  }

  /**
   * Normalize all responses into a stable API envelope: { statusCode, message, data }.
   *
   * A body that already is the envelope keeps every other top-level field it carries
   * (`propagation`, `pagination`, `total`/`limit`/`offset`, `metadata`): those are documented
   * parts of the answer, and dropping them left the caller no way to read them. Its `message`
   * may be absent (`{statusCode, data}`, the API's `/auth/available-regions`); it is filled in
   * from the status text. The generated types (RESPONSE_ENVELOPE_FIELDS) follow the same rule.
   */
  private normalizeResponseEnvelope(
    payload: unknown,
    statusCode: number,
    statusText: string,
    bodyAsData = false,
    etag: string | null = null
  ): { statusCode: number; message: string; data: unknown; [field: string]: unknown } {
    const fallbackMessage = statusText || (statusCode >= 200 && statusCode < 300 ? 'OK' : 'Request completed');

    if (!bodyAsData && payload && typeof payload === 'object' && !Array.isArray(payload)) {
      const record = payload as Record<string, unknown>;
      // Parity with the browser http-client. A numeric `statusCode`, an own `data` key, and a
      // `message` that is a string when present: a looser gate (`message` OR `data`) would
      // reshape a resource that merely has one of those field names.
      const looksLikeEnvelope =
        typeof record.statusCode === 'number'
        && (!Object.prototype.hasOwnProperty.call(record, 'message') || typeof record.message === 'string')
        && Object.prototype.hasOwnProperty.call(record, 'data');

      if (looksLikeEnvelope) {
        const { statusCode: envelopeStatus, message, data, ...siblings } = record;
        return {
          statusCode: envelopeStatus as number,
          message: typeof message === 'string' ? message : fallbackMessage,
          data,
          ...(etag ? { etag } : {}),
          ...siblings,
        };
      }
    }

    return {
      statusCode,
      message: fallbackMessage,
      data: payload ?? null,
      ...(etag ? { etag } : {}),
    };
  }
}
