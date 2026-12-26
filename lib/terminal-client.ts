/**
 * TerminalClient — Interactive Terminal with Duplex Streams
 *
 * Implements the Hoody Terminal binary WebSocket protocol. Provides both
 * stream-based and event-based APIs.
 *
 * Internally wraps the typed WebSocket client emitted from the AsyncAPI
 * spec ({@link TerminalSessionsConnectWebSocket}). The wire
 * protocol (byte-prefix framing, `tty` subprotocol, init JSON_DATA replay
 * on reconnect, FIFO frame ordering, generation-guarded close handling)
 * is owned by the typed client. This file is the stream adapter — it
 * translates Duplex reads/writes into typed sender calls and re-emits
 * typed callbacks as the documented event names.
 *
 * Usage (Stream-based):
 * ```typescript
 * const terminal = new TerminalClient('wss://...');
 * await terminal.connect();
 * process.stdin.setRawMode(true);
 * process.stdin.pipe(terminal);
 * terminal.pipe(process.stdout);
 * ```
 *
 * Usage (Event-based):
 * ```typescript
 * const terminal = new TerminalClient('wss://...');
 * terminal.on('data', (data) => process.stdout.write(data));
 * terminal.on('title', (title) => console.log('Title:', title));
 * await terminal.connect();
 * terminal.write('ls -la\n');
 * ```
 */

import { Duplex, type DuplexOptions } from 'stream';
import {
    TerminalSessionsConnectWebSocket,
    type IWebSocketConnectionOptions,
} from '../generated/terminal/terminal_connect-terminal-web-socket.websocket.js';
import { type ProxyAuth, base64Encode, credentialHeaderValue } from './proxy-auth.js';
import { isWebSocketUpgradeRefusedError, type WebSocketUpgradeRefusedError } from './websocket-errors.js';
import { retireAccessors } from './retired-accessor.js';
import { RetiredOptionError } from '../generated/errors.js';

/**
 * Terminal client options
 */
export interface TerminalClientOptions extends DuplexOptions {
    /** Terminal columns (default: 80) */
    cols?: number;
    /** Terminal rows (default: 24) */
    rows?: number;
    /**
     * Bound, in bytes, on the client's queue of unread output (a whole
     * number, default 8 MiB). Once a reader has asked for output, up to
     * `readableHighWaterMark` bytes (64 KiB by default; one piece of at most
     * 64 KiB when it is 0) more sits in the stream's own buffer and is never
     * dropped. After `setEncoding()` that allowance is counted at the most
     * bytes a character can take (3 for utf8), so it holds fewer bytes, never
     * more. Past the bound the oldest queued bytes are dropped after each
     * chunk's `'output'` event, and an `'output-dropped'` event reports how
     * many bytes went; a reader then gets the stream-buffer prefix, the gap,
     * then the newest output. The `'output'` event gets every chunk whatever
     * this is. A `read()` inside an `'output'` handler gets the current chunk
     * whole, even with a bound of 0: it moves everything still queued into
     * the stream's buffer, past the allowance, as before the bound existed;
     * a handler that reads less than it is given leaves the rest there,
     * outside this bound.
     * `Infinity` keeps everything (unbounded).
     */
    maxBufferedOutputBytes?: number;
    /** Auth token for the terminal service itself (sent in handshake) */
    token?: string;
    /**
     * Proxy authentication credentials. Used to authenticate against the
     * Hoody Proxy sitting in front of the terminal service. Five variants:
     *   - `password` → Authorization: Basic base64(user:pass)
     *   - `jwt` / `token` → Authorization: Bearer <value> (or custom header)
     *   - `token` with `param` → `?<param>=<value>` on the socket URL, in
     *     Node and browsers (the proxy rule reads only that parameter)
     *   - `computerClaim` → X-Hoody-Computer-Claim + X-Hoody-Token headers
     *   - `ip` → no-op (proxy verifies client IP)
     */
    kitAuth?: ProxyAuth;
    /**
     * Optional fresh-credentials provider. When set, `connect()` (including
     * the reconnect path) invokes this before building the WebSocket URL,
     * so rotated credentials are picked up on reconnect instead of re-using
     * the value captured at construction. Synchronous or async.
     *
     * If both `kitAuth` and `getKitAuth` are provided, the provider wins.
     * Returning `undefined` falls back to the static `kitAuth` option.
     *
     * Browsers put bearer/basic credentials in the `?token=...` query string
     * (because the WebSocket API forbids custom headers). Refreshing through
     * this provider is the ONLY way to avoid a reconnected browser socket
     * carrying a stale credential in its URL.
     */
    getKitAuth?: () => ProxyAuth | undefined | Promise<ProxyAuth | undefined>;
    /**
     * Optional fresh terminal-handshake-token provider. Same lifetime rules
     * as `getKitAuth` — called by `connect()` (including reconnect) so the
     * handshake carries a fresh value if the provider returns one.
     */
    getToken?: () => string | undefined | Promise<string | undefined>;
    /** Auto-connect on creation */
    autoConnect?: boolean;
    /** Reconnect on disconnect */
    reconnect?: boolean;
    /**
     * Max automatic reconnect attempts in one run of drops. A connection that
     * stays open for 10 seconds ends the run: the next drop starts from the
     * first attempt and the base `reconnectDelay` again.
     */
    maxReconnectAttempts?: number;
    /** Reconnect delay in ms */
    reconnectDelay?: number;
    /** Connection timeout in ms */
    timeout?: number;
    /**
     * Dead-link deadline in ms (default: 60000; 0 turns the check off).
     *
     * A network path that dies without a FIN or RST (laptop sleep, Wi-Fi or
     * mobile handover, NAT expiry) leaves the socket open with nothing on it.
     * The client sends a WebSocket ping every `livenessTimeout / 2`, the
     * first one that long after the socket opens (on Bun at once), and counts everything
     * inbound as life: frames, pongs, the kit's own pings. When nothing at
     * all has arrived for `livenessTimeout`, counted from the open, the
     * socket is torn down and 'disconnect' fires with code 1006 and reason
     * `liveness timeout`, then the normal reconnect path runs. An idle shell
     * is not a dead link: the kit answers every ping.
     *
     * The check needs a transport that exposes pings and pongs, which is the
     * `ws` package (the one in use whenever the connection carries headers, as
     * with every `kitAuth` header form), or Bun's own WebSocket. A browser
     * WebSocket and Node's built-in one expose neither, and there the check
     * is inactive.
     */
    livenessTimeout?: number;
    /**
     * A browser WebSocket and Node's built-in one show no HTTP status: a
     * server that refuses the upgrade (401, 403, 404) looks like a network
     * drop, and the automatic reconnect would run to its attempt cap. After
     * this many automatic attempts in a row that never opened (default 3;
     * 0 turns it off), the client sends one plain GET to the same URL: the
     * same query, the attempt's headers (none in a browser, which sends its
     * cookies instead), a 5 s timeout, redirects not followed. On 401, 403
     * or 404 the reconnect stops: 'error' carries a
     * WebSocketUpgradeRefusedError with the status and the server's error
     * code, then 'reconnect-failed'. Any other answer, or none, and the
     * backoff goes on; the next probe follows after as many failures again.
     * A transport that shows the status (the `ws` package) ends the series
     * with the same error at once, without a probe. The same option, default
     * and error as the generated WebSocket clients.
     */
    refusalProbeAfter?: number;
    /** Debug mode */
    debug?: boolean;

    // Terminal Session Configuration (via query parameters)
    /** Read-only mode — prevents input (optional). The earlier key `readonly` is refused. */
    readOnly?: boolean;
    /** Working directory to start in (optional) */
    cwd?: string;
    /** Shell type: bash, zsh, fish, tmux, etc. (optional) */
    shell?: 'bash' | 'zsh' | 'fish' | 'sh' | 'ssh' | 'tmux' | string;
    /** System user to spawn terminal as (optional) */
    user?: string;
    /** Environment variables as KEY=VALUE pairs (optional) */
    env?: string[] | Record<string, string>;
    /** Terminal session ID to reconnect to (optional) */
    terminal_id?: string;
    /**
     * Throwaway session (optional). Maps to the terminal kit's `?ephemeral=true`
     * query param: a connection with no terminal id gets a fresh session of its
     * own (id 5001-7999, reported by the 'terminal-id' event) instead of
     * joining the shared terminal "1", and the kit cleans the session up once
     * it is idle.
     */
    ephemeral?: boolean;
    /** DISPLAY variable for X11 apps. Server defaults to terminal_id or '1' if omitted. */
    display?: string;
    /** Auto-create `cwd` when the requested working directory doesn't exist yet (optional) */
    cwd_auto_create?: boolean;
    /** Attach to an existing process PID for monitoring instead of spawning a shell (optional) */
    pid?: string | number;
    /**
     * Base64-encoded command to auto-execute on spawn (optional). Maps to the
     * terminal kit's `?cmd=` query param. NOTE the kit does NOT run this as the
     * spawned process — it spawns the interactive shell and then TYPES the
     * decoded command into it (initial_cmd), so when the command exits the
     * session drops back to that shell and stays open.
     */
    cmd?: string;
    /**
     * Show the kit login "welcome" banner (optional). Maps to the terminal kit's
     * `?welcome=` query param, read by the server's `extract_welcome` (absent =
     * server default; `false` suppresses the banner; `true`/bare forces it).
     */
    welcome?: boolean;

    // SSH Bridge Parameters (via query parameters)
    /** Remote SSH server hostname/IP */
    ssh_host?: string;
    /** SSH username */
    ssh_user?: string;
    /** SSH port (default: 22) */
    ssh_port?: string;
    /** SSH password */
    ssh_password?: string;
    /** SSH private key (base64 encoded) */
    ssh_key?: string;
    /** SOCKS5 proxy host for SSH tunneling */
    socks5_host?: string;
    /** SOCKS5 proxy port (default: 1080) */
    socks5_port?: string;
    /** SOCKS5 proxy username */
    socks5_user?: string;
    /** SOCKS5 proxy password */
    socks5_pass?: string;
}

/**
 * Server preferences from SET_PREFERENCES message
 */
export interface TerminalPreferences {
    fontSize?: number;
    theme?: string;
    fontFamily?: string;
}

/** Shell types the kit commonly reports via SET_SHELL_TYPE. Open-ended on
 *  purpose: the wire value is the basename of whatever the session runs,
 *  and a server-configured shell can be anything. The literal members are kept for
 *  autocompletion; `(string & {})` admits every other server value without
 *  an unsound cast. */
export type ShellType = 'bash' | 'zsh' | 'fish' | 'sh' | 'ssh' | 'tmux' | (string & {});

// The refused-upgrade error type and its guard live in websocket-errors.ts, shared
// with the generated WebSocket clients; they stay exported from here too.
export type { WebSocketUpgradeRefusedError } from './websocket-errors.js';
export { isWebSocketUpgradeRefusedError } from './websocket-errors.js';

function upgradeRefusedError(status: number, code: string | undefined, via: 'upgrade' | 'probe'): WebSocketUpgradeRefusedError {
    const error = new Error(`WebSocket upgrade refused: HTTP ${status}`) as WebSocketUpgradeRefusedError;
    error.name = 'WebSocketUpgradeRefusedError';
    error.status = status;
    error.code = code ?? `HTTP_${status}`;
    error.via = via;
    return error;
}

/** Terminal client connection state */
export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

/** What the liveness check needs from a socket: the Node `ws` package's shape. */
interface LivenessSocket {
    ping(): void;
    terminate(): void;
    on(event: 'ping' | 'pong' | 'message', listener: () => void): unknown;
    off(event: 'ping' | 'pong' | 'message', listener: () => void): unknown;
    /** Set for a socket whose pongs come as events: until one came, its silence says nothing. */
    answersUnproven?: boolean;
}

function asLivenessSocket(socket: unknown): LivenessSocket | null {
    const s = socket as (Partial<LivenessSocket> & Partial<Pick<EventTarget, 'addEventListener' | 'removeEventListener'>>) | null | undefined;
    if (!s || typeof s.ping !== 'function' || typeof s.terminate !== 'function') return null;
    if (typeof s.on === 'function' && typeof s.off === 'function') return s as LivenessSocket;
    // Bun's own WebSocket: ping() and terminate() as in `ws`, pings and pongs as events.
    if (typeof s.addEventListener !== 'function' || typeof s.removeEventListener !== 'function') return null;
    return {
        ping: () => s.ping!(),
        terminate: () => s.terminate!(),
        on: (event, listener) => s.addEventListener!(event, listener),
        off: (event, listener) => s.removeEventListener!(event, listener),
        answersUnproven: true,
    };
}

/** The refusal for the removed terminal agent mode (`agent`, `onboarding`), in options or on the base URL. */
const AGENT_MODE_REMOVED =
    'TerminalClient: the terminal no longer has an agent mode, so the agent and onboarding options were removed. '
    + 'The agent runs in the Hub: open https://hub.hoody.com or run `hoody hub`.';

/**
 * Refuse the options the client no longer has. Checked at construction AND at URL
 * serialization, so a changed snapshot is caught too.
 *
 * `agent: true` asked for a session that runs the agent instead of a shell. The terminal
 * would now open an ordinary shell and whatever the caller writes next would be typed
 * into it, so the option is refused instead of being dropped without a word.
 * `onboarding` only meant something together with it. `false` and `undefined` ask for
 * nothing and pass.
 */
function assertNoRemovedOptions(options: TerminalClientOptions): void {
    // `readonly` is spelled `readOnly`. An old key would be dropped without a word and the
    // terminal would open WRITABLE, so it is refused by name.
    if ((options as { readonly?: unknown }).readonly !== undefined) {
        throw new RetiredOptionError('TerminalClient', 'readonly', 'readOnly');
    }
    const removed = options as { agent?: unknown; onboarding?: unknown };
    if (removed.agent || removed.onboarding) {
        throw new TypeError(AGENT_MODE_REMOVED);
    }
}

/**
 * How long a connection must stay open before a later drop starts a new run
 * of reconnect attempts (count and backoff from the start).
 */
const RECONNECT_STABLE_MS = 10_000;

/** Answers a `_read()` without adding bytes (see `flushOutputQueue`). */
const EMPTY_CHUNK = Buffer.alloc(0);

/** Largest piece handed to a reader whose stream has a high-water mark of 0. */
const ZERO_WATERMARK_PIECE_BYTES = 64 * 1024;

/**
 * A slice kept from a larger chunk, copied when it is under half of the
 * memory it would keep alive, so a few retained bytes never hold a dropped
 * frame's whole allocation.
 */
function detach(part: Buffer): Buffer {
    // Node's 8 KiB pool slabs are shared and small: never worth a copy.
    if (part.length * 2 >= part.buffer.byteLength || part.buffer.byteLength <= Buffer.poolSize) return part;
    const copy = Buffer.allocUnsafeSlow(part.length);
    part.copy(copy);
    return copy;
}

/**
 * Most source bytes one unit of `readableLength` can stand for once
 * `setEncoding()` is on (it then counts string length, not bytes): utf8 is up
 * to 3 bytes per UTF-16 unit, utf16le 2, the rest at most 1.
 */
function bytesPerReadableUnit(encoding: string | null): number {
    if (encoding === null) return 1;
    switch (encoding) {
        case 'latin1': case 'binary': case 'ascii': case 'hex': case 'base64': case 'base64url':
            return 1;
        case 'utf16le': case 'ucs2': case 'ucs-2': case 'utf-16le':
            return 2;
        default:
            return 3;
    }
}

/**
 * How every redraw of the terminal kit begins: parser and mode reset, normal
 * screen, history and screen cleared, cursor home. The kit sends a redraw to a
 * client that joins a running session, again when output arrived while it was
 * being sent, and to a client that fell far behind. Each begins its own frame.
 */
const REDRAW_START = Buffer.from('\x18\x1b[!p\x1b[0m\x1b[?6l\x1b[?7l\x1b[?1049l\x1b[3J\x1b[2J\x1b[H', 'latin1');

function startsWithRedraw(chunk: Buffer): boolean {
    return chunk.length >= REDRAW_START.length && REDRAW_START.equals(chunk.subarray(0, REDRAW_START.length));
}

/** Default `maxBufferedOutputBytes`: the same 8 MiB as the events stream. */
const DEFAULT_MAX_BUFFERED_OUTPUT_BYTES = 8 * 1024 * 1024;

/**
 * TerminalClient — Duplex stream for terminal I/O
 *
 * Implements Node.js Duplex stream interface plus terminal-specific events.
 * Internally delegates wire protocol handling to the generated typed WebSocket client.
 */
export class TerminalClient extends Duplex {
    private client: TerminalSessionsConnectWebSocket | null = null;
    private _url: string;
    private _state: ConnectionState = 'disconnected';
    private _terminalId: string = '';
    private _shellType: ShellType = 'bash';
    private _windowTitle: string = '';
    private _preferences: TerminalPreferences = {};
    private _cols: number;
    private _rows: number;
    private _token: string | undefined;
    private _debug: boolean;
    private _reconnect: boolean;
    private _maxReconnectAttempts: number;
    private _reconnectDelay: number;
    private _timeout: number;
    private _livenessTimeout: number;
    /**
     * Output not yet handed to the readable side, oldest first. `_read()`
     * moves it over as the reader asks; past `_maxBufferedOutputBytes` the
     * oldest is dropped (see `queueOutput`).
     */
    private _outputQueue: Buffer[] = [];
    private _outputQueueBytes: number = 0;
    private _maxBufferedOutputBytes: number;
    /** `_read()` asked for more and nothing was there yet: the next chunk goes straight through. */
    private _readPending: boolean = false;
    /** The chunk now being delivered to 'output' listeners (a read() then takes all queued output). */
    private _deliveringOutput: boolean = false;
    /** Output arrived on some connection of this client (see 'redraw'). */
    private _everHadOutput: boolean = false;
    /** Stops the liveness check of the current socket; null when none runs. */
    private _stopLiveness: (() => void) | null = null;
    /** Set when the liveness check tore the socket down, until its close is reported. */
    private _livenessTripped: boolean = false;
    private _lastActivityAt: number = 0;
    private _handshakeSent: boolean = false;
    /** holdSends() was called: every connection from the next one on opens held. */
    private _holdOnConnect: boolean = false;
    /** The current connection is held: nothing is sent on it (see holdSends). */
    private _sendsHeld: boolean = false;
    /**
     * A PAUSE went out on the current connection and no RESUME after it.
     * disconnect() sends the RESUME before closing: on a kit where a pause
     * outlives its client, a viewer that left paused froze the session's
     * program until someone attached again.
     */
    private _remotePaused: boolean = false;
    /** Sends the handshake of the current, held connection; null when none is owed. */
    private _heldHandshake: (() => void) | null = null;
    /**
     * A write that came while no connection could take it but one is coming
     * (the socket closing before its close is reported, the reconnect
     * backoff, a retry, a held connection). Its callback waits, so the
     * stream buffers what follows in order; it goes out when a connection
     * may send, or is refused with "Not connected" when none will.
     */
    private _heldWrite: { data: Buffer; callback: (error?: Error | null) => void } | null = null;
    /** Between an unplanned close and the end of the automatic reconnect it started. */
    private _autoReconnecting: boolean = false;
    /** Automatic attempts in a row that never opened (see refusalProbeAfter). */
    private _unopenedFailures: number = 0;
    /** URL and headers of the last attempt, for the refusal probe. */
    private _lastAttempt: { url: string; headers: Record<string, string>; browser: boolean } | undefined;
    /** The last error the typed client reported through 'error', so it is not reported twice. */
    private _lastBridgedError: unknown;
    private _options: TerminalClientOptions;
    private _unsubscribers: Array<() => void> = [];

    /**
     * Wrapper-owned reconnect machinery. The typed client's `reconnect` is
     * forced OFF (its built-in retry would bypass our `getKitAuth` /
     * `getToken` providers, replaying the cached URL + JSON_DATA bytes
     * verbatim — and stale credentials would persist across reconnect).
     * Instead, the wrapper schedules its own reconnect that calls
     * `_connectInner` again on every attempt, which re-runs the providers.
     */
    private _wrapperShouldReconnect: boolean = true;
    private _wrapperReconnectAttempts: number = 0;
    private _wrapperReconnectTimer: ReturnType<typeof setTimeout> | null = null;

    /**
     * Per-connect-call generation counter. Bumped synchronously inside
     * connect() and disconnect(). Bridge listeners and connect()'s catch
     * block compare a captured value against this counter — if they
     * differ, the closure belongs to a typed client we've already
     * replaced, and any state mutation/event re-emit MUST be a no-op.
     */
    private _connectGen: number = 0;

    /**
     * In-flight connect() promise. Concurrent callers (including any
     * synchronous re-entrants from the 'connecting' event listener)
     * share the same promise so they all observe the SAME outcome.
     * Allocated synchronously in connect() before any side effects.
     */
    private _pendingConnect: Promise<void> | null = null;

    /**
     * Per-cycle dedup for the 'close' event. The flag is reset at the
     * start of each connect cycle; within a cycle, manual disconnect()
     * + destroy() yields exactly one 'close'.
     */
    private _closeEmitted: boolean = false;

    /**
     * Create a client for the terminal WebSocket at `url`. Nothing is sent until `connect()`,
     * unless `options.autoConnect` is set; a failed auto-connect is emitted as `'error'` only when
     * a listener is attached. `options` is copied one level deep: setting or replacing a property of the
     * caller's object later has no effect, but a nested object such as `env` is shared, so change a copy
     * of it instead. Throws `RangeError` for a `maxBufferedOutputBytes` that is not a whole number of
     * bytes (0 or more, or `Infinity`), `TypeError` for the removed `agent` or `onboarding` option
     * (the agent runs in the Hub), and refuses the retired `readonly` option (it is spelled `readOnly`).
     */
    constructor(url: string, options: TerminalClientOptions = {}) {
        super({
            ...options,
            objectMode: false,
            readableObjectMode: false,
            readableHighWaterMark: options.readableHighWaterMark ?? 64 * 1024,
            writableHighWaterMark: options.writableHighWaterMark ?? 64 * 1024,
        });

        // Defensive copy: the guard below (and URL serialization later) must
        // judge OUR snapshot, not a caller-retained object that could gain a
        // conflicting key between construction and (re)connect.
        this._options = { ...options };
        assertNoRemovedOptions(this._options);
        this._url = url;
        this._cols = options.cols ?? 80;
        this._rows = options.rows ?? 24;
        const maxBuffered = options.maxBufferedOutputBytes ?? DEFAULT_MAX_BUFFERED_OUTPUT_BYTES;
        if (typeof maxBuffered !== 'number' || maxBuffered < 0 || !(Number.isInteger(maxBuffered) || maxBuffered === Infinity)) {
            throw new RangeError('maxBufferedOutputBytes must be a whole number of bytes, 0 or more (Infinity for no bound)');
        }
        this._maxBufferedOutputBytes = maxBuffered;
        this._token = options.token;
        this._debug = options.debug ?? false;
        this._reconnect = options.reconnect ?? true;
        this._maxReconnectAttempts = options.maxReconnectAttempts ?? 10;
        this._reconnectDelay = options.reconnectDelay ?? 1000;
        this._timeout = options.timeout ?? 30000;
        this._livenessTimeout = options.livenessTimeout ?? 60000;

        if (options.autoConnect) {
            this.connect().catch((err) => {
                if (this.listenerCount('error') > 0) {
                    this.emit('error', err);
                }
            });
        }
    }

    // ===========================================================================
    // Public Reads (methods, never getters)
    // ===========================================================================

    /** Current connection state */
    getState(): ConnectionState { return this._state; }

    /** Whether connected to server */
    isConnected(): boolean { return this._state === 'connected'; }

    /** Terminal ID assigned by server */
    getTerminalId(): string { return this._terminalId; }

    /** Shell type (bash, zsh, etc.) */
    getShellType(): ShellType { return this._shellType; }

    /** Window title */
    getWindowTitle(): string { return this._windowTitle; }

    /** Server preferences */
    getPreferences(): TerminalPreferences { return { ...this._preferences }; }

    /** Terminal columns */
    getCols(): number { return this._cols; }

    /** Terminal rows */
    getRows(): number { return this._rows; }

    /** WebSocket URL */
    getUrl(): string { return this._url; }

    /**
     * When the server was last heard on the current connection (ms since the
     * epoch; 0 before the first connect): the open, any frame, and, where the
     * transport reports them, pings and pongs.
     */
    getLastActivityAt(): number { return this._lastActivityAt; }

    // ===========================================================================
    // Connection Management
    // ===========================================================================

    /**
     * Connect to the terminal server.
     *
     * Concurrent callers share the in-flight attempt; synchronous re-entrants
     * from inside 'connecting' / 'connect' listeners get the same shared
     * promise (no duplicate sockets opened).
     */
    connect(): Promise<void> {
        if (this._state === 'connected') return Promise.resolve();
        if (this._pendingConnect) return this._pendingConnect;

        // Public connect — reset the auto-retry attempt counter. Auto-retries
        // call _connectInner directly via scheduleWrapperReconnect, so they
        // do NOT pass through this branch.
        this._wrapperReconnectAttempts = 0;

        // Allocate the shared promise SYNCHRONOUSLY, BEFORE _connectInner
        // runs any side effect. The explicit-resolver pattern lets us assign
        // `this._pendingConnect = pending` strictly before the body, so a
        // re-entrant call from a 'connecting' listener sees the slot.
        let resolvePending!: () => void;
        let rejectPending!: (err: unknown) => void;
        const pending = new Promise<void>((res, rej) => {
            resolvePending = res;
            rejectPending = rej;
        });
        this._pendingConnect = pending;

        const attempt = this._connectInner();
        attempt.then(
            () => {
                if (this._pendingConnect === pending) this._pendingConnect = null;
                resolvePending();
            },
            (err) => {
                if (this._pendingConnect === pending) this._pendingConnect = null;
                rejectPending(err);
            },
        );

        return pending;
    }

    private async _connectInner(): Promise<void> {
        // Bump the generation BEFORE emitting 'connecting'. A 'connecting'
        // listener that calls disconnect() / destroy() bumps the counter
        // further; the supersede guards below detect the cancellation.
        this._connectGen++;
        const myGen = this._connectGen;

        // Re-arm wrapper-owned reconnect for the new lifecycle. A user-
        // initiated `connect()` (vs. an auto-retry from
        // scheduleWrapperReconnect) zeroes the attempt counter; an
        // auto-retry leaves it alone (bumped by the timer callback).
        this._wrapperShouldReconnect = this._reconnect;
        this.clearWrapperReconnectTimer();

        // Reset close-emit dedup at the start of each cycle so subsequent
        // disconnect() calls still fire 'close' (legacy parity across cycles).
        this._closeEmitted = false;

        this._state = 'connecting';
        this.emit('connecting');

        if (this._connectGen !== myGen) {
            throw new Error('Connection superseded');
        }

        // Refresh credentials BEFORE building the URL. On reconnect, values
        // captured at construction are stale by definition, so the provider
        // callbacks (if any) run on every connect attempt — including
        // wrapper-driven retries from the auto-reconnect path below.
        let freshKitAuth: ProxyAuth | undefined;
        if (this._options.getKitAuth) {
            try { freshKitAuth = await this._options.getKitAuth(); }
            catch { /* fall back to static */ }
        }
        // Re-check supersede after the first await — a stale attempt must
        // not waste cycles fetching a second token if we've already been
        // canceled by an external disconnect/destroy/replace.
        if (this._connectGen !== myGen) {
            throw new Error('Connection superseded');
        }
        const kitAuth = freshKitAuth ?? this._options.kitAuth;

        let freshToken: string | undefined;
        if (this._options.getToken) {
            try { freshToken = await this._options.getToken(); }
            catch { /* fall back to static */ }
        }
        // Re-check supersede after the second await.
        if (this._connectGen !== myGen) {
            throw new Error('Connection superseded');
        }
        // Use a LOCAL handshake-token rather than mutating `this._token`.
        // Mutating would make the provider sticky: a later attempt where
        // the provider returns undefined would inherit the previous fresh
        // value instead of falling back to the static `options.token`.
        const handshakeToken = freshToken ?? this._token;

        // Build the wire URL: scheme + path + query parameters. URL parser
        // first so scheme conversion and path injection don't corrupt an
        // existing query string.
        let wsUrl = this._url;
        if (wsUrl.startsWith('http://')) {
            wsUrl = 'ws://' + wsUrl.slice('http://'.length);
        } else if (wsUrl.startsWith('https://')) {
            wsUrl = 'wss://' + wsUrl.slice('https://'.length);
        } else if (!wsUrl.startsWith('ws://') && !wsUrl.startsWith('wss://')) {
            wsUrl = `wss://${wsUrl}`;
        }
        try {
            const parsed = new URL(wsUrl);
            if (!parsed.pathname.includes('/api/v1/terminal/ws')) {
                const trimmed = parsed.pathname.endsWith('/') && parsed.pathname.length > 1
                    ? parsed.pathname.slice(0, -1) : parsed.pathname;
                parsed.pathname = (trimmed === '/' ? '' : trimmed) + '/api/v1/terminal/ws';
            }
            wsUrl = parsed.toString();
        } catch {
            if (!wsUrl.includes('/api/v1/terminal/ws')) {
                if (wsUrl.endsWith('/')) wsUrl = wsUrl.slice(0, -1);
                wsUrl += '/api/v1/terminal/ws';
            }
        }
        wsUrl = this.buildUrlWithQueryParams(wsUrl, this._options);

        // Apply Kit Proxy Authentication. In a browser the WebSocket API
        // forbids custom headers, so credentials get folded into the URL
        // via `?token=...`. In Node we set HTTP headers on the upgrade
        // request via the typed client's IWebSocketConnectionOptions.
        const isBrowser = typeof (globalThis as { window?: unknown }).window !== 'undefined'
            && typeof (globalThis as { document?: unknown }).document !== 'undefined';
        const headers: Record<string, string> = {};
        if (kitAuth) {
            const urlObj = (() => { try { return new URL(wsUrl); } catch { return null; } })();
            if (kitAuth.type === 'password') {
                const cred = base64Encode(`${kitAuth.username}:${kitAuth.password}`);
                if (isBrowser && urlObj) {
                    urlObj.searchParams.set('token', `Basic ${cred}`);
                } else {
                    headers['Authorization'] = `Basic ${cred}`;
                }
            } else if (kitAuth.type === 'token' && kitAuth.param !== undefined) {
                // A proxy TokenAuth rule with `param` reads ONLY that query
                // parameter (the proxy's own
                // token rule), in Node and browsers alike:
                // no header, and not the legacy `?token=` name.
                if (!urlObj) {
                    throw new Error('TerminalClient: cannot add the kitAuth token parameter to an unparseable WebSocket URL');
                }
                const name = kitAuth.param.trim();
                if (!name) throw new Error('kitAuth token: `param` must be a non-empty query parameter name');
                urlObj.searchParams.set(name, kitAuth.value);
            } else if (kitAuth.type === 'jwt' || kitAuth.type === 'token') {
                const value = kitAuth.type === 'jwt' ? kitAuth.token : kitAuth.value;
                const hdr = kitAuth.header || 'Authorization';
                if (isBrowser && urlObj) {
                    urlObj.searchParams.set('token', value);
                } else {
                    headers[hdr] = credentialHeaderValue(kitAuth, hdr);
                }
            } else if (kitAuth.type === 'computerClaim') {
                // Computer claim auth uses two custom headers
                // (X-Hoody-Computer-Claim, X-Hoody-Token). Browser
                // WebSockets can't send custom headers, so claim auth is
                // Node-only — we throw a loud error instead of silently
                // dropping the credentials, which would otherwise produce
                // a "why is auth failing?" mystery for anyone migrating
                // a Node integration to a browser deployment.
                if (isBrowser) {
                    throw new Error(
                        'TerminalClient: computerClaim kitAuth is Node-only. ' +
                        'Browser WebSocket cannot send custom headers; use a ' +
                        '`token` or `jwt` kitAuth type for browser deployments.',
                    );
                }
                headers['X-Hoody-Computer-Claim'] = kitAuth.claim;
                headers['X-Hoody-Token'] = kitAuth.token;
            } else if (kitAuth.type === 'ip') {
                // IP auth — proxy verifies client IP, no credentials sent.
            }
            if (urlObj) wsUrl = urlObj.toString();
        }

        if (this._debug) {
            // wsUrl carries ?ssh_password=..., ?socks5_pass=..., env pairs,
            // and possibly a kitAuth bearer in browser mode. Emit
            // origin+path only; never the query string.
            let safeUrl = wsUrl;
            try {
                const u = new URL(wsUrl);
                safeUrl = `${u.origin}${u.pathname}${u.search ? '?[query redacted]' : ''}`;
            } catch { safeUrl = '[unparseable url]'; }
            console.error('[TerminalClient] Connecting to:', safeUrl, isBrowser ? '(browser)' : '(node)');
        }

        // Build typed-client options. The wrapper OWNS reconnect (so that
        // `getKitAuth` / `getToken` providers are re-invoked on every
        // attempt) — disable typed-client-internal reconnect entirely.
        const typedOptions: IWebSocketConnectionOptions = {
            timeout: this._timeout,
            reconnect: false,
            protocols: ['tty'],
        };
        if (Object.keys(headers).length > 0) typedOptions.headers = headers;

        // Tear down any previous client. Detach the bridge FIRST so the old
        // client's in-flight events (especially during a mid-fire reconnect
        // timer callback) cannot reach our event stream. Then call disconnect
        // to stop its timer and ws.
        this.detachClient();
        if (this.client) {
            try { this.client.disconnect('replaced'); } catch { /* ignore */ }
        }
        // The replay cache lives on the typed client instance — a new
        // instance starts with an empty cache, so we must send the
        // JSON_DATA handshake again on its first onConnect.
        this._handshakeSent = false;

        this._lastAttempt = { url: wsUrl, headers: { ...headers }, browser: isBrowser };
        const client = new TerminalSessionsConnectWebSocket(wsUrl, typedOptions);
        this.client = client;
        this.attachClient(client, handshakeToken);

        try {
            await client.connect();
            // Success-side generation guard: if the wrapper has been
            // disconnected/replaced while typed.connect() was in-flight,
            // force-close the orphan socket and reject the public connect()
            // promise so the caller doesn't observe a phantom success.
            if (this._connectGen !== myGen) {
                try { client.disconnect('superseded'); } catch { /* ignore */ }
                throw new Error('Connection superseded');
            }
        } catch (err) {
            // Only mutate state if this is still the active connect() call.
            if (this._connectGen === myGen) {
                this._state = 'disconnected';
            }
            throw err;
        }
    }

    /**
     * Disconnect from the terminal server.
     *
     * Emits 'disconnect' (code 1000) and 'close' for an active connection.
     * Idempotent: calling on a disconnected client is a no-op for the
     * disconnect event but still emits 'close' if not yet emitted this cycle.
     */
    disconnect(reason?: string): void {
        // Only emit a fresh 'disconnect' for an active connection. If we're
        // in 'reconnecting', the typed client already emitted 'disconnect'
        // for the underlying socket close — re-emitting would double up.
        const wasConnected = this._state === 'connected';
        // Stop wrapper-owned auto-reconnect immediately and cancel any
        // pending retry timer. Without this, a user-initiated disconnect
        // during the reconnect-backoff window would still fire the next
        // retry once the timer expires.
        this._wrapperShouldReconnect = false;
        this._autoReconnecting = false;
        this.clearWrapperReconnectTimer();
        this._wrapperReconnectAttempts = 0;
        // Bump generation so any stale callbacks queued from the old client
        // bail via their captured-gen guard.
        this._connectGen++;
        const client = this.client;
        this.client = null;

        if (client) {
            if (this._remotePaused && client.isConnected() && !this._sendsHeld) {
                try { client.sendResume(); } catch { /* best effort, the close follows */ }
            }
            try { client.disconnect(reason ?? 'Normal closure'); } catch { /* ignore */ }
        }
        this._remotePaused = false;
        // Detach BEFORE emitting so consumers see exactly one synchronous
        // 'disconnect' event (the bridge would otherwise also re-emit when
        // the typed client's onclose fires asynchronously).
        this.detachClient();

        this._state = 'disconnected';
        this._sendsHeld = false;
        this._heldHandshake = null;
        this._handshakeSent = false;
        // Drop any in-flight connect promise so future connect() calls
        // start a fresh attempt.
        this._pendingConnect = null;

        if (wasConnected) {
            this.emit('disconnect', 1000, reason ?? 'Normal closure');
        }
        // Manually emit 'close'. The deduplicating emit() override below
        // prevents this from doubling with Node's automatic 'close' on
        // _destroy. _closeEmitted is reset on each connect cycle so legacy
        // parity is preserved across cycles.
        this.emit('close');
        this.refuseHeldWrite();
    }

    /**
     * Point every later connect, automatic reconnects included, at another
     * URL, with `options` merged over the ones given at construction. The
     * current connection is not touched.
     *
     * For a session whose address is only known once the kit has named it: an
     * ephemeral session is opened on the "no terminal id" host, and coming
     * back to it means the host of the id the kit assigned, without
     * `ephemeral` (which would be a request for another new session).
     */
    retarget(url: string, options: Partial<TerminalClientOptions> = {}): void {
        const next = { ...this._options, ...options };
        assertNoRemovedOptions(next);
        this._url = url;
        this._options = next;
    }

    /**
     * From the next connect on, open every connection HELD: the socket is up
     * and frames from the kit are received, but this client sends nothing on
     * it until releaseSends(). Not the handshake (which is what makes the kit
     * start a session's process), no input, no resize, no pause or resume.
     *
     * For a caller that must first confirm what is behind a reconnect: the
     * kit creates or joins whatever session the URL names, and until that is
     * known to be the right one, a keystroke, a resize or a flow-control frame
     * would land in someone else's shell. While held, a write waits (its
     * callback with it) and goes out after the handshake at release, or is
     * refused with "Not connected" if the connection ends first; resize()
     * only records the size (the handshake at release carries it), and
     * pause()/resume() act on the local stream only.
     *
     * What still goes out on a held connection is below the session: the
     * upgrade request itself, WebSocket pings of the liveness check, and the
     * close.
     */
    holdSends(): void {
        this._holdOnConnect = true;
    }

    /**
     * Release the current held connection: send its handshake (with the
     * current size) and let everything through from here on. A no-op when the
     * connection is not held. The next connection opens held again.
     */
    releaseSends(): void {
        if (!this._sendsHeld) return;
        this._sendsHeld = false;
        const handshake = this._heldHandshake;
        this._heldHandshake = null;
        handshake?.();
        this.releaseHeldWrite();
    }

    /** Whether the current connection is held (see holdSends). */
    isHoldingSends(): boolean { return this._sendsHeld; }

    /**
     * Force reconnect.
     */
    async reconnect(): Promise<void> {
        this.disconnect('Reconnecting');
        return this.connect();
    }

    /**
     * Schedule a wrapper-owned auto-reconnect with exponential backoff.
     * Each attempt re-runs `_connectInner`, which in turn re-invokes the
     * `getKitAuth` / `getToken` providers — this is the load-bearing
     * difference vs delegating reconnect to the typed client (whose
     * cached URL + JSON_DATA replay would persist stale credentials
     * across retries).
     */
    private scheduleWrapperReconnect(): void {
        if (this._wrapperReconnectAttempts >= this._maxReconnectAttempts) {
            this._state = 'disconnected';
            this._wrapperShouldReconnect = false;
            this._autoReconnecting = false;
            this.emit('reconnect-failed');
            this.refuseHeldWrite();
            return;
        }
        this._autoReconnecting = true;
        this._state = 'reconnecting';
        const delay = Math.min(
            this._reconnectDelay * Math.pow(1.5, this._wrapperReconnectAttempts),
            30000,
        );
        if (this._debug) {
            console.error('[TerminalClient] Reconnecting in', delay, 'ms (attempt',
                this._wrapperReconnectAttempts + 1, 'of', this._maxReconnectAttempts, ')');
        }
        this._wrapperReconnectTimer = setTimeout(() => {
            this._wrapperReconnectTimer = null;
            this._wrapperReconnectAttempts++;
            const attemptN = this._wrapperReconnectAttempts;
            this.emit('reconnect-attempt', attemptN);

            // Call _connectInner directly (not connect()) so the attempt
            // counter is preserved across this retry loop. Wrap in a
            // shared-promise so concurrent user connect() calls observe
            // the same outcome.
            let resolvePending!: () => void;
            let rejectPending!: (err: unknown) => void;
            const pending = new Promise<void>((res, rej) => {
                resolvePending = res; rejectPending = rej;
            });
            this._pendingConnect = pending;

            this._connectInner().then(
                () => {
                    if (this._pendingConnect === pending) this._pendingConnect = null;
                    resolvePending();
                    this.emit('reconnect', attemptN);
                },
                (err) => {
                    if (this._pendingConnect === pending) this._pendingConnect = null;
                    rejectPending(err);
                    if (!this._wrapperShouldReconnect) {
                        this._autoReconnecting = false;
                        this.refuseHeldWrite();
                        return;
                    }
                    // The transport showed a refused upgrade: the same
                    // request gets the same answer.
                    if (isWebSocketUpgradeRefusedError(err)) {
                        this.stopRefused(err, err !== this._lastBridgedError);
                        return;
                    }
                    // Failure → keep trying (subject to the cap), but after
                    // `refusalProbeAfter` attempts in a row that never opened
                    // ask the server why first.
                    this._unopenedFailures++;
                    const probeAfter = this._options.refusalProbeAfter ?? 3;
                    if (probeAfter > 0 && this._unopenedFailures % probeAfter === 0) {
                        void this.probeRefusal(this._connectGen);
                    } else {
                        this.scheduleWrapperReconnect();
                    }
                },
            );
            // Swallow rejection on the shared pending promise to avoid
            // unhandled-rejection if no caller is awaiting it (typical for
            // auto-retry).
            pending.catch(() => undefined);
        }, delay);
    }

    /** The upgrade is refused for good: stop the automatic reconnect and say why. */
    private stopRefused(error: WebSocketUpgradeRefusedError, report: boolean): void {
        this.clearWrapperReconnectTimer();
        this._state = 'disconnected';
        this._wrapperShouldReconnect = false;
        this._autoReconnecting = false;
        this._unopenedFailures = 0;
        if (report && this.listenerCount('error') > 0) this.emit('error', error);
        this.emit('reconnect-failed');
        this.refuseHeldWrite();
    }

    /**
     * One plain GET to the URL the failing attempts used, to learn the status
     * the transport hid. Ends the series on 401, 403 or 404; otherwise the
     * backoff goes on. `gen` is the connect generation of the failed attempt:
     * a disconnect() or a new connect() meanwhile makes the answer irrelevant.
     */
    private async probeRefusal(gen: number): Promise<void> {
        let status = 0;
        let code: string | undefined;
        const fetchFn = (globalThis as { fetch?: typeof fetch }).fetch;
        const target = this._lastAttempt;
        if (typeof fetchFn === 'function' && target) {
            // A browser WebSocket sends no headers, only its cookies; elsewhere
            // the socket carried these headers (kitAuth).
            const headers: Record<string, string> = target.browser ? {} : { ...target.headers };
            const controller = typeof AbortController === 'function' ? new AbortController() : undefined;
            const timer = setTimeout(() => controller?.abort(), 5000);
            (timer as unknown as { unref?: () => void }).unref?.();
            try {
                const response = await fetchFn(target.url.replace(/^ws(s?):/i, 'http$1:'), {
                    method: 'GET',
                    headers,
                    // A redirect is not followed, so the headers never reach another host.
                    redirect: 'manual',
                    credentials: target.browser ? 'include' : 'same-origin',
                    ...(controller ? { signal: controller.signal } : {}),
                });
                status = response.status;
                if (status === 401 || status === 403 || status === 404) {
                    try {
                        const body = JSON.parse((await response.text()).slice(0, 4096)) as { code?: unknown; error?: unknown } | null;
                        const nested = body && typeof body.error === 'object' && body.error !== null ? (body.error as { code?: unknown }).code : undefined;
                        if (typeof body?.code === 'string') code = body.code;
                        else if (typeof nested === 'string') code = nested;
                        else if (typeof body?.error === 'string' && /^[A-Z][A-Z0-9_]*$/.test(body.error)) code = body.error;
                    } catch { /* no JSON error code */ }
                } else {
                    try { await response.body?.cancel(); } catch { /* nothing to release */ }
                }
            } catch {
                // No answer (network still down, a browser refusing the request): nothing learned.
                status = 0;
            } finally {
                clearTimeout(timer);
            }
        }
        if (gen !== this._connectGen || !this._wrapperShouldReconnect) return;
        if (status === 401 || status === 403 || status === 404) {
            this.stopRefused(upgradeRefusedError(status, code, 'probe'), true);
            return;
        }
        this.scheduleWrapperReconnect();
    }

    private clearWrapperReconnectTimer(): void {
        if (this._wrapperReconnectTimer) {
            clearTimeout(this._wrapperReconnectTimer);
            this._wrapperReconnectTimer = null;
        }
    }

    /**
     * Per-cycle 'close' dedup. Within a single connect/disconnect cycle,
     * 'close' is delivered exactly once even when the consumer combines
     * manual disconnect() with destroy(). The flag is cleared at the top
     * of each _connectInner so subsequent cycles emit their own 'close'.
     */
    override emit(event: string | symbol, ...args: unknown[]): boolean {
        if (event === 'close') {
            if (this._closeEmitted) return false;
            this._closeEmitted = true;
        }
        return super.emit(event, ...args);
    }

    // ===========================================================================
    // Terminal Operations
    // ===========================================================================

    /**
     * Resize the terminal.
     */
    resize(cols: number, rows: number): void {
        this._cols = cols;
        this._rows = rows;

        if (this.isConnected() && this.client && !this._sendsHeld) {
            try {
                this.client.sendResize({ command: '1', columns: cols, rows });
                if (this._debug) {
                    console.error('[TerminalClient] Sent resize:', cols, 'x', rows);
                }
            } catch (err) {
                if (this.listenerCount('error') > 0) {
                    this.emit('error', err instanceof Error ? err : new Error(String(err)));
                }
            }
        }

        this.emit('resize', cols, rows);
    }

    /** Pause terminal output (flow control). */
    override pause(): this {
        if (this.isConnected() && this.client && !this._sendsHeld) {
            try { this.client.sendPause(); this._remotePaused = true; } catch { /* swallow — best effort */ }
        }
        return super.pause();
    }

    /** Resume terminal output (flow control). */
    override resume(): this {
        if (this.isConnected() && this.client && !this._sendsHeld) {
            try { this.client.sendResume(); this._remotePaused = false; } catch { /* swallow — best effort */ }
        }
        return super.resume();
    }

    // ===========================================================================
    // Duplex Stream Implementation
    // ===========================================================================

    /** Writable: send keyboard input as INPUT byte-prefix frame. */
    override _write(chunk: Buffer | string, encoding: BufferEncoding, callback: (error?: Error | null) => void): void {
        const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding);
        if (!this.canSendNow()) {
            // The socket may already be closing while its close is not
            // reported yet. Failing the write here errored the stream, and
            // destroying it cancelled the reconnect that close was about to
            // start. Hold it while a connection is still to come.
            if (this.connectionComing()) {
                this._heldWrite = { data, callback };
                return;
            }
            callback(new Error('Not connected'));
            return;
        }
        try {
            this.client!.sendInput(data);
            if (this._debug) {
                console.error('[TerminalClient] Sent input:', data.length, 'bytes');
            }
            callback();
        } catch (error) {
            callback(error as Error);
        }
    }

    /** A connection is up, open on the wire, and allowed to send. */
    private canSendNow(): boolean {
        return this._state === 'connected' && this.client !== null && this.client.isConnected() && !this._sendsHeld;
    }

    /**
     * No connection can take a write now, but one is expected: the current
     * one is held, or still reported connected while its socket closes (with
     * automatic reconnect on), or an automatic reconnect is under way.
     */
    private connectionComing(): boolean {
        if (this._state === 'connected' && this.client !== null && this.client.isConnected()) return this._sendsHeld;
        if (this._state === 'connected') return this._wrapperShouldReconnect && this._reconnect;
        return this._autoReconnecting && this._wrapperShouldReconnect;
    }

    /** Send the held write, if a connection may take it now. */
    private releaseHeldWrite(): void {
        const held = this._heldWrite;
        if (!held || !this.canSendNow()) return;
        this._heldWrite = null;
        try {
            this.client!.sendInput(held.data);
            held.callback();
        } catch (error) {
            held.callback(error as Error);
        }
    }

    /** No connection is coming for the held write: refuse it. */
    private refuseHeldWrite(): void {
        const held = this._heldWrite;
        if (!held) return;
        this._heldWrite = null;
        held.callback(new Error('Not connected'));
    }

    /**
     * Readable: hand queued output over while the reader wants more. What is
     * left waits in the queue, bounded by `maxBufferedOutputBytes`.
     */
    override read(size?: number): any {
        if (!this._deliveringOutput) return super.read(size);
        // Inside an 'output' handler a read() gets the current chunk whole,
        // as before the queue: everything still queued moves to the stream
        // buffer, and a read() with no size returns all of it at once, even
        // where Node would return only the first buffered piece.
        this.flushAllOutput();
        if (size !== undefined) return super.read(size);
        const first = super.read();
        if (first === null || this.readableLength === 0) return first;
        const parts = [first];
        for (let part = super.read(); part !== null; part = super.read()) parts.push(part);
        return typeof first === 'string' ? parts.join('') : Buffer.concat(parts);
    }

    /** Move every queued chunk into the stream buffer, whatever its allowance. */
    private flushAllOutput(): void {
        while (this._outputQueue.length > 0 && !this.destroyed) {
            const chunk = this._outputQueue.shift()!;
            this._outputQueueBytes -= chunk.length;
            this.push(chunk);
        }
    }

    override _read(_size: number): void {
        this._readPending = true;
        this.flushOutputQueue();
    }

    /**
     * Push queued output while the readable side takes it, and never more
     * than its remaining `readableHighWaterMark` allowance: the rest of a
     * large chunk stays in the queue, where the bound applies to it. With an
     * empty stream buffer and no allowance (a high-water mark of 0) one piece
     * of at most 64 KiB goes over, so a reader that asked still gets bytes. With a full
     * buffer (Node asks from read() before it takes the bytes read() returns)
     * an empty push answers the request without adding bytes, and Node asks
     * again once the buffer has room.
     */
    private flushOutputQueue(): void {
        while (this._readPending && this._outputQueue.length > 0) {
            let chunk = this._outputQueue[0]!;
            // With an encoding, up to 3 bytes of a partial character also wait in the decoder.
            const encoding = this.readableEncoding;
            const held = this.readableLength * bytesPerReadableUnit(encoding) + (encoding === null ? 0 : 3);
            const room = this.readableHighWaterMark - held;
            if (room <= 0 && this.readableLength > 0) {
                this._readPending = false;
                this.push(EMPTY_CHUNK);
                return;
            }
            const limit = room > 0 ? room : this.readableHighWaterMark > 0 ? this.readableHighWaterMark : ZERO_WATERMARK_PIECE_BYTES;
            if (chunk.length > limit) {
                this._outputQueue[0] = detach(chunk.subarray(limit));
                chunk = detach(chunk.subarray(0, limit));
            } else {
                this._outputQueue.shift();
            }
            this._outputQueueBytes -= chunk.length;
            if (!this.push(chunk)) this._readPending = false;
        }
    }

    /**
     * One output chunk: into the queue (and on to a reader that is waiting),
     * then 'output', then the bound. The chunk is readable while 'output'
     * runs, so a handler that calls read() gets it whatever the bound (0
     * included); only what is still unread afterwards is trimmed, oldest
     * bytes first, and the trim runs even when a listener throws. An empty
     * chunk only goes to 'output': the queue never holds one. Nothing here
     * depends on which listeners exist, and nothing pauses the terminal: a
     * PAUSE left standing freezes the session's program for every viewer.
     */
    private queueOutput(out: Buffer): void {
        if (out.length === 0) {
            this.emit('output', out);
            return;
        }
        this._outputQueue.push(detach(out));
        this._outputQueueBytes += out.length;
        try {
            this.flushOutputQueue();
        } finally {
            const outer = this._deliveringOutput;
            this._deliveringOutput = true;
            try {
                this.emit('output', out);
            } finally {
                this._deliveringOutput = outer;
                this.trimOutputQueue();
            }
        }
    }

    /** Drop the oldest unread output past `maxBufferedOutputBytes`; report how much. */
    private trimOutputQueue(): void {
        let dropped = 0;
        while (this._outputQueueBytes > this._maxBufferedOutputBytes && this._outputQueue.length > 0) {
            const head = this._outputQueue[0]!;
            const excess = this._outputQueueBytes - this._maxBufferedOutputBytes;
            if (head.length <= excess) {
                this._outputQueue.shift();
                this._outputQueueBytes -= head.length;
                dropped += head.length;
            } else {
                this._outputQueue[0] = detach(head.subarray(excess));
                this._outputQueueBytes -= excess;
                dropped += excess;
            }
        }
        if (dropped > 0) this.emit('output-dropped', dropped);
    }

    /** Clean up on destroy. */
    override _destroy(error: Error | null, callback: (error?: Error | null) => void): void {
        this._outputQueue = [];
        this._outputQueueBytes = 0;
        this.disconnect('Stream destroyed');
        callback(error);
    }

    // ===========================================================================
    // Private — typed-client wiring
    // ===========================================================================

    /**
     * Subscribe Duplex events to typed-client callbacks. All `on*` methods
     * return an unsubscribe; we collect them so detachClient() can drop
     * every listener cleanly when the underlying socket is replaced.
     */
    private attachClient(
        client: TerminalSessionsConnectWebSocket,
        handshakeToken: string | undefined,
    ): void {
        const subs: Array<() => void> = [];
        // Capture the wrapper-side connect generation at attach time. Every
        // listener bails if the wrapper has since replaced this client —
        // prevents stale events from a mid-reconnect orphan typed client
        // from leaking into our consumer event stream.
        const myGen = this._connectGen;
        const isStale = (): boolean => this._connectGen !== myGen;

        // Whether this socket ever opened. One that did not is a failed
        // attempt, which connect() rejects: it is not a disconnect, and its
        // close must not start a second reconnect beside the one that
        // rejection drives.
        let opened = false;
        let openedAt = 0;
        // Whether this socket delivered output yet. The first output of a
        // reconnect never continues the earlier output: the kit sends the
        // session's history and screen again.
        let hadOutput = false;

        subs.push(client.onConnect(() => {
            if (isStale()) return;
            opened = true;
            openedAt = Date.now();
            // A pause belongs to the connection that sent it.
            this._remotePaused = false;
            this._unopenedFailures = 0;
            this._state = 'connected';
            this._lastActivityAt = Date.now();
            this._livenessTripped = false;
            this.startLiveness(client, isStale);
            // The wrapper owns reconnect; every successful socket open is
            // either the FIRST attempt or a wrapper-driven retry that
            // constructed a fresh typed client. Either way, _handshakeSent
            // is false at attach time, so we always send a fresh JSON_DATA
            // (with the freshly-resolved handshakeToken from this attempt's
            // getToken provider call).
            const sendHandshake = (): void => {
                if (isStale()) return;
                // Built when it is sent, so a held connection's handshake
                // carries the size of the moment it is released.
                const payload: { command: '{'; columns: number; rows: number; token?: string } = {
                    command: '{',
                    columns: this._cols,
                    rows: this._rows,
                };
                if (handshakeToken) payload.token = handshakeToken;
                try {
                    client.sendJsonData(payload);
                    this._handshakeSent = true;
                    if (this._debug) {
                        const safe: Record<string, unknown> = { ...payload };
                        if ('token' in safe) safe.token = '[redacted]';
                        console.error('[TerminalClient] Sent handshake:', safe);
                    }
                } catch (err) {
                    if (this.listenerCount('error') > 0) {
                        this.emit('error', err instanceof Error ? err : new Error(String(err)));
                    }
                }
            };
            this._autoReconnecting = false;
            if (this._holdOnConnect) {
                this._sendsHeld = true;
                this._heldHandshake = sendHandshake;
            } else {
                sendHandshake();
                this.releaseHeldWrite();
            }

            this.emit('connect');
        }));

        subs.push(client.onDisconnect((code, reason) => {
            if (isStale() || !opened) return;
            this._state = 'disconnected';
            this._sendsHeld = false;
            this._heldHandshake = null;
            this._remotePaused = false;
            this.stopLiveness();
            // A socket the liveness check tore down closes with whatever the
            // transport says about a local terminate (1006 and no reason on
            // Node, "Connection ended" on Bun); report the cause instead.
            if (this._livenessTripped) {
                this._livenessTripped = false;
                code = 1006;
                reason = 'liveness timeout';
            }
            this.emit('disconnect', code, reason);

            // Wrapper-owned reconnect: if the close wasn't terminal (4xxx
            // policy / 1002 / 1003 / 1008) and the wrapper is configured to
            // reconnect, schedule a retry that calls `_connectInner` afresh
            // — re-running `getKitAuth` / `getToken` providers so rotated
            // credentials take effect.
            const isTerminal = code === 1008 || code === 1003
                || code === 1002 || (code >= 4000 && code < 5000);
            if (this._wrapperShouldReconnect && this._reconnect && !isTerminal) {
                // The cap and the backoff count drops that follow one another.
                // A connection that held for the stable window ends that run,
                // so this drop starts from the first attempt and the base
                // delay. One that opened and dropped sooner keeps the count:
                // a server that accepts and drops at once still meets the
                // growing delay and the cap.
                if (Date.now() - openedAt >= RECONNECT_STABLE_MS) {
                    this._wrapperReconnectAttempts = 0;
                }
                this.scheduleWrapperReconnect();
            } else {
                this._autoReconnecting = false;
                this.refuseHeldWrite();
            }
        }));

        subs.push(client.onOutput((buf) => {
            if (isStale()) return;
            this._lastActivityAt = Date.now();
            // The typed client allocates a fresh Uint8Array per frame, so
            // sharing memory via Buffer.from(buf.buffer, ...) is safe and
            // zero-copy.
            const out = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
            if (out.length > 0) {
                const startsOver = (!hadOutput && this._everHadOutput) || startsWithRedraw(out);
                hadOutput = true;
                this._everHadOutput = true;
                if (startsOver) {
                    const unread = this._outputQueueBytes + this.readableLength * bytesPerReadableUnit(this.readableEncoding);
                    this.emit('redraw', unread);
                }
            }
            this.queueOutput(out);
        }));

        subs.push(client.onSetWindowTitle((title) => {
            if (isStale()) return;
            this._windowTitle = title;
            this.emit('title', title);
        }));

        subs.push(client.onSetPreferences((payload: unknown) => {
            if (isStale()) return;
            // The typed-client interface declares
            //   { command: '2'; preferences: {...} }
            // but the wire JSON from ttyd is the prefs object directly
            // (no wrapper). Accept either shape. Keys are passed through
            // verbatim from the server (camelCase or snake_case as sent).
            let prefs: TerminalPreferences;
            if (payload && typeof payload === 'object' && 'preferences' in (payload as Record<string, unknown>)) {
                prefs = ((payload as { preferences: TerminalPreferences }).preferences) ?? {};
            } else {
                prefs = (payload as TerminalPreferences) ?? {};
            }
            this._preferences = prefs;
            this.emit('preferences', prefs);
        }));

        subs.push(client.onSetTerminalId((id) => {
            if (isStale()) return;
            this._terminalId = id;
            this.emit('terminal-id', id);
        }));

        subs.push(client.onSetShellType((shell) => {
            if (isStale()) return;
            this._shellType = shell as ShellType;
            this.emit('shell-type', this._shellType);
        }));

        subs.push(client.onUnknownFrame((buf) => {
            if (isStale()) return;
            // Forward-compat: legacy emitted unknown frames as 'output' with
            // the command byte stripped. Match.
            const payload = buf.length > 1 ? buf.subarray(1) : new Uint8Array(0);
            const out = Buffer.from(payload.buffer, payload.byteOffset, payload.byteLength);
            if (this._debug) {
                console.error('[TerminalClient] Unknown command byte:', buf[0]);
            }
            this.queueOutput(out);
        }));

        // NOTE: typed-client `reconnect` is forced OFF (so providers run on
        // every retry). The wrapper emits 'reconnect-attempt' / 'reconnect'
        // / 'reconnect-failed' from its own scheduleWrapperReconnect path
        // — see disconnect() bridge above.

        subs.push(client.onError((err) => {
            if (isStale()) return;
            this._lastBridgedError = err;
            if (this.listenerCount('error') > 0) {
                this.emit('error', err);
            }
        }));

        this._unsubscribers = subs;
    }

    /**
     * Watch the socket of `client` for a dead link (see
     * TerminalClientOptions.livenessTimeout). A no-op when the check is off or
     * the transport exposes no ping/pong.
     */
    private startLiveness(client: TerminalSessionsConnectWebSocket, isStale: () => boolean): void {
        this.stopLiveness();
        const timeout = this._livenessTimeout;
        if (!(timeout > 0)) return;
        // The typed client keeps its socket private and has no liveness hook of
        // its own; the check needs the socket's ping/pong, so read it here.
        // `getRawSocket()` is the generated client's public accessor; `ws` is the
        // private field of clients generated before it existed.
        const typed = client as unknown as { getRawSocket?: () => unknown; ws?: unknown };
        const socket = asLivenessSocket(typeof typed.getRawSocket === 'function' ? typed.getRawSocket() : typed.ws);
        if (!socket) return;

        const interval = Math.max(1, Math.floor(timeout / 2));
        // Before the verdict, let pending socket reads run: a process that was
        // suspended fires this timer before it has read what is already
        // waiting in the socket buffer.
        const grace = Math.min(1000, interval);
        // Armed from the open: a link that dies right after the upgrade has
        // shown nothing yet, and must still run into the deadline.
        let lastInboundAt = Date.now();
        let stopped = false;
        let timer: ReturnType<typeof setTimeout> | null = null;

        let silenceCounts = socket.answersUnproven !== true;
        const inbound = (): void => { lastInboundAt = Date.now(); this._lastActivityAt = lastInboundAt; };
        const answered = (): void => { silenceCounts = true; inbound(); };
        const silent = (): boolean => silenceCounts && Date.now() - lastInboundAt >= timeout;
        const schedule = (fn: () => void, ms: number): void => {
            timer = setTimeout(fn, ms);
            (timer as { unref?: () => void }).unref?.();
        };
        const stop = (): void => {
            if (stopped) return;
            stopped = true;
            if (timer) clearTimeout(timer);
            try {
                socket.off('ping', answered);
                socket.off('pong', answered);
                socket.off('message', inbound);
            } catch { /* ignore */ }
            if (this._stopLiveness === stop) this._stopLiveness = null;
        };
        const verdict = (): void => {
            if (stopped || isStale()) return;
            if (!silent()) { schedule(check, interval); return; }
            if (this._debug) console.error('[TerminalClient] liveness timeout: nothing inbound');
            this._livenessTripped = true;
            stop();
            // terminate(), not close(): a close handshake cannot complete on a
            // dead link. The socket's close event (1006) then takes the normal
            // disconnect path, which reports it and reconnects.
            try { socket.terminate(); } catch { /* ignore */ }
        };
        const check = (): void => {
            if (stopped || isStale()) return;
            if (silent()) { schedule(verdict, grace); return; }
            try { socket.ping(); } catch { /* the close path reports a dead socket */ }
            schedule(check, interval);
        };

        socket.on('ping', answered);
        socket.on('pong', answered);
        socket.on('message', inbound);
        this._stopLiveness = stop;
        // First probe at open + interval; nothing inbound by open + timeout
        // (the open itself does not count again) is the verdict. Where silence
        // counts only after an answer, ask at once: a link that died before the
        // first answer would never be noticed.
        schedule(check, silenceCounts ? interval : 0);
    }

    private stopLiveness(): void {
        this._stopLiveness?.();
    }

    /** Drop every listener registered against the previous typed client. */
    private detachClient(): void {
        this.stopLiveness();
        for (const off of this._unsubscribers) {
            try { off(); } catch { /* ignore */ }
        }
        this._unsubscribers = [];
    }

    /**
     * Build WebSocket URL with query parameters.
     */
    private buildUrlWithQueryParams(baseUrl: string, options: TerminalClientOptions): string {
        assertNoRemovedOptions(options); // second checkpoint — see the helper's doc
        const params = new URLSearchParams();

        if (options.readOnly !== undefined) {
            params.append('readonly', options.readOnly ? 'true' : 'false');
        }
        if (options.cwd) params.append('cwd', options.cwd);
        if (options.cwd_auto_create !== undefined) {
            params.append('cwd_auto_create', options.cwd_auto_create ? 'true' : 'false');
        }
        if (options.shell) params.append('shell', options.shell);
        if (options.user) params.append('user', options.user);
        if (options.terminal_id) params.append('terminal_id', options.terminal_id);
        if (options.ephemeral) params.append('ephemeral', 'true');
        if (options.display) params.append('display', options.display);
        if (options.pid !== undefined && options.pid !== '') {
            params.append('pid', String(options.pid));
        }
        if (options.cmd) params.append('cmd', options.cmd);
        if (options.welcome !== undefined) {
            params.append('welcome', options.welcome ? 'true' : 'false');
        }

        if (options.ssh_host) params.append('ssh_host', options.ssh_host);
        if (options.ssh_user) params.append('ssh_user', options.ssh_user);
        if (options.ssh_port) params.append('ssh_port', options.ssh_port);
        if (options.ssh_password) params.append('ssh_password', options.ssh_password);
        if (options.ssh_key) params.append('ssh_key', options.ssh_key);
        if (options.socks5_host) params.append('socks5_host', options.socks5_host);
        if (options.socks5_port) params.append('socks5_port', options.socks5_port);
        if (options.socks5_user) params.append('socks5_user', options.socks5_user);
        if (options.socks5_pass) params.append('socks5_pass', options.socks5_pass);

        if (options.env) {
            if (Array.isArray(options.env)) {
                options.env.forEach(envVar => params.append('env', envVar));
            } else {
                Object.entries(options.env).forEach(([key, value]) => {
                    params.append('env', `${key}=${value}`);
                });
            }
        }

        // The base URL may already carry query params (caller-built). The kit
        // honors the FIRST occurrence of a duplicated key, so anything already
        // in the base silently beats what gets appended here — which would
        // let a base `welcome=true` override the options. Validate
        // the EFFECTIVE merged query and refuse ambiguity instead of losing.
        // This MUST run before the empty-options early return below, so a base
        // URL is checked even when `options` adds no params of its own.
        const qIdx = baseUrl.indexOf('?');
        const baseParams = qIdx >= 0 ? new URLSearchParams(baseUrl.slice(qIdx + 1)) : null;
        if (baseParams) {
            const truthy = (v: string | null) => v !== null && v !== 'false' && v !== '0';
            // The removed agent mode asked for on the base URL is refused like the option:
            // the terminal would open an ordinary shell instead.
            if (truthy(baseParams.get('agent')) || truthy(baseParams.get('onboarding'))) {
                throw new TypeError(AGENT_MODE_REMOVED);
            }
            // A caller-built base URL may itself carry a singleton key twice with
            // DIFFERING values (e.g. `?welcome=true&welcome=false`). The kit honors
            // only the FIRST occurrence, so the rest are silently dropped — refuse
            // the ambiguity instead of picking for the caller. `env` is the one key
            // that is repeatable by design.
            for (const key of new Set(baseParams.keys())) {
                if (key === 'env') continue;
                const distinct = [...new Set(baseParams.getAll(key))];
                if (distinct.length > 1) {
                    throw new TypeError(
                        // The key only: a value here can be a credential, and this text is logged and shown.
                        `TerminalClient: the base URL carries conflicting '${key}' values; `
                        + 'the kit honors the first occurrence — remove the duplicates.',
                    );
                }
            }
            for (const [key, value] of params) {
                if (key === 'env') continue; // repeatable by design
                const existing = baseParams.get(key);
                if (existing !== null && existing !== value) {
                    throw new TypeError(
                        // The key only, for the same reason as above.
                        `TerminalClient: query param '${key}' differs between the base URL and options — `
                        + 'remove one; the kit honors the first occurrence, so the base value would silently win.',
                    );
                }
            }
            // `ephemeral` is a flag param appended ONLY when truthy, so an explicit
            // `{ ephemeral:false }` never reaches the options loop above. Catch the case
            // where the base URL forces the flag ON while the caller explicitly asked for
            // it OFF; otherwise the base value silently wins and defeats the caller's intent.
            if (options.ephemeral === false && truthy(baseParams.get('ephemeral'))) {
                throw new TypeError(
                    "TerminalClient: 'ephemeral' is set on the base URL but false in options — "
                    + 'remove one; the kit honors the first occurrence, so the base value would silently win.',
                );
            }
        }

        const queryString = params.toString();
        if (!queryString) return baseUrl;

        const separator = qIdx >= 0 ? '&' : '?';
        return `${baseUrl}${separator}${queryString}`;
    }
}

// The getters these reads replaced refuse, naming the method.
retireAccessors(TerminalClient.prototype, 'TerminalClient', {
    state: 'getState()',
    connected: 'isConnected()',
    terminalId: 'getTerminalId()',
    shellType: 'getShellType()',
    windowTitle: 'getWindowTitle()',
    preferences: 'getPreferences()',
    cols: 'getCols()',
    rows: 'getRows()',
    url: 'getUrl()',
    lastActivityAt: 'getLastActivityAt()',
    sendsHeld: 'isHoldingSends()',
});

/**
 * Extended event types for TerminalClient.
 *
 * The custom event names below are documented here for IDE discoverability;
 * at runtime they ride on the underlying Duplex's EventEmitter.
 *
 * Custom Events:
 * - 'connect': when connected to server
 * - 'connecting': when a connection attempt starts
 * - 'disconnect' (code, reason): when disconnected from the wire; a dead
 *   link found by the liveness check is (1006, 'liveness timeout')
 * - 'output' (Buffer): terminal output data; every chunk, never held back
 * - 'output-dropped' (bytes: number): unread output past the client's
 *   queue limit `maxBufferedOutputBytes` (default 8 MiB) was dropped, oldest
 *   queued first. Up to `readableHighWaterMark` (64 KiB by default) already
 *   in the stream's buffer is extra and kept, so a reader can get that
 *   prefix, then the gap, then the newest output, possibly resuming inside
 *   an escape sequence. The 'output' event had every byte
 * - 'redraw' (unreadBytes: number): the output from here on does not continue
 *   the earlier output, it starts over: the terminal sends the session's
 *   recent history (up to 500 lines) and its screen again, then goes on live.
 *   Comes before the 'output' event of its first bytes: after a reconnect, on
 *   joining a session that already runs, and each time the kit repeats it
 *   because the program wrote meanwhile. A program that collects the text
 *   drops what it has; a terminal needs nothing, the bytes clear the screen
 *   themselves. `unreadBytes` of earlier output are still to be read first
 *   (0 when the stream is read as it comes)
 * - 'title' (string): window title changed
 * - 'preferences' (TerminalPreferences): server-pushed preferences
 * - 'terminal-id' (string): terminal session ID assigned
 * - 'shell-type' (ShellType): shell type detected
 * - 'resize' (cols, rows): terminal resized
 * - 'reconnect-attempt' (n): reconnection attempt N
 * - 'reconnect' (n): successfully reconnected
 * - 'reconnect-failed': max reconnect attempts reached
 *
 * Standard Duplex Events:
 * - 'data' (Buffer): readable data available — same payload as 'output'.
 *   Unread output is kept for a reader that comes later: up to
 *   `maxBufferedOutputBytes` (default 8 MiB) in the client's queue, plus up
 *   to `readableHighWaterMark` in the stream's buffer
 * - 'close': stream closed (deduplicated; fires once per cycle)
 * - 'error' (Error): error occurred (gated on listenerCount)
 * - 'end': no more data will be written
 * - 'finish': all data written
 * - 'drain': writable buffer drained
 * - 'pipe' / 'unpipe' (Readable): piped to / unpiped from another stream
 */

// Re-export the typed client's options type for consumers that want raw access without the Node
// Duplex shim. The typed client itself is the generated `TerminalSessionsConnectWebSocket` (there is
// no second name for it).
export {
    type IWebSocketConnectionOptions as ITerminalWebSocketOptions,
} from '../generated/terminal/terminal_connect-terminal-web-socket.websocket.js';
