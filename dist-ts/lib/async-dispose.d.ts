/**
 * `await using` support for the handles the tunnel helpers return.
 *
 * `Symbol.asyncDispose` is missing on older runtimes, and there a computed
 * `[Symbol.asyncDispose]` key in an object literal becomes the string key
 * "undefined". The method is therefore attached only where the runtime has the
 * symbol; `close()` / `stop()` work everywhere.
 */
export declare function withAsyncDispose<T extends object>(target: T, dispose: () => Promise<void>): NoInfer<T> & {
    [Symbol.asyncDispose](): Promise<void>;
};
