/**
 * Methods a published release had that the generated classes no longer emit, kept so that code written against it
 * still runs. Each is typed `@deprecated` with its replacement and warns once per process (a Node DeprecationWarning,
 * so `--no-deprecation` and `--throw-deprecation` apply).
 *
 *   api.auth.tokens.listAll / listIterator (hoody-sdk 1.0.4): helpers over `list()`, which answers every token in one
 *   response. The token list is not paged, so the generator no longer emits paging helpers for it; these return the
 *   same tokens `list()` does, `listAll` as an array and `listIterator` one at a time.
 *
 * Same declare-module + prototype-patch pattern as lib/files-service-extensions.ts, guarded by a Symbol.for marker.
 */
import { AuthTokensService } from '../generated/api/auth-tokens.service.js';
import type { ApiAuthTokensListResponse } from '../generated/types.js';
import { methodWarning } from './deprecation-table.js';

/** One token of `api.auth.tokens.list()`. */
export type AuthToken = NonNullable<ApiAuthTokensListResponse['data']>[number];
/** The options `api.auth.tokens.list()` takes, which listAll / listIterator pass on. */
export type AuthTokensListOptions = NonNullable<Parameters<AuthTokensService['list']>[0]>;

declare module '../generated/api/auth-tokens.service.js' {
  interface AuthTokensService {
    /**
     * Every token of the account (or of the calling token), as `list()` answers them.
     * @deprecated Use `list()` and read `data`: the token list is not paged, so one call already returns every token.
     */
    listAll(options?: AuthTokensListOptions): Promise<AuthToken[]>;
    /**
     * The tokens `list()` answers, one at a time (one request).
     * @deprecated Use `list()` and iterate `data`: the token list is not paged, so one call already returns every token.
     */
    listIterator(options?: AuthTokensListOptions): AsyncGenerator<AuthToken, void, unknown>;
  }
}

const warned = new Set<string>();

/** Warn once per process (per code) that a deprecated method or option was used. */
export function warnDeprecatedOnce(code: string, message: string): void {
  if (warned.has(code)) return;
  warned.add(code);
  const proc = (globalThis as { process?: { emitWarning?: (message: string, options: { type: string; code: string }) => void } }).process;
  if (proc && typeof proc.emitWarning === 'function') proc.emitWarning(message, { type: 'DeprecationWarning', code });
  else if (typeof console !== 'undefined') console.warn(`DeprecationWarning: ${message}`);
}

// the warning each helper prints is the deprecation table's (sdk-mappings.json reads the same entries)
const LIST_ALL_WARNING = methodWarning('api.auth.tokens.listAll')!;
const LIST_ITERATOR_WARNING = methodWarning('api.auth.tokens.listIterator')!;

/**
 * The tokens of one `list()` call, with the checks hoody-sdk 1.0.4's generated helpers made around it:
 * an AbortSignal already aborted (in any argument) ends the call before the request, and a `data` that
 * is present but not a list is an error, not an empty result. Same errors and messages as 1.0.4
 * (whose listAll went through listIterator, so both name listIterator).
 */
async function tokensOf(service: AuthTokensService, args: Parameters<AuthTokensService['list']>): Promise<AuthToken[]> {
  for (const maybeOpts of args as unknown[]) {
    const sig = (maybeOpts as { signal?: AbortSignal } | null | undefined)?.signal;
    if (sig && sig.aborted) {
      const reason = (sig as { reason?: unknown }).reason;
      throw reason instanceof Error ? reason : new Error('Paginator aborted before fetching next page.');
    }
  }
  const response = await service.list(...args);
  const data = (response as { data?: unknown } | null | undefined)?.data;
  if (data !== undefined && data !== null && !Array.isArray(data)) {
    throw new Error('listIterator: the response field "data" is not a list, so this response is not a page of items.');
  }
  return Array.isArray(data) ? (data as AuthToken[]) : [];
}

const PATCH_MARKER = Symbol.for('hoody.sdk.deprecated.methods');

/** Attach the deprecated methods to their service prototypes (idempotent). */
export function patchDeprecatedMethods(): void {
  const proto = AuthTokensService.prototype as unknown as Record<string | symbol, unknown>;
  if (proto[PATCH_MARKER]) return;
  Object.defineProperty(proto, PATCH_MARKER, { value: true });
  Object.defineProperty(proto, 'listAll', {
    configurable: true,
    writable: true,
    value: async function listAll(this: AuthTokensService, ...args: Parameters<AuthTokensService['list']>): Promise<AuthToken[]> {
      warnDeprecatedOnce(LIST_ALL_WARNING.code, LIST_ALL_WARNING.message);
      return tokensOf(this, args);
    },
  });
  Object.defineProperty(proto, 'listIterator', {
    configurable: true,
    writable: true,
    value: async function* listIterator(this: AuthTokensService, ...args: Parameters<AuthTokensService['list']>): AsyncGenerator<AuthToken, void, unknown> {
      warnDeprecatedOnce(LIST_ITERATOR_WARNING.code, LIST_ITERATOR_WARNING.message);
      for (const token of await tokensOf(this, args)) yield token;
    },
  });
}

patchDeprecatedMethods();
