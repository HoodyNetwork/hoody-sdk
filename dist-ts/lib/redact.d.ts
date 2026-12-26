/**
 * Shared redaction helpers used by every HTTP client surface
 * (browser http-client, CLI http-client, generated Node http-client via the
 * generator template's `_redactHeaders` import).
 *
 * Every redaction call site in the SDK must go through one of these helpers
 * so the secret-key set, the placeholder string, depth limit, and cycle
 * handling stay identical across surfaces. Drift between surfaces causes
 * silent leaks of credentials into error contexts and observability sinks.
 *
 * Matchers are deny-by-pattern (allowlist by structure of the key name)
 * rather than allowlist of safe keys: the secret universe is open-ended
 * (every backend, third-party API, and exec script defines its own
 * credential field names) but the structural patterns are bounded.
 */
export declare const SECRET_HEADER_RE: RegExp;
/**
 * True for a body field or query parameter name that carries a credential:
 * a name in SECRET_FIELD_RE, or one whose last word is a secret noun
 * (`current_password`, `key_file_pass`, `client_credentials`, `confirm_token`,
 * `sse_customer_key`, `otp_code`, `approver_lease`, `private_key_seed`). Names that only mention a
 * secret are not (`has_password`, `token_url`, `max_tokens`, `public_key`,
 * `idempotency_key`, `next_page_token`).
 */
export declare function isSecretFieldName(name: string): boolean;
/**
 * An absolute URL too long to parse cheaply: its userinfo and its whole query
 * string go, the rest stays. One pass over the text. Exported for its own test:
 * callers reach it through redactSensitiveValue, whose earlier scrubs would hide
 * a missing one here.
 */
export declare function scrubLongUrl(text: string): string;
export declare const BOT_KEY_VALUE_RE: RegExp;
/** Replace every Bot URL key secret in `text`, keeping its 12-character prefix. */
export declare function redactBotKeys(text: string, placeholder?: string): string;
/** Mask the fragment of every signup check link in `text` (the chat log's redaction uses it too). */
export declare function maskChallengeLinks(text: string): string;
/**
 * Scrub credential values out of free diagnostic text by shape: Hoody tokens
 * and Bot URL key secrets (prefix kept). For an output sink that prints text
 * assembled from several sources (headings, messages, stacks, inspected
 * objects): one call over the whole text covers every part.
 */
export declare function scrubDiagnosticText(text: string): string;
/**
 * The words of a network failure for a person at a terminal. The runtime the CLI is built with writes its own for
 * programmers ("pass `verbose: true` in the second argument to fetch()", "Is the computer able to access the url?"):
 * they name a function the reader never called and a computer that is not the one meant. A system code in front
 * (`ECONNRESET: `) stays, because messages are searched for it.
 */
export declare function plainNetworkWords(text: string): string;
/**
 * True for a header name in the secret set above. Exported so the browser
 * HttpClient's credential-scope check uses the same set the redactor does.
 */
export declare function isSecretHeaderName(name: string): boolean;
/**
 * `extraNames`: header names configured to carry a credential (the CLI's
 * renamed kit-token header, or the SDK's recorded kitAuth headers, see
 * CREDENTIAL_HEADERS_KEY), which an operator chose and the pattern cannot
 * know. Matched case-insensitively.
 */
export declare function redactHeaders(headers: Record<string, string>, extraNames?: readonly string[]): Record<string, string>;
/**
 * The middlewareContext key under which a request records the names of query
 * parameters that carry a credential (a kitAuth token with `param`, see
 * lib/proxy-auth.ts). The HTTP clients pass these names to `redactUrl` /
 * `redactSensitiveValue` and strip the parameters when a request leaves the
 * credential's origin. Value: `string[]`, deduplicated.
 */
export declare const CREDENTIAL_QUERY_PARAMS_KEY = "_credentialQueryParams";
/**
 * Record that `name` carries a credential in this request's URL. Mutates
 * `middlewareContext` (creating the array if absent, deduplicating) so every
 * holder of the context sees it, and returns the context — a new object when
 * none was given.
 */
export declare function recordCredentialQueryParam(middlewareContext: Record<string, unknown> | undefined, name: string): Record<string, unknown>;
/** The recorded credential parameter names of a middlewareContext (empty when none). */
export declare function credentialQueryParamsOf(middlewareContext: unknown): string[];
/**
 * The middlewareContext key under which a request records the names of the
 * headers that carry a credential (every header the kitAuth middleware sets,
 * including a `header` name the operator chose, which SECRET_HEADER_RE cannot
 * know). The HTTP clients treat these as credential headers when a request
 * leaves the credential's origin, and pass them to `redactHeaders` as
 * `extraNames`. Value: `string[]`, deduplicated.
 */
export declare const CREDENTIAL_HEADERS_KEY = "_credentialHeaders";
/**
 * Record that header `name` carries a credential in this request. Mutates
 * `middlewareContext` (creating the array if absent, deduplicating
 * case-insensitively) and returns it — a new object when none was given.
 */
export declare function recordCredentialHeader(middlewareContext: Record<string, unknown> | undefined, name: string): Record<string, unknown>;
/** The recorded credential header names of a middlewareContext (empty when none). */
export declare function credentialHeadersOf(middlewareContext: unknown): string[];
/**
 * Redact secret query params and URL userinfo. Unparseable URLs pass through
 * unchanged so error-attach paths never throw while scrubbing.
 *
 * `extraParamNames`: parameter names to redact in addition to the built-in
 * secret-name pattern — the request's recorded credential parameters
 * (`credentialQueryParamsOf(middlewareContext)`), whose names an operator
 * chose and the pattern cannot know. Matched case-insensitively.
 */
export declare function redactUrl(url: string, extraParamNames?: readonly string[]): string;
/**
 * Recursively clone an object/array with any secret key redacted. Protects
 * against circular references and caps recursion depth. A byte or stream
 * value becomes a placeholder with its type and size (`binaryPlaceholder`),
 * and an object that throws while it is read becomes `[unreadable]`: this
 * runs while an error is being built, and must not replace that error.
 *
 * `extraFieldNames`: names to treat as secret in addition to the built-in
 * pattern (the request's recorded credential query parameters). They redact
 * an object key of that name (e.g. a `query` record) and a `name=value` pair
 * inside any string value (e.g. a URL under a non-secret key).
 * Without `extraFieldNames` only the built-in pattern applies.
 */
export declare function redactSensitiveValue(v: unknown, _depth?: number, seen?: WeakSet<object>, extraFieldNames?: readonly string[]): unknown;
