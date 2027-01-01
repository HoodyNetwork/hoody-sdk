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
import { NodeWebSocket, NodeXHR, WebTransport } from 'engine.io-client';
import { io as socketIoLookup, Manager, Socket } from 'socket.io-client';
import { WebSocket as SdkWebSocket } from 'ws';
import { SDK_WS_CAPS } from './kit-ws-auth.js';

type WsOptions = Record<string, any>;
type WsConstructor = new (uri: string, protocols: string | string[] | undefined, opts: WsOptions) => unknown;
type ClosingSocket = { readyState: number; terminate?: () => void };

/** engine.io's Node WebSocket transport, opened with the SDK's `ws` and its receive caps. */
export class SdkNodeWebSocket extends NodeWebSocket {
    /** Open the WebSocket with the SDK's `ws` and its receive caps, sending the cookies engine.io holds for the connection. */
    override createSocket(uri: string, protocols: string | string[] | undefined, opts: WsOptions): any {
        // The cookie-jar merge of engine.io-client's own createSocket (websocket.node.js).
        const jar = (this.socket as unknown as { _cookieJar?: { cookies: Iterable<[string, { value: string }]> } } | undefined)?._cookieJar;
        if (jar) {
            opts.headers = opts.headers || {};
            opts.headers.cookie = typeof opts.headers.cookie === 'string'
                ? [opts.headers.cookie]
                : opts.headers.cookie || [];
            for (const [name, cookie] of jar.cookies) {
                opts.headers.cookie.push(`${name}=${cookie.value}`);
            }
        }
        return new (SdkWebSocket as unknown as WsConstructor)(uri, protocols, { ...opts, ...SDK_WS_CAPS });
    }

    /**
     * Close the WebSocket. With the option `closeAnswerMs` (the events line sets it) its socket ends when the other
     * side does not answer within that time: after a change of network (a laptop that slept) nobody answers any more,
     * and `ws` waits 30 s with a timer and a socket that keep the program from ending. Without the option, as for the
     * exported `io()`, nothing changes: a program may have sent something that is still leaving over a slow line.
     */
    override doClose(): void {
        const { ws, opts } = this as unknown as { ws?: ClosingSocket | null; opts?: { closeAnswerMs?: number } };
        super.doClose();
        const wait = opts?.closeAnswerMs;
        if (!wait || !ws || ws.readyState === 3 || typeof ws.terminate !== 'function') return;
        const timer = setTimeout(() => { if (ws.readyState !== 3) ws.terminate!(); }, wait);
        // The open socket itself keeps the program running until then; once it is closed, the timer must not.
        (timer as { unref?: () => void }).unref?.();
    }
}

const BY_NAME: Record<string, unknown> = {
    websocket: SdkNodeWebSocket,
    polling: NodeXHR,
    webtransport: WebTransport,
};

/**
 * The `transports` option as engine.io must receive it here: a list of
 * transport CLASSES, in the caller's order. engine.io maps a list by name only
 * when its first entry is a string and then maps every entry, so a mixed list
 * breaks either way; the whole list is therefore normalised. `'websocket'`
 * becomes the SDK class, `'polling'` and `'webtransport'` engine.io's Node
 * classes, and a class the caller supplies is kept as given. No list means
 * websocket only.
 */
export function normalizeEventsTransports(transports: unknown): unknown[] {
    if (transports === undefined || transports === null) return [SdkNodeWebSocket];
    if (!Array.isArray(transports)) {
        throw new TypeError('events: `transports` must be an array of transport names or classes');
    }
    return transports.map((entry) => {
        if (typeof entry === 'function') return entry;
        if (typeof entry === 'string' && Object.prototype.hasOwnProperty.call(BY_NAME, entry)) return BY_NAME[entry];
        throw new TypeError(
            `events: unknown transport ${typeof entry === 'string' ? JSON.stringify(entry) : typeof entry}; `
            + 'use "websocket", "polling", "webtransport" or a transport class',
        );
    });
}

/**
 * The options the exported `io` and `io.Manager` hand to socket.io-client.
 * With no options argument at all, a new options object with engine.io's
 * default order (polling, websocket, webtransport) and the SDK's websocket
 * class. Options the caller passes are handed on as they are, never read,
 * copied or wrapped here, exactly as socket.io-client's own `io` receives them.
 */
export function withSdkIoTransports(opts: unknown): unknown {
    if (opts === undefined) return { transports: [NodeXHR, SdkNodeWebSocket, WebTransport] };
    return opts;
}

/** socket.io-client's `Manager`, opened with the SDK's websocket class unless the caller passed options. */
class SdkIoManager extends Manager {
    constructor(uri?: any, opts?: any) {
        // socket.io-client's own argument shapes: `(opts)` or `(uri, opts)`.
        if (uri && typeof uri === 'object') {
            opts = uri;
            uri = undefined;
        }
        super(uri, withSdkIoTransports(opts) as any);
    }
}

/** socket.io-client's `io(uri?, opts?)`, with the SDK's websocket class unless the caller passed options. */
function sdkIoLookup(uri?: any, opts?: any): Socket {
    // socket.io-client's own argument shapes: `(opts)` or `(uri, opts)`.
    if (typeof uri === 'object') {
        opts = uri;
        uri = undefined;
    }
    return socketIoLookup(uri, withSdkIoTransports(opts) as any);
}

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
export const io: typeof socketIoLookup = Object.assign(sdkIoLookup, {
    Manager: SdkIoManager,
    Socket,
    io: sdkIoLookup,
    connect: sdkIoLookup,
}) as unknown as typeof socketIoLookup;
