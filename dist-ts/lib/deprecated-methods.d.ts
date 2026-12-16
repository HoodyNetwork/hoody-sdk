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
/** Warn once per process (per code) that a deprecated method or option was used. */
export declare function warnDeprecatedOnce(code: string, message: string): void;
/** Attach the deprecated methods to their service prototypes (idempotent). */
export declare function patchDeprecatedMethods(): void;
