/**
 * The deprecations hand-written SDK code warns about at run time, as data: which method or option, the warning
 * code and the message. lib/deprecated-methods.ts warns from these entries, and
 * generate.ts reads the same entries into sdk-mappings.json (`deprecatedWarns`, `deprecatedOptions[].warns`), so
 * what the catalogue says about a warning cannot drift from what the SDK does. No imports: the generator loads it.
 *
 * Generated methods are not listed here: an option key a published SDK had (header-names `deprecatedSdk`) warns
 * through the generated code, and generate.ts reads those from src/core/sdk-option-names `deprecatedOptionKeys`.
 */

/** A hand-written deprecated method: calling it prints one DeprecationWarning per process (per code). */
export interface IDeprecatedMethodWarning {
  /** `ns.service.method`, as scripts/check-sdk-surface.ts names it (`api.auth.tokens.listAll`). */
  path: string;
  code: string;
  message: string;
}

/** A deprecated option of a hand-written wrapper: passing it prints one DeprecationWarning per process (per code). */
export interface IDeprecatedOptionWarning {
  /** `ns.method` or `ns.service.method` of the wrapped method (`proxyLogs.list`). */
  method: string;
  /** The option key (`computerId`). */
  name: string;
  /** What to pass instead. */
  replacement: string;
  code: string;
  message: string;
}

const TOKENS_LIST_HELPERS = 'HOODY_SDK_AUTH_TOKENS_LIST_HELPERS';
const TOKENS_LIST_MESSAGE = 'api.auth.tokens.listAll() and listIterator() are deprecated: the token list is not paged; call list() and read data.';

export const DEPRECATED_METHOD_WARNINGS: readonly IDeprecatedMethodWarning[] = [
  { path: 'api.auth.tokens.listAll', code: TOKENS_LIST_HELPERS, message: TOKENS_LIST_MESSAGE },
  { path: 'api.auth.tokens.listIterator', code: TOKENS_LIST_HELPERS, message: TOKENS_LIST_MESSAGE },
];

// None today: the proxyLogs computerId / projectId options are spec query arguments again, sent as the published
// release sent them.
export const DEPRECATED_OPTION_WARNINGS: readonly IDeprecatedOptionWarning[] = [];

/** The method warning for `path`, or undefined (the method does not warn). */
export function methodWarning(path: string): IDeprecatedMethodWarning | undefined {
  return DEPRECATED_METHOD_WARNINGS.find((w) => w.path === path);
}

/** The deprecated options of a wrapped method (`proxyLogs.list`) that warn. */
export function optionWarnings(method: string): IDeprecatedOptionWarning[] {
  return DEPRECATED_OPTION_WARNINGS.filter((w) => w.method === method);
}
