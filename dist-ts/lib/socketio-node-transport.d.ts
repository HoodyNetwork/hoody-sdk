/**
 * The engine.io transports the events socket uses outside a browser.
 *
 * engine.io-client's Node WebSocket transport constructs the `ws` copy that
 * engine.io-client itself resolves. After an upgrade that keeps an old
 * lockfile, that copy can predate the fragment caps (`ws` < 8.21.1). The class
 * here constructs the SDK's own `ws` instead, with the caps stated, and
 * inherits everything else: Node `doWrite` (per-packet compression,
 * `perMessageDeflate.threshold`), binary type, `autoUnref` and the lifecycle,
 * but for the shorter wait after a close that the events line asks for (`doClose`).
 *
 * Node, Bun and Deno only. The browser bundles replace this module with
 * `socketio-node-transport.browser.ts` (build.config.ts), which keeps transport
 * names, so neither `ws` nor engine.io's Node transport reaches a browser.
 */
import { NodeWebSocket } from 'engine.io-client';
import { io as socketIoLookup } from 'socket.io-client';
type WsOptions = Record<string, any>;
/** engine.io's Node WebSocket transport, opened with the SDK's `ws` and its receive caps. */
export declare class SdkNodeWebSocket extends NodeWebSocket {
    /** Open the WebSocket with the SDK's `ws` and its receive caps, sending the cookies engine.io holds for the connection. */
    createSocket(uri: string, protocols: string | string[] | undefined, opts: WsOptions): any;
    /**
     * Close the WebSocket. With the option `closeAnswerMs` (the events line sets it) its socket ends when the other
     * side does not answer within that time: after a change of network (a laptop that slept) nobody answers any more,
     * and `ws` waits 30 s with a timer and a socket that keep the program from ending. Without the option, as for the
     * exported `io()`, nothing changes: a program may have sent something that is still leaving over a slow line.
     */
    doClose(): void;
}
/**
 * The `transports` option as engine.io must receive it here: a list of
 * transport CLASSES, in the caller's order. engine.io maps a list by name only
 * when its first entry is a string and then maps every entry, so a mixed list
 * breaks either way; the whole list is therefore normalised. `'websocket'`
 * becomes the SDK class, `'polling'` and `'webtransport'` engine.io's Node
 * classes, and a class the caller supplies is kept as given. No list means
 * websocket only.
 */
export declare function normalizeEventsTransports(transports: unknown): unknown[];
/**
 * The options the exported `io` and `io.Manager` hand to socket.io-client.
 * With no options argument at all, a new options object with engine.io's
 * default order (polling, websocket, webtransport) and the SDK's websocket
 * class. Options the caller passes are handed on as they are, never read,
 * copied or wrapped here, exactly as socket.io-client's own `io` receives them.
 */
export declare function withSdkIoTransports(opts: unknown): unknown;
/**
 * socket.io-client's `io` factory for Node, Bun and Deno, as the package entry
 * exports it. Same signature and the same `io.Manager`, `io.Socket`, `io.io`
 * and `io.connect`; the only difference is the default websocket transport,
 * `SdkNodeWebSocket` instead of engine.io-client's own, so the socket is built
 * by the `ws` the SDK resolves (in Node.js and Deno the SDK's own copy, with
 * its receive caps) rather than the copy engine.io-client resolves for
 * itself, when it is called without options. Options the caller passes are
 * used exactly as given.
 * Managers are shared with socket.io-client's own `io()` per origin, as
 * before: the options of the call that created a shared Manager decide its
 * transports.
 */
export declare const io: typeof socketIoLookup;
export {};
