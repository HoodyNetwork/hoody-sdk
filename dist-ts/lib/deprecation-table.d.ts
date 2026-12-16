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
export declare const DEPRECATED_METHOD_WARNINGS: readonly IDeprecatedMethodWarning[];
export declare const DEPRECATED_OPTION_WARNINGS: readonly IDeprecatedOptionWarning[];
/** The method warning for `path`, or undefined (the method does not warn). */
export declare function methodWarning(path: string): IDeprecatedMethodWarning | undefined;
/** The deprecated options of a wrapped method (`proxyLogs.list`) that warn. */
export declare function optionWarnings(method: string): IDeprecatedOptionWarning[];
