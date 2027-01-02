/**
 * Tunnel WebSocket session client. Handles HELLO handshake, BIND,
 * stream dispatch, v2 multi-WS, v3 frame batching, and protocol flow
 * control (per-session + per-stream CreditGate).
 */
import { type Frame } from "./tunnel-protocol-types.js";
import type { ProxyAuth, ProxyAuthPolicy } from "./proxy-auth.js";
/** Why a tunnel session ended, as `onClose` listeners receive it. */
export interface TunnelCloseInfo {
    /** True when this side ended it: `close()`, or a superseding `connect()`. */
    deliberate: boolean;
    /** The WebSocket close code of the primary socket, when it closed first. */
    code?: number;
    /** The number in the kit's GOAWAY (a `ResetCode`), when that is what ended the session. */
    goawayCode?: number;
    /** What ended the session, in words. */
    reason: string;
}
/**
 * A tunnel session failure with a stable `code`:
 *  - `SESSION_LIMIT`: the kit already holds its maximum number of sessions.
 *  - `RESUME_EXPIRED`: the session to resume is no longer parked by the kit.
 *  - `REFUSED`: the kit refused the handshake for another stated reason.
 *  - `CLOSED_BEFORE_HELLO`: the socket closed with no HELLO_OK and no reason.
 */
export declare class TunnelSessionError extends Error {
    readonly code: "SESSION_LIMIT" | "RESUME_EXPIRED" | "REFUSED" | "CLOSED_BEFORE_HELLO";
    /** WebSocket close code, when the refusal came as (or with) a close. */
    readonly closeCode?: number;
    /** The kit's GOAWAY that refused the handshake, when one came: its code and message. */
    readonly goaway?: {
        code?: number;
        message: string;
    };
    constructor(code: TunnelSessionError["code"], message: string, closeCode?: number, goaway?: {
        code?: number;
        message: string;
    });
}
/**
 * Close `session` as `close()` does, except that a handshake still in flight
 * is given up with CLOSE_KEEP_SESSION, not ended: when the kit has already
 * resumed the session for it, the session stays parked for the next attempt.
 * For the tunnel client's own handshake limit; not part of the package API.
 */
export declare function abandonTunnelHandshake(session: TunnelSession): Promise<void>;
export interface ConnectOptions {
    url: string;
    /**
     * Kit credential for the proxy's permission rule on the tunnel service,
     * carried on the WebSocket upgrade: headers in Node / Bun, `?token=` in a
     * browser (a computerClaim credential is Node-only). A policy selects
     * `services.tunnel`, then `default`. Never the account token.
     */
    kitAuth?: ProxyAuth | ProxyAuthPolicy;
    /**
     * Opens the WebSocket instead of this client, for `url` and with `subprotocol`: for a
     * caller with its own way to sockets. The login is then the caller's too, `kitAuth` is
     * not used. The socket may be open already when it is given.
     */
    openSocket?: (url: string, subprotocol: string) => WebSocket | Promise<WebSocket>;
    /** If set, ask the kit to resume this session (HELLO.resume.sessionId). */
    resumeSessionId?: string;
    /**
     * v2 multi-WebSocket. If >1, SDK negotiates `hoody-tunnel.v2` and opens
     * additional secondary WebSockets up to `connectionsGranted` from the
     * server. Defaults to 1 (v1 single-socket).
     */
    maxConnections?: number;
}
export interface JoinTicket {
    index: number;
    nonce: string;
    expiresMs: number;
}
export interface ResumedBind {
    bindId: number;
    kind: string;
    mode: string;
    computerPort: number;
    /**
     * PULL only: the loopback address the kit's listener is bound to.
     *
     * The port does not identify a PULL listener on its own — the bind host may
     * be any address in `127.0.0.0/8`, and two listeners can hold the same port
     * on different addresses. Absent for EXPOSE, which binds `0.0.0.0`.
     */
    bindAddr?: string;
    /** The label sent with the BIND, as the kit kept it. Absent when none was. */
    label?: string;
}
export interface HelloResult {
    sessionId: string;
    resumed: boolean;
    resumedBinds: ResumedBind[];
    /** What this kit can do beyond the first version, by name: `bind-label`. After connect() always
     *  there, and empty for an older one. */
    capabilities?: string[];
    /** v2 only: kit-granted maximum concurrent WS for this session. */
    connectionsGranted?: number;
    /** v2 only: tickets for secondary WS (one per index 1..M-1). */
    joinTickets?: JoinTicket[];
    /** Kit-advertised per-stream initial send window (bytes). Used to size
     *  the SDK's outbound CreditGate on each stream. */
    streamWindow: number;
    /** Kit-advertised per-session initial send window (bytes). */
    sessionWindow: number;
}
export interface BindOptions {
    kind: "http" | "tcp";
    mode: "expose" | "pull";
    /**
     * Computer port to bind. Pass `0`, `undefined`, or `null` to let the kit
     * pick a random available port (PULL: kernel ephemeral; EXPOSE: random in 20000-65534).
     */
    computerPort?: number | null;
    label?: string;
    /** For EXPOSE: evict any existing binding on the same port. PULL: not supported in v1. */
    takeover?: boolean;
    /** For PULL: loopback host (default 127.0.0.1, also accepts ::1). Ignored for EXPOSE. */
    host?: string;
}
export interface BindResult {
    bindId: number;
    computerPort: number;
    publicUrl?: string;
}
/** A bind the kit took back from a live session, as `onBindRevoked` listeners receive it. */
export interface TunnelBindRevoked {
    bindId: number;
    /** The kit's reason, e.g. "taken over by another session". */
    reason: string;
}
type FrameHandler = (frame: Frame) => void | Promise<void>;
/** Receives every frame after the handshake, with the socket that delivered
 *  it; calls `session.dispatchFrame()` for the frames it does not handle. */
export type InboundRouter = (frame: Frame, deliveredOn: WebSocket) => void;
/**
 * Tunnel session client.
 * Connects to the kit via WebSocket, performs HELLO handshake,
 * and handles BIND + stream dispatch with protocol flow control.
 */
export declare class TunnelSession {
    private options;
    /** Primary WebSocket — always index 0. Session-scoped frames travel here. */
    private ws;
    /** All WebSockets (primary at 0, secondaries at 1..M-1). v1 sessions: len=1. */
    private wsAll;
    /** Per-stream WS pin: stream_id → ws that delivered STREAM_OPEN. */
    private streamWs;
    /** v3 per-WS batching buffers. Frames enqueued in the same microtask are
     * concatenated into one WS message on the next microtask tick. */
    private wsBatch;
    private sessionId;
    private lastHello;
    private nextBindRef;
    private bindPromises;
    /** Drain all pending bind() promises with an error. Used when we
     *  receive a malformed BIND_OK/BIND_ERR so callers don't hang forever. */
    private rejectAllBindPromises;
    private streamHandlers;
    private connected;
    /** Session-level outbound credit. Sized from `hello.sessionWindow`.
     *  Consumed before sendData enqueues; replenished when peer sends
     *  WINDOW(0, n). */
    private sessionCredit;
    /** Per-stream outbound credit. Key = streamId. Sized from
     *  `hello.streamWindow` on first send to the stream. Replenished when
     *  peer sends WINDOW(streamId, n). Closed on EOF / RESET / session-close. */
    private streamCredit;
    /** Cached initial windows from HELLO_OK, used to lazily create per-stream
     *  gates when the SDK first sends to a stream. */
    private initialStreamWindow;
    private initialSessionWindow;
    /** Tombstone set of stream IDs that have been explicitly closed via
     *  RESET (full close) or secondary-WS drop. sendData rejects sends
     *  targeting a closed stream even if the CreditGate has been
     *  garbage-collected from streamCredit. Bounded LRU to cap memory on
     *  long-lived sessions: oldest entry evicted once size > maxClosedStreams.
     *  Stale eviction is safe because peer-side stream IDs are monotonically
     *  increasing — a freshly-allocated ID is never reused, so a wrongly
     *  evicted "still-closed" tombstone can't cause us to send to a stream
     *  that's actually live. */
    private closedStreams;
    private static readonly maxClosedStreams;
    /** In-flight connect: reference to the not-yet-HELLO_OK primary WS so
     *  close() can tear it down even before `this.ws` is populated. */
    private connectingWs;
    /** In-flight connect reject callback so close() can cancel a pending connect. */
    private connectReject;
    /** In-flight v2 secondary WSes (pre-JOIN_OK). close() must close these so
     *  `Promise.all(openSecondary)` in connect() can reject rather than hang. */
    private pendingSecondaries;
    /** Monotonic generation counter bumped on every connect() supersede and
     *  on close(). Each in-flight connect captures its generation in a
     *  closure; handlers (HELLO_OK, JOIN_OK, Promise.all catch) check the
     *  live counter before touching shared state so a late message from a
     *  superseded socket cannot clobber the new session's `this.ws`,
     *  `sessionId`, or `wsAll`. */
    private connectGeneration;
    /** External close listeners — fired once from `close()` so consumers
     *  (e.g. the upgrade forwarder that owns an upstream TCP socket) can tear
     *  down resources tied to the session lifecycle rather than per-stream
     *  EOF frames, which never fire on an abrupt WS drop. */
    private closeListeners;
    /** Set when the session ends (drop, kit end, close()); cleared by the next connect(). */
    private endedInfo;
    /** Binds this session holds on the kit: BIND_OK and resumed binds, minus confirmed UNBINDs. */
    private liveBinds;
    /** Resolves the UNBIND wait of an in-progress close(); null when none is waiting. */
    private unbindSettled;
    /** The in-progress close(), so concurrent calls share one teardown. */
    private closing;
    /** The kit's last GOAWAY message on this connection, for the close reason. */
    private goawayReason;
    /** Set by setInboundRouter(). Configuration, not session state: connect()
     *  and close() keep it. */
    private inboundRouter;
    /** `onBindRevoked` listeners. Kept across connect() and close(), like the router. */
    private bindRevokedListeners;
    /**
     * Create a session for the tunnel WebSocket at `options.url`. Nothing is opened until
     * `connect()`. Throws when `options` carries the retired `token` option (use `kitAuth`).
     */
    constructor(options: ConnectOptions);
    /**
     * Route every frame received after HELLO_OK / JOIN_OK, on every socket of
     * this session, through `router` instead of the default dispatcher.
     *
     * Set it before connect() when the kit may open a stream as soon as HELLO_OK
     * is out, as it does for a resumed session's binds: HELLO_OK and that
     * STREAM_OPEN can arrive in one read, and both are handled before the code
     * after `await connect()` runs, so a router installed there drops the request.
     */
    setInboundRouter(router: InboundRouter | null): void;
    private routeInbound;
    /**
     * Why this session ended, or null while it has not (never connected, or
     * connected and up). `onClose` listeners registered after the end are never
     * called: read this first when attaching to a session someone else opened.
     */
    getCloseInfo(): TunnelCloseInfo | null;
    /** Register a listener fired exactly once on session close. Returns an
     *  unsubscribe function. Use for resources whose lifecycle is tied to the
     *  session itself (e.g. an upgrade socket forwarded through a stream that
     *  may never receive an EOF frame if the peer aborts). The listener is
     *  told why: `info.deliberate` is false for a drop or a kit-side end. */
    onClose(fn: (info: TunnelCloseInfo) => void): () => void;
    /**
     * Register a listener for a bind the kit takes back while the session stays
     * up: another session took its port over (`takeover`). The bind serves no
     * more traffic, and `close()` no longer releases it. Returns an unsubscribe
     * function.
     */
    onBindRevoked(fn: (info: TunnelBindRevoked) => void): () => void;
    /** Session id assigned by the kit in HELLO_OK. Available after `connect()` resolves. */
    getId(): string;
    /** Full HELLO_OK result including `resumed` and `resumedBinds`. Null before connect(). */
    getHello(): HelloResult | null;
    /** Open one tunnel WebSocket with the kit credential on its upgrade. */
    private openSocket;
    /**
     * A socket from `options.openSocket` can be open, or closed again, before our handlers are
     * on it. Its event does not come twice, so run the handler it is for. One that is still
     * closing has its close event, and the reason in it, ahead of it.
     */
    private catchUp;
    /** Resolve an openSocket() result; a supersede during the wait closes it. */
    private settleSocket;
    /**
     * Open the tunnel WebSocket, send HELLO and wait for the kit's HELLO_OK; with
     * `maxConnections` above 1 it also opens the extra sockets the kit grants. Resolves with the
     * session id. Rejects with `TunnelSessionError` when the kit refuses the handshake or the socket
     * closes first, and with a plain `Error` for a malformed HELLO_OK or when no HELLO_OK arrives
     * within 30 seconds. Calling it on a session that is already up replaces that session: its
     * streams and pending binds end.
     */
    connect(): Promise<string>;
    private openSecondary;
    /** Dispatch an already-decoded frame (public for setupAutoForwarding to avoid double-decode). */
    dispatchFrame(frame: Frame, deliveredOn?: WebSocket): void;
    /** Returns all WebSockets in this session (primary at 0). */
    getAllWebSockets(): (WebSocket | null)[];
    private handleFrame;
    /** Emit a WINDOW(streamId, increment) frame. Used to refill peer's send
     *  credit after we consume inbound DATA. Uses tolerant sendFrame (no throw
     *  on closed WS) because WINDOW is optional replenishment — if the WS is
     *  gone the flow is already dead. */
    private sendWindow;
    /**
     * Bind a port. If `computerPort` is omitted, `null`, or `0`, the kit picks
     * a random available port (PULL: kernel-assigned ephemeral; EXPOSE: random
     * in 20000-65534 range). The assigned port is returned in `BindResult.computerPort`.
     */
    bind(opts: BindOptions): Promise<BindResult>;
    /** Register a handler for frames on a specific stream ID */
    onStream(streamId: number, handler: FrameHandler): void;
    /**
     * Remove stream handler. With `handler`, only if it is still the one registered: a
     * request ending late must not remove a later request's handler for the same ID (a
     * fresh kit session after a reconnect numbers its streams from 2 again).
     */
    offStream(streamId: number, handler?: FrameHandler): void;
    /**
     * The connection this session is on: it changes with every `connect()` and `close()`.
     * Something started on one connection does nothing to the next (see tunnel-http-pump's
     * `streamEnd`).
     */
    getGeneration(): number;
    /** Send a raw frame. v3 batching: frames enqueued in the same event-loop
     * tick are coalesced into one WS message, cutting ws.send calls ~3-4×.
     * PING/PONG/GOAWAY flush pending first and ship immediately.
     *
     * Silently drops if the target WebSocket is closed — this is the
     * safe/tolerant variant used by RESET / EOF / echo-PONG paths where
     * throwing would cascade errors across unrelated code paths.
     * For credit-tracked DATA frames, use `_sendFrameStrict` which throws
     * so `sendData` can release permits.
     *
     * Our own EOF or RESET ends our side of the stream: it is queued on the
     * pinned WS, then the pin is dropped, so no pin outlives a stream we end
     * (the peer sends no EOF/RESET for a stream we refused). What we may still
     * send for it (WINDOW refills, or a RESET that aborts it anyway) needs no
     * particular WS. */
    sendFrame(frame: Frame): void;
    /**
     * This side sent its EOF or RESET for `streamId`: no DATA may follow. A send
     * waiting for the stream's credit rejects and gives back the session credit it
     * holds, since the peer returns no credit for a stream that has ended.
     */
    private endOutbound;
    private sendFrameOn;
    /** Add one encoded frame to `target`'s batch, flushed at the end of this tick. */
    private enqueue;
    /** Strict variant of sendFrame — THROWS if the target WS is closed OR
     * if the frame can't be enqueued. Used by sendData() so permit release
     * on the catch path is triggered exactly when the frame didn't reach the
     * batching queue.
     *
     * Resolves target + enqueues atomically (no delegation to sendFrame's
     * second readyState check), so a race where the pin moves or the WS
     * closes between resolve-and-send can't silently drop the frame after
     * we've consumed credit. */
    private _sendFrameStrict;
    private flushBatch;
    /**
     * Secondary socket `ws` is gone, or can no longer send `frames` (queued for it). Called
     * from the flush that finds it closing and from its close, so each part is idempotent.
     *   - The session credit of the lost DATA comes back: the peer will never WINDOW it.
     *   - The lost RESETs go on the primary, as at enqueue (sendFrame).
     *   - Every other stream that lost a frame, or is pinned to `ws`, is reset on the
     *     primary, and its handler hears that as a RESET: the request aborts its local
     *     side (freeing its pool slot) and sends nothing more, since neither the rest of a
     *     body nor an EOF may follow bytes the peer never got.
     *   - A stream that already ended is left alone: its terminal frame went out (the
     *     pump's RESET falls back to the primary), and a second one would answer nothing.
     *     A lost EOF is the exception: that stream has not ended for the peer.
     */
    private secondaryLost;
    /** Bind an EXPOSE port. Omit `port` for a random available port in 20000-65534. */
    expose(port?: number | null, opts?: {
        label?: string;
        takeover?: boolean;
    }): Promise<BindResult>;
    /** Bind a PULL port. Omit `port` for an ephemeral kernel-assigned port. */
    pull(port?: number | null, opts?: {
        label?: string;
        host?: string;
    }): Promise<BindResult>;
    /** Send a STREAM_RESPONSE_HEAD */
    sendResponseHead(streamId: number, status: number, headers: [string, string][], final_?: boolean): void;
    /**
     * Send a DATA frame with protocol flow-control backpressure.
     *
     * Acquires `data.length` bytes of session + per-stream send credit
     * BEFORE enqueuing the frame. If either gate is closed mid-await the
     * opposite gate's already-acquired credit is returned (exactly-once
     * release on all failure paths).
     *
     * Rejects with an Error if the session is closed or the stream's
     * CreditGate has been torn down (EOF/RESET). Callers must handle this
     * (drop the stream, abort the upload, etc.) — hanging forever is not
     * an option.
     */
    sendData(streamId: number, data: Uint8Array): Promise<void>;
    /** Add a stream to the closed-tombstones set with bounded-LRU eviction.
     *  Set iteration order in JS is insertion order, so the first key is the
     *  oldest — delete it when we hit the cap. */
    private markStreamClosed;
    /** Send EOF. Zero-length, no credit needed. Closes the stream's outbound
     * CreditGate and marks the streamId as closed so subsequent sendData calls
     * reject cleanly. */
    sendEof(streamId: number): void;
    /**
     * Send RESET and release the stream's local state.
     *
     * The mirror of `sendEof`. Sending a raw RESET frame closes the stream on the
     * wire but leaves this side's CreditGate allocated, so every locally refused
     * stream (bad auth, denied destination, timeout) permanently grew
     * `streamCredit` for the life of the session, and a reused stream id would
     * inherit the stale gate.
     */
    sendReset(streamId: number, reason: string): void;
    /**
     * Close the session for good. A session that holds binds first sends UNBIND
     * for each and waits (briefly) for the kit to confirm: the kit otherwise
     * parks the binds for its takeover grace, as it does for a dropped
     * connection, and the port answers PORT_IN_USE until that runs out. The
     * wait also keeps the frames from being lost when the caller exits right
     * after `await close()`.
     */
    close(): Promise<void>;
    /**
     * End the session for good without waiting: its sockets are closed with code 1000 before this
     * returns and no UNBIND is sent. The kit takes that close as the end and frees the ports; if it
     * never arrives, they stay held for its takeover grace. For a page on its way out.
     */
    closeNow(): void;
    /** Send UNBIND for every live bind; resolve when all are answered, the primary closes, or the timeout runs out. */
    private releaseBinds;
    /** Synchronous teardown of every socket and every piece of session state. */
    private teardown;
    /** Full session-scoped state wipe. Used by connect() to supersede a
     *  prior session cleanly. close() does its own richer teardown (flushes
     *  pending batches first); this path is the "throw everything away"
     *  version for a reconnect-without-close.
     *
     *  Must also cancel any prior in-flight connect() (connectingWs /
     *  connectReject / pendingSecondaries) so a superseding connect() isn't
     *  racing a zombie handshake that can still mutate `this.ws`, credit
     *  gates, or `streamWs` between HELLO_OK and the next reset tick. */
    private resetSessionState;
}
export {};
