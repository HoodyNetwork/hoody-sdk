/**
 * WebSocket client for Talk to a Bot with an OpenAI Realtime client (WebSocket).
 *
 * Generated from AsyncAPI specification
 * Protocol: unknown
 * @see hoody-agent GET /api/v1/agent/bots/{id}/realtime WebSocket v1.0.0
 */
export type { WebSocketUpgradeRefusedError } from "../../lib/websocket-errors.js";
/** Minimal structural contract a WebSocket implementation must satisfy. */
export type IRawWebSocketMessageEvent = {
    data: string | ArrayBuffer | ArrayBufferView | Blob;
};
export type IRawWebSocketCloseEvent = {
    code: number;
    reason: string;
};
export interface IRawWebSocketLike {
    readyState: number;
    binaryType?: "arraybuffer" | "blob";
    onopen: (() => void) | null;
    onmessage: ((event: IRawWebSocketMessageEvent) => void) | null;
    onclose: ((event: IRawWebSocketCloseEvent) => void) | null;
    onerror: ((event: unknown) => void) | null;
    send(data: string | ArrayBuffer | Uint8Array): void;
    close(code?: number, reason?: string): void;
}
export type IRawWebSocketCtor = new (url: string, protocols?: string | string[]) => IRawWebSocketLike;
/**
 * Injectable WebSocket transport.
 *
 * When supplied on the options bag this factory is the ONLY way the client
 * opens a socket: no `globalThis.WebSocket`, no dynamic `ws` import, no
 * silent degradation. A factory that throws (or rejects) fails the connect
 * rather than falling back to another transport, so a test double, a
 * proxy-aware socket or a header-capable implementation is guaranteed to be
 * the one in use.
 *
 * It is called once per connection attempt, including every reconnect.
 */
export type WebSocketFactory = (url: string, protocols?: string | string[], options?: {
    headers?: Record<string, string>;
}) => IRawWebSocketLike | Promise<IRawWebSocketLike>;
/**
 * One sequenced event from a gateway that stamps a cursor.
 *
 * The hoody-agent gateway publishes `{seq, event}` (plus `incarnation` and,
 * on the frame that parks a gate, `gate`) rather than a bare typed message.
 * A client that dispatches on `message.type` alone matches nothing on that
 * stream: the type lives one level down, on `event`.
 *
 * `seq` is the resume cursor. It is monotonic WITHIN an incarnation only —
 * a session torn down and re-attached restarts at 1 — so a cursor is only
 * meaningful together with the incarnation that stamped it.
 */
export interface IStreamEnvelope<TEvent = unknown> {
    kind: 'envelope';
    seq: number;
    incarnation?: string;
    gate?: {
        id: string;
        generation: number;
        type: string;
    };
    event: TEvent;
}
/**
 * The subscriber was dropped, or a resume cursor fell outside the replay
 * ring (or belonged to another incarnation).
 *
 * `code` distinguishes the two: `lagged` means the client was too slow and
 * events were dropped; `replay_gap` means the cursor it resumed with cannot
 * be served. Both are reconciled by reconnecting — the client does that
 * itself, from `min_seq` on a gap.
 */
export interface IStreamLaggedFrame {
    kind: 'lagged';
    code: string;
    min_seq?: number;
    max_seq?: number;
    incarnation?: string;
    resume?: string;
}
/** The ring-to-live boundary: everything before it was buffered replay. */
export interface IStreamReplayBoundaryFrame {
    kind: 'replay_boundary';
    max_seq?: number;
    incarnation?: string;
}
/** The stream is terminating; no further frame will arrive. */
export interface IStreamEndFrame {
    kind: 'end';
    reason?: string;
}
/**
 * The gateway refused a frame this client sent, on this connection only:
 * `frame` names the refused frame's type, `code` why (for example
 * `no_active_workflow` or `admission_unconfirmed` for a workflow_message).
 */
export interface IStreamRefusedFrame {
    kind: 'refused';
    code: string;
    frame?: string;
    reason?: string;
}
export type IStreamControlFrame = IStreamLaggedFrame | IStreamReplayBoundaryFrame | IStreamEndFrame | IStreamRefusedFrame;
/** Everything the stream yields, discriminated on `kind`. */
export type IStreamFrame<TEvent = unknown> = IStreamEnvelope<TEvent> | IStreamControlFrame;
/**
 * WebSocket connection configuration options
 */
export interface IWebSocketConnectionOptions {
    timeout?: number;
    reconnect?: boolean;
    /**
     * How many automatic reconnect attempts may follow one another before
     * the client gives up and calls onReconnectFailed. Default: no limit.
     * The count starts over after a connection that lasted
     * reconnectStableMs, and on connect() and reconnect().
     *
     * Set a limit when the client may run on a browser WebSocket or on
     * Node's built-in one. Those hide the HTTP status of a refused upgrade,
     * so a route that is gone for good (401, 403, 404) looks like a network
     * drop and is retried, one attempt per reconnectDelayMax (30 s by
     * default), until this limit. With the `ws` package the status is
     * visible and such a refusal ends the series at once.
     */
    reconnectAttempts?: number;
    reconnectDelay?: number;
    reconnectDelayMax?: number;
    reconnectionDelayGrowFactor?: number;
    randomizationFactor?: number;
    auth?: Record<string, unknown>;
    headers?: Record<string, string>;
    /**
     * The header names a credential given for THIS socket would travel in (a
     * per-call kitAuth's header, whatever its name, or a credential header on
     * the call). A browser WebSocket cannot send headers, so connect() rejects
     * with a WebSocketCredentialNotSentError when one of these names is among
     * the headers, instead of opening a socket that looks unauthenticated.
     * Unset, the dropped credential header names are reported once with a
     * warning and the socket opens. It has no effect outside a browser.
     */
    requireHeaderCredentials?: string[];
    query?: Record<string, string>;
    transports?: Array<'websocket' | 'polling'>;
    path?: string;
    protocols?: string[];
    autoConnect?: boolean;
    /**
     * Transport used to open the socket. When set it is used exclusively —
     * see WebSocketFactory. Raw-WebSocket channels only; a Socket.IO client
     * rejects it at connect() instead of silently ignoring it.
     */
    webSocketFactory?: WebSocketFactory;
    /**
     * Steers the client's own choice of transport. "ws" opens the socket with
     * the `ws` package (in a Bun binary, Bun's built-in `ws`), never with the
     * global WebSocket, and fails the connect when `ws` cannot be loaded. Only
     * that transport shows the status and body of a refused upgrade (see
     * WebSocketUpgradeFailedError). A webSocketFactory or a static
     * webSocketImpl the caller injected still wins: this option only steers
     * the automatic choice. Refused in a browser and on Socket.IO channels.
     * "auto" (the default) keeps the client's own choice.
     */
    socketTransport?: "auto" | "ws";
    /**
     * Reconnect after the SERVER closed the socket normally (code 1000).
     * Off by default: a normal close means the server ended the stream on
     * purpose (a deleted terminal session closes this way), and reconnecting
     * to it can silently re-create what was just deleted.
     * A close because another connection took over (reason "taken over")
     * is never reconnected, even with this on: see onTakenOver.
     */
    reconnectOnNormalClose?: boolean;
    /**
     * How long a connection must stay open before the reconnect backoff
     * starts over. Default 30000. A server that accepts and then closes
     * sooner than this keeps the delay growing instead of being retried at
     * the first step forever.
     */
    reconnectStableMs?: number;
    /**
     * Supplies the URL for every open AFTER the first one: each automatic
     * reconnect, reconnect(), and a connect() that follows a disconnect().
     * For routes whose URL holds a single-use value (a socket ticket): run
     * the operation that issues it again and return the new URL. A provider
     * that throws fails that attempt; an automatic reconnect tries again
     * after the next backoff delay.
     *
     * A fresh URL does not reopen a refused connection: when the server
     * answers the upgrade with a 4xx status (other than 408, 425 or 429)
     * the reconnect series ends, even though the provider issued that URL
     * a moment before. onError carries the status; call connect() to try again.
     */
    urlProvider?: (context: {
        previousUrl: string;
        attempt: number;
        reconnect: boolean;
    }) => string | Promise<string>;
    /**
     * Half-open detection: when nothing has arrived for this many
     * milliseconds the link is treated as dead. The client reports
     * disconnect (1006, "liveness timeout") and reconnects as after any
     * other drop. Every received message counts as activity.
     *
     * Default: 75000 when the transport can send protocol pings (the `ws`
     * package, which this client uses on Node, and Bun's WebSocket); the
     * client then pings on its own and counts pings and pongs too, so a
     * quiet but healthy stream is never cut. A browser WebSocket hides pings:
     * there the default is 75000 only on a channel with its own ping frame,
     * which the client then sends, and off otherwise. Set it there only
     * above the longest silence the server allows itself, such as its
     * heartbeat interval. 0 turns it off.
     */
    idleTimeoutMs?: number;
    /**
     * Find out why a reconnect keeps failing. A browser WebSocket and Node's
     * built-in one hide the HTTP status of a refused upgrade: a 401, 403 or
     * 404 looks like a network drop. After this many automatic attempts in
     * a row that never opened (default 3; 0 turns it off), the client sends
     * one plain GET to the same URL: the same query, the headers this
     * transport may send (none in a browser, which sends its cookies
     * instead), a 5 s timeout, redirects not followed. On 401, 403 or 404
     * automatic reconnect stops: onError receives a
     * WebSocketUpgradeRefusedError carrying the status and the server's
     * error code, then onReconnectFailed. Any other answer, or none, and the
     * backoff goes on; the next probe follows after as many failures again.
     * With the `ws` package the status is visible at once and ends the
     * series with the same error, without a probe. Not used with a
     * webSocketFactory, which owns the network path. A server whose route
     * answers a plain GET differently from an upgrade (400 or 426 before
     * any permission check) cannot be told apart this way.
     */
    refusalProbeAfter?: number;
    /**
     * Cursor-preserving resume. When the client has seen a sequenced
     * envelope, every RECONNECT carries the last seq (and the incarnation
     * that stamped it) so the gateway replays from there instead of from
     * the top of its ring. Without this a reconnect silently loses every
     * event that arrived while the socket was down.
     *
     * On by default, and inert until a cursor exists — a channel that never
     * sends a seq never gets a resume parameter.
     *
     * A whole-number cursor given as `?since=` (URL or `query`) or as a
     * Last-Event-ID header only SEEDS the cursor: the first connect sends it,
     * reconnects send the live one. An incarnation given without a cursor is
     * sent on the first connect only.
     */
    streamResume?: {
        enabled?: boolean;
        /** Query parameter carrying the cursor. Default `since`. */
        param?: string;
        /** Query parameter carrying the incarnation. Default `incarnation`. */
        incarnationParam?: string;
        /**
         * Numeric field of a plain (non-envelope) frame that is the resume
         * cursor, e.g. hoody-watch's `id` for `since_id`. Unset: only
         * sequenced envelopes move the cursor.
         */
        cursorField?: string;
    };
}
/** Change the session: output_modalities, audio.input.format, audio.input.turn_detection (server_vad or null) and audio.output.format. The voice is the Bot's and is not settable: an audio.output.voice sent here is ignored, and session.updated shows the voice in use. audio.input.noise_reduction is accepted but not applied: session.updated shows it null. Answered with session.updated. */
export interface SessionUpdateClientMessage {
    /** The frame type. */
    type: 'session.update';
}
/** Base64 audio in the session's input format. Audio faster than 1.5 times real time or more than 1,000 appends in 2 seconds closes the connection with 1008. */
export interface InputAudioBufferAppendClientMessage {
    /** The frame type. */
    type: 'input_audio_buffer.append';
}
/** Turn the buffered audio into a user item (input_audio_buffer.committed). */
export interface InputAudioBufferCommitClientMessage {
    /** The frame type. */
    type: 'input_audio_buffer.commit';
}
/** Drop the buffered audio (input_audio_buffer.cleared). */
export interface InputAudioBufferClearClientMessage {
    /** The frame type. */
    type: 'input_audio_buffer.clear';
}
/** Add an item. A user item reaches the Bot once, by its id; an id the Bot already has is not sent again. */
export interface ConversationItemCreateClientMessage {
    /** The frame type. */
    type: 'conversation.item.create';
}
/** Delete an item from the connection's view. Deleting a user item that waits for a response closes the connection with 1008. */
export interface ConversationItemDeleteClientMessage {
    /** The frame type. */
    type: 'conversation.item.delete';
}
/** Answered with conversation.item.retrieved. retrieve returns the transcript; audio is not kept. */
export interface ConversationItemRetrieveClientMessage {
    /** The frame type. */
    type: 'conversation.item.retrieve';
}
/** Cut an assistant item's audio at audio_end_ms; its transcript keeps what was heard. Truncating the reply still playing ends its speech. */
export interface ConversationItemTruncateClientMessage {
    /** The frame type. */
    type: 'conversation.item.truncate';
}
/** Send the user items waiting to the Bot and stream its reply. The reply audio is in the session's output format: a response.audio.output.format that differs from it is refused (invalid_value), as is a response whose fields do not decode or whose output_modalities is not ["audio"] or ["text"]; an output_modalities of null is treated as omitted. With server_vad create_response, speech committed while a response runs is answered when that response ends. */
export interface ResponseCreateClientMessage {
    /** The frame type. */
    type: 'response.create';
}
/** Stop the reply's audio; the Bot's turn is stopped only when every message in it came from this connection's speech. A response_id that is present and neither null nor a string is refused (invalid_value); a null or empty response_id is treated as omitted and cancels the response in progress. */
export interface ResponseCancelClientMessage {
    /** The frame type. */
    type: 'response.cancel';
}
/** First event: the session's settings. */
export interface SessionCreatedServerMessage {
    /** The frame type. */
    type: 'session.created';
}
/** The answer to session.update. */
export interface SessionUpdatedServerMessage {
    /** The frame type. */
    type: 'session.updated';
}
/** server_vad: the user started speaking. */
export interface InputAudioBufferSpeechStartedServerMessage {
    /** The frame type. */
    type: 'input_audio_buffer.speech_started';
}
/** server_vad: the user stopped speaking. */
export interface InputAudioBufferSpeechStoppedServerMessage {
    /** The frame type. */
    type: 'input_audio_buffer.speech_stopped';
}
/** The buffered audio became a user item. */
export interface InputAudioBufferCommittedServerMessage {
    /** The frame type. */
    type: 'input_audio_buffer.committed';
}
/** The buffer was dropped. */
export interface InputAudioBufferClearedServerMessage {
    /** The frame type. */
    type: 'input_audio_buffer.cleared';
}
/** An item joined the conversation. */
export interface ConversationItemAddedServerMessage {
    /** The frame type. */
    type: 'conversation.item.added';
}
/** An item is complete. */
export interface ConversationItemDoneServerMessage {
    /** The frame type. */
    type: 'conversation.item.done';
}
/** The answer to conversation.item.delete. Also sent, without a request, for each user item of a response whose input did not reach the Bot because an item could not be transcribed (the response ends failed) or the Bot could not take the input (the response ends failed, or had already ended cancelled). */
export interface ConversationItemDeletedServerMessage {
    /** The frame type. */
    type: 'conversation.item.deleted';
}
/** The answer to conversation.item.retrieve. */
export interface ConversationItemRetrievedServerMessage {
    /** The frame type. */
    type: 'conversation.item.retrieved';
}
/** The answer to conversation.item.truncate. */
export interface ConversationItemTruncatedServerMessage {
    /** The frame type. */
    type: 'conversation.item.truncated';
}
/** The transcript of a user audio item. */
export interface ConversationItemInputAudioTranscriptionCompletedServerMessage {
    /** The frame type. */
    type: 'conversation.item.input_audio_transcription.completed';
}
/** A user audio item could not be transcribed. A response holding it never reaches the Bot: once the rest of its input has finished transcription, the response fails and all its user items are deleted. A response cancelled before then leaves its items waiting. */
export interface ConversationItemInputAudioTranscriptionFailedServerMessage {
    /** The frame type. */
    type: 'conversation.item.input_audio_transcription.failed';
}
/** A response started. */
export interface ResponseCreatedServerMessage {
    /** The frame type. */
    type: 'response.created';
}
/** The response's assistant item started. */
export interface ResponseOutputItemAddedServerMessage {
    /** The frame type. */
    type: 'response.output_item.added';
}
/** The response's assistant item is complete. */
export interface ResponseOutputItemDoneServerMessage {
    /** The frame type. */
    type: 'response.output_item.done';
}
/** A content part started. */
export interface ResponseContentPartAddedServerMessage {
    /** The frame type. */
    type: 'response.content_part.added';
}
/** A content part is complete. */
export interface ResponseContentPartDoneServerMessage {
    /** The frame type. */
    type: 'response.content_part.done';
}
/** Base64 reply audio in the session's output format. */
export interface ResponseOutputAudioDeltaServerMessage {
    /** The frame type. */
    type: 'response.output_audio.delta';
}
/** The reply audio is complete. */
export interface ResponseOutputAudioDoneServerMessage {
    /** The frame type. */
    type: 'response.output_audio.done';
}
/** Text of the reply audio. */
export interface ResponseOutputAudioTranscriptDeltaServerMessage {
    /** The frame type. */
    type: 'response.output_audio_transcript.delta';
}
/** The whole transcript of the reply audio. */
export interface ResponseOutputAudioTranscriptDoneServerMessage {
    /** The frame type. */
    type: 'response.output_audio_transcript.done';
}
/** Reply text (text output modality). */
export interface ResponseOutputTextDeltaServerMessage {
    /** The frame type. */
    type: 'response.output_text.delta';
}
/** The whole reply text. */
export interface ResponseOutputTextDoneServerMessage {
    /** The frame type. */
    type: 'response.output_text.done';
}
/** The response ended: status completed, cancelled, incomplete or failed. */
export interface ResponseDoneServerMessage {
    /** The frame type. */
    type: 'response.done';
}
/** A client event failed. error.type and error.code say why; some errors close the connection (see the close codes). */
export interface ErrorServerMessage {
    /** The frame type. */
    type: 'error';
}
export interface IAgentBotsConnectRealtimeWebSocket {
    /** Change the session: output_modalities, audio.input.format, audio.input.turn_detection (server_vad or null) and audio.output.format. The voice is the Bot's and is not settable: an audio.output.voice sent here is ignored, and session.updated shows the voice in use. audio.input.noise_reduction is accepted but not applied: session.updated shows it null. Answered with session.updated. */
    sessionUpdate(fields?: Record<string, unknown>): void;
    /** Base64 audio in the session's input format. Audio faster than 1.5 times real time or more than 1,000 appends in 2 seconds closes the connection with 1008. */
    input_audio_bufferAppend(fields?: Record<string, unknown>): void;
    /** Turn the buffered audio into a user item (input_audio_buffer.committed). */
    input_audio_bufferCommit(fields?: Record<string, unknown>): void;
    /** Drop the buffered audio (input_audio_buffer.cleared). */
    input_audio_bufferClear(fields?: Record<string, unknown>): void;
    /** Add an item. A user item reaches the Bot once, by its id; an id the Bot already has is not sent again. */
    conversationItemCreate(fields?: Record<string, unknown>): void;
    /** Delete an item from the connection's view. Deleting a user item that waits for a response closes the connection with 1008. */
    conversationItemDelete(fields?: Record<string, unknown>): void;
    /** Answered with conversation.item.retrieved. retrieve returns the transcript; audio is not kept. */
    conversationItemRetrieve(fields?: Record<string, unknown>): void;
    /** Cut an assistant item's audio at audio_end_ms; its transcript keeps what was heard. Truncating the reply still playing ends its speech. */
    conversationItemTruncate(fields?: Record<string, unknown>): void;
    /** Send the user items waiting to the Bot and stream its reply. The reply audio is in the session's output format: a response.audio.output.format that differs from it is refused (invalid_value), as is a response whose fields do not decode or whose output_modalities is not ["audio"] or ["text"]; an output_modalities of null is treated as omitted. With server_vad create_response, speech committed while a response runs is answered when that response ends. */
    responseCreate(fields?: Record<string, unknown>): void;
    /** Stop the reply's audio; the Bot's turn is stopped only when every message in it came from this connection's speech. A response_id that is present and neither null nor a string is refused (invalid_value); a null or empty response_id is treated as omitted and cancels the response in progress. */
    responseCancel(fields?: Record<string, unknown>): void;
    /** First event: the session's settings. */
    onSessionCreated(callback: (message: SessionCreatedServerMessage) => void): () => void;
    /** The answer to session.update. */
    onSessionUpdated(callback: (message: SessionUpdatedServerMessage) => void): () => void;
    /** server_vad: the user started speaking. */
    onInputAudioBufferSpeechStarted(callback: (message: InputAudioBufferSpeechStartedServerMessage) => void): () => void;
    /** server_vad: the user stopped speaking. */
    onInputAudioBufferSpeechStopped(callback: (message: InputAudioBufferSpeechStoppedServerMessage) => void): () => void;
    /** The buffered audio became a user item. */
    onInputAudioBufferCommitted(callback: (message: InputAudioBufferCommittedServerMessage) => void): () => void;
    /** The buffer was dropped. */
    onInputAudioBufferCleared(callback: (message: InputAudioBufferClearedServerMessage) => void): () => void;
    /** An item joined the conversation. */
    onConversationItemAdded(callback: (message: ConversationItemAddedServerMessage) => void): () => void;
    /** An item is complete. */
    onConversationItemDone(callback: (message: ConversationItemDoneServerMessage) => void): () => void;
    /** The answer to conversation.item.delete. Also sent, without a request, for each user item of a response whose input did not reach the Bot because an item could not be transcribed (the response ends failed) or the Bot could not take the input (the response ends failed, or had already ended cancelled). */
    onConversationItemDeleted(callback: (message: ConversationItemDeletedServerMessage) => void): () => void;
    /** The answer to conversation.item.retrieve. */
    onConversationItemRetrieved(callback: (message: ConversationItemRetrievedServerMessage) => void): () => void;
    /** The answer to conversation.item.truncate. */
    onConversationItemTruncated(callback: (message: ConversationItemTruncatedServerMessage) => void): () => void;
    /** The transcript of a user audio item. */
    onConversationItemInputAudioTranscriptionCompleted(callback: (message: ConversationItemInputAudioTranscriptionCompletedServerMessage) => void): () => void;
    /** A user audio item could not be transcribed. A response holding it never reaches the Bot: once the rest of its input has finished transcription, the response fails and all its user items are deleted. A response cancelled before then leaves its items waiting. */
    onConversationItemInputAudioTranscriptionFailed(callback: (message: ConversationItemInputAudioTranscriptionFailedServerMessage) => void): () => void;
    /** A response started. */
    onResponseCreated(callback: (message: ResponseCreatedServerMessage) => void): () => void;
    /** The response's assistant item started. */
    onResponseOutputItemAdded(callback: (message: ResponseOutputItemAddedServerMessage) => void): () => void;
    /** The response's assistant item is complete. */
    onResponseOutputItemDone(callback: (message: ResponseOutputItemDoneServerMessage) => void): () => void;
    /** A content part started. */
    onResponseContentPartAdded(callback: (message: ResponseContentPartAddedServerMessage) => void): () => void;
    /** A content part is complete. */
    onResponseContentPartDone(callback: (message: ResponseContentPartDoneServerMessage) => void): () => void;
    /** Base64 reply audio in the session's output format. */
    onResponseOutputAudioDelta(callback: (message: ResponseOutputAudioDeltaServerMessage) => void): () => void;
    /** The reply audio is complete. */
    onResponseOutputAudioDone(callback: (message: ResponseOutputAudioDoneServerMessage) => void): () => void;
    /** Text of the reply audio. */
    onResponseOutputAudioTranscriptDelta(callback: (message: ResponseOutputAudioTranscriptDeltaServerMessage) => void): () => void;
    /** The whole transcript of the reply audio. */
    onResponseOutputAudioTranscriptDone(callback: (message: ResponseOutputAudioTranscriptDoneServerMessage) => void): () => void;
    /** Reply text (text output modality). */
    onResponseOutputTextDelta(callback: (message: ResponseOutputTextDeltaServerMessage) => void): () => void;
    /** The whole reply text. */
    onResponseOutputTextDone(callback: (message: ResponseOutputTextDoneServerMessage) => void): () => void;
    /** The response ended: status completed, cancelled, incomplete or failed. */
    onResponseDone(callback: (message: ResponseDoneServerMessage) => void): () => void;
    /** Establish WebSocket connection */
    connect(options?: Partial<IWebSocketConnectionOptions>): Promise<void>;
    /** Reconnect to WebSocket server */
    reconnect(): Promise<void>;
    /**
     * Turn automatic reconnection on or off on a LIVE client.
     *
     * Disabling also cancels any reconnect already scheduled, so a consumer
     * shutting down does not race a pending backoff timer. Re-enabling does
     * not itself reconnect — call connect()/reconnect() for that.
     */
    setAutoReconnect(enabled: boolean): void;
    /** Whether automatic reconnection is currently enabled */
    isAutoReconnect(): boolean;
    /** Disconnect from WebSocket server */
    disconnect(reason?: string): void;
    /** Called when WebSocket connection is established */
    onConnect(callback: () => void): () => void;
    /** Called when WebSocket connection is closed */
    onDisconnect(callback: (code: number, reason: string) => void): () => void;
    /** Called when reconnection attempt starts */
    onReconnectAttempt(callback: (attemptNumber: number) => void): () => void;
    /** Called when reconnection succeeds */
    onReconnect(callback: (attemptNumber: number) => void): () => void;
    /** Called when all reconnection attempts fail */
    onReconnectFailed(callback: () => void): () => void;
    /**
     * Called when WebSocket error occurs. A frame of type "error" the server
     * sent arrives here as a WebSocketServerError (name "WebSocketServerError",
     * with its `code` and the `frame`): the server refused one request, and
     * the connection stays open unless a close follows.
     */
    onError(callback: (error: Error) => void): () => void;
    /**
     * Called when the server closed the connection because another one took
     * its place (close 1000, reason "taken over"; a Bot's voice has one
     * controller). No automatic reconnect follows, even with
     * reconnectOnNormalClose: connect again (with takeover) only when the
     * user asks for it, or two always-connected clients take it from each
     * other forever. onDisconnect still runs first.
     */
    onTakenOver(callback: (reason: string) => void): () => void;
    /** Remove event listener(s) */
    off(event: string, callback?: Function): void;
    /** Remove all listeners for event or all events */
    removeAllListeners(event?: string): void;
    /** Close the WebSocket connection */
    close(code?: number, reason?: string): void;
    /** WebSocket ready state */
    getReadyState(): number;
    /** WebSocket URL */
    getUrl(): string;
    /** Whether currently connected */
    isConnected(): boolean;
    /** Whether currently attempting to reconnect */
    isReconnecting(): boolean;
    /**
     * Sequenced events, as the gateway publishes them.
     *
     * Separate from the per-type handlers because an envelope carries no
     * top-level `type` — the type is on `event`, one level down.
     */
    onEnvelope(callback: (envelope: IStreamEnvelope) => void): () => void;
    /** Every control frame: lagged, replay_boundary, end, refused. */
    onControlFrame(callback: (frame: IStreamControlFrame) => void): () => void;
    /** Dropped for slowness, or a resume cursor the ring cannot serve. */
    onLagged(callback: (frame: IStreamLaggedFrame) => void): () => void;
    /** The replay tail ended; everything after this frame is live. */
    onReplayBoundary(callback: (frame: IStreamReplayBoundaryFrame) => void): () => void;
    /** The stream is over. No reconnect follows — the session is gone. */
    onEnd(callback: (frame: IStreamEndFrame) => void): () => void;
    /** The gateway refused a frame this client sent (code, the frame type, reason). */
    onRefused(callback: (frame: IStreamRefusedFrame) => void): () => void;
    /**
     * Every envelope and control frame as one async iterable, in arrival
     * order, ending after the `end` frame.
     *
     * Frames that arrive while nothing is awaiting are queued, so a consumer
     * that starts iterating after connect() still sees the replay tail.
     */
    frames(): AsyncIterableIterator<IStreamFrame>;
    /** The last seq seen. Survives reconnects; this is the resume cursor. */
    getCursor(): number | undefined;
    /** The incarnation that stamped the cursor (`getCursor()`), when the gateway sends one. */
    getIncarnation(): string | undefined;
    /**
     * Seed the cursor before connecting — resume a stream this client did
     * not itself read. `undefined` clears it and replays from the ring.
     */
    setCursor(seq: number | undefined, incarnation?: string): void;
}
/**
 * A frame of type "error" the server sent: it refused one request, and the
 * connection stays open unless a close follows. onError receives it as this
 * Error, never as the bare frame, so `name` tells it from a transport failure.
 * `code` is the frame's code (or its `error.code` / `error.type`), else
 * "server_error"; `frame` is the frame as received.
 */
export interface WebSocketServerError extends Error {
    name: "WebSocketServerError";
    code: string;
    frame: Record<string, unknown>;
}
export declare class AgentBotsConnectRealtimeWebSocket implements IAgentBotsConnectRealtimeWebSocket {
    /**
     * The socket constructor every instance of this client uses, in place of
     * its own choice (the `ws` package on Node, the global WebSocket
     * elsewhere). It is called as `new ctor(url, protocols)`, like a browser
     * WebSocket, so headers are not passed. A webSocketFactory in the options
     * still wins. Unset (the default) restores the client's own choice.
     */
    static webSocketImpl: IRawWebSocketCtor | undefined;
    private ws;
    private eventHandlers;
    private options;
    private _url;
    private reconnectAttempts;
    private reconnectTimer;
    private _reconnecting;
    private shouldReconnect;
    private _urlSpent;
    private _livenessTimer;
    private _openAttempt;
    private _unopenedFailures;
    private _lastConnectUrl;
    private _lastSocketGlobal;
    private _upgradeReadAbort;
    private _retiredByDisconnect;
    private _frameQueue;
    private _dispatchAlive;
    private _socketGen;
    private _cursor;
    private _incarnation;
    private _firstIncarnation;
    private _frameBuffer;
    private _frameWaiters;
    private _streamEnded;
    private _onlyConnectionEnded;
    constructor(url: string, options?: IWebSocketConnectionOptions);
    /**
     * Turns a resume point the caller put on the URL, in `options.query` or in
     * a Last-Event-ID header into the live cursor, and removes it from all
     * three. Left in place it went out on EVERY reconnect: the URL value beat
     * the live cursor, and the gateway reads Last-Event-ID before ?since=, so
     * each reconnect replayed from the original point. Only a whole-number
     * cursor is taken; any other value stays where the caller put it.
     */
    private takeResumeSeed;
    /**
     * Establish WebSocket connection.
     *
     * A second connect() (or reconnect()) made while this one is still
     * opening replaces it: this one then rejects with "WebSocket connect
     * superseded", and the new call owns the connection.
     */
    connect(options?: Partial<IWebSocketConnectionOptions>): Promise<void>;
    /**
     * Open one socket. `isRetry` is true for an automatic reconnect attempt and
     * false for a connect the caller asked for.
     */
    private openSocket;
    private createRawSocket;
    /**
     * Manually trigger reconnection
     */
    reconnect(): Promise<void>;
    /**
     * Turn automatic reconnection on or off on a LIVE client.
     *
     * `reconnect` was construction-time only, so a consumer that wanted to
     * stop reconnecting had to tear the client down. Disabling here also
     * clears any scheduled attempt and drops the `reconnecting` flag, so no
     * backoff timer survives the switch. Enabling does not reconnect by
     * itself — it only re-arms the close handler for the NEXT drop.
     */
    setAutoReconnect(enabled: boolean): void;
    isAutoReconnect(): boolean;
    /**
     * Disconnect from server
     */
    disconnect(reason?: string): void;
    /**
     * Schedule reconnection with exponential backoff
     */
    private scheduleReconnect;
    /**
     * One plain GET to the URL the failing sockets used, to learn the status the
     * transport hid. Ends the series on 401, 403 or 404; otherwise the backoff
     * goes on. `attempt` is the open attempt that failed: a disconnect() or a
     * new connect() meanwhile makes the answer irrelevant.
     */
    private probeRefusal;
    /**
     * A reconnect refused with HISTORY_GAP: the server no longer knows the position the
     * stream was at (a restarted service numbers its events anew), and the same position
     * gets the same answer. The next attempt starts from now, and the caller hears of the
     * gap as onLagged / onControlFrame with code "replay_gap". True when that happened.
     */
    private dropStaleCursor;
    /** Stop the liveness timer of the current socket. */
    private stopLiveness;
    /**
     * Clear reconnection timer
     */
    private clearReconnectTimer;
    /**
     * Handle an incoming TEXT frame (or a binary frame decoded as UTF-8).
     *
     * Three frame shapes, checked in this order:
     *
     *  1. A sequenced envelope `{seq, event}` — what a gateway that stamps a
     *     cursor publishes. It has NO top-level `type`, so the original
     *     `message.type` dispatch read undefined and dropped every frame on
     *     such a stream. The cursor is recorded, the envelope is published,
     *     and the INNER event is still offered to the per-type handlers so
     *     existing on<Type>() consumers keep working unchanged.
     *  2. A control frame — `lagged`, `replay_boundary`, `end`, `refused`.
     *  3. Anything else — the original dispatch on `message.type`.
     */
    private handleString;
    /** The per-type dispatch. */
    private dispatchTypedMessage;
    /** Normalise a gateway control frame and publish it. */
    private handleControlFrame;
    /**
     * Hand one frame to frames(): to a pending next(), or to the queue.
     *
     * Queueing matters — connect() resolves on open, and the gateway writes
     * its replay tail immediately, so a consumer that starts iterating after
     * connect() would otherwise miss everything replayed in between.
     */
    private pushStreamFrame;
    /** End frames() without an end frame: the socket is gone and none follows. */
    private endFrames;
    /**
     * Handle an incoming BINARY frame. Default implementation decodes
     * the bytes as UTF-8 and routes them to `handleString` — i.e. for
     * JSON-typed channels the binary path is behaviour-equivalent to the
     * string path. Byte-prefix channels override this method.
     */
    private handleBinary;
    /**
     * Backwards-compat shim for any subclass that still calls handleMessage.
     * Delegates to handleString.
     */
    private handleMessage;
    /**
     * Send message to server
     */
    private send;
    /**
     * Change the session: output_modalities, audio.input.format, audio.input.turn_detection (server_vad or null) and audio.output.format. The voice is the Bot's and is not settable: an audio.output.voice sent here is ignored, and session.updated shows the voice in use. audio.input.noise_reduction is accepted but not applied: session.updated shows it null. Answered with session.updated.
     * @param fields Message parameters
     */
    sessionUpdate(fields?: Record<string, unknown>): void;
    /**
     * Base64 audio in the session's input format. Audio faster than 1.5 times real time or more than 1,000 appends in 2 seconds closes the connection with 1008.
     * @param fields Message parameters
     */
    input_audio_bufferAppend(fields?: Record<string, unknown>): void;
    /**
     * Turn the buffered audio into a user item (input_audio_buffer.committed).
     * @param fields Message parameters
     */
    input_audio_bufferCommit(fields?: Record<string, unknown>): void;
    /**
     * Drop the buffered audio (input_audio_buffer.cleared).
     * @param fields Message parameters
     */
    input_audio_bufferClear(fields?: Record<string, unknown>): void;
    /**
     * Add an item. A user item reaches the Bot once, by its id; an id the Bot already has is not sent again.
     * @param fields Message parameters
     */
    conversationItemCreate(fields?: Record<string, unknown>): void;
    /**
     * Delete an item from the connection's view. Deleting a user item that waits for a response closes the connection with 1008.
     * @param fields Message parameters
     */
    conversationItemDelete(fields?: Record<string, unknown>): void;
    /**
     * Answered with conversation.item.retrieved. retrieve returns the transcript; audio is not kept.
     * @param fields Message parameters
     */
    conversationItemRetrieve(fields?: Record<string, unknown>): void;
    /**
     * Cut an assistant item's audio at audio_end_ms; its transcript keeps what was heard. Truncating the reply still playing ends its speech.
     * @param fields Message parameters
     */
    conversationItemTruncate(fields?: Record<string, unknown>): void;
    /**
     * Send the user items waiting to the Bot and stream its reply. The reply audio is in the session's output format: a response.audio.output.format that differs from it is refused (invalid_value), as is a response whose fields do not decode or whose output_modalities is not ["audio"] or ["text"]; an output_modalities of null is treated as omitted. With server_vad create_response, speech committed while a response runs is answered when that response ends.
     * @param fields Message parameters
     */
    responseCreate(fields?: Record<string, unknown>): void;
    /**
     * Stop the reply's audio; the Bot's turn is stopped only when every message in it came from this connection's speech. A response_id that is present and neither null nor a string is refused (invalid_value); a null or empty response_id is treated as omitted and cancels the response in progress.
     * @param fields Message parameters
     */
    responseCancel(fields?: Record<string, unknown>): void;
    /**
     * First event: the session's settings.
     * @param callback Function to call when session.created message received
     * @returns Unsubscribe function
     */
    onSessionCreated(callback: (message: SessionCreatedServerMessage) => void): () => void;
    /**
     * The answer to session.update.
     * @param callback Function to call when session.updated message received
     * @returns Unsubscribe function
     */
    onSessionUpdated(callback: (message: SessionUpdatedServerMessage) => void): () => void;
    /**
     * server_vad: the user started speaking.
     * @param callback Function to call when input_audio_buffer.speech_started message received
     * @returns Unsubscribe function
     */
    onInputAudioBufferSpeechStarted(callback: (message: InputAudioBufferSpeechStartedServerMessage) => void): () => void;
    /**
     * server_vad: the user stopped speaking.
     * @param callback Function to call when input_audio_buffer.speech_stopped message received
     * @returns Unsubscribe function
     */
    onInputAudioBufferSpeechStopped(callback: (message: InputAudioBufferSpeechStoppedServerMessage) => void): () => void;
    /**
     * The buffered audio became a user item.
     * @param callback Function to call when input_audio_buffer.committed message received
     * @returns Unsubscribe function
     */
    onInputAudioBufferCommitted(callback: (message: InputAudioBufferCommittedServerMessage) => void): () => void;
    /**
     * The buffer was dropped.
     * @param callback Function to call when input_audio_buffer.cleared message received
     * @returns Unsubscribe function
     */
    onInputAudioBufferCleared(callback: (message: InputAudioBufferClearedServerMessage) => void): () => void;
    /**
     * An item joined the conversation.
     * @param callback Function to call when conversation.item.added message received
     * @returns Unsubscribe function
     */
    onConversationItemAdded(callback: (message: ConversationItemAddedServerMessage) => void): () => void;
    /**
     * An item is complete.
     * @param callback Function to call when conversation.item.done message received
     * @returns Unsubscribe function
     */
    onConversationItemDone(callback: (message: ConversationItemDoneServerMessage) => void): () => void;
    /**
     * The answer to conversation.item.delete. Also sent, without a request, for each user item of a response whose input did not reach the Bot because an item could not be transcribed (the response ends failed) or the Bot could not take the input (the response ends failed, or had already ended cancelled).
     * @param callback Function to call when conversation.item.deleted message received
     * @returns Unsubscribe function
     */
    onConversationItemDeleted(callback: (message: ConversationItemDeletedServerMessage) => void): () => void;
    /**
     * The answer to conversation.item.retrieve.
     * @param callback Function to call when conversation.item.retrieved message received
     * @returns Unsubscribe function
     */
    onConversationItemRetrieved(callback: (message: ConversationItemRetrievedServerMessage) => void): () => void;
    /**
     * The answer to conversation.item.truncate.
     * @param callback Function to call when conversation.item.truncated message received
     * @returns Unsubscribe function
     */
    onConversationItemTruncated(callback: (message: ConversationItemTruncatedServerMessage) => void): () => void;
    /**
     * The transcript of a user audio item.
     * @param callback Function to call when conversation.item.input_audio_transcription.completed message received
     * @returns Unsubscribe function
     */
    onConversationItemInputAudioTranscriptionCompleted(callback: (message: ConversationItemInputAudioTranscriptionCompletedServerMessage) => void): () => void;
    /**
     * A user audio item could not be transcribed. A response holding it never reaches the Bot: once the rest of its input has finished transcription, the response fails and all its user items are deleted. A response cancelled before then leaves its items waiting.
     * @param callback Function to call when conversation.item.input_audio_transcription.failed message received
     * @returns Unsubscribe function
     */
    onConversationItemInputAudioTranscriptionFailed(callback: (message: ConversationItemInputAudioTranscriptionFailedServerMessage) => void): () => void;
    /**
     * A response started.
     * @param callback Function to call when response.created message received
     * @returns Unsubscribe function
     */
    onResponseCreated(callback: (message: ResponseCreatedServerMessage) => void): () => void;
    /**
     * The response's assistant item started.
     * @param callback Function to call when response.output_item.added message received
     * @returns Unsubscribe function
     */
    onResponseOutputItemAdded(callback: (message: ResponseOutputItemAddedServerMessage) => void): () => void;
    /**
     * The response's assistant item is complete.
     * @param callback Function to call when response.output_item.done message received
     * @returns Unsubscribe function
     */
    onResponseOutputItemDone(callback: (message: ResponseOutputItemDoneServerMessage) => void): () => void;
    /**
     * A content part started.
     * @param callback Function to call when response.content_part.added message received
     * @returns Unsubscribe function
     */
    onResponseContentPartAdded(callback: (message: ResponseContentPartAddedServerMessage) => void): () => void;
    /**
     * A content part is complete.
     * @param callback Function to call when response.content_part.done message received
     * @returns Unsubscribe function
     */
    onResponseContentPartDone(callback: (message: ResponseContentPartDoneServerMessage) => void): () => void;
    /**
     * Base64 reply audio in the session's output format.
     * @param callback Function to call when response.output_audio.delta message received
     * @returns Unsubscribe function
     */
    onResponseOutputAudioDelta(callback: (message: ResponseOutputAudioDeltaServerMessage) => void): () => void;
    /**
     * The reply audio is complete.
     * @param callback Function to call when response.output_audio.done message received
     * @returns Unsubscribe function
     */
    onResponseOutputAudioDone(callback: (message: ResponseOutputAudioDoneServerMessage) => void): () => void;
    /**
     * Text of the reply audio.
     * @param callback Function to call when response.output_audio_transcript.delta message received
     * @returns Unsubscribe function
     */
    onResponseOutputAudioTranscriptDelta(callback: (message: ResponseOutputAudioTranscriptDeltaServerMessage) => void): () => void;
    /**
     * The whole transcript of the reply audio.
     * @param callback Function to call when response.output_audio_transcript.done message received
     * @returns Unsubscribe function
     */
    onResponseOutputAudioTranscriptDone(callback: (message: ResponseOutputAudioTranscriptDoneServerMessage) => void): () => void;
    /**
     * Reply text (text output modality).
     * @param callback Function to call when response.output_text.delta message received
     * @returns Unsubscribe function
     */
    onResponseOutputTextDelta(callback: (message: ResponseOutputTextDeltaServerMessage) => void): () => void;
    /**
     * The whole reply text.
     * @param callback Function to call when response.output_text.done message received
     * @returns Unsubscribe function
     */
    onResponseOutputTextDone(callback: (message: ResponseOutputTextDoneServerMessage) => void): () => void;
    /**
     * The response ended: status completed, cancelled, incomplete or failed.
     * @param callback Function to call when response.done message received
     * @returns Unsubscribe function
     */
    onResponseDone(callback: (message: ResponseDoneServerMessage) => void): () => void;
    onConnect(callback: () => void): () => void;
    onDisconnect(callback: (code: number, reason: string) => void): () => void;
    onReconnectAttempt(callback: (attemptNumber: number) => void): () => void;
    onReconnect(callback: (attemptNumber: number) => void): () => void;
    onReconnectFailed(callback: () => void): () => void;
    onError(callback: (error: Error) => void): () => void;
    onTakenOver(callback: (reason: string) => void): () => void;
    /**
     * Add event listener
     * @returns Unsubscribe function
     */
    private addEventListener;
    /**
     * Remove event listener(s)
     */
    off(event: string, callback?: Function): void;
    /**
     * Remove all listeners
     */
    removeAllListeners(event?: string): void;
    /**
     * Emit event to all registered handlers
     */
    private emitEvent;
    close(code?: number, reason?: string): void;
    getReadyState(): number;
    getUrl(): string;
    /**
     * The socket of the current connection, or null when there is none. It is
     * replaced on every reconnect, so read it again after each `connect`
     * event instead of keeping it. For code that needs what the transport
     * offers beyond this client (the `ws` package: ping(), the ping and pong
     * events); do not assign its on* handlers, the client owns them.
     */
    getRawSocket(): IRawWebSocketLike | null;
    isConnected(): boolean;
    isReconnecting(): boolean;
    onEnvelope(callback: (envelope: IStreamEnvelope) => void): () => void;
    onControlFrame(callback: (frame: IStreamControlFrame) => void): () => void;
    onLagged(callback: (frame: IStreamLaggedFrame) => void): () => void;
    onReplayBoundary(callback: (frame: IStreamReplayBoundaryFrame) => void): () => void;
    onEnd(callback: (frame: IStreamEndFrame) => void): () => void;
    onRefused(callback: (frame: IStreamRefusedFrame) => void): () => void;
    /**
     * Every frame as one async iterable. SINGLE consumer: frames are handed
     * out once, so two concurrent iterators would split the stream between
     * them. Use onEnvelope()/onControlFrame() for fan-out.
     */
    frames(): AsyncIterableIterator<IStreamFrame>;
    getCursor(): number | undefined;
    getIncarnation(): string | undefined;
    setCursor(seq: number | undefined, incarnation?: string): void;
}
