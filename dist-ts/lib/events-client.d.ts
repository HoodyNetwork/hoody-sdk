/**
 * Auto-Managed Events Client
 * High-level wrapper for Hoody Events API
 *
 * Provides automatic connection management - users just add listeners!
 *
 * `on()` takes any event type of the catalog (`lib/events-catalog.json`) or a pattern over them;
 * the typed `on<Event>()` methods cover the common ones.
 *
 * Three subscription styles are supported:
 *
 *  1. Resource-specific listeners (onComputerEvents, onProjectEvents):
 *     Register with eventType "*" (wildcard) plus an EventFilter containing
 *     the target resourceId/resourceType. The EventsManager routes every
 *     incoming event through the wildcard bucket, and the filter narrows
 *     delivery to events matching that resource.
 *
 *  2. Connection listeners (onConnection):
 *     Observe the transport events of the WebSocket itself (connected,
 *     disconnected, reconnecting, reconnected, error). These are distinct from
 *     data events and are delivered via EventsManager.addConnectionListener,
 *     not through the data-event routing path. The lifecycle state (idle,
 *     connecting, live, recovering, offline, closed) is getLifecycleState()
 *     and onState().
 *
 *  3. Raw / typed event listeners (onComputerRunning, onAnyEvent, etc.):
 *     Each registers a listener on the exact event_type string (e.g.
 *     "computer.running") or on "*" for all data events.
 */
import type { EventsService } from '../generated/api/events.service.js';
import { type EventFilter, type EventsLifecycleState, type EventsStateEvent } from './events-manager.js';
import type { EventServerMessage, HoodyEvent, HoodyStreamEvent } from './events-types.js';
import type { EventsSession } from './events-session.js';
import { type EventPattern, type EventTypesMatching } from './events-catalog.js';
/** Options of the runtime behind an EventsClient. */
export interface EventsClientOptions {
    /** The client session the stream is bound to; `client.events` passes it. */
    session?: EventsSession;
    /**
     * The "refresh + reconnect" action. Defaults to the service HTTP client's own
     * single-flight 401 refresh, so the socket and REST refresh the same way.
     */
    refreshToken?: () => Promise<string | undefined>;
    /** Obtain a token when there is none yet (`client.events` runs the client's lazy login). */
    prepareCredential?: () => Promise<unknown>;
    /** Called for `scope_changed`; `client.events` clears the HTTP GET cache. */
    onScopeChanged?: (projectId: string) => void;
    /** Replay bound per catch-up, in 500-event pages (default 20). */
    maxReplayPages?: number;
    /** Deadline for the server's `welcome` after the socket connects (default 10 s). */
    welcomeTimeoutMs?: number;
    /** Reconnect backoff (default 1 s doubling to 30 s). */
    backoff?: {
        initialMs?: number;
        maxMs?: number;
    };
    /** Where the error of a handler goes that throws, or whose promise rejects; nothing is logged by default. */
    onListenerError?: (error: unknown, event: HoodyEvent) => void;
    debug?: boolean;
}
/** Options of `on()`. */
export interface EventsOnOptions {
    signal?: AbortSignal;
    /** Let wildcards (`'*'`, `'x.*'`) deliver live-only types such as `activity.logged`. */
    includeEphemeral?: boolean;
    filter?: EventFilter;
}
/** Options of `waitFor()` and `prepareWait()`. */
export interface EventsWaitOptions {
    signal?: AbortSignal;
    /** Overall deadline, including connecting and catching up. */
    timeoutMs?: number;
    includeEphemeral?: boolean;
}
/** Options of `stream()`. */
export interface EventsStreamOptions<P extends EventPattern = EventPattern> {
    /** Patterns to deliver; all persisted types when omitted. */
    types?: readonly P[];
    /**
     * Resume point: a `resume_after` saved from an event this stream (or an
     * earlier one) yielded. Not `event.cursor`: see HoodyStreamEvent.
     */
    after?: string;
    filter?: EventFilter;
    signal?: AbortSignal;
    /** Byte bound of the buffer (default 8 MiB); past it the oldest buffered events are dropped. */
    maxBytes?: number;
    includeEphemeral?: boolean;
    /** `'throw'` ends the iterator with EventsGapError on any gap; `'continue'` (default) keeps going. */
    onGap?: 'continue' | 'throw';
}
/** A `waitFor` filter: an EventFilter, or a predicate. */
export type EventsWaitFilter<T extends HoodyEvent = HoodyEvent> = EventFilter | ((event: T) => boolean);
/**
 * The live event stream of an account, or of one realm on a realm-scoped
 * client. Reach it as `client.events`. It connects when the first handler,
 * stream or wait is registered and closes the socket when the last one is
 * gone; after a disconnect it reconnects and recovers the events it missed
 * from history.
 *
 * Use `on()` or the typed `on<Event>()` methods for handlers, `stream()` for
 * an async iterator that can resume from a saved point, `waitFor()` to await
 * one event around an action, and `bootstrap()` to load a starting state that
 * stays consistent with the stream. `onState()` and `onConnection()` report
 * the stream's own state. Past events are read with the REST history
 * (`client.api.events`), not here.
 */
export declare class EventsClient {
    private manager;
    private baseURL;
    /** Realm the stream is scoped to (from the service), sent as `realm_id` on the handshake. */
    private realmId;
    private getToken;
    /**
     * @param eventsService - Generated EventsService instance; used as a fallback
     *   token source if `getToken` is not provided.
     * @param baseURL - HTTP(S) base URL; the constructor replaces http(s):// with
     *   ws(s):// when constructing the WebSocket URL.
     * @param getToken - Optional token resolver. If omitted, falls back to reading
     *   `eventsService.http.config.token` (the internal generated-client token path).
     *   This fallback chain allows the events client to reuse the same auth token
     *   as the REST client without requiring the caller to wire it explicitly.
     */
    constructor(eventsService: EventsService, baseURL?: string, getToken?: () => string | null, options?: EventsClientOptions);
    /**
     * Handle events of one or more types or patterns (`'computer.running'`,
     * `['computer.running', 'computer.stopped']`, `'computer.*'`, `'*'`).
     * Resolves with the unsubscribe function once the stream is admitted.
     *
     * Wildcards leave out live-only types unless `includeEphemeral` is set.
     * Naming `activity.logged` itself opts this connection in to the activity
     * feed. Replayed events (recovered from history after a disconnect) carry
     * `replayed: true`; an event is delivered once per subscription even when
     * both the socket and history carry it.
     */
    on<P extends EventPattern>(pattern: P | readonly P[], handler: (event: HoodyEvent<EventTypesMatching<P>>) => void, options?: EventsOnOptions): Promise<() => void>;
    /**
     * Events as an async iterator. Starts at the stream's boundary, or at
     * `after` (an event's `resume_after`, saved after handling it). Breaking out of the
     * loop unsubscribes. Byte-bounded: see EventsStreamOptions.maxBytes.
     */
    stream<P extends EventPattern = '*'>(options?: EventsStreamOptions<P>): AsyncIterableIterator<HoodyStreamEvent<EventTypesMatching<P>>>;
    /**
     * Resolves once history has been read up to the stream's boundary (the
     * first catch-up of this session that ends with `has_more:false`).
     * Anything committed after that is delivered to the handlers and
     * streams open at the time.
     *
     * ready() holds the connection only while it waits. On its own it does
     * not keep the stream open: with no handler, stream, wait or bootstrap
     * running, the socket closes once it resolves, and a later subscription
     * starts again from a new boundary. Register handlers first, or use
     * waitFor/prepareWait/bootstrap, which hold the connection themselves.
     */
    ready(options?: {
        signal?: AbortSignal;
        timeoutMs?: number;
    }): Promise<void>;
    /**
     * Wait for the first matching event. With `action`, the action runs only
     * after `ready()`, so its event cannot be missed, even on a cold start:
     *
     *     const running = await client.events.waitFor('computer.running',
     *         { resourceId: id }, () => client.api.computers.start(id));
     */
    waitFor<P extends EventPattern>(pattern: P | readonly P[], filter?: EventsWaitFilter<HoodyEvent<EventTypesMatching<P>>>, action?: () => unknown, options?: EventsWaitOptions): Promise<HoodyEvent<EventTypesMatching<P>>>;
    /**
     * Subscribe, then resolve after `ready()` with `{ result }`. Act, then
     * await `result`. The two-step form of `waitFor(type, filter, action)`.
     */
    prepareWait<P extends EventPattern>(pattern: P | readonly P[], filter?: EventsWaitFilter<HoodyEvent<EventTypesMatching<P>>>, options?: EventsWaitOptions): Promise<{
        result: Promise<HoodyEvent<EventTypesMatching<P>>>;
    }>;
    /**
     * Load a consistent starting state: waits for `ready()`, runs `readFn`
     * (your GET calls), and returns the snapshot with every resource that
     * events touched while it ran. Refetch those through GET; never apply an
     * event payload over a snapshot. A gap while reading restarts it (at most
     * 3 times, then EventsGapError).
     */
    bootstrap<S>(readFn: () => Promise<S> | S, options?: {
        signal?: AbortSignal;
        timeoutMs?: number;
    }): Promise<{
        snapshot: S;
        touched: Array<{
            resource_type: string;
            resource_id: string;
        }>;
    }>;
    /**
     * Observe lifecycle state changes, gaps, `scope_changed` and non-fatal notices. A `state` event's
     * `state` and `previous` are the values `getLifecycleState()` returns. Returns an unsubscribe function.
     */
    onState(listener: (event: EventsStateEvent) => void): () => void;
    /** The lifecycle state: idle, connecting, live, recovering, offline or closed. */
    getLifecycleState(): EventsLifecycleState;
    /**
     * Close the stream for good: the socket closes, pending waits reject with
     * EventsClosedError, streams end and every handler is dropped. Idempotent.
     */
    close(): void;
    /**
     * Listen for activity.logged events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onActivityLogged(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for auth.token.created events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onAuthTokenCreated(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for auth.token.deleted events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onAuthTokenDeleted(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for auth.token.disabled events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onAuthTokenDisabled(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for auth.token.enabled events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onAuthTokenEnabled(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for auth.token.updated events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onAuthTokenUpdated(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for computer.autostart_disabled events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onComputerAutostartDisabled(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for computer.autostart_enabled events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onComputerAutostartEnabled(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for computer.creating events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onComputerCreating(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for computer.deleted events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onComputerDeleted(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for computer.deleting events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onComputerDeleting(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for computer.display.enabled events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onComputerDisplayEnabled(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for computer.failed events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onComputerFailed(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for computer.renamed events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onComputerRenamed(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for computer.resource_updated events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onComputerResourceUpdated(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for computer.running events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onComputerRunning(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for computer.snapshot.created events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onComputerSnapshotCreated(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for computer.snapshot.deleted events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onComputerSnapshotDeleted(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for computer.snapshot.renamed events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onComputerSnapshotRenamed(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for computer.snapshot.restored events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onComputerSnapshotRestored(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for computer.ssh_key.added events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onComputerSshKeyAdded(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for computer.ssh_key.removed events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onComputerSshKeyRemoved(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for computer.stopped events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onComputerStopped(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for firewall.rule.added events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onFirewallRuleAdded(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for firewall.rule.disabled events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onFirewallRuleDisabled(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for firewall.rule.enabled events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onFirewallRuleEnabled(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for firewall.rule.removed events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onFirewallRuleRemoved(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for firewall.rule.updated events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onFirewallRuleUpdated(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for notification.created events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onNotificationCreated(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for notification.deleted events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onNotificationDeleted(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for notification.read events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onNotificationRead(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for pool.invitation_revoked events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onPoolInvitationRevoked(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for pool.invited events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onPoolInvited(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for pool.member.joined events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onPoolMemberJoined(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for pool.member.left events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onPoolMemberLeft(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for pool.member.role_changed events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onPoolMemberRoleChanged(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for project.created events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onProjectCreated(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for project.deleted events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onProjectDeleted(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for project.updated events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onProjectUpdated(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for proxy.alias.created events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onProxyAliasCreated(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for proxy.alias.deleted events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onProxyAliasDeleted(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for proxy.alias.disabled events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onProxyAliasDisabled(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for proxy.alias.enabled events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onProxyAliasEnabled(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for proxy.alias.expired events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onProxyAliasExpired(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for proxy.alias.expiring_soon events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onProxyAliasExpiringSoon(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for proxy.alias.updated events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onProxyAliasUpdated(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for proxy.permissions.default_changed events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onProxyPermissionsDefaultChanged(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for proxy.permissions.group_added events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onProxyPermissionsGroupAdded(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for proxy.permissions.group_removed events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onProxyPermissionsGroupRemoved(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for proxy.permissions.group_updated events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onProxyPermissionsGroupUpdated(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for proxy.permissions.updated events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onProxyPermissionsUpdated(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for server.health_changed events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onServerHealthChanged(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for server.rental_expiring events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onServerRentalExpiring(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for storage.share.created events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onStorageShareCreated(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for storage.share.deleted events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onStorageShareDeleted(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for storage.share.disabled events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onStorageShareDisabled(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for storage.share.enabled events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onStorageShareEnabled(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for storage.share.expired events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onStorageShareExpired(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for storage.share.expiring_soon events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onStorageShareExpiringSoon(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for storage.share.mount_changed events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onStorageShareMountChanged(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen for storage.share.updated events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onStorageShareUpdated(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen to all events for a specific computer.
     * Uses wildcard "*" event type with a filter on resourceId + resourceType.
     * @param computerId Computer ID to filter events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onComputerEvents(computerId: string, callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen to all events for a specific project
     * @param projectId Project ID to filter events
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onProjectEvents(projectId: string, callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Listen to ALL events (no filtering)
     * @param callback Function to call when event occurs
     * @returns Unsubscribe function
     */
    onAnyEvent(callback: (event: EventServerMessage) => void): Promise<() => void>;
    /**
     * Subscribe to multiple event types at once.
     *
     * Each handler is registered sequentially (awaited one at a time) so that
     * all subscriptions coalesce on the same WebSocket connection promise.
     * The first registration triggers the connect; subsequent registrations
     * await the same in-flight connectionPromise in EventsManager.
     *
     * Returns a single unsubscribe function that removes all listeners at once.
     *
     * @param handlers Object mapping event names to callbacks
     * @returns Single unsubscribe function that removes all listeners
     */
    subscribe(handlers: EventListeners): Promise<() => void>;
    /**
     * Register listeners for the transport events of the WebSocket connection.
     *
     * These are distinct from data events: connection events report on the
     * transport layer (connected, disconnected, reconnecting, reconnected,
     * error), not on server-pushed domain events. They are delivered through
     * EventsManager.addConnectionListener, which is a separate Map from the
     * data-event listeners Map. For the lifecycle state, use onState().
     *
     * Returns an array of individual unsubscribe functions (one per handler
     * registered), unlike `subscribe()` which returns a single composite
     * unsubscribe.
     */
    onConnection(handlers: {
        onConnected?: () => void;
        onDisconnected?: (code: number, reason: string) => void;
        onReconnecting?: (attempt: number) => void;
        onReconnected?: (attempt: number) => void;
        onError?: (error: Error) => void;
    }): (() => void)[];
    /**
     * Change connection behaviour. `autoConnect: false` makes handler
     * registration resolve without waiting for the connection to be admitted;
     * `autoReconnect: false` stops reconnecting after a lost connection (the
     * stream goes idle and callers waiting for a connection get the error);
     * `debug` logs connection steps to the console. Omitted keys keep their
     * value.
     */
    configure(options: {
        autoConnect?: boolean;
        autoReconnect?: boolean;
        debug?: boolean;
    }): void;
    /** How many subscriptions are registered: handlers, open streams and pending waits. */
    getListenerCount(): number;
    /** True while the socket is connected and the server has admitted it. False while connecting, recovering a lost connection or closed. */
    isConnected(): boolean;
}
/**
 * Interface for batch event subscription
 * Typed listeners for the Hoody Events API event types; onAnyEvent receives every event
 */
export interface EventListeners {
    /** Listen to all events */
    onAnyEvent?: (event: EventServerMessage) => void;
    onActivityLogged?: (event: EventServerMessage) => void;
    onAuthTokenCreated?: (event: EventServerMessage) => void;
    onAuthTokenDeleted?: (event: EventServerMessage) => void;
    onAuthTokenDisabled?: (event: EventServerMessage) => void;
    onAuthTokenEnabled?: (event: EventServerMessage) => void;
    onAuthTokenUpdated?: (event: EventServerMessage) => void;
    onComputerAutostartDisabled?: (event: EventServerMessage) => void;
    onComputerAutostartEnabled?: (event: EventServerMessage) => void;
    onComputerCreating?: (event: EventServerMessage) => void;
    onComputerDeleted?: (event: EventServerMessage) => void;
    onComputerDeleting?: (event: EventServerMessage) => void;
    onComputerDisplayEnabled?: (event: EventServerMessage) => void;
    onComputerFailed?: (event: EventServerMessage) => void;
    onComputerRenamed?: (event: EventServerMessage) => void;
    onComputerResourceUpdated?: (event: EventServerMessage) => void;
    onComputerRunning?: (event: EventServerMessage) => void;
    onComputerSnapshotCreated?: (event: EventServerMessage) => void;
    onComputerSnapshotDeleted?: (event: EventServerMessage) => void;
    onComputerSnapshotRenamed?: (event: EventServerMessage) => void;
    onComputerSnapshotRestored?: (event: EventServerMessage) => void;
    onComputerSshKeyAdded?: (event: EventServerMessage) => void;
    onComputerSshKeyRemoved?: (event: EventServerMessage) => void;
    onComputerStopped?: (event: EventServerMessage) => void;
    onFirewallRuleAdded?: (event: EventServerMessage) => void;
    onFirewallRuleDisabled?: (event: EventServerMessage) => void;
    onFirewallRuleEnabled?: (event: EventServerMessage) => void;
    onFirewallRuleRemoved?: (event: EventServerMessage) => void;
    onFirewallRuleUpdated?: (event: EventServerMessage) => void;
    onNotificationCreated?: (event: EventServerMessage) => void;
    onNotificationDeleted?: (event: EventServerMessage) => void;
    onNotificationRead?: (event: EventServerMessage) => void;
    onPoolInvitationRevoked?: (event: EventServerMessage) => void;
    onPoolInvited?: (event: EventServerMessage) => void;
    onPoolMemberJoined?: (event: EventServerMessage) => void;
    onPoolMemberLeft?: (event: EventServerMessage) => void;
    onPoolMemberRoleChanged?: (event: EventServerMessage) => void;
    onProjectCreated?: (event: EventServerMessage) => void;
    onProjectDeleted?: (event: EventServerMessage) => void;
    onProjectUpdated?: (event: EventServerMessage) => void;
    onProxyAliasCreated?: (event: EventServerMessage) => void;
    onProxyAliasDeleted?: (event: EventServerMessage) => void;
    onProxyAliasDisabled?: (event: EventServerMessage) => void;
    onProxyAliasEnabled?: (event: EventServerMessage) => void;
    onProxyAliasExpired?: (event: EventServerMessage) => void;
    onProxyAliasExpiringSoon?: (event: EventServerMessage) => void;
    onProxyAliasUpdated?: (event: EventServerMessage) => void;
    onProxyPermissionsDefaultChanged?: (event: EventServerMessage) => void;
    onProxyPermissionsGroupAdded?: (event: EventServerMessage) => void;
    onProxyPermissionsGroupRemoved?: (event: EventServerMessage) => void;
    onProxyPermissionsGroupUpdated?: (event: EventServerMessage) => void;
    onProxyPermissionsUpdated?: (event: EventServerMessage) => void;
    onServerHealthChanged?: (event: EventServerMessage) => void;
    onServerRentalExpiring?: (event: EventServerMessage) => void;
    onStorageShareCreated?: (event: EventServerMessage) => void;
    onStorageShareDeleted?: (event: EventServerMessage) => void;
    onStorageShareDisabled?: (event: EventServerMessage) => void;
    onStorageShareEnabled?: (event: EventServerMessage) => void;
    onStorageShareExpired?: (event: EventServerMessage) => void;
    onStorageShareExpiringSoon?: (event: EventServerMessage) => void;
    onStorageShareMountChanged?: (event: EventServerMessage) => void;
    onStorageShareUpdated?: (event: EventServerMessage) => void;
}
