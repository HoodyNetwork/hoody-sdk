/**
 * Bot-to-Bot pairs: let one Hoody Bot ask another a question. Browser-safe (no Node imports); maintained in lib/,
 * not generated. The Hub and the CLI both call this one helper.
 *
 * A pair "A may ask B" lives in two places: hoody-api holds the pair record and issues a peer key on B's Bot URL for
 * A; each Bot's agent holds a contact entry (on A: B's public keys and the peer key; on B: A's public keys and the
 * key's id). Allowing a pair runs these steps, in this order, and stops at the first refusal:
 *
 *   1 check_agents       both agents list the `bot_messaging` capability (GET /api/v1/agent/version)
 *   2 check_messaging    both Bots have messaging on and keys (GET /bots/{id}, GET /bots/{id}/messaging)
 *   3 create_pair        POST /api/v1/bot-peers: the pair (pending) and the peer key's secret
 *   4 install_answerer   PUT /bots/{B}/peers/{pair} on B: A's keys and the key id
 *   5 install_asker      PUT /bots/{A}/peers/{pair} on A: B's keys, B's Bot URL and the peer key (write-only)
 *   6 activate_pair      POST /api/v1/bot-peers/{id}/activate with both agents' acknowledgements
 *   7 wait_hosts         GET /api/v1/bot-peers/{id} until the key is on every host (one deadline, 60 s at most)
 *     wait_key           then 11 s from `applied` (BOT_PEER_KEY_SETTLE_MS) before any contact is turned on
 *   8 activate_contacts  POST /bots/{id}/peers/{pair}/activate on B, then A
 *
 * Nothing is rolled back automatically. A refusal in steps 1-3 leaves nothing behind (`stopped`, effect `none`). A
 * refusal from step 4 on leaves a pair that is not fully working (`half_finished`). For setup the usual actions are
 * Finish (a fresh key, then steps 4-8 again) or Remove. Resume uses the existing key and offers the recovery its
 * refusal permits. A write whose answer was lost (no answer, a gateway error, an answer that
 * cannot be read) is reconciled with a fresh read; when the read cannot settle it, the result says the effect is
 * `unknown` and names the read to run, never "nothing changed".
 *
 * Confirmation: a caller that showed the owner both Bots' fingerprints passes what was shown as `confirmed`; the Bots
 * read in step 2 must be exactly those (uid and full fingerprint), else the run stops before its first write
 * (IDENTITY_CHANGED). Every agent write is fenced by the uid read in step 2 (`expect_uid`), and each contact's
 * acknowledgement must name the fingerprints the pair records.
 *
 * Two-factor: hoody-api spends one fresh code per guarded call (create, activate, resume, new key). `otpCode` is
 * sent with the first guarded call only; every later guarded call that the account refuses for want of a code asks
 * `getOtpCode` (once per call). With no code to give, the run ends at that step (a pair that exists is
 * `half_finished`, next action Finish).
 *
 * The peer key secret exists in memory once: read from hoody-api's create / re-issue answer into a holder that the
 * asking agent's contact write (step 5) empties as it builds the body. Every call that carries or returns a credential
 * is marked `credential`: the transport keeps it out of hooks, logs, caches and redirects. The secret is never in a
 * result, a progress event or an error this module makes; errors carry fixed texts and allowlisted codes, never a
 * server's words, a request body or a cause. Pairs are projected onto their declared fields before they are returned.
 *
 * All I/O goes through a BotPeerTransport: `botPeerTransport(client)` builds one from a HoodyClient; the Hub passes its
 * own. Nothing is sent anywhere else.
 */
import type { AgentBotMessagingUnavailable, AgentBotPeerUnusableCode, BotPeerPair, BotPeerPausedReason, BotPeerPropagation, BotPeerRemoveReason } from './bot-peers-types.js';
export type { AgentBotMessaging, AgentBotMessagingKeys, AgentBotMessagingSet, AgentBotMessagingUnavailable, AgentBotPeerContact, AgentBotPeerContactIn, AgentBotPeerContactList, AgentBotPeerContactWithAck, AgentBotPeerIn, AgentBotPeerUnusableCode, BotDetachReason, BotPeerAck, BotPeerActivateRequest, BotPeerAnswererSide, BotPeerCreateRequest, BotPeerDenyTarget, BotPeerKeyInfo, BotPeerPair, BotPeerPairList, BotPeerPausedReason, BotPeerPropagation, BotPeerRemoveReason, BotPeerSide, } from './bot-peers-types.js';
export type BotPeerMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';
export interface BotPeerHttpCall {
    method: BotPeerMethod;
    /** Absolute path: `/api/v1/bot-peers…` on hoody-api, `/api/v1/agent/…` on an agent. Path segments already encoded. */
    path: string;
    query?: Record<string, string>;
    /** JSON body (absent for GET/DELETE and body-less POSTs). */
    body?: Record<string, unknown>;
    /** Agent calls carry `X-Hoody-Realm: <realm>`; hoody-api calls carry none. */
    headers?: Record<string, string>;
    /** Body keys whose values must never appear in an error, log or retry record of this call. */
    secretBodyKeys?: readonly string[];
    /**
     * The call carries or returns a credential (the peer key secret, a two-factor code). A transport sends it with no
     * request/response hooks or middleware that could read its body or answer, never answers it from a cache, never
     * follows a redirect with it and never retries it on its own.
     */
    credential?: boolean;
    /** A read that must come from the server: never answered from a cache. */
    fresh?: boolean;
    /** Mint-guarded hoody-api writes set `'otp_code'` (the two-factor step-up field). */
    stepUpField?: string;
    signal?: AbortSignal;
}
/**
 * One JSON request. Resolves with `data` (hoody-api: its envelope's `data`; an agent: the whole JSON body, null for
 * 204) and hoody-api's `propagation` when present; the SDK's HTTP clients return exactly this shape. Rejects (any
 * non-2xx) with an error carrying `status` (number; 0 or absent when no answer came) and `code` (string: hoody-api's
 * `error`, an agent's `code`). Only allowlisted codes are kept from it.
 */
export interface BotPeerHttp {
    request(call: BotPeerHttpCall): Promise<{
        data: unknown;
        propagation?: unknown;
    }>;
}
export interface BotPeerTransport {
    /** hoody-api. */
    api: BotPeerHttp;
    /** The agent of one computer (24-hex id). */
    agent(computerId: string): BotPeerHttp | Promise<BotPeerHttp>;
    /** The clock of the key wait (BOT_PEER_KEY_SETTLE_MS). Absent: the system clock. Tests pass one that does not wait. */
    clock?: BotPeerClock;
}
/** The time a pairing run reads and waits on. */
export interface BotPeerClock {
    /** Milliseconds, only compared with itself. */
    now(): number;
    /** Resolves after `ms`; rejects with the abort error when `signal` aborts. */
    sleep(ms: number, signal?: AbortSignal): Promise<void>;
}
/**
 * How long after hoody-api reports the peer key `applied` a run waits before it turns on the Bots' contacts (pairing,
 * Finish and Resume). Each server keeps a Bot URL's link record for up to 10 s, so a question asked in that time can
 * still meet the old record and be refused as a wrong or switched-off key. 11 s outlasts that, not the server's file
 * cache (up to about a minute more by its defaults): in the first two minutes after the activation such a refusal
 * therefore leaves the question pending, for the Bot to ask again later. Only an agent without that rule marks the
 * contact unusable at once.
 */
export declare const BOT_PEER_KEY_SETTLE_MS = 11000;
/**
 * The transport for a logged-in HoodyClient: hoody-api through `client.api`, each computer's agent through
 * `client.withComputer(id).agent` (one scoped client per computer and operation). A client with request or response
 * middleware cannot run the calls that carry the peer key or a two-factor code (UNSAFE_CLIENT): use a client without
 * middleware for pairing, Finish and Resume.
 */
export declare function botPeerTransport(client: {
    api: object;
    withComputer(computer: string): Promise<{
        agent: object;
    }>;
}): BotPeerTransport;
/** A Bot on a computer, as the owner names it. `realm` defaults to 'global'. */
export interface BotRef {
    computerId: string;
    botId: string;
    realm?: string;
}
export declare const BOT_MESSAGING_CAPABILITY = "bot_messaging";
/** Display form of a fingerprint: the first 32 hex characters, upper case, in 8 groups of 4. '' for a malformed value. */
export declare function formatBotFingerprint(fingerprint: string): string;
export type BotPeerErrorCode = 'AGENT_UPDATE_NEEDED' | 'AGENT_UNREACHABLE' | 'MESSAGING_OFF' | 'MESSAGING_UNAVAILABLE' | 'BOT_NOT_FOUND' | 'BOT_CHANGED' | 'CONTACT_NOT_FOUND' | 'SAME_COMPUTER' | 'SAME_BOT' | 'PAIR_EXISTS' | 'PAIR_NOT_FOUND' | 'PAIR_STATE' | 'KEY_CHANGED' | 'IDENTITY_CHANGED' | 'OWNER_ONLY' | 'BOT_URL_UNUSABLE' | 'BOT_FROZEN' | 'COMPUTER_NOT_FOUND' | 'COMPUTER_UNUSABLE' | 'BEING_DELETED' | 'REALM_INVALID' | 'PEER_LIMIT' | 'LINK_LIMIT' | 'PAIR_THROTTLED' | 'ACK_MISMATCH' | 'PEER_CONFLICT' | 'FEATURE_OFF' | 'VERIFICATION_REQUIRED' | 'SIGN_IN_AGAIN' | 'RATE_LIMITED' | 'NOT_ALLOWED' | 'ACCOUNT_RESTRICTED' | 'EMAIL_NOT_VERIFIED' | 'BOT_BUSY' | 'UNSAFE_CLIENT' | 'INVALID_INPUT' | 'REQUEST_FAILED';
/** The fixed text of each code. A local check may use its own fixed sentence instead. */
export declare const BOT_PEER_ERROR_TEXT: Readonly<Record<BotPeerErrorCode, string>>;
/**
 * Codes whose text depends on a reason, and the fixed text of each reason (`BotPeerError.reason`). A reason not listed
 * here is dropped and the code's own text is used.
 */
export declare const BOT_PEER_REASON_TEXT: Readonly<Partial<Record<BotPeerErrorCode, Readonly<Record<string, string>>>>>;
export declare class BotPeerError extends Error {
    readonly name: 'BotPeerError';
    readonly code: BotPeerErrorCode;
    /** HTTP status of the refusal (0 = no answer); absent for local checks. */
    readonly status?: number;
    /** The server's code when it is one this module knows (`BOT_PEER_STATE`, `peer_not_found`, …), else `other`. */
    readonly remoteCode?: string;
    /** Which side the refusal came from. */
    readonly where?: 'api' | 'asker' | 'answerer';
    /** The Bot it concerns, when one. */
    readonly bot?: BotRef;
    /**
     * Why, for the codes with more than one cause (each value has its own fixed text, `BOT_PEER_REASON_TEXT`):
     * MESSAGING_UNAVAILABLE `no_computer_id` | `owner_unknown` | `fusion` | `unsupported_build` | `computer_mismatch` (local);
     * PEER_CONFLICT `other_pair` | `pair_mismatch` | `full`; NOT_ALLOWED `bot_peers` | `bot_urls` | `agent`;
     * BOT_URL_UNUSABLE `bot_url_off` (the answering Bot's link is turned off); BOT_URL_UNUSABLE and COMPUTER_UNUSABLE
     * `asker` | `answerer` (COMPUTER_UNUSABLE also `server_on_hold`), when the
     * answer says which; LINK_LIMIT `server_full` | `hourly`; RATE_LIMITED `two_factor`;
     * VERIFICATION_REQUIRED `code_missing` | `code_rejected`; SIGN_IN_AGAIN `credentials_rejected`.
     */
    readonly reason?: string;
    /** The request may have taken effect (no answer, a gateway error, or an answer that could not be read). */
    readonly effectUnknown?: true;
    constructor(code: BotPeerErrorCode, message: string, extra?: {
        status?: number;
        remoteCode?: string;
        where?: 'api' | 'asker' | 'answerer';
        bot?: BotRef;
        reason?: string;
        effectUnknown?: boolean;
    });
}
export declare function isBotPeerError(e: unknown): e is BotPeerError;
/**
 * hoody-api codes: every code the eight `/api/v1/bot-peers` operations publish (x-error-codes), plus the sign-in
 * guard's CREDENTIALS_CHANGED. tests/unit/bot-peers-types.test.ts checks the published list against this table.
 */
export declare const BOT_PEER_API_CODES: Readonly<Record<string, BotPeerErrorCode>>;
/**
 * Agent codes: every code the seven messaging and contact operations publish (x-error-codes). store_failed,
 * internal_error, service_unavailable and restriction_unknown are kept as `remoteCode` and read by their status.
 */
export declare const BOT_PEER_AGENT_CODES: Readonly<Record<string, BotPeerErrorCode>>;
/** Codes kept as `remoteCode` without a mapping of their own (the status decides). */
export declare const BOT_PEER_STATUS_CODES: ReadonlySet<string>;
/** Every `paused_reason` hoody-api gives; anything else reads as null. */
export declare const BOT_PEER_PAUSED_REASONS: readonly BotPeerPausedReason[];
/** Every `remove_reason` hoody-api gives; anything else reads as null. */
export declare const BOT_PEER_REMOVE_REASONS: readonly BotPeerRemoveReason[];
/** Where a change stands on the hosts, in one word: applied on every host, still going, failed somewhere, or not known. */
export type BotPeerHostsState = 'applied' | 'pending' | 'failed' | 'unknown';
export interface BotPeerCallOptions {
    signal?: AbortSignal;
}
export interface BotMessagingState {
    bot: BotRef;
    enabled: boolean;
    /** The running session has the capability (false right after turning it on, until the conversation restarts). */
    active: boolean;
    botUid: string;
    /** The computer the agent reports it runs on; null when it reports none (see `unavailable: no_computer_id`). */
    computerId: string | null;
    /** null: the agent reports no keys (messaging never turned on, or keys bound elsewhere were discarded). */
    keys: {
        kemPublic: string;
        sigPublic: string;
        fingerprint: string;
    } | null;
    /** Number of contacts (pairs) the Bot holds. */
    peers: number;
    /** Why this Bot cannot use messaging (`no_computer_id`, `owner_unknown`, `fusion`, `unsupported_build`); null when it can. */
    unavailable: AgentBotMessagingUnavailable | null;
}
/** True when the computer's agent lists bot_messaging, supported and available (false on an agent without /version). */
export declare function botMessagingSupported(t: BotPeerTransport, computerId: string, opts?: BotPeerCallOptions): Promise<boolean>;
/** Whether messaging is on for a Bot, its keys and fingerprint. Checks the agent's capability first. */
export declare function getBotMessaging(t: BotPeerTransport, bot: BotRef, opts?: BotPeerCallOptions): Promise<BotMessagingState>;
export interface SetBotMessagingOptions extends BotPeerCallOptions {
    /**
     * Turning messaging on takes effect when the Bot's conversation restarts. true (default): restart it now (the Bot's
     * reset, fenced with its uid). false: leave it; the result says `restartNeeded`. Ignored when turning it off.
     */
    restartConversation?: boolean;
    /**
     * The uid of the Bot the owner confirmed. When given, a different Bot at that id (deleted and made again) stops the
     * call with IDENTITY_CHANGED before anything is written or restarted.
     */
    confirmedBotUid?: string;
}
export interface BotMessagingChange {
    /** The Bot's state as read after the change (and after the restart, when the helper restarted the conversation). */
    state: BotMessagingState;
    /** `after_reset`: works once the conversation restarts; `next_session`: works from the Bot's next conversation; `now`. */
    applies: 'after_reset' | 'next_session' | 'now';
    /** The helper restarted the Bot's conversation. */
    conversationRestarted: boolean;
    /** Messaging is on but the conversation still has to restart for it to work. */
    restartNeeded: boolean;
}
/**
 * Turn messaging on or off for a Bot. Off is immediate for asking and receiving (contacts and keys are kept). On
 * creates the Bot's keys if it has none and applies when its conversation restarts: by default the helper restarts
 * it (POST /bots/{id}/reset) and reads the state again. Callers should say so before turning it on.
 */
export declare function setBotMessaging(t: BotPeerTransport, bot: BotRef, enabled: boolean, opts?: SetBotMessagingOptions): Promise<BotMessagingChange>;
export type BotPeerStep = 'check_agents' | 'check_messaging' | 'create_pair' | 'install_answerer' | 'install_asker' | 'activate_pair' | 'wait_hosts' | 'wait_key' | 'activate_contacts' | 'reissue_key';
export declare const BOT_PEER_STEP_NUMBER: Readonly<Record<BotPeerStep, number>>;
export interface BotPeerProgress {
    step: BotPeerStep;
    stepNumber: number;
    phase: 'start' | 'done';
    side?: 'asker' | 'answerer';
}
/** The guarded hoody-api calls, each of which spends one fresh two-factor code when the account asks for one. */
export type BotPeerVerificationStep = 'create_pair' | 'reissue_key' | 'activate_pair' | 'resume';
export interface BotPeerVerificationRequest {
    step: BotPeerVerificationStep;
    /** `required`: the call was refused for want of a code; `rejected`: the code sent was refused (wrong or already used). */
    reason: 'required' | 'rejected';
}
/** Gives a fresh two-factor code for one guarded call, or nothing (the run then ends at that step). */
export type BotPeerOtpProvider = (request: BotPeerVerificationRequest) => string | null | undefined | Promise<string | null | undefined>;
export interface BotPeerVerificationOptions {
    /** A two-factor code, sent with the FIRST guarded call only (a code is spent once). */
    otpCode?: string;
    /** Called once per guarded call the account refuses for want of a (fresh) code; the call is then sent once more. */
    getOtpCode?: BotPeerOtpProvider;
}
export interface AllowBotPeerOptions extends BotPeerCallOptions, BotPeerVerificationOptions {
    onProgress?: (p: BotPeerProgress) => void;
    /**
     * The two Bots as the owner saw them when confirming (uid and full fingerprint each). When given, the Bots read in
     * step 2 must be exactly these, else the run stops at step 2 with IDENTITY_CHANGED and nothing written (Finish: before
     * the fresh key). Show the fingerprints from getBotMessaging (or a step-2 read) and pass what was shown. A Bot with
     * no keys yet cannot be paired; if messaging was turned on in the same flow, confirm the keys from
     * setBotMessaging's `state.keys` (or read getBotMessaging again), or pass `botUid` alone to pin only the Bot.
     */
    confirmed?: BotPeerConfirmed;
    /** Step 7: how long to wait for the hosts (default and maximum 60000 ms) and how often to look (default 2000 ms). */
    propagationTimeoutMs?: number;
    propagationPollMs?: number;
}
/** `check`: the outcome is not known; read the pair (or the list) to see what happened. */
/**
 * What to do next: `finish` (finishBotPeer), `remove` (removeBotPeer), `wait` (look again in a minute: getBotPeer),
 * `check` (read the pair to see whether the change happened), `resume` (resumeBotPeer: the pair was paused meanwhile),
 * `cleanup` (cleanupBotPeerContacts with the result's `cleanup` receipt, then try again).
 */
export type BotPeerNextAction = 'finish' | 'remove' | 'wait' | 'check' | 'resume' | 'cleanup';
/** `none`: proven unchanged (a refusal, or a read after a lost answer). `unknown`: it may have changed; read to see. */
export type BotPeerEffect = 'none' | 'unknown';
export type BotPeerStoppedStep = 'check_agents' | 'check_messaging' | 'create_pair' | 'reissue_key' | 'activate_pair';
export type BotPeerHalfStep = 'reissue_key' | 'install_answerer' | 'install_asker' | 'activate_pair' | 'wait_hosts' | 'activate_contacts';
export type BotPeerPairingResult = {
    outcome: 'done';
    pair: BotPeerPair;
    propagation: BotPeerPropagation | null;
    hosts: BotPeerHostsState;
    /**
     * Whether each Bot can message without a restart. A Bot with no running conversation can start one with messaging.
     * Allow and Finish read readiness before setup. Resume reads it after reactivating the contacts.
     * Omitted if either side's readiness could not be confirmed.
     */
    sessions?: {
        asker: boolean;
        answerer: boolean;
    };
    /**
     * True when a read after setup confirms the answering Bot's link is off. Questions can be retried after the
     * link is turned on. Absent if the link is on or its status could not be read.
     */
    answererLinkOff?: true;
} | {
    outcome: 'stopped';
    step: BotPeerStoppedStep;
    stepNumber: number;
    side?: 'asker' | 'answerer';
    error: BotPeerError;
    effect: BotPeerEffect;
    pair?: BotPeerPair;
    next: BotPeerNextAction[];
} | {
    outcome: 'half_finished';
    step: BotPeerHalfStep;
    stepNumber: number;
    side?: 'asker' | 'answerer';
    error: BotPeerError;
    pair: BotPeerPair;
    next: BotPeerNextAction[];
    /**
     * A Bot still holds a contact of an earlier pair with the same Bot that no longer exists (PEER_CONFLICT): remove
     * it with cleanupBotPeerContacts(cleanup), then finish this pair (next includes `cleanup`).
     */
    cleanup?: BotPeerCleanupReceipt;
};
/** What the owner saw and confirmed for one Bot. */
export interface BotPeerConfirmedBot {
    /** The Bot's uid (lowercase UUID) as shown. */
    botUid: string;
    /**
     * The full fingerprint shown (`sha256:` + 64 hex). Leave it out only when the Bot had no keys when the owner
     * confirmed (then only the uid is pinned; see AllowBotPeerOptions.confirmed).
     */
    fingerprint?: string;
}
/** The two Bots as the owner saw them when confirming. */
export interface BotPeerConfirmed {
    asker: BotPeerConfirmedBot;
    answerer: BotPeerConfirmedBot;
}
/** Best-effort link status after pairing. A failed or cancelled read leaves the completed pairing intact. */
export declare function readBotPeerAnswererLinkOff(api: BotPeerHttp, pair: BotPeerPair, signal?: AbortSignal): Promise<boolean>;
/**
 * Allow "asker may ask answerer": the whole sequence, steps 1-8. Never throws for a refused step (see the result);
 * throws BotPeerError for invalid input (INVALID_INPUT, SAME_BOT, SAME_COMPUTER) and an AbortError on `signal`.
 *
 * A create whose answer was lost, or that hoody-api refuses because these two Bots already have a pair in this
 * direction, is settled by a read: a pending pair (half-finished, its key lost) is finished in the same run (a fresh
 * key, then steps 4-8); an active or paused one is reported as PAIR_EXISTS; none at all means nothing was created.
 */
export declare function allowBotPeer(t: BotPeerTransport, pair: {
    asker: BotRef;
    answerer: BotRef;
}, opts?: AllowBotPeerOptions): Promise<BotPeerPairingResult>;
/**
 * Finish a half-finished pair: check both agents and Bots (steps 1-2), issue a fresh key (the old one stops working
 * and the pair goes back to pending), then steps 4-8. A refusal before the fresh key is `stopped` when the pair is known. An unanswered initial read is also `stopped`. A
 * paused pair is not finished (PAIR_STATE, reason `paused`): resume it instead.
 */
export declare function finishBotPeer(t: BotPeerTransport, pairId: string, opts?: AllowBotPeerOptions): Promise<BotPeerPairingResult>;
/** A pair after a change, with where the change stands on the hosts. `hosts: 'applied'` only once every host has it. */
export interface BotPeerChange {
    pair: BotPeerPair;
    propagation: BotPeerPropagation | null;
    hosts: BotPeerHostsState;
}
/**
 * Pause a pair: its key is disabled on every host (`hosts` says whether they all have it yet); the asking Bot learns it
 * from its next refused question. A lost answer is settled by a read.
 */
export declare function pauseBotPeer(t: BotPeerTransport, pairId: string, opts?: BotPeerCallOptions): Promise<BotPeerChange>;
export interface ResumeBotPeerOptions extends BotPeerCallOptions, BotPeerVerificationOptions {
    onProgress?: (p: BotPeerProgress) => void;
    propagationTimeoutMs?: number;
    propagationPollMs?: number;
}
/**
 * Resume a paused pair: hoody-api resume (step 6; a refusal is `stopped`, nothing changed), wait for the hosts
 * (step 7), then make both contacts active again (step 8, answerer first; this clears the asking Bot's "unusable").
 */
export declare function resumeBotPeer(t: BotPeerTransport, pairId: string, opts?: ResumeBotPeerOptions): Promise<BotPeerPairingResult>;
/** One Bot whose contact for a removed pair may still need removing. Enough to retry without the account record. */
export interface BotPeerCleanupSide {
    computerId: string;
    realm: string;
    botId: string;
    /** Fences the delete to this Bot (a replaced Bot has no contact of this pair). */
    botUid?: string;
}
/** What contact cleanup needs after a pair is removed; keep it to retry later with cleanupBotPeerContacts. */
export interface BotPeerCleanupReceipt {
    pairId: string;
    asker?: BotPeerCleanupSide;
    answerer?: BotPeerCleanupSide;
}
export interface BotPeerSideCleanup {
    /** The contact is gone (removed now, or there was none). */
    removed: boolean;
    /** Why it is still there: the agent could not be reached or looked up, or it is not ready (owner not known yet). */
    error?: BotPeerError;
}
export interface BotPeerCleanupResult {
    asker?: BotPeerSideCleanup;
    answerer?: BotPeerSideCleanup;
    /** The sides still to clean, or null when both are done. */
    remaining: BotPeerCleanupReceipt | null;
}
export interface BotPeerRemoveResult extends BotPeerChange {
    /** Best-effort contact removal on each agent; a failure is shown, the pair stays removed. */
    asker: BotPeerSideCleanup;
    answerer: BotPeerSideCleanup;
    /** The full receipt (pair id, both computers and Bots): retry contact cleanup from it with cleanupBotPeerContacts. */
    receipt: BotPeerCleanupReceipt;
    /** The sides still to clean, or null when both are done. */
    remaining: BotPeerCleanupReceipt | null;
}
/**
 * Remove a pair's contact from the Bots a receipt names (best effort, both at once). Works without the account
 * record, so it can be retried after the pair is gone (for example once a computer that was off is back).
 */
export declare function cleanupBotPeerContacts(t: BotPeerTransport, receipt: BotPeerCleanupReceipt, opts?: BotPeerCallOptions): Promise<BotPeerCleanupResult>;
/**
 * Remove a pair, then remove its contact on both agents, best effort. A repeat DELETE returns the removed pair
 * so the cleanup can be retried by id. If the first DELETE has no answer and the pair is no longer readable,
 * a repeat DELETE can confirm removal. If it says the pair was not found, the outcome stays unknown and the
 * error carries the earlier Bot references when available. Once removal is confirmed, an abort carries the
 * cleanup receipt when those references are known.
 */
export declare function removeBotPeer(t: BotPeerTransport, pairId: string, opts?: BotPeerCallOptions): Promise<BotPeerRemoveResult>;
/** Reconcile an unanswered removal using one DELETE. Only its removed record authorizes contact cleanup. @internal */
export declare function confirmBotPeerRemoval(t: BotPeerTransport, pairId: string): Promise<BotPeerRemoveResult>;
/**
 * A contact as seen from its Bot's agent. `stale_key`: the contact holds another key than the pair's current one
 * (an older or interleaved Finish). `messaging_off`: the Bot has messaging off or reports no keys (it cannot message).
 */
export type BotPeerContactState = 'active' | 'pending' | 'unusable' | 'missing' | 'stale_key' | 'messaging_off' | 'bot_gone' | 'agent_update_needed' | 'unreachable' | 'not_read';
export interface BotPeerSideView {
    role: 'asker' | 'answerer';
    bot: Required<BotRef> & {
        botUid: string;
    };
    /** The Bot's name as its agent reports it (null when not read). */
    name: string | null;
    /** The fingerprint the pair records and its display form. */
    fingerprint: string;
    fingerprintDisplay: string;
    /** The Bot's current fingerprint equals the recorded one: true, false (another Bot or other keys), null (not checked). */
    fingerprintMatch: boolean | null;
    /** The fingerprint the Bot reports now (null when it was not read or reports no keys). */
    currentFingerprint: string | null;
    contact: BotPeerContactState;
    /** Why the contact is unusable (one of the "permission gone" refusals, or `other`); null otherwise. */
    unusableCode: AgentBotPeerUnusableCode | 'other' | null;
}
export type BotPeerStatus = 'active' | 'paused' | 'half_finished' | 'messaging_off' | 'bot_gone' | 'removed' | 'unknown';
export type BotPeerAction = 'pause' | 'resume' | 'finish' | 'remove';
export interface BotPeerView {
    pair: BotPeerPair;
    /** The answerer link's propagation (getBotPeer only; null in a list). */
    propagation: BotPeerPropagation | null;
    hosts: BotPeerHostsState;
    status: BotPeerStatus;
    asker: BotPeerSideView;
    answerer: BotPeerSideView;
    /** Whether messaging is active in each Bot's running conversation, when verified for an active pair. */
    sessions?: {
        asker: boolean;
        answerer: boolean;
    };
    actions: BotPeerAction[];
}
export interface ListBotPeersOptions extends BotPeerCallOptions {
    /** Pairs where this Bot asks or answers (its uid is read from its agent). */
    bot?: BotRef;
    /** Pairs touching this computer. */
    computerId?: string;
    /** Read both agents' contact state (default true). */
    contacts?: boolean;
}
/** Every pair the account holds (optionally for one Bot or one computer), merged with both agents' contact state. */
export declare function listBotPeers(t: BotPeerTransport, opts?: ListBotPeersOptions): Promise<BotPeerView[]>;
/** One pair, merged with both agents' contact state (unless `contacts: false`), and its propagation. */
export declare function getBotPeer(t: BotPeerTransport, pairId: string, opts?: BotPeerCallOptions & {
    contacts?: boolean;
}): Promise<BotPeerView>;
