// The bots page's data: every route it may send, and its queries and mutations, in one place.
//
// Live: reads go through coreSource over the routes below (the real OpenAPI shapes, mapped in the
// selects); changes go through useLockedChange over api(), so a change is never resent and a lost
// answer is read back first. Under a fixture transport (tests, hub:dev, hub:shots) both answer
// from fixtures. The page shows the Bots of every running computer of the selected realm: one list
// read per computer (useBotLists), joined in useBots. Agent routes go to the Bot's own computer's
// agent, Bot URL routes to the Hoody API.
import { agentLoginOf, agentSignInRoutes, type AgentLogin, computerPresentation, listingRules, computerShownState, type ComputerShownState, type ServerPresentation, alive, api, download, save, uploadAgent, projectReadRoute, budgetedStream, capture, hostEnv, outcomeOf, coreSource, queryClient, refreshFresh, FIXTURE_TARGET, loginCheckRoutes, botsListRoute, botGetRoute, botReportOf, sendReportSeen, useReportComputers, type BotReport, botAtLimit, botTasksWaiting, botWaiting, refreshWaitingBot, routingNode, myIpRoute, computerLifecycle, heldChanges, sendingChanges, changeHoldRefs, useChangesVersion, sourceReads, containersRoute, computerDisplayState, defineRoute, useCurrentComputer, fixtureModeActive, fixtureComputer, useLockedChange, useRealms as useCoreRealms, realmLabel, realmDomain, providers, agent, computerBotsRead, noteBotTarget, versionRoute, computerHandle, stringOrEmpty as str, type HeldChange, type HoldRef, type BotList, type Target, type Ctx as PressCtx, pageFixtures, plan, botMessageOf, useCapableComputers } from '@core';
import { agentSignedOut, botEnd, countryFlag, ipDetailsFrom, useEndLook, type BotHome, type IpDetails, type OutcomeKind, type ShownComputer } from '@kit';
import { attach, botMessageByKey, classifyBotMessage, listedRun, type RunView } from '@ask/io';
import { FILE_COUNT, FILE_MAX, filePolicyKept, filePolicyOf, fileRefOf, fileRefsOf, fileUsageOf, leadFilesOf, manifestOf, receiptMatches, type BotFileRef, type FileManifest, type FilePolicy, type FilePolicyPatch, type FileUsage, type InlineFile, type LeadFiles } from './files.logic';
import { listedOf, sessionFolderOf, type ListedFiles } from './made.logic';
import { sampleDecides, sampleFirst, sampleHears, sampleLetsIn, sampleMakes, sampleSaves } from './ready/sampleSeam';
import { dayLimitOf, holdsForToday, spendTodayOf, type SpendToday } from './spend';
import type { FileCap } from './add/whyOff';
import { gateReadOf, gateWholeOf, lineBegins, lineCut, lineText, type GateRead, type GateWhole, type GateWholeParam } from './gateWhole';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { botSettingsBody, channelSettingsBody, chatSettingsBody, type SettingsView } from './chatSettings';
import { zoneOfApiHost } from './botZone';
import { channelFailure, type ChannelRowSay } from './channelLog';
import { beginIssue, clearCode, offerCode } from './codes';
import { ADDRESS_FAST_FOR_MS, ADDRESS_FRESH_GRACE_MS, ADDRESS_POLL_MS, DEFAULT_MODEL, JUST_LIVE_MS, MINT_LOCKED, SERVED_AFTER_MS, type AnswerClock, addressFault, addressPollMs, botIdFromName, botKey, clockAnswer, helperFieldsOf, isCombined, justLive, parallelMaxOk, parseBotKey, shownAddress, zoneOfLinks, zoneOfUrl } from './logic';
import { LABEL_WORDS, botModelLabel, resolveBotModel, specLabel } from './models.logic';
import { closedOf, shutWithoutAsking, type ClosedByFeed } from './closed';
import { botFeedsOf, feedsKnown, feedsRefused, type BotFeed } from './inFeed';
import { startLogWaker } from './logstream';
import { peerMarkOf, type PeerMark } from './peers.logic';
import { linkCheckOf, type LinkAnswer } from './linkCheck';
import { rowGateOf, type RowGate } from './parts/gateRow.pure';
import { BOT_PROOFS, CLOSED_PROOF_PAGE, closedPagesFor, isBotKeyId, rawDelegateIdle, rawListOk, rawViewOk, uniqueKeyIds, type KeyFacts } from './parts/proofs';

// ── types ───────────────────────────────────────────────────────────────────────────

export type BotStatus = 'waiting' | 'working' | 'queued' | 'paused' | 'idle';
export type LinkStatus = 'active' | 'disabled' | 'detached' | 'frozen' | 'unknown';
export type KeyStatus = 'active' | 'paused' | 'expired';
export type ComputerState = 'running' | 'stopped' | 'starting' | 'attention';
export type ListState = 'ok' | 'failed' | 'other_realm';

export interface Computer {
  id: string;
  name: string;
  /** Server display name and its flag (an emoji or a short code). */
  server: string;
  placement?: ServerPresentation;
  flag: string;
  /** The server's city, when the API gives it (the computer picker's place). */
  city?: string;
  /** The realms the computer is in, when the API lists them (the computer picker's realm chip). */
  realmIds?: readonly string[];
  /** The computer's colour as the API keeps it: drawn only through the kit's ComputerMark, which normalises it. */
  color?: string;
  state: ComputerState;
  /** The state its row shows (core computerShownState): the one with its own word for paused, failed and expired. */
  shown?: ComputerShownState;
  /** What reading this computer's Bots gave. */
  listState: ListState;
  readError?: unknown;
  readAt?: number;
  reading?: boolean;
  /** The Bots read failed because the agent there is signed out (kit agentSignedOut): a sign-in, not a retry, brings them back. */
  agentOut?: true;
  /** Bots paused after a sign-in change; Resume brings them back. */
  suspended: number;
  /** More Bots exist than the first page shows. */
  hasMore: boolean;
}

/** What reading one computer's Bots gave. */
export interface ComputerBots {
  rows: BotRow[];
  suspended: number;
  hasMore: boolean;
}

export interface RealmInfo {
  id: string;
  name: string;
  /** 'global' for the Global realm. */
  isGlobal: boolean;
}

export interface BotRow {
  /** `<computer>~<realm>~<id>` */
  key: string;
  id: string;
  uid: string;
  name: string;
  role: string;
  realm: string;
  realmName: string;
  computerId: string;
  /** What the Bot does, or `waiting` when a person has to decide something: its own request, or one of its tasks' (`ownStatus`). */
  status: BotStatus;
  /** What the Bot itself does, set only when its row says `waiting` for its tasks alone. */
  ownStatus?: BotStatus;
  /** With its own request: messages wait behind it (Gate.messageWaits). */
  messageWaits?: MessageWaits;
  /** It is at its limit for today and starts nothing new. */
  dayHeld?: true;
  queued: number;
  model: string;
  modelLabel: string;
  /** The id of the model `modelLabel` names, where that is not `model`: a Bot on a person's plan (rowOf: its plan's model, by its
   *  spec), or one that follows the AI page (useBotModelLabels). */
  modelSpec?: string;
  /** When its conversation last got a message; null: never (a new Bot); undefined: the agent does not say, so the Hub does not. */
  lastActivityAt?: string | null;
  link: LinkStatus | 'none';
  /** The link's visitors are off: only the owner's other Bots can ask it (said beside the link state). */
  linkPrivate?: boolean;
  /** The chat apps set up for this Bot (one entry per kind), from the channels the list already carries. */
  chatApps: ChannelKind[];
  /** Groups asking one of the Bot's chat apps to be let in (agent capability bot_channel_waiting; 0 when the agent does not report it). */
  chatsWaiting: number;
  /** A chat app of the Bot is a Telegram bot with privacy mode on: in groups it sees only commands and replies to it. */
  privacyOn: boolean;
  /** Another agent program serves this Bot: listed, no actions. */
  locked: boolean;
  /** Its open tasks not known idle (the agent's `working_delegates`: working, or waiting on the person), from the list read;
   *  absent when the agent does not report it (an older agent): the row then says nothing about tasks, never "none". */
  tasksBusy?: number;
  /** Those of them that wait on the person (the agent's `waiting_delegates`, core botTasksWaiting); absent as above. */
  tasksWaiting?: number;
  /** The report of a scheduled run nobody has looked at, as the agent says it (core botReportOf). What this window has shown already is
   *  taken out where it is drawn (core stillUnseen); the open chat reads it whole, to tell the agent (useReportSeen). */
  report?: BotReport;
  /** What it has written and nobody has seen, as the agent says it (core botMessageOf); beside `report`, which goes before it. */
  wrote?: BotReport;
}

/** The agent's `working_delegates` as a count; undefined when absent or not a whole count (never 0 for "not read"). */
export function tasksBusyOf(b: Raw): number | undefined {
  const v = b?.working_delegates;
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : undefined;
}

export interface Gate {
  id: string;
  generation: number;
  type: 'confirm' | 'question';
  /** Untrusted text from the delegate. */
  summary: string;
  tool: string | null;
  /** Shown only under Advanced details. */
  advanced: { helper: string; rule: string } | null;
  /** The session that asks, where the whole call is read (useGateWhole). */
  session?: string;
  /** `summary` is known to be only the beginning of the call. */
  cut?: true;
  /** The whole call as the agent writes it out (an approval of an agent that sends it whole). Untrusted like the summary. */
  text?: string;
  /** Only the beginning of it, from an agent that has cut it: shown, never enough to allow. */
  begins?: string;
  /** A person's message waits, and the Bot reads it after this decision (the agent's `message_waiting`). Whose it is, is not said.
   *  Absent: none waits, or the agent does not say. */
  messageWaits?: MessageWaits;
}
/** `one` message, known by the Bot's `queued` (all that waits to be posted to it) being one; `more`, or a number nobody told. */
export type MessageWaits = 'one' | 'more';
export const messageWaitsKey = (w: MessageWaits) => (w === 'one' ? 'now.messageWaits' as const : 'now.messagesWait' as const);

/** What a chat app's attention is about: its sign-in was refused, or it has no owner yet. */
export type AttentionWhy = 'auth_failed' | 'awaiting_owner';

export interface BotView {
  key: string;
  id: string;
  uid: string;
  name: string;
  role: string;
  instructions: string;
  model: string;
  modelLabel: string;
  provider: { id: string; label: string; ready: 'ready' | 'needs_key' | 'unknown' };
  /** How hard the Bot itself thinks ('' = the model's own setting); absent: the read does not say. */
  effort?: WorkerEffort;
  yolo: boolean;
  /** The read did not say whether Allow everything is on (`yolo` is then false, and is never shown as Off). */
  yoloUnknown?: true;
  /** Open helpers whose mode does not match `yolo` yet: waiting for their session to confirm, or refused by their approval policy. Absent on an old read. */
  yoloUnapplied?: { pending: number; refused: number };
  /** Those helpers by their session; absent when there is none. */
  yoloLate?: ReadonlyArray<{ sessionId: string; refused: boolean }>;
  gate: Gate | null;
  turnRunning: boolean;
  turnId: string | null;
  /** The Bot's own session (view.session_id) as the view names it now; it changes at a reset. null: none yet. Never cached. */
  sessionId?: string | null;
  sessionModel: string | null;
  pausedAtLimit: boolean;
  /** The actions it took on its own since a person last wrote, and its limit (the agent's `autonomy`); absent when the read has none. */
  autonomy?: { used: number; max: number };
  queued: number;
  /** Set when the read did not report `turn_running` (a boolean) and `queued` (a count) as such: whether a turn runs or
   *  messages wait is then unknown, never "finished" (`turnRunning` false and `queued` 0 are only the fallbacks). */
  turnUnread?: true;
  tasksOpen: number;
  /** Open tasks not known idle (`working_delegates`); absent from an older agent (see BotRow.tasksBusy). */
  tasksBusy?: number;
  allowedComputers: string[] | null;
  allowedAgents: string[] | null;
  guardrails: string[];
  guardrailCheck: 'strict' | 'lenient' | 'off';
  guardrailRevision: number;
  checkerOk: boolean;
  routing: 'off' | 'suggest' | 'auto';
  /** Routing with its two tiers, as the agent holds it (absent on an old read: Routing reads as off). */
  routingSet?: RoutingSet;
  async: boolean;
  waitSeconds: number;
  /** Whether MCP answers end with the count of waiting messages and approvals (agent mcp_hints); null or absent when the read does not carry it: the switch is then not shown. */
  mcpHints?: boolean | null;
  /** How many messages it takes over live connections in all, and how many it has taken: the agent refuses a limit below those. 0: the
   *  read does not carry it, as waitSeconds; the setting is then not shown. */
  realtimeMaxItems: number;
  realtimeUsed?: number;
  /** What it and everything it starts used today (spend.ts); null or absent when the read does not say it: the limit is then not shown. */
  spendToday?: SpendToday | null;
  /** The most it may use in a day, in dollars; null: no limit. */
  dayLimit?: number | null;
  /** Set while it answers nobody but its owner in private, because of a Feed; absent when nothing stands against others. */
  closed?: ClosedByFeed | undefined;
  /** It answers nobody but its owner, on an agent that cannot let a group in yet: an approved group then says only that. */
  shut?: boolean;
  speech: { enabled: boolean; ready: boolean | null; why: string | null; config: SpeechConfig | null };
  /** Today's speech use and limits (agent capability bot_speech_usage); null (or absent) when the read carries none or an incomplete one, never zeros. */
  speechUsage?: SpeechUsage | null;
  files?: FilePolicy;
  fileUsage?: FileUsage;
  /** Which helpers the Bot hands work to (the agent's effective values); `known` is false for an agent that does not report them. */
  workers: Workers;
  /** What the Bot's own conversation runs on (agent capability bot_backend). Absent when the view carries a value this Hub cannot
   *  read (never guessed); a view that names nothing is a Bot on Hoody's own loop. */
  lead?: Lead;
  /** The view read only: the raw view carried every field a read-back proof reads (parts/proofs.ts rawViewOk). */
  ok?: boolean;
  /** Capabilities the agent has: identity-checked actions need botExpect. */
  caps: { botExpect: boolean; botGateHttp: boolean; botTurnCancel: boolean };
  /** An attention line, by row. */
  attention: Array<{ row: 'model' | 'guardrails' | 'channels'; key: 'provider' | 'checker' | 'chatapp' | 'chatwait'; why?: AttentionWhy }>;
  createdAt: string;
}

export type WorkerBackend = 'llm' | 'acp';

/** What a Bot's own conversation runs on: llm is Hoody's own loop on the Bot's model, acp is Claude Code on the Bot's computer. */
export type LeadBackend = 'llm' | 'acp';
/** What a computer's agent says about bot_backend: true can, false too old, undefined not answered yet, null a failed read. */
export type LeadCap = boolean | null | undefined;
export const LEAD_BACKENDS: readonly LeadBackend[] = ['llm', 'acp'];

/** The view's backend, delegated_model and session_backend. Both settings apply from the Bot's next conversation (a reset). */
export interface Lead {
  /** What its next conversation runs on (backend; absent = llm). */
  backend: LeadBackend;
  /** The Claude model of a Claude Code conversation ('' = the computer's configured Claude Code model, else Claude Code's own default). */
  delegatedModel: string;
  /** acp while the Bot's current conversation runs on Claude Code; null for a conversation on Hoody AI models, or none. */
  sessionBackend: 'acp' | null;
  /** The delegated agent its next conversation runs with on backend acp (the view's `delegated_agent`): absent for Claude Code
   *  (the agent's '' or 'claude'), 'antigravity' for Antigravity. */
  delegatedAgent?: 'antigravity';
  /** 'antigravity' while the current conversation (session_backend acp) runs Antigravity (the view's session_delegated_agent). */
  sessionAgent?: 'antigravity';
}

/** A thinking setting the agent takes for a routing tier ('' sends none: the agent's or the model's own). */
export const ROUTE_THINKING = ['', 'off', 'on', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
export type RouteThinking = (typeof ROUTE_THINKING)[number];
/** One routing tier: the model a helper starts on and its thinking. */
export interface RouteTier {
  model: string;
  thinking: RouteThinking;
}
/** Routing (the agent's shape): off; suggest records a pick only; auto starts each Hoody-model helper on the tier it picks. */
export interface RoutingSet {
  mode: 'off' | 'suggest' | 'auto';
  light: RouteTier | null;
  heavy: RouteTier | null;
}

/** The routing a Bot read holds; an unknown mode reads as off, a tier without a model as none. */
export function routingSetOf(raw: unknown): RoutingSet {
  const r = obj(raw);
  const mode = r?.mode === 'suggest' || r?.mode === 'auto' ? r.mode : 'off';
  const tier = (x: unknown): RouteTier | null => {
    const t = obj(x);
    const model = str(t?.model).trim();
    if (!model) return null;
    const th = str(t?.thinking).trim();
    return { model, thinking: (ROUTE_THINKING as readonly string[]).includes(th) ? (th as RouteThinking) : '' };
  };
  return { mode, light: tier(r?.light), heavy: tier(r?.heavy) };
}

/** The agents of the Bot's realm, as Settings > Helpers shows them: the AI helper's model and each agent with the model it names. */
export interface HelperAgents {
  /** The model of the realm's default chat agent ('' when it names none: Hoody Free). */
  helperModel: string;
  /** The bot agent's model pin, the AI page's Bots default ('' when it names none: the shipped Hoody Free). */
  botModel: string;
  /** `description`: what the agent is good for, when its file says so. `productOwned`: Hoody owns it and starts it by itself. */
  agents: Array<{ name: string; model: string; description?: string; productOwned?: boolean }>;
}

/** The Bot's own agent is never a helper (the agent refuses it), so it is not offered. */
export function helperAgentsOf(raw: unknown): HelperAgents {
  // An answer without the list says nothing about the agents (never "none", never Hoody Free).
  if (!Array.isArray(obj(raw)?.items)) throw new Error('no agents list');
  let helperModel = '';
  let botModel = '';
  const agents: HelperAgents['agents'] = [];
  const seen = new Set<string>();
  for (const a of items(raw)) {
    const name = str(a?.name);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const model = str(a?.model);
    if (a?.is_configured_default === true && helperModel === '') helperModel = model;
    if (name === 'bot') botModel = model;
    else {
      const description = str(a?.description).trim();
      agents.push({ name, model, ...(description ? { description } : {}), ...(a?.provenance === 'product-owned (read-only)' ? { productOwned: true } : {}) });
    }
  }
  agents.sort((x, y) => x.name.localeCompare(y.name, 'en', { sensitivity: 'base', numeric: true }));
  return { helperModel, botModel, agents };
}

/** The Bot's worker policy as the agent reports it: the backend new helpers run on, the backends it may name, and Claude Code's agent and model. */
export interface Workers {
  known: boolean;
  backend: WorkerBackend;
  allowed: WorkerBackend[];
  agent: string;
  model: string;
  /** The helper options (agent capability bot_worker_options); absent from an agent too old to report them, never guessed. */
  options?: WorkerOptions;
  /** How the helpers inside each task the Bot hands out run (parallel_helpers, max_parallel_helpers); absent when the read does not
   *  carry both in the agent's vocabulary, never guessed. */
  parallel?: ParallelHelpers;
  /** Nothing is set for the helpers: they run on what the Bot runs on, and the other fields here say what that is now, not a
   *  choice (never sent back). Absent from an agent too old to say it. */
  follows?: boolean;
}

/** Whether the helpers follow the Bot's own model: the ONE place that knows the field's name (read only, never sent). */
export const followsBot = (b: Raw): boolean | undefined => (typeof b?.workers_follow_bot === 'boolean' ? b.workers_follow_bot : undefined);
/** What to send for the helpers of a Bot that was just made on the model `spec`, so that they run on it too: an agent older than
 *  "helpers follow the Bot" says nothing of it and runs them on the computer's default model. Undefined: there is nothing to send. */
export const helpersOnBot = (made: Raw, spec: string): ReturnType<typeof helperFieldsOf> | undefined =>
  (spec === '' || isCombined(spec) || followsBot(made) !== undefined ? undefined : helperFieldsOf(spec));
/** Whether the helpers of that Bot may still run on another model than `spec`: what the agent last said of it does not hold it. */
export const helpersElsewhere = (read: Raw, spec: string): boolean =>
  Object.entries(helpersOnBot(read, spec) ?? {}).some(([k, v]) => JSON.stringify(read?.[k]) !== JSON.stringify(v));

/**
 * The Bot's parallel-helpers setting: whether the helpers (spawn_agent) inside each worker session the Bot dispatches run at the same
 * time ('auto') or one at a time ('off'), and the most at once under auto (0 = no limit of its own). '' and null are unset: the worker's
 * agent decides (default: at the same time, no limit). It does not limit how many tasks the Bot runs at once.
 */
export interface ParallelHelpers {
  mode: ParallelMode;
  max: number | null;
}
export type ParallelMode = '' | 'auto' | 'off';

/**
 * What new helpers start with beyond their backend: a Hoody-model helper's model and thinking ('' = the agent's own choice: the model its
 * agent names, else the AI helper's model), used only when no Routing tier applies; a Claude Code helper's effort ('' = this computer's
 * Claude Code setting).
 */
export interface WorkerOptions {
  model: string;
  thinking: RouteThinking;
  effort: WorkerEffort;
}
/** The efforts the agent takes for a Claude Code helper ('' = this computer's Claude Code setting). */
export const WORKER_EFFORTS = ['', ...agent.EFFORTS] as const;
export type WorkerEffort = (typeof WORKER_EFFORTS)[number];

/** What a key can do: `chat` sees only its own messages and the replies to them; `full` reads the whole conversation, has the
 *  Bot start and stop work and decides approvals. */
export type KeyAccess = 'chat' | 'full';
/** What a computer's agent says about limiting a key to chat (capability bot_key_access): true can, false too old (it refuses
 *  such a key), undefined not answered yet, null a failed read. */
export type KeyAccessCap = boolean | null | undefined;

export interface LinkKey {
  id: string;
  name: string;
  prefix: string;
  enabled: boolean;
  allowlist: string[];
  expiresAt: string | null;
  notes: string;
  /** The note for whoever holds the key (the agent returns it to the key's own caller); '' when none. */
  holderNote: string;
  createdAt: string;
  rotatedAt: string | null;
  /** What the key can do. Absent when the answer does not say it (an API that knows no rights, or a value this Hub cannot
   *  read): the Hub then says nothing about the key's right, never "only chat". */
  access?: KeyAccess;
  /** Whether somebody chose that right. false: the key is older than the choice and nobody has decided yet; absent when
   *  the answer does not say it. */
  accessChosen?: boolean;
  /** Whether whoever holds the key can send the Bot files. Absent when the answer does not say it. */
  files?: boolean;
  /** The key as a read-back proof may take it: the wire values only, never the display defaults above (an `enabled`
   *  the answer left out is not "on"). null when a field the API always sends is missing or malformed; absent on a key
   *  not read from the wire (a fixture). */
  proof?: KeyFacts | null;
}

export interface Propagation {
  state: 'applied' | 'pending' | 'failed' | 'unknown';
  pending: number;
  failed: number;
  succeeded: number;
  targets: number;
}

/** Whether the link's address answers yet (the API's `propagation.address`): 'pending' while the name is still
 *  spreading, 'ready' once every nameserver of the Bot zone serves it, 'failed' when it is blocked and needs Hoody
 *  support, 'none' when the link has no address to publish now. 'unknown': not read, unreadable or contradictory. */
export type AddressState = 'pending' | 'ready' | 'failed' | 'none' | 'unknown';
export interface LinkAddress {
  state: AddressState;
  /** When the address started answering (the server's time); set only for 'ready'. */
  readyAt: string | null;
}
export const ADDRESS_UNKNOWN: LinkAddress = { state: 'unknown', readyAt: null };

export interface BotLink {
  id: string;
  label: string;
  url: string;
  status: LinkStatus;
  statusReason: string | null;
  ownerEnabled: boolean;
  /** Visitors (`visitors_enabled`): off, only the owner's paired Bots can ask through the link; visitor keys stay saved.
   *  A link pairing made for an answering Bot starts with it off. */
  visitors: boolean;
  cors: boolean;
  limits: Partial<Record<'key_rpm' | 'bot_rpm' | 'key_concurrency' | 'bot_concurrency', number>>;
  keys: LinkKey[];
  keysKnown: boolean;
  /** The API knows what a key can do (the link's `key_access`, said also while it has no key). Without it no choice is shown and
   *  none is sent: an API that does not know the field refuses the whole request. */
  keyAccess?: boolean;
  /** The API knows whether a key can send files (the link's `key_files`). Without it no switch is shown and nothing is sent of it. */
  keyFiles?: boolean;
  propagation: Propagation | null;
  /** Whether the address answers yet. Only a single link's answer carries it (create, read, change): a list row is unknown. */
  address: LinkAddress;
  /** The link's revision (every change raises it, a move included); null when the answer did not carry one. */
  revision: number | null;
  /** The answer shows the link on, open to visitors and serving, each field exactly so (`status` 'active',
   *  `owner_enabled` and `visitors_enabled` true): the only evidence the address line may invite visitors. Unlike
   *  `ownerEnabled`/`visitors`, a missing or malformed field is false here. */
  open: boolean;
  /** The uid of the Bot the answer names the link attached to; '' when it does not say. */
  botUid: string;
  /** The server's created time (a link under a minute old may still be spreading); '' when not sent. */
  createdAt: string;
}

/** The doors that keep "Give it a link" closed, each with its own `link.door.*` words. 'off': Bot links are off on the
 *  platform (the suggestion route answers 503 BOTS_DISABLED), so no address is offered at all. */
export const LINK_DOORS_CLOSED = ['unavailable', 'unsupported', 'off'] as const;

/** What "Give it a link" needs: whether the public door is ready, a generated label and the zone. */
export interface LinkOffer {
  door: 'ready' | (typeof LINK_DOORS_CLOSED)[number];
  suggestedLabel: string;
  zone: string;
  /** 'platform': the zone was derived from the platform, with no proof Bot links are on there (the API refuses a new
   *  link while they are off), so its address shows only as a labelled preview. Absent: the API's own address or a link's. */
  zoneFrom?: 'platform';
}

export interface Delegate {
  sessionId: string;
  title: string;
  state: 'working' | 'waiting' | 'idle' | 'stopping' | 'closed';
  /** Where it runs. */
  computerId: string;
  model: string;
  /** What runs it, as its own row says: Hoody's loop on `model` (llm), or a delegated agent (acp; '' or 'claude' is Claude Code).
   *  Absent from an older agent, or when the row's value is not one of those. */
  backend?: 'llm' | 'acp';
  delegatedAgent?: string;
  waitingOn: string | null;
  startedAt: string;
  /** Open, no open gate and an idle step reported (`rawDelegateIdle`): what lets a stop (not closing) be proved. Absent = not known idle. */
  idle?: boolean;
  /** What it is doing now, as its session reported it when the list was served (the agent's `current_step`: waiting on the model,
   *  running a tool, waiting on an approval, between turns), and since when. Absent when not reported (a closed task, a session that
   *  did not answer in time) or when the step is not one of those. */
  now?: TaskStep;
  /** The approvals and questions it waits on (`open_gates`), in the agent's order; absent on a closed task. Read only to say what
   *  it waits on: a decision goes through the task's own live conversation, never from these. */
  asks?: TaskAsk[];
  /** Its last report in one line, as the agent wrote it (untrusted text); absent until a turn of it was reported. */
  lastReport?: string;
  /** The last workflow it ran and how that ended, when the agent says (its `last_workflow`). */
  lastRun?: RunView;
}

/** One request a task waits on: `approval` (the agent's `confirm`), `question`, or `other` (a type this Hub does not know). */
export interface TaskAsk {
  id: string;
  kind: 'approval' | 'question' | 'other';
  summary: string;
}

/** A task's current step (Delegate.now). `tool`: on kind tool, the tool it runs ('' when not named). */
export interface TaskStep {
  kind: 'model' | 'tool' | 'gate' | 'idle';
  tool: string;
  since: string;
  /** The workflow that tool runs and the step it is on, when the agent says (its `workflow`). */
  run?: RunView;
}

/** `fileUnknown`: the agent's file_delivery_unknown row (a file the Bot shared whose delivery could not be confirmed). */
export type LogKind = 'user' | 'bot' | 'note' | 'report' | 'gone' | 'provider' | 'error' | 'stop' | 'compaction' | 'channel' | 'fileUnknown';

export interface LogRow {
  seq: number;
  kind: LogKind;
  /** Untrusted text. */
  text: string;
  at: string;
  /** For runtime rows: raw text kept for Advanced details. */
  raw: string | null;
  delegateTitle: string | null;
  /** The session the row is about, as the agent wrote it (a task's for its runtime rows); null or absent when it named none. */
  sessionId?: string | null;
  /** A user row's door and sender as the agent recorded them; null on rows without (a plain post, or written before it was recorded). */
  sender: { via: string; who: string } | null;
  /** The chat a user row was written in (its sender's `ref`): the chat app's connection and the app's own id of the chat. Absent from
   *  every other door, and on a row the agent wrote without it. */
  chat?: { channel: string; chat: string };
  /** A user row's own id, which the Bot's answer names in its messageIds. */
  messageId?: string;
  /** A spoken user row's voice (agent capability bot_log_voice); null (or absent) on every other row, and on a row the agent wrote without it. */
  voice?: LogVoice | null;
  /** The messages the turn this row ends answered (message_ids: on the Bot's reply and its turn's [error], [provider], [limit] rows); absent on every other row. */
  messageIds?: readonly string[];
  /** The typed code of a failed turn's [error] row (`error_code`, capability bot_row_error_code); absent on every other row and
   *  from an older agent. The page words a Claude Code code itself (logic.ts claudeFailOf) and keeps the agent's sentence under Advanced. */
  errorCode?: string;
  /** A chat app's failure row (kind `channel`) whose words the page knows: said in the page's words (channelLog). */
  say?: ChannelRowSay;
  /** A row of an exchange with another Bot (its `peer` mark, peers.logic.ts peerMarkOf); absent on every other row. */
  peer?: PeerMark;
  /** null means the answer named files but could not be read. */
  files?: readonly BotFileRef[] | null;
  /** The request a runtime row is about (`gate`, capability bot_row_facts); absent on every other row and from an older agent. */
  gate?: RowGate;
  /** On a Bot's reply: who can open its links, as the agent checked it (linkCheck.ts); `text` is then without those lines. */
  check?: readonly LinkAnswer[];
}

/** Where a spoken message came in (as the agent names the door); 'unknown' for a door this Hub does not name yet. */
export type VoiceOrigin = 'rest' | 'mcp' | 'ws' | 'realtime' | 'twilio' | 'unknown';
export const VOICE_ORIGINS: readonly VoiceOrigin[] = ['rest', 'mcp', 'ws', 'realtime', 'twilio', 'unknown'];

/** A spoken user row's voice field. `conn`/`utt` name the voice connection's utterance it was made from (a voice
 *  connection only): `conn` exactly as the agent wrote it, `utt` a safe integer; both null from any other door. */
export interface LogVoice {
  origin: VoiceOrigin;
  durationMs: number;
  lang: string | null;
  conn: string | null;
  utt: number | null;
}

export interface LogPage {
  rows: LogRow[];
  live: 'up_to_date' | 'no_stream' | 'reconnecting';
  hasOlder: boolean;
  archiveRows: number;
}

export type ChannelKind = 'telegram' | 'slack' | 'discord';

export type Right = 'chat' | 'control' | 'gates';
export const RIGHTS: readonly Right[] = ['chat', 'control', 'gates'];

/** One person paired with a chat app (the agent's principal). */
export interface Person {
  id: string;
  /** Their user id in the chat app. */
  platformUser: string;
  name: string;
  rights: readonly Right[];
  owner: boolean;
  lang: string;
}

/** One chat the Bot is in on a chat app. */
export interface ChatRow {
  id: string;
  platformChat: string;
  kind: 'dm' | 'group';
  title: string;
  state: string;
  /** What the chat itself sets, and what applies to it (see SettingsView). */
  view: SettingsView;
  /** What the Hub itself knows about a setting's effect here (a note code and the setting it is about). */
  notes?: readonly { code: string; field: string }[];
  /** A Telegram group only: whether the bot reads every message there (privacy off, or it is an admin of the group); absent when unknown. */
  canRead?: boolean;
  /** A group only: what the owner answered to whether a Bot that is, or was, in a Feed may answer here all the same. Absent: not
   *  answered, or the agent no longer counts the answer (another owner, another id of the group). */
  feedAnswer?: 'yes' | 'no';
  /** The group waits for that answer (chatStatus.withFeedAsks sets it; it is not the agent's). */
  asksFeed?: true;
  /** A Feed keeps the Bot out of this group: its owner said no, or nothing yet (chatStatus.withFeedAsks sets it too). */
  feedOut?: true;
  /** The person (principal id) whose direct message or group request this chat is, as the agent recorded it; absent when it names none. */
  requestedBy?: string;
}

export interface Channel {
  id: string;
  kind: ChannelKind;
  label: string;
  /** The name as the agent has it, where `label` stands in for a blank one (withNames): what a rename starts from. */
  given?: string;
  enabled: boolean;
  /** The agent's connection state, one word each (degraded: reconnecting, rate limited or a local fault;
   *  standby: another channel runs this bot account; conflict: another poller or a webhook holds the account). An unknown word reads 'stopped'. */
  state: 'running' | 'starting' | 'paused' | 'auth_failed' | 'needs_owner' | 'degraded' | 'standby' | 'conflict' | 'realm_unserved' | 'stopping' | 'stopped';
  needsOwner: boolean;
  people: number;
  chats: number;
  /** The chat id updates go to, when one is set. */
  homeChat: string | null;
  /** Why the app is in its state, when the agent says (webhook_set: the agent's conflict state, which reads here as stopped). */
  reason: string;
  principals: readonly Person[];
  chatRows: readonly ChatRow[];
  /** What the app itself sets, and what applies to it. */
  view: SettingsView;
  /** Notes the agent attaches to a setting ({code, field}); shown beside it when there are words. */
  notes: readonly { code: string; field: string }[];
  /** Who the Bot is on the chat app, as the agent last read it (absent until it has): its @username (Telegram, Discord), the Discord invite link. */
  identity?: { name: string; username: string; inviteUrl: string; /** Slack only: the workspace's name. */ team?: string };
  /** The home chat in force, as the agent computes it at each read (homeOf): the one `home_chat` names, or the owner's direct
   *  message while nobody chose one (`owner_dm`). Absent when there is none, and on an agent that does not say. */
  home?: ChannelHome;
  /** The read named a home this page could not trust (malformed, or contradicting the rest of the read): no home is claimed,
   *  not even the one the setting names. */
  homeUnclear?: true;
  /** The app's last error, code and time only (its message is the agent's English, never shown). Absent when none. */
  lastError?: { code: string; at: string };
  /** Set by chatStatus.withFeedAsks. `asks`: because of a Feed each group needs the owner's own yes. `shut`: BotView.shut. */
  feed?: 'asks' | 'shut';
}

/** Where the app's updates go (wake replies, push_events, mirror_other_doors): its chat id here and in the app, its kind, and
 *  why it is the home (`home_chat`: the setting names it; `owner_dm`: the automatic home, the only person's direct message). */
export interface ChannelHome {
  chatId: string;
  platformChat: string;
  kind: 'dm' | 'group';
  source: 'home_chat' | 'owner_dm';
}

/** The note the agent attaches while updates that need a home chat are on and there is none: they are not sent. */
export const HOME_MISSING_NOTE = 'home_chat_missing';
/** The last_error code of an update the app dropped because it had no home chat. */
export const NO_HOME_ERROR = 'no_home_chat';
/** The last_error code of a result the app did not send. It has several reasons; the Bot's messages say which. */
export const RESULT_LOST_ERROR = 'result_not_sent';

/** What a person's add or edit sends: only the fields that are set go on the wire. */
export interface PersonInput {
  platformUser?: string;
  name?: string;
  /** A language code; null puts the person back on the chat app's own language. */
  lang?: string | null;
  rights?: readonly Right[];
  owner?: boolean;
}

/** An invite code's rights; the code itself is shown once and never kept. */
export interface InviteInput {
  rights: readonly Right[];
  owner: boolean;
  makeHome: boolean;
}

/** No home chat is set, and the agent names no automatic one: the owner code then asks to make the owner's direct message the
 *  home (make_home). A set home, even one that is gone, is never moved (the agent also fills home_chat at redemption only
 *  while it is still unset). Not the same as no home in force (homeInForce). */
export const homeFree = (c: Pick<Channel, 'homeChat' | 'home'>): boolean => c.homeChat === null && c.home === undefined;

/** The home chat in force, as far as the read tells: the agent's `home` (automatic for `owner_dm`); none while the agent says
 *  there is none (home_chat_missing) or named one this page could not trust; else, on an agent that does not say, the chat
 *  the setting names while the app still has it. null: no home in force. */
export function homeInForce(c: Pick<Channel, 'home' | 'homeUnclear' | 'homeChat' | 'notes' | 'chatRows'>): { chatId: string; auto: boolean } | null {
  if (c.home) return { chatId: c.home.chatId, auto: c.home.source === 'owner_dm' };
  if (c.homeUnclear || c.notes.some((n) => n.code === HOME_MISSING_NOTE)) return null;
  const id = c.homeChat;
  return id !== null && c.chatRows.some((x) => x.id === id) ? { chatId: id, auto: false } : null;
}

/** Every chat app change: which app, which action, and the action's own fields (ids and wanted states; secrets only in the token fields). */
export interface ChannelVars {
  channelId: string;
  /** The Bot's uid, set by the hook: with the chat app it names the holder of an issued code. */
  uid?: string;
  /** An issue's request number, taken when the button was pressed (`beginIssue`), so a send admitted late still names its own press. */
  ticket?: number;
  action: string;
  label?: string;
  token?: string;
  appToken?: string;
  kind?: ChannelKind;
  /** The person (or chat) the action is about, by its id. */
  target?: string;
  person?: PersonInput;
  invite?: InviteInput;
  /** Approving a group: the person was told everyone in it can read the Bot's replies there. */
  acknowledgeGroup?: boolean;
  /** chatFeed, and chatApprove for a Bot with a Feed: whether it may answer in this group. A yes only after the question that says
   *  what others could read there. */
  feedAnswer?: 'yes' | 'no';
  /** The owner code: make the owner's direct message the home chat when they use it (set only while no home is in force, homeFree). */
  makeHome?: boolean;
  /** Create only, Telegram: remove the bot's webhook if it has one. */
  deleteWebhook?: boolean;
  /** settings and chatSettings: {name: value, or null to use the default}. Names and typed values only; never a secret. */
  settings?: Readonly<Record<string, unknown>>;
}

/** How to get a chat app's credentials, as the agent words it; Slack also carries the app manifest. */
export interface ChannelSetup {
  kind: ChannelKind;
  steps: readonly string[];
  needs: readonly string[];
  /** This agent can connect this chat app now. */
  available: boolean;
  manifest: string;
}

export interface ChannelChange {
  channel?: Channel;
  /** A pairing or owner code was issued: it is in the code holder (codes.ts), never carried in the change's answer, which the page keeps. */
  issued?: boolean;
  /** Only the fake API sets this: a fixed demo code, because it has no agent to issue one. */
  demo?: { code: string; expiresAt: number };
  /** A restart whose pause went in and whose resume was refused: the app is known to be paused. */
  restart?: 'paused';
}

export interface ChannelSettings {
  /** The read carried the pause state (false for a malformed answer: then `paused` proves nothing). */
  ok: boolean;
  paused: boolean;
  maxChannels: number;
  rateBotPerDay: number;
  /** What the Bot itself sets, and what applies (every chat app inherits it unless it sets its own). */
  view: SettingsView;
}

export interface ModelRow {
  spec: string;
  label: string;
  provider: string;
  providerLabel: string;
  source: 'provider' | 'fusion';
  ready: 'ready' | 'needs_key' | 'unknown';
  /** True for the model this computer uses when nothing is chosen. */
  computerDefault: boolean;
  /** The catalogue marks it as taking a thinking level: Routing offers Thinking for it. */
  reasoning?: boolean;
  /** The thinking levels it takes, lowest first, as the catalogue lists them (none: it takes no level); absent: the list does not say. */
  efforts?: readonly agent.Effort[];
  /** Whether it can be shown pictures, as the catalogue says; absent: the list does not say. */
  pictures?: boolean;
  /** Listed only because some field holds it (not ready, or unread): only the field that holds it offers it. */
  heldOnly?: boolean;
}

export interface NewBotResult {
  /** `runsignored`: the Bot is made, but the agent's answer does not hold the Claude Code choice sent (an agent that ignores the field). */
  state: 'done' | 'botunknown' | 'linkmaybe' | 'nolink' | 'keylost' | 'nokey' | 'keylocked' | 'keyunknown' | 'nametaken' | 'exists' | 'stale' | 'runsignored';
  botKey: string | null;
  /** The Bot's name as the agent saved it (the one sent, where the answer names none). */
  name: string;
  link: BotLink | null;
  /** Shown once through SecretField, then dropped. */
  secret: string | null;
  /** What the first key can do, as the answer says it. */
  keyAccess?: KeyAccess;
  /** The agent saved the Bot and said its conversation cannot start yet (its advisory): never dropped; the page shows what is
   *  missing, in its own words, with the way to it. */
  advice?: true;
  /** An older agent did not take the Bot's model for its helpers (helpersOnBot): they may run on another one. */
  helpersUnset?: true;
}

export interface MintResult {
  key: LinkKey;
  /** Shown once. */
  secret: string;
  curl: string;
}

// ── routes (the page's whole network surface) ────────────────────────────────────────

const L50 = ['page', 'limit'] as const;
const EXP = ['expect_uid'] as const;
const EXPR = ['expect_uid', 'expect_revision'] as const;
const CH = '/bots/:id/channels/:cid';
// What the agent says when a chat app's token, or its second use, is refused: its own fixed codes and reason words, never the token.
const CREDS_REFUSED = {
  codes: ['channel_credentials_invalid', 'channel_conflict', 'channel_identity_in_use', 'channel_identity_changed', 'channel_exists', 'channels_exhausted'],
  reasonOn: {
    channel_credentials_invalid: ['unauthorized', 'unreachable', 'missing_scope', 'app_unverified', 'mismatched_app', 'missing_access', 'binding_changed'],
    channel_conflict: ['webhook_set', 'bot_paused'],
  },
} as const;

/** The one refusal code a key mint keeps (a secret route passes only declared codes): the 2FA lockout. */
const MINT_CODES = [MINT_LOCKED] as const;
/** A NEW key's mint also keeps the API's name refusal (409: this link already has a live key of that name, whatever its case), so the
 *  key form can say it; a rotation sends no name. Codes only: the answer is scrubbed as before and the mint is never sent again. */
const KEY_CREATE_CODES = [MINT_LOCKED, 'BOT_KEY_NAME_TAKEN'] as const;

export const ROUTES = {
  // agent: reads
  models: providers.providerRoutes.models,
  agents: defineRoute({ method: 'GET', path: '/agents', scope: 'agent', realm: 'bot' }),
  // Claude Code on the Bot's computer: whether it runs, and the models its routes accept (core's route and agent.claudeSetOf).
  acp: agent.agentRoutes.acp,
  // The Feeds of the Bot's realm on its computer (inFeed.ts): read only, the Feed's own page changes them.
  feeds: defineRoute({ method: 'GET', path: '/feeds', scope: 'agent', realm: 'bot' }),
  audioModels: defineRoute({ method: 'GET', path: '/audio/models', scope: 'agent', realm: 'bot', query: ['capability'] }),
  audioVoices: defineRoute({ method: 'GET', path: '/audio/voices', scope: 'agent', realm: 'bot', query: ['model'] }),
  list: botsListRoute,
  resume: defineRoute({ method: 'POST', path: '/bots/resume', scope: 'agent', realm: 'list' }),
  get: botGetRoute, // core's: the Board reads one Bot's waiting state with it too
  // The chat was on the screen: clears the Bot's unseen report up to that row, on every device. Asked only while a row carries one
  // (an agent without the field has no such route).
  seen: defineRoute<unknown, { seq: number }>({ method: 'POST', path: '/bots/:id/seen', scope: 'agent', realm: 'bot', query: EXP, body: ['seq'], codes: ['bot_changed'] }),
  files: defineRoute({ method: 'GET', path: '/bots/:id/files', scope: 'agent', realm: 'bot', query: ['limit'] }),
  file: defineRoute({ method: 'GET', path: '/bots/:id/files/:file', scope: 'agent', realm: 'bot' }),
  fileContent: defineRoute({ method: 'GET', path: '/bots/:id/files/:file/content', scope: 'agent', realm: 'bot', query: ['variant'], maxBytes: FILE_MAX }),
  /** One file for the Bot, before anything names it (uploadBotFile). The same key and bytes give the same file again. */
  fileUpload: defineRoute({ method: 'POST', path: '/bots/:id/files', scope: 'agent', realm: 'bot', query: ['name'], rawBody: true, idem: true, maxBytes: FILE_MAX, timeoutMs: 120_000 }),
  // keepDetails: a 503 may have applied only with details.reason outcome_unknown (useFileDelete).
  fileDelete: defineRoute({ method: 'DELETE', path: '/bots/:id/files/:file', scope: 'agent', realm: 'bot', query: EXP, keepDetails: true }),
  log: defineRoute({ method: 'GET', path: '/bots/:id/log', scope: 'agent', realm: 'bot', query: ['tail', 'before', 'since', 'limit'] }),
  // The log's SSE stream (state, row, lagged, archived, end): it only wakes log and view reads (logstream.ts). A state frame
  // is the whole Bot view, a row frame one row (a message is at most 64 KiB).
  logStream: defineRoute({ method: 'GET', path: '/bots/:id/stream', scope: 'agent', realm: 'bot', query: ['since'], stream: { id: 1 << 20, noId: 1 << 20 }, maxBytes: 64 << 20, timeoutMs: 20000 }),
  archive: defineRoute({ method: 'GET', path: '/bots/:id/archive', scope: 'agent', realm: 'bot', query: ['before', 'limit'] }),
  delegates: defineRoute({ method: 'GET', path: '/bots/:id/delegates', scope: 'agent', realm: 'bot', query: ['state', ...L50] }),
  voiceCheck: defineRoute({ method: 'GET', path: '/bots/:id/voice/check', scope: 'agent', realm: 'bot' }),
  // The agent process's health: its `started` and `pid` mark one agent runtime (the bots tile, agentMark).
  // Core's own route: it also shows whether a computer's login opens its agent.
  health: loginCheckRoutes().agent,
  // agent: changes
  create: defineRoute({
    method: 'POST',
    path: '/bots',
    scope: 'agent',
    realm: 'bot',
    body: ['id', 'name', 'role', 'instructions', 'model', 'guardrails', 'allowed_computers', 'allowed_agents', 'yolo', 'guardrail_check', 'backend', 'delegated_model', 'delegated_agent', 'worker_backend', 'allowed_worker_backends', 'worker_delegated_agent', 'worker_delegated_model', 'worker_model', 'worker_thinking', 'worker_delegated_effort', 'effort'],
  }),
  patch: defineRoute({
    method: 'PATCH',
    path: '/bots/:id',
    scope: 'agent',
    realm: 'bot',
    query: EXPR,
    body: ['name', 'role', 'instructions', 'model', 'allowed_computers', 'allowed_agents', 'yolo', 'guardrail_check', 'async', 'wait_seconds', 'mcp_hints', 'routing', 'realtime_max_items', 'speech', 'worker_backend', 'allowed_worker_backends', 'worker_delegated_agent', 'worker_delegated_model', 'worker_model', 'worker_thinking', 'worker_delegated_effort', 'parallel_helpers', 'max_parallel_helpers', 'backend', 'delegated_model', 'delegated_agent', 'effort', 'files', 'day_limit_usd'],
  }),
  remove: defineRoute({ method: 'DELETE', path: '/bots/:id', scope: 'agent', realm: 'bot', query: EXP }),
  guardrails: defineRoute({ method: 'PUT', path: '/bots/:id/guardrails', scope: 'agent', realm: 'bot', query: EXPR, body: ['guardrails'] }),
  continueSpend: defineRoute({ method: 'POST', path: '/bots/:id/spend/continue', scope: 'agent', realm: 'bot', query: EXP, body: ['allowed_usd', 'resets_at'] }),
  reset: defineRoute({ method: 'POST', path: '/bots/:id/reset', scope: 'agent', realm: 'bot', query: EXP }),
  forget: defineRoute({ method: 'POST', path: '/bots/:id/forget', scope: 'agent', realm: 'bot', query: EXP }),
  purge: defineRoute({ method: 'POST', path: '/bots/:id/purge', scope: 'agent', realm: 'bot', query: EXP }),
  stopDelegate: defineRoute({ method: 'POST', path: '/bots/:id/delegates/:sid/stop', scope: 'agent', realm: 'bot', body: ['close'], idem: true }),
  // keepDetails: a refused file names the Files setting that lifts it (details.switch) and a size limit (details.max_bytes).
  // refuses: 507 bot_files_full is answered before the message is queued, and the agent removes the inline files it stored
  // for that message first; the agent's own 503 (service_unavailable, with or without details.reason outcome_unknown)
  // means the message was not queued (outcome_unknown there is about an inline file, not the message). Both are definite
  // refusals that keep the draft; a lost answer or another 5xx still reads as may-have-gone-through.
  sendMessage: defineRoute({ method: 'POST', path: '/bots/:id/messages', scope: 'agent', realm: 'bot', body: ['text', 'attachments'], idem: true, keepDetails: true, refuses: ['bot_files_full', 'service_unavailable'] }),
  gate: defineRoute({ method: 'POST', path: '/bots/:id/gate', scope: 'agent', realm: 'bot', body: ['gate_id', 'generation', 'request_id', 'confirm', 'answer'] }),
  cancel: defineRoute({ method: 'POST', path: '/bots/:id/cancel', scope: 'agent', realm: 'bot', body: ['turn_id'] }),
  // agent: chat apps
  chanList: defineRoute({ method: 'GET', path: '/bots/:id/channels', scope: 'agent', realm: 'bot', query: L50 }),
  chanSetup: defineRoute({ method: 'GET', path: '/bots/:id/channels/setup', scope: 'agent', realm: 'bot', query: ['kind', 'name'] }),
  chanCreate: defineRoute({
    method: 'POST',
    path: '/bots/:id/channels',
    scope: 'agent',
    realm: 'bot',
    body: ['kind', 'label', 'token', 'app_token', 'delete_webhook', 'enrolment', 'settings'],
    idem: true,
    secret: ['token', 'app_token'],
    ...CREDS_REFUSED,
  }),
  chanGet: defineRoute({ method: 'GET', path: CH, scope: 'agent', realm: 'bot' }),
  chanPatch: defineRoute({ method: 'PATCH', path: CH, scope: 'agent', realm: 'bot', body: ['label', 'enabled', 'home_chat', 'delete_webhook', 'settings', 'unset'] }),
  chanCreds: defineRoute({ method: 'PUT', path: `${CH}/credentials`, scope: 'agent', realm: 'bot', body: ['token', 'app_token'], secret: ['token', 'app_token'], ...CREDS_REFUSED }),
  chanDelete: defineRoute({ method: 'DELETE', path: CH, scope: 'agent', realm: 'bot' }),
  pairCreate: defineRoute({ method: 'POST', path: `${CH}/pairing`, scope: 'agent', realm: 'bot', body: ['rights', 'owner', 'make_home'], secret: true }),
  pairCancel: defineRoute({ method: 'DELETE', path: `${CH}/pairing`, scope: 'agent', realm: 'bot' }),
  personAdd: defineRoute({ method: 'POST', path: `${CH}/principals`, scope: 'agent', realm: 'bot', body: ['platform_user', 'name', 'rights', 'owner'] }),
  personPatch: defineRoute({ method: 'PATCH', path: `${CH}/principals/:pid`, scope: 'agent', realm: 'bot', body: ['rights', 'name', 'lang', 'owner'] }),
  personDelete: defineRoute({ method: 'DELETE', path: `${CH}/principals/:pid`, scope: 'agent', realm: 'bot' }),
  chatPatch: defineRoute({ method: 'PATCH', path: `${CH}/chats/:chat`, scope: 'agent', realm: 'bot', body: ['state', 'acknowledge_group_readers', 'feed_answer', 'settings', 'unset'] }),
  chatDelete: defineRoute({ method: 'DELETE', path: `${CH}/chats/:chat`, scope: 'agent', realm: 'bot' }),
  chanSettings: defineRoute({ method: 'GET', path: '/bots/:id/channel-settings', scope: 'agent', realm: 'bot' }),
  chanSettingsPatch: defineRoute({
    method: 'PATCH',
    path: '/bots/:id/channel-settings',
    scope: 'agent',
    realm: 'bot',
    body: ['channels_paused', 'lang', 'max_channels', 'rate_bot_per_day', 'shared_identity', 'unset'],
  }),
  // Hoody API: the caller's address as Hoody sees it ("Add my IP"), and Bot URLs (links and keys)
  myIp: myIpRoute,
  // A computer's project, for its owner (Delete Bot: the API lists a computer's Bot URLs to its project's owner alone).
  project: projectReadRoute,
  urlList: defineRoute({ method: 'GET', path: '/bot-urls', scope: 'realm', query: ['project_id', 'computer_id', 'limit', 'cursor'] }),
  urlGet: defineRoute({ method: 'GET', path: '/bot-urls/:id', scope: 'realm' }),
  urlSuggest: defineRoute({ method: 'GET', path: '/bot-urls/suggest-label', scope: 'realm' }),
  urlCreate: defineRoute({ method: 'POST', path: '/bot-urls', scope: 'realm', body: ['computer_id', 'bot', 'label', 'cors'] }),
  urlPatch: defineRoute({ method: 'PATCH', path: '/bot-urls/:id', scope: 'realm', body: ['cors', 'enabled', 'visitors_enabled', 'limits'] }),
  urlRepoint: defineRoute({ method: 'POST', path: '/bot-urls/:id/repoint', scope: 'realm', body: ['computer_id', 'bot'] }),
  urlDelete: defineRoute({ method: 'DELETE', path: '/bot-urls/:id', scope: 'realm' }),
  urlPanic: defineRoute({ method: 'POST', path: '/bot-urls/:id/panic', scope: 'realm' }),
  keyCreate: defineRoute({ method: 'POST', path: '/bot-urls/:id/keys', scope: 'realm', body: ['name', 'access', 'files', 'ipv4_allow', 'expires_at', 'notes', 'holder_note'], secret: true, codes: KEY_CREATE_CODES }),
  keyPatch: defineRoute({ method: 'PATCH', path: '/bot-urls/:id/keys/:keyId', scope: 'realm', body: ['name', 'access', 'access_chosen', 'files', 'enabled', 'ipv4_allow', 'expires_at', 'notes', 'holder_note'] }),
  keyRotate: defineRoute({ method: 'POST', path: '/bot-urls/:id/keys/:keyId/rotate', scope: 'realm', secret: true, codes: MINT_CODES }),
  keyDelete: defineRoute({ method: 'DELETE', path: '/bot-urls/:id/keys/:keyId', scope: 'realm' }),
  keyRevokeAll: defineRoute({ method: 'POST', path: '/bot-urls/:id/keys/revoke-all', scope: 'realm' }),
} as const;

// ── live shapes (the real API answers → the page's types) ───────────────────────────────

type Raw = Record<string, unknown> | undefined;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const strs = (v: unknown): string[] => arr(v).filter((x): x is string => typeof x === 'string');
const items = (raw: unknown): Raw[] => arr(obj(raw)?.items).map(obj);
const dataOf = (raw: unknown): Raw => obj(obj(raw)?.data);

export { specLabel };
/** The model words of a Bot row or view before the agents read: its own model's name, else the Bots default words (never blank). */
const heldLabel = (model: string): string => (model ? specLabel(model) : LABEL_WORDS.unresolved);

/** The model that answers in a Bot on a person's own plan, by the spec every list names it with (core plan.specOfLead), or null
 *  for a Bot on an ordinary model. The Bot's own `model` beside it only writes titles: it is never the Bot's model. */
const planSpecOf = (lead: Lead | undefined): string | null =>
  lead?.backend === 'acp' ? plan.specOfLead({ backend: 'acp', model: lead.delegatedModel, ...(lead.delegatedAgent ? { agent: lead.delegatedAgent } : {}) }, '') : null;

/** A listed model's label: the name the agent gave it, by the public-name rule, else the spec's. */
export const modelRowLabel = (m: Raw, spec: string): string => providers.publicName(str(m?.name) || str(m?.label), spec) || specLabel(spec);

export function computerOf(c: Raw): Computer {
  const sv = obj(c?.server);
  const st = computerDisplayState(c?.status);
  return {
    id: str(c?.id),
    name: str(c?.name),
    server: routingNode(c),
    placement: computerPresentation(c),
    flag: countryFlag(sv?.country),
    ...(str(sv?.city) ? { city: listingRules.cityHere(sv?.city, sv?.country) } : {}),
    ...(Array.isArray(c?.realm_ids) ? { realmIds: strs(c?.realm_ids) } : {}),
    ...(typeof c?.color === 'string' ? { color: c.color } : {}),
    state: st === 'paused' ? 'stopped' : st === 'running' || st === 'starting' || st === 'stopped' ? st : 'attention',
    shown: computerShownState(c),
    listState: 'ok',
    suspended: 0,
    hasMore: false,
  };
}

const gateOf = (b: Raw): Gate | null => {
  const g = obj(b?.pending_gate);
  if (!g || !botWaiting(b)) return null;
  const type = g.type === 'question' ? 'question' : 'confirm';
  const text = type === 'confirm' ? lineText(g) : undefined;
  const begins = type === 'confirm' ? lineBegins(g) : undefined;
  return { id: str(g.gate_id), generation: num(g.generation), type, summary: str(g.summary), tool: null, advanced: null, ...(str(g.session_id) ? { session: str(g.session_id) } : {}), ...(lineCut(g) ? { cut: true as const } : {}), ...(text ? { text } : {}), ...(begins ? { begins } : {}), ...(type === 'confirm' && g.message_waiting === true ? { messageWaits: b?.queued === 1 ? 'one' as const : 'more' as const } : {}) };
};

/** The Bot's own-action count and limit, when the read carries a limit. */
const autonomyOf = (b: Raw): { used: number; max: number } | undefined => {
  const a = obj(b?.autonomy);
  return a !== undefined && num(a.max) > 0 ? { used: num(a.used), max: num(a.max) } : undefined;
};

function statusOf(b: Raw): BotStatus {
  if (gateOf(b)) return 'waiting';
  if (botAtLimit(b)) return 'paused';
  if (b?.turn_running === true) return 'working';
  return num(b?.queued) > 0 ? 'queued' : 'idle';
}

/** Every chat app a Bot's agent can connect, in the one order the Hub shows them (the tab's marks, the Chat apps page and its
 *  add flow, a Bot's row). */
export const CHANNEL_KINDS: readonly ChannelKind[] = ['telegram', 'slack', 'discord'];

/** The channel summaries of the apps that can ask anything: a paused app asks nothing (the person paused it, or the Bot has
 * its chat apps paused, which the agent reports as each app paused). */
const askingApps = (b: Raw): unknown[] => arr(b?.channels).filter((c) => obj(c)?.state !== 'paused');

/** How many groups wait for the owner's answer, from the channel summaries a Bot read carries: `waiting_chats` counts those a Feed keeps
 *  waiting too, and not those already answered. An agent without it counts the groups that ask to be let in. */
export function chatsWaitingOf(b: Raw): number {
  return askingApps(b).reduce<number>((n, c) => {
    const v = obj(c)?.waiting_chats ?? obj(c)?.requested_chats;
    return n + (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  }, 0);
}

/** A chat app of the Bot reports Telegram privacy on (the summary's notes, as the app's own settings carry them). */
export function privacyOnOf(b: Raw): boolean {
  return askingApps(b).some((c) => arr(obj(c)?.notes).some((n) => obj(n)?.code === 'telegram_privacy_on'));
}

/** The kinds of chat app in a Bot's `channels`, once each, in a fixed order. */
export function chatAppsOf(b: Raw): ChannelKind[] {
  const kinds = new Set(arr(b?.channels).map((c) => str(obj(c)?.kind)));
  return CHANNEL_KINDS.filter((k) => kinds.has(k));
}

/** A Bot's `last_activity`: its time, null for a Bot nobody wrote to yet, undefined when the agent leaves it out (not known). */
function lastActivityOf(b: Raw): string | null | undefined {
  const v = b?.last_activity;
  return v === null ? null : str(v) || undefined;
}

export function rowOf(b: Raw, computerId: string, reports = false): BotRow {
  const id = str(b?.id);
  const realm = str(b?.realm);
  const model = str(b?.model);
  const onPlan = planSpecOf(leadOf(b));
  const own = statusOf(b);
  const locked = b?.owned_elsewhere === true;
  const tasksWaiting = botTasksWaiting(b);
  const messageWaits = locked ? undefined : gateOf(b)?.messageWaits;
  const report = reports && !locked && str(b?.uid).trim() ? botReportOf(b) : undefined;
  const wrote = !locked && str(b?.uid).trim() ? botMessageOf(b) : undefined;
  // A task that waits on the person makes its Bot wait, as the Bot's own request does.
  const forTasks = !locked && own !== 'waiting' && (tasksWaiting ?? 0) > 0;
  return {
    key: botKey(computerId, realm, id),
    id,
    uid: str(b?.uid),
    name: str(b?.name) || id,
    role: str(b?.role),
    realm,
    realmName: realm,
    computerId,
    status: forTasks ? 'waiting' : own,
    ...(report ? { report } : {}),
    ...(wrote ? { wrote } : {}),
    ...(forTasks ? { ownStatus: own } : {}),
    ...(messageWaits ? { messageWaits } : {}),
    queued: num(b?.queued),
    ...(holdsForToday(spendTodayOf(b?.spend_today)) ? { dayHeld: true as const } : {}),
    model,
    modelLabel: onPlan ? plan.planModelName(onPlan) : heldLabel(model),
    ...(onPlan ? { modelSpec: onPlan } : {}),
    lastActivityAt: lastActivityOf(b),
    link: 'none',
    chatApps: chatAppsOf(b),
    chatsWaiting: chatsWaitingOf(b),
    privacyOn: privacyOnOf(b),
    locked,
    ...(tasksBusyOf(b) !== undefined ? { tasksBusy: tasksBusyOf(b) } : {}),
    ...(tasksWaiting !== undefined ? { tasksWaiting } : {}),
  };
}

function speechConfigOf(sp: Raw): SpeechConfig | null {
  if (!sp) return null;
  return {
    raw: { ...sp },
    sttModel: str(sp.stt_model),
    ttsModel: str(sp.tts_model),
    voice: str(sp.voice),
    language: str(sp.language),
    speed: typeof sp.speed === 'number' && Number.isFinite(sp.speed) ? sp.speed : null,
    speakWakes: sp.speak_wakes === true,
    speakGates: sp.speak_gates !== false,
  };
}

const audioModelsOf = (raw: unknown): AudioModel[] =>
  items(raw)
    .map((m) => ({ id: str(m?.id), capabilities: strs(m?.capabilities), languages: strs(m?.languages), available: m?.available !== false, reason: str(m?.unavailable_reason) }))
    .filter((m) => m.id !== '');

function stageOf(raw: unknown, op: 'stt' | 'tts'): VoiceStage | null {
  const x = obj(raw);
  if (!x) return null;
  const max = x.max_input_chars;
  return {
    ok: x.ok === true,
    model: str(x.model),
    voice: str(x.voice),
    code: str(x.code),
    reason: str(x.reason),
    message: str(x.message),
    retryable: typeof x.retryable === 'boolean' ? x.retryable : null,
    // Only a working speaking stage carries it (bot_voice_check_limits); anything else is unknown, never a limit.
    maxInputChars: op === 'tts' && x.ok === true && typeof max === 'number' && Number.isSafeInteger(max) && max > 0 ? max : null,
  };
}

/** A voice/check answer; one without `ready` is no answer (it throws, so the read fails). */
export function voiceCheckOf(raw: unknown): VoiceCheck {
  const x = obj(raw);
  if (!x || typeof x.ready !== 'boolean') throw new Error('no answer');
  return { ready: x.ready, stt: stageOf(x.stt, 'stt'), tts: stageOf(x.tts, 'tts') };
}

/** A user row's `voice` (as the agent stores it). The origin and duration must be there; `utt` only with a `conn`. */
export function logVoiceOf(raw: unknown): LogVoice | null {
  const v = obj(raw);
  if (!v || typeof v.origin !== 'string' || typeof v.duration_ms !== 'number' || !Number.isFinite(v.duration_ms) || v.duration_ms < 0) return null;
  const origin = (VOICE_ORIGINS as readonly string[]).includes(v.origin) && v.origin !== 'unknown' ? (v.origin as VoiceOrigin) : 'unknown';
  const conn = typeof v.conn === 'string' && v.conn !== '' ? v.conn : null;
  const utt = conn !== null && typeof v.utt === 'number' && Number.isSafeInteger(v.utt) && v.utt > 0 ? v.utt : null;
  return { origin, durationMs: v.duration_ms, lang: typeof v.lang === 'string' && v.lang !== '' ? v.lang : null, conn, utt };
}

// speech_usage's day (a UTC date) and resets_at (RFC 3339) as the agent writes them; anything else is no read.
const USAGE_DAY = /^\d{4}-\d{2}-\d{2}$/;
const USAGE_RESETS = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
/** A YYYY-MM-DD that names a real calendar day (Date would roll 2026-02-30 over to March). */
const calendarDay = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

/** The Bot read's speech_usage (as the agent sends it): every required field present and a finite, non-negative number,
 *  else null. A partial read is no read: it never shows as zeros. A value that throws when read (a getter, a revoked proxy)
 *  is no read either, so a source other than parsed JSON cannot break the Bot view. */
export function speechUsageOf(raw: unknown): SpeechUsage | null {
  try {
    return readSpeechUsage(raw);
  } catch {
    return null;
  }
}

function readSpeechUsage(raw: unknown): SpeechUsage | null {
  const u = obj(raw);
  if (!u) return null;
  const n = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  const pair = (v: unknown): { ttsChars: number; sttSeconds: number } | null => {
    const o = obj(v), tts = n(o?.tts_chars), stt = n(o?.stt_seconds);
    return tts === null || stt === null ? null : { ttsChars: tts, sttSeconds: stt };
  };
  const day = u.day, resets = u.resets_at;
  const used = pair(u), limits = pair(u.limits), realmUsed = pair(u.realm_used), realmLimits = pair(u.realm_limits);
  const src = obj(obj(u.limits)?.source);
  const srcOf = (v: unknown): 'bot' | 'default' | null => (v === 'bot' || v === 'default' ? v : null);
  const ttsSrc = srcOf(src?.tts_chars), sttSrc = srcOf(src?.stt_seconds);
  if (typeof day !== 'string' || !USAGE_DAY.test(day) || !calendarDay(day) || typeof resets !== 'string') return null;
  const resetsDay = USAGE_RESETS.exec(resets)?.[1];
  if (resetsDay === undefined || !calendarDay(resetsDay) || !Number.isFinite(Date.parse(resets))) return null;
  if (!used || !limits || !realmUsed || !realmLimits) return null;
  return {
    day,
    resetsAt: resets,
    used,
    limits: { ...limits, source: { ttsChars: ttsSrc, sttSeconds: sttSrc } },
    realmUsed,
    realmLimits,
  };
}

/** The agent's /version names for voice → the Hub's flags. */
const VOICE_CAP_NAMES = {
  check: 'bot_voice_check',
  logVoice: 'bot_log_voice',
  refuseFrame: 'bot_voice_refuse_frame',
  playLead: 'bot_voice_play_lead',
  textKey: 'bot_voice_text_key',
  stopSpeech: 'bot_voice_stop_speech',
  speechUsage: 'bot_speech_usage',
  checkLimits: 'bot_voice_check_limits',
} as const;

/** What a Bot's agent can do for voice. undefined = not known (the /version read has not answered, or failed): never
 *  read as false. A listed capability is true only when supported and available (the ask capOn rule). */
export type VoiceCaps = { readonly [K in keyof typeof VOICE_CAP_NAMES]: boolean | undefined };
export const VOICE_CAPS_UNKNOWN: VoiceCaps = Object.freeze({ check: undefined, logVoice: undefined, refuseFrame: undefined, playLead: undefined, textKey: undefined, stopSpeech: undefined, speechUsage: undefined, checkLimits: undefined });

/**
 * A GET /acp/agents answer as the Bots page reads Claude Code on a computer (Runs on, Helpers): an envelope that is not the
 * agent's success shape (core acpRows: status ok, one `report.agents` list of named rows) is unknown, never "not installed" nor
 * "installed"; a claude row the agent marks `installed: false` (and not ready) is absent, not "on the computer but not set up". A
 * Claude Code too old for a Bot is not ready here (core claudeForBot).
 */
export function claudeHereOf(raw: unknown): agent.ClaudeSet {
  const set = agent.claudeForBot(agent.claudeSetOf({ ok: true, body: raw }));
  const rows = agent.acpRows(raw);
  // The models the agent's routes take (its `claude_code`) stay offered; only what the rows say about Claude Code is not known.
  if (!rows) return { ...set, state: 'unknown' };
  const row = rows.find((r) => r.name === 'claude');
  return row && row.installed === false && set.state !== 'ready' ? { ...set, state: 'absent' } : set;
}

/** Claude Code's set on a computer with Antigravity's beside it (core agent.agyHereOf), from the same GET /acp/agents answer:
 *  Runs on and Helpers offer Antigravity's models from it. An answer whose agent lists Antigravity carries it, installed or not
 *  (state absent: the choice is offered with what it needs, since helpers may run on another computer); an agent that does not
 *  list it, or an answer that cannot be read, offers nothing new. `signedOut`: its row says it is installed and signed out
 *  (`logged_in: logged_out`). Such a row can still read startable (a launch may be tried), so `ready` alone never means
 *  signed in: Helpers say it needs a sign-in. */
export type HereAgy = agent.AgySet & { signedOut: boolean };
/** `from`: when its read was sent (epoch ms): of a sign-in that was done after that it may not know. */
export type DelegatedHere = agent.ClaudeSet & { agy?: HereAgy; from?: number };
const readFrom = (data: unknown, at: number): DelegatedHere => ({ ...(data as DelegatedHere), from: at });
export function withAgy(raw: unknown): DelegatedHere {
  const agy = agent.agyHereOf(raw);
  const rows = agent.acpRows(raw)?.filter((r) => r.name === agent.AGY) ?? [];
  const listed = rows.length > 0;
  const signedOut = rows.length === 1 && rows[0]!.installed === true && rows[0]!.logged_in === 'logged_out';
  return agy.state === 'ready' || agy.state === 'setup' || (agy.state === 'absent' && listed) ? { ...claudeHereOf(raw), agy: { ...agy, signedOut } } : claudeHereOf(raw);
}

/** A /version answer → whether its agent runs a Bot's own conversation on Claude Code (capability bot_backend, supported and
 *  available). An answer without a capability list is no answer (it throws, so the read fails and stays unknown). So is a
 *  bot_backend row this Hub cannot read (supported or available not a boolean) and two bot_backend rows that disagree: the
 *  agent lists each capability once with both flags, so anything else is never read as "too old" nor as "can". */
export function leadCapOf(raw: unknown): boolean {
  const caps = obj(raw)?.capabilities;
  if (!Array.isArray(caps)) throw new Error('no capabilities');
  const seen = new Set<boolean>();
  for (const c of caps.slice(0, 512)) {
    const x = obj(c);
    if (x === undefined || x.name !== 'bot_backend') continue;
    if (typeof x.supported !== 'boolean' || typeof x.available !== 'boolean') throw new Error('bot_backend unreadable');
    seen.add(x.supported && x.available);
  }
  if (seen.size > 1) throw new Error('bot_backend listed twice, differently');
  return seen.has(true);
}

/** A /version answer → whether its agent takes a key that can only chat (capability bot_key_access). Without it the agent
 *  refuses such a key. Read as strictly as bot_backend: a list that is missing or cannot be read is no answer. */
export const keyAccessCapOf = (raw: unknown): boolean => keyCapOf(raw, 'bot_key_access');
/** The same answer → whether its agent takes files from a key (capability bot_key_files). An agent without it refuses them. */
export const keyFilesCapOf = (raw: unknown): boolean => keyCapOf(raw, 'bot_key_files');
/** The same answer → whether helpers that follow their Bot take a thinking level and go on following it (capability
 *  bot_worker_thinking_alone). An agent without it refuses the level, or counts it as a choice of helpers. */
export const helperLevelCapOf = (raw: unknown): boolean => keyCapOf(raw, 'bot_worker_thinking_alone');
/** The same answer → whether a Bot there has a thinking level of its own (capability bot_effort). An agent without it refuses the field. */
export const botEffortCapOf = (raw: unknown): boolean => keyCapOf(raw, 'bot_effort');
/** The same answer → whether a Bot there can have a limit a day (capability bot_day_limit). An agent without it refuses the field. */
export const dayLimitCapOf = (raw: unknown): boolean => keyCapOf(raw, 'bot_day_limit');
/** The same answer → whether its agent has Feeds (capability feeds). */
export const feedsCapOf = (raw: unknown): boolean => keyCapOf(raw, 'feeds');

function keyCapOf(raw: unknown, name: string): boolean {
  const caps = obj(raw)?.capabilities;
  if (!Array.isArray(caps)) throw new Error('no capabilities');
  const rows = caps.slice(0, 512).map(obj).filter((r) => r?.name === name);
  if (rows.length > 1 || rows.some((r) => typeof r?.supported !== 'boolean' || typeof r.available !== 'boolean')) throw new Error(`${name} unreadable`);
  return rows[0]?.supported === true && rows[0]?.available === true;
}

/** A /version answer → the voice flags. An answer without a capability list is no answer (it throws, so the read fails and stays unknown). */
export function voiceCapsOf(raw: unknown): VoiceCaps {
  const caps = obj(raw)?.capabilities;
  if (!Array.isArray(caps)) throw new Error('no capabilities');
  const listed = new Set<string>();
  for (const c of caps.slice(0, 512)) {
    const x = obj(c);
    if (x && typeof x.name === 'string' && x.supported === true && x.available === true) listed.add(x.name);
  }
  const out = {} as Record<keyof typeof VOICE_CAP_NAMES, boolean>;
  for (const [k, name] of Object.entries(VOICE_CAP_NAMES)) out[k as keyof typeof VOICE_CAP_NAMES] = listed.has(name);
  return Object.freeze(out);
}

const BACKENDS: readonly WorkerBackend[] = ['llm', 'acp'];

/** The worker policy of a Bot read; an agent that reports none (or an unreadable one) is `known: false`, never a guessed policy. */
/** The helpers the Bot's Auto-approve flag has not reached: a `refused` row keeps asking (its approval policy does not allow YOLO); anything else is still being sent. */
export function yoloUnappliedOf(rows: readonly Raw[]): { pending: number; refused: number } {
  const refused = rows.filter((r) => r?.state === 'refused').length;
  return { pending: rows.length - refused, refused };
}
/** The same tasks by their session, for the places that name them. */
const yoloLateOf = (rows: readonly Raw[]): NonNullable<BotView['yoloLate']> =>
  rows.map((r) => ({ sessionId: str(r?.session_id), refused: r?.state === 'refused' }));

export function workersOf(b: Raw): Workers {
  const allowed = arr(b?.allowed_worker_backends);
  const backend = b?.worker_backend;
  const okList = allowed.length > 0 && allowed.every((x) => BACKENDS.includes(x as WorkerBackend));
  if (!okList || !BACKENDS.includes(backend as WorkerBackend) || !allowed.includes(backend)) return { known: false, backend: 'llm', allowed: ['llm'], agent: '', model: '' };
  const out: Workers = { known: true, backend: backend as WorkerBackend, allowed: BACKENDS.filter((x) => allowed.includes(x)), agent: str(b?.worker_delegated_agent), model: str(b?.worker_delegated_model) };
  const options = workerOptionsOf(b);
  const parallel = parallelHelpersOf(b);
  const follows = followsBot(b);
  return { ...out, ...(options ? { options } : {}), ...(parallel ? { parallel } : {}), ...(follows !== undefined ? { follows } : {}) };
}

/**
 * A Bot read's parallel-helpers pair. The Bot view carries each member only when it is set: parallel_helpers 'auto' or 'off',
 * max_parallel_helpers a whole number from 0 to 16; an absent member is unset ('' / null here). Any other value, "" and null
 * included (not the current contract's shape), makes the setting unknown (undefined), never a guess.
 */
export function parallelHelpersOf(b: Raw): ParallelHelpers | undefined {
  if (b === undefined) return undefined;
  const has = (k: string) => Object.prototype.hasOwnProperty.call(b, k);
  const mode = b.parallel_helpers;
  const max = b.max_parallel_helpers;
  if (has('parallel_helpers') && mode !== 'auto' && mode !== 'off') return undefined;
  if (has('max_parallel_helpers') && !parallelMaxOk(max)) return undefined;
  return { mode: has('parallel_helpers') ? (mode as ParallelMode) : '', max: has('max_parallel_helpers') ? (max as number) : null };
}

/** Whether a Bot answer holds the parallel-helpers members a PATCH sent (null: unset). An answer this Hub cannot read holds none. */
export function parallelKept(raw: Raw, sent: Pick<SettingsPatch, 'parallel_helpers' | 'max_parallel_helpers'>): boolean {
  const p = parallelHelpersOf(raw);
  if (!p) return false;
  if (sent.parallel_helpers !== undefined && p.mode !== (sent.parallel_helpers ?? '')) return false;
  if (sent.max_parallel_helpers !== undefined && p.max !== sent.max_parallel_helpers) return false;
  return true;
}

/**
 * The Bot's own backend of a Bot read (capability bot_backend): backend and delegated_model appear only when set, session_backend
 * only while the current conversation runs on Claude Code. A value outside that contract (another backend, a non-string model, a
 * session_backend that is not acp, or one with no current conversation) is unreadable: undefined, never a guess.
 */
export function leadOf(b: Raw): Lead | undefined {
  const backend = b?.backend;
  const model = b?.delegated_model;
  const session = b?.session_backend;
  // null is "not set" (the body's clear), as an absent key is.
  if (backend !== undefined && backend !== null && !LEAD_BACKENDS.includes(backend as LeadBackend)) return undefined;
  if (model !== undefined && model !== null && typeof model !== 'string') return undefined;
  if (session !== undefined && (session !== 'acp' || typeof b?.session_id !== 'string' || b.session_id === '')) return undefined;
  // The delegated agent: absent, null, '' or 'claude' is Claude Code; 'antigravity' is Antigravity; anything else is unreadable.
  const da = b?.delegated_agent;
  if (da !== undefined && da !== null && da !== '' && da !== 'claude' && da !== 'antigravity') return undefined;
  // The current conversation's agent: only beside session_backend acp ('' or 'claude' is Claude Code).
  const sa = b?.session_delegated_agent;
  if (sa !== undefined && sa !== null && sa !== '' && sa !== 'claude' && (sa !== 'antigravity' || session !== 'acp')) return undefined;
  return {
    backend: backend === 'acp' ? 'acp' : 'llm',
    delegatedModel: typeof model === 'string' ? model.trim() : '',
    sessionBackend: session === 'acp' ? 'acp' : null,
    ...(da === 'antigravity' ? { delegatedAgent: 'antigravity' as const } : {}),
    ...(sa === 'antigravity' ? { sessionAgent: 'antigravity' as const } : {}),
  };
}

/** The helper options of a Bot read: all three reported as the agent's vocabulary, else none (absent, or a value this Hub does not know). */
function workerOptionsOf(b: Raw): WorkerOptions | undefined {
  const model = b?.worker_model;
  const thinking = b?.worker_thinking;
  const effort = b?.worker_delegated_effort;
  if (typeof model !== 'string' || typeof thinking !== 'string' || typeof effort !== 'string') return undefined;
  if (!(ROUTE_THINKING as readonly string[]).includes(thinking) || !(WORKER_EFFORTS as readonly string[]).includes(effort)) return undefined;
  return { model, thinking: thinking as RouteThinking, effort: effort as WorkerEffort };
}

/** One Bot read as the page shows it (exported for its tests). */
export function viewOf(b: Raw, key: string): BotView {
  const model = str(b?.model);
  const sp = obj(b?.speech);
  const ch = arr(b?.channels).map(obj);
  const turn = b?.turn_running === true;
  return {
    key,
    id: str(b?.id),
    uid: str(b?.uid),
    name: str(b?.name),
    role: str(b?.role),
    instructions: str(b?.instructions),
    model,
    modelLabel: heldLabel(model),
    provider: { id: model.split('/')[0] ?? '', label: model.split('/')[0] ?? '', ready: 'unknown' },
    ...((WORKER_EFFORTS as readonly unknown[]).includes(b?.effort) ? { effort: b?.effort as WorkerEffort } : {}),
    yolo: b?.yolo === true,
    ...(typeof b?.yolo === 'boolean' ? {} : { yoloUnknown: true as const }),
    ...(Array.isArray(b?.yolo_unapplied) ? { yoloUnapplied: yoloUnappliedOf(arr(b?.yolo_unapplied).map(obj)) } : {}),
    ...(arr(b?.yolo_unapplied).length > 0 ? { yoloLate: yoloLateOf(arr(b?.yolo_unapplied).map(obj)) } : {}),
    gate: gateOf(b),
    turnRunning: turn,
    turnId: str(b?.turn_id) || null,
    sessionId: str(b?.session_id) || null,
    sessionModel: str(b?.session_model) || null,
    pausedAtLimit: botAtLimit(b),
    ...(autonomyOf(b) ? { autonomy: autonomyOf(b) } : {}),
    queued: num(b?.queued),
    ...(typeof b?.turn_running === 'boolean' && typeof b?.queued === 'number' && Number.isInteger(b.queued) && b.queued >= 0 ? {} : { turnUnread: true as const }),
    tasksOpen: num(b?.open_delegates),
    ...(tasksBusyOf(b) !== undefined ? { tasksBusy: tasksBusyOf(b) } : {}),
    allowedComputers: strs(b?.allowed_computers).length > 0 ? strs(b?.allowed_computers) : null,
    allowedAgents: strs(b?.allowed_agents).length > 0 ? strs(b?.allowed_agents) : null,
    guardrails: str(b?.guardrails).split('\n').filter((l) => l.trim() !== ''),
    guardrailCheck: b?.guardrail_check === 'lenient' || b?.guardrail_check === 'off' ? b.guardrail_check : 'strict',
    guardrailRevision: num(b?.revision),
    checkerOk: true,
    routing: obj(b?.routing)?.mode === 'suggest' || obj(b?.routing)?.mode === 'auto' ? (obj(b?.routing)?.mode as 'suggest' | 'auto') : 'off',
    routingSet: routingSetOf(b?.routing),
    async: b?.async === true,
    waitSeconds: num(b?.wait_seconds),
    mcpHints: typeof b?.mcp_hints === 'boolean' ? b.mcp_hints : null,
    realtimeMaxItems: num(obj(b?.realtime_items)?.max),
    // No count, or null: the agent does not know it yet. Never shown as none.
    ...(typeof obj(b?.realtime_items)?.used === 'number' ? { realtimeUsed: num(obj(b?.realtime_items)?.used) } : {}),
    spendToday: spendTodayOf(b?.spend_today),
    dayLimit: dayLimitOf(b?.day_limit_usd),
    closed: closedOf(b?.closed_to_visitors),
    ...(shutWithoutAsking(b?.closed_to_visitors) ? { shut: true } : {}),
    speech: { enabled: str(sp?.tts_model) !== '' || str(sp?.stt_model) !== '', ready: null, why: null, config: speechConfigOf(sp) },
    speechUsage: speechUsageOf(b?.speech_usage),
    files: filePolicyOf(b?.files),
    fileUsage: fileUsageOf(b?.file_usage),
    workers: workersOf(b),
    ...(leadOf(b) ? { lead: leadOf(b) } : {}),
    caps: { botExpect: true, botGateHttp: true, botTurnCancel: true },
    attention: [
      // A refused sign-in is said before a missing owner: it stops the app, a missing owner only waits.
      ...(ch.some((c) => c?.state === 'auth_failed' || c?.state === 'awaiting_owner')
        ? [{ row: 'channels' as const, key: 'chatapp' as const, why: ch.some((c) => c?.state === 'auth_failed') ? ('auth_failed' as const) : ('awaiting_owner' as const) }]
        : []),
      ...(chatsWaitingOf(b) > 0 ? [{ row: 'channels' as const, key: 'chatwait' as const }] : []),
    ],
    createdAt: str(b?.created),
  };
}

const LOG_KINDS: Record<string, LogKind> = { report: 'report', gone: 'gone', provider: 'provider', error: 'error', stop: 'stop', compaction: 'compaction', file_delivery_unknown: 'fileUnknown' };

export function logOf(raw: unknown): LogPage {
  const o = obj(raw);
  return {
    rows: items(raw).map((r) => {
      const role = str(r?.role);
      // A stop written in the owner's name is a user row with the runtime kind `stop`: it is a runtime line, not a message anyone sent.
      const failed = role === 'user' || role === 'bot' ? null : channelFailure(str(r?.kind), str(r?.text));
      const kind: LogKind = failed !== null ? 'channel' : role === 'user' ? (str(r?.kind) === 'stop' ? 'stop' : 'user') : role === 'bot' ? 'bot' : (LOG_KINDS[str(r?.kind)] ?? 'note');
      const sd = obj(r?.sender);
      const sender = kind === 'user' && sd ? { via: str(sd.via), who: str(sd.who) || str(sd.name) } : null;
      const ref = obj(sd?.ref);
      const chat = kind === 'user' && str(ref?.channel) && str(ref?.chat) ? { channel: str(ref?.channel), chat: str(ref?.chat) } : null;
      const messageId = kind === 'user' ? str(r?.message_id) : '';
      const ids = arr(r?.message_ids).filter((x): x is string => typeof x === 'string' && x !== '');
      const { words: text, answers } = kind === 'bot' ? linkCheckOf(str(r?.text), str(r?.link_line)) : { words: failed?.text ?? str(r?.text), answers: [] };
      // xAI's refusal of a Grok sign-in names the cause better than the turn's own code.
      const refusal = kind === 'error' ? providers.grokCode(r?.error_provider, r?.error_reason) : null;
      const code = refusal ?? (kind === 'error' && typeof r?.error_code === 'string' && /^[a-z0-9_]{1,64}$/.test(r.error_code) ? r.error_code : '');
      const peer = peerMarkOf(r?.peer);
      const gate = kind === 'note' ? rowGateOf(r?.gate) : null;
      // A message row that also names a runtime kind (a Bot reply marked file_delivery_unknown) contradicts itself: its files
      // are unreadable, never drawn as delivered cards.
      const runtime = (kind === 'user' || kind === 'bot') && LOG_KINDS[str(r?.kind)] !== undefined;
      const files = r?.files === undefined ? undefined : (kind === 'user' || kind === 'bot') && !peer && !runtime ? fileRefsOf(r.files, kind === 'user' ? FILE_COUNT : Infinity) : null;
      return { seq: num(r?.seq), kind, text, at: str(r?.at), raw: null, delegateTitle: str(r?.delegate_title) || null, sessionId: str(r?.session_id) || null, sender, voice: kind === 'user' ? logVoiceOf(r?.voice) : null, ...(ids.length > 0 ? { messageIds: ids } : {}), ...(messageId ? { messageId } : {}), ...(chat ? { chat } : {}), ...(code ? { errorCode: code } : {}), ...(failed?.say ? { say: failed.say } : {}), ...(peer ? { peer } : {}), ...(files !== undefined ? { files } : {}), ...(gate ? { gate } : {}), ...(answers.length > 0 ? { check: answers } : {}) };
    }),
    live: 'up_to_date',
    hasOlder: o?.has_more === true,
    archiveRows: 0,
  };
}

const STEP_KINDS: readonly TaskStep['kind'][] = ['model', 'tool', 'gate', 'idle'];

/** A delegate's `current_step` (`{kind, tool?, since}`), or undefined: absent, not an object, a kind the agent does not send, a
 *  `since` that is not a time, or a `tool` that is not text. Only an open delegate carries one. */
export function taskStepOf(raw: unknown): TaskStep | undefined {
  const o = obj(raw);
  if (!o) return undefined;
  const kind = o.kind;
  if (typeof kind !== 'string' || !(STEP_KINDS as readonly string[]).includes(kind)) return undefined;
  if (typeof o.since !== 'string' || !Number.isFinite(Date.parse(o.since))) return undefined;
  if (o.tool !== undefined && typeof o.tool !== 'string') return undefined;
  const run = kind === 'tool' ? listedRun(o.workflow, false) : null;
  return { kind: kind as TaskStep['kind'], tool: kind === 'tool' && typeof o.tool === 'string' ? o.tool : '', since: o.since, ...(run ? { run } : {}) };
}

export function delegateOf(d: Raw): Delegate {
  const step = str(obj(d?.current_step)?.kind);
  const gates = arr(d?.open_gates).map(obj);
  const closed = d?.state === 'closed';
  const now = closed ? undefined : taskStepOf(d?.current_step);
  const report = str(d?.last_report);
  const lastRun = listedRun(d?.last_workflow, true);
  return {
    sessionId: str(d?.session_id),
    title: str(d?.title),
    // Idle only when the task's session said so (step "idle"): a step the session did not report in time (the agent omits it
    // after its short wait) or does not name counts as at work, as the agent's own working_delegates counts it; a "gate" step
    // whose request is not in the list yet is waiting all the same.
    state: closed ? 'closed' : gates.length > 0 || step === 'gate' ? 'waiting' : step === 'idle' ? 'idle' : 'working',
    computerId: str(d?.computer),
    model: str(d?.model),
    ...(d?.backend === 'llm' ? { backend: 'llm' as const } : d?.backend === 'acp' ? { backend: 'acp' as const, delegatedAgent: str(d?.delegated_agent) } : {}),
    // A finished task waits on nothing, whatever its row still names.
    waitingOn: closed ? null : str(gates[0]?.summary) || null,
    startedAt: str(d?.opened_at),
    idle: rawDelegateIdle(d),
    ...(now ? { now } : {}),
    ...(closed ? {} : { asks: gates.map((g): TaskAsk => ({ id: str(g?.gate_id), kind: g?.type === 'confirm' ? 'approval' : g?.type === 'question' ? 'question' : 'other', summary: str(g?.summary) })) }),
    ...(report ? { lastReport: report } : {}),
    ...(lastRun ? { lastRun } : {}),
  };
}

const CHAN_STATE: Record<string, Channel['state']> = {
  connected: 'running',
  connecting: 'starting',
  awaiting_owner: 'needs_owner',
  paused: 'paused',
  auth_failed: 'auth_failed',
  degraded: 'degraded',
  standby: 'standby',
  conflict: 'conflict',
  realm_unserved: 'realm_unserved',
  stopping: 'stopping',
  stopped: 'stopped',
};

export function channelOf(c: Raw): Channel {
  const eff = obj(c?.effective);
  const kind = str(c?.kind);
  const principals = arr(c?.principals).map(obj).filter((p): p is Record<string, unknown> => p !== undefined && str(p.id) !== '').map(personOf);
  const view = settingsViewOf(c);
  const notes = arr(eff?.notes).map(obj).filter((n): n is Record<string, unknown> => n !== undefined && str(n.code) !== '' && str(n.field) !== '').map((n) => ({ code: str(n.code), field: str(n.field) }));
  const chatRows = arr(c?.chats).map(obj).filter((x): x is Record<string, unknown> => x !== undefined && str(x.id) !== '').map((x) => chatOf(x, view, kind, notes, str(c?.state_reason)));
  return withNames({
    id: str(c?.id),
    kind: kind === 'slack' || kind === 'discord' ? kind : 'telegram',
    label: str(c?.label),
    enabled: obj(eff?.enabled)?.value !== false,
    state: CHAN_STATE[str(c?.state)] ?? 'stopped',
    needsOwner: c?.needs_owner === true,
    people: principals.length,
    chats: chatRows.length,
    homeChat: str(obj(eff?.home_chat)?.value) || null,
    reason: str(c?.state_reason),
    principals,
    chatRows,
    view,
    notes,
    ...(identityOf(obj(c?.identity)) ?? {}),
    ...homeOf(c, notes),
    ...lastErrorOf(obj(c?.last_error)),
  });
}

const APP_WORD: Record<ChannelKind, string> = { telegram: 'Telegram', discord: 'Discord', slack: 'Slack' };

/** Names in place of blanks and raw numbers: an app nobody named has its bot's name, and a direct message without a title (or with
 *  the bare user number as one) has the name of the person it is with, as the app's own list of people knows them. */
export function withNames(c: Channel): Channel {
  const label = c.label.trim() !== '' ? c.label : c.identity?.name || (c.identity?.username ? `@${c.identity.username}` : APP_WORD[c.kind]);
  const chatRows = c.chatRows.map((x) => {
    if (x.kind !== 'dm' || (x.title !== '' && x.title !== x.platformChat)) return x;
    const person = c.principals.find((p) => (x.requestedBy !== undefined ? p.id === x.requestedBy : p.platformUser !== '' && p.platformUser === x.platformChat));
    return person?.name ? { ...x, title: person.name } : x;
  });
  return { ...c, label, ...(label === c.label ? {} : { given: c.given ?? c.label }), chatRows };
}

/** The name a rename starts from: never the one that stands in for a blank. */
export const givenName = (c: Channel): string => c.given ?? c.label;
/** What a name field asks for: null while nobody typed in it, or typed what the app has. */
export const renameOf = (c: Channel, typed: string | null): string | null => (typed === null || typed.trim() === givenName(c).trim() ? null : typed.trim());

const HOME_SOURCES = new Set(['home_chat', 'owner_dm']);

/** The app's `home` as the agent states it: every field read and checked, else no home. A home that contradicts the rest of
 *  the read (the setting names another chat or none for `home_chat`, names one for `owner_dm`; a home_chat_missing note
 *  beside it; a chat the list does not hold, or holds as another kind, another platform chat, or, for `owner_dm`, not
 *  approved, as the agent's own rule needs) is unclear: no home is claimed at all (homeInForce), not even the setting's. */
function homeOf(c: Record<string, unknown> | undefined, notes: readonly { code: string }[]): { home: ChannelHome } | { homeUnclear: true } | Record<string, never> {
  if (c?.home === undefined) return {};
  const home = homeRead(c, notes);
  return home ? { home } : { homeUnclear: true };
}

function homeRead(c: Record<string, unknown>, notes: readonly { code: string }[]): ChannelHome | null {
  const h = obj(c.home);
  if (!h) return null;
  const chatId = h.chat_id;
  const platformChat = h.platform_chat;
  const kind = h.kind;
  const source = h.source;
  if (typeof chatId !== 'string' || chatId === '' || typeof platformChat !== 'string' || platformChat === '' || (kind !== 'dm' && kind !== 'group') || typeof source !== 'string' || !HOME_SOURCES.has(source)) return null;
  const set = obj(obj(c.effective)?.home_chat)?.value;
  const named = typeof set === 'string' && set !== '' ? set : null;
  if (source === 'home_chat' ? named !== chatId : named !== null) return null;
  if (notes.some((n) => n.code === HOME_MISSING_NOTE)) return null;
  const row = arr(c.chats).map(obj).find((x) => str(x?.id) === chatId);
  if (row === undefined || str(row?.kind) !== kind || str(row?.platform_chat) !== platformChat) return null;
  if (source === 'owner_dm' && (kind !== 'dm' || str(row?.state) !== 'approved')) return null;
  return { chatId, platformChat, kind, source: source as ChannelHome['source'] };
}

/** The app's last_error: its code and time, both strings, the code not empty; anything else is no error. */
function lastErrorOf(e: Record<string, unknown> | undefined): { lastError: NonNullable<Channel['lastError']> } | Record<string, never> {
  if (!e || typeof e.code !== 'string' || e.code === '' || (e.at !== undefined && typeof e.at !== 'string')) return {};
  return { lastError: { code: e.code, at: typeof e.at === 'string' ? e.at : '' } };
}

/** A create answer states the app the add flow then opens on Setup: its id, a kind and state the Hub knows, the owner flag,
 *  and its people and settings. channelOf fills what is missing with defaults (an unknown kind reads as Telegram), so a
 *  partial answer would open an app the answer never described; such an answer names no app. */
function createdChannelStated(c: Record<string, unknown> | undefined): boolean {
  if (!c) return false;
  const kind = c.kind;
  const state = c.state;
  return (
    str(c.id) !== '' &&
    str(c.id) !== 'new' &&
    (kind === 'telegram' || kind === 'slack' || kind === 'discord') &&
    typeof state === 'string' &&
    Object.hasOwn(CHAN_STATE, state) &&
    typeof c.needs_owner === 'boolean' &&
    Array.isArray(c.principals) &&
    obj(c.effective) !== undefined
  );
}

function identityOf(i: Record<string, unknown> | undefined): { identity: NonNullable<Channel['identity']> } | undefined {
  if (!i) return undefined;
  const username = str(i.username).replace(/^@/, '');
  return { identity: { name: str(i.name), username, inviteUrl: discordInvite(i.invite_url), ...(str(i.team) ? { team: str(i.team) } : {}) } };
}

const DISCORD_HOSTS = new Set(['discord.com', 'discordapp.com']);
/** The agent's Discord invite link as the address the "Invite link" opens, or '' (shown as no link): https only, on Discord's own
 *  host exactly (no subdomain, no other port), with no user name or password (`https://discord.com@evil.example/` names another host). */
export function discordInvite(v: unknown): string {
  let u: URL;
  try { u = new URL(str(v)); } catch { return ''; }
  return u.protocol === 'https:' && u.username === '' && u.password === '' && u.port === '' && DISCORD_HOSTS.has(u.hostname) ? u.href : '';
}

/** An owner code is redeemed only in direct messages set to owner-only or pairing; under any other policy the agent ignores it. A policy the Hub does not know yet is not blocked. */
export const ownerCodeOff = (policy: unknown): boolean => typeof policy === 'string' && policy !== 'owner' && policy !== 'pairing';

/** The app has no owner: the agent says so, or none of its people is one. Its first owner pairs with an owner code (the agent refuses to make anyone the first owner any other way). */
export const ownerless = (c: Pick<Channel, 'needsOwner' | 'principals'>): boolean => c.needsOwner || !c.principals.some((p) => p.owner);

/** The owner ids (unreadable ids left out) of chat app `channelId` of Bot `key`, from a read sent now (core refreshFresh own:
 *  never a read already out, whose list may be older than a code just issued). undefined when there is no
 *  fresh answer: a failed or skipped read, or no list naming that app. */
export async function freshOwnerIds(key: string, channelId: string): Promise<string[] | undefined> {
  try {
    const f = await refreshFresh(source.readTarget('channels'), { own: true });
    if (f.state !== 'fresh') return undefined;
    for (const a of f.answers) {
      const ch = (a.data as Record<string, { channels: Channel[] }> | undefined)?.[key]?.channels.find((c) => c.id === channelId);
      if (ch) return ch.principals.filter((p) => p.owner && p.id !== '').map((p) => p.id);
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/** The `settings` and `effective` members of a channel or chat as the agent reports them. */
function settingsViewOf(c: Raw): SettingsView {
  const eff = obj(c?.effective) ?? {};
  const effective: Record<string, { value: unknown; source: string }> = {};
  for (const [name, e] of Object.entries(eff)) {
    const o = obj(e);
    if (o && 'value' in o) effective[name] = { value: o.value, source: str(o.source) };
  }
  return { settings: obj(c?.settings) ?? {}, effective };
}

const isRight = (x: string): x is Right => x === 'chat' || x === 'control' || x === 'gates';

function personOf(p: Raw): Person {
  return { id: str(p?.id), platformUser: str(p?.platform_user), name: str(p?.name), rights: strs(p?.rights).filter(isRight), owner: p?.owner === true, lang: str(p?.lang) };
}

/**
 * A chat reports only what it overrides (`settings`), never what applies to it: what applies is the app's own effective value,
 * with the chat's overrides on top, each marked as set for this chat. The one exception is Discord's `mention_only: false`: the
 * agent holds it at true unless the message content permission is known present (`ResolveWithCaps`), and a chat's own answer does
 * not say which. The Hub applies that rule only where the app's answer proves the permission: the app's own `mention_only` is false
 * only with the permission known present, and its note says "unknown" or "missing" otherwise (so does the state reason
 * `message_content_missing`). With none of that the permission is not known here: the override is shown as stored, with no note.
 */
function chatOf(c: Raw, app: SettingsView, kind: string, appNotes: readonly { code: string; field: string }[], reason: string): ChatRow {
  const own = obj(c?.settings) ?? {};
  const effective: Record<string, { value: unknown; source: string }> = { ...app.effective };
  const notes: { code: string; field: string }[] = [];
  const held =
    kind !== 'discord'
      ? ''
      : reason === 'message_content_missing' || appNotes.some((n) => n.field === 'mention_only' && n.code === 'mention_only_capability_missing')
        ? 'mention_only_capability_missing'
        : appNotes.some((n) => n.field === 'mention_only' && n.code === 'mention_only_capability_unknown')
          ? 'mention_only_capability_unknown'
          : '';
  for (const [name, value] of Object.entries(own)) {
    const back = held !== '' && name === 'mention_only' && value === false;
    effective[name] = { value: back ? true : value, source: 'chat' };
    if (back) notes.push({ code: held, field: name });
  }
  const row: ChatRow = { id: str(c?.id), platformChat: str(c?.platform_chat), kind: c?.kind === 'group' ? 'group' : 'dm', title: str(c?.title), state: str(c?.state), view: { settings: own, effective }, notes };
  const by = str(c?.requested_by);
  const answer = c?.feed_answer === 'yes' || c?.feed_answer === 'no' ? c.feed_answer : undefined;
  return { ...row, ...(typeof c?.can_read === 'boolean' ? { canRead: c.can_read } : {}), ...(answer ? { feedAnswer: answer } : {}), ...(by !== '' ? { requestedBy: by } : {}) };
}

/** A key's right as the wire gives it; anything but the two known values is no right this Hub can name. */
const accessOf = (v: unknown): KeyAccess | undefined => (v === 'chat' || v === 'full' ? v : undefined);

export const keyOf = (k: Raw): LinkKey => ({
  id: str(k?.id),
  name: str(k?.name),
  prefix: str(k?.prefix),
  enabled: k?.enabled !== false,
  allowlist: strs(k?.ipv4_allow),
  expiresAt: str(k?.expires_at) || null,
  notes: str(k?.notes),
  holderNote: str(k?.holder_note),
  createdAt: str(k?.created_at),
  rotatedAt: str(k?.rotated_at) || null,
  ...(accessOf(k?.access) ? { access: accessOf(k?.access) } : {}),
  ...(typeof k?.access_chosen === 'boolean' ? { accessChosen: k.access_chosen } : {}),
  ...(typeof k?.files === 'boolean' ? { files: k.files } : {}),
  proof: keyFactsOf(k),
});

const strOrNull = (v: unknown): v is string | null => v === null || typeof v === 'string';
/**
 * A key's read-back facts from its wire answer (Hoody API keyView: every field is always sent; notes, holder note, expiry and
 * rotation may be null). A field missing or of another type makes the key unknown (null): a proof never compares a
 * default it filled in. The id must be a key id as the API issues it (parts/proofs.ts isBotKeyId): a blank, padded or cut
 * one names no key, so the row is unknown and its list proves no key absent.
 */
export function keyFactsOf(k: Raw): KeyFacts | null {
  if (!k) return null;
  const allow = k.ipv4_allow;
  if (!isBotKeyId(k.id) || typeof k.name !== 'string' || typeof k.enabled !== 'boolean' || typeof k.status !== 'string') return null;
  if (!Array.isArray(allow) || !allow.every((a) => typeof a === 'string')) return null;
  if (!strOrNull(k.expires_at) || !strOrNull(k.notes) || !strOrNull(k.holder_note) || !strOrNull(k.rotated_at)) return null;
  return { id: k.id, name: k.name, enabled: k.enabled, allowlist: [...(allow as string[])], expiresAt: k.expires_at, notes: k.notes ?? '', holderNote: k.holder_note ?? '', rotatedAt: k.rotated_at, ...(accessOf(k.access) ? { access: accessOf(k.access) } : {}), ...(typeof k.access_chosen === 'boolean' ? { accessChosen: k.access_chosen } : {}), ...(typeof k.files === 'boolean' ? { files: k.files } : {}) };
}

const LINK_STATUS: readonly LinkStatus[] = ['active', 'disabled', 'detached', 'frozen'];

function propagationOf(p: Raw): Propagation | null {
  if (!p) return null;
  const st = str(p.state);
  return {
    state: st === 'applied' || st === 'pending' || st === 'failed' ? st : 'unknown',
    pending: num(p.pending_count),
    failed: num(p.failed_count),
    succeeded: num(p.succeeded_count),
    targets: num(p.target_count),
  };
}

const ADDRESS_STATES: readonly AddressState[] = ['pending', 'ready', 'failed', 'none'];
/** The propagation block's own states as the API sends them. */
const PROPAGATION_STATES = ['applied', 'pending', 'failed', 'unknown', 'superseded'] as const;

/**
 * `propagation.address` of one link answer. Both fields are always sent; `ready_at` is a time for 'ready' and null for
 * every other state. A missing or malformed field, a state the Hub does not know, or a pair that contradicts itself
 * (ready without its time, a time without ready) is unknown.
 */
export function addressOf(p: Raw): LinkAddress {
  const a = obj(p?.address);
  if (!a) return ADDRESS_UNKNOWN;
  // The block's own discriminator first: a block whose state is missing or not one the API sends is unreadable.
  if (typeof p?.state !== 'string' || !(PROPAGATION_STATES as readonly string[]).includes(p.state)) return ADDRESS_UNKNOWN;
  const st = a.state;
  const at = a.ready_at;
  if (typeof st !== 'string' || !(ADDRESS_STATES as readonly string[]).includes(st)) return ADDRESS_UNKNOWN;
  if (st === 'ready') {
    // A change a newer one replaced reports no address that answers (the API never pairs the two): a contradiction.
    if (p?.state === 'superseded') return ADDRESS_UNKNOWN;
    return apiTime(at) ? { state: 'ready', readyAt: at } : ADDRESS_UNKNOWN;
  }
  return at === null ? { state: st as AddressState, readyAt: null } : ADDRESS_UNKNOWN;
}

/** A time as the API writes it (`toISOString`: UTC, `Z`, milliseconds optional) that names a real calendar moment. A bare
 *  date, another zone or a rolled-over date (Feb 30) is not one. */
const API_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?Z$/;
function apiTime(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  const m = API_TIME.exec(v);
  if (!m) return false;
  const d = new Date(Date.parse(v));
  return Number.isFinite(d.getTime()) && d.getUTCFullYear() === +m[1]! && d.getUTCMonth() + 1 === +m[2]! && d.getUTCDate() === +m[3]! && d.getUTCHours() === +m[4]! && d.getUTCMinutes() === +m[5]! && d.getUTCSeconds() === +m[6]!;
}

/** The address state of a GET /bot-urls/:id answer for link `id`: unknown when the answer is for another link. */
export function linkAddressOf(raw: unknown, id: string): AddressRead {
  const d = obj(dataOf(raw));
  if (id === '' || str(d?.id) !== id) return NO_READ;
  const p = obj(obj(raw)?.propagation);
  // A superseded answer reports facts a newer change replaced: no evidence the link is still open.
  return {
    address: addressOf(p),
    speaks: openToVisitors(d) && p?.state !== 'superseded',
    at: attachedAt(d),
    uid: str(obj(d?.bot)?.uid),
    applied: p?.state === 'applied',
    failed: p?.state === 'failed',
    rev: revisionOf(d?.revision),
  };
}

/** What one read of a link says about its address: the address state, and whether that same answer shows the link on,
 *  open to visitors and serving (`speaks`). Only fields the answer carries as exactly that count: a missing or malformed
 *  one is no evidence, so the page then claims nothing about the address. */
export interface AddressRead {
  address: LinkAddress;
  speaks: boolean;
  /** The Bot the answer names the link attached to (`<computer>~<realm>~<id>`) and that Bot's uid; '' when it does not say. */
  at: string;
  uid: string;
  /** The link's publication to its serving host is done (`propagation.state` 'applied'): a change that opened the link to
   *  visitors is in effect there. Ready DNS alone does not make the link live. */
  applied: boolean;
  /** The link's publication failed (`propagation.state` 'failed'): an address still pending may not start working by
   *  itself, so the page does not say it will. */
  failed: boolean;
  /** The link's revision in this answer; null when not sent. */
  rev: number | null;
}
const NO_READ: AddressRead = { address: ADDRESS_UNKNOWN, speaks: false, at: '', uid: '', applied: false, failed: false, rev: null };
const openToVisitors = (d: Raw): boolean => d?.status === 'active' && d.owner_enabled === true && d.visitors_enabled === true;

/** The link's revision as the API sends it (raised by every change to the link, a move included); null when not sent. */
const revisionOf = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 1 ? v : null);

/** One Bot URL as the page shows it. `keysKnown` is false when the answer carried no key list: `keys` is then empty and proves nothing. */
export function linkOf(u: Raw, p?: Raw): BotLink {
  const st = str(u?.status);
  const lim = obj(u?.limits) ?? {};
  const limits: BotLink['limits'] = {};
  for (const k of ['key_rpm', 'bot_rpm', 'key_concurrency', 'bot_concurrency'] as const) if (typeof lim[k] === 'number') limits[k] = lim[k];
  return {
    id: str(u?.id),
    label: str(u?.label),
    url: str(u?.url),
    status: (LINK_STATUS as readonly string[]).includes(st) ? (st as LinkStatus) : 'unknown',
    statusReason: str(u?.status_reason) || null,
    ownerEnabled: u?.owner_enabled !== false,
    visitors: u?.visitors_enabled !== false,
    cors: u?.cors === true,
    limits,
    keys: arr(u?.keys).map(obj).filter((k) => str(k?.status) !== 'revoked').map(keyOf),
    keysKnown: Array.isArray(u?.keys),
    keyAccess: u?.key_access === true,
    keyFiles: u?.key_files === true,
    propagation: propagationOf(p),
    // A superseded answer reports facts a newer change replaced: its address says nothing until the link is read itself.
    address: p?.state === 'superseded' ? ADDRESS_UNKNOWN : addressOf(p),
    revision: revisionOf(u?.revision),
    open: openToVisitors(u),
    botUid: str(obj(u?.bot)?.uid),
    createdAt: str(u?.created_at),
  };
}

const mintOf = (d: Raw): MintResult => ({ key: keyOf(obj(d?.key)), secret: str(d?.secret), curl: str(d?.curl) });

// ── sources ─────────────────────────────────────────────────────────────────────────

// Every computer of the realm is read and written, so each agent call names its computer. The table is
// filled by the computers read; a computer it does not know gets a target without a server, which has no
// address: the call fails closed and never lands on the top bar's computer (Bot ids repeat across computers).
const targets = new Map<string, Target>();
const names = new Map<string, string>();
export const computerTarget = (computerId: string): Target => targets.get(computerId) ?? { project: { id: '' }, container: { id: computerId } };

/** The samples' atlas, by its short id or by the shared fixture world's own, while no computers answer brought its address. */
const sampleAtlas = (id: string | undefined): boolean => __HUB_FIXTURES__ && fixtureModeActive() && id !== undefined
  && (id === 'c-atlas' || id === FIXTURE_TARGET.container.id) && !targets.has(id);

/**
 * Where a Bot's tasks' conversations live: each task is an ordinary session of the BOT's own computer's agent, in the Bot's realm,
 * wherever the task runs (the agent lists a Bot's tasks there). The computer's handle and shown record and the realm, as BotPane's
 * botHome gives the Bot's own session; null until the computer and its address are known (a read never goes to the top bar's
 * computer). The Bots fixtures' computers have short ids ('c-atlas') and realms of their own: there a task's conversation runs on
 * the shared fixture world's atlas, in its realm, where the fixture agent holds the seeded chats (as fileBotCall's calls do).
 */
export function taskHome(key: string, computer: Pick<Computer, 'id' | 'name'> | undefined): BotHome | null {
  const k = parseBotKey(key);
  if (!k || !computer || computer.id !== k.computerId) return null;
  if (__HUB_FIXTURES__ && sampleAtlas(computer.id)) {
    const fx = { project: FIXTURE_TARGET.project.id, id: FIXTURE_TARGET.container.id, name: computer.name, server: FIXTURE_TARGET.container.server_name ?? '' };
    const world = fixtureModeActive() ? fixtureComputer(fx.id) : undefined;
    return { computer: computerHandle(fx), realm: world?.realm_ids[0] ?? k.realm, at: fx };
  }
  const t = computerTarget(k.computerId);
  if (t.project.id === '') return null;
  const server = t.container.server_name;
  return { computer: computerHandle(computer), realm: k.realm, at: { project: t.project.id, id: computer.id, name: computer.name, ...(server ? { server } : {}) } };
}

/** The address of a computer that is to be restarted from its "too old" words; null while it is not known (no button then). The
 *  fixtures' atlas stands on the shared fixture world's, as in taskHome. */
export function restartTarget(computerId: string): Target | null {
  if (__HUB_FIXTURES__ && sampleAtlas(computerId)) return FIXTURE_TARGET;
  const t = computerTarget(computerId);
  return t.project.id === '' ? null : t;
}

/** The computer a task runs on, whose files and local addresses its conversation names: the Bot's own (`home`, where the
 *  conversation lives) when the task names none or that one, else the one it names. Null while that one is not known: nothing
 *  of the task's is then looked for on the Bot's computer. The same object as long as it is the same computer. */
export function useTaskComputer(computerId: string, home: ShownComputer | null | undefined): ShownComputer | null {
  const to = computerId === '' ? null : restartTarget(computerId);
  const own = !!home && (computerId === '' || computerId === home.id || to?.container.id === home.id);
  const name = names.get(computerId) ?? '', project = to?.project.id ?? '', server = to?.container.server_name ?? '';
  const other = useMemo(() => (name && project && server ? { id: computerId, project, name, server } : null), [computerId, project, name, server]);
  return own ? home : other;
}

/** What tells the computers a Bot can reach: its realm, and its own computer (add/reach.ts). The fixtures' Chief lives
 *  in "Acme client" under an id of its own: there that is the shared fixture world's realm of the name, as its atlas is that world's. */
export function botReach(key: string): { realm: string; own: string } {
  const k = parseBotKey(key);
  const own = restartTarget(k?.computerId ?? '')?.container.id ?? k?.computerId ?? '';
  const world = __HUB_FIXTURES__ && fixtureModeActive() && sampleAtlas(k?.computerId) ? fixtureComputer('c0a7150000000000000000b2') : undefined;
  return { realm: world?.realm_ids[0] ?? k?.realm ?? '', own };
}

/** Remembers each computer's address from a containers answer (the computers read calls it). */
export function registerTargets(rows: ReadonlyArray<Record<string, unknown> | undefined>): void {
  targets.clear();
  names.clear();
  for (const c of rows) {
    const id = str(c?.id);
    names.set(id, str(c?.name));
    const server = routingNode(c);
    if (!id || !server) continue;
    const t: Target = { project: { id: str(c?.project_id) }, container: { id, server_name: server } };
    targets.set(id, t);
    noteBotTarget(t); // the per-computer Bots read (core computerBotsRead) takes its target from there
  }
}

// Recovery epochs: how often each computer has come back to running after a computers answer that
// had it not running or not listed. The bots tile keys its Bot read by this count (useTileBotView), so a new epoch
// starts with no data and only an answer to a read sent after the recovery can show. Held here, not in a tile, so a
// remounted tile keeps it.
const wasRunning = new Map<string, boolean>();
const recoveries = new Map<string, number>();
function noteRecoveries(rows: readonly Computer[]): void {
  const listed = new Set<string>();
  for (const c of rows) {
    listed.add(c.id);
    const running = c.state === 'running';
    if (running && wasRunning.get(c.id) === false) recoveries.set(c.id, (recoveries.get(c.id) ?? 0) + 1);
    wasRunning.set(c.id, running);
  }
  for (const id of wasRunning.keys()) if (!listed.has(id)) wasRunning.set(id, false);
}
export const recoveryEpoch = (computerId: string): number => recoveries.get(computerId) ?? 0;
/** Tests only: forgets every recovery epoch. */
export function resetRecoveriesForTests(): void {
  wasRunning.clear();
  recoveries.clear();
}

// Runtime marks: the agent's GET /health `started` (set once when its gateway is built) and `pid`
// name one agent runtime, and the Bot runtime is built with that gateway. A stop and restart that no computers answer
// saw changes the mark, so the bots tile keys its Bot read by it as well (useTileBotView). Only a well-formed answer
// is a mark: anything else is a failed read, and TanStack keeps the last good mark.
const STARTED = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/;
export function runtimeMarkOf(raw: unknown): string {
  const o = obj(raw);
  const started = o?.started;
  const pid = o?.pid;
  if (o?.status !== 'ok' || typeof started !== 'string' || !STARTED.test(started)) throw new Error('health: no runtime mark');
  const t = Date.parse(started);
  // The exact round trip: a date that rolls over (Feb 30, hour 24) is not the agent's own stamp.
  if (!Number.isFinite(t) || new Date(t).toISOString().replace('.000Z', 'Z') !== started) throw new Error('health: no runtime mark');
  if (typeof pid !== 'number' || !Number.isSafeInteger(pid) || pid <= 0) throw new Error('health: no runtime mark');
  return `${started}|${pid}`;
}
/** The agentMark read's params: one computer in one recovery epoch (an answer lands only in the epoch that asked). */
type MarkParam = { computerId: string; epoch: number };

/** The Bot's computer and realm, for a read that is the agent's own and names no Bot (the speech models). */
const botScope = (key: string) => {
  const { realm, target } = botCall(key);
  return { realm, target };
};

export const botCall = (key: string) => {
  const p = parseBotKey(key);
  return { params: { id: p?.id ?? '' }, realm: p?.realm, target: computerTarget(p?.computerId ?? '') };
};

/** The view read's params: a Bot key, or the bots tile's {key, epoch} and {key, epoch, mark} (useTileBotView). */
type ViewParam = string | { key: string; epoch: number; mark?: string };
const viewKey = (p: ViewParam): string => (typeof p === 'string' ? p : p.key);

/** A Bot's task reads (open list, finished count) are keyed by its identity too: a Bot made again under the same address reads
 *  its own, never the answers cached for the one before it. A string is the address alone (no identity known: the list page, a
 *  stop's proof). */
type TaskParam = string | { key: string; uid: string };
const taskKey = (p: TaskParam): string => (typeof p === 'string' ? p : p.key);
const taskParam = (key: string, uid: string | undefined): TaskParam => (uid ? { key, uid } : key);
/** One finished page's read: the Bot's address, the page, and the Bot's identity (as TaskParam). */
type FinishedPageParam = { key: string; page: number; uid?: string };
/** One finished page as read: its tasks (oldest first) and the count of finished tasks the agent gave with it. */
export interface FinishedPage {
  rows: Delegate[];
  total: number;
}
/** The tasks of one finished page, or an error: a page is evidence of absence only when it is whole and its own (the list, its
 *  rows each a closed task with its session, its total, page and size as asked, and as many rows as those say it holds). */
function finishedPageOf(raw: unknown, p: FinishedPageParam): Record<string, FinishedPage> {
  const list = obj(raw)?.items;
  const meta = obj(obj(raw)?.meta);
  const total = meta?.total;
  if (!Array.isArray(list) || typeof total !== 'number' || !Number.isInteger(total) || total < 0) throw new Error('no page');
  if (meta?.page !== p.page || meta?.limit !== FINISHED_PAGE) throw new Error('another page');
  const rows = list.map((d) => {
    const o = obj(d);
    if (!o || typeof o.session_id !== 'string' || o.session_id === '' || (o.state !== undefined && o.state !== 'closed')) throw new Error('no task');
    // The page was asked for closed tasks: a row that leaves its state out is one.
    return delegateOf({ ...o, state: 'closed' });
  });
  if (rows.length !== Math.max(0, Math.min(FINISHED_PAGE, total - (p.page - 1) * FINISHED_PAGE))) throw new Error('not the page');
  return { [p.key]: { rows, total } };
}

/** The mark of a links-by-Bot map read from one page of a longer list (a key with no '~', so never a Bot's): a Bot missing from
 *  such a map is not known to have no link (useBotLink reads its computer's own list). */
const LINKS_MORE = 'more';
/** When a read of a Bot's tasks (open, finished, their count) was sent (ms), beside them in its answer (a key with no '~', so
 *  never a Bot's). */
export const TASKS_SENT = 'sent';
const markSent = (data: unknown, at: number) => ({ ...obj(data), [TASKS_SENT]: at });
/** When the read whose answer is shown was sent (the fixtures do not say: when it answered); 0 before the first answer. */
const sentOf = (q: { data?: unknown; dataUpdatedAt: number }): number => {
  const at = obj(q.data)?.[TASKS_SENT];
  return typeof at === 'number' ? at : q.dataUpdatedAt;
};
/** One page of GET /bot-urls as links by Bot key, marked LINKS_MORE when the answer says more pages follow. */
export function linkMap(raw: unknown): Record<string, BotLink | null> {
  const d = obj(dataOf(raw));
  const out: Record<string, BotLink | null> = {};
  for (const u of arr(d?.bot_urls).map(obj)) {
    const b = obj(u?.bot);
    out[botKey(str(u?.computer_id), str(b?.realm), str(b?.id))] = linkOf(u);
  }
  if (typeof d?.next_cursor === 'string' && d.next_cursor !== '') out[LINKS_MORE] = null;
  return out;
}

/** A capability read is only affirmative on one readable, available entry. */
export function botFilesCapOf(raw: unknown): boolean {
  const caps = obj(raw)?.capabilities;
  if (!Array.isArray(caps)) throw new Error('no capabilities');
  const rows = caps.map(obj).filter((r) => r?.name === 'bot_files');
  if (rows.length > 1 || rows.some((r) => typeof r?.supported !== 'boolean' || typeof r.available !== 'boolean')) throw new Error('unreadable capability');
  return rows[0]?.supported === true && rows[0]?.available === true;
}
/** The same read, telling an agent that has no Bot files (false: too old) from one that has them and can't take any now ('away'). */
export function fileCapOf(raw: unknown): boolean | 'away' {
  if (botFilesCapOf(raw)) return true;
  return arr(obj(raw)?.capabilities).map(obj).some((r) => r?.name === 'bot_files' && r.supported === true) ? 'away' : false;
}

// The Bots fixtures' selected computer has a short key. Its wire fixtures run on the shared fixture world's atlas.
function fileBotCall(key: string) {
  const call = botCall(key);
  if (__HUB_FIXTURES__ && sampleAtlas(call.target.container.id) && !call.target.container.server_name) {
    return { ...call, target: FIXTURE_TARGET };
  }
  return call;
}

export const SAY_LOCK = 'bots.say';
const sayChange = {
  route: ROUTES.sendMessage,
  input: (v: SayVars) => ({
    ...fileBotCall(v.botKey),
    body: { ...(v.text || !v.attachments?.length ? { text: v.text } : {}), ...(v.attachments?.length ? { attachments: v.attachments } : {}) },
    ...(v.idem ? { idem: v.idem } : {}),
  }),
  select: (raw: unknown) => sayAnswerOf(raw),
  settles: (raw: unknown, v: SayVars) => {
    const answer = sayAnswerOf(raw);
    const manifest = v.manifest ?? [];
    // A dropped message is settled when it says it was not delivered AND its file evidence is the held send's (ordered
    // digests); one whose delivery is unknown, or whose evidence is missing or another's, stays held.
    if (answer?.state === 'dropped') return !droppedUnknown(answer) && receiptMatches(obj(raw)?.files, manifest);
    // The count, the state and (for files stored as sent, not pictures the agent may re-encode) the size settle it, not the
    // names: the agent cleans a name (every format character) where this Hub keeps it.
    const files = answer?.files ?? [];
    return answer !== null && files.length === manifest.length &&
      files.every((file, i) => file.state === 'bound' && (file.kind === 'image' || file.size === manifest[i]?.size));
  },
  reads: ['log', 'view'],
  lock: SAY_LOCK,
  // The Bot answers for one key (botMessageByKey) and reads a key once.
  confirmable: true as const,
  lockKey: (v: SayVars) => ({ botKey: v.botKey, ...(v.uid ? { uid: v.uid } : {}) }),
  identity: (v: SayVars) => ({ botKey: v.botKey, ...(v.uid ? { uid: v.uid } : {}), ...(v.manifest?.length ? { manifest: v.manifest } : {}) }),
};

interface FileTarget {
  botKey: string;
  uid: string;
  id: string;
  ref: string;
}

const fileInput = (v: Pick<FileTarget, 'botKey' | 'id'>) => {
  const b = fileBotCall(v.botKey);
  return { ...b, params: { ...b.params, file: v.id } };
};
const fileDeleted = (raw: unknown, v: FileTarget): boolean => {
  const f = fileRefOf(obj(raw)?.file);
  return f !== null && f.id === v.id && f.ref === v.ref && f.state === 'deleted';
};
const FILE_DELETE_LOCK = 'bots.fileDelete';
// These routes use the same wire parser in fixtures as they do on a live Bot.
const filesSource = coreSource('bots', {
  reads: {
    fileCap: { route: versionRoute, input: (key: string) => ({ target: fileBotCall(key).target }), select: fileCapOf, refetchMs: 300000 },
    // The Bot's own session: whether its lead has file tools (started.bot_file_tools), and the folder it works in. Core's one session route.
    leadFiles: {
      route: agent.agentRoutes.session,
      input: (v: LeadFilesParam) => {
        const b = fileBotCall(v.key);
        return { target: b.target, realm: b.realm, params: { id: v.sid } };
      },
      select: (raw: unknown, v: LeadFilesParam) => {
        const p = parseBotKey(v.key);
        return { files: leadFilesOf(raw, { sessionId: v.sid, botId: p?.id ?? '', uid: v.uid, ...(p ? { realm: p.realm } : {}) }), folder: str(obj(obj(raw)?.session)?.cwd) };
      },
      refetchMs: 300000,
    },
    // The whole call behind the Bot's approval: its own read names one line of it (gateWhole.ts).
    gateWhole: {
      route: agent.agentRoutes.session,
      input: (v: GateWholeParam) => {
        const b = fileBotCall(v.key);
        return { target: b.target, realm: b.realm, params: { id: v.sid } };
      },
      select: (raw: unknown, v: GateWholeParam) => gateWholeOf(raw, v),
    },
  },
  changes: {
    say: sayChange,
    fileDelete: {
      route: ROUTES.fileDelete,
      input: (v: FileTarget) => ({ ...fileInput(v), query: { expect_uid: v.uid } }),
      select: fileDeleted,
      settles: fileDeleted,
      lock: FILE_DELETE_LOCK,
      lockKey: (v: FileTarget) => ({ botKey: v.botKey, uid: v.uid, id: v.id }),
      identity: (v: FileTarget) => v,
    },
  },
});
const source = coreSource(
  'bots',
  {
    reads: {
      computers: { route: containersRoute, input: () => ({ query: { limit: 100 } }), select: (raw) => {
          const rows = arr(obj(dataOf(raw))?.computers).map(obj);
          registerTargets(rows);
          const computers = rows.map(computerOf);
          noteRecoveries(computers);
          return computers;
        },
      },
      // One computer's Bots (the page reads every running computer of the realm, see useBotLists): core's one read of
      // it, shared with the Board's Bot tiles (one query key, so a refresh or invalidation here is theirs too).
      computerBots: computerBotsRead,
      bots: {
        route: ROUTES.list,
        input: () => ({ query: { limit: 100 } }),
        select: (raw, computerId: string) => items(raw).map((b) => rowOf(b, computerId)),
        refetchMs: 15000,
      },
      models: {
        route: ROUTES.models,
        input: () => ({ query: { limit: 500 } }),
        select: (raw) =>
          items(raw).map((m): ModelRow => {
            const spec = str(m?.spec) || str(m?.id);
            const provider = str(m?.provider) || (spec.split('/')[0] ?? '');
            const listed = arr(m?.efforts);
            const efforts = agent.EFFORTS.filter((e) => listed.includes(e));
            return {
              spec,
              label: modelRowLabel(m, spec),
              provider,
              providerLabel: str(m?.provider_label) || provider,
              source: m?.source === 'fusion' ? 'fusion' : 'provider',
              ready: 'unknown',
              computerDefault: false,
              reasoning: m?.reasoning === true,
              ...(Array.isArray(m?.efforts) ? { efforts } : {}),
              // An empty list is "unknown" on the agent, as a missing one is.
              ...(arr(m?.input_modalities).length > 0 ? { pictures: arr(m?.input_modalities).includes('image') } : {}),
            };
          }),
      },
      myIp: { route: ROUTES.myIp, select: (raw): IpDetails | null => ipDetailsFrom(raw) },
      // The zone is the platform's Bot link domain. The suggestion carries it only when the API adds the address
      // (`url`); otherwise `useLinkOffer` takes it from a link that already exists, else from the platform.
      linkOffer: { route: ROUTES.urlSuggest, select: (raw) => ({ door: 'ready', suggestedLabel: str(dataOf(raw)?.label), zone: zoneOfUrl(str(dataOf(raw)?.url), str(dataOf(raw)?.label)) }) },
      // Whose account a computer's project is ('' when the answer does not say): that account alone may give its Bots an address.
      projectOwner: { route: ROUTES.project, input: (computerId: string) => ({ params: { pid: computerTarget(computerId).project.id } }), select: (raw): string => str(dataOf(raw)?.user_id) },
      // The account's links, newest first: one page (the API's largest). A Bot it does not show while more follow is read on linkHere.
      link: {
        route: ROUTES.urlList,
        input: () => ({ query: { limit: 100 } }),
        select: linkMap,
        refetchMs: 30000,
      },
      // One computer's links (one live link per Bot), read only for a Bot the account's page above did not show; read again
      // with that page (useBotLink).
      linkHere: {
        route: ROUTES.urlList,
        input: (computerId: string) => ({ query: { computer_id: computerId, limit: 100 } }),
        select: linkMap,
      },
      // Whether one link's address answers yet: only a single link's answer carries it (useLinkAddress). An answer for
      // another link than the one asked for is unknown.
      // Keyed by the link's revision too: a changed or moved link (a new revision) is a new read, never the old answer.
      linkAddress: {
        route: ROUTES.urlGet,
        input: (p: AddressParam) => ({ params: { id: p.id } }),
        select: (raw, p: AddressParam): AddressRead => linkAddressOf(raw, p.id),
      },
      view: {
        route: ROUTES.get,
        input: (p: ViewParam) => botCall(viewKey(p)),
        // `ok`: the raw view carried every field a read-back proof reads (parts/proofs.ts rawViewOk, WIRING).
        select: (raw, p: ViewParam) => ({ [viewKey(p)]: { ...viewOf(obj(raw), viewKey(p)), ok: rawViewOk(raw) } }),
        refetchMs: 8000,
      },
      // What the agent of one computer says about its own sign-in (useAgentLogin).
      agentLogin: {
        route: agentSignInRoutes.status,
        input: (computerId: string) => ({ target: computerTarget(computerId) }),
        select: (raw) => agentLoginSay(raw, capture().account),
        refetchMs: 60000,
      },
      // The tile's runtime mark of one computer (useTileBotView). Every tile of the computer shares the query;
      // overlapping polls join its fetch in flight.
      agentMark: {
        route: ROUTES.health,
        input: (p: MarkParam) => ({ target: computerTarget(p.computerId) }),
        select: (raw) => runtimeMarkOf(raw),
        refetchMs: 15000,
        staleTime: 15000,
      },
      // An answer without its list is no answer (never "no open tasks"): a task's absence from it is read as evidence.
      delegates: {
        route: ROUTES.delegates,
        input: (p: TaskParam) => ({ ...botCall(taskKey(p)), query: { state: 'open', limit: 0 } }),
        select: (raw, p: TaskParam) => {
          if (!Array.isArray(obj(raw)?.items)) throw new Error('no items');
          const rows = items(raw);
          // Asked for whole (limit 0): fewer or more rows than the agent counts, or a row that is no task, is no answer either.
          const total = obj(obj(raw)?.meta)?.total;
          if (total !== undefined && total !== rows.length) throw new Error('not the list');
          if (rows.some((d) => str(d?.session_id) === '')) throw new Error('no task');
          return { [taskKey(p)]: rows.map(delegateOf) };
        },
        sent: markSent,
        refetchMs: 10000,
      },
      // Settings > Helpers: the realm's agents (the AI helper's model, and the agents a task may name) and Claude Code's models.
      helperAgents: { route: ROUTES.agents, input: (key: string) => botScope(key), select: helperAgentsOf, refetchMs: 300000 },
      claudeSet: { route: ROUTES.acp, input: (key: string) => botScope(key), select: withAgy, sent: readFrom, refetchMs: 300000 },
      // The speech models the Bot's agent offers for one capability, and the voices of one model.
      audioTts: { route: ROUTES.audioModels, input: (key: string) => ({ ...botScope(key), query: { capability: 'tts' } }), select: audioModelsOf, refetchMs: 300000 },
      audioStt: { route: ROUTES.audioModels, input: (key: string) => ({ ...botScope(key), query: { capability: 'stt' } }), select: audioModelsOf, refetchMs: 300000 },
      audioVoices: {
        route: ROUTES.audioVoices,
        input: (p: { key: string; model: string }) => ({ ...botScope(p.key), query: { model: p.model } }),
        select: (raw): Voice[] => items(raw).map((v) => ({ id: str(v?.id), languages: strs(v?.languages) })).filter((v) => v.id !== ''),
        refetchMs: 300000,
      },
      // One press of "Check it works": it reads nothing the person did not ask for and bills nothing; `n` makes every press its own read.
      // What the Bot's agent can do for voice (GET /version on its computer; realm none). A failed read stays unknown.
      voiceCaps: { route: versionRoute, input: (key: string) => ({ target: botCall(key).target }), select: voiceCapsOf, refetchMs: 300000 },
      // Whether a computer's agent can run a Bot's own conversation on Claude Code (GET /version, capability bot_backend). Read per
      // computer, so New Bot asks it before any Bot exists there. A failed read stays unknown.
      leadCap: { route: versionRoute, input: (computerId: string) => ({ target: computerTarget(computerId) }), select: leadCapOf, refetchMs: 300000 },
      // Whether a computer's agent takes a key that can only chat (GET /version, capability bot_key_access). A failed read stays unknown.
      keyAccessCap: { route: versionRoute, input: (computerId: string) => ({ target: computerTarget(computerId) }), select: keyAccessCapOf, refetchMs: 300000 },
      // Whether that agent takes files from a key (capability bot_key_files). A failed read stays unknown.
      keyFilesCap: { route: versionRoute, input: (computerId: string) => ({ target: computerTarget(computerId) }), select: keyFilesCapOf, refetchMs: 300000 },
      // Whether that agent takes a level for helpers that follow their Bot (capability bot_worker_thinking_alone).
      helperLevelCap: { route: versionRoute, input: (computerId: string) => ({ target: computerTarget(computerId) }), select: helperLevelCapOf, refetchMs: 300000 },
      // Whether a Bot there has a thinking level of its own (capability bot_effort).
      botEffortCap: { route: versionRoute, input: (computerId: string) => ({ target: computerTarget(computerId) }), select: botEffortCapOf, refetchMs: 300000 },
      // Whether a Bot there can have a limit a day (capability bot_day_limit).
      dayLimitCap: { route: versionRoute, input: (computerId: string) => ({ target: computerTarget(computerId) }), select: dayLimitCapOf, refetchMs: 300000 },
      // Whether that agent has Feeds (capability feeds), and the Feeds of a Bot's realm there.
      feedsCap: { route: versionRoute, input: (computerId: string) => ({ target: computerTarget(computerId) }), select: feedsCapOf, refetchMs: 300000 },
      feeds: {
        route: ROUTES.feeds,
        input: (p: { computerId: string; realm: string }) => ({ target: computerTarget(p.computerId), realm: p.realm }),
        select: botFeedsOf,
        refetchMs: 20000,
      },
      // The Files tab: whether the computer's agent keeps files for a Bot (capability bot_files), the Bot's files (the newest page, as
      // long as the agent gives one: 500), and the folder one of its sessions works in.
      filesCap: { route: versionRoute, input: (computerId: string) => ({ target: computerTarget(computerId) }), select: botFilesCapOf, refetchMs: 300000 },
      fileList: {
        route: ROUTES.files,
        input: (p: FileListParam) => ({ ...botCall(p.key), query: { limit: 500 } }),
        select: (raw, p: FileListParam) => ({ [p.key]: listedOf(raw) }),
      },
      sessionFolder: {
        route: agent.agentRoutes.session,
        input: (p: LeadFilesParam) => ({ target: botCall(p.key).target, realm: botCall(p.key).realm, params: { id: p.sid } }),
        select: (raw, p: LeadFilesParam) => ({ [p.sid]: sessionFolderOf(raw, { sessionId: p.sid, botId: parseBotKey(p.key)?.id ?? '', uid: p.uid }) }),
        refetchMs: 300000,
      },
      // Claude Code on a computer, in the realm a new Bot goes in (New Bot's Runs on; a Bot's own settings read claudeSet).
      claudeOn: {
        route: ROUTES.acp,
        input: (p: { computerId: string; realm: string | null }) => ({ target: computerTarget(p.computerId), ...(p.realm ? { realm: p.realm } : {}) }),
        select: withAgy,
        refetchMs: 300000,
      },
      voiceCheck: {
        route: ROUTES.voiceCheck,
        input: (p: { key: string; n: number }) => botCall(p.key),
        select: voiceCheckOf,
        staleTime: 0,
      },
      // How many finished tasks the Bot has: the agent's own count of the closed list (a one-row read), whatever the open list shows.
      // An answer without the count is no answer (never "none").
      delegatesClosedCount: {
        route: ROUTES.delegates,
        input: (p: TaskParam) => ({ ...botCall(taskKey(p)), query: { state: 'closed', page: 1, limit: 1 } }),
        select: (raw, p: TaskParam) => {
          const total = obj(obj(raw)?.meta)?.total;
          if (typeof total !== 'number' || !Number.isInteger(total) || total < 0) throw new Error('no count');
          if (items(raw).length > total) throw new Error('not the count');
          return { [taskKey(p)]: total };
        },
        sent: markSent,
        refetchMs: 10000,
      },
      // One page of the finished tasks, oldest first within the page (the agent lists the closed ones oldest first, so the newest are on the last page).
      delegatesFinished: {
        route: ROUTES.delegates,
        input: (p: FinishedPageParam) => ({ ...botCall(p.key), query: { state: 'closed', page: p.page, limit: FINISHED_PAGE } }),
        // A page that is not whole and its own is no answer (never "no finished tasks here"): a lookup reads absence from these pages.
        select: finishedPageOf,
        sent: markSent,
        refetchMs: 15000,
      },
      // The closed list in big pages, read only while a stop may have gone through (useStopDelegate): the one proof that a stop that closes
      // did close. Answered under its own key (`closed:<bot>`) so the proof tells it from the open list.
      delegatesClosedProof: {
        route: ROUTES.delegates,
        input: (p: { key: string; page: number }) => ({ ...botCall(p.key), query: { state: 'closed', page: p.page, limit: CLOSED_PROOF_PAGE } }),
        select: (raw, p: { key: string; page: number }) => ({ [`closed:${p.key}`]: items(raw).map(delegateOf) }),
        refetchMs: 15000,
      },
      log: {
        route: ROUTES.log,
        input: (key: string) => ({ ...botCall(key), query: { tail: 'true', limit: 100 } }),
        select: (raw, key: string) => ({ [key]: logOf(raw) }),
        refetchMs: 5000,
      },
      // One page of the Bot's archive (the rows Start over and Forget moved out of the log): the newest 100 before
      // `before`, or the newest 100 when it is absent, oldest first within the page. Read only while its drawer is open.
      archive: {
        route: ROUTES.archive,
        // before only: the agent refuses tail on the archive, and tail with before anywhere.
        // The newest page asks before a seq past any row; the agent clamps it to the newest row + 1.
        input: (p: ArchiveParam) => ({ ...botCall(p.key), query: { limit: 100, before: p.before ?? ARCHIVE_NEWEST } }),
        select: (raw, p: ArchiveParam) => ({ [archiveKey(p.key, p.before)]: logOf(raw) }),
        refetchMs: 60000,
      },
      channels: {
        route: ROUTES.chanList,
        input: (key: string) => ({ ...botCall(key), query: { limit: 50 } }),
        select: (raw, key: string) => ({ [key]: { channels: items(raw).map(channelOf) } }),
        refetchMs: 15000,
      },
      // What to do to get a chat app's credentials (a read; the kind picks the answer).
      channelSetup: {
        route: ROUTES.chanSetup,
        input: (p: { key: string; kind: ChannelKind }) => ({ ...botCall(p.key), query: { kind: p.kind } }),
        select: (raw, p: { key: string; kind: ChannelKind }) => ({ [p.key]: setupOf(raw) ?? null }),
        refetchMs: 600000,
      },
      channelSettings: {
        route: ROUTES.chanSettings,
        input: botCall,
        select: (raw, key: string) => ({ [key]: channelSettingsOf(raw) }),
        refetchMs: 15000,
      },
    },
    changes: {
      // A message to the Bot itself (the Activity tab's composer). One unresolved message per Bot (lockKey: the Bot, never the
      // words): while one may have been sent, every other press is not sent (READ_BACK_FIRST) until its key is read back (useSay.check)
      // or the person stops tracking it. The hold keeps the key across a reload; no read of the log frees it (a log row proves nothing
      // about which press it was): only the by-key read does.
      say: sayChange,
    },
  },
  // The ship build (__HUB_FIXTURES__ false) holds no fixture module: the fallback is given only in a fixture build,
  // the only build where coreSource answers from it (fixtureModeActive needs __HUB_FIXTURES__).
  pageFixtures('bots'),
);

/** The computer the top bar selected. */
export function useHere(): string {
  return useCurrentComputer()?.container.id ?? '';
}

/**
 * The top bar's computer as one of the page's `computers` (the New Bot drawer starts on it), or undefined. The page's
 * computers are the same list the top bar reads, so the ids are the same. The fixture world's sample computers keep
 * short ids of their own on this page: there the shown one is found by its name.
 */
export function useShownComputer(computers: readonly Computer[]): string | undefined {
  const id = useHere();
  if (!id) return undefined;
  if (__HUB_FIXTURES__ && fixtureModeActive() && !computers.some((c) => c.id === id)) {
    // The world's computer through the fixture seam (live code imports no fixture module: the terminal ship build).
    const name = fixtureModeActive() ? fixtureComputer(id)?.name : undefined;
    return computers.find((c) => c.name === name)?.id;
  }
  return id;
}

/** An agent's sign-in as this page tells it: 'ended' is a sign-in the platform refuses (it expired, or was revoked), 'login' none. */
export type AgentLoginSay = AgentLogin | 'ended';
export function agentLoginSay(status: unknown, account: unknown): AgentLoginSay {
  const login = agentLoginOf(status, account);
  return login === 'login' && obj(obj(status)?.last_error)?.credential_rejected === true ? 'ended' : login;
}

/** These reads of one computer, sent again now where the page shows them; never another computer's, nor one only remembered. It ends
 *  when they answered or failed. */
const readAgain = (computer: string, keys: readonly string[]) => {
  const its = source.readTarget(keys, { computer });
  const shown = new Set(queryClient.getQueryCache().findAll({ type: 'active', predicate: (q) => its(q.queryKey) }).map((q) => q.queryKey));
  return refreshFresh((k) => shown.has(k));
};

/**
 * Whether the running agent of `computer` lost its sign-in. An agent answers the list of its Bots without one, so that list says
 * nothing about it. `out`: the sign-in ended, or there is none and the computer has Bots (`hasBots`: a computer nobody signed in yet
 * misses nothing). `other`: another account is signed in there, and `ready`: this one is, both by the last answer: a read that fails
 * after it is no news. `kept`: the agent can be asked and is not `ready`, so a notice that stands already may stay. Every read makes
 * the agent ask the platform, so only the computer the page shows is read. `reread`: this computer's status said "signed in" now.
 * Once the page has gone on to another one (New Bot was closed, say) it goes by the place that still shows this one: never the other's answer.
 */
export function useAgentLogin(computer: Computer | undefined, hasBots: boolean): { out: boolean; other: boolean; ready: boolean; kept: boolean; reread: () => Promise<boolean> } {
  const id = computer?.id ?? '';
  // A list refused because the agent is signed out (`agentOut`) is read all the same: New Bot, which has no such list, says it then.
  const refused = computer?.agentOut === true;
  const listed = computer?.listState === 'ok' || refused;
  const on = id !== '' && computer?.state === 'running' && listed && !computer.reading && (fixtureModeActive() || targets.has(id));
  // A failed read keeps the last answer (the query's own way), and that says nothing about now.
  const { data, isError, refetch } = source.useQuery<AgentLoginSay, string>('agentLogin', id, { enabled: on });
  // The query follows the page to its next computer, also while a read is out.
  const idNow = useRef(id);
  useEffect(() => { idNow.current = id; }, [id]);
  const reread = useCallback(async () => {
    const r = idNow.current === id ? await refetch() : undefined;
    // Gone on to another computer, whose answer that would be: this one is read again by its own id wherever the page still shows it
    // (behind New Bot), and only its own answer counts.
    if (!r || idNow.current !== id) {
      const [login] = await Promise.all([readAgain(id, ['agentLogin']), readAgain(id, ['computerBots'])]);
      return login.answers[0]?.data === 'ready';
    }
    const ready = !r.isError && r.data === 'ready';
    // The refused list has its own notice, behind New Bot: it is right before anything says "signed in". The answer here is the status alone.
    if (ready && refused) await readAgain(id, ['computerBots']);
    return ready;
  }, [refetch, id, refused]);
  return { out: on && !isError && (data === 'ended' || (data === 'login' && hasBots)), other: data === 'account', ready: data === 'ready', kept: on && data !== 'ready', reread };
}

/** What reading one running computer's Bots gave. */
interface ListEntry {
  data: ComputerBots | undefined;
  error?: unknown;
  at?: number;
  failed: boolean;
  agentOut: boolean;
  /** Reads this computer's Bots again: true when they read now. */
  reread: () => Promise<boolean>;
}

/** One computer's Bots read as the page tells it: failed only with nothing read yet; signed out when the agent refused it so. */
export function readFailure(q: { isError: boolean; data: unknown; error: unknown } | undefined): { failed: boolean; agentOut: boolean } {
  const failed = q?.isError === true && q.data === undefined;
  return { failed, agentOut: failed && agentSignedOut(q?.error) };
}

/** The agent could not check its own sign-in, so it loads no Bot. That passes by itself when the platform is away for a moment, and
 *  never when the platform refused the sign-in for good (its key was deleted, or ran out): both come with this one code, and only
 *  the agent's own status tells them apart. */
const signInUnchecked = (e: unknown): boolean => obj(e)?.status === 503 && obj(e)?.code === 'service_unavailable';

/** A read's state, the part readFailure and heldFailure look at. */
interface ReadState {
  isError: boolean;
  isPending: boolean;
  data: unknown;
  error: unknown;
  errorUpdatedAt: number;
}

/** A failed read that is being sent again stays failed until it answers. TanStack puts a query that holds no data back
 *  to pending (its error cleared) at every fetch, so without this a computer whose Bots read fails would flip to
 *  "loading" at each 15 s poll: the whole list blinked to its loading shape and the computer's note went away and
 *  came back. The held error is that same query's last one (`errorUpdatedAt` unchanged since), so a read of another
 *  realm or account never takes it. `held` is the caller's memory per computer id: set on a failure, cleared on an answer. */
export function heldFailure<Q extends ReadState>(q: Q | undefined, held: Map<string, { at: number; error: unknown }>, id: string): Q | ReadState | undefined {
  if (!q) return q;
  if (q.isError) {
    held.set(id, { at: q.errorUpdatedAt, error: q.error });
    return q;
  }
  const h = held.get(id);
  if (q.data !== undefined || !h || h.at !== q.errorUpdatedAt) {
    held.delete(id);
    return q;
  }
  return q.isPending ? { ...q, isError: true, isPending: false, error: h.error } : q;
}

/** One read of Bots per running computer of the realm, by computer id (live; fixtures answer 'bots' whole). */
function useBotLists(computers: readonly Computer[] | undefined): Readonly<Record<string, ListEntry>> {
  const ids = fixtureModeActive() ? [] : (computers ?? []).filter((c) => c.state === 'running' && targets.has(c.id)).map((c) => c.id);
  const qs = source.useQueries<BotList, string>('computerBots', ids);
  const capable = useReportComputers(ids, qs);
  const { gen, account, realm } = capture();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new session, account or realm starts with an empty memory
  const held = useMemo(() => new Map<string, { at: number; error: unknown }>(), [gen, account, realm]);
  for (const id of [...held.keys()]) if (!ids.includes(id)) held.delete(id);
  const read = qs.map((q, i) => {
    const r = heldFailure(q, held, ids[i] ?? '');
    const state = readFailure(r);
    return state.failed ? { ...state, error: r?.error, at: r?.errorUpdatedAt } : state;
  });
  // Asked only of a computer whose agent refused so: a status read makes that agent ask the platform.
  const unchecked = ids.filter((_, i) => { const r = read[i]; return r !== undefined && 'error' in r && signInUnchecked(r.error); });
  const logins = source.useQueries<AgentLoginSay, string>('agentLogin', unchecked);
  const loginOf = (id: string) => (unchecked.includes(id) ? logins[unchecked.indexOf(id)] : undefined);
  const shown = read.map((r, i) => {
    const login = loginOf(ids[i] ?? '');
    // A status that cannot be read now says nothing: the failed read stays one to try again.
    return login && !login.isError && (login.data === 'ended' || login.data === 'login') ? { ...r, agentOut: true } : r;
  });
  // A new rejection can have a different reason even with no data and unchanged status.
  // A held rejection keeps its original stamp and count while the next request is out.
  const sig = JSON.stringify([gen, account, realm, ids, [...capable], qs.map((q, i) =>
    [shown[i]?.failed ? 'failed' : q.status, shown[i]?.agentOut, q.dataUpdatedAt, q.errorUpdatedAt, q.errorUpdateCount])]);
  const entry = (id: string, l: BotList | undefined): ComputerBots | undefined => (l ? { rows: l.items.map((b) => rowOf(b, id, capable.has(id))), suspended: l.suspended, hasMore: l.hasMore } : undefined);
  return useMemo(
    () =>
      Object.fromEntries(
        ids.map((id, i) => {
          const q = qs[i];
          const login = loginOf(id);
          const reread = async () => {
            // Refused as signed out: the page's own read of the status (useAgentLogin) says so too, and is read again with the list.
            const status = shown[i]?.agentOut ? source.invalidate(['agentLogin']) : login?.refetch();
            const [r] = await Promise.all([q?.refetch(), status]);
            return r !== undefined && !r.isError && r.data !== undefined;
          };
          return [id, { data: entry(id, q?.data), ...(shown[i] ?? readFailure(undefined)), reread }];
        }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sig],
  );
}

/** Every computer of the selected realm, with what reading its Bots gave. */
export function useComputers() {
  const q = source.useQuery<Computer[]>('computers');
  const feed = useBotLists(q.data);
  const data = useMemo<Computer[] | undefined>(() => {
    if (fixtureModeActive() || !q.data) return q.data;
    return q.data.map((c) => {
      const f = feed[c.id];
      // A running computer with no address (no flat server_name, see registerTargets) is never read: its Bots are unknown,
      // so it shows as a failed read (Try again rereads the computers), never as read with no Bots.
      if (!f && c.state === 'running' && !targets.has(c.id)) return { ...c, listState: 'failed' as const, readError: { kind: 'not_sent', code: 'NO_AGENT_URL' } };
      return f ? {
        ...c,
        ...(f.failed ? { listState: 'failed' as const, readError: f.error, readAt: f.at } : {}),
        ...(f.agentOut ? { agentOut: true as const } : {}),
        ...(!f.failed && !f.data ? { reading: true } : {}),
        suspended: f.data?.suspended ?? 0, hasMore: f.data?.hasMore ?? false,
      } : c;
    });
  }, [q.data, feed]);
  // A sign-in's own read of the page (AgentSignIn's reread): the computer's Bots, read again now.
  const rereadBots = (computerId: string) => feed[computerId]?.reread() ?? Promise.resolve(false);
  // A missing address can only be fixed by rereading the inventory. Do not refresh
  // unrelated Bot lists (some may be waiting out a rate limit).
  const retryBots = (id: string) => feed[id]?.reread ?? (fixtureModeActive() ? undefined : q.refetch);
  return { ...q, data, rereadBots, retryBots };
}

/** After a Bot-to-Bot change: the Bots' links (a permission can give the answering Bot its first link), views and logs are read
 *  again. */
export function rereadAfterPeerChange(): void {
  void source.invalidate(['link', 'linkHere', 'view', 'log']);
}

/** Every Bot of every running computer of the realm, with its link state joined by UID. */
export function useBots() {
  const live = !fixtureModeActive();
  const q = source.useQuery<BotRow[], string>('bots', useHere(), { enabled: !live });
  const computers = source.useQuery<Computer[]>('computers');
  const feed = useBotLists(computers.data);
  const links = source.useQuery<Record<string, BotLink | null>>('link');
  const realms = useRealms();
  const base = useMemo((): BotRow[] | undefined => {
    if (!live) return q.data;
    if (!computers.data) return undefined;
    return computers.data.flatMap((c) => feed[c.id]?.data?.rows ?? []);
  }, [live, q.data, computers.data, feed]);
  const data = useMemo(() => {
    if (!base) return base;
    const names = new Map((realms.data ?? []).map((r) => [r.id, r.name]));
    return base.map((r) => {
      const l = links.data?.[r.key];
      return { ...r, realmName: names.get(r.realm) ?? r.realmName, link: (r.link === 'none' ? (l?.status ?? 'none') : r.link) as BotRow['link'], linkPrivate: r.linkPrivate === true || l?.visitors === false };
    });
  }, [base, links.data, realms.data]);
  if (!live) return { ...q, data };
  // Only the first unanswered set gets a skeleton. A single slow computer must not hide
  // rows, a failed read or a computer that has no usable address.
  const running = (computers.data ?? []).filter((c) => c.state === 'running');
  const waiting = computers.isPending || (running.length > 0 && running.every((c) =>
    targets.has(c.id) && !feed[c.id]?.data && !feed[c.id]?.failed));
  return { data, isPending: waiting, isError: computers.isError, error: computers.error, refetch: () => source.invalidate(['computerBots']) };
}

export function useRealms() {
  const fq = source.useQuery<RealmInfo[]>('realms', undefined, { enabled: fixtureModeActive() });
  const core = useCoreRealms();
  return useMemo(() => {
    if (fixtureModeActive()) return fq;
    const data = core.rows?.map((r): RealmInfo => {
      const n = realmLabel(r.id);
      return { id: r.id, name: n.kind === 'alias' || n.kind === 'short' ? n.text : r.id, isGlobal: r.id === 'global' };
    });
    return { ...fq, data, isPending: core.rows === null, isError: false, error: null };
  }, [fq, core.rows]);
}

/** The caller's address as the platform sees it; read only when Add my IP is pressed (enabled false + refetch). */
export function useMyIp(enabled: boolean) {
  return source.useQuery<IpDetails | null>('myIp', undefined, { enabled });
}

export function useModels() {
  return source.useQuery<ModelRow[]>('models');
}

/** The offer from the suggestion query and the zone a link or the platform gives (`fill`). A current 503
 *  BOTS_DISABLED (Bot links are off on the platform) is the 'off' door with no label and no zone, never a filled one,
 *  also over an earlier answer the query still holds after the refused refetch; a later answer clears the error. Any
 *  other refusal is unchanged. */
export function linkOfferOf<Q extends { data?: LinkOffer; error?: unknown }>(q: Q, fill: Pick<LinkOffer, 'zone' | 'zoneFrom'>): Omit<Q, 'data'> & { data: LinkOffer | undefined } {
  const e = obj(q.error);
  const off: LinkOffer = { door: 'off', suggestedLabel: '', zone: '' };
  if (e?.status === 503 && e.code === 'BOTS_DISABLED') return { ...q, data: off };
  return q.data && q.data.zone === '' && fill.zone !== '' ? { ...q, data: { ...q.data, ...fill } } : { ...q, data: q.data };
}

/** Asks for another suggested name. A form sends the name it shows, and a name is permanent: once a create was answered (or
 *  may have gone through), that name is used up, or was refused as taken. */
function renewLinkOffer(): void {
  void source.invalidate(['linkOffer']);
}

/** The link offer with its zone: the suggestion's own address, else a link that exists, else the platform's Bot zone
 *  (botZone.ts: the SDK's botZoneFor on the page's realm API domain). '' when none of them gives one. */
export function useLinkOffer() {
  const q = source.useQuery<LinkOffer>('linkOffer', undefined, { quiet: true });
  const links = source.useQuery<Record<string, BotLink | null>>('link');
  const fill = useMemo((): Pick<LinkOffer, 'zone' | 'zoneFrom'> => {
    const fromLink = zoneOfLinks(Object.values(links.data ?? {}));
    return fromLink !== '' ? { zone: fromLink } : { zone: zoneOfApiHost(realmDomain()), zoneFrom: 'platform' };
  }, [links.data]);
  return useMemo(() => linkOfferOf(q, fill), [q, fill]);
}

/** Whether the Bot's computer is in a project of this account: only then can it get an address (403 BOT_URL_OWNER_ONLY otherwise).
 *  Undefined while it is not known; then the form is offered and the API decides. */
export function useBotMine(key: string, enabled: boolean): boolean | undefined {
  const computerId = parseBotKey(key)?.computerId ?? '';
  const q = source.useQuery<string, string>('projectOwner', computerId, { enabled: enabled && (fixtureModeActive() || (targets.get(computerId)?.project.id ?? '') !== ''), quiet: true });
  const me = capture().account;
  return !q.data || !me ? undefined : q.data === me;
}

/** A per-Bot read waits for its computer's address (live) so it never goes to another computer. */
const on = (key: string | undefined) => ({ enabled: key !== undefined && (fixtureModeActive() || targets.has(parseBotKey(key)?.computerId ?? '')) });

export function useBotView(key: string | undefined) {
  const q = source.useQuery<Record<string, BotView>, string>('view', key ?? '', { ...on(key), quiet: true });
  return { ...q, bot: key && q.data ? q.data[key] : undefined };
}

/** How long the tile waits for its computer's first runtime mark of an epoch before it reads the Bot without one. */
export const HEALTH_WAIT_MS = 3000;

/** True once `active` has held for HEALTH_WAIT_MS under this `scope` (a new scope starts again). */
function useWaitedOut(active: boolean, scope: string): boolean {
  const [outFor, setOutFor] = useState<string | null>(null);
  useEffect(() => {
    if (!active || outFor === scope) return;
    const t = setTimeout(() => setOutFor(scope), HEALTH_WAIT_MS);
    return () => clearTimeout(t);
  }, [active, scope, outFor]);
  return outFor === scope;
}

/** The bots tile's read of one Bot, keyed by its computer's recovery epoch and runtime mark.
 *  - With a good mark of this epoch (agentMark): {key, epoch, mark}, a read of the tile's own; a new mark (a restart
 *    no computers answer saw) starts a key with no data, so a Bot answer from before it is never shown again.
 *  - `healthOn` (the tile is on screen, its computer listed running and reachable) and the epoch's first health
 *    attempt not settled: `waiting`, no Bot read and no Bot shown, for at most HEALTH_WAIT_MS.
 *  - Otherwise (health failed, off, or slow past the bound): today's key, the Bots page's own read at epoch 0, kept
 *    through later polls until a good mark arrives. */
export function useTileBotView(key: string, healthOn = false) {
  const computerId = parseBotKey(key)?.computerId ?? '';
  const epoch = recoveryEpoch(computerId);
  const enabled = healthOn && !fixtureModeActive() && targets.has(computerId);
  const markQ = source.useQuery<string, MarkParam>('agentMark', { computerId, epoch }, { enabled });
  const mark = fixtureModeActive() ? undefined : markQ.data;
  const unsettled = enabled && mark === undefined && !markQ.isFetched;
  const waitedOut = useWaitedOut(unsettled, `${computerId}|${epoch}`);
  const waiting = unsettled && !waitedOut;
  const param: ViewParam = mark !== undefined || waiting ? { key, epoch, mark: mark ?? '' } : epoch ? { key, epoch } : key;
  const q = source.useQuery<Record<string, BotView>, ViewParam>('view', param, { enabled: on(key).enabled && !waiting });
  return { ...q, bot: q.data ? q.data[key] : undefined, waiting };
}

export function useBotLink(key: string | undefined) {
  const q = source.useQuery<Record<string, BotLink | null>>('link', undefined, { quiet: true });
  const k = key ?? '';
  const computerId = parseBotKey(k)?.computerId ?? '';
  const first = q.data;
  // Not on the account's page while more pages follow: its link (or none) is read on its computer's own list.
  const more = k !== '' && computerId !== '' && first !== undefined && !(k in first) && LINKS_MORE in first;
  const here = source.useQuery<Record<string, BotLink | null>, string>('linkHere', computerId, { enabled: more, quiet: true });
  // Read again each time the account's links are (their refresh, a change's read-back): a change to this link shows here too.
  const refetchHere = useRef(here.refetch);
  refetchHere.current = here.refetch;
  const lastAt = useRef(q.dataUpdatedAt);
  useEffect(() => {
    if (lastAt.current === q.dataUpdatedAt) return;
    lastAt.current = q.dataUpdatedAt;
    if (more) void refetchHere.current();
  }, [q.dataUpdatedAt, more]);
  if (!more) return { ...q, link: k !== '' && first ? (first[k] ?? null) : null };
  // That list answers for it unless it too is a first page without it: then nothing is known (no data, no link).
  const d = here.data;
  const known = d !== undefined && (k in d || !(LINKS_MORE in d));
  return { ...here, data: known ? d : undefined, link: known && d ? (d[k] ?? null) : null };
}

/** The address read's parameter: the link, its revision and how many changes this page made to it (a changed or moved
 *  link is a new read, never the old answer). */
export interface AddressParam {
  id: string;
  rev: number | null;
  writes: number;
}

/** The Bot a link answer names (`<computer>~<realm>~<id>`); '' when the answer does not say. */
function attachedAt(u: Raw): string {
  const b = obj(u?.bot);
  const c = str(u?.computer_id);
  const realm = str(b?.realm);
  const id = str(b?.id);
  return c !== '' && realm !== '' && id !== '' ? botKey(c, realm, id) : '';
}

/** The changes this page made to one link that answered: how many, and the link as the last one left it (`after` null:
 *  removed, or an answer that does not show the link), with the Bot it names. `unsure`: since then a change may have
 *  gone through without an answer (or its outcome was held and let go), so nothing read of the link before it counts. */
interface LinkWrite {
  n: number;
  after: BotLink | null;
  at: string;
  removed: boolean;
  unsure: boolean;
}
const NO_WRITE: LinkWrite = { n: 0, after: null, at: '', removed: false, unsure: false };
// By link id. The address line reads it beside the lists, so a change that answered (a move, the owner or visitor switch,
// Panic, a removal) shows at once, whatever the lists' next read does (it may fail and keep the link as it was).
const linkWrites = new Map<string, LinkWrite>();
const linkWriteSubs = new Set<() => void>();
// The latest revision of each link its own reads (useLinkAddress) answered for: a change answering later for an earlier
// revision is ignored, so it can neither bring back what a newer read disproved nor start a read of its own.
const linkSeen = new Map<string, number>();
function noteLinkSeen(id: string, rev: number | null): void {
  if (id !== '' && rev !== null && rev > (linkSeen.get(id) ?? 0)) linkSeen.set(id, rev);
}
// The newest revision each link's own read found its publication failed at: until a read says otherwise, a copy of the
// link at that revision (a list row catching up carries no publication state) is still taken as failed.
const linkFailedAt = new Map<string, number>();
// What this page saw of each link's publication (useAddressLine), kept beside the page's other records of the link so a
// Link tab opened again keeps the wait it started (SERVED_AFTER_MS).
const linkPub = new Map<string, { writes: number; rev: number; applied: boolean; at: number }>();
// When this page got each copy of a link (`<id>:<revision>:<change count>`) in the link's own answer (a create's, a
// change's): before any read of that copy answers, that answer backs "share it now" only for a short while from then
// (useLinkAddress `fresh`); a copy with no such record is backed by nothing until a read answers.
const linkGivenAt = new Map<string, number>();
// The newest answer of each copy of a link as its clock dated it (clockAnswer `ev`): kept for the page, so a view opened
// again dates a kept answer as before (an answer that no longer backs the line does not again). A request seen out stays
// with the view that saw it: one cancelled as that view closed says nothing of the next.
const linkAnswers = new Map<string, NonNullable<AnswerClock['ev']>>();
const copyOf = (id: string, rev: number | null, writes: number): string => `${id}:${rev ?? ''}:${writes}`;
/** The page got link `id` at revision `rev` in its own answer (a create's, a change's), its change count `writes` then. */
export function noteLinkGiven(id: string, rev: number | null, writes: number): void {
  const copy = copyOf(id, rev, writes);
  if (id !== '' && !linkGivenAt.has(copy)) linkGivenAt.set(copy, Date.now());
}
/** Record a change to link `id` that answered: `raw` is its answer, null for a removal. */
function noteLinkWrite(id: string, raw: unknown): void {
  const prev = linkWrites.get(id) ?? NO_WRITE;
  const n = prev.n + 1;
  const d = raw === null ? undefined : obj(dataOf(raw));
  const after = d !== undefined && d !== null && str(d.id) === id ? linkOf(d, obj(obj(raw)?.propagation)) : null;
  // A removal is final. An answer for an earlier revision than one already recorded or read (a slower change that
  // answered late) changes nothing.
  const known = Math.max(prev.after?.revision ?? 0, linkSeen.get(id) ?? 0);
  if (prev.removed) return;
  if (raw === null) linkWrites.set(id, { ...NO_WRITE, n, removed: true });
  else if (after !== null && after.revision !== null && after.revision < known) return;
  else {
    linkWrites.set(id, { n, after, at: after !== null && d ? attachedAt(d) : '', removed: false, unsure: false });
    // A change answered here: whatever its publication, "live" after it owes the serving wait (useAddressLine), even when
    // no address line is on screen now. Applied in the answer: the wait starts now; else when a read first sees it done.
    const done = after?.propagation?.state === 'applied';
    linkPub.set(id, { writes: n, rev: after?.revision ?? 0, applied: done, at: done ? Date.now() : 0 });
    if (after !== null) noteLinkGiven(id, after.revision, n);
  }
  for (const f of linkWriteSubs) f();
}
/**
 * Record that a change to link `id` may have gone through with no answer saying so (core holds it as "may have gone
 * through"), or that such a hold was let go: the address line says nothing until a read of the link made after this
 * answers (the count moves on, so useLinkAddress reads it again). A removed link stays removed.
 */
function noteLinkUnsure(id: string): void {
  const prev = linkWrites.get(id) ?? NO_WRITE;
  if (id === '' || prev.removed) return;
  linkWrites.set(id, { ...prev, n: prev.n + 1, unsure: true });
  // Whatever it was, it may have changed the link: a later "live" owes the serving wait.
  linkPub.set(id, { writes: prev.n + 1, rev: linkPub.get(id)?.rev ?? 0, applied: false, at: 0 });
  for (const f of linkWriteSubs) f();
}
/** Send a change to link `id`; when its outcome is unknown (it may have gone through), say so (noteLinkUnsure). */
async function linkChange<T>(id: string, send: () => Promise<T>): Promise<T> {
  try {
    return await send();
  } catch (e) {
    if (outcomeOf(e, true) === 'pending') noteLinkUnsure(id);
    throw e;
  }
}
const subscribeLinkWrites = (f: () => void) => {
  linkWriteSubs.add(f);
  return () => {
    linkWriteSubs.delete(f);
  };
};
/** Tests: forget every change recorded (each test starts with none). */
export function resetLinkWritesForTests(): void {
  linkWrites.clear();
  linkSeen.clear();
  linkFailedAt.clear();
  linkPub.clear();
  linkGivenAt.clear();
  linkAnswers.clear();
}
const useLinkWrite = (id: string): LinkWrite =>
  useSyncExternalStore(subscribeLinkWrites, () => linkWrites.get(id) ?? NO_WRITE, () => linkWrites.get(id) ?? NO_WRITE);

/** a is newer than b: a revision beats none; a later one beats an earlier one. */
const newer = (a: BotLink, b: BotLink): boolean => a.revision !== null && (b.revision === null || a.revision > b.revision);

/**
 * The newest copy of `link` this page holds, as the address line must judge it, by revision: the account's list row of
 * it, `link` as given (the New Bot drawer holds its create answer) or the answer of the last change this page made to
 * it, the latter only for a later revision (the list's copy also follows the host's switches, which raise none). The
 * address state stays the held one: a list row carries none. Closed (`open` false) when that copy names another Bot
 * than `bot` (moved away), when this page removed the link, or when a complete list that showed it no longer does. ''
 * for `bot`: the Bot is not checked.
 */
export function useNewestLink(link: BotLink, bot = ''): BotLink {
  const q = source.useQuery<Record<string, BotLink | null>>('link');
  const w = useLinkWrite(link.id);
  const seen = useRef(false);
  const closed = (l: BotLink): BotLink => (l.open ? { ...l, open: false } : l);
  // Removed, or a change answered with no readable link: nothing to say about its address. (A change with no answer
  // records no link: useLinkAddress says nothing until a later read answers.)
  if (w.removed || (w.n > 0 && w.after === null && !w.unsure)) return closed(link);
  let row: BotLink | null = null;
  let rowAt = '';
  for (const [k, l] of Object.entries(q.data ?? {})) {
    if (l !== null && l.id === link.id) {
      row = l;
      rowAt = k;
      break;
    }
  }
  if (row !== null) seen.current = true;
  // A list of every link (no more pages) that showed this one before and no longer does: it was removed or moved off.
  else if (seen.current && q.data !== undefined && !(LINKS_MORE in q.data)) return closed(link);
  // At the same revision the list's copy wins over a recorded answer: the link's status also follows switches that raise
  // no revision (its host's), and a list read is never older than a change answered at that revision.
  const held = w.after !== null && newer(w.after, link) ? { l: w.after, at: w.at } : { l: link, at: bot };
  const best = row !== null && !newer(held.l, row) ? { l: row === link ? link : { ...row, address: held.l.address }, at: rowAt } : held;
  return bot !== '' && best.at !== '' && best.at !== bot ? closed(best.l) : best.l;
}

/**
 * Whether `link`'s address answers yet, read on the link itself (the list carries no address state) and read again while
 * it is pending (addressPollMs: often at first, then slower). The read is keyed by the link's revision, so after any
 * change to the link (a move included) nothing read before it is shown. Until the first read of this revision answers,
 * what the link's own answer said (a create's answer says 'pending'); then the newest read, unknown included; a read that
 * failed on the way keeps the last answer, a refusal shows unknown. `speaks`: the newest read also shows the link on, open
 * to visitors and serving (before any read, the caller's own judgement of the link, or none after a change that may have
 * gone through unanswered). `known`: `applied` and `failed` come from an answer that said (a read, or the link's own
 * answer), not from no answer at all. No read while `enabled` is false or there is no link.
 */
export function useLinkAddress(link: BotLink | null, enabled = true): AddressRead & { known: boolean; fresh: boolean } {
  const id = link?.id ?? '';
  const rev = link?.revision ?? null;
  const w = useLinkWrite(id);
  const writes = w.n;
  const on = enabled && id !== '';
  const [poll, setPoll] = useState<number | false>(false);
  const q = source.useQuery<AddressRead, AddressParam>('linkAddress', { id, rev, writes }, { enabled: on, refetchInterval: poll });
  const fault = on ? addressFault(q.error) : null;
  const fromLink = link?.address ?? ADDRESS_UNKNOWN;
  const read = on ? q.data : undefined;
  const shown = on ? shownAddress(read?.address, fault, fromLink) : fromLink;
  const answered = read !== undefined && fault !== 'definite';
  const speaks = answered ? read.speaks : !w.unsure;
  const at = answered ? read.at : '';
  const uid = answered ? read.uid : '';
  const applied = answered ? read.applied : link?.propagation?.state === 'applied';
  // Before a read of this copy answers, a read that found the publication failed at this revision or a later one still
  // counts (the list's copy says nothing of publication).
  const failedAt = linkFailedAt.get(id);
  const stillFailed = !answered && rev !== null && failedAt !== undefined && failedAt >= rev;
  const failed = answered ? read.failed : stillFailed || link?.propagation?.state === 'failed';
  const readRev = read?.rev ?? null;
  const readFailed = answered ? read.failed : null;
  useEffect(() => noteLinkSeen(id, readRev), [id, readRev]);
  useEffect(() => {
    if (id === '' || readRev === null || readFailed === null) return;
    if (readFailed) linkFailedAt.set(id, Math.max(readRev, linkFailedAt.get(id) ?? 0));
    else if (readRev >= (linkFailedAt.get(id) ?? 0)) linkFailedAt.delete(id);
  }, [id, readRev, readFailed]);
  // Ready DNS inside the "live" window: read on as while pending, whatever the publication says. While it is not done (a
  // change that opened the link still on its way to the serving host), so "live" shows once it is; once done, so a change
  // made anywhere else (another tab, Delete Bot, another realm's view) silences "live" within one read.
  const waiting = shown.state === 'pending' || (shown.state === 'ready' && justLive(shown));
  // The pending period being watched (per link and revision): its clock starts when this view first sees the address
  // pending, and ends with any other state, so a link that turns pending again starts over with the quick reads.
  const seenAt = `${id}:${rev ?? ''}:${writes}`;
  const period = useRef<{ at: string; since: number } | null>(null);
  if (!on || !waiting) period.current = null;
  else if (period.current === null || period.current.at !== seenAt) period.current = { at: seenAt, since: Date.now() };
  const periodAt = period.current?.since ?? null;
  const watched = periodAt === null ? 0 : Date.now() - periodAt;
  // A read that failed on the way (network, server) before any answer of this revision is tried again slowly; a refusal is not.
  // A ready address read for the "live" window keeps the quick pace however long it was pending before.
  const next = on ? addressPollMs(waiting ? 'pending' : shown.state, shown.state === 'ready' ? 0 : watched, fault === 'transient' && read === undefined) : false;
  useEffect(() => {
    setPoll(next);
  }, [next]);
  // Render again when the quick reads end, so the reads slow down even while every answer is the same.
  const [, tick] = useState(0);
  const quick = periodAt !== null && ADDRESS_FAST_FOR_MS - watched > 0;
  useEffect(() => {
    if (periodAt === null || !quick) return;
    const timer = setTimeout(() => tick((n) => n + 1), Math.max(0, periodAt + ADDRESS_FAST_FOR_MS - Date.now()) + 20);
    return () => clearTimeout(timer);
  }, [periodAt, quick]);
  // Read once when they end (once a pending period, whichever render first sees it past the mark), so the answer backing
  // a pending line is one taken at the slow pace (fresh for it) rather than the last quick one.
  const refetch = q.refetch;
  const slowedFor = useRef<number | null>(null);
  useEffect(() => {
    if (periodAt === null || quick || slowedFor.current === periodAt) return;
    slowedFor.current = periodAt;
    void refetch();
  }, [periodAt, quick, refetch]);
  // Render again when the "live" window ends, so the reads made for it stop then.
  const liveEnds = shown.state === 'ready' && shown.readyAt !== null && justLive(shown) ? Date.parse(shown.readyAt) + JUST_LIVE_MS : null;
  useEffect(() => {
    if (liveEnds === null) return;
    const timer = setTimeout(() => tick((n) => n + 1), Math.max(0, liveEnds - Date.now()) + 20);
    return () => clearTimeout(timer);
  }, [liveEnds]);
  // An answer backs "live" or "share it now" only for a while: from when its request went out (clockAnswer; the dated
  // answer kept for the page per copy, linkAnswers; the request seen out kept by this view), for the read pace in force
  // when it came plus ADDRESS_FRESH_GRACE_MS (a later slowdown never lengthens it), so a slow answer (a request out for
  // long) backs little or nothing. Before any read of this copy answers, the link's own answer (a create's, a change's)
  // counts from when the page got it (noteLinkGiven), for one quick read plus the grace; a copy no such answer gave is
  // backed by nothing until a read answers. Reads that keep failing, or one still out, leave nothing affirmative standing.
  const copy = copyOf(id, rev, writes);
  const seen = useRef<{ copy: string; at: number } | null>(null);
  const was: AnswerClock = { out: seen.current?.copy === copy ? seen.current.at : null, ev: linkAnswers.get(copy) ?? null };
  const clock = clockAnswer(was, { copy, fetching: q.isFetching, answered, upd: q.dataUpdatedAt, failedAt: q.errorUpdatedAt, limit: (typeof next === 'number' ? next : ADDRESS_POLL_MS) + ADDRESS_FRESH_GRACE_MS, now: Date.now() });
  seen.current = clock.out === null ? null : { copy, at: clock.out };
  if (on && clock.ev !== null && clock.ev !== was.ev) linkAnswers.set(copy, clock.ev);
  const ev = clock.ev;
  const given = linkGivenAt.get(copy);
  const freshUntil = !on ? null : answered ? (ev === null ? null : ev.at + ev.limit) : given === undefined ? 0 : given + ADDRESS_POLL_MS + ADDRESS_FRESH_GRACE_MS;
  const fresh = freshUntil === null || Date.now() < freshUntil;
  useEffect(() => {
    if (freshUntil === null || freshUntil <= Date.now()) return;
    const timer = setTimeout(() => tick((n) => n + 1), Math.max(0, freshUntil - Date.now()) + 20);
    return () => clearTimeout(timer);
  }, [freshUntil]);
  return { address: shown, speaks, at, uid, applied, failed, rev: readRev, known: answered || stillFailed || (link?.propagation ?? null) !== null, fresh };
}

/**
 * The address line of `given` (attached to Bot `bot`, uid `botUid`): `show` only when the newest copy of the link this page
 * holds (useNewestLink) is open to visitors, each field exactly so, and the newest read of it still says so; `address` is
 * what the line says then; `applied`: the link's publication is done and has had time to reach visitors (only then is a
 * ready address "live"); `failed`: its publication failed; `known`: an answer said how its publication stands (without
 * one, no "share it now"); `fresh`: the newest answer is not overdue (no "live" or "share it now" otherwise). `held`:
 * a change to the link is on its way or may have gone through (its outcome is unknown):
 * nothing is shown while so, and once over only a read made after it counts. The address is read only for an open link
 * that holds no such change.
 */
export function useAddressLine(given: BotLink, bot = '', botUid = given.botUid, held = false): { show: boolean; address: LinkAddress; applied: boolean; failed: boolean; known: boolean; fresh: boolean } {
  const link = useNewestLink(given, bot);
  const writes = useLinkWrite(given.id).n;
  const wasHeld = useRef(false);
  useEffect(() => {
    if (wasHeld.current === held) return;
    wasHeld.current = held;
    noteLinkUnsure(given.id);
  }, [held, given.id]);
  const { address, speaks, at, uid, applied, failed, rev, known, fresh } = useLinkAddress(link, link.open && !held);
  // The newest read names the Bot too: a link moved to another Bot (elsewhere, before the lists show it), or still
  // attached to an earlier Bot of the same name (another uid), says nothing here.
  const sameBot = (bot === '' || at === '' || at === bot) && (botUid === '' || ((uid === '' || uid === botUid) && (link.botUid === '' || link.botUid === botUid)));
  // A published change reaches visitors a little after the API reports it applied (SERVED_AFTER_MS). When this view saw
  // the change arrive (the publication not done yet, then done; or the link changed since: a change made here, a later
  // revision), "live" waits that long after it first saw it done. Done at first sight says nothing of when: no wait. Kept
  // per link for the page (linkPub), so the wait outlives the tab that started it.
  const revNow = Math.max(link.revision ?? 0, rev ?? 0);
  // A link this page saw closed (private, off) that opens later, here or elsewhere, owes the wait too.
  if (!link.open && given.id !== '') linkPub.set(given.id, { writes, rev: revNow, applied: false, at: 0 });
  else if (known && given.id !== '') {
    const p = linkPub.get(given.id) ?? null;
    const changed = p !== null && (!p.applied || writes > p.writes || (p.rev > 0 && revNow > p.rev));
    if (!applied) linkPub.set(given.id, { writes, rev: revNow, applied: false, at: 0 });
    else if (p === null) linkPub.set(given.id, { writes, rev: revNow, applied: true, at: -Infinity });
    else if (changed) linkPub.set(given.id, { writes, rev: revNow, applied: true, at: Date.now() });
  }
  const pub = linkPub.get(given.id);
  const servedAt = pub !== undefined && pub.applied && applied ? pub.at + SERVED_AFTER_MS : null;
  const early = servedAt !== null && Date.now() < servedAt;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!early || servedAt === null) return;
    const timer = setTimeout(() => tick((n) => n + 1), Math.max(0, servedAt - Date.now()) + 20);
    return () => clearTimeout(timer);
  }, [early, servedAt]);
  return { show: link.open && !held && speaks && sameBot, address, applied: applied && !early, failed, known, fresh };
}

/** Every Bot's link by row key (the list's Copy link reads the address from here). */
export function useLinkUrls() {
  const q = source.useQuery<Record<string, BotLink | null>>('link', undefined, { quiet: true });
  return {
    ...q,
    urlOf: (key: string): string | null => q.data?.[key]?.url || null,
    /** The read answered that this Bot has no link: it has no address. Unread, failed, a Bot the page did not show while more pages
     *  follow, or a link without an address yet: false. */
    noAddress: (key: string): boolean => !!q.data && (key in q.data || !(LINKS_MORE in q.data)) && (q.data[key] ?? null) === null,
    /** The Bot's link; null where the read answered that it has none, undefined while that is not known. */
    linkOf: (key: string): BotLink | null | undefined => (q.data && (key in q.data || !(LINKS_MORE in q.data)) ? (q.data[key] ?? null) : undefined),
  };
}

/** The Bot's open tasks. With `uid` (the Bot's identity, from its view), the read is that Bot's own: a Bot made again under the
 *  same address starts with nothing read, never the tasks cached for the Bot before it. `sentAt`: sentOf. */
export function useDelegates(key: string | undefined, uid?: string) {
  const q = source.useQuery<Record<string, Delegate[]>, TaskParam>('delegates', taskParam(key ?? '', uid), on(key));
  return { ...q, delegates: key && q.data ? (q.data[key] ?? []) : [], sentAt: sentOf(q) };
}

/** Finished tasks one read (and one More) brings. */
export const FINISHED_PAGE = 10;
/** Pages the first opening reads (the newest ones), so a new finish across a page edge does not leave a nearly empty list. */
const FINISHED_FIRST_PAGES = 2;

export interface FinishedList {
  /** The Bot's finished tasks, from the agent's own count; undefined while that is unknown. */
  count: number | undefined;
  /** The finished tasks read so far, newest first, each once. Empty until opened. */
  rows: Delegate[];
  loading: boolean;
  /** A count or page read failed (rows already read stay). */
  error: boolean;
  /** Older finished tasks than the rows are left to read. */
  canMore: boolean;
  more: () => void;
  retry: () => void;
  /** Reads the count and the pages already read again now (a task just left the open list: it may be among them). */
  refresh: () => void;
  /** Every finished task is read, as the count says: the count and every page answered (each whole and its own, finishedPageOf),
   *  none on its way again, the last page reached, every page giving the same total as the count, and exactly that many distinct
   *  rows. Only then does a task not among the rows prove absent. */
  complete: boolean;
  /** No count or page read is on its way. */
  settled: boolean;
  /** When the oldest of its reads (the count, each page), as last answered, was SENT (ms; the fixtures: answered; 0 before any). */
  readAt: number;
}

/**
 * The Bot's finished tasks. The count is read whenever this is mounted (the Work tab); the tasks themselves only once `open`:
 * the newest pages first (the agent lists oldest first), and More reads the next older page, so every finished task is reachable.
 * With `uid` (the Bot's identity), every read is that Bot's own (useDelegates). With `runs` false (its computer does not run)
 * nothing is asked and what was read stays.
 */
export function useFinishedDelegates(key: string | undefined, open: boolean, uid?: string, runs = true): FinishedList {
  const there = key !== undefined && on(key).enabled;
  const enabled = there && runs;
  const countQ = source.useQuery<Record<string, number>, TaskParam>('delegatesClosedCount', taskParam(key ?? '', uid), { enabled });
  const count = key && countQ.data ? countQ.data[key] : undefined;
  // How many older pages the person asked for; another Bot (another address or identity), or closing the list, starts again.
  const bot = key === undefined ? undefined : `${key}|${uid ?? ''}`;
  const [asked, setAsked] = useState<{ bot: string | undefined; extra: number }>({ bot, extra: 0 });
  const extra = asked.bot === bot ? asked.extra : 0;
  useEffect(() => {
    if (!open) setAsked({ bot, extra: 0 });
  }, [open, bot]);
  const last = count ? Math.ceil(count / FINISHED_PAGE) : 0;
  const wanted = open && there ? Math.min(last, FINISHED_FIRST_PAGES + extra) : 0;
  const pages = Array.from({ length: wanted }, (_, i): FinishedPageParam => ({ key: key ?? '', page: last - i, ...(uid ? { uid } : {}) }));
  const qs = source.useQueries<Record<string, FinishedPage>, FinishedPageParam>('delegatesFinished', pages, { enabled: runs });
  const seen = new Set<string>();
  const rows = open && key
    ? qs.flatMap((q) => [...(q.data?.[key]?.rows ?? [])].reverse()).filter((d) => !seen.has(d.sessionId) && !!seen.add(d.sessionId))
    : [];
  const settled = !countQ.isFetching && qs.every((q) => !q.isFetching);
  return {
    count,
    rows,
    complete: open && key !== undefined && count !== undefined && !countQ.isError && settled && wanted === last
      && qs.every((q) => !q.isError && q.data?.[key]?.total === count) && rows.length === count,
    settled,
    // When the oldest of the reads it is made of (the count and every page) was sent: a page cached from before is not a read
    // made since, nor is one already out then.
    readAt: Math.min(sentOf(countQ), ...qs.map(sentOf)),
    loading: open && (countQ.isPending || qs.some((q) => q.isPending && q.fetchStatus !== 'idle')),
    error: open ? countQ.isError || qs.some((q) => q.isError) : false,
    canMore: open && last > wanted && qs.every((q) => q.data !== undefined),
    more: () => setAsked({ bot, extra: extra + 1 }),
    retry: () => {
      if (countQ.isError) void countQ.refetch();
      for (const q of qs) if (q.isError) void q.refetch();
    },
    refresh: () => {
      if (!enabled) return;
      void countQ.refetch();
      for (const q of qs) void q.refetch();
    },
  };
}

/** The log poll: its usual pace, and the safety read while the log's stream is live. */
export const LOG_POLL_MS = 5000;
export const LOG_POLL_LIVE_MS = 30000;

/** The Bot's log. With `stream` (the Bot pane), the log's stream wakes a read on each frame while the page is visible, and the
 *  poll slows to LOG_POLL_LIVE_MS while it is live; whenever it is not live the poll keeps LOG_POLL_MS. With `poll: false` (a
 *  tile off screen) the rows read stay and nothing is read again on a timer. */
export function useLog(key: string | undefined, o: { stream?: boolean; poll?: boolean } = {}) {
  // Whether the stream is open, per Bot: on a switch the last Bot's open stream is not this one's (its closing says false
  // for the last Bot only).
  const [liveOf, setLiveOf] = useState<{ key: string | undefined; on: boolean }>({ key, on: false });
  const live = liveOf.key === key && liveOf.on;
  const setLive = useCallback((on: boolean) => setLiveOf({ key, on }), [key]);
  const q = source.useQuery<Record<string, LogPage>, string>('log', key ?? '', { ...on(key), quiet: true, refetchInterval: o.poll === false ? false : live ? LOG_POLL_LIVE_MS : LOG_POLL_MS });
  const page = key && q.data ? q.data[key] : undefined;
  const view = source.useQuery<Record<string, BotView>, string>('view', key ?? '', { enabled: false });
  useLogStream(o.stream ? key : undefined, page, q.refetch, view.refetch, setLive);
  // `live`: the log's stream is open now (the pane's activity line says when one that was open stays down).
  return { ...q, page, live };
}

function useHostVisible(): boolean {
  const [v, setV] = useState(() => hostEnv().visible());
  useEffect(() => hostEnv().onVisibilityChange(() => setV(hostEnv().visible())), []);
  return v;
}

/** The seq a stream resumes after: the newest row the page holds (0 for none: an empty log replays nothing). */
const sinceOf = (page: LogPage | undefined): number => (page ? page.rows.reduce((m, r) => (r.seq > m ? r.seq : m), 0) : 0);

/** One budgeted stream (rank 'bot', the first cut) per Bot pane, held while the page is visible and the log was read once (its
 *  cursor is known). Closed, and the slot released, on unmount, when the page is hidden or the Bot changes. */
function useLogStream(key: string | undefined, page: LogPage | undefined, readLog: () => Promise<unknown>, readView: () => Promise<unknown>, setLive: (v: boolean) => void): void {
  const visible = useHostVisible();
  const read = useRef({ page, readLog, readView });
  useEffect(() => {
    read.current = { page, readLog, readView };
  });
  const ready = key !== undefined && page !== undefined && visible && !fixtureModeActive() && on(key).enabled;
  useEffect(() => {
    if (!ready || key === undefined) return;
    const call = botCall(key);
    const w = startLogWaker({
      open: (h) =>
        budgetedStream(
          ROUTES.logStream,
          { ...call, query: { since: sinceOf(read.current.page) }, onEvent: (name) => h.onEvent(name), onState: h.onState },
          { key: `botlog:${call.realm ?? ''}/${call.params.id}`, rank: 'bot' },
        ),
      readLog: () => read.current.readLog(),
      // A `state` frame (the Bot changed): its view, and core's approval reads while they show this Bot waiting
      // (refreshWaitingBot: nothing while none does, a load already out is joined), so the Board and the badge follow.
      readView: () => { refreshWaitingBot(key); return read.current.readView(); },
      onLive: setLive,
    });
    return () => {
      w.close();
      setLive(false);
    };
  }, [ready, key, setLive]);
}

/** An archive page's params: the Bot, and the seq the page ends before (absent: the newest page). */
export type ArchiveParam = { key: string; before?: number };
/** The before an archive's newest page asks: past any row (the agent clamps it to the newest row + 1). */
const ARCHIVE_NEWEST = Number.MAX_SAFE_INTEGER;
/** The key an archive page is held under: one per Bot and page. */
export const archiveKey = (key: string, before: number | undefined): string => `${key}|${before ?? ''}`;

/** One page of the Bot's archive, read only while `enabled` (its drawer is open). */
export function useArchive(key: string | undefined, before: number | undefined, enabled: boolean) {
  const q = source.useQuery<Record<string, LogPage>, ArchiveParam>('archive', { key: key ?? '', ...(before !== undefined ? { before } : {}) }, { enabled: enabled && on(key).enabled });
  return { ...q, page: key && q.data ? q.data[archiveKey(key, before)] : undefined };
}

export type OlderLog = { rows: LogRow[]; hasOlder: boolean };

/** The page of messages before `before` (read only; the log shows them above what it already holds). */
export const useLoadOlder = (botKey: string | undefined) =>
  useChange<OlderLog, { before: number }>(
    'loadOlder',
    async (v: { botKey: string; before: number }) => {
      const p = logOf(await api(ROUTES.log, { ...botCall(v.botKey), query: { before: v.before, limit: 100 } }));
      return { rows: p.rows, hasOlder: p.hasOlder };
    },
    [],
    { botKey },
  );

function setupOf(raw: unknown): ChannelSetup | undefined {
  const o = obj(raw);
  const kind = str(o?.kind);
  if (!o || (kind !== 'telegram' && kind !== 'slack' && kind !== 'discord')) return undefined;
  return { kind, steps: strs(o.steps), needs: strs(o.needs), available: o.available === true, manifest: str(o.manifest) };
}

/** The steps to get a chat app's credentials; read only while `enabled` (the form shows them). */
export function useChannelSetup(key: string | undefined, kind: ChannelKind, enabled: boolean) {
  const q = source.useQuery<Record<string, ChannelSetup | null>, { key: string; kind: ChannelKind }>('channelSetup', { key: key ?? '', kind }, { enabled: enabled && on(key).enabled });
  const setup = key && q.data ? q.data[key] : undefined;
  return { ...q, setup: setup && setup.kind === kind ? setup : undefined };
}

export function useChannels(key: string | undefined) {
  const q = source.useQuery<Record<string, { channels: Channel[] }>, string>('channels', key ?? '', { ...on(key), quiet: true });
  const sq = source.useQuery<Record<string, ChannelSettings>, string>('channelSettings', key ?? '', { ...on(key), quiet: true });
  // `settings` stays undefined until the Bot's own setting was read: "not paused" is never assumed.
  return { ...q, chat: key && q.data ? { channels: q.data[key]?.channels ?? [], settings: sq.data?.[key] } : undefined };
}

// ── changes ─────────────────────────────────────────────────────────────────────────
// Each change returns the change outcome (done | pending | failed | not_sent | stale). A pending
// change is never sent again: the page shows "may have gone through", reads back, and only then
// offers the action again (useLockedChange; under fixtures the fixture mutation answers).

export type RunOutcome = 'idle' | 'running' | OutcomeKind;

/** One send core holds as "may have gone through" (core held()): its identity (the lockKey value) and its hold token. */
export interface HeldSend {
  readonly identity: unknown;
  readonly hold: string;
}

/** The identity of the attempt a Change's banner shows: the hold tokens of the sends core holds for it now (one string,
 *  equal across redraws while the same sends are held; another send held in their place makes another). The kit
 *  OutcomeBanner's Stop tracking question belongs to it (`attempt`). Undefined in fixture mode (core holds none). */
export function heldAttempt(c: { held?: () => ReadonlyArray<HeldSend> | undefined }): string | undefined {
  const h = typeof c.held === 'function' ? c.held() : undefined;
  return h ? h.map((x) => x.hold).join(' ') : undefined;
}

export interface Change<T, V> {
  /** `cancelled`: the person cancelled the 2FA code prompt (outcome not_sent): nothing to say, the form stays as it was. */
  run: (vars: V) => Promise<{ outcome: OutcomeKind; data?: T; code?: string; details?: Readonly<Record<string, unknown>>; cancelled?: true }>;
  outcome: RunOutcome;
  data: T | undefined;
  code: string | undefined;
  /** A definite refusal's details (the agent's error details) and the request id this send used. */
  details: Readonly<Record<string, unknown>> | undefined;
  idem: string | undefined;
  running: boolean;
  /** The last held send was proved applied by a read-back, the one core runs right after the lost answer or a Check
   *  again: its answer never arrived (a lost one-time secret stays lost). Cleared by the next press or reset. */
  proved?: boolean;
  /** After pending: re-read the state; the action is offered again afterwards. */
  /** true only when the read proved the outcome (the lock was freed). */
  readBack: () => Promise<boolean>;
  /** "May have gone through", acknowledged: frees without proof the sends shown when it was rendered (the person was
   *  warned; the kit warning keeps the Dismiss it opened with), each by its token, never one held after them. */
  dismiss: () => void;
  /** The sends core holds for this change in the current scope, read now: what dismiss() would free, each with its
   *  identity (createBot: { computerId }) and that very send's hold token. Fixture mode holds none: undefined. */
  held: () => ReadonlyArray<HeldSend> | undefined;
  /** The warned Dismiss of exactly `rows`, the sends a warning showed when it armed: each frees only its own send,
   *  never one held after it or under another identity. true when every row was freed, and the hook's own outcome
   *  is idle again; false when one was freed or replaced since (nothing of it is touched). */
  dismissShown: (rows: ReadonlyArray<HeldSend>) => Promise<boolean>;
  /** A fresh form's idle outcome. Never while the change is running (its answer lands as it comes, in fixture mode
   *  too) or may have gone through: those stay shown as they are. */
  reset: () => void;
}

/** The channel-wide settings as the agent reports them: the value that applies (`effective`), else the Bot's own. */
export function channelSettingsOf(raw: unknown): ChannelSettings {
  const o = obj(raw) ?? {};
  const set = obj(o.settings) ?? {};
  const eff = obj(o.effective) ?? {};
  const val = (name: string): unknown => obj(eff[name])?.value ?? set[name];
  return { ok: typeof obj(eff.channels_paused)?.value === 'boolean', paused: val('channels_paused') === true, maxChannels: num(val('max_channels')), rateBotPerDay: num(val('rate_bot_per_day')), view: settingsViewOf(o) };
}

/**
 * The read keys of this page's source a change shows its effect in. A change of one computer's Bot is
 * released only by reads of that computer (a read that names no computer, such as a link list, counts):
 * a read of another computer must not lift its lock.
 */
export const readsOf = (keys: readonly string[], computerId?: string) => sourceReads('bots', keys, computerId ? { computer: computerId } : {});

type Ctx = Record<string, unknown>;
// A live send: the vars (with the hook's context merged in) and the idempotency key → the answer, selected.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Send = (v: any, idem: string) => Promise<unknown>;

/** The change's lock id: it survives a remount, and one Bot's pending change never holds another Bot's. */
// A change that is held per task carries the task in its id: another task's hold is not this one's pending state, and a dismiss frees only its own.
// A create carries its computer (useCreateBot) the same way: another computer's held create is not this one's.
// `slot`: an operation shown on its own (the Auto-approve pill's save beside Settings', a link delete beside the Bot's actions)
// is its own change: its own pending state, sender and Dismiss, never the other banner's.
export const changeId = (key: string, ctx: Record<string, unknown>): string => `bots.${key}.${String(ctx.botKey ?? ctx.linkId ?? ctx.computerId ?? '')}${typeof ctx.sessionId === 'string' && ctx.sessionId !== '' ? `.${ctx.sessionId}` : ''}${typeof ctx.slot === 'string' && ctx.slot !== '' ? `.${ctx.slot}` : ''}`;

const isLinkDelete = (identity: unknown): boolean => obj(identity)?.action === 'deleteLink';
/** The Auto-approve pill's save: the one field, no rules (LOCK_KEYS.saveSettings; Settings' Behaviour save carries more fields). */
const isAutoSave = (identity: unknown): boolean => {
  const o = obj(identity);
  return o?.fields === 'yolo' && o.rules === false;
};
/** The save of a thinking level alone, as the message box sends it (slot "think"). Settings can send the same, and shows it too. */
const LEVEL_FIELDS: readonly unknown[] = ['effort', 'worker_thinking', 'worker_delegated_effort'];
const isLevelSave = (identity: unknown): boolean => {
  const o = obj(identity);
  return LEVEL_FIELDS.includes(o?.fields) && o?.rules === false;
};
/** The save of the Files settings alone, as "+" sends it to turn them on (slot "files"). Settings can send the same, and shows it too. */
const isFilesSave = (identity: unknown): boolean => {
  const o = obj(identity);
  return o?.fields === 'files' && o.rules === false;
};

/**
 * Operations of one change shown on their own (ctx.slot): the Auto-approve pill's save beside Settings', a link's delete
 * beside the Bot's actions. They are ONE core change (coreId: one lock id, sender and stored record, the id every build
 * filed them under), so core admits, refuses, reads back and frees them in its own store-lock turn whichever control or
 * build sent them: a hold a previous build left is simply this build's hold. What differs is what each control SHOWS
 * and may free: the held and running sends whose recorded identity is its own (`shows`). `none`: a control bound to
 * nothing (a link delete with no link id) shows nothing and sends nothing. undefined: the change has no such split.
 */
export function holdView(key: string, ctx: Record<string, unknown>): { shows: (identity: unknown) => boolean; none?: true } | undefined {
  const slot = typeof ctx.slot === 'string' ? ctx.slot : '';
  if (key === 'saveSettings') return slot === 'auto' ? { shows: isAutoSave } : slot === 'think' ? { shows: isLevelSave } : slot === 'files' ? { shows: isFilesSave } : { shows: (i) => !isAutoSave(i) };
  if (key === 'botAction') {
    // Every link delete of the Bot (useHeldLinkDeletes): read only.
    if (slot === 'links') return { shows: isLinkDelete, none: true };
    if (slot.startsWith('link.')) {
      const linkId = slot.slice('link.'.length);
      return linkId === '' ? { shows: () => false, none: true } : { shows: (i) => isLinkDelete(i) && obj(i)?.linkId === linkId };
    }
    return { shows: (i) => !isLinkDelete(i) };
  }
  return undefined;
}
/** The id of the core change (lock, sender, stored holds) behind a hook's change id: the same without its slot (holdView). */
export const coreChangeId = (key: string, ctx: Record<string, unknown>): string => changeId(key, { ...ctx, slot: undefined });

/**
 * What a change shows: the core lock decides pending and running (every mount of the same change sees
 * them, so a remount during a send still reads "running"); the hook's own state shows the rest.
 */
export function shownOutcome(live: boolean, lock: 'free' | 'running' | 'pending', local: RunOutcome): RunOutcome {
  if (!live) return local;
  if (lock === 'pending') return 'pending';
  if (lock === 'running') return 'running';
  // A free lock holds nothing here: a local "may have gone through" was proven by a read-back (core's own, after the
  // send), dismissed elsewhere, or belongs to another realm's lock. It is never shown over a free lock.
  return local === 'running' || local === 'pending' ? 'idle' : local;
}

/**
 * What makes two presses the same create: the Bot, link or key's owner, never the typed name, label or token.
 * While one may have gone through, a press with other text is refused too (core's lockKey).
 */
/** The chat app changes that write its `enabled` (see LOCK_KEYS.channelChange). */
const ENABLED_WRITERS: ReadonlySet<string> = new Set(['restart', 'enable', 'disable', 'webhookRemove']);

export const LOCK_KEYS: Readonly<Record<string, (v: Record<string, unknown>) => unknown>> = {
  createBot: (v) => ({ computerId: v.computerId }),
  createLink: (v) => ({ botKey: v.botKey }),
  mintKey: (v) => ({ linkId: v.linkId }),
  // One unresolved change per app, action and person or chat (ids only: never a name, a code or a token).
  // Every change that writes the app's `enabled` (a restart's pause and resume, enable, disable, the webhook removal's enable)
  // shares one lock per app: a restart's resume can never land after another sender's disable, nor the reverse.
  channelChange: (v) => ({ botKey: v.botKey, action: ENABLED_WRITERS.has(String(v.action)) ? 'enabled' : v.action, channelId: v.channelId, target: v.target ?? '' }),
  // Which section's fields (their names, never their text) and whether the rules go with it: one unresolved save per section.
  saveSettings: (v) => ({ botKey: v.botKey, fields: Object.keys((v.patch as object | undefined) ?? {}).sort().join(','), rules: Array.isArray(v.rules) }),
  rotateKey: (v) => ({ linkId: v.linkId, keyId: v.keyId }),
  keyChange: (v) => ({ linkId: v.linkId, keyId: v.keyId, action: v.action }),
  // One unresolved pause or resume per Bot, whichever way it went: a Resume must not pass a held Pause. What the press wanted is in its identity.
  channelsPause: (v) => ({ botKey: v.botKey }),
  // One unresolved revoke-all per link.
  keyRevokeAll: (v) => ({ linkId: v.linkId }),
  // One unresolved stop per task (ids only): a second stop of it, with or without closing, waits for the first to be read back.
  stopDelegate: (v) => ({ botKey: v.botKey, sessionId: v.sessionId }),
  // One unresolved message per task (ids only, never the text): a second one to it, whatever it says, waits for the first to be settled.
  sendMessage: (v) => ({ botKey: v.botKey, sessionId: v.sessionId }),
  decideGate: (v) => ({ gate: (v.gate as { id?: string } | null)?.id ?? '', generation: (v.gate as { generation?: number } | null)?.generation ?? 0, botKey: v.botKey }),
  // One unresolved action per Bot (a link's delete: per link; a resume: per computer), ids only (parts/proofs.ts botAction).
  botAction: (v) => BOT_PROOFS.botAction.lockKey(v),
};

/** What a held change records as its identity for `proves` when that is more than its lock key (ids and wanted states, never typed text or a secret). */
export const IDENTITIES: Readonly<Record<string, (v: Record<string, unknown>) => unknown>> = {
  // Which Bot the create made if it went through, and whether a link was asked for with it. Only for a press that knew the computer
  // did not list that Bot yet: else a Bot of that name in a later read is no proof (PROVES.createBot).
  createBot: (v) => ({ computerId: v.computerId, ...(v.unlisted === true && str(v.realm) !== '' ? { botKey: botKey(str(v.computerId), str(v.realm), botIdFromName(str(v.name))), link: v.withLink === true } : {}) }),
  channelsPause: (v) => ({ botKey: v.botKey, uid: v.uid, paused: v.paused }),
  // Its lock key and, for an answer about one group, what it was: the chat's own row shows it (PROVES.channelChange).
  channelChange: (v) => ({ ...(LOCK_KEYS.channelChange as (x: Record<string, unknown>) => Record<string, unknown>)(v), ...(v.action === 'chatFeed' || v.action === 'chatApprove' ? { feedAnswer: v.feedAnswer } : {}) }),
  // What the stop wanted: the proof needs to know whether it closes the task.
  stopDelegate: (v) => ({ botKey: v.botKey, sessionId: v.sessionId, close: v.close === true }),
  // What the action was and the baseline its press saw (a resume: the paused count), ids and counts only.
  botAction: (v) => BOT_PROOFS.botAction.identity(v),
  // A key's pause, resume, revoke or edit (an edit: digests of the fields it sent); a mint: digests of its fields and the
  // key ids the press saw (parts/proofs.ts keyChange, mintKey).
  keyChange: (v) => BOT_PROOFS.keyChange.identity(v),
  mintKey: (v) => BOT_PROOFS.mintKey.identity(v),
  // A settings save: its lock key (holdView tells the Auto-approve pill's save by it) and, under `proof`, what the save sent
  // (parts/proofs.ts saveSettings: the Bot's uid, the revision its press saw, the fields' values or digests).
  saveSettings: (v) => ({ ...(LOCK_KEYS.saveSettings as (x: Record<string, unknown>) => Record<string, unknown>)(v), proof: BOT_PROOFS.saveSettings.identity(v), ...(obj(v.patch)?.files ? { files: obj(v.patch)?.files, uid: v.uid, revision: v.revision } : {}) }),
};

/** A Runs on save (Settings > Runs on: backend and delegated_model, and with a switch to a Hoody AI model the model too) as its held
 *  identity records it; null for any other save. */
function runsOnlyProof(identity: unknown): Record<string, unknown> | null {
  const p = obj(obj(identity)?.proof);
  if (!p || (p.leadBackend === null && p.leadModel === null && (p.leadAgent ?? null) === null)) return null;
  const others = ['name', 'role', 'instructions', 'yolo', 'guardrailCheck', 'allowedComputers', 'allowedAgents', 'rules', 'workerBackend', 'workerAllowed', 'workerAgent', 'workerModel'];
  return others.every((k) => p[k] === null) && (p.parallelMode ?? null) === null && (p.parallelMax ?? null) === null && (p.workerFollow ?? null) === null && (p.options ?? null) === null ? p : null;
}

/** Whether a held save is the switch to Hoody Free (the plan card's press, or the same pick in Settings). `model`: the Bot's ordinary model
 *  as read, which a switch that sends none keeps. */
export function isFreeSwitch(identity: unknown, model: string): boolean {
  const p = runsOnlyProof(identity);
  return p?.leadBackend === 'llm' && (p.model ?? model) === DEFAULT_MODEL;
}

/** A Helpers save that sent only the parallel-helpers pair (Settings > Helpers, helpers inside a task), as its held identity records it; null for any other save. */
function parallelOnlyProof(identity: unknown): Record<string, unknown> | null {
  const p = obj(obj(identity)?.proof);
  if (!p || ((p.parallelMode ?? null) === null && (p.parallelMax ?? null) === null)) return null;
  const others = ['name', 'role', 'instructions', 'model', 'yolo', 'guardrailCheck', 'allowedComputers', 'allowedAgents', 'rules', 'workerBackend', 'workerAllowed', 'workerAgent', 'workerModel', 'leadBackend', 'leadModel'];
  return others.every((k) => p[k] === null) && (p.leadAgent ?? null) === null && (p.workerFollow ?? null) === null && (p.options ?? null) === null ? p : null;
}

/** A Behaviour save that sent only settings for programs (parts/proofs.ts PROGRAM), as its held identity records it; null for any other save. */
function programOnlyProof(identity: unknown): Record<string, unknown> | null {
  const p = obj(obj(identity)?.proof);
  if (!p || !obj(p.program)) return null;
  return Object.entries(p).every(([k, v]) => k === 'program' || k === 'botKey' || k === 'uid' || k === 'revision' || (v ?? null) === null) ? p : null;
}

/** The 'link' read-back answers ({ [botKey]: BotLink | null }) as the link index the key proofs read (parts/proofs.ts
 *  LinkIndex): every link listed, never  (one link's read is no whole list). A malformed link is left out. */
export function linkIndexOf(answers: readonly unknown[]): { complete: false; links: unknown[] } {
  const links: unknown[] = [];
  for (const a of answers) {
    if (!a || typeof a !== 'object') continue;
    for (const l of Object.values(a as Record<string, BotLink | null>)) {
      if (!l || typeof l !== 'object' || typeof l.id !== 'string' || !Array.isArray(l.keys)) continue;
      // The keys as the wire gave them (LinkKey.proof): one the answer did not fully give makes the link's key list unknown.
      const facts = l.keys.map((k) => k.proof);
      // Two rows under one id do not say which is the key: that list is unknown too.
      const known = l.keysKnown === true && facts.every((f): f is KeyFacts => !!f) && uniqueKeyIds(facts as KeyFacts[]);
      links.push({
        id: l.id, botKey: '', botUid: '', label: l.label, ownerEnabled: l.ownerEnabled, cors: l.cors,
        limits: Object.fromEntries(Object.entries(l.limits ?? {}).filter(([, n]) => typeof n === 'number')),
        keysKnown: known,
        keys: known ? (facts as KeyFacts[]) : [],
      });
    }
  }
  return { complete: false, links };
}

/**
 * The Bot action proof's read 0 (parts/proofs.ts botAction: a computer's own Bots list) from what a read-back fetched: each list
 * as the proof takes it, named by the computer it was read from. A list that did not carry its counts is not `ok`: its paused
 * count may be a default, never a fact.
 */
export function listProofAnswers(answers: readonly unknown[]): readonly unknown[] {
  const out: unknown[] = [];
  for (const a of answers) {
    if (!a || typeof a !== 'object') continue;
    const l = a as Partial<BotList>;
    if (!Array.isArray(l.items) || typeof l.computerId !== 'string' || l.computerId === '') continue;
    const computerId = l.computerId;
    const ok = l.counted === true && rawListOk({ items: l.items, meta: { total: l.items.length }, suspended_count: l.suspended });
    out.push({ ok, computerId, rows: ok ? l.items.map((b) => { const r = rowOf(b as Raw, computerId); return { key: r.key, id: r.id, uid: r.uid, name: r.name, computerId }; }) : [], suspended: l.suspended, hasMore: l.hasMore });
  }
  return out;
}

/**
 * The stop proof's answers (parts/proofs.ts stopDelegate: read 0 the open list, read 1 the closed pages) from the one list a read-back
 * gives. Provenance is the key, never the rows: the open list is the Bot's own answer (`<bot>`), the closed pages are the proof read's
 * answers (`closed:<bot>`). A closed row in the open list is no closed-list proof, and another Bot's answers carry another key.
 */
export function stopProofAnswers(botKey: string, answers: readonly unknown[]): readonly (readonly unknown[])[] {
  const open: unknown[] = [];
  const closed: unknown[] = [];
  const rowsOf = (v: unknown): unknown[] | undefined => (Array.isArray(v) ? v : undefined);
  const facts = (rows: unknown[]): unknown[] => rows.map((d) => (d && typeof d === 'object' ? { sessionId: (d as Delegate).sessionId, state: (d as Delegate).state, idle: (d as Delegate).idle === true } : d));
  for (const a of answers) {
    if (!a || typeof a !== 'object') continue;
    const r = a as Record<string, unknown>;
    const proof = rowsOf(r[`closed:${botKey}`]);
    const mine = rowsOf(r[botKey]);
    if (proof) closed.push({ [botKey]: facts(proof) });
    else if (mine) open.push({ [botKey]: facts(mine) });
  }
  return [open, closed];
}

/** What a fresh read proves about a change nobody got an answer to (no proof: only a dismiss frees it). */
export const PROVES: Readonly<Record<string, (identity: unknown, answers: readonly (readonly unknown[])[]) => 'applied' | undefined>> = {
  // A create stuck as unknown is applied once that computer's own list shows the Bot, which it did not at the press (IDENTITIES.createBot).
  // A list without it proves nothing: the create may still arrive.
  createBot: (identity, answers) => {
    const id = identity as { computerId?: unknown; botKey?: unknown } | null;
    if (typeof id?.botKey !== 'string') return undefined;
    const lists = listProofAnswers(answers[0] ?? []) as ReadonlyArray<{ ok: boolean; computerId: string; rows: ReadonlyArray<{ key: string }> }>;
    return lists.some((l) => l.ok && l.computerId === id.computerId && l.rows.some((r) => r.key === id.botKey)) ? 'applied' : undefined;
  },
  // Revoke-all stuck as unknown is applied once the link is listed whole (its keys known) with no key left. A key minted since
  // shows as a key: that stays unknown, never a false "applied". The link is looked for in every list the read-back fetched
  // (KEY_REVOKE_ALL_READS: the account's page, and a computer's own list for a link past that page).
  keyRevokeAll: (identity, answers) => {
    const id = identity as { linkId?: string } | null;
    if (!id?.linkId) return undefined;
    for (const a of answers[0] ?? []) {
      if (!a || typeof a !== 'object') continue;
      for (const l of Object.values(a as Record<string, BotLink | null>)) {
        if (l && l.id === id.linkId) return l.keysKnown && l.keys.length === 0 ? 'applied' : undefined;
      }
    }
    return undefined;
  },
  // An approval of a chat, or the answer about a Feed, stuck as unknown is applied once the chat's own row shows it. Each is offered only
  // while the row says otherwise. The other chat app changes have no read wired here.
  channelChange: (identity, answers) => {
    const id = identity as { botKey?: string; action?: string; channelId?: string; target?: string; feedAnswer?: string } | null;
    if (!id?.botKey || !id.target || (id.action !== 'chatFeed' && id.action !== 'chatApprove')) return undefined;
    const channels = (answers[0] ?? []).flatMap((a) => arr(obj(obj(a)?.[id.botKey as string])?.channels)) as Channel[];
    const row = channels.find((c) => c.id === id.channelId)?.chatRows?.find((x) => x.id === id.target);
    if (!row || (id.action === 'chatFeed' && id.feedAnswer === undefined)) return undefined;
    return (id.action === 'chatFeed' || row.state === 'approved') && (id.feedAnswer === undefined || row.feedAnswer === id.feedAnswer) ? 'applied' : undefined;
  },
  // A pause or resume stuck as unknown is applied once the settings read shows the wanted state of the SAME Bot: the view read
  // of that refresh must show the uid the press carried (a Bot deleted and made again under the same name is another Bot).
  channelsPause: (identity, answers) => {
    const id = identity as { botKey?: string; uid?: string; paused?: boolean } | null;
    if (!id?.botKey || !id.uid || typeof id.paused !== 'boolean') return undefined;
    // One refresh answers every read of the change in one list (settings, chat apps, view): tell them apart by what they carry.
    const mine = (answers[0] ?? []).map((a) => (a && typeof a === 'object' ? (a as Record<string, unknown>)[id.botKey as string] : undefined)).filter((x): x is Record<string, unknown> => !!x && typeof x === 'object');
    // The view must be this Bot's own: its id is the key's id (a view without an id, or with another one, is no proof) and its uid the press's.
    const botId = parseBotKey(id.botKey)?.id;
    if (!botId || !mine.some((x) => x.id === botId && x.uid === id.uid)) return undefined;
    const st = mine.find((x) => typeof x.paused === 'boolean' && x.ok === true);
    return st && st.paused === id.paused ? 'applied' : undefined;
  },
  // A stop stuck as unknown is applied only on a positive read: the task listed closed (any page of the closed list), or, for a stop that
  // does not close it, an idle open task. A task missing from the open list proves nothing (parts/proofs.ts stopDelegate).
  stopDelegate: (identity, answers) => {
    const id = identity as { botKey?: unknown } | null;
    if (!id || typeof id.botKey !== 'string') return undefined;
    const p = BOT_PROOFS.stopDelegate;
    return p.proves(p.identity(id as Record<string, unknown>), stopProofAnswers(id.botKey, answers[0] ?? [])) === 'applied' ? 'applied' : undefined;
  },
  // A resume of a computer's paused Bots stuck as unknown is applied once that computer's own list counts none paused, and only
  // for a press that saw some (parts/proofs.ts botAction). The other Bot actions have no read wired here: a warned Dismiss frees them.
  botAction: (identity, answers) => {
    if ((identity as { action?: unknown } | null)?.action !== 'resume') return undefined;
    return BOT_PROOFS.botAction.proves(identity, [listProofAnswers(answers[0] ?? [])]) === 'applied' ? 'applied' : undefined;
  },
  // A key change or a mint stuck as unknown is applied on the link's fresh read (parts/proofs.ts keyChange, mintKey): the key
  // listed in the wanted state, gone from a known key list, or a new key the press did not see with the fields it set.
  keyChange: (identity, answers) => (BOT_PROOFS.keyChange.proves(identity, [[linkIndexOf(answers[0] ?? [])]]) === 'applied' ? 'applied' : undefined),
  mintKey: (identity, answers) => (BOT_PROOFS.mintKey.proves(identity, [[linkIndexOf(answers[0] ?? [])]]) === 'applied' ? 'applied' : undefined),
  // A Runs on save stuck as unknown is applied once a fresh view of the same Bot (its id and the press's uid, a raw view that
  // carried every field: `ok`) shows the backend and model it sent at a revision above the one its press saw (parts/proofs.ts
  // saveSettings); so is a save that sent only the parallel-helpers pair or only settings for programs, once such a view shows them. The other
  // sections' saves have no read wired here: a warned Dismiss frees them.
  saveSettings: (identity, answers) => {
    const held = obj(identity);
    const patch = obj(held?.files);
    if (patch && typeof held?.botKey === 'string' && typeof held.uid === 'string' && typeof held.revision === 'number') {
      const key = held.botKey;
      const id = parseBotKey(key)?.id;
      return id && (answers[0] ?? []).some((answer) => {
        const now = obj(obj(answer)?.[key]);
        return now?.id === id && now.uid === held.uid && typeof now.guardrailRevision === 'number' &&
          now.guardrailRevision > (held.revision as number) && filePolicyKept(filePolicyOf(now.files), patch);
      }) ? 'applied' : undefined;
    }
    const p = runsOnlyProof(identity) ?? parallelOnlyProof(identity) ?? programOnlyProof(identity);
    return p && BOT_PROOFS.saveSettings.proves(p, [answers[0] ?? []]) === 'applied' ? 'applied' : undefined;
  },
  // A gate decision stuck as unknown is applied once the Bot's view no longer shows that gate.
  decideGate: (identity, answers) => {
    const id = identity as { gate?: string; generation?: number; botKey?: string } | null;
    if (!id?.botKey || !id.gate) return undefined;
    const views = (answers[0] ?? []).flatMap((a) => (a && typeof a === 'object' ? [(a as Record<string, BotView>)[id.botKey as string]] : []));
    const v = views.find((x) => x !== undefined);
    if (!v) return undefined;
    return v.gate && v.gate.id === id.gate && v.gate.generation === id.generation ? undefined : 'applied';
  },
};

/** Fixture mode only: a state's answer is fixed data, but some live changes answer by what was sent. These shape the fixed
 *  answer by the call's vars as the live change would, so a fixture page never shows what the live one cannot. */
const FIXTURE_SHAPE: Partial<Record<string, (data: unknown, vars: Record<string, unknown>) => unknown>> = {
  // createBotFlow stops after the Bot when the link switch is off: no link, no key (the drawer once said Link and
  // Key were skipped while it showed a key and an address). The Bot has the name that was sent.
  createBot: (data, vars) => {
    const d = data as NewBotResult | undefined;
    const v = vars as unknown as NewBotVars;
    // The answer names the Bot that was asked for, which the sample has from then on.
    const made = d?.state === 'done' && str(v.name) !== '' ? sampleMakes({
      id: botIdFromName(v.name), name: v.name, computerId: v.computerId, instructions: v.instructions, yolo: v.yolo, withLink: v.withLink, effort: v.effort ?? '',
      model: v.claude ? plan.specOfLead({ backend: 'acp', model: v.claude.model, ...(v.agy ? { agent: 'antigravity' as const } : {}) }, '') : v.model,
    }) : null;
    return d && { ...d, ...(made ? { botKey: made.botKey, link: made.link } : {}), name: str(vars.name) || d.name, ...(vars.withLink === false && d.state === 'done' ? { link: null, secret: null } : {}) };
  },
};

/** Let a Bot at its limit for today go on, up to the amount the person was shown. The agent takes it once. */
export const useContinueSpend = (c: { botKey: string; uid: string }) =>
  useChange<{ continued: boolean }, { allowed: number; resetsAt: string }>(
    'continueSpend',
    async (v: { botKey: string; uid: string; allowed: number; resetsAt: string }) => {
      const raw = await api(ROUTES.continueSpend, { ...botCall(v.botKey), query: botQuery({ uid: v.uid }), body: { allowed_usd: v.allowed, resets_at: v.resetsAt } });
      return { continued: asObj(raw)?.continued === true };
    },
    ['view', 'bots', 'computerBots', 'log'],
    { ...c },
  );

/** The changes whose answer holds a secret (a new or rotated key's, a new Bot's first key). Their hook keeps that answer
 *  only for the change on screen: a slot whose id the hook has left keeps its outcome and nothing else (useChange), and
 *  core's lock keeps no copy of it (LockedOptions.secret: its `last` holds no `data`). */
const SECRET_ANSWERS: ReadonlySet<string> = new Set(['mintKey', 'rotateKey', 'createBot']);

/** What a cancelled 2FA prompt leaves: the hook's state as it was before the press (an earlier outcome or secret stays
 *  shown), and the caller told nothing was sent by the person's own choice (core's LockedResult.cancelled). */
export function afterCancel<S>(before: S): { state: S; answer: { outcome: 'not_sent'; cancelled: true } } {
  return { state: before, answer: { outcome: 'not_sent', cancelled: true } };
}

/** Link changes that can end permissions, whether answered directly or confirmed by a read. */
async function refreshLinkPeers(key: string, vars: Ctx, press: PressCtx): Promise<void> {
  if (key !== 'panic' && key !== 'keyRevokeAll' && key !== 'repoint' && !(key === 'botAction' && isLinkDelete(vars))) return;
  const linkId = str(vars.linkId);
  if (!linkId) return;
  const { refreshPeersAfterLinkChange } = await import('./peers.data');
  if (alive(press)) refreshPeersAfterLinkChange(linkId, str(vars.peerBotKey ?? vars.botKey));
}

function useChange<T, V = void>(key: string, send: Send, reads: readonly string[] | ((k: readonly unknown[]) => boolean), ctx: Ctx = {}, fixtureReads: ReadonlyArray<{ refetch: () => unknown }> = []): Change<T, V> {
  const m = source.useMutation<T, unknown>(key);
  const id = changeId(key, ctx);
  // What the read-back reads: the change's read names (only this Bot's computer's, for a change keyed by Bot, and only the create's own
  // computer's), or the caller's own predicate (keyRevokeAllReads). Another computer's list cannot hold the Bot; one that does not
  // answer could only fail the read-back.
  const on = parseBotKey(typeof ctx.botKey === 'string' ? ctx.botKey : undefined)?.computerId ?? (key === 'createBot' ? str(ctx.computerId) || undefined : undefined);
  const readPred = typeof reads === 'function' ? reads : readsOf(reads, on);
  const lockOpts = { realm: true, quietCancel: true, ...(LOCK_KEYS[key] ? { lockKey: LOCK_KEYS[key] as (v: unknown) => unknown } : {}), ...(IDENTITIES[key] ? { identity: IDENTITIES[key] as (v: unknown) => unknown } : {}), ...(PROVES[key] ? { proves: PROVES[key] } : {}), ...(SECRET_ANSWERS.has(key) ? { secret: true } : {}) };
  // The core change is the id without its slot: a slot's operation and its neighbour are one lock, shown apart (holdView).
  const view = holdView(key, ctx);
  const locked = useLockedChange<unknown, T>(send as (v: unknown, idem: string) => Promise<T>, [readPred], coreChangeId(key, ctx), lockOpts);
  // held() and sending() are read on a render: a hold made or freed (here, another mount, another tab) renders again.
  useChangesVersion();
  // The hook's own outcome, one slot per change id (`byId`; `at` is the id on screen). The pane stays mounted across a Bot
  // change, so a hook keyed by Bot or link gets another id then: the new id shows its own slot (idle at first, never the
  // last Bot's outcome), and the left slot is kept, so what only the hook knows (a guardrails save whose rules may have gone
  // through, a fixture pending) shows again when its Bot comes back. Every write goes to the slot of the render that made
  // it: a run's late answer lands in its own change's slot, never in the one on screen. A slot of a SECRET_ANSWERS change
  // keeps only its outcome once it is not on screen (left, or answered after the switch): a key is never held in memory
  // or drawn again after a Bot change. A hold, if any, stays in core and shows on its own Bot. The New Bot drawer's create
  // is keyed by its computer the same way (useCreateBot): a computer change shows that computer's slot.
  // `ctx`: the context captured at the press that wrote it. Live, a slot is shown only while that context lives
  // (core alive): a late answer after a realm switch, an account change or a sign-out renders nothing.
  type Own = { outcome: RunOutcome; data?: T; code?: string; details?: Readonly<Record<string, unknown>>; idem?: string; ctx?: PressCtx; proved?: true };
  const [slots, setSlots] = useState<{ at: string; byId: Readonly<Record<string, Own>> }>(() => ({ at: id, byId: {} }));
  const offScreen = (o: Own): Own => (SECRET_ANSWERS.has(key) ? { outcome: o.outcome, ...(o.proved ? { proved: true as const } : {}) } : o);
  // A SECRET_ANSWERS change's state without its answer (`data`, where the key rides); outcome, code and the rest kept.
  const withoutKey = (o: Own): Own => {
    if (!SECRET_ANSWERS.has(key)) return o;
    const { data: _data, ...rest } = o;
    return rest;
  };
  if (slots.at !== id) {
    setSlots((sl) => {
      if (sl.at === id) return sl;
      const left = sl.byId[sl.at];
      return { at: id, byId: left ? { ...sl.byId, [sl.at]: offScreen(left) } : sl.byId };
    });
  }
  const slot: Own = slots.byId[id] ?? { outcome: 'idle' };
  const live = !fixtureModeActive();
  const state: Own = live && slot.ctx && !alive(slot.ctx) ? { outcome: 'idle' } : slot;
  const setState = (next: Own | ((o: Own) => Own)): void => {
    setSlots((sl) => {
      const was = sl.byId[id] ?? { outcome: 'idle' };
      const now = typeof next === 'function' ? next(was) : next;
      return { ...sl, byId: { ...sl.byId, [id]: sl.at === id ? now : offScreen(now) } };
    });
  };
  const run: Change<T, V>['run'] = async (vars) => {
    const all = { ...ctx, ...(vars as object) };
    // The press's context (what locked.run captures too): its outcome shows only while it lives.
    const press = live ? capture() : undefined;
    // The state this press started from (the render's): a cancelled 2FA prompt puts it back. A SECRET_ANSWERS change's
    // earlier answer (`data`, the key) is not part of it (withoutKey): the key a press found shown is the pane's to hold
    // and drop, so a cancel never puts a key back in the hook after the pane dropped it.
    const before = withoutKey(state);
    // Fixture mode: a press while this change may have gone through sends nothing and leaves its slot as it is (still
    // pending), so the next press is refused too. Live, core's lock refuses it (READ_BACK_FIRST, set back to pending below).
    if (!live && state.outcome === 'pending') return { outcome: 'not_sent', code: 'READ_BACK_FIRST' };
    // Running, a SECRET_ANSWERS change holds no earlier key either: reset refuses a running change, so a drop of the key
    // shown while this press is out (Done, leaving Link, a page hide) leaves nothing behind in the hook.
    // A slot written in a context that has died carries nothing of it into this press.
    // A control bound to nothing (a link delete with no link read) has nothing to send to.
    if (view?.none) return { outcome: 'not_sent', code: 'INPUT_INVALID' };
    setState((s) => ({ ...(s.ctx && !alive(s.ctx) ? {} : withoutKey(s)), outcome: 'running', ...(press ? { ctx: press } : {}) }));
    if (live) {
      const r = await locked.run(all);
      // The person's own Cancel of the 2FA prompt: no banner, no notice; the change reads as never pressed.
      if (r.cancelled) { const c = afterCancel(before); setState(c.state); return c.answer; }
      const held = r.code === 'READ_BACK_FIRST';
      setState({ outcome: held ? 'pending' : (r.outcome as OutcomeKind), data: r.data as T | undefined, code: r.code, details: r.details, idem: r.idem, ...(press ? { ctx: press } : {}) });
      // Core's own read-back of a lost answer, of exactly that send (its hold): when it proves the send applied, the
      // change says so as a Check again would. A hold dismissed or replaced while that read was out proves nothing.
      if (r.outcome === 'done' && press) await refreshLinkPeers(key, all, press);
      if (r.proved) void r.proved.then(async (p) => {
        if (!p || !press || !alive(press)) return;
        await refreshLinkPeers(key, all, press);
        setState((s) => (s.outcome === 'pending' ? { outcome: 'idle', proved: true, ...(s.ctx ? { ctx: s.ctx } : {}) } : s));
      });
      return { outcome: held ? 'not_sent' : (r.outcome as OutcomeKind), data: r.data as T | undefined, code: r.code, details: r.details };
    }
    try {
      const got = await m.mutateAsync(all);
      const shape = FIXTURE_SHAPE[key];
      const res = shape && got.data !== undefined ? { ...got, data: shape(got.data, all as Record<string, unknown>) as T } : got;
      setState({ outcome: res.outcome, data: res.data, code: res.code, details: (res as Own).details });
      if (__HUB_FIXTURES__ && key === 'decideGate' && res.outcome === 'done') sampleDecides(String(ctx.botKey), (vars as { approve?: boolean }).approve === true);
      if (__HUB_FIXTURES__ && key === 'saveSettings' && res.outcome === 'done') sampleSaves(String(ctx.botKey), (vars as { patch?: Record<string, unknown> }).patch ?? {});
      if (__HUB_FIXTURES__ && key === 'channelChange' && res.outcome === 'done') {
        const v = vars as Partial<ChannelVars>;
        if ((v.action === 'chatApprove' || v.action === 'chatFeed') && v.target) sampleLetsIn(v.target, v.feedAnswer);
      }
      return res;
    } catch {
      setState({ outcome: 'failed' });
      return { outcome: 'failed' };
    }
  };
  // The sends this control shows, read now from core: its id's held sends whose identity is its own (holdView), each
  // with that very send's hold token.
  const heldNow = (): ReadonlyArray<HeldSend> => (live ? locked.held().filter((r) => !view || view.shows(r.identity)) : []);
  const idle = (proved: boolean) => (s: Own): Own => ({ outcome: 'idle', ...(proved ? { proved: true as const } : {}), ...(s.ctx ? { ctx: s.ctx } : {}) });
  const readBack = async (): Promise<boolean> => {
    if (!live) {
      await Promise.all(fixtureReads.map((r) => r.refetch()));
      setState({ outcome: 'idle' });
      return true;
    }
    const rows = heldNow();
    if (rows.length === 1) {
      // The one send shown, by its token: true only when THIS read proved that send applied and its free was stored
      // (core readBack({ hold })). Then, and only then, the change says it was proved, whatever this mount's own state
      // was (after a reload the hold is shown from storage while the hook's state is idle): a lost one-time secret is
      // said lost. A lock found free some other way (dismissed or replaced while the read was out) is no proof.
      const press = capture();
      if (await locked.readBack({ hold: rows[0]!.hold })) {
        await refreshLinkPeers(key, { ...ctx, ...obj(rows[0]!.identity) }, press);
        setState(idle(true));
        return true;
      }
    } else if (rows.length > 1) await locked.readBack();
    // A control with a view holds nothing more when none of its own sends is left; a change shown whole asks core.
    else if (!view && !(await locked.readBack())) return false;
    if (heldNow().length > 0) return false;
    setState(idle(false));
    return true;
  };
  // Each row by its identity and hold (core dismissOne): a send that replaced one since it was shown is not freed.
  const dismissShown = async (rows: ReadonlyArray<HeldSend>): Promise<boolean> => {
    const freed = !live || (await Promise.all(rows.map((r) => locked.dismissOne(r.identity, { hold: r.hold })))).every(Boolean);
    if (freed) setState({ outcome: 'idle' });
    return freed;
  };
  // The holds this render shows. The banner's warning keeps the Dismiss it had when it opened (kit OutcomeBanner), so that
  // Dismiss frees exactly these, each by its own token (a lock that records no identity too, core dismissOne), never a
  // hold sent after them: one that replaced them keeps the banner up, and the next Dismiss stands for it. None shown
  // frees nothing. With a view they are this control's own only: its Dismiss never frees its neighbour's send.
  const shownNow = heldNow();
  // What core says of this control's part: pending while one of its sends is held, running while one is out (a send
  // whose identity core does not know holds every control back), else free. A change shown whole: the lock's own state.
  const lockState: 'free' | 'running' | 'pending' = !view || !live
    ? locked.state
    : shownNow.length > 0
      ? 'pending'
      : locked.state === 'running' && locked.sending().some((x) => x.identity === undefined || x.identity === null || view.shows(x.identity))
        ? 'running'
        : 'free';
  const pending = live && lockState === 'pending';
  const outcome = shownOutcome(live, lockState, state.outcome);
  const dismiss = (): void => {
    if (!live) return setState({ outcome: 'idle' });
    void dismissShown(shownNow);
  };
  return { run, outcome, data: state.data, code: state.code, details: state.details, idem: state.idem, running: outcome === 'running', proved: state.proved === true, readBack, dismiss, held: () => (live ? heldNow() : undefined), dismissShown, reset: () => !pending && state.outcome !== 'pending' && state.outcome !== 'running' && setState({ outcome: 'idle' }) };
}

const botQuery = (v: { uid?: string; revision?: number }) => ({ expect_uid: v.uid, ...(v.revision !== undefined ? { expect_revision: v.revision } : {}) });
const asObj = (x: unknown): Raw => obj(x);

/** What the Bot holds for its voice (its `speech` setting); null when it holds none (the agent's default voices then apply). */
export interface SpeechConfig {
  /** The object as the agent holds it. A save sends it back whole with only the edited fields changed, since a PATCH replaces `speech` whole. */
  raw: Record<string, unknown>;
  sttModel: string;
  ttsModel: string;
  voice: string;
  language: string;
  speed: number | null;
  speakWakes: boolean;
  speakGates: boolean;
}

export interface AudioModel {
  id: string;
  capabilities: string[];
  languages: string[];
  available: boolean;
  reason: string;
}

export interface Voice {
  id: string;
  languages: string[];
}

/** Today's speech use of a Bot and its realm (UTC day), with the limits that apply: the agent's speech_usage. */
export interface SpeechUsage {
  day: string;
  /** The next UTC midnight (RFC 3339). */
  resetsAt: string;
  used: { ttsChars: number; sttSeconds: number };
  /** The Bot's own limits; `source` says whether each is the Bot's (bot) or the default; null when the agent did not say. */
  limits: { ttsChars: number; sttSeconds: number; source: { ttsChars: 'bot' | 'default' | null; sttSeconds: 'bot' | 'default' | null } };
  realmUsed: { ttsChars: number; sttSeconds: number };
  realmLimits: { ttsChars: number; sttSeconds: number };
}

/** One stage (listening or speaking) of the voice check. */
export interface VoiceStage {
  ok: boolean;
  model: string;
  voice: string;
  code: string;
  reason: string;
  message: string;
  retryable: boolean | null;
  /** The most characters one speech call takes with the resolved model (speaking stage, when ok and known: bot_voice_check_limits); null or absent when not known. */
  maxInputChars?: number | null;
}

export interface VoiceCheck {
  ready: boolean;
  stt: VoiceStage | null;
  tts: VoiceStage | null;
}

export interface BotCtx {
  botKey: string;
  uid: string;
  revision?: number;
}

export interface SettingsPatch {
  files?: FilePolicyPatch;
  name?: string;
  role?: string;
  instructions?: string;
  model?: string;
  yolo?: boolean;
  /** MCP answers end with the count of waiting messages and approvals (Behaviour); sent only to an agent that reports it. */
  mcp_hints?: boolean;
  /** For programs that call the Bot (Behaviour): answer at once, else how many seconds an answer waits for helpers it started, and
   *  how many messages it takes over live connections. Only the ones the person changed are sent. */
  async?: boolean;
  wait_seconds?: number;
  realtime_max_items?: number;
  /** The most the Bot may use in a day, in dollars; null takes the limit away. Sent only when the person changed it. */
  day_limit_usd?: number | null;
  guardrail_check?: 'strict' | 'lenient' | 'off';
  allowed_computers?: string[];
  allowed_agents?: string[];
  /** The Bot's whole voice setting (a PATCH replaces it); null takes it away, so the default voices apply. */
  speech?: Record<string, unknown> | null;
  /** The Helpers section: the backend new helpers run on, the backends they may be given, and Claude Code's agent and model.
   *  null (all of them at once, with routing off): nothing is set any more, the helpers follow the Bot (logic.ts FOLLOW_BOT). */
  worker_backend?: WorkerBackend | null;
  allowed_worker_backends?: WorkerBackend[] | null;
  worker_delegated_agent?: string | null;
  worker_delegated_model?: string | null;
  /** The helper options (Settings > Helpers): a Hoody-model helper's model and thinking, a Claude Code helper's effort; '' takes one away. */
  worker_model?: string | null;
  worker_thinking?: RouteThinking | null;
  worker_delegated_effort?: WorkerEffort | null;
  /** How the helpers inside each task run (Settings > Helpers): auto or off, and the most at once (0 = no limit); null sets one back to unset. */
  parallel_helpers?: 'auto' | 'off' | null;
  max_parallel_helpers?: number | null;
  /** Routing (Settings > Helpers): the whole setting, sent as one; off sends the mode alone. */
  routing?: { mode: RoutingSet['mode']; light?: RouteTier; heavy?: RouteTier };
  /** Settings > Runs on: what the Bot's own conversation runs on, and Claude Code's model there ('' clears it). Both apply from the next conversation. */
  backend?: LeadBackend;
  delegated_model?: string;
  /** The delegated agent of the Bot's own conversation on backend acp ('claude' or 'antigravity'). */
  delegated_agent?: 'claude' | 'antigravity';
  /** How hard the Bot itself thinks, from its next message ('' = the model's own setting); only to an agent with bot_effort. */
  effort?: WorkerEffort;
}

export interface NewBotVars {
  name: string;
  computerId: string;
  model: string;
  instructions: string;
  /** Give it a link and a first key in the same flow (the label is the offered one). */
  withLink: boolean;
  label: string;
  /** Auto-approve for its helpers: a new Bot starts On. */
  yolo: boolean;
  /** Runs on Claude Code (agent capability bot_backend), with its Claude model ('' = the default). Absent: Hoody's own loop, and
   *  the create body is the one it always was (no backend key). */
  claude?: { model: string };
  /** With `claude`: the delegated agent runs Antigravity instead of Claude Code (its model in `claude.model`). */
  agy?: true;
  /** A model of the helpers' own (its spec, a plan's too). Absent: nothing is sent for them, so they follow the Bot. */
  helpers?: string;
  /** How hard the Bot itself thinks; absent: the model's own setting, and nothing is sent. */
  effort?: agent.Effort;
  /** With `helpers`: how hard that model thinks; absent: nothing is sent. */
  helpersLevel?: agent.Effort;
  /** Never sent, for the proof of a lost answer (IDENTITIES.createBot): the realm the Bot is made in, and that the press had the
   *  computer's whole list with no Bot of this name in it. */
  realm?: string;
  unlisted?: true;
  /** Under All realms: the realm its agent serves, where that is not Global (botPlace.ts). */
  place?: string;
}

/** The Bot a held create made if it went through, as its hold records it; null when the press recorded none. */
export function createdBotOf(identity: unknown): { key: string; link: boolean } | null {
  const i = obj(identity);
  return typeof i?.botKey === 'string' && parseBotKey(i.botKey) ? { key: i.botKey, link: i.link === true } : null;
}

/** What a step's failure means for the flow: it may have been applied (never sent again) or it was not. */
const maybeApplied = (e: unknown): boolean => outcomeOf(e, true) === 'pending';

/**
 * The realm a new Bot is made in, from the realm the flow captured: with All realms selected a Global Bot (no Bot lives in
 * `all`, and any computer can hold a Global one, one in no realm too); otherwise undefined, so the call carries the
 * captured realm (or a token session's pin) as every agent call does.
 */
export const newBotRealm = (selected: string): string | undefined => (selected === 'all' ? 'global' : undefined);

/** Whether a create's answer carries the agent's advisory ("The Bot is saved, but ..."): words or an object under any of these
 *  names, or a list with one. Its text is the agent's own and is never shown; the page reads the plan and says what it needs. */
export function adviceOf(raw: Raw): boolean {
  const said = (v: unknown): boolean => (typeof v === 'string' ? v.trim() !== '' : Array.isArray(v) ? v.some(said) : v !== null && typeof v === 'object' && Object.keys(v).length > 0);
  return ['advisory', 'advisories', 'warning', 'warnings'].some((k) => said(raw?.[k]));
}

/**
 * The Bot, then its link, then the first key, strictly in that order, all in the context captured when the flow starts.
 * The Bot's own failure is the change's failure (so a lost answer is the locked, read-back-first outcome). A later step's failure
 * ends the flow with the Bot kept and says where it stopped; a step that may have been applied is never
 * sent again, the person checks the Bot's Link tab. The secret leaves only through the scrub.
 */
export async function createBotFlow(v: NewBotVars): Promise<NewBotResult> {
  const ctx = capture();
  const id = botIdFromName(v.name);
  const all = newBotRealm(ctx.realm);
  const into = all === undefined ? undefined : v.place ?? all;
  const make = (model: string) => api(ROUTES.create, { ctx, target: computerTarget(v.computerId), ...(into ? { realm: into } : {}), body: { id, name: v.name, instructions: v.instructions, model, yolo: v.yolo, ...(v.claude ? { backend: 'acp', ...(v.agy ? { delegated_agent: 'antigravity' } : {}), ...(v.claude.model.trim() !== '' ? { delegated_model: v.claude.model.trim() } : {}) } : {}), ...(v.effort !== undefined ? { effort: v.effort } : {}), ...(v.helpers !== undefined ? helperFieldsOf(v.helpers, v.helpersLevel) : {}) } });
  // Beside a plan's model `model` only writes titles and does small checks, so it never stands in the way: refused here
  // (a definite answer: nothing was made), the Bot is made with the agent's own choice for them.
  const raw = await make(v.model).catch((e: unknown) => {
    const x = (e ?? {}) as { code?: unknown; details?: unknown };
    const field = asObj(x.details)?.field;
    if (!v.claude || v.model === '' || maybeApplied(e) || String(x.code).toLowerCase() !== 'model_unavailable' || field === 'delegated_model' || str(field).startsWith('worker_')) throw e;
    return make('');
  });
  const bot = asObj(raw);
  const realm = str(bot?.realm);
  const key = botKey(v.computerId, realm, id);
  const advice = adviceOf(obj(raw)) || adviceOf(bot);
  let helpersUnset = false;
  const done = (state: NewBotResult['state'], link: BotLink | null = null, secret: string | null = null): NewBotResult => ({ state, botKey: key, name: str(bot?.name) || v.name, link, secret, ...(advice ? { advice: true as const } : {}), ...(helpersUnset ? { helpersUnset: true as const } : {}) });
  // A Bot asked for on Claude Code is that only when the answer says so: an agent that dropped the field (older than the capability
  // read said) made a Bot on Hoody AI models. The flow stops there (no link, no key for a Bot the owner did not ask for) and says it.
  if (v.claude && !leadKept(bot, { backend: 'acp', delegated_model: v.claude.model.trim(), ...(v.agy ? { delegated_agent: 'antigravity' as const } : {}) })) return done('runsignored');
  // The helpers of an older agent (helpersOnBot). Refused or unanswered, the Bot stays as that agent made it, and that is said.
  const runsOn = v.claude ? plan.specOfLead({ backend: 'acp', model: v.claude.model.trim(), ...(v.agy ? { agent: 'antigravity' as const } : {}) }, '') : v.model;
  const theirs = v.helpers === undefined && str(bot?.uid) !== '' ? helpersOnBot(bot, runsOn) : undefined;
  if (theirs) {
    const now = await api(ROUTES.patch, { ...botCall(key), ctx, query: botQuery({ uid: str(bot?.uid) }), body: theirs }).then(asObj, () => undefined);
    helpersUnset = helpersElsewhere(now ?? bot, runsOn);
  }
  if (!v.withLink) return done('done');
  let link: BotLink;
  try {
    const made = await api(ROUTES.urlCreate, { ctx, body: { computer_id: v.computerId, bot: { realm, id, uid: str(bot?.uid) }, ...(v.label ? { label: v.label } : {}), cors: false } });
    link = linkOf(dataOf(made), obj(obj(made)?.propagation));
    noteLinkGiven(link.id, link.revision, linkWrites.get(link.id)?.n ?? 0);
  } catch (e) {
    return done(maybeApplied(e) ? 'linkmaybe' : outcomeOf(e, true) === 'stale' ? 'stale' : 'nolink');
  }
  try {
    const minted = await mintCall((scrub) => api(ROUTES.keyCreate, { ctx, params: { id: link.id }, body: { name: 'default', ipv4_allow: [], notes: '' }, scrub }));
    // An answer that names no key, or whose key id is not one the API issues (blank, padded, cut: parts/proofs.ts
    // isBotKeyId, the check the read-back proofs use), does not say which key was made: the person reads the Bot's keys
    // (keyunknown). One that names its key but carried no secret: that key's one-time credential is lost, never "done"
    // (rotate it).
    if (!isBotKeyId(minted.key.id)) return done('keyunknown', link);
    // The first key is asked for without a right: the API then makes one that can only chat, and its answer says so.
    return minted.secret ? { ...done('done', link, minted.secret), ...(minted.key.access ? { keyAccess: minted.key.access } : {}) } : done('keylost', link);
  } catch (e) {
    // Only the name refusal (the route keeps that code) means a key of this name is there; any other 409 (a held server's
    // SUBSERVER_DORMANT) made no key. The 2FA lockout (the other code the route keeps) made no key either, and has its own
    // words: the fix is to wait, not just to make a key.
    const code = (e as { code?: unknown } | null)?.code;
    return done(maybeApplied(e) ? 'keyunknown' : outcomeOf(e, true) === 'stale' ? 'stale' : code === 'BOT_KEY_NAME_TAKEN' ? 'exists' : code === MINT_LOCKED ? 'keylocked' : 'nokey', link);
  }
}

/**
 * The New Bot create of one computer, the drawer's: its id carries the computer (changeId), so each computer's create has
 * its own lock and its own outcome (useChange's per-id slots). A create held for another computer is never shown, read back
 * or dismissed under this one, and does not hold this one's Create. No computer yet: an id of its own (Create waits on one).
 */
export const useCreateBot = (computerId: string | undefined) =>
  useChange<NewBotResult, NewBotVars>(
    'createBot',
    (v: NewBotVars) => createBotFlow(v).finally(() => { if (v.withLink) renewLinkOffer(); }),
    ['bots', 'computerBots', 'link'],
    computerId ? { computerId } : {},
  );

export interface SavedSettings {
  /** The revision the PATCH answered with: the Bot's revision after this write. */
  revision?: number;
  files?: FilePolicy;
  /** The PATCH sent Runs on fields (backend, delegated_model) and its answer does not hold them: an agent that ignored them. */
  leadIgnored?: true;
}

/**
 * Whether a Bot answer (create or PATCH: the Bot's view) holds the Runs on fields a body sent: backend (absent = llm) and
 * delegated_model (absent = none). An answer without them from an agent that dropped the fields reads llm, so a Claude Code
 * choice it did not keep is never reported as saved.
 */
export function leadKept(raw: Raw, sent: Pick<SettingsPatch, 'backend' | 'delegated_model' | 'delegated_agent'>): boolean {
  const l = leadOf(raw);
  if (!l) return false;
  if (sent.backend !== undefined && l.backend !== sent.backend) return false;
  if (sent.delegated_model !== undefined && l.delegatedModel !== sent.delegated_model.trim()) return false;
  if (sent.delegated_agent !== undefined && (l.delegatedAgent ?? 'claude') !== sent.delegated_agent) return false;
  return true;
}

/** A settings PATCH: the revision it answered, and whether its answer dropped the Runs on fields it sent (exported for its tests). */
export async function saveSettingsSend(v: BotCtx & { patch: SettingsPatch }): Promise<SavedSettings> {
  const raw = await api(ROUTES.patch, { ...botCall(v.botKey), query: botQuery(v), body: v.patch });
  const answer = asObj(raw);
  const revision = typeof answer?.revision === 'number' && Number.isSafeInteger(answer.revision) && answer.revision > 0 ? answer.revision : undefined;
  const files = v.patch.files ? filePolicyOf(answer?.files) : undefined;
  if (v.patch.files && (answer?.id !== parseBotKey(v.botKey)?.id || answer?.uid !== v.uid ||
    revision === undefined || v.revision === undefined || revision <= v.revision || !filePolicyKept(files, v.patch.files))) {
    throw { kind: 'pending' };
  }
  // Helpers inside a task: a 2xx is saved only when its answer is this Bot at a newer revision holding the pair it sent; anything
  // else is a change that may have gone through (unknown), never a save the form adopts.
  const sentParallel = v.patch.parallel_helpers !== undefined || v.patch.max_parallel_helpers !== undefined;
  if (sentParallel && (answer?.id !== parseBotKey(v.botKey)?.id || answer?.uid !== v.uid ||
    revision === undefined || v.revision === undefined || revision <= v.revision ||
    !parallelKept(answer, { ...(v.patch.parallel_helpers !== undefined ? { parallel_helpers: v.patch.parallel_helpers } : {}), ...(v.patch.max_parallel_helpers !== undefined ? { max_parallel_helpers: v.patch.max_parallel_helpers } : {}) }))) {
    throw { kind: 'pending' };
  }
  const sentLead = v.patch.backend !== undefined || v.patch.delegated_model !== undefined || v.patch.delegated_agent !== undefined;
  const ignored = sentLead && !leadKept(asObj(raw), { ...(v.patch.backend !== undefined ? { backend: v.patch.backend } : {}), ...(v.patch.delegated_model !== undefined ? { delegated_model: v.patch.delegated_model } : {}), ...(v.patch.delegated_agent !== undefined ? { delegated_agent: v.patch.delegated_agent } : {}) });
  return { ...(revision !== undefined ? { revision } : {}), ...(files ? { files } : {}), ...(ignored ? { leadIgnored: true as const } : {}) };
}

/** `slot`: a save shown on its own (the Auto-approve pill: 'auto'), apart from the Settings drawer's (changeId). */
export const useSaveSettings = (c: BotCtx, slot?: string) =>
  useChange<SavedSettings, { patch: SettingsPatch; uid?: string; revision?: number }>(
    'saveSettings',
    saveSettingsSend,
    ['view', 'bots', 'computerBots'],
    { ...c, ...(slot ? { slot } : {}) },
  );

/**
 * The Guardrails section: the mode and computers (PATCH), then the rules (PUT). Both are owner writes that
 * move the Bot's revision, so the second carries the revision the first answered with. The PATCH is the
 * change's own outcome; what became of the rules is its answer, so a half-saved section is said honestly. The rules write's
 * refusal of the fence is kept by its code: 412 revision_mismatch (a write since the PATCH) is 'stale', 412 bot_changed
 * (another Bot under the id) is 'gone'.
 */
export interface GuardrailsResult {
  /** `too_long`: the agent refused the rules because the Bot's card (name, role, instructions and rules together) would be over its bound
   *  (400 bad_request, details.field "guardrails": the only refusal of this write that names the field). The same rules are refused again. */
  rules: 'saved' | 'failed' | 'too_long' | 'unknown' | 'stale' | 'gone';
  /** The Bot's revision after this save's last write that answered: the rules' when saved, the PATCH's when the section is half saved. The form's fence follows it. */
  revision?: number;
}

export async function guardrailsFlow(v: BotCtx & { patch: SettingsPatch; rules: string[] }): Promise<GuardrailsResult> {
  const raw = await api(ROUTES.patch, { ...botCall(v.botKey), query: botQuery(v), body: v.patch });
  const revision = num(asObj(raw)?.revision) || undefined;
  try {
    const put = await api(ROUTES.guardrails, { ...botCall(v.botKey), query: botQuery({ uid: v.uid, ...(revision !== undefined ? { revision } : {}) }), body: { guardrails: v.rules.join('\n') } });
    const last = num(asObj(put)?.revision) || undefined;
    return { rules: 'saved', ...(last !== undefined ? { revision: last } : {}) };
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    const field = asObj((e as { details?: unknown } | null)?.details)?.field;
    const rules = maybeApplied(e) ? 'unknown' : code === 'revision_mismatch' ? 'stale' : code === 'bot_changed' ? 'gone' : code === 'bad_request' && field === 'guardrails' ? 'too_long' : 'failed';
    return { rules, ...(revision !== undefined ? { revision } : {}) };
  }
}

export const useSaveGuardrails = (c: BotCtx) =>
  useChange<GuardrailsResult, { patch: SettingsPatch; rules: string[]; uid?: string; revision?: number }>('saveSettings', guardrailsFlow, ['view', 'bots', 'computerBots'], { ...c });

export interface GateCtx {
  botKey: string;
  gate: Gate | null;
}

export const useDecideGate = (c: GateCtx, reads: ReadonlyArray<{ refetch: () => unknown }> = []) =>
  useChange<{ replayed: boolean }, { approve: boolean; reason?: string; answer?: string }>(
    'decideGate',
    async (v: GateCtx & { approve: boolean; reason?: string; answer?: string }, idem: string) => {
      const g = v.gate;
      if (!g) throw { code: 'NO_GATE', status: 400 };
      const body =
        g.type === 'question'
          ? { gate_id: g.id, generation: g.generation, request_id: idem, answer: { answer: v.answer ?? '' } }
          : { gate_id: g.id, generation: g.generation, request_id: idem, confirm: { approved: v.approve, ...(v.reason ? { reason: v.reason } : {}) } };
      const raw = await api(ROUTES.gate, { ...botCall(v.botKey), body });
      return { replayed: asObj(raw)?.replayed === true };
    },
    ['view', 'log'],
    { ...c },
    reads,
  );

/**
 * A message about one task, sent to the Bot (the agent has no route to a task itself: it passes the words on at the task's next step).
 * Posted once with an Idempotency-Key; nothing proves a lost answer, so it stays unknown until the person has looked at the log.
 */
/** What the Bot did with a task message: posted, queued, or dropped unposted (`dropped`: the agent's reason, '' when it gave
 *  none). A dropped message never reaches the task and its key keeps answering dropped: a new send is a new message. */
export interface TaskMessageAnswer {
  queued: boolean;
  dropped?: string;
}
export async function sendMessageCall(v: { botKey: string; sessionId: string; text: string }, idem: string): Promise<TaskMessageAnswer> {
  const b = botCall(v.botKey);
  const raw = await api(ROUTES.sendMessage, { ...b, body: { text: v.text }, idem });
  // The shared receipt parser: an unreadable or contradictory answer, or a drop whose delivery is unknown (or whose reason
  // is not a documented definite one), stays held as Say's composer holds it: only Stop tracking frees it, never a resend.
  const a = sayAnswerOf(raw);
  if (!a || (a.state === 'dropped' && droppedUnknown(a))) throw { kind: 'pending', status: 200, code: 'outcome_unknown' };
  if (a.state === 'dropped') return { queued: false, dropped: a.reason };
  return { queued: a.state === 'queued' };
}

/**
 * The tasks of a Bot with a message that may have been sent (unresolved), from core's holds, so they stay reachable when the task is gone
 * from the list or the page was reloaded. A hold's id carries `bots.sendMessage.<bot>.<task>@<realm>`: read here only to name the task; whether
 * the message is still unresolved is always what that task's own change says (useMessageTask), never this list.
 */
export function heldMessageTasks(botKey: string, refs: readonly Pick<HoldRef, 'id'>[]): string[] {
  const mark = `\u0001l:bots.sendMessage.${botKey}.`;
  const out: string[] = [];
  for (const r of refs) {
    const at = r.id.indexOf(mark);
    if (at < 0) continue;
    const rest = r.id.slice(at + mark.length);
    const sid = rest.slice(0, rest.search(/[@\u0000]/) < 0 ? rest.length : rest.search(/[@\u0000]/));
    if (sid !== '' && !out.includes(sid)) out.push(sid);
  }
  return out;
}

export function useHeldMessageTasks(botKey: string): string[] {
  useChangesVersion(); // re-read when a hold is made or freed
  return botKey === '' ? [] : heldMessageTasks(botKey, changeHoldRefs());
}

/** The realm's agents for Settings > Helpers; undefined while unread or after a failed read (the words then name no model). */
export function useHelperAgents(key: string | undefined, enabled: boolean) {
  const k = agentsKeyOf(key);
  return source.useQuery<HelperAgents, string>('helperAgents', k ?? '', { enabled: enabled && on(k).enabled });
}

/** The agents read is the computer's and realm's, not one Bot's: one key per computer and realm, whichever Bot asks. */
function agentsKeyOf(key: string | undefined): string | undefined {
  const p = parseBotKey(key);
  return p ? botKey(p.computerId, p.realm, 'agents') : key;
}

/** A Bot's model words once the agents read says what the AI page gives it: never blank. */
export function useBotModelLabel(key: string | undefined, bot: { model: string; modelLabel: string } | undefined): string {
  const q = useHelperAgents(key, bot?.model === '');
  if (!bot) return '';
  // A failed read cannot tell, even with an earlier answer kept (the query keeps its last data through a failed refetch).
  return bot.model !== '' ? bot.modelLabel : botModelLabel('', q.isError ? null : q.data, LABEL_WORDS);
}

/** The id of the model those words name ('' while it cannot be told), from the same read. */
export function useBotModelSpec(key: string | undefined, bot: { model: string } | undefined): string {
  const q = useHelperAgents(key, bot?.model === '');
  return bot ? (resolveBotModel(bot.model, q.isError ? null : q.data)?.spec ?? '') : '';
}

/** The list's model words: one agents read per computer and realm that holds a Bot following the AI page. */
export function useBotModelLabels<R extends { key: string; model: string; modelLabel: string }>(rows: readonly R[] | undefined): readonly R[] | undefined {
  // A Bot on a plan's model (its spec is known already) follows no default.
  const follows = (r: R): boolean => r.model === '' && plan.planModelOf((r as { modelSpec?: string }).modelSpec ?? '') === null;
  const keys = [...new Set((rows ?? []).filter(follows).map((r) => agentsKeyOf(r.key)).filter((k): k is string => !!k && on(k).enabled))].sort();
  const qs = source.useQueries<HelperAgents, string>('helperAgents', keys);
  // A failed read cannot tell, even with an earlier answer kept.
  const byKey = new Map(keys.map((k, i) => [k, qs[i]?.isError ? undefined : qs[i]?.data]));
  const sig = keys.map((k) => `${k}=${byKey.get(k)?.botModel ?? '?'}`).join('|');
  const named = (r: R): R => {
    const agents = byKey.get(agentsKeyOf(r.key) ?? '');
    return { ...r, modelLabel: botModelLabel('', agents, LABEL_WORDS), modelSpec: resolveBotModel('', agents)?.spec };
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the reads' answers are in `sig`
  return useMemo(() => rows?.map((r) => (follows(r) ? named(r) : r)), [rows, sig]);
}

/** Claude Code's models on the Bot's computer; undefined while unread or after a failed read. */
export function useClaudeSet(key: string | undefined, enabled: boolean) {
  return source.useQuery<DelegatedHere, string>('claudeSet', key ?? '', { enabled: enabled && on(key).enabled });
}

/** The speech models of one capability that the Bot's agent offers; undefined while unknown (never an empty list for a failed read). */
export function useAudioModels(key: string | undefined, capability: 'tts' | 'stt', enabled: boolean) {
  const q = source.useQuery<AudioModel[], string>(capability === 'tts' ? 'audioTts' : 'audioStt', key ?? '', { enabled: enabled && on(key).enabled });
  return { ...q, models: q.data ? q.data.filter((m) => m.capabilities.length === 0 || m.capabilities.includes(capability)) : undefined };
}

/** The voices of one speech model; undefined while unknown. */
export function useVoices(key: string | undefined, model: string) {
  const q = source.useQuery<Voice[], { key: string; model: string }>('audioVoices', { key: key ?? '', model }, { enabled: model !== '' && on(key).enabled });
  return { ...q, voices: model !== '' ? q.data : undefined };
}

const onComputer = (id: string | undefined) => ({ enabled: id !== undefined && id !== '' && (fixtureModeActive() || targets.has(id)) });

/** Whether the computer's agent runs a Bot's own conversation on Claude Code: undefined until its /version answers and while the
 *  computer has no address, null after a failed read (never false for "not known"); false only when the agent lists no bot_backend.
 *  `retry` asks the read again (the words for a failed check offer it). */
export function useLeadCap(computerId: string | undefined): { cap: LeadCap; retry: () => void } {
  const { enabled } = onComputer(computerId);
  const q = source.useQuery<boolean, string>('leadCap', computerId ?? '', { enabled });
  const cap: LeadCap = !enabled ? undefined : q.isError ? null : q.data === undefined ? undefined : q.data;
  return { cap, retry: () => void q.refetch() };
}

/** Whether the computer's agent takes a key that can only chat, read while `wanted` (the key form is open, keys are shown). */
export function useKeyAccessCap(computerId: string | undefined, wanted = true): KeyAccessCap {
  const enabled = wanted && onComputer(computerId).enabled;
  const q = source.useQuery<boolean, string>('keyAccessCap', computerId ?? '', { enabled });
  return !enabled ? undefined : q.isError ? null : q.data;
}

/** Whether the computer's agent takes files from a key, read while `wanted` (the key form is open). */
export function useKeyFilesCap(computerId: string | undefined, wanted = true): KeyAccessCap {
  const enabled = wanted && onComputer(computerId).enabled;
  const q = source.useQuery<boolean, string>('keyFilesCap', computerId ?? '', { enabled });
  return !enabled ? undefined : q.isError ? null : q.data;
}

/** Whether helpers that follow their Bot take a thinking level there, read while `wanted` (the Bot's helpers follow it). */
export function useHelperLevelCap(computerId: string | undefined, wanted = true): boolean {
  const enabled = wanted && onComputer(computerId).enabled;
  const q = source.useQuery<boolean, string>('helperLevelCap', computerId ?? '', { enabled });
  return enabled && !q.isError && q.data === true;
}

/** Whether a Bot on that computer has a thinking level of its own; false while it is not read. */
export function useBotEffortCap(computerId: string | undefined): boolean {
  const { enabled } = onComputer(computerId);
  const q = source.useQuery<boolean, string>('botEffortCap', computerId ?? '', { enabled });
  return enabled && !q.isError && q.data === true;
}

/** The same read where a control says why it is off: false only once the computer's agent answered without it; undefined: not known. */
export function useBotEffortSaid(computerId: string | undefined): boolean | undefined {
  const { enabled } = onComputer(computerId);
  const q = source.useQuery<boolean, string>('botEffortCap', computerId ?? '', { enabled });
  return enabled && !q.isError ? q.data : undefined;
}

/** Whether the Bot's agent keeps a limit a day. A limit in its read says so by itself; without one its capabilities say it, asked
 *  only where the read carries what was used. false while that is not read: a limit is never offered to an agent that would refuse it. */
export function useKeepsDayLimit(bot: Pick<BotView, 'key' | 'spendToday' | 'dayLimit'>): boolean {
  const computerId = parseBotKey(bot.key)?.computerId;
  const enabled = Boolean(bot.spendToday) && onComputer(computerId).enabled;
  const q = source.useQuery<boolean, string>('dayLimitCap', computerId ?? '', { enabled });
  return Boolean(bot.spendToday) && (bot.dayLimit != null || (enabled && !q.isError && q.data === true));
}

/** The Feeds beside a Bot: all of its realm on its computer. null while nothing can be said: not read yet, an agent without
 *  Feeds, or Feeds switched off there (it refuses the list then). An answer that was only lost takes nothing away: the cards of
 *  the tab "Feed" stand on it too (useFeedsThere), and somebody may be writing in one. */
export function useBotFeeds(key: string): readonly BotFeed[] | null {
  const at = parseBotKey(key);
  const here = onComputer(at?.computerId).enabled;
  const cap = source.useQuery<boolean, string>('feedsCap', at?.computerId ?? '', { enabled: here });
  const enabled = here && cap.data === true;
  const q = source.useQuery<BotFeed[], { computerId: string; realm: string }>('feeds', { computerId: at?.computerId ?? '', realm: at?.realm ?? '' }, { enabled });
  return enabled ? feedsKnown(q) : null;
}

/** What the Feed tab knows of the Feeds on a Bot's computer. `old`: its agent has none yet. `off`: it refuses them, as it does where
 *  Feeds are switched off. */
export type FeedsThere = { k: 'reading' } | { k: 'failed'; error: unknown } | { k: 'old' } | { k: 'off' } | { k: 'known'; feeds: readonly BotFeed[] };

export function useFeedsThere(key: string): { now: FeedsThere; retry: () => void } {
  const at = parseBotKey(key);
  const here = onComputer(at?.computerId).enabled;
  const cap = source.useQuery<boolean, string>('feedsCap', at?.computerId ?? '', { enabled: here });
  const enabled = here && cap.data === true;
  const q = source.useQuery<BotFeed[], { computerId: string; realm: string }>('feeds', { computerId: at?.computerId ?? '', realm: at?.realm ?? '' }, { enabled });
  const known = enabled ? feedsKnown(q) : null;
  const now: FeedsThere = known ? { k: 'known', feeds: known }
    : cap.data === undefined ? (cap.isError ? { k: 'failed', error: cap.error } : { k: 'reading' })
    : !cap.data ? { k: 'old' }
    : !q.isError ? { k: 'reading' }
    : feedsRefused(q) ? { k: 'off' }
    : { k: 'failed', error: q.error };
  return { now, retry: () => { void cap.refetch(); if (enabled) void q.refetch(); } };
}

/** Reads the Feeds of the Bots anew: what was answered in the tab "Feed" is not in the last list yet. */
export function rereadBotFeeds(): void {
  void source.invalidate(['feeds']);
}

/** The same once a Bot was taken out of a Feed, with the Bot itself: whether it answers others follows from its Feeds. */
export function rereadBotAndFeeds(): void {
  void source.invalidate(['feeds', 'view']);
}

/** Claude Code on a computer, in a realm (null: the context's): New Bot's Runs on, read only while that choice shows. */
export function useClaudeOn(computerId: string | undefined, realm: string | null, enabled: boolean) {
  return source.useQuery<DelegatedHere, { computerId: string; realm: string | null }>('claudeOn', { computerId: computerId ?? '', realm }, { enabled: enabled && onComputer(computerId).enabled });
}

let checkSeq = 0;
/** What the Bot's agent can do for voice: each flag undefined until its computer's /version answers (and after a failed read), never false for "not known". */
export function useVoiceCaps(key: string | undefined): VoiceCaps {
  const { enabled } = on(key);
  return voiceCapsNow(source.useQuery<VoiceCaps, string>('voiceCaps', key ?? '', { enabled }), enabled);
}

/** The voice flags a read shows now: a failed read, or one that is off (its computer is no longer reachable), is
 *  unknown even when an earlier one answered (the query keeps that answer), so a stale "no" or "yes" never outlives it. */
export function voiceCapsNow(q: { data?: VoiceCaps; isError: boolean }, enabled = true): VoiceCaps {
  return !enabled || q.isError || q.data === undefined ? VOICE_CAPS_UNKNOWN : q.data;
}

/** "Check it works": each press reads the Bot's voice readiness once, anew. The answer is the last press's, never an earlier one's. */
export function useVoiceCheck(key: string | undefined, config: SpeechConfig | null) {
  // What was checked: the Bot and the setting it held. A result belongs to that and goes when it changes (a save, another writer's change).
  const sig = `${key ?? ''}|${JSON.stringify(config?.raw ?? null)}`;
  const [st, setSt] = useState({ n: 0, sig: '' });
  // A press belongs to the settings it was made for: when they change it is spent for good, so coming back to them reads nothing.
  if (st.n > 0 && st.sig !== sig) setSt({ n: 0, sig: '' });
  const live = st.n > 0 && st.sig === sig;
  const q = source.useQuery<VoiceCheck, { key: string; n: number }>('voiceCheck', { key: key ?? '', n: live ? st.n : 0 }, { enabled: live && on(key).enabled });
  return { run: () => setSt({ n: ++checkSeq, sig }), asked: live, checking: live && q.isFetching, result: live ? q.data : undefined, failed: live && !q.isFetching && q.isError };
}

export const useMessageTask = (botKey: string, sessionId: string, reads: ReadonlyArray<{ refetch: () => unknown }> = []) =>
  useChange<TaskMessageAnswer, { sessionId: string; text: string }>('sendMessage', sendMessageCall, ['log', 'view'], { botKey, sessionId }, reads);

/** Stop one turn: the turn is named by the press (the one the person was shown), never read again later, so a turn that started since is
 *  never cancelled; `matched` false says that turn had ended already and nothing was stopped; null: the answer did not say
 *  (never read as "already ended": the view says what runs). */
export const useStopTurn = (c: { botKey: string }) =>
  useChange<{ matched: boolean | null }, { turnId: string }>(
    'stopTurn',
    async (v: { botKey: string; turnId: string }) => {
      const raw = await api(ROUTES.cancel, { ...botCall(v.botKey), body: { turn_id: v.turnId } });
      const matched = asObj(raw)?.matched;
      return { matched: typeof matched === 'boolean' ? matched : null };
    },
    ['view', 'bots', 'computerBots'],
    { ...c },
  );

export interface SayVars {
  botKey: string;
  /** The Bot's own id, which another Bot made later under the same key does not have; left out where the agent names none. */
  uid?: string;
  text: string;
  attachments?: readonly InlineFile[];
  manifest?: readonly FileManifest[];
  /** A key of its own, the same for every send of these words (firstWords.ts): the agent takes a key once. */
  idem?: string;
}
/** What the Bot answered a message: posted (its turn started: turnId) or queued (it waits for the Bot's current turn to end). */
export interface SayAnswer {
  messageId: string;
  state: 'posted' | 'queued';
  turnId: string | null;
  files?: readonly BotFileRef[];
}
/** The reasons a dropped message may name (the agent's dropped receipt); any other reason reads as its family's words. */
export const DROP_REASONS = ['access_revoked', 'key_conflict', 'file_unavailable', 'file_busy', 'file_too_large', 'outcome_unknown'] as const;
/** A message the Bot took and then stopped trying to deliver (`state: dropped`). Its key keeps answering this. `reason`
 *  outcome_unknown: delivery could not be confirmed, so the person looks at the conversation before sending it again; any
 *  other reason: it was not delivered. '' when the agent named none. */
export interface SayDropped {
  messageId: string;
  state: 'dropped';
  reason: string;
}
/** A dropped receipt: a message id, no turn, a reason when named (a lowercase word, else ''). null for any other shape. */
export function sayDroppedOf(raw: unknown): SayDropped | null {
  const b = obj(raw);
  if (b?.state !== 'dropped' || typeof b.message_id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(b.message_id)) return null;
  if (b.turn_id !== undefined && b.turn_id !== '') return null;
  if (b.reason !== undefined && (typeof b.reason !== 'string' || !/^[a-z0-9_]{0,64}$/.test(b.reason))) return null;
  return { messageId: b.message_id, state: 'dropped', reason: typeof b.reason === 'string' ? b.reason : '' };
}
/** The documented reasons that mean the message was definitely not delivered. */
export const DEFINITE_DROPS: readonly string[] = DROP_REASONS.filter((r) => r !== 'outcome_unknown');
/** A dropped message whose delivery is not known: it stays held (Check again cannot learn more, the key keeps this answer).
 *  So does a drop that names no reason, or one this Hub does not know: only a documented definite reason frees it. */
export const droppedUnknown = (d: SayDropped): boolean => !DEFINITE_DROPS.includes(d.reason);

/** The answer of POST /bots/{id}/messages or of the by-key read; null for any other shape (a 2xx that names no message). */
export function sayAnswerOf(raw: unknown): SayAnswer | SayDropped | null {
  const b = obj(raw);
  if (b?.state === 'dropped') return sayDroppedOf(b);
  // A reason belongs to a drop only: a posted or queued answer that names one contradicts itself.
  if (b?.reason !== undefined) return null;
  const read = classifyBotMessage({ ok: true, b });
  if (read.t !== 'found' || (read.state === 'queued' && b?.turn_id !== undefined && b.turn_id !== '')) return null;
  const files = fileRefsOf(b?.files, FILE_COUNT);
  if (files === null) return null;
  return { messageId: read.id, state: read.state, turnId: read.turn ?? null, ...(files ? { files } : {}) };
}

/** The turn a Stop confirm is for, and when the view was read for it. */
export interface FrozenTurn {
  turn: string | null;
  at: number;
}

/**
 * The turn a Stop confirm is for: the first turn the view reads while the confirm is open, frozen until the confirm closes or the Bot
 * changes. A view not read yet (`undefined`) freezes nothing: null, and the confirm waits (a confirm opened by link
 * before the read still opens on the read's turn). No turn at that read (null) freezes none: the confirm stays off. A turn that
 * starts after the freeze is never taken, so Stop never cancels a later turn; the confirm names the read time (`at`) so the person
 * knows which turn stops.
 */
export function useFrozenTurn(open: boolean, botKey: string, viewTurn: string | null | undefined, now: () => number = Date.now): FrozenTurn | null {
  const [f, setF] = useState<(FrozenTurn & { key: string }) | null>(null);
  if (!open) {
    if (f !== null) setF(null);
    return null;
  }
  if (f !== null && f.key === botKey) return { turn: f.turn, at: f.at };
  if (viewTurn === undefined) {
    if (f !== null) setF(null);
    return null;
  }
  const next = { key: botKey, turn: viewTurn, at: now() };
  setF(next);
  return { turn: next.turn, at: next.at };
}

/**
 * The uid a reset, forget, purge or Delete confirm is for: the Bot's uid as the view read it when the confirm opened (`key`
 * names the Bot and the confirm), kept until it closes or the key changes. The change sends it (expect_uid), so a Bot replaced
 * under the same id while the confirm is open (the view's refresh reads a new uid) is refused by the agent, never acted on.
 * A view not read yet keeps nothing (undefined); the confirm then sends the uid the view holds at the press.
 */
export function useFrozenUid(open: boolean, key: string, viewUid: string | undefined): string | undefined {
  const [f, setF] = useState<{ key: string; uid: string } | null>(null);
  if (!open) {
    if (f !== null) setF(null);
    return undefined;
  }
  if (f !== null && f.key === key) return f.uid;
  if (viewUid === undefined) {
    if (f !== null) setF(null);
    return undefined;
  }
  setF({ key, uid: viewUid });
  return viewUid;
}

/** What a Check again of a held message found: the Bot has it (and the hold is freed), or nothing is concluded (it stays held). */
export type SayCheck = { t: 'found'; answer: SayAnswer } | { t: 'missing' } | { t: 'accepting' } | { t: 'unknown' }
  /** The Bot took the message and then dropped it: freed when the reason says it was not delivered, still held (Stop
   *  tracking only) when its delivery is unknown (droppedUnknown). */
  | { t: 'dropped'; dropped: SayDropped; held: boolean };

/** How soon a read that failed is asked again while nothing is known yet. */
const CAP_AGAIN_MS = 5000;
/** What was read once stands through a refresh that fails: a network that is gone for a moment takes nothing away. */
export function useFileCap(botKey: string, enabled: boolean): FileCap {
  const asks = enabled && on(botKey).enabled;
  const [soon, setSoon] = useState(false);
  const q = filesSource.useQuery<boolean | 'away', string>('fileCap', botKey, { enabled: asks, ...(soon ? { refetchInterval: CAP_AGAIN_MS } : {}) });
  const blind = asks && q.isError && q.data === undefined;
  useEffect(() => setSoon(blind), [blind]);
  if (!asks) return null;
  return q.data ?? (q.errorUpdateCount >= 2 ? 'failed' : null);
}
/** Asks again now ("Check again"). */
export const rereadFileCap = (): void => void filesSource.invalidate(['fileCap']);

/** How often the session is asked again while it waits on something else than the Bot's read names. */
const GATE_OTHER_MS = 8000;

/**
 * The whole call the Bot's approval is about, read from its session for every approval (each has its own read: id and
 * generation are in the key). `onNone`: the session names no approval any more, so the Bot itself is asked again; its own read
 * is what ends the card. It is on its way until there is a first answer, and after a person's own Try again; a read that repeats
 * itself leaves what the card says as it is. Try again asks the Bot where its read names no session to ask.
 */
export function useGateWhole(key: string, gate: Gate | null, onNone: () => void): { read: GateRead; again: () => void } | undefined {
  const sid = gate?.session ?? '';
  const asks = gate?.type === 'confirm';
  const [other, setOther] = useState('');
  const mine = gate ? `${key}:${gate.id}:${gate.generation}` : '';
  const enabled = asks && sid !== '' && on(key).enabled;
  const q = filesSource.useQuery<GateWhole, GateWholeParam>('gateWhole', { key, sid, gate: gate?.id ?? '', generation: gate?.generation ?? 0 }, { enabled, refetchInterval: other === mine ? GATE_OTHER_MS : false });
  const said = enabled ? q.data : undefined;
  useEffect(() => setOther(said?.k === 'other' ? mine : ''), [said?.k, mine]);
  const none = said?.k === 'unsaid' && said.none === true;
  const ask = useRef(onNone);
  ask.current = onNone;
  useEffect(() => { if (none) ask.current(); }, [none, mine]);
  const [asked, setAsked] = useState(false);
  const fetching = q.isFetching;
  useEffect(() => { if (!fetching) setAsked(false); }, [fetching, mine]);
  if (!asks) return undefined;
  const loading = enabled && (q.isPending || (fetching && (said === undefined || (asked && said.k !== 'call'))));
  const again = () => {
    if (!enabled) { ask.current(); return; }
    setAsked(true);
    void q.refetch();
  };
  return { read: gateReadOf(gate, { data: said, loading }), again };
}

/** The leadFiles read's params: the Bot, the session its view names now and the Bot's uid. */
interface LeadFilesParam {
  key: string;
  sid: string;
  uid: string;
}

/** The Bot and its identity: a Bot made again under the same address never shows the files read for the one before it. */
interface FileListParam { key: string; uid: string }
/** How often the Files tab asks again while it is open; the Bot's log asks sooner (made.data.ts). */
export const FILES_POLL_MS = 15000;

export interface FileListRead {
  /** The last answer; undefined before the first. It stays while a later read fails. */
  listed: ListedFiles | undefined;
  /** The computer's agent said that it keeps no files for a Bot. */
  tooOld: boolean;
  /** The last read's error; null after a good one. */
  error: unknown;
  refetch: () => void;
}

/** The files the Bot shared and was sent. Asked only of an agent that lists bot_files; `open` (the Files tab is shown) asks again
 *  on a timer. While the computer does not run (`runs`) nothing is asked and what was read stays. */
export function useFileList(botKey: string, uid: string | undefined, o: { runs: boolean; open: boolean }): FileListRead {
  const computerId = parseBotKey(botKey)?.computerId;
  const here = uid !== undefined && o.runs && onComputer(computerId).enabled;
  const cap = source.useQuery<boolean, string>('filesCap', computerId ?? '', { enabled: here });
  const q = source.useQuery<Record<string, ListedFiles>, FileListParam>('fileList', { key: botKey, uid: uid ?? '' }, { enabled: here && cap.data === true, refetchInterval: o.open ? FILES_POLL_MS : false });
  const { refetch: readCap } = cap;
  const { refetch: readList } = q;
  const known = cap.data === true;
  const refetch = useCallback(() => { if (here) void (known ? readList() : readCap()); }, [here, known, readList, readCap]);
  return {
    // The sample answers for every Bot at once, and names only those that have files.
    listed: q.data ? (q.data[botKey] ?? { files: [], unread: 0, more: false }) : undefined,
    tooOld: cap.data === false,
    error: known ? q.error : cap.data === undefined ? cap.error : null,
    refetch,
  };
}

/** The folders that sessions of the Bot work in, by session; one that is not read, or cannot say, is not among them. While the
 *  computer does not run (`runs`) nothing is asked and what was read stays. */
export function useSessionFolders(botKey: string, uid: string | undefined, sessions: readonly string[], runs: boolean): ReadonlyMap<string, string> {
  const params = uid === undefined || !on(botKey).enabled ? [] : sessions.map((sid): LeadFilesParam => ({ key: botKey, sid, uid }));
  const qs = source.useQueries<Record<string, string | null>, LeadFilesParam>('sessionFolder', params, { enabled: runs });
  return new Map(params.flatMap(({ sid }, i) => {
    const path = qs[i]?.data?.[sid];
    return path ? [[sid, path] as const] : [];
  }));
}

/**
 * Whether the Bot's current conversation can take files ('off': it started before its lead had file tools; a restart turns
 * them on). null while not known: no session yet (a reset that has not opened the next one), a read not answered or failed,
 * or an answer that cannot say. Read only while `enabled` (the composer would offer files).
 */
export function useLeadFiles(botKey: string, sessionId: string | null | undefined, uid: string, enabled: boolean): LeadFiles | null {
  const { live, q } = useLeadRead(botKey, sessionId, uid, enabled);
  return live && !q.isError ? (q.data?.files ?? null) : null;
}
/** The folder the Bot's current conversation works in, from the same read (never one of its own); '' while not known. */
export function useBotFolder(botKey: string, sessionId: string | null | undefined, uid: string, enabled: boolean): string {
  const { live, q } = useLeadRead(botKey, sessionId, uid, enabled);
  return live ? (q.data?.folder ?? '') : '';
}
function useLeadRead(botKey: string, sessionId: string | null | undefined, uid: string, enabled: boolean) {
  const sid = sessionId ?? '';
  const live = enabled && sid !== '' && uid !== '' && on(botKey).enabled;
  const q = filesSource.useQuery<{ files: LeadFiles | null; folder: string }, LeadFilesParam>('leadFiles', { key: botKey, sid, uid }, { enabled: live });
  return { live, q };
}

/** The file's own bytes, unchanged; over `max` it rejects with `code: 'too_large'`. */
export async function readBotFile(botKey: string, id: string, max: number | undefined, signal: AbortSignal): Promise<Uint8Array> {
  const got = await download(ROUTES.fileContent, { ...fileInput({ botKey, id }), query: { variant: 'original' }, maxBytes: Math.min(max ?? FILE_MAX, FILE_MAX), signal });
  return new Uint8Array(await new Blob(got.parts).arrayBuffer());
}

export async function readFilePreview(botKey: string, id: string, signal: AbortSignal): Promise<Blob | null> {
  const got = await download(ROUTES.fileContent, { ...fileInput({ botKey, id }), query: { variant: 'preview' }, maxBytes: FILE_MAX, signal });
  const bytes = new Uint8Array(await new Blob(got.parts).arrayBuffer());
  const type = attach.sniff(bytes);
  return type === 'image/png' || type === 'image/jpeg' || type === 'image/gif' || type === 'image/webp' ? new Blob([bytes], { type }) : null;
}

export async function saveBotFile(botKey: string, file: Pick<BotFileRef, 'id' | 'name'>, signal: AbortSignal): Promise<void> {
  const got = await download(ROUTES.fileContent, { ...fileInput({ botKey, id: file.id }), query: { variant: 'original' }, maxBytes: FILE_MAX, signal });
  if (signal.aborted) return;
  const result = save(file.name, got.parts, { maxBytes: FILE_MAX, type: 'application/octet-stream' });
  if ('refused' in result) throw { code: result.refused };
}

/** Puts one file into the Bot's chat, before anything names it: its id, for what is sent next (an answer in a Feed). `key`: the file's
 *  own, the same for every try. null: the Bot does not hold it ready any more, so it has to go up under a new key. */
export async function uploadBotFile(botKey: string, file: { readonly name: string; readonly bytes: Uint8Array<ArrayBuffer> }, key: string, signal: AbortSignal): Promise<string | null> {
  const raw = await uploadAgent(ROUTES.fileUpload, { ...fileBotCall(botKey), query: { name: file.name }, body: file.bytes, idem: key, signal });
  const kept = fileRefOf(obj(raw)?.file);
  if (kept === null) throw { kind: 'unavailable', status: 200, code: 'BAD_ANSWER' };
  return kept.state === 'staged' ? kept.id : null;
}

export function useFileDelete(v: FileTarget) {
  const m = filesSource.useMutation<boolean, FileTarget>('fileDelete');
  useChangesVersion();
  const h = heldChanges(FILE_DELETE_LOCK).find((row) => {
    const id = obj(row.identity);
    return id?.botKey === v.botKey && id.uid === v.uid && id.id === v.id && id.ref === v.ref && filesSource.heldBy('fileDelete', row) === 'self';
  });
  const refresh = () => void source.invalidate(['log', 'archive', 'view', 'fileList']);
  const check = async () => {
    if (!h?.hold) return false;
    // This is the metadata read for the held file, including the file id and ref checked in its answer.
    try {
      const raw = await api(ROUTES.file, { ...fileInput(v), recovers: true });
      if (!fileDeleted(raw, v) || !await m.complete(v, h.hold)) return false;
      refresh();
      return true;
    } catch { return false; }
  };
  const remove = async () => {
    const r = await m.mutateAsync(v);
    if (r.outcome === 'done') refresh();
    // The agent's 503 without details.reason outcome_unknown applied nothing (its files were unavailable): not a hold.
    if (r.outcome === 'pending' && r.hold && r.code === 'service_unavailable' && r.details?.reason !== 'outcome_unknown' &&
      await m.discard(v, r.hold)) return { ...r, outcome: 'failed' as const };
    return r;
  };
  const hold = h?.hold;
  // Stop tracking frees only the hold the card showed, never a newer one for the same file.
  const dismiss = (shown: typeof hold) => shown !== undefined && shown === hold ? m.dismiss(v, shown) : Promise.resolve(false);
  return { hold, check, remove, sending: m.isPending, dismiss };
}

/** A lost send holds its key and file manifest across a reload. Check again reads the captured Bot's receipt and proves the ordered digests.
 *  `uid`: the Bot's own id. A send to another Bot under the same key (deleted since) is not this one's; one that names no uid
 *  could be, and counts. */
export function useSay(botKey: string, uid = '') {
  const m = source.useMutation<SayAnswer | SayDropped | null, SayVars>('say');
  const fm = filesSource.useMutation<SayAnswer | SayDropped | null, SayVars>('say');
  useChangesVersion();
  const mine = (identity: unknown): boolean => {
    const of = obj(identity);
    return of?.botKey === botKey && (uid === '' || typeof of.uid !== 'string' || of.uid === uid);
  };
  const held = botKey === '' ? undefined : heldChanges(SAY_LOCK).find((h) => mine(h.identity) && source.heldBy('say', h) === 'self');
  // Also a send that another box of this Bot began (closed since, or in another tab): until it is answered, a new one is refused.
  const sends = botKey === '' ? [] : sendingChanges(SAY_LOCK).filter((x) => mine(x.identity));
  const out = sends.length > 0;
  const [checking, setChecking] = useState(false);
  /** Fixture mode holds nothing: a first message whose answer the sample loses is held here. */
  const [sampleHeld, setSampleHeld] = useState(false);
  // The held send's own lock: it names the uid only when that send did.
  const heldUid = obj(held?.identity)?.uid;
  const vars: SayVars = { botKey, text: '', ...(typeof heldUid === 'string' ? { uid: heldUid } : {}) };
  const check = async (): Promise<SayCheck> => {
    if (sampleHeld) return { t: 'missing' };
    const h = held;
    const identity = obj(h?.identity);
    const manifest = identity?.manifest === undefined ? [] : manifestOf(identity.manifest);
    const key = typeof identity?.botKey === 'string' ? identity.botKey : '';
    const target = parseBotKey(key);
    if (!h?.key || !h.hold || !target || !manifest || checking) return { t: 'unknown' };
    setChecking(true);
    try {
      let raw: unknown;
      try {
        raw = await api(botMessageByKey, { target: fileBotCall(key).target, realm: target.realm, params: { id: target.id, key: h.key }, recovers: true });
      } catch (error) {
        const r = classifyBotMessage({ ok: false, e: error });
        return { t: r.t === 'found' ? 'unknown' : r.t };
      }
      const b = obj(raw);
      if (b?.state === 'dropped') {
        // The key's own receipt: when it lists files they are the held ones, in order. Not delivered frees the hold; an
        // unknown delivery keeps it (the key keeps answering the same), and nothing is ever sent again from here.
        // A held file send needs its ordered digests on the receipt, whatever the reason.
        const dropped = sayDroppedOf(b);
        if (!dropped || !receiptMatches(b.files, manifest)) return { t: 'unknown' };
        if (droppedUnknown(dropped)) return { t: 'dropped', dropped, held: true };
        if (!await fm.complete(vars, h.hold)) return { t: 'unknown' };
        void source.invalidate(['log', 'view']);
        return { t: 'dropped', dropped, held: false };
      }
      const r = classifyBotMessage({ ok: true, b });
      if (r.t !== 'found' || b?.reason !== undefined || (r.state === 'queued' && b?.turn_id !== undefined && b.turn_id !== '') ||
        !receiptMatches(b?.files, manifest) || !await fm.complete(vars, h.hold)) return { t: 'unknown' };
      void source.invalidate(['log', 'view']);
      return { t: 'found', answer: { messageId: r.id, state: r.state, turnId: r.turn ?? null } };
    } finally {
      setChecking(false);
    }
  };
  /** Asks the Bot for a message of words alone by its key, where nothing is held yet: after a reload the send of the page that is gone
   *  counts as under way for up to two minutes (core/change-store.ts). Reads only; letGo below ends that wait. */
  const ask = async (key: string): Promise<SayAnswer | null> => {
    const target = parseBotKey(botKey);
    if (!target) return null;
    try {
      const answer = sayAnswerOf(await api(botMessageByKey, { target: fileBotCall(botKey).target, realm: target.realm, params: { id: target.id, key }, recovers: true }));
      return answer === null || answer.state === 'dropped' ? null : answer;
    } catch { return null; }
  };
  /** Ends the wait for a message whose page is gone, once the Bot confirms that very message by its key and with its files: the
   *  next one can go. null: it still waits (that page lives, or the Bot did not confirm it), as it does without this. */
  const letGo = async (): Promise<SayAnswer | null> => {
    const target = parseBotKey(botKey);
    if (!target) return null;
    let answer: SayAnswer | null = null;
    const done = await fm.letGo({ botKey, text: '', ...(uid ? { uid } : {}) }, async (key, identity) => {
      const of = obj(identity);
      const manifest = of?.manifest === undefined ? [] : manifestOf(of.manifest);
      if (of?.botKey !== botKey || !manifest) return false;
      const b = obj(await api(botMessageByKey, { target: fileBotCall(botKey).target, realm: target.realm, params: { id: target.id, key }, recovers: true }));
      const r = classifyBotMessage({ ok: true, b });
      if (r.t !== 'found' || b?.state === 'dropped' || b?.reason !== undefined || !receiptMatches(b?.files, manifest)) return false;
      answer = { messageId: r.id, state: r.state, turnId: r.turn ?? null };
      return true;
    });
    return done ? answer : null;
  };
  const send = async (text: string, attachments?: readonly InlineFile[], manifest?: readonly FileManifest[], idem?: string) => {
    const to = { botKey, ...(uid ? { uid } : {}), text, ...(idem ? { idem } : {}) };
    const plain = !attachments?.length;
    const r = await (plain ? m.mutateAsync(to) : fm.mutateAsync({ ...to, attachments, manifest }));
    if (__HUB_FIXTURES__ && fixtureModeActive() && r.outcome === 'done') {
      const end = idem ? sampleFirst(botKey) : null;
      if (end) {
        setSampleHeld(end.outcome === 'pending');
        return { ...r, ...end, data: undefined };
      }
      sampleHears(botKey, text);
    }
    if (!plain && r.outcome === 'done') void source.invalidate(['log', 'view']);
    return r;
  };
  const stopTracking = async () => {
    if (sampleHeld) {
      setSampleHeld(false);
      return true;
    }
    return held?.hold ? fm.dismiss(vars, held.hold) : false;
  };
  const own = m.isPending || fm.isPending;
  // `away`: the send that is out left from another tab, or from this one before it was loaded again (isPending is true for those too).
  return { send, ask, letGo, held: held !== undefined || sampleHeld, hold: held?.hold, heldFiles: manifestOf(obj(held?.identity)?.manifest), check, checking, stopTracking, sending: own || out, away: sends.some((x) => !x.here) };
}

/**
 * Why Delete Bot stopped (the change's `code` on a 'failed' outcome; fixed words, never a value):
 *   BOT_LINK_UNREAD         the Bot's public links could not be read: nothing was sent.
 *   BOT_LINK_OTHER          a link under this Bot's computer, realm and id names another Bot (an earlier one's): nothing was sent.
 *   BOT_LINK_NO_ACCESS      this sign-in may not read or remove public links: nothing was deleted.
 *   BOT_LINK_OWNER_ONLY     only the project's owner may remove the link (403 BOT_URL_OWNER_ONLY), or see it (an empty list read by
 *                           anyone else): the Bot was not deleted.
 *   BOT_LINK_KEPT           the link's removal was refused: the Bot was not deleted.
 *   BOT_LINK_GONE_BOT_KEPT  the link was removed in this run, then the Bot's own delete was refused or not sent: the Bot stays, without a link.
 */
export const DELETE_BOT_CODES = ['BOT_LINK_UNREAD', 'BOT_LINK_OTHER', 'BOT_LINK_NO_ACCESS', 'BOT_LINK_OWNER_ONLY', 'BOT_LINK_KEPT', 'BOT_LINK_GONE_BOT_KEPT'] as const;
export type DeleteBotCode = (typeof DELETE_BOT_CODES)[number];
const deleteStop = (code: DeleteBotCode, e?: unknown): { code: DeleteBotCode; status?: number } => {
  const status = (e as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? { code, status } : { code };
};

/** Whose a link row is: this Bot's (its uid; or its computer, realm and id while a uid is unknown), another Bot's at this
 *  Bot's computer, realm and id (a uid that is not this Bot's), or neither. */
function linkWhose(u: Raw, p: { computerId: string; realm: string; id: string }, uid: string): 'mine' | 'other' | 'none' {
  const b = obj(u?.bot);
  if (uid !== '' && b?.uid === uid) return 'mine';
  if (u?.computer_id !== p.computerId || b?.realm !== p.realm || b?.id !== p.id) return 'none';
  return uid !== '' && b?.uid !== '' ? 'other' : 'mine';
}

/** How many pages of a computer's Bot URLs Delete Bot reads before it calls the list unread (100 a page). */
const LINK_PAGES_MAX = 20;

/**
 * The ids of the public links (Bot URLs) that are this Bot's, from a fresh read of its computer's links, every page:
 * the link of its uid, and a link under its computer, realm and id that names no other uid.
 * Throws when a page fails, the list does not end, or a row cannot be read as written (no id, no Bot under this
 * computer, a cursor that is neither null nor text): an unread list is never "no link".
 * A link under this Bot's computer, realm and id that names ANOTHER uid is some other Bot's (this one was replaced, or the
 * link is an older Bot's): it is never removed here, and the Bot is not deleted past it (BOT_LINK_OTHER; the Link tab removes it).
 * The API lists a computer's links to its project's owner alone and gives anyone else an empty list, never a refusal: a list
 * with no row is "no link" only once the computer's project is read as the caller's own (linksVisible), else BOT_LINK_OWNER_ONLY.
 */
export async function botLinkIds(v: { botKey: string; uid: string }): Promise<string[]> {
  const p = parseBotKey(v.botKey);
  if (!p || p.computerId === '') throw { code: 'BOT_LINK_UNREAD' };
  const ids: string[] = [];
  let rows = 0;
  let cursor: string | undefined;
  for (let page = 0; page < LINK_PAGES_MAX; page++) {
    const d = obj(dataOf(await api(ROUTES.urlList, { query: { computer_id: p.computerId, limit: 100, ...(cursor ? { cursor } : {}) } })));
    if (!d || !Array.isArray(d.bot_urls)) throw { code: 'BOT_LINK_UNREAD' };
    for (const row of d.bot_urls as unknown[]) {
      rows += 1;
      const u = obj(row);
      if (!u || typeof u.id !== 'string' || u.id === '') throw { code: 'BOT_LINK_UNREAD' };
      const b = obj(u.bot);
      const here = u.computer_id === p.computerId;
      if (here && (!b || typeof b.realm !== 'string' || typeof b.id !== 'string' || typeof b.uid !== 'string')) throw { code: 'BOT_LINK_UNREAD' };
      const whose = linkWhose(u, p, v.uid);
      if (whose === 'other') throw { code: 'BOT_LINK_OTHER' };
      if (whose === 'mine' && !ids.includes(u.id)) ids.push(u.id);
    }
    const next = d.next_cursor;
    if (next === null) {
      if (rows === 0) await linksVisible(p.computerId);
      return ids;
    }
    if (typeof next !== 'string' || next === '') throw { code: 'BOT_LINK_UNREAD' };
    cursor = next;
  }
  throw { code: 'BOT_LINK_UNREAD' };
}

/** An empty link list counts only for the owner of the computer's project: read fresh, it must name the account this page
 *  acts for (BOT_LINK_OWNER_ONLY when it names another; BOT_LINK_UNREAD when either is not known). A collaborator's Delete Bot
 *  would otherwise delete the Bot and leave the owner's public link up, a link no page of theirs shows. */
async function linksVisible(computerId: string): Promise<void> {
  const pid = computerTarget(computerId).project.id;
  const me = capture().account;
  if (pid === '' || !me) throw { code: 'BOT_LINK_UNREAD' };
  const owner = str(dataOf(await api(ROUTES.project, { params: { pid } }))?.user_id);
  if (owner === '') throw { code: 'BOT_LINK_UNREAD' };
  if (owner !== me) throw { code: 'BOT_LINK_OWNER_ONLY' };
}

/**
 * Delete Bot: its public link first, then the Bot, strictly in that order, each step sent once. The agent's delete is
 * invisible to the Hoody API, so a Bot deleted before its link would leave a live link no page shows.
 *   - The links are read fresh; an unread list sends nothing (BOT_LINK_UNREAD, BOT_LINK_NO_ACCESS), nor does an empty one read
 *     by someone other than the project's owner (BOT_LINK_OWNER_ONLY: the API shows them none of its links).
 *   - Each link is read again right before its removal; one that no longer names this Bot is left alone. A removal's
 *     answer must name the link and say `removed`, else its outcome is unknown.
 *   - A link's removal that may have gone through is the change's own unknown outcome: the Bot is not deleted, and a
 *     later press reads the links again first (a link that went is not removed twice). A link already gone (404) is gone.
 *   - A refused removal ends the flow with the Bot kept (BOT_LINK_OWNER_ONLY, BOT_LINK_KEPT).
 *   - The Bot's own delete keeps its outcome; refused or never sent after a link went in this run it says so
 *     (BOT_LINK_GONE_BOT_KEPT). Its unknown outcome stays unknown.
 */
export async function deleteBotFlow(v: { botKey: string; uid: string }): Promise<void> {
  const ctx = capture();
  let ids: string[];
  try {
    ids = await botLinkIds(v);
  } catch (e) {
    if (outcomeOf(e) === 'stale') throw e;
    const c = (e as { code?: unknown } | null)?.code;
    throw deleteStop(c === 'TOKEN_LACKS' ? 'BOT_LINK_NO_ACCESS' : c === 'BOT_LINK_OTHER' ? 'BOT_LINK_OTHER' : c === 'BOT_LINK_OWNER_ONLY' ? 'BOT_LINK_OWNER_ONLY' : 'BOT_LINK_UNREAD', e);
  }
  let removed = 0;
  const p = parseBotKey(v.botKey);
  for (const id of ids) {
    // The link is read once more right before its removal: the API removes by id whatever the link names by then, so a
    // link re-pointed to another Bot since the list is left alone (it is not this Bot's any more).
    try {
      const u = obj(dataOf(await api(ROUTES.urlGet, { params: { id } })));
      if (!p || !u || u.id !== id) throw { code: 'BOT_LINK_UNREAD' };
      // Re-pointed to another computer it keeps its uid, and it is not this Bot's link any more.
      if (u.computer_id !== p.computerId) continue;
      const b = obj(u.bot);
      if (!b || typeof b.realm !== 'string' || typeof b.id !== 'string' || typeof b.uid !== 'string') throw { code: 'BOT_LINK_UNREAD' };
      if (linkWhose(u, p, v.uid) !== 'mine') continue;
    } catch (e) {
      const x = e as { status?: unknown; code?: unknown } | null;
      if (outcomeOf(e) === 'stale') throw e;
      if (x?.status === 404 && x.code === 'BOT_URL_NOT_FOUND') continue;
      throw deleteStop(x?.code === 'TOKEN_LACKS' ? 'BOT_LINK_NO_ACCESS' : removed > 0 ? 'BOT_LINK_GONE_BOT_KEPT' : 'BOT_LINK_UNREAD', e);
    }
    try {
      const done = obj(dataOf(await api(ROUTES.urlDelete, { params: { id } })));
      // An answer that does not say this link is removed proves nothing: the removal is unknown, the Bot is not deleted.
      if (!done || done.id !== id || done.state !== 'removed') throw { kind: 'pending', code: 'BOT_LINK_REMOVAL_UNPROVEN' };
      removed += 1;
      noteLinkWrite(id, null);
    } catch (e) {
      const x = e as { status?: unknown; code?: unknown } | null;
      const out = outcomeOf(e, true);
      if (out === 'pending') noteLinkUnsure(id);
      if (out === 'pending' || out === 'stale') throw e;
      if (x?.code === 'TOKEN_LACKS') throw deleteStop('BOT_LINK_NO_ACCESS');
      if (out === 'not_sent') throw e;
      if (x?.status === 404 && x.code === 'BOT_URL_NOT_FOUND') continue;
      throw deleteStop(x?.status === 403 && x.code === 'BOT_URL_OWNER_ONLY' ? 'BOT_LINK_OWNER_ONLY' : 'BOT_LINK_KEPT', e);
    }
    const { refreshPeersAfterLinkChange } = await import('./peers.data');
    if (alive(ctx)) refreshPeersAfterLinkChange(id, v.botKey);
  }
  try {
    await api(ROUTES.remove, { ...botCall(v.botKey), query: botQuery({ uid: v.uid }) });
  } catch (e) {
    const out = outcomeOf(e, true);
    if (removed > 0 && (out === 'failed' || out === 'not_sent')) throw deleteStop('BOT_LINK_GONE_BOT_KEPT', e);
    throw e;
  }
}

export type BotActionName = 'reset' | 'forget' | 'purge' | 'delete' | 'resume' | 'deleteLink';
export const useBotAction = (c: { botKey?: string; uid?: string; linkId?: string } = {}) =>
  // `uid` in the vars: the uid a confirm kept (useFrozenUid), sent in place of the hook's.
  // `suspended` (a resume): the paused count the press saw, the baseline its proof needs.
  useChange<{ timerLeft: boolean } | undefined, { action: BotActionName; computerId?: string; uid?: string; suspended?: number }>(
    'botAction',
    async (v: { botKey: string; uid: string; linkId?: string; action: BotActionName; computerId?: string }) => {
      const q = botQuery(v);
      if (v.action === 'resume') await api(ROUTES.resume, { target: computerTarget(v.computerId ?? '') });
      else if (v.action === 'deleteLink') {
        await linkChange(v.linkId ?? '', () => api(ROUTES.urlDelete, { params: { id: v.linkId ?? '' } }));
        noteLinkWrite(v.linkId ?? '', null);
      }
      else if (v.action === 'delete') {
        // Its timer and programs go only once the Bot is gone: a refused delete leaves it whole. A part of the Hub that does
        // not load (a page left open over a new Hub) never keeps a Bot from being deleted: then a timer may be left.
        const tidy = await import('./ready/live').then((m) => m.tidyOf(v)).catch(() => null);
        await deleteBotFlow(v);
        return tidy ? tidy() : { timerLeft: true };
      }
      else await api(ROUTES[v.action], { ...botCall(v.botKey), query: q });
      return undefined;
    },
    ['bots', 'computerBots', 'view', 'link', 'log'],
    // A hook given a link (`linkId`, even an empty one: no link read yet) is that link's delete and nothing else: it shows,
    // reads back and frees only that link's held delete (holdView), never the Bot's other actions, and with no link id it
    // shows and sends nothing. Without one it is the Bot's actions, and shows no link delete.
    { ...c, ...(c.linkId !== undefined ? { slot: `link.${c.linkId}` } : {}) },
  );

const NO_SEND: Send = async () => {
  throw { code: 'INPUT_INVALID' };
};
/**
 * The links of this Bot whose delete may have gone through, by link id, read from the holds core keeps: they are there
 * after a reload and while another link (a replacement) is shown, when the page itself no longer knows the deleted
 * link's id. Each gets its own Check again and Stop tracking through useBotAction({ linkId }). Fixture mode holds none.
 */
export function useHeldLinkDeletes(botKey: string | undefined): readonly string[] {
  const all = useChange<void, never>('botAction', NO_SEND, ['bots', 'computerBots', 'view', 'link', 'log'], { botKey, slot: 'links' });
  const ids = (all.held() ?? []).map((r) => str(obj(r.identity)?.linkId)).filter((id) => id !== '');
  return [...new Set(ids)].sort();
}

export const useCreateLink = (c: BotCtx) =>
  useChange<BotLink, { label: string; cors: boolean }>(
    'createLink',
    async (v: BotCtx & { label: string; cors: boolean }) => {
      const p = parseBotKey(v.botKey);
      const raw = await api(ROUTES.urlCreate, { body: { computer_id: p?.computerId ?? '', bot: { realm: p?.realm ?? '', id: p?.id ?? '', uid: v.uid }, ...(v.label ? { label: v.label } : {}), cors: v.cors } }).finally(renewLinkOffer);
      return linkOf(dataOf(raw), obj(obj(raw)?.propagation));
    },
    ['link', 'bots', 'computerBots'],
    { ...c },
  );

export const usePatchLink = (linkId: string) =>
  useChange<BotLink, { enabled?: boolean; visitors_enabled?: boolean; cors?: boolean; limits?: BotLink['limits'] }>(
    'patchLink',
    async (v: { linkId: string; enabled?: boolean; visitors_enabled?: boolean; cors?: boolean; limits?: BotLink['limits'] }) => {
      const { linkId: id, ...body } = v;
      const raw = await linkChange(id, () => api(ROUTES.urlPatch, { params: { id }, body }));
      noteLinkWrite(id, raw);
      return linkOf(dataOf(raw), obj(obj(raw)?.propagation));
    },
    ['link'],
    { linkId },
  );

export const usePanic = (linkId: string, peerBotKey?: string) =>
  useChange<BotLink, void>(
    'panic',
    async (v: { linkId: string }) => {
      const raw = await linkChange(v.linkId, () => api(ROUTES.urlPanic, { params: { id: v.linkId } }));
      noteLinkWrite(v.linkId, raw);
      return linkOf(dataOf(raw), obj(obj(raw)?.propagation));
    },
    ['link'],
    { linkId, peerBotKey },
  );

/** The live send of Revoke all keys: one POST, nothing else. */
export async function sendKeyRevokeAll(v: { linkId: string }): Promise<{ revoked: number }> {
  const raw = await api(ROUTES.keyRevokeAll, { params: { id: v.linkId } });
  return { revoked: num(dataOf(raw)?.revoked_count) };
}

/** What a Revoke all reads back: the account's links and, for a Bot that page does not show, its computer's own list
 *  (useBotLink), so a link the Link tab shows from either list can be proved (PROVES.keyRevokeAll). */
export const KEY_REVOKE_ALL_READS: readonly string[] = ['link', 'linkHere'];
/** KEY_REVOKE_ALL_READS as the read-back reads them: of the computers' own lists, only the link's Bot's computer's (the
 *  list's param, slot 7 of the key; the target slot is empty for this realm-route read). Another computer's list, still
 *  cached from a Bot opened earlier, cannot hold this link and could only fail the read-back. No computer: all of them. */
export const keyRevokeAllReads = (computerId?: string): ((k: readonly unknown[]) => boolean) => {
  const link = readsOf(['link']);
  const here = readsOf(['linkHere']);
  return (k) => link(k) || (here(k) && (!computerId || k[7] === computerId));
};
export const useKeyRevokeAll = (linkId: string, computerId?: string, peerBotKey?: string) => useChange<{ revoked: number }, void>('keyRevokeAll', sendKeyRevokeAll, keyRevokeAllReads(computerId), { linkId, peerBotKey });

export const useRepoint = (c: BotCtx & { linkId: string }) =>
  useChange<BotLink, { computerId: string }>(
    'repoint',
    async (v: BotCtx & { linkId: string; computerId: string }) => {
      const p = parseBotKey(v.botKey);
      const raw = await linkChange(v.linkId, () => api(ROUTES.urlRepoint, { params: { id: v.linkId }, body: { computer_id: v.computerId, bot: { realm: p?.realm ?? '', id: p?.id ?? '', uid: v.uid } } }));
      noteLinkWrite(v.linkId, raw);
      return linkOf(dataOf(raw), obj(obj(raw)?.propagation));
    },
    // A moved link's address starts spreading again: the address read is keyed by the changes this page made (noteLinkWrite)
    // and by revision (useLinkAddress), so only that link's address is read again, at once, and nothing from before the move
    // shows, even when the list's read-back fails.
    ['link'],
    { ...c },
  );

/** A fresh secret: copied out of the answer once and wiped from it before anything else sees it. */
async function mintCall(call: (scrub: (a: unknown) => void) => Promise<unknown>): Promise<MintResult> {
  let held: MintResult | null = null;
  await call((a) => {
    const d = dataOf(a);
    if (!d) return;
    held = mintOf(d);
    for (const k of ['secret', 'curl', 'curl_chat', 'curl_mcp']) d[k] = null;
  });
  if (!held) throw { code: 'SCRUB_FAILED' };
  return held;
}

/**
 * What the key form holds (typed text is sent as is; the holder note is trimmed by the form).
 * `holderNote` undefined means the form did not touch it: an edit then leaves the stored note alone (it may have been written
 * elsewhere since this page loaded it), a new key then has none. An empty string on an edit clears the stored note.
 */
export interface KeyFields {
  name: string;
  allowlist: string[];
  /**
   * The expiry as the API takes it: null (none / clear it) or a UTC RFC 3339 time ending in Z. A new key always has one of the two.
   * On an edit, `undefined` means the person left the date alone: it is not sent, so the stored time (which the form only shows as a
   * day) stays exactly as it is.
   */
  expiresAt?: string | null;
  notes: string;
  holderNote?: string;
  /** What the key can do; undefined is not sent: the API then makes a key that can only chat, and an edit leaves the right alone. */
  access?: KeyAccess;
  /** Keep the key's right as it is, decided by the owner (an edit only; it widens nothing, so it asks for no code). */
  accessChosen?: true;
  /** Whether whoever holds the key can send files; undefined is not sent: a new key then cannot, and an edit leaves it alone. */
  files?: boolean;
}

/** Hoody API's bound on a holder note, in characters (code points, not bytes or UTF-16 units). */
export const HOLDER_NOTE_MAX = 1000;
export const holderNoteTooLong = (s: string): boolean => Array.from(s).length > HOLDER_NOTE_MAX;
/** The owner notes' bound, in characters as the API counts them (BOT_NOTES_MAX). */
export const KEY_NOTES_MAX = 500;
export const keyNotesTooLong = (s: string): boolean => Array.from(s).length > KEY_NOTES_MAX;

/** A new key carries a holder note only when there is one. */
export const mintKeyBody = (f: KeyFields) => ({ name: f.name, ...(f.access ? { access: f.access } : {}), ...(f.files ? { files: true } : {}), ipv4_allow: f.allowlist, ...(f.expiresAt ? { expires_at: f.expiresAt } : {}), notes: f.notes, ...(f.holderNote ? { holder_note: f.holderNote } : {}) });

/** An edit's fields: only those the person changed (a field left out is not sent, so a change made elsewhere since the
 *  drawer opened, an address list say, is never overwritten by the form's older copy). */
export type EditKeyFields = Partial<KeyFields>;

/**
 * An edit sends only the fields it carries (the ones the person changed); an empty note clears the note, and a null expiry
 * clears the expiry. The API refuses an empty string as an expiry.
 */
export const editKeyBody = (f: EditKeyFields) => ({
  ...(f.name !== undefined ? { name: f.name } : {}),
  ...(f.access !== undefined ? { access: f.access } : {}),
  ...(f.accessChosen === true ? { access_chosen: true } : {}),
  ...(f.files !== undefined ? { files: f.files } : {}),
  ...(f.allowlist !== undefined ? { ipv4_allow: f.allowlist } : {}),
  ...(f.expiresAt !== undefined ? { expires_at: f.expiresAt } : {}),
  ...(f.notes !== undefined ? { notes: f.notes } : {}),
  ...(f.holderNote !== undefined ? { holder_note: f.holderNote } : {}),
});

/** A mint and a key change read back the same lists as Revoke all (keyRevokeAllReads): a link the Link tab found only
 *  on its computer's own list (linkHere, past the account's page) is proved there too. */
export const useMintKey = (linkId: string, computerId?: string) =>
  useChange<MintResult, KeyFields & { knownKeyIds?: readonly string[] }>(
    'mintKey',
    (v: KeyFields & { linkId: string }) => mintCall((scrub) => api(ROUTES.keyCreate, { params: { id: v.linkId }, body: mintKeyBody(v), scrub })),
    keyRevokeAllReads(computerId),
    { linkId },
  );

export const useRotateKey = (linkId: string) =>
  useChange<MintResult, { keyId: string }>(
    'rotateKey',
    (v: { linkId: string; keyId: string }) => mintCall((scrub) => api(ROUTES.keyRotate, { params: { id: v.linkId, keyId: v.keyId }, scrub })),
    ['link'],
    { linkId },
  );

export const useKeyChange = (linkId: string, computerId?: string) =>
  useChange<LinkKey, { keyId: string; action: 'pause' | 'resume' | 'revoke' | 'edit'; fields?: EditKeyFields }>(
    'keyChange',
    async (v: { linkId: string; keyId: string; action: 'pause' | 'resume' | 'revoke' | 'edit'; fields?: EditKeyFields }) => {
      const p = { id: v.linkId, keyId: v.keyId };
      if (v.action === 'revoke') {
        await api(ROUTES.keyDelete, { params: p });
        return undefined;
      }
      const f = v.fields;
      const body = v.action === 'edit' && f ? editKeyBody(f) : { enabled: v.action === 'resume' };
      const raw = await api(ROUTES.keyPatch, { params: p, body });
      return keyOf(dataOf(raw));
    },
    keyRevokeAllReads(computerId),
    { linkId },
  );

/** What a stop left behind. `programMayRun`: a program the task had running in the background was stopped, and a part of it may
 *  still run (it may, not it does: the agent leaves this out when it knows that nothing is left). */
export interface StopLeft { programMayRun: boolean }

/** Stops a task on the Bot's own computer. */
export async function stopDelegateCall(v: { botKey: string; sessionId: string; close: boolean }, idem: string): Promise<StopLeft> {
  const b = botCall(v.botKey);
  const raw = await api(ROUTES.stopDelegate, { params: { ...b.params, sid: v.sessionId }, realm: b.realm, target: b.target, body: { close: v.close }, idem });
  // Heard for a background program alone. On a computer where the agent cannot keep each command apart it says the same of the
  // task's own turn after every stop, also when the task ran no program at all.
  const stopped = asObj(raw)?.stopped;
  return { programMayRun: Array.isArray(stopped) && stopped.map(asObj).some((x) => x?.kind === 'bash_job' && x.outcome === 'stopped' && x.cleanup === 'detached_may_survive') };
}

export function useStopDelegate(botKeyOf: string, reads: ReadonlyArray<{ refetch: () => unknown }> = []) {
  const change = useChange<StopLeft, { sessionId: string; close: boolean }>(
    'stopDelegate',
    stopDelegateCall,
    ['delegates', 'view', 'delegatesClosedCount', 'delegatesClosedProof'],
    { botKey: botKeyOf },
    reads,
  );
  useClosedProofReads(botKeyOf, change.outcome === 'pending');
  return change;
}

/**
 * The closed list, only while a stop may have gone through (so Check again can read it, and the proof sees every page): its count (the
 * agent's own) gives the pages, one more than it says since the task just closed may add one. Off otherwise: no traffic.
 */
function useClosedProofReads(key: string, pending: boolean): void {
  const enabled = pending && key !== '' && on(key).enabled;
  const countQ = source.useQuery<Record<string, number>, string>('delegatesClosedCount', key, { enabled });
  const count = countQ.data?.[key];
  const pages = enabled ? closedPagesFor((count ?? 0) + 1).map((page) => ({ key, page })) : [];
  source.useQueries<Record<string, Delegate[]>, { key: string; page: number }>('delegatesClosedProof', pages);
}

/**
 * Start one computer through core's shared lifecycle change: its lock is the Computers page's and the Board's too,
 * one hold per physical computer in every realm view. `holds` are the computers whose lifecycle change may have gone
 * through, each marked ours (this page sent it: Check again and a warned Dismiss) or another page's (read-only, a link
 * to that page). Ownership comes from core (heldBy), never from this mount, so a reload or a remount keeps it. Dismiss
 * frees exactly the hold the person was shown (its token), re-read at the press.
 */
const lifecycle = computerLifecycle.forPage('bots');

export interface StartHold {
  computerId: string;
  /** The operation the held change is (start, stop, restart, ...): another page's hold is worded by what it is. */
  op: string;
  /** The hold's token as shown: the Dismiss confirm frees exactly this one, never a later hold of the computer. Null for a
   *  hold that carries none: it still holds the computer and can be checked, but there is nothing to dismiss it by. */
  hold: string | null;
  ours: boolean;
  /** The page that sent it (another page's hold); null when it named none. */
  from: HeldChange['from'];
}

const holdsNow = (): { hold: StartHold; change: HeldChange }[] =>
  heldChanges('computer.lifecycle').flatMap((h) => {
    const ident = h.identity as { computer?: unknown; op?: unknown } | null;
    const id = ident?.computer;
    return typeof id === 'string'
      ? [{ hold: { computerId: id, op: typeof ident?.op === 'string' ? ident.op : '', hold: typeof h.hold === 'string' ? h.hold : null, ours: lifecycle.heldBy(h) === 'self', from: h.from }, change: h }]
      : [];
  });

export function useStartComputer() {
  const m = lifecycle.use();
  useChangesVersion();
  const holds = holdsNow().map((x) => x.hold);
  return {
    holds,
    heldComputer: (id: string): boolean => holds.some((h) => h.computerId === id),
    /** `paused`: a paused computer goes on, as its own page does it. */
    run: async (v: { computerId: string; paused?: boolean }) => {
      const r = await m.run({ id: v.computerId, op: v.paused ? 'resume' : 'start' });
      void source.invalidate(['computers', 'computerBots']);
      return r;
    },
    running: m.running,
    readBack: (): Promise<boolean> => lifecycle.readBack(),
    /** Only our own hold, the one the person was shown (its token): a replaced or gone hold frees nothing (false). */
    dismiss: async (shown: { computerId: string; hold: string }): Promise<boolean> => {
      const x = holdsNow().find((y) => y.hold.computerId === shown.computerId && y.hold.hold === shown.hold && y.hold.ours);
      if (!x) return false;
      return lifecycle.dismiss({ id: shown.computerId, op: x.hold.op === 'resume' ? 'resume' : 'start' }, shown.hold);
    },
  };
}

/** The live send of Pause all / Resume all: one PATCH of the Bot's channel-wide pause setting. */
export async function sendChannelsPause(v: { botKey: string; paused: boolean }): Promise<undefined> {
  await api(ROUTES.chanSettingsPatch, { ...botCall(v.botKey), body: { channels_paused: v.paused } });
  return undefined;
}

/** A chat app change moves what the Bots list carries for its Bot (the groups waiting to be let in, the chat apps set
 *  up, whether it is paused): once one was sent, or a read-back proved one, the list is read again, so the rows and the
 *  Bot's header do not keep the earlier count. The list is no part of what proves the change. */
function listFresh<T, V>(c: Change<T, V>): Change<T, V> {
  const again = (): void => void source.invalidate(['bots', 'computerBots']);
  return {
    ...c,
    run: async (vars) => {
      const r = await c.run(vars);
      if (r.outcome !== 'not_sent') again();
      return r;
    },
    readBack: async () => {
      const proved = await c.readBack();
      if (proved) again();
      return proved;
    },
  };
}

export const useChannelsPause = (c: { botKey: string; uid: string }) =>
  listFresh(useChange<unknown, { paused: boolean }>(
    'channelsPause',
    sendChannelsPause,
    ['channelSettings', 'channels', 'view'],
    { botKey: c.botKey, uid: c.uid },
  ));

/** The live send of every chat app change, by action. */
export async function channelChangeCall(v: ChannelVars & { botKey: string }, idem: string): Promise<ChannelChange | undefined> {
  const b = botCall(v.botKey);
  const p = { ...b.params, cid: v.channelId };
  const secrets = { token: v.token, app_token: v.appToken };
  if (v.action.startsWith('create:')) {
    const raw = await api(ROUTES.chanCreate, { ...b, idem, body: { kind: v.action.slice(7), label: v.label || undefined, delete_webhook: v.deleteWebhook || undefined, ...secrets } });
    const made = obj(raw);
    return (createdChannelStated(made) ? { channel: channelOf(made) } : {}) satisfies ChannelChange;
  }
  const who = { ...p, pid: v.target ?? '' };
  const person = v.person;
  if (v.action === 'botSettings') {
    const body = botSettingsBody(v.settings ?? {});
    if (body) await api(ROUTES.chanSettingsPatch, { ...b, body });
  } else if (v.action === 'credentials') await api(ROUTES.chanCreds, { ...b, params: p, body: secrets });
  else if (v.action === 'remove') await api(ROUTES.chanDelete, { ...b, params: p });
  else if (v.action === 'enable' || v.action === 'disable') await api(ROUTES.chanPatch, { ...b, params: p, body: { enabled: v.action === 'enable' } });
  else if (v.action === 'restart') {
    // Restart and check: a pause then a resume, two writes; the agent reads Telegram's privacy when the app starts.
    // A pause refused changed nothing (failed); a pause unanswered may have gone in and no resume was sent (pending). Once the
    // pause went in, a refused resume leaves the app known paused (an answer, restart: 'paused'); an unanswered one may or may
    // not have turned it back on (pending, code restart_resume_unknown). Nothing here sends either write again.
    await api(ROUTES.chanPatch, { ...b, params: p, body: { enabled: false } });
    try {
      await api(ROUTES.chanPatch, { ...b, params: p, body: { enabled: true } });
    } catch (e) {
      if (outcomeOf(e, true) === 'failed') return { restart: 'paused' } satisfies ChannelChange;
      throw Object.assign(new Error('restart: the resume after the pause has no answer'), { pending: true, code: 'restart_resume_unknown', cause: e });
    }
  }
  else if (v.action === 'cancelCode') {
    await api(ROUTES.pairCancel, { ...b, params: p });
    // The agent keeps one code per chat app and a cancel removes it, whichever kind it was: so does the holder.
    clearCode(v.uid ?? '', v.channelId);
  }
  else if (v.action === 'rename' && v.label) await api(ROUTES.chanPatch, { ...b, params: p, body: { label: v.label } });
  else if (v.action === 'webhookRemove') await api(ROUTES.chanPatch, { ...b, params: p, body: { enabled: true, delete_webhook: true } });
  else if (v.action === 'settings') {
    const body = channelSettingsBody(v.settings ?? {});
    if (body) await api(ROUTES.chanPatch, { ...b, params: p, body });
  } else if (v.action === 'chatSettings' && v.target) {
    const body = chatSettingsBody(v.settings ?? {});
    if (body) await api(ROUTES.chatPatch, { ...b, params: { ...p, chat: v.target }, body });
  } else if (v.action === 'homeSet' && v.target) await api(ROUTES.chanPatch, { ...b, params: p, body: { home_chat: v.target } });
  else if (v.action === 'homeClear') await api(ROUTES.chanPatch, { ...b, params: p, body: { home_chat: null } });
  else if ((v.action === 'chatApprove' || v.action === 'chatMute') && v.target) {
    const approve = v.action === 'chatApprove';
    await api(ROUTES.chatPatch, { ...b, params: { ...p, chat: v.target }, body: approve ? { state: 'approved', acknowledge_group_readers: v.acknowledgeGroup || undefined, feed_answer: v.feedAnswer } : { state: 'muted' } });
  } else if (v.action === 'chatFeed' && v.target && v.feedAnswer) await api(ROUTES.chatPatch, { ...b, params: { ...p, chat: v.target }, body: { feed_answer: v.feedAnswer } });
  else if (v.action === 'chatForget' && v.target) await api(ROUTES.chatDelete, { ...b, params: { ...p, chat: v.target } });
  // An owner carries every right: the agent refuses an owner with a rights member, so an owner is sent without one.
  else if (v.action === 'personAdd' && person?.platformUser) await api(ROUTES.personAdd, { ...b, params: p, body: { platform_user: person.platformUser, name: person.name || undefined, ...(person.owner ? { owner: true } : { rights: person.rights }) } });
  else if (v.action === 'personEdit' && v.target && person) await api(ROUTES.personPatch, { ...b, params: who, body: { rights: person.rights, name: person.name, lang: person.lang, owner: person.owner } });
  else if (v.action === 'personRemove' && v.target) await api(ROUTES.personDelete, { ...b, params: who });
  else if (v.action === 'ownerCode' || v.action === 'invite') {
    const inv = v.action === 'invite' ? v.invite : { rights: RIGHTS, owner: true, makeHome: v.makeHome === true };
    if (!inv) return undefined;
    // The request number was taken when the button was pressed, so an answer that arrives after a later issue (or a cancel, or the
    // drawer closing, even one admitted after that) is dropped instead of replacing a newer code.
    const uid = v.uid ?? '';
    const request = v.ticket ?? beginIssue(uid, v.channelId);
    // An owner code carries every right and is sent without a rights member (the agent refuses both together).
    // The code and the line that repeats it leave the answer here, into this call's own locals (never a field of the
    // answer, which core may keep); the code goes to the holder.
    let code = '';
    let expires = '';
    await api(ROUTES.pairCreate, {
      ...b,
      params: p,
      body: { ...(inv.owner ? { owner: true } : { rights: inv.rights }), make_home: inv.makeHome || undefined },
      scrub: (a) => {
        const d = obj(a);
        if (!d) return;
        code = str(d.code);
        expires = str(d.expires_at);
        d.code = null;
        d.instructions = null;
      },
    });
    const at = Date.parse(expires);
    offerCode(uid, v.channelId, request, { code, expiresAt: Number.isFinite(at) ? at : 0, kind: v.action === 'invite' ? 'invite' : 'owner' });
    return { issued: code !== '' } satisfies ChannelChange;
  }
  return undefined;
}

export const useChannelChange = (botKeyOf: string, uid: string) =>
  listFresh(useChange<ChannelChange, ChannelVars>(
    'channelChange',
    channelChangeCall,
    ['channels', 'view', 'channelSettings'],
    { botKey: botKeyOf, uid },
  ));

/** The rows an agent counts as unseen: what the Bot wrote to its owner, and why an answer did not come. */
const SEEN_KINDS: ReadonlySet<LogKind> = new Set(['bot', 'error', 'provider', 'stop']);

/** Tells the agent that the chat was on the screen: of a report or a message its row names, once the log on the screen holds it; and,
 *  where the agent counts messages (`bot_unseen_messages`), of the newest finished row, which the list may not name yet: an answer read
 *  while it was written would else be new as soon as the person leaves. Only once the log's end has stood there a moment (kit useEndLook). */
export function useReportSeen({ botKey, uid, report, wrote, on: shown, rows, readAt }: {
  botKey: string; uid: string; report?: BotReport; wrote?: BotReport; on: boolean; rows?: readonly LogRow[]; readAt: number;
}): void {
  const visible = useHostVisible();
  const { target } = botCall(botKey);
  const counts = useCapableComputers(target && shown ? [target] : [], 'bot_unseen_messages').size > 0;
  const named = [report?.seq, wrote?.seq].filter((seq) => seq !== undefined && rows?.some((r) => r.seq === seq));
  // A report further up than the rows that are here was not on the screen: later messages alone never say that it was.
  const above = report !== undefined && !named.includes(report.seq) && !!rows?.some((r) => r.seq > report.seq);
  const last = counts ? rows?.reduce((m, r) => (SEEN_KINDS.has(r.kind) && r.seq > m ? r.seq : m), -1) ?? -1 : -1;
  const seq = above ? -1 : Math.max(last, ...named.map(Number));
  const there = shown && visible && !!uid.trim() && seq >= 0;
  const what = `${botKey} ${uid} ${seq}`, looked = useRef('');
  const say = () => sendReportSeen(botKey, uid, seq, readAt, () =>
    api(ROUTES.seen, { ...botCall(botKey), query: { expect_uid: uid }, body: { seq } }));
  useEndLook(there ? botEnd(botKey) : null, what, () => {
    if (!hostEnv().visible()) return;
    looked.current = what;
    say();
  });
  // Looked at, but not taken by the agent: said again with a later read (sendReportSeen). A read alone starts no new look.
  useEffect(() => {
    if (there && looked.current === what && hostEnv().visible()) say();
  }, [readAt]); // eslint-disable-line react-hooks/exhaustive-deps -- a later read is the one reason
}
