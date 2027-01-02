/**
 * WebSocket client for Attach to a session's event stream (WebSocket / SSE).
 *
 * Generated from AsyncAPI specification
 * Protocol: unknown
 * @see hoody-agent session events v1.0.0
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
/** A message without a type name of its own. Its fields are those of every such message, merged. */
export interface UnknownClientMessage {
}
/** A message without a type name of its own. Its fields are those of every such message, merged. */
export interface UnknownServerMessage {
    /** The terminal turn’s transcript save result, when available. */
    history_save?: 'saved' | 'failed' | 'unknown' | 'none';
    /** The revision that contains the complete turn. Present with history_save saved. */
    history_rev?: number;
    /** The session's current count of recorded turns, the numbering POST /api/v1/agent/sessions/{id}/trim uses. Do not count agent_done frames instead: some commands end without recording a turn, and compaction renumbers. Omitted when 0. */
    turns?: number;
    /** Always cancelled: the dispatch never ran. */
    outcome?: 'completed' | 'failed' | 'cancelled' | 'answered' | 'yolo' | 'timeout' | 'done' | 'refused' | 'outcome_unknown';
    /** The turn this stream is watching: on POST /api/v1/agent/sessions/{id}/prompt:stream, the turn the request dispatched (equal to X-Hoody-Turn-Id); on GET /api/v1/agent/sessions/{id}/stream, the turn dispatched through this API that was running when the stream attached. Omitted when no such turn is running, including a turn another client started on the same session; GET /api/v1/agent/sessions/{id}/state current_turn_id covers that case. It names the turn for POST /api/v1/agent/sessions/{id}/cancel turn_id and matches its agent_done turn_id. Later frames carry their own envelope turn_id. */
    turn_id?: string;
    /** discarded_while_parked. */
    error_code?: string;
    /** Coded facts about how this turn ran that are not errors, for example hook_skipped_by_policy, or spend_cap_warning (detail session_cap or turn_cap) when the turn ran over a spend cap set to warn. Open set. Omitted when there are none. */
    notices?: {
        code: string;
        message?: string;
        detail?: string;
    }[];
    /** Set when this closes a workflow run started in the session: the outcome note the agent recorded in the conversation, so the model knows how the run ended. It is its own recorded turn (turns counts it). A reload of the transcript shows the same two messages. Omitted on every other turn. */
    workflow_note?: {
        run_id: string;
        note: string;
        ack: string;
    };
    /** true when a timer's message was part of the turn. Omitted otherwise. */
    woken_by_timer?: boolean;
    /** On a helper_gates session, the background task of the helper that asked. Omitted otherwise. */
    task_id?: string;
    /** What they became. */
    state?: 'reviewing' | 'correcting' | 'done' | 'superseded' | 'refused' | 'failed';
    /** The round that is running, or the last one that ran; 0 when none ran. */
    round?: number;
    /** true for a review a person asked for. Omitted for a turn's own. */
    requested?: boolean;
    /** Which answer of the reviewed turn stands. provisional (state reviewing or correcting): what the agent has answered so far may be replaced. final (state done): the turn's answer stands, and answer_revised says which one it is. Omitted for a review a person asked for, which reviews a turn that is over. */
    answer?: 'provisional' | 'final';
    /** With answer final: true when findings went to the agent after its first answer. The final answer is then what the agent wrote after the last correction (the last message with provenance auto_review in the transcript), which is nothing when the turn was stopped there; what it wrote before is superseded. Omitted when the first answer is the final one. */
    answer_revised?: boolean;
    /** With state done: how the review ended. clean: nothing is left open. findings_open: at least one finding stands. incomplete: the review could not finish or its findings stayed unverified. interrupted: a stop, a restart or a failed correction ended it. superseded: a new message or a new turn took its place. refused: it did not run. */
    status?: 'clean' | 'findings_open' | 'incomplete' | 'interrupted' | 'superseded' | 'refused';
    /** Why the stream ended: "session closed" or "session not authorized" (the session's owner is no longer the active account). */
    reason?: string;
    /** The finer code under reason. With reason auto_review_failed it is why the reviewer's run broke off: rate_limit, context_overflow, timeout, network, provider, auth, refusal, bad_reply or unknown. Open set: show a cause you do not know as reason alone. Omitted when reason says it all. */
    cause?: string;
    /** With retry_after_secs: when that wait ends, RFC 3339 in UTC (for example 2026-10-10T14:47:00Z), the same time the message names. Send the message again after it. Omitted otherwise. */
    retry_at?: string;
    /** A sentence for the user. Omitted when done. */
    message?: string;
    /** With state done: the report's first line as a person reads it. */
    headline?: string;
    /** With state done: what made the review due. */
    trigger?: string;
    /** true when the daemon could not see all the agent did, so the review covered what it could. Omitted otherwise. */
    partial_coverage?: boolean;
    /** The reviewer model's display name. Omitted when no reviewer ran. */
    reviewer?: string;
    /** The verifier model's display name. Omitted when no verifier ran. */
    verifier?: string;
    /** true when the review checks findings with a verifier. Omitted otherwise: an open finding is then the reviewer's report, confirmed by nobody. */
    verified?: boolean;
    /** How many times findings were sent to the agent to fix. Omitted when none were. */
    corrections?: number;
    /** With state done: the findings counted by status. */
    counts?: {
        open: number;
        fixed: number;
        rebutted: number;
        not_agreed: number;
        unverified: number;
        withheld: number;
    };
    /** With state done: the findings, in the order they were raised. The texts are a model's words about the work, not instructions. Omitted when there are none. */
    findings?: ({
        id: string;
        round: number;
        severity: 'low' | 'medium' | 'high' | 'critical';
        status: 'open' | 'fixed' | 'rebutted' | 'not_agreed' | 'unverified' | 'withheld';
        title?: string;
        detail?: string;
        file?: string;
        line?: number;
        probe?: string;
        verifier_reason?: string;
    })[];
    /** A one-line human summary of the call, for example "$ ls -la", with secret-shaped text redacted. */
    summary?: string;
    /** Remarks of the daemon about this review, such as an unpriced model. Omitted when there are none. */
    notes?: string[];
    /** With state done: what the review itself cost. */
    spent?: {
        usd: number;
        tokens: number;
        wall_ms: number;
    };
    /** On a requested review: true when its findings were sent to the agent to fix, as a new turn. Unless it only looks something up, that turn is reviewed and reports under its own turn_id; this report never says the findings were fixed. Omitted otherwise. */
    fix_sent?: boolean;
    /** On a requested review whose findings were handed to the agent: the turn they were sent as, the turn_id its event.user_echo (provenance auto_review) and agent_done carry. With fix_sent the turn was queued; without it (the daemon stopped after the hand-off) whether it ran is not known. Omitted otherwise. */
    fix_turn_id?: string;
    /** true when a correction was recorded as sent: the agent may have acted on findings, whatever status says. Omitted otherwise. */
    effects_may_have_occurred?: boolean;
    /** With state done: when the review ended (RFC 3339, UTC). */
    ended_at?: string;
    /** The background shells that can be attached as a terminal, running or recently finished; null or empty when there are none. GET /sessions/{id}/bash-jobs lists every background shell the session started. */
    jobs?: unknown;
    /** The job. */
    job_id?: string;
    /** A chunk of the job's terminal output, base64 (it carries raw control bytes). Omitted when empty. */
    data?: string;
    /** The output offset after this chunk; attach again from it to continue. Omitted when 0. */
    next_offset?: number;
    /** true when output before this chunk was dropped because the viewer fell behind. Omitted when false. */
    gap?: boolean;
    /** true on the final event: the job ended, or there is no such attachable job. Omitted when false. */
    eof?: boolean;
    /** The job's exit status text, on the final event once it is known. Omitted otherwise. */
    exit?: string;
    /** Why the attach ended without output (for example, no such job). Omitted otherwise. */
    err?: string;
    /** The commands. */
    command_ids?: string[];
    /** next_step: added inside the running turn; new_turn: started a turn; stop: a stop carried out. */
    how?: 'next_step' | 'new_turn' | 'stop';
    /** A stop: the work it acted on and how each ended. Omitted otherwise. */
    stopped?: ({
        kind: 'session' | 'task' | 'workflow_run' | 'bash_job' | 'loop';
        id: string;
        outcome: 'stopped' | 'already_done' | 'failed';
        detail?: string;
        cleanup?: 'detached_may_survive';
    })[];
    /** A committed stop, whether or not it found work running: detached_may_survive means a shell command the session ran may have left a process (started in the background, detached) that no stop can be shown to have reached, so it may still be running. Absent when there is no such process. */
    cleanup?: 'detached_may_survive';
    /** Rich preview for the chat (an edit diff, the first lines of a written file). Omitted when there is none. */
    detail?: string;
    /** The stop that superseded them. Omitted otherwise. */
    superseded_by?: string;
    /** The waiter, ended (as GET /api/v1/agent/sessions/{id}/waiters/{waiter_id} returns it). */
    waiter?: {
        waiter_id: string;
        label?: string;
        owner: string;
        target: string;
        outcomes: ({
            name: string;
            when?: string;
            match?: {
                kind: 'tool_result' | 'tool_call' | 'gate' | 'turn_end';
                tool?: string;
                exit_code?: number;
                is_error?: boolean;
                text_contains?: string;
                outcome?: 'completed' | 'failed' | 'cancelled';
            };
        })[];
        from?: string;
        state: 'waiting' | 'done';
        outcome?: string;
        reason?: string;
        also_found?: string[];
        evidence?: {
            seq: number;
            turn_id?: string;
            kind: 'tool_result' | 'tool_call' | 'gate' | 'turn_end';
            tool?: string;
            exit_code?: number;
            is_error?: boolean;
            excerpt?: string;
            by: 'match' | 'judge';
            p?: number;
        };
        on_timeout?: 'continue' | 'stop' | 'ask';
        created_at: string;
        deadline_at: string;
        ended_at?: string;
        elapsed_ms?: number;
        max_checks: number;
        checks: number;
        items_seen: number;
        gap?: boolean;
        cost_usd: number;
        cost_known: boolean;
        model?: string;
    };
    /** The tool waiting for a decision. */
    tool_name?: string;
    /** The tool input the decision is about, redacted, without the agent's own dispatch markers. Always present; null when the call had no input. */
    params?: unknown;
    /** Directories outside the session's scope the call needs. Omitted when none. */
    requested_dirs?: string[];
    /** true when an allow-for-the-session answer may be offered (session_scope on /confirm). Omitted when false. */
    offer_session_allow?: boolean;
    /** The agent's own number for a resolved confirm gate. Omitted on a question gate. */
    gate_id?: number;
    /** Why the gate exists, for example static_stakes, dir_access, hook_ask, approval_policy or bot_limit. Open set. Omitted by an older agent. */
    gate_cause?: string;
    /** On a Bot's own step that may go against one of its guardrails (gate_cause bot_limit): that guardrail, in the owner's words. A yes allows this step once and changes no guardrail. Omitted otherwise. */
    limit?: string;
    /** With limit: the model that judged this step, provider first (for example claude-code/claude-sonnet-5-5). It can be wrong, so a person decides. Omitted when it is not known. */
    limit_model?: string;
    /** On an approval: the step for a person, made by the program from the call, never by a model. text is one plain sentence that names everything that changes what a yes means. Without text the program does not know the step completely: unknown_tool then names its tool, or show is command or detail, and everything that decides the step stands open on the card. plain is omitted when a rule stopped the step, when it opens stored credentials, and under an agent's own title: show the whole step then. */
    plain?: {
        text?: string;
        content?: boolean;
        head?: string;
        task?: boolean;
        unknown_tool?: string;
        show?: string;
        args?: {
            name: string;
            value: string;
        }[];
        more?: boolean;
        fields?: {
            name: string;
            value: string;
        }[];
    };
    /** The agent's coarse risk label for the call: read, write or destructive for a fleet action, write for a file write or edit, destructive for a file delete, high for a human-only gate, credential_access when a read, write or unknown call touches a known credential store (a label only: it parks and denies nothing by itself), unknown when the call has no class. Omitted by an older agent. */
    risk?: 'read' | 'write' | 'destructive' | 'high' | 'credential_access' | 'unknown';
    /** true when no automatic policy may answer this gate; a person must. Always present. */
    human_only?: boolean;
    /** The approver-lease generation the decision was made under. Omitted when there is none. */
    generation?: number;
    /** true when the decision must now come from the approver-lease holder. */
    lease_required?: boolean;
    /** On a hoody_exec_* card: the per-computer trust option. Answer /confirm with approved true and trust_computer true to run the call and stop exec cards on that computer in this realm until the grant is revoked (exec_trust on POST /api/v1/agent/hooks/rules). Omitted when no grant can be offered: another tool, a computer that did not resolve, a hook or rules ask, the always approval policy, a headless session. */
    exec_trust?: {
        computer_id: string;
        computer_name?: string;
        realm: string;
        label: string;
    };
    /** On a call a tool-call rule denied: the rules behind it. outcome deny = the call breaks these limit rules; unchecked = the rules check could not complete where no one can be asked (a helper), so the call was denied. Omitted on every other result. */
    rules?: {
        rule_ids: string[];
        outcome: 'ask' | 'unchecked';
        reason?: string;
    } | {
        rule_ids: string[];
        outcome: 'deny' | 'unchecked';
        reason?: string;
    };
    /** The helper that produced this event (a background helper's task id, or a per-spawn helper id). Omitted on the session's own events. */
    helper_id?: string;
    /** The tool_use id of the spawn_agent call that started that helper. Omitted on the session's own events. */
    parent_tool_call_id?: string;
    /** The delegated agent that went quiet. */
    agent?: string;
    /** The stall window it went quiet for, in milliseconds. */
    idle_ms?: number;
    /** lagged: this subscriber was dropped for reading too slowly and the stream ends. replay_gap: the resume cursor was behind or ahead of the retained ring, invalid, or from another incarnation; the frames that follow are the whole retained ring. */
    code?: string;
    /** Provider diagnostics for a failed model call (provider, model, endpoint, key source and a redacted prefix, HTTP status, attempts). With code no_credentials it names the provider and model that have no stored key. Omitted for every other error. */
    diag?: {
        provider?: string;
        model?: string;
        base_url?: string;
        key_source?: string;
        key_prefix?: string;
        http_status?: number;
        retryable?: boolean;
        attempts?: number;
        req_id?: string;
        err_code?: 'timeout' | 'rate_limit' | 'auth' | 'network' | 'provider' | 'canceled' | 'context_overflow' | 'provider_incomplete_response' | 'max_tokens' | 'bad_tool_args' | 'unknown';
        stop_reason?: string;
        last_error?: string;
        provider_message?: string;
    };
    /** With code max_steps: the step limit in force for the turn that stopped (the agent's max_steps_per_turn). Omitted on every other error. */
    max_steps?: number;
    /** The seconds the model provider asked to wait before the next request: always with code quota_wait_too_long (the turn ended instead of waiting), and on a failed model request whose last answer (a rate limit or a busy provider) named a wait. Send the message again after that. Omitted otherwise. */
    retry_after_secs?: number;
    /** With code delegated_version_unsupported: the Claude Code version on the computer that runs the session. Omitted otherwise. */
    version?: string;
    /** With code delegated_version_unsupported: the lowest Claude Code version the session needs. Omitted otherwise. */
    min_version?: string;
    /** With code delegated_version_unsupported: the command that updates Claude Code there, when the agent knows how it was installed. Omitted otherwise. */
    install_hint?: string;
    /** With code delegated_version_unsupported: the path of the claude in use there. Omitted when it is on another computer than the agent, and on every other error. */
    cli_path?: string;
    /** With code spend_cap and reason session_cap or turn_cap: the cap that was reached, in US dollars. Omitted otherwise. */
    spend_cap_usd?: number;
    /** With spend_cap_usd: the spend that reached it, in US dollars (the session's whole spend for session_cap, the turn's own model requests for turn_cap). Omitted otherwise. */
    spent_usd?: number;
    /** With code resume_superseded (a workflow run's resume was refused after it was accepted, because a newer run of the same original run started a step): the run to resume instead. Omitted otherwise. */
    resume_run_id?: string;
    /** true on an error that is not the running turn's failure and does not end it: a background workflow that could not start, command outcomes that could not be recorded, a refused live model, effort or agent change, MCP servers not started. The turn, if one runs, goes on; its own failure comes with event.agent_done. Omitted otherwise. */
    out_of_turn?: boolean;
    /** Which kind of gate was resolved. */
    kind?: 'confirm' | 'question';
    /** The agent's own number for this question, for diagnostics. Answer with the frame envelope's gate ref, not this. */
    question_id?: number;
    /** Set when the agent's own machinery wrote the message, by what wrote it, as the transcript's message carries it: auto_review is the message that starts the turn a requested review sent its findings to fix. Omitted on a person's message. */
    provenance?: 'decision' | 'yolo' | 'cancelled' | 'closed' | 'context_cancelled' | 'timeout' | 'auto_review';
    /** The approver-lease holder whose decision resolved a confirm gate (the holder sent when the lease was acquired). Omitted when there is none. */
    holder?: string;
    /** The request id of the trim this answers. */
    request_id?: string;
    /** On a confirm gate whose outcome is answered: the decision it consumed. Omitted otherwise. */
    decision?: {
        approved?: boolean;
        persist_dirs?: boolean;
        session_scope?: boolean;
        trust_computer?: boolean;
        remember?: boolean;
        superseded?: boolean;
    };
    /** false when an approving session_scope decision applied once only (a locked approval policy keeps the session-wide rule from being added); see note. Omitted otherwise. */
    session_scope_applied?: boolean;
    /** Present beside session_scope_applied: why the wider grant did not apply. */
    note?: string;
    /** An agent step's billed prompt tokens. Omitted when 0. */
    input_tokens?: number;
    /** An agent step's billed output tokens. Omitted when 0. */
    output_tokens?: number;
    /** An agent step's prompt tokens written to the provider's cache. Omitted when 0. */
    cache_creation_tokens?: number;
    /** An agent step's prompt tokens read from the provider's cache. Omitted when 0. */
    cache_read_tokens?: number;
    /** The delegation's id; its event.orchestrator_delegate_done carries the same one. */
    delegate_id?: string;
    /** The agent the work was delegated to. */
    agent_type?: string;
    /** The delegation's role: change, readonly or verify. */
    role?: string;
    /** A verify delegation's reviewer verdict, DONE or NEEDS_FIX. Omitted otherwise. */
    verdict?: string;
    /** The tool failed, or the call was denied or cancelled. */
    is_error?: boolean;
    /** How long the step ran, in milliseconds. Omitted when not measured. */
    duration_ms?: number;
    /** The start of the delegated prompt. Omitted when empty. */
    prompt_preview?: string;
    /** true for spend outside the foreground turn (a background helper, an exploration): add it to totals only, not to the turn. Omitted when false. */
    background?: boolean;
    /** The background workflow run this response belongs to. Omitted otherwise. */
    run_id?: string;
    /** Files the run touched. */
    files?: number;
    /** Shell commands the run executed. */
    bash_n?: number;
    /** Steps of the run that failed. */
    errors?: number;
    /** Whether the step succeeded. */
    success?: boolean;
    /** The tool_use id of the call this result answers (the tool_id of its event.tool_call). */
    tool_id?: string;
    /** The claims of the turn's last accepted report, in the model's order. */
    claims?: ({
        text: string;
        evidence: ({
            tool_call_id: string;
            status: 'linked' | 'foreign' | 'ambiguous' | 'unknown';
            receipt?: {
                tool_name: string;
                is_error: boolean;
                exit_code?: number;
                truncated?: boolean;
                after_last_write: boolean;
            };
        })[];
        evidence_status: 'linked' | 'none';
    })[];
    /** true when this report replaced an earlier report_outcome of the same turn. Omitted otherwise. */
    replaced?: boolean;
    /** true when an automatic review sent the agent a correction after this report and the agent did not report again: the claims describe the work before the correction, so treat them as unverified. Omitted otherwise. */
    superseded_by_review?: boolean;
    /** true while the agent is paused: sessions hold at their next step until resumed (see PUT /api/v1/agent/pause). */
    paused?: boolean;
    /** When the pause began, in Unix milliseconds. Omitted while not paused. */
    since_ms?: number;
    /** The question-panel generation the assist request carried (POST /sessions/{id}/assist gen), echoed so a client drops a suggestion for a panel it no longer shows. */
    gen?: number;
    /** The assist mode the request carried, echoed: suggest or auto. */
    mode?: string;
    /** An agent step: the model it ran on. Omitted otherwise. */
    model?: string;
    /** One proposed answer per pending question. Omitted when the helper failed (see error) or proposed nothing. */
    items?: {
        id: string;
        answer: string;
        text?: string;
        rationale?: string;
        confident: boolean;
    }[];
    /** Why the helper produced no proposals. Omitted on success. */
    error?: string;
    /** This response's cost in US dollars: the provider's reported figure when it gives one, otherwise an estimate. Omitted when no price is known. */
    cost_usd?: number;
    /** The renamed session. */
    id?: string;
    /** The tool name. */
    name?: string;
    /** True when the agent generated this title (feature session_titles). Omitted when a person set or cleared it. */
    name_auto?: boolean;
    /** The message that started the turn. */
    text?: string;
    /** true on the flush of a failed attempt that is redone: the text streamed since the previous stream_done does not stand, and the event.retry or event.account_rotated that follows starts the attempt again. Drop that text when one follows. Omitted on every other response, including one that reports no usage. */
    retired?: boolean;
    /** How long the tool ran, in milliseconds (0 is a real value). Omitted when the tool never ran or its run was not timed. */
    elapsed_ms?: number;
    /** The context window to measure context use against, when the agent knows it better than the model catalogue (a delegated agent reports its own). Omitted when unknown: keep the value you had. */
    context_window?: number;
    /** true when context_input_tokens is an estimate rather than a measured prompt size. Omitted when false. */
    context_estimated?: boolean;
    /** The prompt size to show as context use, when it differs from input_tokens (a fused model bills every member but has one representative prompt). Omitted when 0: use input_tokens. */
    context_input_tokens?: number;
    /** The session's total spend after this response, the figure to display. Omitted when 0. */
    total_cost_usd?: number;
    /** true for foreground-turn spend that belongs to no single model response, for example the part of a delegated agent's reported turn usage its responses did not carry: add it to the session's and the turn's totals, but do not count it as a response or read timing or context use from it. Omitted when false. */
    usage_only?: boolean;
    /** The task: {id, name, status, kind?, prompt, started_at, updated_at?, tool_calls?, elapsed_ms?, output_preview?, computer?, read_only?, cwd?, parent_tool_call_id?, rev?, pending_gate_kind?, pending_gate_id?}; rev is the session's task-state revision of the task's last transition; pending_gate_kind (confirm or question) and pending_gate_id (the agent's own gate_id or question_id number) are present while the task's helper has a gate parked on a helper_gates session (keep, per task, the state with the higher rev; see event.tasks_snapshot). */
    task?: Record<string, unknown>;
    /** Every background task of the session, each {id, name, status, kind?, prompt, started_at, updated_at?, tool_calls?, elapsed_ms?, output_preview?, computer?, read_only?, cwd?, parent_tool_call_id?, rev?, pending_gate_kind?, pending_gate_id?}; rev is the session's task-state revision of the task's last transition; pending_gate_kind (confirm or question) and pending_gate_id (the agent's own gate_id or question_id number) are present while the task's helper has a gate parked on a helper_gates session. */
    tasks?: Record<string, unknown>[];
    /** The session's task-state revision read before tasks was captured: every transition with rev <= this is reflected in tasks, and a task absent from tasks had no running state at it. A task event whose task.rev is greater is newer than this snapshot and wins. Omitted (0) = unordered: apply as-is. */
    rev?: number;
    /** The tool input as the model issued it, with secrets redacted: the value of a credential-named key (token, password, api_key, authorization and the like) and secret-shaped text become "[REDACTED]". Omitted when empty. */
    arguments?: Record<string, unknown>;
    /** The call's effective timeout in seconds, after the agent's floor and cap. Omitted when the tool has none. */
    timeout_sec?: number;
    /** bash only: why the model did not use read_file. Omitted when empty. */
    reason_not_read_file?: string;
    /** bash only: why the model did not use edit_file. Omitted when empty. */
    reason_not_edit_file?: string;
    /** bash only: why the model did not use glob_files. Omitted when empty. */
    reason_not_glob_files?: string;
    /** bash or glob_files: why the model raised the timeout above the default. Omitted when empty. */
    reason_to_increase_timeout?: string;
    /** The session's tool mode: standard or orchestrator. */
    tool_mode?: string;
    /** Whether the mode is locked for the rest of the session. Always true today. */
    locked?: boolean;
    /** The tool's output text, with secret-shaped text redacted. It may be shorter than what the tool produced: see truncated. Always empty for tool_orchestrator. */
    output?: string;
    /** A remediation sentence for a coding-CLI tool's sign-in failure. Omitted otherwise. */
    hint?: string;
    /** The command that fixes the failure hint describes. Omitted otherwise. */
    hint_cmd?: string;
    /** The bash exit status, 0 included. Omitted when no process exit was observed; evidence of success needs exit_code 0, not just is_error false. */
    exit_code?: number;
    /** true is positive evidence that output is not the tool's whole output. It is set by bash (including computer and long-running commands), bash_job_wait, read_file, read_minified_file, grep, glob_files, web_fetch, load_hoody_skill, MCP tools and tool_orchestrator, when the agent cut the output to a size cap, a file search stopped past max_results or the computer's search limits, or the event leaves the output out (tool_orchestrator). A range the model asked for (read_file offset and limit) is not a cut, and neither is secret redaction or deny-list filtering. A missing truncated is inconclusive, even from an agent with the tool_output_completeness capability: other tools never set it, and some tools say in their own output when they shortened it. */
    truncated?: boolean;
    /** When truncated is true, the size in bytes of the text the cut was applied to: the whole output, or for a log tail or a fetched page that log or page alone. Omitted when the size is unknown, for example when the agent stopped reading a stream or a computer cut it first. */
    original_bytes?: number;
    /** The turn index the trim named. */
    turn_idx?: number;
    /** On the message that hands a Bot's helper its task: how much of the start of text is standing rules, in UTF-16 units; the task begins there. As rules_len of a transcript's text block. Omitted otherwise. */
    rules_len?: number;
    /** On a message that was handed to the session through its commands, such as one sent while the agent works: who sent it. As from of a transcript's text block. Omitted otherwise. */
    from?: 'user' | 'user_via_bot' | 'bot' | 'session' | 'system' | 'several';
    /** With from: when it was sent, the first one when several came as one. */
    sent_at?: string;
    /** With from several: the messages in text, each with its own sender. As parts of a transcript's text block. Omitted otherwise. */
    parts?: ({
        from: 'user' | 'user_via_bot' | 'bot' | 'session' | 'system';
        sent_at: string;
        text: string;
    })[];
    /** The tag the sending client attached to its input. A client drops an echo carrying its own tag (it already shows the message). On a turn dispatched through this API it is the turn id. Omitted on turns the agent started itself. */
    echo_tag?: string;
    /** Set when a loop fire started the turn: the loop. Omitted otherwise. */
    loop_id?: string;
    /** With loop_id, the loop's run number. Omitted otherwise. */
    run?: number;
    /** Set when finished background tasks started the turn: those tasks. Omitted otherwise. */
    task_ids?: string[];
    /** Set on an auto-reply round: the model that wrote the message. Omitted otherwise. */
    auto_model?: string;
    /** With auto_model, the 1-based round. Omitted otherwise. */
    auto_round?: number;
    /** What became of the turn's image attachments, metadata only; order is not a pairing contract. Omitted when there were none. */
    attachments?: {
        name: string;
        media_type?: string;
        size?: number;
        delivered: boolean;
    }[];
    /** The question, for a single question. Always present; empty on a batch, which uses questions instead. */
    question?: string;
    /** Suggested answers for a single question (answer). Always present: null on a batch, and it may be empty, in which case any text is accepted. */
    options?: unknown;
    /** Structured options (workflow tool steps). Omitted when none. */
    rich_options?: {
        title: string;
        description: string;
        has_user_input?: boolean;
    }[];
    /** Placeholder text for a free-form answer. Omitted when none. */
    placeholder?: string;
    /** A short label for the question. Omitted when none. frame_request on a question a request_view or a Bot tool parked (frame_request is then set). */
    category?: string;
    /** On a frame_tools session, a question the model's request_view parked: what it asks the Frame to make. The Frame answers it on /answer with its status JSON as answer. On a Bot's own session, a call to one of the Bot's tools (kind bot.dispatch, bot.message, bot.stop, bot.delegates, bot.answer_gate, bot.peek, bot.wait, bot.files or bot.send_file), answered by the Bot runtime. Omitted on every other question. */
    frame_request?: {
        kind: 'view' | 'bot.dispatch' | 'bot.message' | 'bot.stop' | 'bot.delegates' | 'bot.answer_gate' | 'bot.peek' | 'bot.wait' | 'bot.files' | 'bot.send_file' | 'bot.look' | 'bot.link_note' | 'bot.link_end';
        request: string;
        id: string;
        tool_use_id?: string;
    };
    /** A batch of questions; when present it replaces the single-question fields. Answer each by its id in answers. */
    questions?: {
        id: string;
        category: string;
        question: string;
        options?: string[];
    }[];
    /** Names a question that outlives a restart of the agent: asked again afterwards, it carries the same key under a new question_id. Omitted on a question that is not kept. For recognizing the question only: answer with the frame envelope's gate ref. */
    question_key?: string;
    /** The step's id in the workflow. */
    step_id?: string;
    /** The step's position in the run, as on its event.workflow_step_start; 0 for a step refused before it got one. */
    step_idx?: number;
    /** The run's step count; 0 when the producer does not know it. */
    total?: number;
    /** true when a bash step was killed by its timeout (the workflow may continue). Omitted when false. */
    timed_out?: boolean;
    /** A line to show for the step's end, for example why it was refused. Omitted when empty. */
    display?: string;
    /** A bash step: the resolved command that ran. Omitted otherwise. */
    command?: string;
    /** A bash step: the first lines of its output. Omitted otherwise. */
    bash_output?: string;
    /** An agent step's cost in US dollars. Omitted when 0. */
    cost?: number;
    /** An agent step's tool use, one entry per tool. Omitted when it used none. */
    tool_stats?: {
        name: string;
        calls: number;
        summary: string;
    }[];
    /** The nesting depth: a step of a nested workflow is 1 or more. Omitted for a top-level step. */
    depth?: number;
    /** true when a resumed run replayed the step's recorded result instead of running it. Omitted when false. */
    replayed?: boolean;
    /** Whether the active agent now holds the workflow-authoring tools. */
    available?: boolean;
    /** On replay_gap, the lowest seq still retained. */
    min_seq?: number;
    /** The highest seq the ring held when the stream attached: frames up to it are replay, later frames are live. Pass the last seq you read as ?since= to resume. */
    max_seq?: number;
    /** The incarnation max_seq belongs to. Pass it as ?incarnation= with the cursor. */
    incarnation?: string;
    /** On an SSE lagged frame, how to recover: reconnect with ?since= set to the last seq read. The WS frame omits it; the recovery is the same. */
    resume?: string;
    /** While a turn runs: the cursor just before its first frame (the same value as GET /api/v1/agent/sessions/{id}/state turn_since). A client holding every frame after it can reconnect with ?since=turn_since to replay the whole turn. Omitted when idle, and on POST /api/v1/agent/sessions/{id}/prompt:stream when the dispatched turn already ended and another holds the slot. */
    turn_since?: number;
}
export interface IAgentSessionsConnectWebSocket {
    /** A message without a type name of its own. Its fields are those of every such message, merged. */
    unknown(fields?: Record<string, unknown>): void;
    /** A message without a type name of its own. Its fields are those of every such message, merged. */
    onUnknown(callback: (message: UnknownServerMessage) => void): () => void;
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
export declare class AgentSessionsConnectWebSocket implements IAgentSessionsConnectWebSocket {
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
     * A message without a type name of its own. Its fields are those of every such message, merged.
     * @param fields Message parameters
     */
    unknown(fields?: Record<string, unknown>): void;
    /**
     * A message without a type name of its own. Its fields are those of every such message, merged.
     * @param callback Function to call when unknown message received
     * @returns Unsubscribe function
     */
    onUnknown(callback: (message: UnknownServerMessage) => void): () => void;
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
