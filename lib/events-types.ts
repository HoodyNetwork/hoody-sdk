/**
 * Events API Types
 * Local type definitions for the Events WebSocket implementation.
 *
 * These types are defined locally (not code-generated) because the Events
 * WebSocket protocol is not part of the OpenAPI spec — it uses a custom
 * Socket.IO-based message format.
 */

import { parse as parseEngineUri } from 'engine.io-client';
import { Manager, type Socket } from 'socket.io-client';
import { ValidationError } from '../generated/errors.js';
import { normalizeEventsTransports } from './socketio-node-transport.js';
import {
    isEphemeralEventType,
    type EphemeralEventType,
    type EventType,
    type HoodyEventMap,
    type ResourceTypeFor,
} from './events-catalog.js';

/** A server-to-client event message received over the WebSocket. */
export interface EventServerMessage {
    /** Dot-separated event identifier, e.g. "computer.running" or "auth.token.created". */
    event_type: string;
    /** UUID of the resource that triggered the event (computer ID, project ID, etc.). */
    resource_id: string;
    /** Top-level resource category (e.g. "computer", "project"). Optional for some event types. */
    resource_type?: string;
    /** ISO 8601 timestamp of when the event was emitted on the server. */
    timestamp: string;
    /** Event-specific payload; shape varies per event_type. */
    data?: any;
}

/**
 * Payload for the client-to-server `subscribe` and `unsubscribe` frames.
 *
 * The action is the Socket.IO event name, not a field: send this object as
 * `socket.emit('subscribe', payload)` or `socket.emit('unsubscribe', payload)`.
 *
 * Subscribing joins a delivery room. It does not select event types, and there is no way to do
 * so: the server broadcasts every event type to the rooms a connection holds — its own user room,
 * its realm rooms, and any project or computer room joined here — so filtering by `event_type`
 * belongs on the client, which is what {@link EventsClient}'s per-type handlers do.
 *
 * The server reads no other field: `action`, `event_types`, `resource_id` or `resource_type` on a
 * subscribe is ignored with no error. Omitting both fields below is valid and joins no additional
 * room.
 */
export interface EventClientMessage {
    /** 24-hex project id. Joins that project's delivery room. */
    projectId?: string;
    /** 24-hex computer id. Joins that computer's delivery room. */
    computerId?: string;
    /**
     * `'activity'` selects the live-only `activity.logged` feed:
     * `subscribe {type:'activity'}` opts the socket in, `unsubscribe
     * {type:'activity'}` out. The server answers with an
     * `activity_subscribed` frame. The opt-in lives on the socket, so it is
     * sent again after every welcome.
     */
    type?: 'activity';
}

// ─── Wire format ─────────────────────────────────────

/** Who caused a change. `id` is present only when the recipient may see it. */
export interface EventActor {
    kind: 'user' | 'system';
    id?: string;
}

/** How much of a resource the recipient may see in this row. */
export type EventVisibility = 'full' | 'removed' | 'nameless';

/**
 * One event as history returns it (without `type`). The live frame has the
 * same fields plus `type: 'event'`. Every field after `timestamp` is optional
 * here because an older API sends only `event`, `eventId`, `data` and
 * `timestamp`; the SDK fills the rest with explicit nulls.
 */
export interface EventHistoryItem {
    event: string;
    /** The per-recipient row id; the de-duplication key. */
    eventId: string;
    /** Admission (commit) time, ISO-8601. */
    timestamp: string;
    data?: unknown;
    /** Opaque, scope-bound; null only for ephemeral events. Compare for equality only. */
    cursor?: string | null;
    schema_version?: number;
    change_id?: string;
    operation_id?: string | null;
    resource_type?: string;
    resource_id?: string;
    project_id?: string | null;
    computer_id?: string | null;
    realm_ids?: string[];
    all_realms?: boolean;
    visibility?: EventVisibility;
    cause_event_id?: string | null;
    actor?: EventActor;
    ephemeral?: boolean;
}

/** A live event frame on the `message` channel. */
export interface EventWireFrame extends EventHistoryItem {
    type: 'event';
}

/** First frame of an admitted connection. */
export interface WelcomeFrame {
    type: 'welcome';
    connectionId: string;
    userId: string;
    realmId: string | null;
    /** The scope's history fence at admission; where a fresh consumer resumes from. */
    boundary_cursor?: string;
    /** The newest readable row, or the zero cursor. */
    latest_cursor?: string;
    retention_days?: number;
    timestamp: string;
}

/** Sent every 30 s. A change of `latest_cursor` means history has rows the socket may not have delivered. */
export interface TickFrame {
    type: 'tick';
    latest_cursor: string;
}

export interface PongFrame {
    type: 'pong';
    timestamp?: string;
}

/** A refusal. `error` is a code. */
export interface ErrorFrame {
    type: 'error';
    error: string;
    message?: string;
    timestamp?: string;
    data?: unknown;
}

/** The server ended an admitted connection. `reason` is a code. */
export interface RevokedFrame {
    type: 'revoked';
    reason: string;
    message?: string;
    timestamp?: string;
}

/** Access to a project changed for this user; cached reads of it are stale. */
export interface ScopeChangedFrame {
    type: 'scope_changed';
    project_id: string;
    reason: 'PROJECT_ACCESS_REVOKED' | string;
}

/** The server's answer to an activity opt-in. */
export interface ActivitySubscribedFrame {
    type: 'activity_subscribed';
    enabled: boolean;
    timestamp?: string;
}

/** Every non-event frame on the `message` channel. */
export type ServerControlFrame =
    | WelcomeFrame
    | TickFrame
    | PongFrame
    | ErrorFrame
    | RevokedFrame
    | ScopeChangedFrame
    | ActivitySubscribedFrame;

/** Anything the server sends on the `message` channel. */
export type ServerFrame = EventWireFrame | ServerControlFrame;

/**
 * Server wire-format for `message` events, as far as the legacy normaliser
 * needs it. Kept as the parameter type of {@link normalizeServerMessage}.
 */
type ServerWireMessage = Pick<EventWireFrame, 'event' | 'data' | 'timestamp' | 'eventId'> & Partial<EventWireFrame>;

/**
 * Normalise the server's wire-format into the legacy consumer-facing shape.
 *
 * A frame that carries the top-level `resource_type`/`resource_id` is
 * taken at its word. Only a frame from an older API without them falls
 * back to guessing from the payload shape.
 */
export function normalizeServerMessage(m: ServerWireMessage): EventServerMessage {
    if (typeof m.resource_id === 'string' && m.resource_id.length > 0) {
        return {
            event_type: m.event,
            resource_id: m.resource_id,
            ...(typeof m.resource_type === 'string' ? { resource_type: m.resource_type } : {}),
            timestamp: m.timestamp,
            ...(m.data !== undefined ? { data: m.data } : {}),
        };
    }
    const payload = (m.data ?? {}) as Record<string, any>;
    // The API's computer broadcasts send `data: { computer: { id, … } }`
    // without a top-level resource_id. Read nested `computer.id` /
    // `project.id` so `onComputerEvents()` and similar resource-id filters
    // don't silently drop every computer event.
    const nestedComputer = (payload.computer && typeof payload.computer === 'object')
        ? payload.computer as Record<string, any>
        : undefined;
    const nestedProject = (payload.project && typeof payload.project === 'object')
        ? payload.project as Record<string, any>
        : undefined;
    const resourceId =
        payload.resource_id ??
        payload.resourceId ??
        payload.computer_id ??
        payload.project_id ??
        nestedComputer?.id ??
        nestedProject?.id ??
        payload.id ??
        '';
    const resourceType =
        payload.resource_type ??
        payload.resourceType ??
        (payload.computer ? 'computer' : payload.project ? 'project' : undefined);
    return {
        event_type: m.event,
        resource_id: String(resourceId),
        ...(resourceType ? { resource_type: resourceType } : {}),
        timestamp: m.timestamp,
        ...(m.data !== undefined ? { data: m.data } : {}),
    };
}

// ─── Consumer envelope ──────────────────────────────────────────

interface HoodyEventBase<T extends EventType> {
    /** The per-recipient event id (`eventId`); stable across live and replayed delivery. */
    id: string;
    type: T;
    /** Same as `type`; kept so legacy `EventServerMessage` consumers keep working. */
    event_type: T;
    /** Admission (commit) time, ISO-8601. */
    timestamp: string;
    data: HoodyEventMap[T];
    resource_type: ResourceTypeFor<T>;
    resource_id: string;
    project_id: string | null;
    computer_id: string | null;
    realm_ids: string[];
    all_realms: boolean;
    visibility: EventVisibility;
    schema_version: number;
    /** Shared by every row of one mutation; null from an older server. */
    change_id: string | null;
    /** The 32-hex command id of the operation this event reports, if any. */
    operation_id: string | null;
    cause_event_id: string | null;
    actor: EventActor | null;
    /** True when the event came from history during catch-up rather than from the live socket. */
    replayed: boolean;
    /**
     * stream() only: persisted events may be missing right before this one
     * (losing a persisted event is a gap). Refetch what you show,
     * as for any gap.
     */
    gap_before?: EventsStreamGap;
}

/**
 * An event yielded by stream(). `resume_after` is the stream's resume point
 * as of this event: persist it after handling the event, and pass it back as
 * stream({after}) to continue. Resuming is at-least-once (events after the
 * point may repeat; de-duplicate by `id`) and never skips one. It is null
 * without history (an older server). `cursor` is the event's own position
 * and is NOT a resume point: frames can arrive out of order (a lost frame is
 * replayed after a later one), so resuming after an event's cursor can skip
 * events the stream had not yielded yet.
 */
export type HoodyStreamEvent<T extends EventType = EventType> = HoodyEvent<T> & { resume_after: string | null };

/** The in-band gap mark stream() puts on the first event it yields after a loss. */
export interface EventsStreamGap {
    /**
     * `overflow`: the consumer fell more than `maxBytes` behind and buffered
     * events were dropped, or the `after` replay passed `maxReplayPages`.
     * The others: history could not be read from the cursor, in this
     * stream's `after` replay or in the runtime's own recovery.
     */
    reason: 'cursor_invalid' | 'cursor_expired' | 'history_reset' | 'overflow';
    /** How many buffered persisted events were dropped; present only for buffer overflow. */
    dropped?: number;
}

/** A persisted event: it is in history and carries a cursor. */
export interface PersistedHoodyEvent<T extends EventType = EventType> extends HoodyEventBase<T> {
    cursor: string;
    ephemeral: false;
}

/** A live-only event (`activity.logged`): never persisted, never replayed; losing one is never a gap. */
export interface EphemeralHoodyEvent<T extends EventType = EventType> extends HoodyEventBase<T> {
    cursor: null;
    ephemeral: true;
}

type HoodyEventOf<T extends EventType> = T extends EphemeralEventType ? EphemeralHoodyEvent<T> : PersistedHoodyEvent<T>;

/** The event a handler receives: a union discriminated on `type` (and on `ephemeral`). */
export type HoodyEvent<T extends EventType = EventType> = T extends EventType ? HoodyEventOf<T> : never;

const nullableString = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/**
 * Build the consumer envelope from a live frame or a history item. Returns
 * null for a frame without the two fields every server has always sent
 * (`event` and `eventId`): such a frame cannot be routed or de-duplicated.
 */
export function toHoodyEvent(item: EventHistoryItem, replayed: boolean): HoodyEvent | null {
    if (!item || typeof item !== 'object') return null;
    if (typeof item.event !== 'string' || item.event.length === 0) return null;
    if (typeof item.eventId !== 'string' || item.eventId.length === 0) return null;
    // Ephemeral is what the frame says, or what the catalog says of a frame
    // from a server that does not send the flag yet. A persisted event
    // without a cursor (an older server) keeps cursor '' so the union stays
    // honest about its type; recovery never reads a cursor off an event.
    const ephemeral = item.ephemeral === true || (item.ephemeral === undefined && isEphemeralEventType(item.event));
    const legacy = normalizeServerMessage(item as ServerWireMessage);
    const event = {
        id: item.eventId,
        type: item.event,
        event_type: item.event,
        timestamp: typeof item.timestamp === 'string' ? item.timestamp : '',
        data: (item.data ?? {}) as Record<string, unknown>,
        resource_type: typeof item.resource_type === 'string' ? item.resource_type : (legacy.resource_type ?? ''),
        resource_id: legacy.resource_id,
        project_id: nullableString(item.project_id),
        computer_id: nullableString(item.computer_id),
        realm_ids: Array.isArray(item.realm_ids) ? item.realm_ids.filter((r): r is string => typeof r === 'string') : [],
        all_realms: item.all_realms === true,
        visibility: item.visibility === 'removed' || item.visibility === 'nameless' ? item.visibility : 'full',
        schema_version: typeof item.schema_version === 'number' ? item.schema_version : 1,
        change_id: nullableString(item.change_id),
        operation_id: nullableString(item.operation_id),
        cause_event_id: nullableString(item.cause_event_id),
        actor: item.actor && typeof item.actor === 'object' && (item.actor.kind === 'user' || item.actor.kind === 'system')
            ? { kind: item.actor.kind, ...(typeof item.actor.id === 'string' ? { id: item.actor.id } : {}) }
            : null,
        replayed,
        cursor: ephemeral ? null : (typeof item.cursor === 'string' ? item.cursor : ''),
        ephemeral,
    };
    return event as unknown as HoodyEvent;
}

/** True for a `message` frame the runtime should treat as a control frame. */
export function isControlFrame(frame: unknown): frame is ServerControlFrame {
    if (!frame || typeof frame !== 'object') return false;
    const t = (frame as { type?: unknown }).type;
    return typeof t === 'string' && t !== 'event';
}

/**
 * Socket.IO-backed WebSocket client for the Hoody Events stream.
 *
 * Wraps `socket.io-client` with the Hoody-specific surface that
 * {@link EventsManager} and {@link EventsClient} consume:
 *   - `connect()` resolves on the first `connect` event (or rejects on error)
 *   - `onEvent(cb)` normalises the server's `message` payload into
 *     {@link EventServerMessage} before invoking `cb`
 *   - `on*` lifecycle hooks return real unsubscribe functions
 *   - `disconnect()` tears down the transport
 *
 * Construction is cheap: the underlying socket is created with
 * `autoConnect: false` so consumers control when the network op starts. Call
 * `connect()` to open the transport.
 */
/**
 * Per-call `connect(options)` keys socket.io reads once, at construction: the
 * packet parser, the Manager's timer functions, and the Socket's copied
 * `ackTimeout` / `retries`. A per-call value that differs is refused.
 */
const CONSTRUCTION_ONLY_OPTIONS = ['parser', 'useNativeTimers', 'ackTimeout', 'retries'] as const;
/** Per-call keys the Manager holds behind a setter; `Manager.opts` alone would not move them. */
const MANAGER_SETTER_OPTIONS = [
    'timeout', 'reconnection', 'reconnectionAttempts', 'reconnectionDelay', 'reconnectionDelayMax', 'randomizationFactor',
] as const;

/**
 * What `io(url, options)` derives from the URL (socket.io-client `url.js` and
 * `lookup`): the Manager endpoint is the URL as given, query included; the
 * namespace is the URL's path, `/` for an origin-only URL. The engine.io `path`
 * option is never the namespace.
 */
function parseEventsUrl(url: string): { source: string; namespace: string; query: string; queryKey: Record<string, string> } {
    // socket.io-client's own resolution (its `url()`), shape for shape: a URL that starts
    // with `//` takes the page's protocol, one that starts with `/` the page's host, and
    // one without a scheme the page's protocol (https where there is no page).
    const loc = typeof location !== 'undefined' && location ? location : undefined;
    let uri = url;
    if (uri.charAt(0) === '/') {
        if (!loc) {
            throw new ValidationError(
                `events: "${url}" has no host. A relative events URL only works in a browser page; pass an absolute URL.`,
                'url',
            );
        }
        uri = uri.charAt(1) === '/' ? loc.protocol + uri : loc.host + uri;
    }
    if (!/^(https?|wss?):\/\//.test(uri)) uri = (loc ? loc.protocol + '//' : 'https://') + uri;
    const parsed = parseEngineUri(uri) as { source: string; host?: string; path?: string; query?: string; queryKey?: Record<string, string> };
    // Never connect on an empty host: engine.io would fall back to the page's own host,
    // and the connection and its credential would go there.
    if (!parsed.host) {
        throw new ValidationError(`events: "${url}" has no host; pass an absolute URL.`, 'url');
    }
    return { source: parsed.source, namespace: parsed.path || '/', query: parsed.query || '', queryKey: parsed.queryKey || {} };
}

/**
 * The Socket.IO connection of the events stream: one socket on its own Manager, never shared
 * with another `io()` call in the process. The namespace is the path of `url`.
 *
 * It opens with WebSocket first and does not reconnect by itself (`reconnection: false`):
 * the events runtime that owns it decides when to connect again.
 */
export class EventsSocketTransport {
    /** True between the socket's `connect` and `disconnect`. */
    public connected: boolean = false;

    private readonly url: string;
    private readonly defaultOptions: Record<string, any>;
    /** This wrapper's own Manager: never shared, never replaced. */
    private readonly manager: Manager;
    private readonly socket: Socket;

    /**
     * Builds the socket without connecting; call {@link connect}. `url` must be absolute outside a
     * browser page; a URL with no host throws a ValidationError. `options` are socket.io-client
     * options: `autoConnect` is always off, `reconnection` is off unless set, and `transports`
     * defaults to WebSocket first.
     */
    constructor(url: string, options: Record<string, any> = {}) {
        this.url = url;
        // Normalise: we own `autoConnect` so `connect()` can return a real promise.
        //
        // WebSocket first, by default. The API may refuse a long-polling handshake (400), and
        // socket.io-client does NOT fall back from a failed polling handshake to websocket
        // unless `tryAllTransports` is set — so a polling-first client would never connect.
        // A caller whose own proxy in front of the API supports polling can still pass `transports` explicitly.
        //
        // Outside a browser the list is normalised to transport classes, with the SDK's own
        // WebSocket transport in the websocket slot (socketio-node-transport.ts).
        //
        // `reconnection: false` by default: socket.io-client does not reconnect after a server
        // namespace disconnect anyway (every refusal and revocation is one), and a client-side
        // retry loop racing the runtime's own loop reconnected with a stale token.
        // EventsManager owns every retry (`reconnection: false`).
        this.defaultOptions = {
            reconnection: false,
            ...options,
            transports: normalizeEventsTransports(options.transports),
            // For SdkNodeWebSocket.doClose: this line listens and sends only what it wants to hear, so a short wait
            // after its close loses nothing.
            closeAnswerMs: 3_000,
            autoConnect: false,
        };
        // Not `io()`: it reuses a cached Manager per origin + path and then ignores the new
        // options, so a raw `io()` elsewhere in the process could decide which transport SDK
        // events open with. This is what `io(url, options)` does, minus the cache.
        const parsed = parseEventsUrl(this.url);
        const managerOptions: Record<string, any> = { ...this.defaultOptions };
        this.manager = new Manager(parsed.source, managerOptions);
        if (parsed.query && !managerOptions.query) managerOptions.query = parsed.queryKey;
        // The Socket gets the same option bag `io()` passes it: `auth` (the caller's callback
        // by identity, so it is read on every CONNECT), `ackTimeout`, `retries`.
        this.socket = this.manager.socket(parsed.namespace, managerOptions);
        // Keep `connected` in sync with the transport.
        this.socket.on('connect', () => { this.connected = true; });
        this.socket.on('disconnect', () => { this.connected = false; });
    }

    /**
     * Open the transport. Resolves on first `connect`, rejects on first
     * `connect_error` (the initial handshake failure).
     *
     * If called while already connected, resolves immediately.
     *
     * Per-call options (e.g. a freshly-refreshed `auth.token`) are merged onto
     * the constructor options for this connect attempt. This is how token
     * rotation before reconnect is supposed to flow through to the handshake.
     * `parser`, `useNativeTimers`, `ackTimeout` and `retries` are fixed at
     * construction: a per-call value that differs throws a ValidationError
     * and changes nothing.
     */
    connect(options: Record<string, any> = {}): Promise<void> {
        if (this.socket.connected) {
            this.connected = true;
            return Promise.resolve();
        }
        if (options && Object.keys(options).length > 0) this.applyConnectOptions(options);
        return new Promise<void>((resolve, reject) => {
            const onConnect = () => {
                this.socket.off('connect', onConnect);
                this.socket.off('connect_error', onConnectError);
                this.connected = true;
                resolve();
            };
            const onConnectError = (err: Error) => {
                this.socket.off('connect', onConnect);
                this.socket.off('connect_error', onConnectError);
                reject(err instanceof Error ? err : new Error(String(err)));
            };
            this.socket.on('connect', onConnect);
            this.socket.on('connect_error', onConnectError);
            this.socket.connect();
        });
    }

    /** Apply per-call connect options to the Manager and Socket this wrapper already owns. */
    private applyConnectOptions(options: Record<string, any>): void {
        // Everything that can refuse is checked before anything is changed.
        for (const key of CONSTRUCTION_ONLY_OPTIONS) {
            if (key in options && !Object.is(options[key], this.defaultOptions[key])) {
                throw new ValidationError(
                    `events: \`${key}\` is fixed when the socket is constructed; pass it to the constructor, not to connect()`,
                    key,
                );
            }
        }
        const transports = 'transports' in options ? normalizeEventsTransports(options.transports) : undefined;

        const managerOpts = this.manager.opts as Record<string, any>;
        const setters = this.manager as unknown as Record<string, (value: unknown) => unknown>;
        for (const [key, value] of Object.entries(options)) {
            if (key === 'autoConnect' || key === 'auth' || key === 'transports') continue;
            if ((CONSTRUCTION_ONLY_OPTIONS as readonly string[]).includes(key)) continue;
            // Read at the next engine.io construction: path, query, extraHeaders, …
            managerOpts[key] = value;
            if ((MANAGER_SETTER_OPTIONS as readonly string[]).includes(key) && value !== undefined) {
                setters[key]!.call(this.manager, value);
            }
        }
        if (transports) managerOpts.transports = transports;
        if (options.auth) {
            // A callback is kept by identity: socket.io calls it on every CONNECT. An object
            // is merged over the current object auth.
            const current = (this.socket as any).auth;
            const auth = typeof options.auth === 'function'
                ? options.auth
                : { ...(current && typeof current === 'object' ? current : {}), ...options.auth };
            managerOpts.auth = auth;
            (this.socket as any).auth = auth;
        }
    }

    /** Close the socket. The argument is accepted and not used. */
    disconnect(_reason?: string): void {
        this.connected = false;
        this.socket.disconnect();
    }

    /** Listen to a raw socket event, control frames included. */
    on(event: string, callback: (...args: any[]) => void): void {
        this.socket.on(event as any, callback as any);
    }

    /** Send `event` to the server, with `data` when it is not `undefined`. */
    emit(event: string, data?: any): void {
        if (data === undefined) this.socket.emit(event as any);
        else this.socket.emit(event as any, data);
    }

    /** Remove `callback` from `event`; with no callback, every listener of `event`. */
    off(event: string, callback?: (...args: any[]) => void): void {
        if (callback === undefined) this.socket.off(event as any);
        else this.socket.off(event as any, callback as any);
    }

    /** Remove every listener from the socket, this wrapper's own `connected` tracking included. */
    removeAllListeners(): void {
        this.socket.removeAllListeners();
    }

    // --- Lifecycle hooks: each returns a single-use unsubscribe function ---
    //
    // EventsManager.cleanupWsListeners iterates the returned unsubscribers
    // on disconnect — they MUST be real functions (not no-ops) so listeners
    // detach when the manager tears down.

    /** Call `callback` on every `connect`. Returns the function that removes it. */
    onConnect(callback: () => void): () => void {
        const handler = () => callback();
        this.socket.on('connect', handler);
        return () => this.socket.off('connect', handler);
    }

    /**
     * Call `callback` on every `disconnect`. Returns the function that removes it. `reason` is
     * socket.io's reason; `code` is made up to fit the signature: 1000 for a disconnect the
     * server asked for, 1006 for anything else.
     */
    onDisconnect(callback: (code: number, reason: string) => void): () => void {
        const handler = (reason: string) => {
            // socket.io gives a reason string; there's no protocol close code at
            // this layer. Synthesize a code so the signature matches callers.
            const code = reason === 'io server disconnect' ? 1000 : 1006;
            callback(code, reason ?? 'disconnect');
        };
        this.socket.on('disconnect', handler);
        return () => this.socket.off('disconnect', handler);
    }

    /** Call `callback` on each reconnection attempt of the Manager (none happen unless `reconnection` was turned on). Returns the function that removes it. */
    onReconnectAttempt(callback: (attempt: number) => void): () => void {
        const handler = (attempt: number) => callback(attempt);
        this.manager.on('reconnect_attempt', handler);
        return () => this.manager.off('reconnect_attempt', handler);
    }

    /** Call `callback` when the Manager's own reconnection succeeds (only with `reconnection` turned on). Returns the function that removes it. */
    onReconnect(callback: (attempt: number) => void): () => void {
        const handler = (attempt: number) => callback(attempt);
        this.manager.on('reconnect', handler);
        return () => this.manager.off('reconnect', handler);
    }

    /** Call `callback` on a failed handshake (`connect_error`) and on a Manager `error`, always with an Error. Returns the function that removes it. */
    onError(callback: (error: Error) => void): () => void {
        const handler = (err: unknown) => {
            callback(err instanceof Error ? err : new Error(String(err)));
        };
        this.socket.on('connect_error', handler);
        this.manager.on('error', handler);
        return () => {
            this.socket.off('connect_error', handler);
            this.manager.off('error', handler);
        };
    }

    /**
     * Data events only, in the legacy shape. Control frames (`welcome`,
     * `tick`, `error`, `revoked`, …) share the `message` channel and are NOT
     * events: delivering them here made every `onAnyEvent` listener fire on
     * them with `event_type: undefined`.
     */
    onEvent(callback: (event: EventServerMessage) => void): () => void {
        const handler = (raw: ServerWireMessage) => {
            if (!raw || typeof raw !== 'object' || (raw as { type?: unknown }).type !== 'event') return;
            try {
                callback(normalizeServerMessage(raw));
            } catch {
                // Malformed payloads are dropped rather than propagating into
                // the socket error channel — isolation is the contract.
            }
        };
        this.socket.on('message', handler);
        return () => this.socket.off('message', handler);
    }

    /** Every `message` frame, raw: event frames and control frames alike. */
    onFrame(callback: (frame: ServerFrame) => void): () => void {
        const handler = (raw: unknown) => {
            if (!raw || typeof raw !== 'object') return;
            callback(raw as ServerFrame);
        };
        this.socket.on('message', handler);
        return () => this.socket.off('message', handler);
    }

    /**
     * The socket-level `error` event. The API sends some refusals there
     * (`{type:'error', error}`), REALM_SELECTION_CONFLICT among them; for one
     * release they are sent on `message` too. `error` is not a reserved
     * socket.io client event, so only a listener on it sees them.
     */
    onSocketError(callback: (frame: ErrorFrame) => void): () => void {
        const handler = (raw: unknown) => {
            if (!raw || typeof raw !== 'object') return;
            const code = (raw as { error?: unknown }).error;
            if (typeof code !== 'string') return;
            callback({ ...(raw as object), type: 'error', error: code } as ErrorFrame);
        };
        this.socket.on('error' as any, handler as any);
        return () => this.socket.off('error' as any, handler as any);
    }

    /**
     * The cause of a transport failure, as engine.io reports it: the Manager's
     * `error` (an engine.io TransportError whose `description` is the
     * WebSocket's own error event) and the Socket's `connect_error`. Fires
     * before the `disconnect` that follows, and may fire more than once for one
     * failure.
     */
    onTransportError(callback: (cause: unknown) => void): () => void {
        const handler = (cause: unknown) => callback(cause);
        this.manager.on('error', handler as any);
        this.socket.on('connect_error', handler as any);
        return () => {
            this.manager.off('error', handler as any);
            this.socket.off('connect_error', handler as any);
        };
    }

    /** Raw socket.io `disconnect`, with socket.io's reason string. */
    onClose(callback: (reason: string) => void): () => void {
        const handler = (reason: string) => callback(typeof reason === 'string' ? reason : 'disconnect');
        this.socket.on('disconnect', handler);
        return () => this.socket.off('disconnect', handler);
    }
}
