/**
 * The local hop of `hoody share`: a small
 * HTTP proxy on 127.0.0.1 between the tunnel and `rclone serve webdav`.
 *
 *   - It rewrites WebDAV `Destination` to its path and query. The tunnel
 *     delivers with `Host: 127.0.0.1:<port>`, while `MOVE` and `COPY` carry
 *     `Destination: https://<public host>/…`; x/net/webdav answers 502 when
 *     the two hosts differ, so renames would fail. A path resolves against
 *     the request's own Host.
 *   - With `root` (the shared folder) an upload replaces a file only once it
 *     has arrived whole (`putWhole`).
 *   - With `deletes` as well, a DELETE waits until the computer has nothing
 *     left to send (`share-deletes.ts`). Without, it is forwarded.
 *   - A folder's listing is passed on only when it is whole.
 *   - While the shared folder itself is gone (renamed, or its disk unplugged)
 *     every request is answered 503. rclone would show an empty folder, and
 *     the next upload would make a new one under the old name.
 *   - Everything else is forwarded as it came: method, target, header names,
 *     case, order and values, and the bodies, streamed both ways and never
 *     buffered. Only the connection's own headers (`Connection` and what it
 *     names, `Keep-Alive`, `Proxy-Connection`, `Upgrade`) are left to each hop.
 *   - It counts requests in flight and when the last one arrived or ended;
 *     stop uses both to keep serving while the computer is still sending.
 *
 * It never logs: headers carry the share's credentials, bodies carry files.
 */
import { type WaitingDeletesOptions } from './share-deletes.js';
export interface ShareHop {
    /** The port the tunnel forwards to. */
    readonly port: number;
    /** Requests whose response has not ended yet. */
    inFlight(): number;
    /** When the last request arrived or ended (`now()` clock); 0 before the first. */
    lastRequestAt(): number;
    /** The line for a stop while deletions wait for files still arriving; null when there is nothing to tell. */
    deletesText(): string | null;
    /** The computer has confirmed that it holds nothing more: carry out the deletions that wait. */
    finishDeletes(): Promise<void>;
    /** Deletions that still wait are told, and not carried out. */
    close(): Promise<void>;
}
/** How deletions that wait learn when they may be carried out, and where they are told. */
export type ShareHopDeletes = Pick<WaitingDeletesOptions, 'dirty' | 'open' | 'kept' | 'say' | 'everyMs'>;
export interface ShareHopOptions {
    host?: string;
    now?: () => number;
    /** The folder the WebDAV server serves. Without it every request is only forwarded. */
    root?: string;
    /** Only with `root`, and not for a read-only share: there rclone refuses a DELETE itself. */
    deletes?: ShareHopDeletes;
    /** What a person should know. */
    say?: (level: 'info' | 'warn', message: string) => void;
}
/**
 * `Destination` as the upstream must see it: an absolute URL becomes its path
 * and query, byte for byte (no decoding or re-encoding, dot segments kept; a
 * fragment is dropped). A value that is already a path, or anything that is
 * not an absolute URL, is left as it is.
 */
export declare function rewriteDestination(value: string): string;
/** `raw` (as `rawHeaders` holds it) without the connection's own headers; `Destination` rewritten if asked. */
export declare function forwardHeaders(raw: readonly string[], opts: {
    rewriteDestination: boolean;
}): string[];
/**
 * How long rclone may answer from the listing it has just read (`--dir-cache-time`): not at all. A program that writes
 * over a file empties it first. A listing made at that moment shows it empty, and with 50 ms that went to everybody who
 * asked in that time: the computer then read a file just saved as empty, without an error. The price: once a folder has
 * been deleted, rclone's clean-up timer (twice this time) starts again without a pause and keeps a processor busy, and
 * for every single file of a listing it reads the whole folder again.
 */
export declare const SERVE_LISTING_MS = 0;
/** Start the hop in front of the WebDAV server on `127.0.0.1:<upstreamPort>`. */
export declare function startShareHop(upstreamPort: number, opts?: ShareHopOptions): Promise<ShareHop>;
