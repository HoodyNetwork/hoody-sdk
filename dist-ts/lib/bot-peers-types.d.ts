/**
 * Wire shapes of Bot-to-Bot pairing (hoody-api `/api/v1/bot-peers…`, agent `/api/v1/agent/bots/{id}/messaging` and
 * `/bots/{id}/peers…`), as lib/bot-peers.ts reads and sends them. Browser-safe, types only, and self-contained: the
 * Hub runs a pinned byte copy of this file and of lib/bot-peers.ts, and the Hub never imports `generated/`.
 *
 * Each type names the generated type it stands for (`generated/types.ts`). tests/unit/bot-peers-types.test.ts holds the
 * two together: it fails the type check when a field, an optional mark or a value set here no longer fits the generated
 * type, and it checks the closed value sets (pause and remove reasons) against the published specs. Change a shape here
 * only together with the spec. Field names are the wire names.
 */
/** One Bot of a pair as hoody-api records it. (generated: the `asker` of ApiBotPeersCreateRequest) */
export interface BotPeerSide {
    /** 24 hex. */
    computer_id: string;
    /** "global" or a 24-hex realm id. */
    realm: string;
    bot_id: string;
    /** The Bot's uid (lowercase UUID): the Bot id on the wire. */
    bot_uid: string;
    /** `sha256:` + 64 lowercase hex. */
    fingerprint: string;
}
/** The answering side also names its Bot URL (label and url are null when the link cannot be read). */
export interface BotPeerAnswererSide extends BotPeerSide {
    /** `bu_` + 24 hex. */
    bot_url_id: string;
    label: string | null;
    /** `https://<label>.<zone>`. */
    url: string | null;
    /** false: the answering Bot is private (its link's visitors are off): only your own Bots you allowed can ask it.
     *  null when its Bot URL can no longer be read. */
    visitors_enabled: boolean | null;
}
/** What hoody-api records about a pair's key. The secret is never stored or returned after create / re-issue. */
export interface BotPeerKeyInfo {
    /** `bk_` + 24 hex. */
    id: string;
    prefix: string;
    published: 'no' | 'enabled' | 'disabled';
}
/** Why the system detached a Bot URL. */
export type BotDetachReason = 'computer_deleted' | 'computer_archived' | 'server_expired' | 'server_released' | 'pool_access_revoked' | 'server_access_lost';
/**
 * The reason a pair was paused: by the owner, or by the system (the Bot URL detach reasons, a computer that left the
 * realm its Bot names, or the owning account was banned). Every system reason lifts when its cause ends.
 */
export type BotPeerPausedReason = 'owner' | BotDetachReason | 'realm_removed' | 'account_banned';
/** Why a pair was removed. */
export type BotPeerRemoveReason = 'owner' | 'computer_deleted' | 'bot_url_removed' | 'bot_url_moved' | 'panic' | 'revoke_all' | 'project_deleted' | 'user_deleted' | 'server_deleted';
/** A pair. (generated: ApiBotPeersGetResponse['data']) */
export interface BotPeerPair {
    /** `bp_` + 24 hex. */
    id: string;
    state: 'pending' | 'active' | 'paused' | 'removed';
    paused_reason: BotPeerPausedReason | null;
    asker: BotPeerSide;
    answerer: BotPeerAnswererSide;
    peer_key: BotPeerKeyInfo | null;
    confirmed_at: string | null;
    activated_at: string | null;
    removed_at: string | null;
    remove_reason: BotPeerRemoveReason | null;
    created_at: string;
    updated_at: string;
}
/** A former host that must refuse the Bot URL. (generated: the items of ApiBotPeersGetResponse['propagation']['deny_targets']) */
export interface BotPeerDenyTarget {
    server: string | null;
    server_id: string | null;
    state: 'applied' | 'pending' | 'failed';
    blocking: boolean;
}
/** Where a change stands on the hosts (the answerer link's propagation). (generated: ApiBotPeersGetResponse['propagation']) */
export interface BotPeerPropagation {
    committed?: boolean;
    complete?: boolean;
    state?: 'applied' | 'pending' | 'failed' | 'unknown' | 'superseded';
    generation?: number;
    action?: 'upsert' | 'delete' | 'unknown';
    succeeded_count?: number;
    failed_count?: number;
    pending_count?: number;
    target_count?: number;
    deny_targets?: BotPeerDenyTarget[];
    /** Whether the answering Bot URL's address works yet; `ready_at` is null unless `state` is "ready". */
    address?: {
        state: 'pending' | 'ready' | 'failed' | 'none' | 'unknown';
        ready_at: string | null;
    };
}
/** An agent's acknowledgement of its contact entry. (generated: AgentBotsPeersSetResponse['data']['ack']) */
export interface BotPeerAck {
    pair_id: string;
    direction: 'ask' | 'answer';
    /** The acknowledging Bot's own uid. */
    bot_uid: string;
    own_fingerprint: string;
    peer_fingerprint: string;
    key_id: string;
}
/** `POST /bot-peers` body. (generated: ApiBotPeersCreateRequest) */
export interface BotPeerCreateRequest {
    asker: BotPeerSide;
    answerer: BotPeerSide;
    otp_code?: string;
}
/** `POST /bot-peers` and `POST /bot-peers/{id}/key` data. The secret is read once and handed to the asking agent. */
export interface BotPeerCreated {
    pair: BotPeerPair;
    secret: string;
}
/** `POST /bot-peers/{id}/activate` body. (generated: ApiBotPeersActivateRequest) */
export interface BotPeerActivateRequest {
    asker_ack: BotPeerAck;
    answerer_ack: BotPeerAck;
    otp_code?: string;
}
/** `GET /bot-peers` data. (generated: ApiBotPeersListResponse['data']) */
export interface BotPeerPairList {
    bot_peers: BotPeerPair[];
    next_cursor: string | null;
}
/** A Bot's public keys as its agent reports them. */
export interface AgentBotMessagingKeys {
    /** base64url (no padding) X-Wing encapsulation key. */
    kem_public: string;
    /** base64url (no padding) ML-DSA-65 public key. */
    sig_public: string;
    /** `sha256:` + 64 lowercase hex. */
    fingerprint: string;
}
/** Why a Bot cannot use messaging (agent `messaging_unavailable` reasons). */
export type AgentBotMessagingUnavailable = 'no_computer_id' | 'owner_unknown' | 'fusion' | 'unsupported_build';
/** `GET /bots/{id}/messaging` data. (generated: AgentBotsGetMessagingResponse['data']) */
export interface AgentBotMessaging {
    enabled: boolean;
    active: boolean;
    bot_uid: string;
    /** null when the agent does not run on a Hoody computer. */
    computer_id: string | null;
    /** null while messaging was never turned on, or when the agent discarded keys bound elsewhere. */
    keys: AgentBotMessagingKeys | null;
    peers: number;
    /** Why this Bot cannot use messaging; null when it can. */
    unavailable: AgentBotMessagingUnavailable | null;
}
/** `PUT /bots/{id}/messaging` data. (generated: AgentBotsSetMessagingResponse['data']) */
export interface AgentBotMessagingSet extends AgentBotMessaging {
    messaging_applies: 'after_reset' | 'next_session' | 'now';
}
/** The other Bot, as a contact names it. */
export interface AgentBotPeerIn {
    bot_uid: string;
    bot_id: string;
    name: string;
    kem_public: string;
    sig_public: string;
}
/** `PUT /bots/{id}/peers/{pair_id}` body. (generated: AgentBotsPeersSetRequest) */
export type AgentBotPeerContactIn = {
    direction: 'ask';
    peer: AgentBotPeerIn;
    link: {
        url: string;
        key_id: string;
        key: string;
    };
} | {
    direction: 'answer';
    peer: AgentBotPeerIn;
    link: {
        exposure_id: string;
        key_id: string;
    };
};
/** The refusals that make a contact unusable ("permission gone"). */
export type AgentBotPeerUnusableCode = 'key_invalid' | 'key_disabled' | 'ip_not_allowed' | 'bot_not_found' | 'forbidden';
/** A contact entry as an agent returns it (never the key secret). (generated: AgentBotsPeersGetResponse['data']) */
export interface AgentBotPeerContact {
    pair_id: string;
    direction: 'ask' | 'answer';
    state: 'pending' | 'active' | 'unusable';
    unusable_code: string | null;
    peer: {
        bot_uid: string;
        bot_id: string;
        name: string;
        fingerprint: string;
    };
    link: {
        url?: string;
        exposure_id?: string;
        key_id: string;
        key_prefix?: string;
    };
    created_at: string;
    updated_at: string;
}
/** `PUT|GET /bots/{id}/peers/{pair_id}` data: the contact and its acknowledgement. */
export interface AgentBotPeerContactWithAck extends AgentBotPeerContact {
    ack: BotPeerAck;
}
/** `GET /bots/{id}/peers` data. (generated: AgentBotsPeersListResponse['data']) */
export interface AgentBotPeerContactList {
    peers: AgentBotPeerContact[];
}
