// logic.ts: the Ask flow's rules without DOM, network or React: explicit account, computer and realm bindings
// through seen state. The engine (engine.ts) draws from this and owns every request; this file
// only decides. logic.test.ts pins each rule.
//
//   readiness(version, status, account)  whether the selected computer's agent may take a task: the session
//       contract it needs (turn_idempotency, session_state, gate_envelope available), then the login. A
//       connected agent must report the captured Hub account, an owner fingerprint and a known restriction;
//       connected:true alone proves nothing, and another account is never replaced. A logged-out agent
//       (auth_active false) or a rejected login of this same account is 'login'.
//   realmAuth(status, realm, probe)  whether a signed-in agent can act in a 24-hex session realm. probe is
//       GET /computers?realm= (it resolves the realm's token, read-only); the status read after it reports
//       realm_isolation_by_realm. 'renew' is a same-account sign-in.
//   realmFor(input)  the session realm. 'all' becomes the pin, Global (unpinned, unrestricted) or the one realm
//       the login and the computer share. Several shared realms are offered, never picked; 'all' is never a
//       session realm, and nothing here switches the agent's realm. With `own` (the side panel) 'all' becomes the
//       computer's own realm also for an unrestricted login, and Global only for a computer in no realm.
//   checkText(text)  the message sent: a custom message, unchanged. The recipe ids (RECIPE_IDS) remain only to read
//       older stored records (validRec); no recipe text is built or sent.
//   createBody / checkStarted / turnBody / confirmBody / answerBody / cancelBody  the exact request bodies, and
//       the binding a created session must report before anything is sent to it.
//   reduce(state, action)  folds stream frames, replay, /state snapshots, receipts and decision answers into
//       one view. Frames are deduplicated by (incarnation, seq) and filtered by the envelope turn_id; nothing
//       before the turn id is known is applied, only buffered. Gates are addressed by the envelope's string
//       gate id, never the payload's daemon number.
//   resultLink(text, expect, guard)  the only promotable result: the final response's last nonempty line,
//       exactly https://<the captured computer's exec-1 host><recipe path>.
//   store helpers  hub_ask_v1, bounded per account, holding operation references only: no prompt, reply,
//       token, gate detail or result URL.
import { agent, parseAgentStatus, providers, type SignInResult } from '@core';
import { hash53 } from '@core/pure';
import { notesOf, type NoteCall } from '@kit/agent/things/calls.pure';
import { addEdit, editOf, settleEdit, withoutContent, type Edit } from './edits';
import * as A from './attach';
import { clean, scrubSecrets } from './code';
import { callFacts, endedWithCode, logsAsked, resultFacts, type RanFacts } from './ranFacts';
import * as R from './run';
import type { RunAt } from './run';

export type Rec = Record<string, unknown>;

const REALM = /^[0-9a-f]{24}$/;
// Session, turn and gate ids are opaque path segments: never anything that could leave the path.
const SEG = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const KEY = /^hx-[0-9a-f]{32}$/;
const REQ = /^hx-[0-9a-f]{24}$/;
const NONCE = /^[a-z0-9]{10}$/;
const INC = /^[A-Za-z0-9._:-]{1,128}$/;
const RFC3339 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
export const MAX_TEXT = 4000;
export const MAX_REASON = 500;
const MAX_REPLY = 200000;
const MAX_STEPS = 200;
const MAX_BUFFER = 512;
// computer_binding (with session_protocol_version >= 3) says the gateway reads the renamed `computer` member of a create. A gateway
// without it ignores the member and runs the session on its own computer, so a create is never sent to one.
export const MIN_SESSION_PROTOCOL = 3;
export const REQUIRED_CAPS: readonly string[] = ['turn_idempotency', 'session_state', 'gate_envelope', 'computer_binding'];
export const STORE_KEY = 'hub_ask_v1';
/** After this many failed reconnects the flow polls receipt, state and replay instead. */
export const POLL_AFTER = 3;

/** Checks whether an unknown value has object shape. */
export function isObj(v: unknown): v is Rec {
  return !!v && typeof v === 'object';
}
/** Checks for a field directly on an object. */
export function own(o: unknown, k: string): boolean {
  return isObj(o) && Object.prototype.hasOwnProperty.call(o, k);
}
function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}
function is(re: RegExp, v: unknown): v is string {
  return typeof v === 'string' && re.test(v);
}
/** Encodes a single path segment. */
export function seg(v: unknown): v is string {
  return typeof v === 'string' && SEG.test(v);
}
/** Checks whether a value represents a safe integer. */
export function safeInt(v: unknown): v is number {
  return typeof v === 'number' && Math.floor(v) === v && v >= 0 && v <= 9007199254740991;
}
function hex(bytes: ArrayLike<number>): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += ((bytes[i] ?? 0) < 16 ? '0' : '') + ((bytes[i] ?? 0) & 255).toString(16);
  return s;
}

// ── identifiers ─────────────────────────────────────────────────────────────
// The caller supplies the random bytes (crypto.getRandomValues), so this file stays pure. Each operation gets
// its own key: k1 for the create, k2 for the turn, never derived from each other.
export function newKey(bytes: ArrayLike<number> | null | undefined): string | null {
  return bytes && bytes.length === 16 ? 'hx-' + hex(bytes) : null;
}
/** The create key of a pinned chat this browser holds no record of (made on another device, or its record evicted). It is derived
 *  from the chat's own address, so every tab and every reload that opens the chat names the same record and reaches the same journal
 *  entries: a send whose reply was lost is found again after a reload, and two tabs that opened it before either stored a record save
 *  one record. Never sent as a create's key (the session exists); 128 bits of a keyed hash, never one a mint gives in practice. */
export function pinKey(account: string, computer: string, realm: string, sid: string): string {
  const s = JSON.stringify(['pin', account, computer, realm, sid]);
  let out = 'hx-';
  for (const seed of [0x9e37, 0x7f4a, 0x3c6e, 0xb5a1]) out += (hash53(s, seed) >>> 0).toString(16).padStart(8, '0');
  return out;
}
/** Creates a fresh request identifier. */
export function newRequestId(bytes: ArrayLike<number> | null | undefined): string | null {
  return bytes && bytes.length === 12 ? 'hx-' + hex(bytes) : null;
}
// Ten [a-z0-9] characters: the recipe's own path, so it never lands on an existing route.
const ALNUM = 'abcdefghijklmnopqrstuvwxyz0123456789';
/** Creates a fresh nonce for an operation. */
export function newNonce(bytes: ArrayLike<number> | null | undefined): string | null {
  if (!bytes || bytes.length !== 10) return null;
  let s = '';
  for (let i = 0; i < 10; i++) s += ALNUM.charAt(((bytes[i] ?? 0) & 255) % 36);
  return s;
}

// ── recipes (older stored records) ───────────────────────────────────────────
// The languages an older stored record may name (validRec reads its `l`).
export const LANGS: Readonly<Record<string, string>> = {
  en: 'English', ar: 'Arabic', br: 'Brazilian Portuguese', bs: 'Bosnian', da: 'Danish', de: 'German',
  es: 'Spanish', fr: 'French', ja: 'Japanese', ko: 'Korean', no: 'Norwegian', pl: 'Polish',
  ru: 'Russian', th: 'Thai', zh: 'Simplified Chinese', zht: 'Traditional Chinese',
};
// The recipe ids an older stored record may name (validRec reads its `rc`). No recipe is built or sent any more: only
// the ids are kept, so a record stored by the earlier recipe flow still reads back.
export type RecipeId = 'dashboard' | 'hello';
const RECIPE_IDS: readonly RecipeId[] = ['dashboard', 'hello'];
const isRecipeId = (id: unknown): id is RecipeId => typeof id === 'string' && (RECIPE_IDS as readonly string[]).includes(id);
// A custom message is sent byte for byte as typed. The bound counts code points, the same unit the composer's
// counter shows.
export function textLength(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0xd800 || c > 0xdbff) n++;
  }
  return n;
}
/** Validates the outgoing message text. */
export function checkText(s: unknown): 'EMPTY' | 'TOO_LONG' | null {
  if (typeof s !== 'string' || !/\S/.test(s)) return 'EMPTY';
  if (textLength(s) > MAX_TEXT) return 'TOO_LONG';
  return null;
}

// ── readiness ──────────────────────────────────────────────────────────────
export type Readiness =
  | { state: 'unsupported' }
  | { state: 'identity' }
  /** The agent names another account. `replace`: this agent can replace that sign-in from the Hub when Hoody no longer accepts it
   *  (/version lists replace_dead_login, and the sign-in is one stored on the computer). `rejected`: the agent's status says
   *  Hoody refused it. Both only choose what the dock offers and says: the agent asks Hoody itself before it replaces anything. */
  | { state: 'otherAccount'; replace: boolean; rejected: boolean }
  | { state: 'login'; renew: boolean; pinned: string | null }
  | { state: 'ready'; owner: string; restricted: boolean; loginRealms: string[] | null; pinned: string | null };

/** /version lists the capability as supported and available. */
export function capOn(version: unknown, name: string): boolean {
  const caps = isObj(version) && Array.isArray(version.capabilities) ? (version.capabilities as unknown[]) : [];
  for (const c of caps) if (isObj(c) && c.name === name && c.supported === true && c.available === true) return true;
  return false;
}
/** /version reports session protocol 3 or later (the first that reads `computer`). */
export function protocolOk(version: unknown): boolean {
  const v = isObj(version) ? version.session_protocol_version : undefined;
  return typeof v === 'number' && Number.isInteger(v) && v >= MIN_SESSION_PROTOCOL;
}
/** The gateway binds a session to the computer a create names: session protocol 3 or later AND `computer_binding` supported and
 *  available. Below that it ignores the `computer` member and runs the session on its own computer (ask/data.ts gatedCreate). */
export function bindsComputer(version: unknown): boolean {
  return protocolOk(version) && capOn(version, 'computer_binding');
}
/** Every capability a task needs, including the computer binding at session protocol 3 or later. */
export function capsOk(version: unknown): boolean {
  return bindsComputer(version) && REQUIRED_CAPS.every((c) => capOn(version, c));
}
function pinOf(version: unknown, status: unknown): string | null {
  const p = isObj(version) ? version.pinned_realm : undefined;
  if (typeof p === 'string' && (REALM.test(p) || p === 'global')) return p;
  const r = isObj(status) ? status.realm : undefined;
  if (isObj(r) && r.pinned === true && typeof r.id === 'string' && (REALM.test(r.id) || r.id === 'global')) return r.id;
  return null;
}
/** Combines agent version, status and account into a readiness result. */
export function readiness(version: unknown, status: unknown, account: unknown): Readiness {
  if (!capsOk(version)) return { state: 'unsupported' };
  // Core's one status parser (core/agent-status.ts): a status it cannot read (an array, auth_active not a boolean,
  // account_id not a string) is 'identity', never a sign-in offer.
  const p = parseAgentStatus(status, account);
  switch (p.login) {
    case 'identity': return { state: 'identity' };
    // An agent with replace_dead_login can be asked to replace another account's stored login.
    case 'account': return { state: 'otherAccount', replace: capOn(version, 'replace_dead_login') && (status as Rec).source === 'stored', rejected: p.rejected };
    case 'login': return { state: 'login', renew: p.renew, pinned: pinOf(version, status) };
    case 'ready': return { state: 'ready', owner: p.owner, restricted: p.restricted, loginRealms: p.restricted ? [...p.realmIds] : null, pinned: pinOf(version, status) };
  }
}

/** A read's settle result: {ok, b} or {ok:false, e}. */
export interface Settled<T = unknown> { ok: boolean; b?: T; e?: unknown }

// probeFault(probe) → true when the realm read failed without deciding anything about the realm token: no
// answer, superseded, network 0, anything outside 4xx (a 302 or 304 included), 404/405, 429, or 403 forbidden
// (the Source IP Guard). Its own error decides (readView), before any status field: a signed-out reread must
// not turn such a failure into a sign-in.
export function probeFault(probe: unknown): boolean {
  if (!isObj(probe)) return true;
  if (probe.ok) return false;
  const e = probe.e;
  if (!isObj(e) || e.stale || e.superseded || e.pending) return true;
  const st = e.status;
  if (typeof st !== 'number' || st < 400 || st >= 500 || st === 429 || st === 404 || st === 405) return true;
  return st === 403 && e.code === 'forbidden';
}

// realmAuth(status, realm, probe) → 'ok' | 'renew' | 'update' | 'read'. 'read' means the probe's own error
// decides (readView). Global needs no realm token. A refused realm token (a 4xx on the probe that is not a
// probeFault, or the realm reported unavailable) is 'renew', except the reason a new login cannot fix: the
// agent's own components disagree (sidecar_permissions_mismatch), 'update'.
export function realmAuth(status: unknown, realm: unknown, probe: unknown): 'ok' | 'renew' | 'update' | 'read' {
  if (!is(REALM, realm)) return 'ok';
  const by = isObj(status) ? status.realm_isolation_by_realm : undefined;
  const row = own(by, realm) ? (by as Rec)[realm] : null;
  const down = isObj(row) && row.state === 'unavailable';
  if (down && (row as Rec).reason === 'sidecar_permissions_mismatch') return 'update';
  if (!isObj(probe)) return 'read';
  if (probe.ok) return down ? 'renew' : 'ok';
  return probeFault(probe) ? 'read' : 'renew';
}

// ── realm rule ─────────────────────────────────────────────────────────────
export interface RealmInput {
  selected?: unknown;
  pinned?: string | null;
  restricted?: boolean;
  loginRealms?: readonly string[] | null;
  /** The computer row's realm_ids; null = not known. */
  computerRealms?: readonly string[] | null;
  picked?: string | null;
  /** Under All realms a new chat goes to the computer's own realm, as on New and in Browsers (kit/chat realmPlace): Global only for a
   *  computer in none, a choice where there are several. Without it an unrestricted login starts in Global. */
  own?: boolean;
}
export type RealmPick =
  | { realm: string; shown?: true }
  | { choices: string[] }
  | { error: 'PINNED'; pinned: string }
  | { error: 'NOT_ALLOWED' | 'NOT_MEMBER' | 'NONE' | 'UNKNOWN' };
function allowedBy(i: RealmInput, r: string): boolean {
  if (r === 'global') return !i.restricted;
  if (i.restricted && (!Array.isArray(i.loginRealms) || !i.loginRealms.includes(r))) return false;
  return true;
}
function memberOf(i: RealmInput, r: string): boolean | null {
  if (r === 'global') return true;
  return Array.isArray(i.computerRealms) ? i.computerRealms.includes(r) : null;
}
/** Chooses the realm for the requested conversation. */
export function realmFor(input: RealmInput | null | undefined): RealmPick {
  const i = input || {};
  const sel = i.selected, pin = i.pinned || null;
  if (pin !== null && pin !== 'global' && !REALM.test(pin)) return { error: 'UNKNOWN' };
  // A named realm, or Global named explicitly (a chat bound to Global): the same pin, login and membership rules.
  if (sel === 'global' || is(REALM, sel)) {
    if (pin && pin !== sel) return { error: 'PINNED', pinned: pin };
    if (!allowedBy(i, sel)) return { error: 'NOT_ALLOWED' };
    const m = memberOf(i, sel);
    if (m === null) return { error: 'UNKNOWN' };
    return m ? { realm: sel } : { error: 'NOT_MEMBER' };
  }
  if (sel !== 'all') return { error: 'UNKNOWN' };
  if (pin) {
    if (!allowedBy(i, pin)) return { error: 'NOT_ALLOWED' };
    const pm = memberOf(i, pin);
    if (pm === null) return { error: 'UNKNOWN' };
    return pm ? { realm: pin, shown: true } : { error: 'NOT_MEMBER' };
  }
  if (!i.restricted && !i.own) return { realm: 'global', shown: true };
  if (!Array.isArray(i.computerRealms) || (i.restricted && !Array.isArray(i.loginRealms))) return { error: 'UNKNOWN' };
  const cr = i.computerRealms;
  if (!i.restricted && !cr.length) return { realm: 'global', shown: true };
  const both = [...new Set(i.restricted ? (i.loginRealms ?? []).filter((r) => cr.includes(r)) : cr)].filter((r) => REALM.test(r));
  if (!both.length) return { error: 'NONE' };
  if (both.length === 1) return { realm: both[0] as string, shown: true };
  if (i.picked != null && both.includes(i.picked)) return { realm: i.picked, shown: true };
  // A realm picked before that the computer has left since: with `own` the person is asked again.
  if (i.picked != null && !i.own) return { error: 'UNKNOWN' };
  return { choices: both };
}

// ── request bodies ─────────────────────────────────────────────────────────
export interface CreateBody {
  realm: string;
  computer: string;
  /** The chat's agent (New chat); absent: the agent's own default agent. */
  agent?: string;
  tool_mode: 'standard';
  dir_scope: 'home';
  /** Claude Code (or Antigravity) runs the chat: backend 'acp' with delegated_agent 'claude' (or 'antigravity'). */
  backend?: 'acp';
  delegated_agent?: 'claude' | 'antigravity';
  /** provider/model, or the delegated agent's model (POST /sessions reads a delegated chat's model here); absent (Ask) leaves the
   *  agent's own default and the body's bytes unchanged. */
  model?: string;
  /** An Antigravity chat's thinking level, as POST /sessions takes it; absent: Antigravity's own default. */
  model_settings?: { thinking: { type: 'enabled'; effort: agent.AgyEffort } };
  /** How hard the model of a Hoody or Claude Code chat thinks from its first message, as PATCH /effort sets it later (capability
   *  session_effort); absent: the model's own setting. */
  effort?: agent.Effort;
  /** An absolute folder on the computer; absent: the home folder. Also asserted in expected_binding. */
  cwd?: string;
  approval: { mode: 'default' | 'always' };
  /** Helper approvals park for a person: every Hub chat, never saved, resent on reopen. */
  helper_gates?: true;
  expected_binding: { realm: string; computer: string; cwd?: string };
  /** New chat's "Review the agent's work": the chat's own automatic-review layer turns it on. Absent: the chat agent's own setting
   *  (or the default, off) applies; the Hub never sends a layer that turns it off at start. */
  auto_review?: { enabled: true; reviewer_model?: string };
}
/** What a chat is created with beyond its place. The Hub never sends follow_realm_backend: the backend
 *  is always explicit (engine.ts dockOpts reads the realm default first). No options: the body of today's callers, byte for byte (ask/io.test.ts:34). */
export interface CreateOpts {
  agent?: string;
  /** Hoody models: provider/model. */
  model?: string;
  /** Claude Code runs the chat: its model, or '' for Claude Code's own default. */
  claude?: { model: string };
  /** Antigravity runs the chat: its model (`antigravity/<id>`), or '' for Antigravity's own default, and how hard it thinks
   *  (absent: Antigravity's own default). Never beside `claude` or `model`. */
  antigravity?: { model: string; effort?: agent.AgyEffort };
  /** How hard a Hoody model or Claude Code thinks; absent: its own setting. Never beside `antigravity`, which carries its own. */
  effort?: agent.Effort;
  cwd?: string;
  /** Strict approvals: approval {mode: 'always'}. */
  strict?: boolean;
  helperGates?: boolean;
  /** Automatic review on for this chat (its own layer, {enabled: true}). */
  autoReview?: true;
  /** The model that reviews; absent: the agent picks one. Only beside `autoReview`. */
  reviewer?: string;
}
/** The body of a fork: a create that branches from a live session (fork.ts builds it). It carries none of agent, tool_mode, dir_scope
 *  or approval: a fork inherits them, and the agent refuses an agent beside a fork. */
export interface ForkBody {
  realm: string;
  computer: string;
  expected_binding: { realm: string; computer: string };
  fork: string;
  /** 0-based turn to copy through (explicit 0 is the first turn); absent: through the parent's last turn. */
  fork_turn_idx?: number;
  /** The new chat runs on a Hoody model, whatever the parent runs on; absent: as the parent. */
  backend?: 'llm';
}
/** What a fork record was asked for: the parent chat, the 0-based turn it copies through (null: the whole chat) and, in `on`, that the
 *  new chat runs on a Hoody model (whole chats only). `bad`: the stored identity could not be read. */
export interface ForkOrigin { s: string; i: number | null; on?: 'llm'; bad?: true }
/** A model id as the agent names it: provider/model. */
const MODEL = /^[a-z0-9][a-z0-9._-]{0,63}\/[A-Za-z0-9][A-Za-z0-9._:\/-]{0,127}$/;
/** An agent name as the agent's definitions name it. */
const AGENT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
/** An absolute folder: starts with '/', no NUL, no `..` segment, bounded. */
function absFolder(v: unknown): v is string {
  return typeof v === 'string' && v.length <= 4096 && v.startsWith('/') && !v.includes('\u0000') && !v.split('/').includes('..');
}
/** Builds the session creation request. */
export function createBody(realm: unknown, container: unknown, opts?: CreateOpts): CreateBody | null {
  if ((realm !== 'global' && !is(REALM, realm)) || !seg(container)) return null;
  const o = opts ?? {};
  if (o.model !== undefined && !is(MODEL, o.model)) return null;
  if (o.agent !== undefined && !is(AGENT, o.agent)) return null;
  if (o.claude !== undefined && (o.model !== undefined || typeof o.claude.model !== 'string' || (o.claude.model !== '' && !is(MODEL, o.claude.model) && !agent.claudeModelOf(o.claude.model)))) return null;
  if (o.antigravity !== undefined && (o.model !== undefined || o.claude !== undefined || typeof o.antigravity.model !== 'string' || (o.antigravity.model !== '' && !(is(MODEL, o.antigravity.model) && o.antigravity.model.startsWith('antigravity/'))))) return null;
  if (o.antigravity?.effort !== undefined && !(agent.AGY_EFFORTS as readonly string[]).includes(o.antigravity.effort)) return null;
  if (o.effort !== undefined && (o.antigravity !== undefined || !agent.EFFORTS.includes(o.effort))) return null;
  if (o.cwd !== undefined && !absFolder(o.cwd)) return null;
  if (o.autoReview !== undefined && o.autoReview !== true) return null;
  if (o.reviewer !== undefined && (o.autoReview !== true || o.reviewer === '' || !agent.autoReviewLayerOf({ reviewer_model: o.reviewer }))) return null;
  // Key order is the wire order; with no options it is exactly today's body (ask/io.test.ts:34).
  const b: CreateBody = { realm: realm as string, computer: container } as CreateBody;
  if (o.agent !== undefined) b.agent = o.agent;
  b.tool_mode = 'standard';
  b.dir_scope = 'home';
  if (o.claude !== undefined) {
    b.backend = 'acp';
    b.delegated_agent = 'claude';
    // POST /sessions takes a delegated chat's model as `model` (it reads no delegated_model).
    if (o.claude.model !== '') b.model = o.claude.model;
  }
  if (o.antigravity !== undefined) {
    b.backend = 'acp';
    b.delegated_agent = 'antigravity';
    if (o.antigravity.model !== '') b.model = o.antigravity.model;
    // A chosen thinking level rides the create as its thinking effort; none: Antigravity's own default (nothing sent).
    if (o.antigravity.effort !== undefined) b.model_settings = { thinking: { type: 'enabled', effort: o.antigravity.effort } };
  }
  if (o.cwd !== undefined) b.cwd = o.cwd;
  b.approval = { mode: o.strict === true ? 'always' : 'default' };
  if (o.helperGates === true) b.helper_gates = true;
  b.expected_binding = o.cwd !== undefined ? { realm: realm as string, computer: container, cwd: o.cwd } : { realm: realm as string, computer: container };
  if (o.model !== undefined) b.model = o.model;
  if (o.effort !== undefined) b.effort = o.effort;
  if (o.autoReview === true) b.auto_review = { enabled: true, ...(o.reviewer !== undefined ? { reviewer_model: o.reviewer } : {}) };
  return b;
}
// The created session must report the captured binding before a turn is sent to it. The agent spells its own
// computer as '' (its self-binding, computer_id omitted), so an absent or '' computer_id or the captured id both mean
// "this computer"; Global is 'global' only. owner is readiness().owner.
//   'MISSING'  the reply does not carry the evidence (no `started`, a realm_selector that is not a non-empty string, a
//              computer_id that is present and not a string, a retired container_id of any kind, an owner_fingerprint that is not a string): nothing is
//              proven either way, so the create stays unknown.
//   'MISMATCH' well-formed evidence that names another binding.
function sameRealm(want: string, got: string): boolean {
  const g = got.trim().toLowerCase();
  return g === want.toLowerCase() || (want === 'global' && g === 'global');
}
/** Verifies the identity returned by session startup. */
export function checkStarted(res: unknown, want: { realm: string; container: string; owner: string }): 'MISSING' | 'MISMATCH' | null {
  const s = isObj(res) ? res.started : undefined;
  if (!isObj(res) || !seg(res.session_id) || !isObj(s)) return 'MISSING';
  if (typeof s.realm_selector !== 'string' || s.realm_selector.trim() === '') return 'MISSING';
  if (own(s, 'computer_id') && typeof s.computer_id !== 'string') return 'MISSING';
  // The retired spelling is never evidence: a reply carrying `container_id` (alone or beside `computer_id`) came from a gateway that
  // does not bind by the renamed member, and reading it as "this computer" would accept another computer's session.
  if (own(s, 'container_id')) return 'MISSING';
  if (typeof s.owner_fingerprint !== 'string') return 'MISSING';
  if (!sameRealm(want.realm, s.realm_selector)) return 'MISMATCH';
  const c = own(s, 'computer_id') ? (s.computer_id as string) : '';
  if (c !== '' && c !== want.container) return 'MISMATCH';
  if (s.owner_fingerprint !== want.owner) return 'MISMATCH';
  return null;
}
/** The turn body: the typed text (checked against MAX_TEXT), then any text files as fenced blocks, and any images
 *  as attachments (attach.ts holds their limits, checked when they were added). */
export function turnBody(text: unknown, files?: readonly A.TextFile[], imgs?: readonly A.Img[]): { text: string; attachments?: A.WireImage[] } | null {
  if (typeof text !== 'string' || checkText(text)) return null;
  const full = A.messageText(text, files);
  return imgs && imgs.length ? { text: full, attachments: A.wire(imgs) } : { text: full };
}
/** Builds the cancellation request for the target turn. */
export function cancelBody(turnId: unknown): { turn_id: string } | null {
  return seg(turnId) ? { turn_id: turnId } : null;
}

export interface Question { id: string; category: string; question: string; options: string[] }
/** One choice of a workflow's question: `title` is the answer as the agent takes it, `input` that the person's own words go with it. */
export interface AnswerChoice { title: string; description: string; input: boolean }
export interface Gate {
  kind: 'confirm' | 'question';
  invalid?: true;
  id: string;
  generation: number;
  cause: string;
  risk: string;
  leaseRequired: boolean;
  /** The daemon's number, kept to match event.gate_resolved and never sent. */
  dnum: number | null;
  blocked?: 'policy';
  // confirm
  tool?: string;
  params?: Rec | null;
  detail?: string;
  dirs?: string[];
  offerSession?: boolean;
  dirAccess?: boolean;
  // question
  question?: string;
  options?: string[];
  /** The only answers this question takes (a workflow's `rich_options`; `options` is null then). Absent: options or free text. */
  choices?: AnswerChoice[];
  placeholder?: string;
  questions?: Question[];
}
export type Choice = 'once' | 'session' | 'deny';
export interface ConfirmBody {
  gate_id: string;
  generation: number;
  approved: boolean;
  remember: false;
  request_id: string;
  session_scope?: true;
  reason?: string;
  /** The approver lease's generation, when this page holds the lease: the agent's own check. */
  lease_generation?: number;
}
// choice: 'once' | 'session' | 'deny'. Every decision is one-shot (remember:false); 'session' adds
// session_scope only when the gate offered it. persist_dirs and trust_computer are never sent.
export function confirmBody(gate: Partial<Gate> | null | undefined, choice: unknown, requestId: unknown, reason?: unknown): ConfirmBody | null {
  if (!gate || gate.kind !== 'confirm' || !seg(gate.id) || !safeInt(gate.generation) || !is(REQ, requestId)) return null;
  if (choice !== 'once' && choice !== 'session' && choice !== 'deny') return null;
  if (choice === 'session' && gate.offerSession !== true) return null;
  const b: ConfirmBody = { gate_id: gate.id, generation: gate.generation, approved: choice !== 'deny', remember: false, request_id: requestId };
  if (choice === 'session') b.session_scope = true;
  if (choice === 'deny' && typeof reason === 'string' && /\S/.test(reason)) {
    if (textLength(reason) > MAX_REASON) return null;
    b.reason = reason;
  }
  return b;
}
/** What a person answers: words, one answer per question id, or one of the question's own choices (`text`: the words it asks for). */
export type AnswerValue = string | Record<string, string> | { choice: string; text?: string };
/** `text`: the person's words beside a choice that asks for them; `answer` is that choice's title. */
export interface AnswerBody { gate_id: string; generation: number; answer?: string; text?: string; answers?: Record<string, string> }
// answer: a string for a single question, {questionId: answer} for a batch (every question), or {choice, text?} for a question
// that takes only its choices (the agent refuses anything else and keeps the question parked).
export function answerBody(gate: Partial<Gate> | null | undefined, answer: unknown): AnswerBody | null {
  if (!gate || gate.kind !== 'question' || !seg(gate.id) || !safeInt(gate.generation)) return null;
  const b: AnswerBody = { gate_id: gate.id, generation: gate.generation };
  if (gate.choices) {
    const c = isObj(answer) ? gate.choices.find((x) => x.title === answer.choice) : undefined;
    if (!c || !isObj(answer)) return null;
    b.answer = c.title;
    if (c.input && typeof answer.text === 'string' && /\S/.test(answer.text)) b.text = answer.text;
    return b;
  }
  if (gate.questions) {
    if (!isObj(answer)) return null;
    const out: Record<string, string> = {};
    for (const q of gate.questions) {
      const v = own(answer, q.id) ? answer[q.id] : null;
      if (typeof v !== 'string' || !/\S/.test(v)) return null;
      out[q.id] = v;
    }
    b.answers = out;
    return b;
  }
  if (typeof answer !== 'string' || !/\S/.test(answer)) return null;
  b.answer = answer;
  return b;
}

export interface Cursor { since: number; incarnation: string }
// A receipt's stream_url, accepted only as this session's own stream route with a numeric cursor and an
// incarnation token: never an arbitrary URL from a response.
export function streamCursor(url: unknown, sid: unknown): Cursor | null {
  if (typeof url !== 'string' || !seg(sid)) return null;
  const m = /^\/api\/v1\/agent\/sessions\/([^/?#]+)\/stream\?since=(\d{1,15})&incarnation=([A-Za-z0-9._:-]{1,128})$/.exec(url);
  if (!m || m[1] !== sid) return null;
  return { since: parseInt(m[2] as string, 10), incarnation: m[3] as string };
}
/** Constructs the stream address for a session. */
export function streamPath(sid: unknown, cur: Partial<Cursor> | null | undefined): string | null {
  if (!seg(sid)) return null;
  let p = '/sessions/' + sid + '/stream';
  if (cur && safeInt(cur.since) && is(INC, cur.incarnation)) p += '?since=' + cur.since + '&incarnation=' + encodeURIComponent(cur.incarnation);
  return p;
}

// ── gates ──────────────────────────────────────────────────────────────────
// gateOf(ref, kind, payload): the answerable identity is ref {id, generation} (the frame envelope's gate, or
// /state's pending_gate_ref); payload is the event's own fields, shown only as text.
function strList(v: unknown, max: number): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (let i = 0; i < v.length && out.length < max; i++) if (typeof v[i] === 'string') out.push(v[i] as string);
  return out;
}
/** A question's own choices; an entry without a title could not be answered with, so it is left out. */
function choicesOf(v: unknown): AnswerChoice[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x): AnswerChoice[] =>(isObj(x) && typeof x.title === 'string' && /\S/.test(x.title) ? [{ title: x.title, description: str(x.description), input: x.has_user_input === true }] : [])).slice(0, 32);
}
function invalidGate(kind: Gate['kind']): Gate {
  return { kind, invalid: true, id: '', generation: -1, cause: '', risk: '', leaseRequired: false, dnum: null };
}
/** Reads a pending decision from an agent message. */
export function gateOf(ref: unknown, kind: Gate['kind'], payload: unknown): Gate {
  const p: Rec = isObj(payload) ? payload : {};
  if (!isObj(ref) || !seg(ref.id) || !safeInt(ref.generation)) return invalidGate(kind);
  const g: Gate = {
    kind, id: ref.id, generation: ref.generation,
    cause: str(ref.gate_cause || p.gate_cause), risk: str(ref.risk || p.risk),
    leaseRequired: p.lease_required === true || ref.lease_required === true,
    dnum: null,
  };
  if (kind === 'confirm') {
    g.dnum = safeInt(p.gate_id) ? p.gate_id : null;
    g.tool = str(p.tool_name || ref.tool_name);
    g.params = isObj(p.params) ? p.params : null;
    g.detail = str(p.detail);
    g.dirs = strList(p.requested_dirs, 16);
    g.offerSession = p.offer_session_allow === true;
    g.dirAccess = g.cause === 'dir_access' || g.dirs.length > 0;
  } else {
    g.dnum = safeInt(p.question_id) ? p.question_id : null;
    // A View request needs a structured response from the Agent.
    if (p.category === 'frame_request' || p.frame_request != null) g.blocked = 'policy';
    g.question = str(p.question);
    g.options = strList(p.options, 32);
    g.placeholder = str(p.placeholder);
    if (Array.isArray(p.questions) && p.questions.length) {
      const qs: Question[] = [];
      for (let i = 0; i < p.questions.length && i < 16; i++) {
        const q = p.questions[i] as unknown;
        if (!isObj(q) || !seg(q.id)) return invalidGate(kind);
        qs.push({ id: q.id, category: str(q.category), question: str(q.question), options: strList(q.options, 32) });
      }
      g.questions = qs;
    } else {
      // A batch replaces the single question, choices included.
      const choices = choicesOf(p.rich_options);
      if (choices.length) g.choices = choices;
    }
  }
  // `leaseRequired` blocks nothing by itself: the page takes the chat's approver lease for a parked card, and the capability table lets
  // a decision go only while it is held.
  return g;
}

// ── the reducer ────────────────────────────────────────────────────────────
/** n: the step's number in the turn (0-based, counts past the bound); seg: the reply segment that follows it; at/end:
 *  when its call and result arrived live (ms), absent for replayed frames. A failed step keeps why (the first visible
 *  line the tool answered, controls removed, credentials masked, bounded; the column cleans and cuts it again),
 *  held (hooks that cover the tool are held: not trusted yet, or their trust cannot be checked) or unknown (it may have
 *  run: its result never came back). */
/** A picture a step saved on the computer, as its tool's result names it. */
export interface StepPic { path: string; name: string; bytes?: number }
export interface Step { id: string; name: string; summary: string; ok: boolean | null; n: number; seg: number; at?: number; end?: number; why?: string; held?: true; unknown?: true; pics?: StepPic[];
  /** A person refused this call at its approval: it did not run, and it did not fail. */
  denied?: true;
  notDecided?: true;
  /** The saved result can survive the approval card. */
  waits?: true;
  /** The workflow this step saves (upsert_workflow): saved once its result says so. */
  saves?: string;
  /** The notes its command worked on, by their ids (a hoody command in the call itself, never its shortened summary). */
  notes?: readonly NoteCall[];
  /** A command step: the whole command, its purpose, its output and how it ended (ranFacts.ts). */
  ran?: RanFacts }

// The image tool's result is JSON naming the files it saved: {images: [{path, width, height, bytes}], ...}. Only that tool's
// successful result is read, only as JSON of a bounded size, and only paths that are one picture file directly inside a
// folder named generated-images (where the tool saves): absolute, no '..' or control character, a plain file name with a
// picture's extension. Anything else names no picture. A path is never taken from any other text.
const PIC_TOOL = 'generate_image', PIC_JSON_MAX = 65536, PIC_MAX = 8;
const PIC_PATH = /^(?:\/[^\/\u0000-\u001f\u007f]{1,255}){1,40}\/generated-images\/([A-Za-z0-9][A-Za-z0-9._-]{0,199}\.(?:png|jpe?g|gif|webp))$/;
/** Extracts picture references from a message. */
export function picsOf(tool: string, r: Record<string, unknown>): Pick<Step, 'pics'> {
  if (tool !== PIC_TOOL || r.is_error === true || typeof r.output !== 'string' || r.output.length > PIC_JSON_MAX) return {};
  let v: unknown;
  try { v = JSON.parse(r.output); } catch { return {}; }
  if (!isObj(v) || !Array.isArray(v.images)) return {};
  const pics: StepPic[] = [];
  for (const x of v.images as unknown[]) {
    if (pics.length >= PIC_MAX) break;
    if (!isObj(x) || typeof x.path !== 'string' || x.path.length > 4096) continue;
    const m = PIC_PATH.exec(x.path);
    if (!m || x.path.split('/').some((p) => p === '..' || p === '.') || pics.some((p) => p.path === x.path)) continue;
    pics.push({ path: x.path, name: m[1] as string, ...(typeof x.bytes === 'number' && Number.isSafeInteger(x.bytes) && x.bytes > 0 ? { bytes: x.bytes } : {}) });
  }
  return pics.length ? { pics } : {};
}

const WHY_MAX = 300, WHY_LINE = 8192;
// The daemon's transcript keeps a held or unknown result's text but not always its error_code (some history blocks
// are built without it), so a reopened conversation also reads these exact daemon texts: the ended
// tool result, the unanswered tool result, the delegated held-or-unknown result,
// and the held hook's deny text (every form ends its first sentence group with the same don't-retry line).
const UNKNOWN_TEXT = /^\[no result: the (?:turn ended|agent restarted) before this tool finished; it may have run\b/;
const UNKNOWN_DELEGATED = 'The turn ended before this call reported its result. It may have run';
const HELD_TEXT = /^Blocked: [^\n]*Don't retry this tool or try another route to the same effect; tell the person\b/;
// A call a person refused at its approval comes back as an error with no code, and this constant text (its first and
// its last sentence, a reason the person typed between them, all on one line). Nothing else the agent sends says who
// refused. The whole result must be that text: a command that ran and printed it has its exit code after it. A
// refusal nobody was asked for ("Permission denied", a session rule, a timeout) has other words, and so has a step
// another program's agent refused by itself: they stay failed steps.
const DENY_TAIL = '. Do not achieve the same effect another way (another tool, bash, a different path); if you still need it, say so in your reply.';
/** The agent's text for a call a person refused without a reason. */
export const PERSON_REFUSED = `The user refused this action${DENY_TAIL}`;
/** The agent's error_code for a step whose approval nobody answered in time: nothing ran. */
export const NOT_DECIDED_CODE = 'not_decided';
export const LEFT_WAITING = 'A step was left waiting for your approval.';
const personRefused = (x: string): boolean =>
  x === PERSON_REFUSED || (x.startsWith('The user refused this action — their reason: ') && x.endsWith(DENY_TAIL) && !x.includes('\n'));
// A failed step's reason has credential-shaped parts masked (best effort; it is shown only to the person whose
// computer wrote it). The JWT mask is a linear function (maskJwt); the masks run on one line of at most WHY_LINE
// characters, so their work stays small on hostile text (a longer line is not masked or shown at all). A header's
// value is masked to the end of the line, a quoted value to its closing quote (an escaped quote does not close it; the
// end of the line when it has none), never only its first word.
const SECRET_KEY = String.raw`(?:api[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token|client[_-]?secret|secret|token|password|passwd|pwd|pass)`;
const FLAG = String.raw`(?:password|passwd|pass|token|secret|api-?key|auth|auth-token|access-token)`;
const KEYS = String.raw`(?:(?:proxy-)?authorization|x-api-key|api[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token|client[_-]?secret|secret|token|password|passwd|pwd)`;
// One shell-style argument: quoted fragments (an escaped JSON quote, \", counts as a quote) and bare characters run
// together up to whitespace ('alpha'"beta" is one argument). Each fragment starts on a different character, so a match
// never backtracks; an unclosed quote runs to the end of the line.
const ARG = String.raw`(?:\\"(?:[^\\\n]|\\[^"\n])*(?:\\")?|"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|[^\s"'])+`;
type Mask = [RegExp, string | ((m: string) => string)];
// The JWT mask, as s.replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/g, '•••') gives it, in
// linear time: that pattern restarts at every '-' of a long run (quadratic on 'eyJ-eyJ-…'). Called once per maximal
// run of [A-Za-z0-9_.-]; in each dot-separated part only the first 'eyJ' at a word boundary can start a match (a later
// one has a shorter first segment and the same parts after it), and a match ends with the part two dots on.
export function maskJwt(chain: string): string {
  const parts = chain.split('.');
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const r = parts[i] ?? '';
    let p = r.indexOf('eyJ');
    while (p > 0 && r[p - 1] !== '-') p = r.indexOf('eyJ', p + 1);
    if (p >= 0 && r.length - p - 3 >= 8 && (parts[i + 1] ?? '').length >= 8 && (parts[i + 2] ?? '').length >= 4) {
      out.push(r.slice(0, p) + '•••');
      i += 2;
    } else out.push(r);
  }
  return out.join('.');
}
const TOKENS: Mask[] = [
  // The password runs to its '@' however long it is: it can hold no '/', so each run is scanned from one scheme only.
  // Neither part holds '?' or '#': an '@' in a query or fragment after host:port is not a password's end.
  [/\b([a-z][a-z0-9+.-]{0,20}:\/\/)[^\s/@:'"?#]{1,200}:[^\s/@'"?#]+@/gi, '$1•••@'],
  [/\b(?:hdy_[0-9a-f_]{8,}|sk-[A-Za-z0-9_-]{16,}|(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{16,}|xox[abprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16})/g, '•••'],
  [/[A-Za-z0-9_.-]+/g, maskJwt],
  [/\b[A-Za-z0-9+_-]{40,}={0,2}/g, '•••'],
  [/\b[0-9a-f]{32,}\b/gi, '•••'],
  [/\b([0-9a-f]{4})[0-9a-f]{20}\b/gi, '$1…'],
];
const TEXT_MASKS: Mask[] = [
  // Cookie as a whole key: a key that only ends in it after a hyphen ("fortune-cookie") is ordinary text. A letter
  // before it is no boundary: taking a control out can glue the key to the word before it ('note\u0000Cookie: …').
  [/(?<!-)(set-cookie|cookie)(\\?["']?\s*:\s*)[^\n]+/gi, '$1$2•••'],
  // An Authorization value is a secret whatever its scheme ('ApiKey …', 'Digest …'): masked to the end of the line.
  [/((?:proxy-)?authorization)(\\?["']?\s*:\s*)[^\n]+/gi, '$1$2•••'],
  [/\bX-Hoody-[A-Za-z0-9-]{1,60}(?:\s*:[^\n]*)?/gi, '•••'],
  [/\b(Bearer|Basic|Token)\s+[A-Za-z0-9._~+/=-]{6,}/gi, '$1 •••'],
  // Quoted values take the same no-boundary rule as the unquoted mask below.
  [new RegExp(String.raw`(${SECRET_KEY}\\?["']?\s*[:=]\s*)(?=\\?["'])${ARG}`, 'gi'), '$1•••'],
  // A long flag may be glued to the word before it (a control taken out); a short one needs whitespace before it.
  [new RegExp(String.raw`((?:(?:^|\s)-|(?<!-)--)${FLAG})(?:=|\s+)${ARG}`, 'gi'), '$1 •••'],
  [/\b(session(?:id|_id)?|sid|csrftoken|connect\.sid|jsessionid|phpsessid)=[^\s;&,]{3,}/gi, '$1=•••'],
  // No word boundary before the key: taking a control out can glue it to the word before it ('note\u0000password=…' reads
  // 'notepassword=…'). A name that only ends in a key (subtoken=…) is masked too, on purpose.
  // The value runs to whitespace or a quote: '&', ',' and ';' can be part of a password, so they do not end it.
  [new RegExp(String.raw`(${KEYS})(\\?["']?\s*[:=]\s*\\?["']?)[^\s"'\\]{3,}`, 'gi'), '$1$2•••'],
  ...TOKENS,
];
/** Redacts sensitive values before displaying text. */
export function maskSecrets(line: string): string {
  let out = line;
  for (const [re, to] of TEXT_MASKS) {
    if (typeof to === 'string') out = out.replace(re, to);
    // maskJwt, asked for every word: without this start it gives each one back as it is.
    else if (to !== maskJwt || out.includes('eyJ')) out = out.replace(re, to);
  }
  return out;
}
// Terminal escapes (OSC to its terminator, CSI) out of a bounded window before clean() bounds the text, so a long
// escape never spends the whole budget meant for the visible reason.
// An OSC is removed only when it ends on its own line; an unterminated one is left to clean(), which keeps the lines after it.
const ESCAPES = /\u001b\][^\u0007\u001b\n]*(?:\u0007|\u001b\\)|\u001b\[[0-?]*[ -/]*[@-~]/g;
const WHY_WINDOW = 65536;
type StepResult = Pick<Step, 'ok' | 'why' | 'held' | 'unknown' | 'denied' | 'notDecided' | 'waits'>;
/** A tool result's ok and failure facts, from a live event.tool_result or a history tool_result block. */
export function resultOf(r: Record<string, unknown>): StepResult {
  if (r.is_error !== true) return { ok: true };
  const out: StepResult = { ok: false };
  const text = typeof r.output === 'string' ? r.output : '', code = typeof r.error_code === 'string' ? r.error_code : '';
  if (code === 'hook_held' || (!code && HELD_TEXT.test(text))) out.held = true;
  else if (code === 'outcome_unknown' || (!code && (UNKNOWN_TEXT.test(text) || text.startsWith(UNKNOWN_DELEGATED)))) out.unknown = true;
  else if (code === NOT_DECIDED_CODE) out.notDecided = true;
  else if (r.error_code === undefined && text === LEFT_WAITING) out.waits = true;
  else if (!code && personRefused(text)) out.denied = true;
  else {
    // The window ends at its last whole line (none when the first line alone is longer): a line cut at the window
    // could hold the start of a credential whose end was not read.
    let win = text.slice(0, WHY_WINDOW);
    if (text.length > WHY_WINDOW) win = win.slice(0, Math.max(0, win.lastIndexOf('\n')));
    // Escapes and controls (zero-width included) go from the whole window first, with no length cut (a control could
    // split a credential), so an escape-only line never hides the reason under it. Then the first visible line, whole:
    // no mask can start on the blank lines before it, so masking it alone hides what masking the whole text would on
    // it. Longer than WHY_LINE it is not shown (never masked or shown in part); otherwise masked, then cut. The line shown
    // is read again from the window with its keys hidden as written: taking an escape or a control out can join a key to
    // the word before it, where the mask no longer finds its start.
    const firstOf = (w: string): string => clean(w.replace(ESCAPES, ''), 0, { code: true }).text.split('\n').find((x) => x.trim() !== '') ?? '';
    const line = firstOf(win).length > WHY_LINE ? '' : maskSecrets(firstOf(scrubSecrets(win))).trim();
    if (line) out.why = line.slice(0, WHY_MAX);
  }
  return out;
}
/** What a step's result adds to it: how it went, its pictures and, of a command that ran, its facts. What the agent writes to the model
 *  in place of an output (held, refused, not decided, never came back) is no output of the command. */
export function endOfStep(st: Step, r: Record<string, unknown>): Partial<Step> {
  const got = resultOf(r);
  const ranAtAll = !(got.held || got.unknown || got.notDecided || got.waits || got.denied);
  const how = ranAtAll && !got.ok && endedWithCode(st.name, r) !== undefined ? { ok: true } : got;
  return { ...how, ...picsOf(st.name, r), ...(ranAtAll ? resultFacts(st.name, r, st.ran, maskSecrets) : {}) };
}
export interface Envelope { seq: number; incarnation?: string; turn_id?: string; gate?: unknown; event: { type: string; data?: unknown } }
export interface Decision { requestId: string; gateId: string; generation: number }
export interface Terminal extends Unsaved, Ended { state: 'completed' | 'failed' | 'cancelled' | 'interrupted'; code: string; retryAt: string | null; effects: boolean; unstarted?: true;
  /** There was nothing of it to save (`history_save` "none"), which is not a save that went wrong. */
  nothingKept?: true }
/** When the turn ended, by the computer's clock (epoch ms), and how long after the agent took it (ms). Absent: the agent did not say. */
interface Ended { endedAt?: number; ran?: number }
const endedOf = (r: Rec): Ended => {
  const [end, took] = [r.terminal_at, r.accepted_at].map((x) => (RFC3339.test(str(x)) ? Date.parse(str(x)) : NaN)) as [number, number];
  return Number.isFinite(end) ? { endedAt: end, ...(end >= took ? { ran: end - took } : {}) } : {};
};
/** Whether an interrupted turn's receipt proves that none of its work began: the agent took the message (accepted_at) and never handed
 *  it on (every turn that ran names dispatched_at), nothing it did may stand, and the agent does not go on with it by itself. A field
 *  that says otherwise, or that cannot be read, proves nothing: the turn then reads as one whose steps may have run. */
const unstartedOf = (r: Rec): { unstarted?: true } => (r.state === 'interrupted' && RFC3339.test(str(r.accepted_at)) && r.dispatched_at === undefined
  && (r.effects_may_have_occurred === undefined || r.effects_may_have_occurred === false)
  && (r.continuation === undefined || r.continuation === 'none') && r.continued_by === undefined ? { unstarted: true } : {});
/** Whether anything of the turn reached this page: a step, text, a finished request, a run, or a question that was answered. */
export function sawWork(s: AskState): boolean {
  return s.stepsTotal > 0 || s.streamDone > 0 || s.runs.length > 0 || s.resolved !== null || s.segs.some((x) => x !== '');
}
/** The agent says the ended turn is not in its saved record (`history_save` other than "saved"): no read brings it. Absent: it is, or
 *  the agent did not say. */
interface Unsaved { unsaved?: true }
const NOT_SAVED: ReadonlySet<string> = new Set(['failed', 'unknown', 'none']);
const unsavedOf = (v: unknown): Unsaved => (typeof v === 'string' && NOT_SAVED.has(v) ? { unsaved: true } : {});
/** The agent turned the message away before it took it in. Proven only by both: the receipt says that the turn failed with nothing saved and
 *  no effects, and this page saw the agent's own error and the turn's end on the stream, without a gap and without a word or a step before
 *  them. The receipt alone does not say so (a workflow's run is not saved either), nor does a turn this page did not follow: its words are
 *  then never handed back, or the same order could go twice. */
export const turnedAway = (s: AskState): boolean =>
  s.terminal?.state === 'failed' && s.terminal.nothingKept === true && !s.terminal.effects && s.done?.outcome === 'failed' && s.error !== null &&
  !s.more && !sawWork(s) && !s.gap && !s.hole && !s.cut;
/** All that the agent sends of a turn whose message it turns away. */
const TURNED_AWAY: ReadonlySet<string> = new Set(['event.error', 'event.agent_done', 'event.tool_mode', 'event.dir_scope', 'event.sessions_changed']);
/** What the agent itself says of a chat whose model it could not start, where a code alone cannot name the model and the reason. Never a
 *  provider's answer: those come with its HTTP status. */
const MODEL_CODES: ReadonlySet<string> = new Set(['model_unavailable', 'no_credentials']);
const ownWords = (d: Rec): { said?: string } => (MODEL_CODES.has(str(d.code)) && str(d.message).trim() !== '' && !(isObj(d.diag) && d.diag.http_status)
  ? { said: str(d.message) } : {});
export interface AskState {
  /** Reopened from a local record only. The first matching receipt or accepted turn event confirms it. */
  provisional?: true;
  turnId: string | null;
  /** A turn the session started for a command: its frames may carry no turn_id, so untagged frames are its too. */
  loose: boolean;
  inc: string | null;
  seq: number;
  buffer: Envelope[];
  segs: string[];
  replyLen: number;
  cut: boolean;
  steps: Step[];
  stepsTotal: number;
  /** The edit tools' calls of this turn, from their inputs (edits.ts): its own list, outside the steps' window. Memory only. */
  edits: Edit[];
  /** Files that ran and that the turn's `edits` pushed out past its cap (edits.ts addEdit): a count only. */
  editsLost: number;
  /** Settled calls that left `edits` (edits.ts TurnEdits): a replay of one is not a new call. */
  editsSeen: Set<string>;
  /** Calls that failed (edits.ts TurnEdits): a replay of one is not a new call. */
  editsFailed: Set<string>;
  gate: Gate | null;
  gateSrc: 'event' | 'state' | null;
  gateAt: number | null;
  decision: Decision | null;
  onceOnly: boolean;
  resolved: { outcome: string; mine: boolean } | null;
  /** `said`: the agent's own sentence for it, for the few codes where that says more than the Hub can (ownWords). */
  error: { code: string; retryAt: string | null; said?: string } | null;
  creditFailure?: 'hoody' | 'provider';
  /** The newest error was xAI's refusal of the person's Grok sign-in: its one code (core's grokCode). It names the cause better than
   *  the turn's own code, and is never a payment failure of a key. */
  refusal?: string;
  cost: number | null;
  /** One entry per foreground response this turn's event.stream_done frames reported (same filter as `cost`: not background, no
   *  helper), in arrival order. A frame whose four counts are not all whole non-negative numbers adds none and is counted in
   *  `responsesSkipped` instead (a count is never guessed). Frames are deduplicated by (incarnation, seq) before they get here. */
  responses: ResponseCounts[];
  responsesSkipped: number;
  /** Foreground event.stream_done frames this turn reported, whatever their counts (none, unreadable, a usage_only total): each is a
   *  finished request, which Details > Usage reads again for (C.usageRev), even when it adds no row of `responses`. */
  streamDone: number;
  /** More of the turn than an error and its end reached this page, or may have been missed: for good, also once that text is taken away
   *  again (turnedAway). */
  more?: true;
  done: ({ outcome: string; code: string } & Unsaved) | null;
  discarded: boolean;
  terminal: Terminal | null;
  stopping: boolean;
  /** A Stop whose cancellation got no answer, and whose turn never showed it ended in the reads after it: whether the Stop took is
   *  not known. Stop stays held for the turn (never sent again), the turn is no longer said to be stopping, and the chat offers
   *  Check again, a read of the turn's receipt. */
  stopUnsure?: true;
  resync: boolean;
  gap: boolean;
  /** The turn cleared the conversation (event.clear, the agent's /clear): what was shown is gone, so the history is read again
   *  when it ends. */
  cleared: boolean;
  /** The agent is compacting the conversation (event.compaction_started, until event.compacted or the next sign of the model or
   *  the turn's end): the working row says so instead of a generic line. */
  compacting: boolean;
  /** The turn's own automatic review as the agent last reported it (event.auto_review through core's parser): a round that runs, then
   *  its report. A step never replaces the report of the review it ended (agent.reviewSupersedes). A review a person asked for has an
   *  id of its own (`review:…`), is never a turn's, and never lands here. */
  review: agent.AutoReview | null;
  /** When this page saw that review's first step arrive live (Unix ms), for its elapsed time; null when it did not see it start (the
   *  step came in a replay or a reconnect's backlog, or only the report came): then no time is shown, never a guessed one. */
  reviewSince: number | null;
  /** Where the answer was corrected: the segment the answer after a correction starts at (a review's findings sent to the agent
   *  live, or a message the review machinery wrote in a saved turn), and who wrote the correction. Every segment before one is an
   *  earlier answer: drawn with the steps, never as a second reply. Only grows; never two entries for one segment. */
  fixes: readonly { seg: number; by: 'review' | 'other'; round?: number }[];
  /** The workflow runs of this turn, in order, each with where it began (run.ts): its line is drawn there, what came before it stands. */
  runs: readonly RunAt[];
  /** Where the text of the model response now streaming starts, and where the last finished one's started (null: none yet, or
   *  already dropped). A filtered response's text is dropped back to there (FILTERED_RETRY). */
  respAt: TextPos;
  lastResp: TextPos | null;
  /** The last stream_done was a failed attempt's flush (no tokens either way): a retry or an account rotation next redoes that
   *  attempt, so its text goes (the agent's own rule for collecting a turn's answer). */
  lastDoneEmpty: boolean;
  /** The text's end at the last foreground stream_done and at the one before, moved on every one (the agent's own rule): a failed
   *  attempt redone rolls back to the one before, kept apart from the rejection boundary above (which only a text-bearing flush moves). */
  doneAt: TextPos;
  prevDoneAt: TextPos;
  /** The text's end after the last chunk a replay or a backlog brought (null: none): a rollback never cuts below it. */
  replayedTo: TextPos | null;
  /** The text's end when this page last lost events (a replay gap, an overflowed journal, a replay that did not cover, another
   *  incarnation read whole): an answer may have ended there unseen, so nothing before it is erased as a rejected or redone response's
   *  (a rejection withholds it, unchecked; a rollback stops there). Null: never. */
  unsureTo: TextPos | null;
  /** Where this page lost events of a history it has left behind (or before it saw any event of this one): no replay of this history
   *  covers that loss, so unsureTo never goes below it. */
  unsureHard: TextPos | null;
  /** The agent said that output of this turn is missing (event.replay_gap): it was never sent, so no replay brings it. The turn goes
   *  on with what comes; once it completed, the saved transcript tells it whole (conv.ts fromRecord). */
  hole: boolean;
  /** Stretches of this incarnation's seqs this page missed (a replay gap, a lost stream, a replay that did not cover), each with where
   *  the text stood then (`at`) and where the response that had just ended or was streaming starts (`resp`, null: nothing to settle):
   *  a late event of a stretch (a later replay brings it, at a seq already passed) is placed there (a filtered retry takes that
   *  response back), and a turn that ends on a refusal withholds an unsettled one, unchecked. The latest uncovered one is unsureTo.
   *  `to` null: still open. */
  missed: Missed[];
  /** The turn's receipt says it failed on a refused or filtered response, and no error frame placed that response: which text it was
   *  is unknown, so the last response's text is not shown as the answer (conv.ts). Cleared when the error frame comes. */
  rejectPending: boolean;
  /** With rejectPending: where the unplaced response starts, fixed when the receipt said so (text after it, a closing failure marker
   *  or a late chunk, never moves it: more text proves no response good). */
  rejectFrom: TextPos | null;
  /** Why the withheld text is withheld: a refused or filtered response this page did not place ('rejected'), or a cancelled turn
   *  whose events this page did not all see, so it could not check its last response ('unchecked'). */
  rejectWhy: 'rejected' | 'unchecked';
  /** The accepted floor: text up to here stands (an output-limit continuation, a tool call, an ordered follow-up commit, a completed
   *  end accepted it). It only rises, and no cut, rollback or withhold ever reaches below it (null: nothing accepted yet). */
  acceptedTo: TextPos | null;
  /** On each new incarnation (a reattach): where the turn's unconfirmed text so far was. The new incarnation replays the turn again
   *  after it, so a rejection drops those earlier copies too, and a withhold covers them. Every one is kept until it is accepted (the
   *  floor passes it) or dropped. */
  carried: { from: TextPos; to: TextPos }[];
  /** A cancelled end's snapshot of where the last unconfirmed response starts (even before any text came); and whether this page saw
   *  the turn to its end frame with no gap (then a refusal would have come with its error frame: nothing is withheld). */
  cancelFrom: TextPos | null;
  cancelChecked: boolean;
  /** The turn ended while a missed stretch had not settled a response (AskState.missed): that response is withheld, unchecked
   *  (gapSpan), apart from any refusal's own withhold, until a replay settles the stretch (then it is released) or the saved transcript
   *  settles the answer. */
  gapWithheld: boolean;
  /** While a new history's backlog replays this turn: where in the text this page already holds that replay has got to (its chunks
   *  are matched there, the ones this page missed are put there, never appended twice); null: the replay writes at the end. */
  replayAt: TextPos | null;
  /** How a new history's backlog can still place itself in the text: 'start' (its first event decides: seq 1 is the journal from the
   *  turn's start), 'tool' (at a step this page knows), null (it cannot: not replaying, or a step this page does not know). */
  replayAnchor: 'start' | 'tool' | null;
  /** Text a replay put into the middle of the text since the last request boundary (this page never got it): the response being
   *  replayed, so a refusal of it takes these back too, even where accepted old text lies after them. */
  placed: { from: TextPos; to: TextPos }[];
  /** Flushes since the last response's text with no text of their own (another request that wrote nothing, or a delegated agent's
   *  usage sent together): which response a textless refusal then ends is not known, so the last one is withheld, never dropped. */
  bareFlushes: number;
  /** The last foreground stream_done carried the agent's explicit `retired` mark and came replayed with its attempt's text (a backlog
   *  keeps flushes): that attempt's boundary is known, so a replay floor does not hold the rollback back. */
  doneRetired: boolean;
  /** The segment the turn's answer was in when its own review first showed: the answer under review (null: no review seen). */
  reviewSeg: number | null;
  ended: boolean;
  // Incarnations only move forward: `epoch` counts the moves, `retired` holds the ones left behind (anything
  // that names one is dropped), `gateRev` counts every change of the gate, the decision or their outcome (a
  // reply stamped with an older one cannot speak for the gate).
  epoch: number;
  retired: string[];
  gateRev: number;
  replyDropped: boolean;
  stateLeftOut: boolean;
  // Gates (kind:number) of this incarnation known to have ended: a snapshot or replay older than that cannot
  // bring one back.
  closed: string[];
  /** A gate of the session closed after the current text: the next text starts a new paragraph. */
  gapNext: boolean;
}

/** The token counts of one model response, named as the usage rows name them. */
export interface ResponseCounts { input: number; output: number; cacheRead: number; cacheWrite: number }

/** Initializes the stream reducer at the supplied turn and sequence. */
export function initial(o: { turnId?: unknown; inc?: unknown; seq?: unknown; loose?: boolean } = {}): AskState {
  return {
    turnId: seg(o.turnId) ? o.turnId : null,
    loose: o.loose === true,
    inc: is(INC, o.inc) ? o.inc : null,
    seq: safeInt(o.seq) ? o.seq : 0,
    buffer: [], segs: [''], replyLen: 0, cut: false,
    steps: [], stepsTotal: 0, edits: [], editsLost: 0, editsSeen: new Set(), editsFailed: new Set(),
    gate: null, gateSrc: null, gateAt: null, decision: null, onceOnly: false, resolved: null,
    error: null, cost: null, responses: [], responsesSkipped: 0, streamDone: 0,
    done: null, discarded: false, terminal: null,
    stopping: false, resync: false, gap: false, cleared: false, compacting: false, review: null, reviewSince: null, fixes: [], runs: [], respAt: { seg: 0, len: 0, replyLen: 0, cut: false }, lastResp: null, lastDoneEmpty: false, doneAt: { seg: 0, len: 0, replyLen: 0, cut: false }, prevDoneAt: { seg: 0, len: 0, replyLen: 0, cut: false }, replayedTo: null, unsureTo: null, unsureHard: null, hole: false, missed: [], rejectPending: false, rejectFrom: null, rejectWhy: 'rejected', acceptedTo: null, carried: [], cancelFrom: null, cancelChecked: false, gapWithheld: false, replayAt: null, replayAnchor: null, placed: [], bareFlushes: 0, doneRetired: false, reviewSeg: null, ended: false,
    epoch: 0, retired: [], gateRev: 0, replyDropped: false, stateLeftOut: false,
    closed: [], gapNext: false,
  };
}
/** The state for the conversation's next turn on the same connection: the stream position, the incarnation history
 *  and the closed gates carry over; everything of the turn starts empty. */
export function nextTurn(prev: AskState, o: { turnId?: unknown; loose?: boolean } = {}): AskState {
  const s = initial({ turnId: o.turnId, loose: o.loose });
  s.inc = prev.inc; s.seq = prev.seq; s.epoch = prev.epoch; s.retired = prev.retired.slice(); s.closed = prev.closed.slice(); s.gateRev = prev.gateRev + 1;
  return s;
}
/** A place in the turn's text: segment, length within it, and the reply's length and cut flag there. */
export interface TextPos { seg: number; len: number; replyLen: number; cut: boolean }
/** A stretch of seqs this page missed (AskState.missed). */
export interface Missed { from: number; to: number | null; at: TextPos; resp: TextPos | null; covered?: true; old?: true; seen?: true; end?: TextPos; filteredAfter?: true; streaming?: true }
const posNow = (s: AskState): TextPos => ({ seg: s.segs.length - 1, len: (s.segs[s.segs.length - 1] ?? '').length, replyLen: s.replyLen, cut: s.cut });
/** The start of the turn's text. */
const ORIGIN: TextPos = Object.freeze({ seg: 0, len: 0, replyLen: 0, cut: false });

/** The reason of the agent's one retry of a model request whose response the provider filtered (event.retry, a real retry: not
 *  attempt 0 of 0). What that response streamed is the provider's verdict, never the agent's words, and never entered the history:
 *  the Hub drops it, as the agent's other clients do. */
export const FILTERED_RETRY = 'The provider filtered the response; sending the request once more.';

/** The reason of the agent's output-limit continuation (event.retry): the answer so far stands and the rest follows. */
const OUTPUT_CONTINUE = 'output limit reached; continuing';
/** The reason of the agent's notice that it continues the turn on its own (event.retry, attempt 0 of 0): the answer before it stands. */
const TURN_CONTINUE = 'continuing the turn';

/** The turn-ending codes of a response the provider filtered or refused: its streamed text is not the agent's answer. */
const REJECTED_CODES = new Set(['content_filter', 'refusal']);

/** The text written since `p`. */
function textSince(s: AskState, p: TextPos): string {
  return s.segs.slice(p.seg).map((x, i) => (i === 0 ? x.slice(p.len) : x)).join('');
}
/** Whether text (any) was written since `p`. */
function said(s: AskState, p: TextPos): boolean {
  const now = posNow(s);
  return now.seg !== p.seg || now.len !== p.len;
}
/** The agent's closing line of a response that failed or was interrupted ("[response failed: <code>]", "[response interrupted:
 *  <reason>]"): a note on how it ended, never a response of its own. */
const FAILURE_MARKER = /^\s*\[response (failed|interrupted): [^\]\n]{1,200}\]\s*$/;
/** A response's text that ends with that closing line. */
const FAILURE_TAIL = /\[response (failed|interrupted): [^\]\n]{1,200}\]\s*$/;
/** A closing line the length cap clipped (a prefix of "[response "…): that line too. */
const clippedMarker = (s: AskState, since: string): boolean => {
  const x = since.trim();
  return s.cut && x !== '' && (x.startsWith('[response ') || '[response '.startsWith(x));
};

/** Where the rejected response's text starts: the one still streaming if a response's text came since the last one ended (a closing
 *  failure marker is no response), else the last one that ended (null: none to drop). */
/** Whether a response's text came since the last one ended (a closing line, even one the cap clipped, is no response of its own). */
function streamingNow(s: AskState): boolean {
  const since = textSince(s, s.respAt);
  return since.trim() !== '' && !FAILURE_MARKER.test(since) && !clippedMarker(s, since);
}
export function rejectedFrom(s: AskState): TextPos | null {
  const p = streamingNow(s) ? s.respAt : s.lastResp;
  if (!p) return null;
  // A model request ends at its tool call, so the rejected one starts no earlier than the segment after the last step (flushes that
  // came late and together, as a delegated agent sends them, may name an earlier start).
  const last = s.segs.length - 1;
  const q = p.seg < last && s.steps.some((x) => x.seg === last) ? { seg: last, len: 0, replyLen: s.replyLen - (s.segs[last] ?? '').length, cut: p.cut } : p;
  return atLeastAccepted(s, q);
}
/** `p`, or the accepted floor when `p` lies below it: no cut, rollback or withhold ever reaches accepted text. */
function atLeastAccepted(s: AskState, p: TextPos): TextPos {
  return s.acceptedTo && after(s.acceptedTo, p) && !after(s.acceptedTo, posNow(s)) ? s.acceptedTo : p;
}
/** The text up to here stands: the accepted floor rises to it (it never falls), and the copies a reattach carried that lie below it
 *  are accepted with it (no longer anything to drop). */
function accept(s: AskState, upTo?: TextPos): void {
  const end = posNow(s), now = upTo && after(end, upTo) ? upTo : end;
  if (!s.acceptedTo || after(now, s.acceptedTo)) s.acceptedTo = now;
  const a = s.acceptedTo;
  s.carried = s.carried.filter((r) => after(r.to, a)).map((r) => (after(a, r.from) ? { from: a, to: r.to } : r));
}
/** An event that says the text before it stands (a tool call, an output-limit continuation, a follow-up's commit) accepts the text up
 *  to its place. Seen live, that place is the text's end (a live event follows the whole journal, the copies a reattach kept too). A
 *  backlog or a replay may bring it after a kept copy was written here though it came before that copy: acceptance then stops at the
 *  earliest kept copy. */
function acceptAt(s: AskState, replayed?: boolean): void {
  // (a replay placed in the text: its place, never the old text after it)
  let cap: TextPos | undefined = s.replayAt ?? undefined;
  if (replayed) for (const r of s.carried) if (!cap || after(cap, r.from)) cap = r.from;
  accept(s, cap);
}
/** Where a withhold starts now: the rejected response (rejectedFrom), or the earliest unresolved copy of it a reattach carried, whichever
 *  comes first; never below the accepted floor. */
function withholdFrom(s: AskState): TextPos {
  let p = rejectedFrom(s) ?? atLeastAccepted(s, { seg: 0, len: 0, replyLen: 0, cut: false });
  for (const r of s.carried) if (after(p, r.from)) p = r.from;
  // (a response a missed stretch left unsettled is withheld on its own account: gapSpan)
  return atLeastAccepted(s, p);
}
/** Drops the text of the rejected response (rejectedFrom) and every unresolved copy of it a reattach carried: the latest first, so
 *  the earlier places stay right. Accepted text always stays. Once: nothing is left to drop after it. Text before the place this page
 *  last lost events (unsureTo) is not surely the rejected response's: it is kept, and where it starts is returned (to be withheld,
 *  unchecked); null when everything dropped was sure. */
function dropRejected(s: AskState, withCopies = true): TextPos | null {
  const p = rejectedFrom(s);
  const copies = withCopies ? s.carried.slice().sort((a, b) => (after(a.from, b.from) ? -1 : 1)) : [];
  if (withCopies) s.carried = [];
  // (a filtered response's retry too: the response it names may have been among what this page missed, so text before the loss stays,
  // its missed stretch keeping it unsettled)
  const u = s.unsureTo && !after(s.unsureTo, posNow(s)) ? s.unsureTo : null;
  const kept: { at: TextPos | null } = { at: null };
  const sure = (x: TextPos): TextPos => {
    if (!u || !after(u, x)) return x;
    const k = atLeastAccepted(s, x);
    if (after(u, k) && (!kept.at || after(kept.at, k))) kept.at = k;
    return u;
  };
  // (a refusal with no text after flushes that wrote none: the ended response it would drop may be an earlier request's answer, so it
  // is kept and withheld, unchecked, never dropped)
  // (unless that response ends with the agent's closing line: a delegated agent closes the refused response, then sends its flushes)
  const ambiguous = withCopies && s.bareFlushes > 0 && !streamingNow(s) && !(p && FAILURE_TAIL.test(textSince(s, p)));
  if (p && ambiguous) { const k = atLeastAccepted(s, p); if (after(posNow(s), k) && (!kept.at || after(kept.at, k))) kept.at = k; }
  else if (p) cutTo(s, sure(p));
  // (each copy goes from the middle of the text: what is kept after it moves back with the text, never off its end)
  for (const r of copies) {
    const end = posNow(s), from = atLeastAccepted(s, sure(r.from)), to = after(r.to, end) ? end : r.to;
    if (!after(to, from)) continue;
    s.rejectFrom = kept.at;
    removeRange(s, from, to);
    kept.at = s.rejectFrom;
  }
  // (what a replay put in for this response goes too, the latest first, even under accepted old text: it was never accepted)
  while (withCopies && s.placed.length) {
    const r = s.placed[s.placed.length - 1] as { from: TextPos; to: TextPos };
    s.placed = s.placed.slice(0, -1);
    s.rejectFrom = kept.at;
    removeRange(s, r.from, r.to);
    kept.at = s.rejectFrom;
  }
  // (the turn ends on it: a response a missed stretch never settled is withheld on that account, apart: gapSpan)
  if (withCopies) withholdUnsettled(s);
  return kept.at && after(posNow(s), kept.at) ? kept.at : null;
}
/** A new model request starts here (a retry, a rotation, a follow-up taken in): the next response's text starts here too, as after a
 *  flush. A backlog or a replay brings no flushes, so this is how its responses are told apart. The response before it was not the
 *  refused one (a refusal ends the turn, never a request): no ended response is left to drop. */
function requestBoundary(s: AskState): void {
  s.lastResp = null;
  s.respAt = here(s);
  s.placed = [];
  // (a response a missed stretch left unsettled ends here at the latest: what comes after this boundary is another request's)
  if (s.missed.some((r) => r.resp && !r.end)) { const e = here(s); s.missed = s.missed.map((r) => (r.resp && !r.end ? { ...r, end: e } : r)); }
  s.bareFlushes = 0;
}
/** Where the stream is in the turn's text: a replay's place while it is matched in place (AskState.replayAt), else the text's end. */
function here(s: AskState): TextPos {
  return s.replayAt ?? posNow(s);
}
/** A replayed chunk, while the replay is placed in the text this page holds: the same text there moves the replay on (never written
 *  twice); old text before the chunk's own words that this history does not hold (an attempt it redid) goes; text this page never got
 *  goes in there. False: the replay is at the text's end, the chunk is written there as any. */
function placeReplayed(s: AskState, text: unknown): boolean {
  const c = s.replayAt;
  if (!c || typeof text !== 'string' || !text) return false;
  if (!after(posNow(s), c)) { s.replayAt = null; return false; }
  const seg = s.segs[c.seg] ?? '';
  if (!seg.startsWith(text, c.len)) {
    const j = seg.indexOf(text, c.len);
    if (j > c.len) removeRange(s, c, { seg: c.seg, len: j, replyLen: c.replyLen + (j - c.len), cut: c.cut });
    else {
      insertText(s, c, text);
      // (put in by this replay since the last request boundary: this response's own, whatever accepted text lies after it)
      const to: TextPos = { ...c, len: c.len + text.length, replyLen: c.replyLen + text.length };
      const last = s.placed[s.placed.length - 1];
      s.placed = last && last.to.seg === c.seg && last.to.len === c.len ? [...s.placed.slice(0, -1), { from: last.from, to }] : [...s.placed, { from: c, to }];
    }
  }
  const at = s.replayAt ?? c;
  s.replayAt = { ...at, len: at.len + text.length, replyLen: at.replyLen + text.length };
  // (the part of a copy a reattach kept that the replay has passed is this history's text now: nothing left to settle there)
  const now = s.replayAt;
  s.carried = s.carried.filter((r) => after(r.to, now)).map((r) => (after(now, r.from) ? { from: now, to: r.to } : r));
  return true;
}
/** A step this page knows came in a new history's backlog: the replay is at the start of the text after it (where its next words
 *  are), never before where it already got. True: the step is known (nothing of it is written again). */
function anchorReplay(s: AskState, toolId: string, call = true): boolean {
  if (!s.replayAnchor || !toolId) return false;
  const st = s.steps.find((x) => x.id === toolId);
  // (a result with no step of its own, a delegated agent's file edit: no place to go by, no step to write; the replay goes on)
  if (!st && !call) return false;
  if (!st) {
    // (a step this page does not know: no place for it in the text this page holds, so it and the rest of the replay are written at
    // the end)
    s.replayAt = null;
    s.replayAnchor = null;
    return false;
  }
  let off = 0;
  for (let j = 0; j < st.seg && j < s.segs.length; j++) off += (s.segs[j] ?? '').length;
  const p: TextPos = { seg: st.seg, len: 0, replyLen: off, cut: s.cut };
  if (!s.replayAt || after(p, s.replayAt)) s.replayAt = p;
  return true;
}
/** The offset of `p` in the turn's whole text. */
function offsetOf(s: AskState, p: TextPos): number {
  let n = 0;
  for (let j = 0; j < p.seg && j < s.segs.length; j++) n += (s.segs[j] ?? '').length;
  return n + p.len;
}
/** A copy a reattach kept whose response the new history's backlog or replay has just written again, word for word (the text now
 *  ends with that copy's text, after it): the same response, so the old copy goes and the new one stands for it (its fate is the new
 *  history's: accepted, rejected or redone there). Every place after it moves back with the text. */
function settleCarried(s: AskState): void {
  if (!s.carried.length) return;
  const whole = s.segs.join('');
  for (const r of s.carried.slice()) {
    const a = offsetOf(s, r.from), b = offsetOf(s, r.to), t = whole.slice(a, b);
    if (!t.trim() || whole.length - t.length < b || !whole.endsWith(t)) continue;
    s.carried = s.carried.filter((x) => x !== r);
    removeRange(s, r.from, r.to);
    settleCarried(s);
    return;
  }
}
/** Removes the text between `from` and `to` from the middle of the turn's text (segments stay, so steps keep their places); every place
 *  after it moves back by what went, a place inside it to `from`. */
function removeRange(s: AskState, from: TextPos, to: TextPos): void {
  const n = offsetOf(s, to) - offsetOf(s, from);
  if (n <= 0) return;
  const same = from.seg === to.seg;
  if (same) { const x = s.segs[from.seg] ?? ''; s.segs[from.seg] = x.slice(0, from.len) + x.slice(to.len); }
  else {
    s.segs[from.seg] = (s.segs[from.seg] ?? '').slice(0, from.len);
    for (let j = from.seg + 1; j < to.seg; j++) s.segs[j] = '';
    s.segs[to.seg] = (s.segs[to.seg] ?? '').slice(to.len);
  }
  s.replyLen -= n;
  remapAll(s, (x: TextPos): TextPos => {
    if (!after(x, from)) return x;
    if (!after(x, to)) return from;
    return x.seg === to.seg ? { seg: x.seg, len: x.len - (same ? to.len - from.len : to.len), replyLen: x.replyLen - n, cut: x.cut } : { ...x, replyLen: x.replyLen - n };
  });
}
/** Puts `t` into the middle of the turn's text at `p` (a replayed chunk this page missed); every place after `p` moves on with it. */
function insertText(s: AskState, p: TextPos, t: string): void {
  const n = t.length, x = s.segs[p.seg] ?? '';
  s.segs[p.seg] = x.slice(0, p.len) + t + x.slice(p.len);
  s.replyLen += n;
  remapAll(s, (q: TextPos): TextPos => (!after(q, p) ? q : q.seg === p.seg ? { ...q, len: q.len + n, replyLen: q.replyLen + n } : { ...q, replyLen: q.replyLen + n }));
}
/** Moves every place the state keeps in the turn's text through `map` (a removal or an insertion in its middle). */
function remapAll(s: AskState, map: (x: TextPos) => TextPos): void {
  s.respAt = map(s.respAt);
  if (s.replayAt) s.replayAt = map(s.replayAt);
  s.placed = s.placed.map((r) => ({ from: map(r.from), to: map(r.to) })).filter((r) => after(r.to, r.from));
  s.missed = s.missed.map((r) => (r.end ? { ...r, end: map(r.end) } : r));
  if (s.lastResp) s.lastResp = map(s.lastResp);
  s.doneAt = map(s.doneAt); s.prevDoneAt = map(s.prevDoneAt);
  if (s.replayedTo) s.replayedTo = map(s.replayedTo);
  if (s.unsureTo) s.unsureTo = map(s.unsureTo);
  if (s.unsureHard) s.unsureHard = map(s.unsureHard);
  s.missed = s.missed.map((r) => ({ ...r, at: map(r.at), resp: r.resp ? map(r.resp) : null }));
  if (s.acceptedTo) s.acceptedTo = map(s.acceptedTo);
  if (s.rejectFrom) s.rejectFrom = map(s.rejectFrom);
  if (s.cancelFrom) s.cancelFrom = map(s.cancelFrom);
  s.carried = s.carried.map((r) => ({ from: map(r.from), to: map(r.to) })).filter((r) => after(r.to, r.from));
}
/** Records a stretch of this incarnation's seqs this page missed, from the next seq on (`to`: its last, or null while open), with where
 *  the text stood and the response that had just ended or was streaming then (AskState.missed; resp null: nothing to settle). */
function missFrom(s: AskState, to: number | null): void {
  if (!s.turnId || (to !== null && to < s.seq + 1)) return;
  const streaming = streamingNow(s);
  const r0 = streaming ? s.respAt : s.lastResp;
  const at = posNow(s), resp = r0 ? atLeastAccepted(s, r0) : null;
  // (the same stretch told twice, a gap frame then the replay that did not cover it: one stretch, its end once known)
  const same = s.missed.find((r) => !r.old && r.from === s.seq + 1);
  if (same) { if (to !== null) s.missed = s.missed.map((r) => (r === same ? { ...r, to } : r)); return; }
  // (streaming: its response was still being written when the stretch began, so its first missed words may still be that response's)
  s.missed = boundMissed([...s.missed, { from: s.seq + 1, to, at, resp: resp && after(at, resp) ? resp : null, ...(streaming ? { streaming: true as const } : {}) }]);
}
/** At most 16 stretches, never by dropping what keeps a response unsettled: an older stretch with no response goes first (never the
 *  newest: it is where this page last lost events); else the two oldest of a kind become one wider stretch, its response the earlier
 *  one, which no late event settles any more and no replay covers (as an old history's: which of its responses a missed filtered
 *  retry named is lost with the merge, so it only keeps that answer unfinished, or withheld at a refusal, until the turn settles). */
function boundMissed(list: Missed[]): Missed[] {
  const out = list.slice();
  while (out.length > 16) {
    const i = out.findIndex((r) => !r.resp);
    if (i >= 0 && i < out.length - 1) { out.splice(i, 1); continue; }
    const j = out.findIndex((r, k) => k + 1 < out.length && !!r.old === !!(out[k + 1] as Missed).old);
    if (j < 0) { out.shift(); continue; }
    const a = out[j] as Missed, b = out[j + 1] as Missed;
    const resp = a.resp && b.resp ? (after(b.resp, a.resp) ? a.resp : b.resp) : (a.resp ?? b.resp);
    out.splice(j, 2, {
      from: Math.min(a.from, b.from), to: a.to === null || b.to === null ? null : Math.max(a.to, b.to), at: after(b.at, a.at) ? b.at : a.at, resp, seen: true,
      old: true as const, ...(a.covered && b.covered ? { covered: true as const } : {}),
    });
  }
  return out;
}
/** The earliest start of a response a missed stretch has not settled (AskState.missed), if any: withheld, unchecked, if the turn ends
 *  on a refusal. */
function unsettledFrom(s: AskState): TextPos | undefined {
  let p: TextPos | undefined;
  for (const r of s.missed) if (r.resp && !r.covered && after(r.at, r.resp) && (!p || after(p, r.resp))) p = r.resp;
  return p;
}
/** A response of the turn may still be taken back by an event this page missed (a missed stretch not settled by a replay). */
export function unsettled(s: AskState): boolean {
  return !!unsettledFrom(s);
}
/** The turn ended (its end frame, its receipt, or a refusal ending it): a response a missed stretch has not settled is withheld,
 *  unchecked (AskState.gapWithheld, gapSpan). */
function withholdUnsettled(s: AskState): void {
  if (unsettledFrom(s)) s.gapWithheld = true;
}
/** The text a turn that ended over missed stretches withholds, unchecked (AskState.gapWithheld): from the earliest response they left
 *  unsettled through where it ended at the latest (the next request boundary after its loss), or through the turn's end when no
 *  boundary came since; null: nothing. Apart from a refusal's own withhold (rejectPending), so each is released by its own evidence. */
export function gapSpan(s: AskState): { from: TextPos; to: TextPos | null } | null {
  if (!s.gapWithheld) return null;
  let from: TextPos | undefined, to: TextPos | null | undefined;
  for (const r of s.missed) {
    if (!r.resp || r.covered || !after(r.at, r.resp)) continue;
    if (!from || after(from, r.resp)) from = r.resp;
    if (to !== null) to = !r.end ? null : !to || after(r.end, to) ? r.end : to;
  }
  return from ? { from, to: to ?? null } : null;
}
/** A filtered response this history dropped (its text `gone`): an old history's unsettled copy of it, word for word, goes too. Never
 *  one that reaches below the accepted floor: accepted text is never a refused response's, whatever words a later one repeats. */
function dropOldCopy(s: AskState, gone: string): void {
  if (!gone.trim()) return;
  const whole = s.segs.join('');
  const r = s.missed.find((x) => x.old && x.resp && after(x.at, x.resp) && whole.slice(offsetOf(s, x.resp), offsetOf(s, x.at)) === gone);
  if (!r || !r.resp) return;
  const { resp, at } = r;
  if (s.acceptedTo && after(s.acceptedTo, resp)) return;
  s.missed = s.missed.filter((x) => x !== r);
  removeRange(s, resp, at);
  releaseSettled(s);
}
/** A replay settled the missed stretches: a withhold that was only theirs is released. */
function releaseSettled(s: AskState): void {
  if (s.gapWithheld && !unsettled(s)) s.gapWithheld = false;
}
/** An event of a missed stretch that a later replay brought at a seq this page had already passed: placed where the stretch happened.
 *  Only a filtered response's retry changes the text there: that response (the one that had just ended) goes. */
function lateEvent(s: AskState, env: Envelope): void {
  const ev = env.event, d: Rec = isObj(ev.data) ? ev.data : {};
  if (env.turn_id !== s.turnId || d.helper_id) return;
  const r = s.missed.find((x) => !x.old && x.from <= env.seq && env.seq <= (x.to ?? s.seq));
  if (!r) return;
  const filtered = ev.type === 'event.retry' && d.reason === FILTERED_RETRY && typeof d.attempt === 'number' && Number.isSafeInteger(d.attempt) && d.attempt > 0;
  // An event that accepts the text before it (an output-limit continuation, the agent's continuation notice, a tool call or its own
  // result, a follow-up's commitment to this turn) came after all the text this page held before the stretch: that text stands. The
  // floor rises to where the stretch began (the text after it may be another response's), never further.
  const accepting = (ev.type === 'event.retry' && (d.reason === OUTPUT_CONTINUE || d.reason === TURN_CONTINUE)) || ev.type === 'event.tool_call' ||
    ev.type === 'event.tool_result' || (ev.type === 'event.command_committed' && d.how === 'next_step' && d.turn_id === s.turnId);
  if (accepting) accept(s, r.at);
  // A late refusal error is not placed: no text goes on its account, and the turn's text is unsure from that stretch on for good, so a
  // cancelled end never counts the turn checked (what the refusal took back stays withheld, unchecked).
  if (ev.type === 'event.error' && REJECTED_CODES.has(str(d.code))) {
    if (!s.unsureHard || after(r.at, s.unsureHard)) s.unsureHard = r.at;
    if (!s.unsureTo || after(s.unsureHard, s.unsureTo)) s.unsureTo = s.unsureHard;
  }
  // (only a retry with no boundary before it in the stretch names the response before it; after one, or after words of a response that
  // had already ended, a whole response may have been among what was missed, and the retry is that one's; words that go on a response
  // still being written when the stretch began are that response's. Only events that can stand between two responses count: a flush,
  // an error, a notice or a stop's commitment never does.)
  const continues = ev.type === 'event.stream_chunk' && r.streaming && !r.seen;
  const between = accepting || ev.type === 'event.stream_chunk' || ev.type === 'event.account_rotated' || (ev.type === 'event.retry' && !(d.attempt === 0 && d.max_retries === 0));
  if (!filtered || r.seen || !r.resp) { if (!r.seen && !continues && between) s.missed = s.missed.map((x) => (x === r ? { ...x, seen: true as const } : x)); return; }
  const { resp, at } = r;
  s.missed = s.missed.map((x) => (x === r ? { ...x, resp: null, seen: true as const } : x));
  removeRange(s, resp, at);
  releaseSettled(s);
}
/** This page lost events here: the turn's text so far is unsure from now on (AskState.unsureTo). */
function lostTrack(s: AskState): void {
  s.gap = true;
  s.more = true;
  s.unsureTo = posNow(s);
  // (lost before any event of this history was seen: another history's text, which no replay of this one covers)
  if (s.seq === 0) s.unsureHard = s.unsureTo;
}
/** unsureTo after a replay covered some losses: the latest loss left uncovered (a missed stretch, or the floor no replay covers). */
function resettleUnsure(s: AskState): void {
  let p = s.unsureHard;
  for (const r of s.missed) if (!r.covered && (!p || after(r.at, p))) p = r.at;
  s.unsureTo = p;
}
/** A failed attempt redone (its retired flush, then a retry or a rotation): the text back to the flush before it goes, exactly the
 *  agent's rule; an attempt that wrote nothing rolls back nothing; accepted text never goes. */
function rollBack(s: AskState): void {
  s.lastDoneEmpty = false;
  // Never below text a replay or a backlog brought: its attempts' flushes are not replayed, so where an attempt began there is unknown
  // (the replayed text stays; a redone attempt's words may show twice, never a good answer lost) — unless the retired flush came
  // replayed with its own text (doneRetired), which names the attempt's start.
  const floor0 = !s.doneRetired && s.replayedTo && after(s.replayedTo, s.prevDoneAt) ? s.replayedTo : s.prevDoneAt;
  // (nor below where this page last lost events: the flush that began the attempt may have been among them)
  const floor1 = s.unsureTo && after(s.unsureTo, floor0) && !after(s.unsureTo, posNow(s)) ? s.unsureTo : floor0;
  // (nor below the last tool call: a model request ends there, so the redone attempt began after it, its flush seen or not)
  const last = s.segs.length - 1;
  const stepAt: TextPos = { seg: last, len: 0, replyLen: s.replyLen - (s.segs[last] ?? '').length, cut: s.cut };
  const floor = s.steps.some((x) => x.seg === last) && after(stepAt, floor1) ? stepAt : floor1;
  const to = atLeastAccepted(s, floor);
  if (said(s, to)) cutTo(s, to);
  s.doneAt = posNow(s);
}
/** Whether `a` lies after `b` in the turn's text. */
const after = (a: TextPos, b: TextPos): boolean => a.seg > b.seg || (a.seg === b.seg && a.len > b.len);
/** Cuts the turn's text back to `p` (segments after it emptied, steps kept), never below the accepted floor; every place after the cut
 *  is moved back to it (rebase). */
function cutTo(s: AskState, p0: TextPos): void {
  const p = atLeastAccepted(s, p0);
  if (p.seg < s.segs.length) s.segs[p.seg] = (s.segs[p.seg] ?? '').slice(0, p.len);
  for (let j = p.seg + 1; j < s.segs.length; j++) s.segs[j] = '';
  s.replyLen = p.replyLen;
  s.cut = p.cut;
  rebase(s, p);
}
/** Text from `p` on is removed: every kept place after `p` points at the text's end (or is gone), so no place refers to removed
 *  text. */
function rebase(s: AskState, p: TextPos): void {
  const end = posNow(s);
  const fix = (x: TextPos): TextPos => (after(x, p) ? end : x);
  if (s.lastResp && after(s.lastResp, p)) s.lastResp = null;
  s.respAt = end;
  s.doneAt = fix(s.doneAt);
  s.prevDoneAt = fix(s.prevDoneAt);
  if (s.replayedTo) s.replayedTo = fix(s.replayedTo);
  if (s.unsureTo) s.unsureTo = fix(s.unsureTo);
  if (s.unsureHard) s.unsureHard = fix(s.unsureHard);
  if (s.replayAt) s.replayAt = fix(s.replayAt);
  s.placed = s.placed.map((r) => ({ from: fix(r.from), to: fix(r.to) })).filter((r) => after(r.to, r.from));
  // (a missed stretch whose response was cut away has nothing left to settle)
  s.missed = s.missed.map((r) => ({ ...r, at: fix(r.at), resp: r.resp && !after(r.resp, p) && after(end, r.resp) ? r.resp : null, ...(r.end ? { end: fix(r.end) } : {}) }));
  if (s.acceptedTo) s.acceptedTo = fix(s.acceptedTo);
  if (s.rejectFrom) s.rejectFrom = fix(s.rejectFrom);
  if (s.cancelFrom) s.cancelFrom = fix(s.cancelFrom);
  s.carried = s.carried.filter((r) => !after(r.from, p) || after(end, r.from)).map((r) => ({ from: fix(r.from), to: fix(r.to) })).filter((r) => after(r.to, r.from));
}

/** A cancelled turn keeps its outcome even when the provider also refused its last response (the agent then sends the refusal's error
 *  frame to take the text back). Its end records where its last unconfirmed response starts (cancelFrom), even before any text came,
 *  so text that arrives later is behind it too. Until this page has seen the turn to its end frame with no gap, it cannot rule a
 *  refusal out: that response is withheld, unchecked (rejectPending here; a blind stretch the page knows of is read in conv.ts). */
function uncheckedOnCancel(s: AskState, endFrame: boolean): void {
  if (s.error && REJECTED_CODES.has(s.error.code)) return;
  if (!s.cancelFrom) s.cancelFrom = withholdFrom(s);
  // The end frame seen with no gap left open (every loss came back in a replay): every event of the turn reached this page, so a
  // refusal would have come with its error frame.
  if (endFrame && !s.unsureTo && !s.missed.length) {
    if (s.rejectPending && s.rejectWhy === 'unchecked') { s.rejectPending = false; s.rejectFrom = null; }
    s.cancelChecked = true;
    return;
  }
  if (s.cancelChecked || (s.rejectPending && s.rejectWhy === 'rejected')) return;
  s.rejectPending = true; s.rejectWhy = 'unchecked'; s.rejectFrom = s.cancelFrom;
}

/** The answer from the next text on is a corrected one (AskState.fixes). */
export function markFix(s: AskState, by: 'review' | 'other', round?: number): void {
  if (s.segs[s.segs.length - 1] !== '') s.segs.push('');
  const seg = s.segs.length - 1;
  // One per segment, except a review's rounds: two corrections with no text between them share a segment, and each round is kept.
  if (!s.fixes.some((f) => f.seg === seg && f.round === round)) s.fixes = [...s.fixes, { seg, by, ...(round !== undefined ? { round } : {}) }];
}

function copy(s: AskState): AskState {
  return { ...s, retired: s.retired.slice(), closed: s.closed.slice(), segs: s.segs.slice(), steps: s.steps.slice(), edits: s.edits.slice(), editsSeen: new Set(s.editsSeen), editsFailed: new Set(s.editsFailed), buffer: s.buffer.slice(), responses: s.responses.slice() };
}

/** The text ends in a blank line: its trailing whitespace holds two line breaks or more. One pass back over that whitespace (a
 *  regular expression searching for the two breaks backtracks over every pair of them, which a long run turns into a hang). */
function endsInBlankLine(x: string): boolean {
  let breaks = 0;
  for (let i = x.length - 1; i >= 0; i--) {
    const c = x[i] as string;
    if (c === '\n') { if (++breaks === 2) return true; } else if (!/\s/.test(c)) return false;
  }
  return false;
}
function appendText(s: AskState, text: unknown): void {
  if (typeof text !== 'string' || !text) return;
  let t = text;
  const room = MAX_REPLY - s.replyLen;
  // The agent's closing failure line is whole or not at all: one the cap would clip is not written (its prefix would read as text).
  if (FAILURE_MARKER.test(t) && t.length > room) { s.cut = true; return; }
  if (room <= 0) { s.cut = true; return; }
  if (s.gapNext) {
    // The text before the gate and the text after it are two paragraphs, as the agent wrote them around the wait.
    s.gapNext = false;
    const cur = s.segs[s.segs.length - 1] as string;
    if (cur && !endsInBlankLine(cur) && !/^\s*\n/.test(t)) t = '\n\n' + t;
  }
  if (t.length > room) { t = t.slice(0, room); s.cut = true; }
  s.segs[s.segs.length - 1] += t;
  s.replyLen += t.length;
}

const whole = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
/** The four counts of one event.stream_done (the daemon's cache_creation_tokens is the usage rows' cache_write_tokens), or null
 *  when any is missing or not a whole non-negative number. */
function responseCounts(d: Rec): ResponseCounts | null {
  const { input_tokens: input, output_tokens: output, cache_read_tokens: cacheRead, cache_creation_tokens: cacheWrite } = d;
  return whole(input) && whole(output) && whole(cacheRead) && whole(cacheWrite) ? { input, output, cacheRead, cacheWrite } : null;
}

/** The provider's payment status survives even when the daemon has no turn code for it. */
function paymentFailure(d: Rec): AskState['creditFailure'] {
  if (d.out_of_turn !== undefined && d.out_of_turn !== false ||
      d.helper_id !== undefined && d.helper_id !== '' || d.diag !== undefined && !isObj(d.diag)) return;
  const status = isObj(d.diag) ? d.diag.http_status : undefined;
  const payment = d.code === 'hoody_budget_exceeded' ? status === undefined || status === 402
    : status === 402 && (d.code === undefined || d.code === '' || d.code === 'unknown' || d.code === 'provider');
  if (payment) return isObj(d.diag) && d.diag.provider === 'hoody-ai' ? 'hoody' : 'provider';
}

/** The text from here on is another writer's: a new segment, unless a replay is being matched inside the text this page holds. */
function newPart(s: AskState, backlog?: boolean): void {
  acceptAt(s, backlog);
  if (!s.replayAt && s.segs[s.segs.length - 1] !== '') s.segs.push('');
  requestBoundary(s);
}
/** An event of a workflow run (run.ts). A replay of one already counted changes nothing. */
function onRun(s: AskState, type: string, d: Rec, backlog?: boolean): void {
  const cur = s.runs.at(-1);
  const put = (run: R.RunView, more?: Partial<RunAt>) => { if (cur) s.runs = [...s.runs.slice(0, -1), { ...cur, ...more, run }]; };
  if (type === 'event.workflow_start') {
    const run = R.runStarted(d);
    if (!run.name || s.runs.some((x) => (run.id ? x.run.id === run.id : x.run.state === 'running'))) return;
    newPart(s, backlog);
    // (told after its turn ended: it does not run any more, how it ended may still come)
    s.runs = [...s.runs, R.runAt(s.terminal || s.done ? { ...run, state: 'ended' } : run, s.segs.length - 1, s.stepsTotal)];
  } else if (type === 'event.workflow_complete') {
    if (cur && !R.otherRun(cur.run, d)) {
      const last = s.segs.length - (s.segs.at(-1) ? 1 : 2);
      s.runs = [...s.runs.slice(0, -1), R.overAt(cur, R.runEnded(cur.run, d), last, s.stepsTotal)];
      return;
    }
    // Its start was missed: only that it ended, and how, is known.
    const run = R.runEnded(null, d);
    if (run.name) s.runs = [...s.runs, R.runAt(run, s.segs.length - 1, s.stepsTotal)];
  } else if (!cur) return;
  else if (type === 'event.workflow_step_start') {
    const run = R.stepStarted(cur.run, d);
    if (run === cur.run) return;
    // (steps side by side share one part: their text comes interleaved)
    if (cur.run.open.length > 0) { put(run, { many: true }); return; }
    newPart(s, backlog);
    put(run, { from: s.segs.length - 1, many: false });
  } else {
    const { run, output } = R.stepEnded(cur.run, d);
    if (run === cur.run) return;
    if (run.open.length) { put(run); return; }
    // Nothing runs now: what comes next is another writer's, whoever wrote last.
    // (a command that printed nothing leaves its empty part to the next writer)
    newPart(s, backlog);
    const from = s.segs.length - 1;
    put(run, { from, many: false, ends: [...cur.ends, { seg: from, step: s.stepsTotal, many: cur.many }], ...(output && cur.from < from ? { out: [...cur.out, [cur.from, from - 1] as const] } : {}) });
  }
}

function onEvent(s: AskState, env: Envelope, now?: number, backlog?: boolean): void {
  if (s.provisional && env.turn_id === s.turnId) delete s.provisional;
  const ev = env.event, d: Rec = isObj(ev.data) ? ev.data : {};
  // (a waiting message that starts the turn is named first)
  if (!(TURNED_AWAY.has(ev.type) || (ev.type === 'event.command_committed' && d.how === 'new_turn')) || d.helper_id || (d.out_of_turn !== undefined && d.out_of_turn !== false)) s.more = true;
  // A new history's backlog replays the turn: from its start (its first seq is 1) it is placed at the start of the text this page
  // holds; an overflowed one, at the first step this page knows. A live event ends the replay.
  if (!backlog) { s.replayAt = null; s.replayAnchor = null; }
  else if (s.replayAnchor === 'start') {
    s.replayAnchor = 'tool';
    // (its first response starts there too)
    if (env.seq === 1 && said(s, ORIGIN)) { s.replayAt = ORIGIN; requestBoundary(s); }
  }
  switch (ev.type) {
    case 'event.stream_chunk':
      if (d.helper_id) return;
      s.compacting = false;
      if (backlog && placeReplayed(s, d.text)) { s.replayedTo = here(s); return; }
      // (a backlog that wrote at the text's end cannot be placed in the text after that: it would be there twice)
      if (backlog) s.replayAnchor = null;
      appendText(s, d.text);
      if (backlog) { settleCarried(s); s.replayedTo = posNow(s); }
      return;
    case 'event.retry': {
      // A real retry (never a notice on the retry channel, attempt 0 of 0; never a helper's): right after a failed attempt's empty
      // flush it redoes that attempt, whose text goes (the agent's rule); the one retry of a filtered response (its exact reason)
      // drops that response's text after its real flush. Earlier text stays.
      const notice = d.attempt === 0 && d.max_retries === 0;
      const attempt = typeof d.attempt === 'number' && Number.isSafeInteger(d.attempt) && d.attempt > 0;
      if (d.helper_id) return;
      // The agent continuing the turn on its own (its notice: a Stop hook, a nudge): the answer before it stands, as before an
      // output-limit continuation, and the next request starts here.
      if (notice && d.reason === TURN_CONTINUE) { s.lastDoneEmpty = false; acceptAt(s, backlog); requestBoundary(s); return; }
      if (notice) return;
      // Rejection evidence first: the filtered response's text goes, whatever its flush reported.
      // (only that response: the turn goes on, and a copy a reattach kept is another response, settled by its own replay; but the old
      // history's copy of this very response, word for word, which no replay of this history settles, goes with it)
      if (attempt && d.reason === FILTERED_RETRY) {
        s.lastDoneEmpty = false;
        // (a replay placed in the text: that response is from where it started to the replay's place, the text after it stays)
        if (s.replayAt) { if (after(s.replayAt, s.respAt)) removeRange(s, s.respAt, s.replayAt); }
        else {
          // (a response a missed stretch left unsettled may be the one this retry names: if a replay shows the stretch held nothing of
          // its own, it is, and goes then; only the last such stretch, and only if that response was still being written when it began
          // or no text came after it: words after a stretch that began after a flush are another response, the one this retry names)
          let last: Missed | undefined;
          for (const r of s.missed) if (r.resp && !r.end && !r.old) last = r;
          const named = last && (last.streaming || !textSince(s, last.at)) ? last : undefined;
          const p0 = rejectedFrom(s), gone = p0 ? textSince(s, p0) : '';
          dropRejected(s, false);
          dropOldCopy(s, gone);
          // (by its first seq: dropping the response remaps the stretches into new objects)
          if (named) s.missed = s.missed.map((r) => (!r.old && r.from === named.from ? { ...r, filteredAfter: true as const } : r));
        }
      }
      // The agent's output-limit continuation asks for the rest of an answer it keeps: nothing is redone, whatever its flush reported,
      // and that answer is accepted (a refusal of the continuation never cuts below it).
      else if (d.reason === OUTPUT_CONTINUE) { s.lastDoneEmpty = false; acceptAt(s, backlog); }
      else if (s.lastDoneEmpty) rollBack(s);
      requestBoundary(s);
      return;
    }
    case 'event.command_committed':
      // The agent takes a follow-up into this turn at a request boundary: the response before it was answered, never refused, so the
      // text before it stands. Only a follow-up's commitment that names this turn in its own payload says so: a stop's commitment
      // (its envelope may carry the running turn's id) comes while the provider may still be writing a verdict.
      if (!d.helper_id && d.how === 'next_step' && d.turn_id === s.turnId) { acceptAt(s, backlog); requestBoundary(s); }
      return;
    case 'event.account_rotated':
      // A retry on another account after its own empty flush: that attempt is redone.
      if (!d.helper_id && s.lastDoneEmpty) rollBack(s);
      if (!d.helper_id) requestBoundary(s);
      return;
    case 'event.thinking_chunk':
      if (!d.helper_id) s.compacting = false;
      return;
    case 'event.compaction_started':
      if (!d.helper_id) s.compacting = true;
      return;
    case 'event.compacted':
      s.compacting = false;
      return;
    case 'event.replay_gap':
      // Output is missing right here (the agent's own word): what came before is unsure, and no replay covers it.
      s.hole = true;
      s.unsureHard = s.unsureTo = posNow(s);
      return;
    case 'event.tool_call': {
      if (d.helper_id) return;
      s.compacting = false;
      // (replayed by a new history, a step this page already has: the replay is placed after it, the step is not written twice)
      if (backlog && anchorReplay(s, str(d.tool_id))) { acceptAt(s, true); requestBoundary(s); return; }
      // A tool call closes the response before it: only the text after the last one is final. The request that called a tool was
      // answered, never refused: its text is accepted.
      acceptAt(s, backlog);
      if (s.segs[s.segs.length - 1] !== '') s.segs.push('');
      // (the next response starts after it: a new model request, as after a retry)
      requestBoundary(s);
      s.gapNext = false;
      const st: Step = { id: str(d.tool_id), name: str(d.name), summary: str(d.summary) || logsAsked(str(d.name), d.arguments), ok: null, n: s.stepsTotal, seg: s.segs.length - 1, ...R.savesFlow(str(d.name), d.arguments), ...callFacts(str(d.name), d.arguments, d.reason), ...notesOf(str(d.name), d.arguments, str(d.summary)) };
      if (safeInt(now)) st.at = now;
      s.stepsTotal++;
      s.steps.push(st);
      if (s.steps.length > MAX_STEPS) s.steps.shift();
      const e = editOf(st.id, st.name, d.arguments);
      if (e) addEdit(s, e);
      return;
    }
    case 'event.tool_result':
      // A result of the session's own bounds the response before it, as the agent's own collector reads it (a delegated agent reports
      // a file edit by its result alone, with no call): the request before it was answered, never refused; the next one starts here.
      // (replayed by a new history: a step this page knows places the replay after it)
      if (!d.helper_id && backlog) anchorReplay(s, str(d.tool_id), false);
      if (!d.helper_id) { acceptAt(s, backlog); requestBoundary(s); }
      if (!d.helper_id) settleEdit(s, str(d.tool_id), resultOf(d));
      for (let i = s.steps.length - 1; i >= 0; i--) {
        const st = s.steps[i] as Step;
        if (st.id && st.id === d.tool_id) { s.steps[i] = { ...st, ...endOfStep(st, d) }; if (safeInt(now) && st.at !== undefined) (s.steps[i] as Step).end = now; break; }
      }
      return;
    case 'event.confirm_request':
    case 'event.user_question': {
      const kind = ev.type === 'event.confirm_request' ? 'confirm' : 'question';
      const ng = gateOf(env.gate, kind, d);
      // An opening event is evidence like any other: a gate that was resolved, or refused as gone (a 409), is
      // closed and does not open again.
      if (!ng.invalid && ng.dnum !== null && isClosed(s, kind, ng.dnum, null)) return;
      // The same gate (id and generation) that the card already holds, seen again by its opening event (a
      // snapshot showed it first), is not a new gate: an answer in flight or of unknown outcome stays pending.
      const same = !ng.invalid && !!s.gate && !s.gate.invalid && s.gate.kind === kind && s.gate.id === ng.id && s.gate.generation === ng.generation;
      // A snapshot showed the gate the card holds as pending at its watermark: another gate that opened at or
      // before that watermark is over (the agent holds one at a time), so its opening event, seen late in a
      // replay, does not replace it.
      if (!same && s.gate && s.gateSrc === 'state' && s.gateAt !== null && env.seq <= s.gateAt) return;
      s.gate = ng;
      s.gateSrc = 'event'; s.gateAt = env.seq; // opened by the event at this seq
      if (!same) { s.decision = null; s.onceOnly = false; }
      if (s.gate.invalid) s.resync = true;
      return;
    }
    case 'event.gate_resolved': {
      const g = s.gate;
      const num = d.kind === 'confirm' ? d.gate_id : d.question_id;
      markClosed(s, str(d.kind), num, env.seq); // even when the card never saw it open
      if (!d.helper_id && s.segs[s.segs.length - 1] !== '') s.gapNext = true;
      if (g && !g.invalid && g.kind === d.kind && g.dnum !== null && g.dnum === num) {
        s.resolved = { outcome: str(d.outcome), mine: !!(s.decision && d.request_id && d.request_id === s.decision.requestId) };
        if (d.session_scope_applied === false) s.onceOnly = true;
        s.gate = null;
        s.decision = null;
      }
      return;
    }
    case 'event.error':
      s.compacting = false;
      const own = env.turn_id === s.turnId && (d.out_of_turn === undefined || d.out_of_turn === false);
      const refusal = own && !d.helper_id && isObj(d.diag) ? providers.grokCode(d.diag.provider, d.reason) : null;
      if (own && !d.helper_id) { if (refusal) { s.refusal = refusal; delete s.creditFailure; } else delete s.refusal; }
      const credit = own && !refusal ? paymentFailure(d) : undefined;
      if (credit) s.creditFailure = credit;
      // The frame's own code: what xAI refused stands in s.refusal, which a later error takes away.
      s.error = { code: str(d.code), retryAt: RFC3339.test(str(d.retry_at)) ? (d.retry_at as string) : null, ...(own && !d.helper_id ? ownWords(d) : {}) };
      // The provider filtered or refused the response and the turn ends on it: that response's text is its verdict, never an answer.
      // (the rejection is placed: nothing is left unchecked either)
      // Text this page could not follow (dropRejected keeps it) stays withheld, unchecked.
      if (!d.helper_id && REJECTED_CODES.has(str(d.code))) {
        const kept = dropRejected(s);
        s.rejectPending = !!kept; s.rejectFrom = kept; s.rejectWhy = kept ? 'unchecked' : 'rejected'; s.cancelFrom = null; s.cancelChecked = true;
      }
      return;
    case 'event.stream_done':
      if (d.background !== true && !d.helper_id && typeof d.cost_usd === 'number' && isFinite(d.cost_usd) && d.cost_usd >= 0) s.cost = (s.cost || 0) + d.cost_usd;
      if (d.background !== true && !d.helper_id) s.streamDone++;
      // A response of the session's own ended: the next one's text starts here.
      if (d.background !== true && !d.helper_id && d.usage_only !== true) {
        // A response's text ends here; consecutive flushes with no text between them (a delegated agent's per-request usage, sent
        // together) end nothing more, so the boundaries stay where the last text-bearing response put them.
        if (said(s, s.respAt)) { s.lastResp = s.respAt; s.respAt = posNow(s); s.bareFlushes = 0; } else if (s.lastResp) s.bareFlushes++;
        s.prevDoneAt = s.doneAt; s.doneAt = posNow(s);
        s.lastDoneEmpty = d.retired === true || (!(typeof d.input_tokens === 'number' && d.input_tokens > 0) && !(typeof d.output_tokens === 'number' && d.output_tokens > 0));
        // The attempt's start is known only when its retired flush came replayed with its own text (a backlog keeps the flushes); a
        // retired flush seen live after a journal replay (which keeps none) leaves where its attempt began unknown: the floor stays.
        s.doneRetired = d.retired === true && backlog === true;
      }
      // usage_only is a turn total beyond the requests (a delegated agent's foreground subagents and auxiliary calls): no model request of the session's own.
      if (d.background !== true && !d.helper_id && d.usage_only !== true) {
        const c = responseCounts(d);
        if (c) s.responses.push(c); else s.responsesSkipped++;
      }
      return;
    case 'event.workflow_start':
    case 'event.workflow_step_start':
    case 'event.workflow_step_done':
    case 'event.workflow_complete':
      if (!d.helper_id) onRun(s, ev.type, d, backlog);
      return;
    case 'event.agent_done':
      // The turn stopped running: its receipt, not this frame, says how it ended.
      s.done = { outcome: str(d.outcome), code: str(d.error_code), ...unsavedOf(d.history_save) };
      s.runs = R.closedBy(s.runs, isObj(d.workflow_note) ? d.workflow_note.note : undefined, { seg: s.segs.length - 1, step: s.stepsTotal });
      s.gate = null;
      s.compacting = false;
      // The turn ended failed on a refused or filtered response and no error frame placed it: the same careful boundary as a receipt
      // that says so (the receipt may be read late, or not at all).
      if (str(d.outcome) === 'failed' && REJECTED_CODES.has(str(d.error_code)) && !(s.error && REJECTED_CODES.has(s.error.code)) && !s.rejectPending) {
        s.rejectPending = true; s.rejectWhy = 'rejected';
        s.rejectFrom = withholdFrom(s);
      }
      if (str(d.outcome) === 'cancelled' || str(d.outcome) === 'interrupted') uncheckedOnCancel(s, true);
      // (a turn completed, its end frame in stream order: all of its text stands)
      if (str(d.outcome) === 'completed') accept(s);
      withholdUnsettled(s);
      return;
    case 'event.turn_discarded':
      s.discarded = true;
      return;
    case 'event.clear':
      s.cleared = true;
      return;
    case 'event.auto_review': {
      const r = agent.parseAutoReview(d);
      // A correction round begins (its findings went to the agent): the answer from here on is the corrected one, so whatever was
      // written before is an earlier answer. A tool call may already have opened the new segment; a text-only correction has not.
      // The boundary is the round's own, kept apart from the review's state: a correcting step that comes after a report read back
      // (the report stands) still marks where its answer starts. Once per round.
      // The answer under review was answered, never refused: it stands (with the steps) and the corrected one starts a response of its
      // own, so a refused correction takes back only what came after it.
      if (r && !r.requested && r.turnId === s.turnId && r.state === 'correcting' && !s.fixes.some((f) => f.by === 'review' && f.round === r.round)) {
        acceptAt(s, backlog);
        markFix(s, 'review', r.round);
        requestBoundary(s);
      }
      // Only this turn's own review: an unreadable frame, a requested review or another turn's changes nothing here.
      if (!r || r.requested || r.turnId !== s.turnId || !agent.reviewSupersedes(s.review, r)) return;
      if (s.review?.turnId !== r.turnId) s.reviewSince = null;
      // Dated only from its first step seen live: a later step or round seen first, or a replayed one, dates nothing.
      if (r.state === 'reviewing' && r.round <= 1 && s.reviewSince === null && !s.review && !backlog && safeInt(now)) s.reviewSince = now;
      if (s.reviewSeg === null) s.reviewSeg = s.segs.length - 1;
      s.review = r;
      return;
    }
  }
}

// The session was attached again: a different history whose seq restarts at 1, and whose gates have new ids
// (the agent refuses an old one). Nothing of the old incarnation is actionable any more.
function newIncarnation(s: AskState, inc: string): void {
  // A running turn's text so far (or an ended one whose rejection is still unplaced): the new incarnation replays the turn after it, so
  // its last unconfirmed response is kept in mind, added to any copy an earlier reattach kept (dropped too if that response is
  // rejected, covered by a withhold; accepted text is never part of it).
  if (s.turnId && (!s.terminal || s.rejectPending)) {
    const p0 = s.rejectPending && s.rejectFrom ? s.rejectFrom : rejectedFrom(s);
    const p = p0 ? atLeastAccepted(s, p0) : null;
    const end = posNow(s);
    // (a copy that starts where a kept one starts extends it to the text's end: the response went on before this reattach)
    if (p && after(end, p)) {
      const same = s.carried.find((r) => r.from.seg === p.seg && r.from.len === p.len);
      s.carried = same ? s.carried.map((r) => (r === same && after(end, r.to) ? { from: r.from, to: end } : r)) : [...s.carried, { from: p, to: end }];
    }
  }
  // A flush of the history left behind redoes nothing in the new one (its journal already left redone text out), and the new history's
  // responses start after the text so far (its last unconfirmed response is the copy kept above).
  s.lastDoneEmpty = false;
  if (s.turnId) { s.respAt = posNow(s); s.lastResp = null; }
  // (its backlog replays this turn at the text's end, as any: placing it in the text this page holds, chunk by chunk, could change what
  // an answer says (a chunk's words found earlier in other words), which is worse than words drawn twice; the replay cursor stays off)
  s.replayAt = null; s.placed = [];
  s.replayAnchor = null;
  // (a loss in the history left behind stays unsure: no replay of the new one covers it)
  if (s.unsureTo) s.unsureHard = s.unsureTo;
  // (the old history's missed stretches: no replay of the new one places their events, so one whose response it may still take back
  // stays unsettled for good: that answer is never finished, and a refusal withholds it)
  s.missed = s.missed.filter((r) => r.resp && !r.covered).map((r) => ({ ...r, old: true as const }));
  if (s.inc && !s.retired.includes(s.inc)) { s.retired.push(s.inc); if (s.retired.length > 32) s.retired.shift(); }
  s.epoch++;
  s.inc = inc; s.seq = 0; s.closed = [];
  s.gate = null; s.gateSrc = null; s.gateAt = null;
  s.decision = null; s.onceOnly = false;
  s.buffer = [];
  s.compacting = false;
  // The counts belong to the history left behind: the new one reports its own responses, and its own tool calls (edits.ts).
  s.responses = []; s.responsesSkipped = 0; s.edits = []; s.editsLost = 0; s.editsSeen = new Set(); s.editsFailed = new Set();
}

// closed holds "kind:num" (a 409 refused it: no seq) or "kind:num@seq" (an event at that seq resolved it). A
// snapshot taken at or after that seq is newer than the event and is not contradicted by it.
function markClosed(s: AskState, kind: string, num: unknown, seq?: unknown): void {
  if (num === null || num === undefined) return;
  const k = kind + ':' + String(num) + (safeInt(seq) ? '@' + seq : '');
  if (!s.closed.includes(k)) { s.closed.push(k); if (s.closed.length > 64) s.closed.shift(); }
}
function isClosed(s: AskState, kind: string, num: unknown, wm: number | null | undefined): boolean {
  if (num === null || num === undefined) return false;
  const base = kind + ':' + String(num);
  for (const c of s.closed) {
    if (c === base) return true;
    if (c.indexOf(base + '@') === 0 && (wm === null || wm === undefined || parseInt(c.slice(base.length + 1), 10) > wm)) return true;
  }
  return false;
}
// The first incarnation the card hears of is a change of what it knows as well: a read begun before it may
// belong to any history, so the epoch moves.
function learn(s: AskState, inc: string): void {
  if (!s.inc) { s.inc = inc; s.epoch++; }
}
function isRetired(s: AskState, inc: string): boolean {
  return !!inc && s.retired.includes(inc);
}

function onEnvelope(s: AskState, envIn: unknown, now?: number, backlog?: boolean): void {
  if (!isObj(envIn) || !safeInt(envIn.seq) || envIn.seq < 1) return;
  const ev = envIn.event;
  if (!isObj(ev) || typeof ev.type !== 'string' || ev.type.indexOf('event.') !== 0) return;
  const env = envIn as unknown as Envelope;
  const inc = str(env.incarnation);
  if (inc && !INC.test(inc)) return;
  if (isRetired(s, inc)) return; // a frame of a history that was left behind
  if (inc && s.inc && inc !== s.inc) {
    newIncarnation(s, inc); s.resync = true;
  } else if (inc) {
    learn(s, inc);
  }
  if (env.seq <= s.seq) { if (s.missed.length) lateEvent(s, env); return; }
  // (an open missed stretch ends just before the first seq seen after it)
  if (s.missed.some((r) => r.to === null && !r.old)) {
    const n = s.missed.length;
    s.missed = s.missed.map((r) => (r.to === null && !r.old ? { ...r, to: env.seq - 1 } : r)).filter((r) => r.old || r.to === null || r.to >= r.from);
    // (a stretch that turned out empty lost nothing)
    if (s.missed.length !== n) resettleUnsure(s);
  }
  s.seq = env.seq;
  if (!s.turnId) {
    if (s.buffer.length >= MAX_BUFFER) { s.resync = true; return; }
    // A write's content is never kept (edits.ts): a call held here keeps its length only.
    const d = env.event.data;
    s.buffer.push(env.event.type === 'event.tool_call' && isObj(d) && isObj(d.arguments) ? { ...env, event: { ...env.event, data: { ...d, arguments: withoutContent(d.arguments) } } } : env);
    return;
  }
  if (env.turn_id !== s.turnId && !(s.loose && env.turn_id === undefined)) return;
  onEvent(s, env, now, backlog);
}

// Applies buffered frames for the now-known turn. Their seq was already accepted.
function flush(s: AskState): void {
  const b = s.buffer;
  s.buffer = [];
  for (const e of b) if (e.turn_id === s.turnId || (s.loose && e.turn_id === undefined)) onEvent(s, e);
}

// Codes of a refused decision that say the gate it named is not the one parked: ended, answered, cancelled or
// changed.
const GATE_GONE: Readonly<Record<string, 1>> = { stale_gate: 1, no_pending_gate: 1, gate_already_resolved: 1, gate_already_answered: 1, gate_cancelled: 1 };
export const GATE_GONE_CODES: readonly string[] = Object.keys(GATE_GONE);
// A decision answered 404 proves nothing: a session the gateway reaped (/confirm and /answer serve a live session only, and the
// not-live answer becomes 404 not_found) and a session hidden from this caller answer the same. The page reads the session back
// instead of calling it refused; the journal's reply rule says the same (journal/proof.ts).
export function decisionProvesNothing(status: unknown): boolean { return status === 404; }
const TERMINAL_STATES: Readonly<Record<string, 1>> = { completed: 1, failed: 1, cancelled: 1, interrupted: 1 };
/** Recognizes a final state reported by the agent. */
export function isTerminalState(v: unknown): v is Terminal['state'] {
  return typeof v === 'string' && own(TERMINAL_STATES, v);
}

// Does the replay hold an event AFTER the snapshot (seq above its watermark; any seq when there is none) that
// ends the gate (kind, dnum)? gate_resolved for it, the turn's agent_done, or another gate opened after the
// snapshot (the gate was replaced).
function replayEnds(s: AskState, body: unknown, kind: string, dnum: number, wm: number | null): boolean {
  const evs = isObj(body) && Array.isArray(body.events) ? (body.events as unknown[]) : [];
  const binc = isObj(body) ? str(body.incarnation) : '';
  for (const env of evs) {
    const ev = isObj(env) ? env.event : undefined;
    if (!isObj(env) || !safeInt(env.seq) || !isObj(ev) || typeof ev.type !== 'string') continue;
    if (wm !== null && env.seq <= wm) continue;
    const einc = str(env.incarnation) || binc;
    if (s.inc && einc && einc !== s.inc) continue;
    if (s.turnId && env.turn_id !== s.turnId && !(s.loose && env.turn_id === undefined)) continue;
    const d: Rec = isObj(ev.data) ? ev.data : {};
    if (ev.type === 'event.agent_done') return true;
    if (ev.type === 'event.gate_resolved' && d.kind === kind && (kind === 'confirm' ? d.gate_id : d.question_id) === dnum) return true;
    if ((ev.type === 'event.confirm_request' || ev.type === 'event.user_question') && wm !== null) {
      const k2 = ev.type === 'event.confirm_request' ? 'confirm' : 'question';
      const n2 = k2 === 'confirm' ? d.gate_id : d.question_id;
      if (k2 !== kind || n2 !== dnum) return true;
    }
  }
  return false;
}

export type Action =
  /** An SSE frame: name is the event line, data the parsed JSON. */
  | { type: 'frame'; name: string; data: unknown; now?: number;
      /** The frame came in the stream's backlog (before its replay boundary): it happened before now, so `now` dates nothing. */
      backlog?: true }
  /** The accepted turn's id. */
  | { type: 'turn'; turnId: unknown }
  /** GET /replay; turnSince is /state's turn_since. */
  | { type: 'replay'; body: unknown; turnSince?: number }
  /** GET /state, ordered against the events by its {incarnation, seq} watermark; replay is the GET /replay body
   *  read beside it (events after the snapshot can end its gate). */
  | { type: 'state'; body: unknown; replay?: unknown }
  /** A durable turn receipt. */
  | { type: 'receipt'; body: unknown }
  /** A decision for the shown gate went out; requestId is also the local decision id. */
  | { type: 'decide'; requestId: unknown }
  /** The answer to that decision (status 200 or an error status with body). It applies only while the same
   *  decision is in flight on the same gate and generation. */
  | { type: 'decided'; requestId: string; gateId: string; generation: number; status: number | undefined; body: unknown }
  /** The reads of a recovery, applied together or not at all, stamped with the epoch and gate revision. */
  | { type: 'reply'; epoch: number; rev: number; receipt?: unknown; replay?: unknown; state?: unknown; turnSince?: number }
  /** Stop was sent. */
  | { type: 'stop' }
  /** The agent refused that Stop definitely: the turn it named is still running. A refusal of an earlier turn's Stop (it came
   *  after that turn ended and another began) names another turn and changes nothing. */
  | { type: 'stopRefused'; turnId: string | null }
  | { type: 'stopUnsure'; turnId: string }
  /** A follow-up reached the running turn: the text after it starts a new segment. */
  | { type: 'split' }
  /** The session's reports read back the report of this turn's own review (its end frame was not seen). */
  | { type: 'reviewReport'; report: agent.ReviewReport }
  /** Reads were applied; the stream can reopen. */
  | { type: 'resynced' };

/** Whether a /state body is a snapshot the reducer's `state` step can evaluate whole: an incarnation that names one and a safe-integer
 *  seq (its watermark), and a pending gate that is either named by neither field or built by the step (an object `pending_gate` of a
 *  known type under a `pending_gate_ref` that gives a valid id and generation). Anything else (null, empty, no watermark, a ref without
 *  its gate, a negative seq, a bad incarnation) is ignored by the step, or half applied: it proves nothing about a gate, so a caller
 *  that erases stored evidence on a snapshot (the GitHub run's stored decision) asks this first. It reads the same fields the step reads. */
export function stateUsable(body: unknown): boolean {
  if (!isObj(body)) return false;
  const inc = str(body.incarnation);
  if (!inc || !INC.test(inc) || !safeInt(body.seq)) return false;
  const ref = body.pending_gate_ref, pg = body.pending_gate;
  if (ref === undefined || ref === null) return true;
  if (!isObj(pg)) return false;
  const kind = pg.type === 'question' ? 'question' : pg.type === 'confirm' ? 'confirm' : null;
  return kind !== null && !gateOf(ref, kind, pg).invalid;
}

function gateSig(s: AskState): string {
  const g = s.gate;
  return (g ? [g.kind, g.id, g.generation, g.invalid ? 1 : 0, g.dnum].join(':') : '-') + '|' + (s.decision ? s.decision.requestId : '-') + '|' + (s.done ? 'd' : '') + (s.terminal ? 't' : '');
}
/** The one place the card reconciles anything: (state, frame | reply | answer | ...) → state. */
export function reduce(st: AskState, a: Action | null | undefined): AskState {
  const s = copy(st);
  step(s, a);
  if (gateSig(st) !== gateSig(s) || st.resolved !== s.resolved) s.gateRev = st.gateRev + 1;
  return s;
}
function step(s: AskState, a: Action | null | undefined): AskState {
  if (!isObj(a)) return s;
  switch (a.type) {
    case 'frame': {
      const d = a.data;
      if (a.name === 'replay_boundary') {
        const inc = isObj(d) ? str(d.incarnation) : '';
        if (isRetired(s, inc)) return s;
        if (inc && INC.test(inc) && s.inc && inc !== s.inc) { newIncarnation(s, inc); s.resync = true; } else if (inc && INC.test(inc)) learn(s, inc);
        // (the backlog is over: what comes next is live, at the text's end)
        s.replayAt = null; s.replayAnchor = null;
        return s;
      }
      if (a.name === 'lagged') { s.resync = true; if (isObj(d) && d.code === 'replay_gap') { lostTrack(s); missFrom(s, null); } return s; }
      if (a.name === 'end') { s.ended = true; return s; }
      // A taxonomy frame: the SSE name is the type without its prefix.
      if (!isObj(d) || !isObj(d.event) || typeof d.event.type !== 'string' || 'event.' + a.name !== d.event.type) return s;
      onEnvelope(s, d, a.now, a.backlog === true);
      return s;
    }
    case 'turn':
      if (!seg(a.turnId) || (s.turnId && s.turnId !== a.turnId)) return s;
      if (!s.turnId) { s.turnId = a.turnId; flush(s); }
      return s;
    case 'replay': {
      const b = a.body;
      if (!isObj(b)) return s;
      const rinc = str(b.incarnation);
      if (isRetired(s, rinc)) return s; // the replay of a history that was left behind
      const sameInc = !!rinc && INC.test(rinc) && (!s.inc || rinc === s.inc);
      if (rinc && INC.test(rinc) && s.inc && rinc !== s.inc) { newIncarnation(s, rinc); lostTrack(s); } else if (rinc && INC.test(rinc)) learn(s, rinc);
      const min = safeInt(b.min_seq) ? b.min_seq : 0;
      const evs = Array.isArray(b.events) ? (b.events as unknown[]) : [];
      // The seqs the replay answers for: from its min_seq through its max_seq (or its last event's, when it names none). A stretch is
      // covered only if all of it lies inside (a replay read before later frames came covers nothing it did not reach); an open
      // stretch, only once its end is known.
      let max = safeInt(b.max_seq) ? b.max_seq : min - 1;
      if (!safeInt(b.max_seq)) for (const e of evs) if (isObj(e) && safeInt(e.seq) && e.seq > max) max = e.seq;
      const inside = (r: Missed) => !r.old && r.to !== null && r.from >= min && r.to <= max;
      // (an open stretch ends just before the first seq this replay brings past the newest seen: known now, before its events apply)
      let next = 0;
      for (const e of evs) if (isObj(e) && safeInt(e.seq) && e.seq > s.seq && (!next || e.seq < next)) next = e.seq;
      if (sameInc && next) {
        const n0 = s.missed.length;
        s.missed = s.missed.map((r) => (r.to === null && !r.old && r.from >= min ? { ...r, to: next - 1 } : r)).filter((r) => r.to === null || r.to >= r.from);
        // (a stretch that turned out empty lost nothing)
        if (s.missed.length !== n0) resettleUnsure(s);
      }
      // (a stretch this replay holds only the end of: what came before its first event is still unknown, so none of its events can
      // name the response before the stretch, or say what it held; they are left to a replay that holds all of it)
      const partial = sameInc ? s.missed.filter((r) => !r.old && r.from < min && (r.to === null || r.to >= min)) : [];
      const inPartial = (q: unknown) => safeInt(q) && q <= s.seq && partial.some((r) => r.from <= q && q <= (r.to ?? s.seq));
      // (covered: settled from now on, kept only to place its events, and nothing before it is unsure any more on its account)
      const cover = () => {
        if (!sameInc || min < 1 || !s.missed.some((r) => !r.covered && inside(r))) return;
        s.missed = s.missed.map((r) => (!r.covered && inside(r) ? { ...r, covered: true as const } : r));
        resettleUnsure(s);
      };
      cover();
      if (safeInt(a.turnSince) ? min > a.turnSince + 1 : min > s.seq + 1) { lostTrack(s); if (sameInc) missFrom(s, min - 1); }
      // Commands starting a new turn tag the commitment, then may leave
      // individual chunks untagged. Only that segment can be attributed.
      let command = false;
      for (const e of evs) {
        if (!isObj(e) || !isObj(e.event)) continue;
        const data = e.event.data;
        if (e.event.type === 'event.command_committed' && isObj(data) && data.how === 'new_turn') {
          command = !!s.turnId && data.turn_id === s.turnId;
        }
        if (e.turn_id && e.turn_id !== s.turnId) command = false;
        if (inPartial(e.seq)) continue;
        // (replayed: no flush comes with it, like a backlog)
        onEnvelope(s, command && !e.turn_id ? { ...e, turn_id: s.turnId } : e, undefined, true);
        if (e.event.type === 'event.agent_done') command = false;
      }
      // (its events placed, a stretch they closed may lie inside it too; the covered stretches are gone; a replay placed in the text
      // ends with it)
      cover();
      // (a covered stretch that held events of its own (a boundary, another response), with no text after it yet: the response before it
      // is not the last one any more, so a request boundary stands there and a filtered retry next names none of it)
      if (s.missed.some((r) => r.covered && r.seen && !after(posNow(s), r.at))) requestBoundary(s);
      // (a covered stretch that held no event of its own, right before a filtered retry: that retry named its response, which goes)
      for (;;) {
        const r = [...s.missed].reverse().find((x) => x.covered && x.filteredAfter && !x.seen && x.resp && x.end && after(x.end, x.resp));
        if (!r || !r.resp || !r.end) break;
        const { resp, end } = r;
        s.missed = s.missed.map((x) => (x === r ? { ...x, resp: null, filteredAfter: undefined } : x));
        removeRange(s, resp, end);
      }
      s.missed = s.missed.filter((r) => !r.covered);
      releaseSettled(s);
      s.replayAt = null; s.replayAnchor = null;
      return s;
    }
    case 'state': {
      const sb = a.body;
      if (!isObj(sb)) return s;
      // The snapshot's watermark ({incarnation, seq}, taken before the snapshot itself) orders it against the
      // events: it is comparable only within the incarnation the events belong to. Only positive evidence removes
      // a gate; a missing event or a missing watermark never does.
      const sinc = str(sb.incarnation);
      if (isRetired(s, sinc)) { s.stateLeftOut = true; return s; }
      if (sinc && INC.test(sinc) && s.inc && sinc !== s.inc) {
        // A snapshot of another incarnation than the events: beside a replay it is the odd one out (the next read
        // settles it); alone it is the newer history, adopted like a replay of it.
        if (isObj(a.replay) && str(a.replay.incarnation)) { s.stateLeftOut = true; return s; }
        newIncarnation(s, sinc); lostTrack(s);
      }
      if (sinc && INC.test(sinc)) learn(s, sinc);
      const wm = safeInt(sb.seq) && sinc && s.inc && sinc === s.inc ? sb.seq : null;
      if (s.turnId && sb.current_turn_id === s.turnId) delete s.provisional;
      const ref = sb.pending_gate_ref, pg = sb.pending_gate;
      if (ref && isObj(pg)) {
        const kind = pg.type === 'question' ? 'question' : pg.type === 'confirm' ? 'confirm' : null;
        if (!kind) return s;
        const g = gateOf(ref, kind, pg);
        // A gate the snapshot holds stays unless the replay holds an event after the snapshot that resolved,
        // closed or replaced it.
        if (!g.invalid && g.dnum !== null && (isClosed(s, kind, g.dnum, wm) || replayEnds(s, a.replay, kind, g.dnum, wm))) return s;
        // /state's pending_gate.generation is the daemon's lease generation, not the gate's.
        if (!s.gate || s.gate.id !== g.id || s.gate.generation !== g.generation) { s.gate = g; s.gateSrc = 'state'; s.gateAt = wm; s.decision = null; }
        else if (s.gateSrc === 'state' && wm !== null && (s.gateAt === null || wm > s.gateAt)) s.gateAt = wm;
      } else if (!ref && s.gate) {
        // No gate in the snapshot: gone only when the snapshot is provably not older than the gate.
        const gone = s.gateSrc === 'event' ? wm !== null && s.gateAt !== null && wm >= s.gateAt : wm === null || s.gateAt === null || wm >= s.gateAt;
        if (gone) { s.gate = null; s.decision = null; }
      }
      return s;
    }
    case 'receipt': {
      const r = a.body;
      if (!isObj(r) || !s.turnId || r.turn_id !== s.turnId) return s;
      if (r.state === 'running' || r.state === 'dispatched' || isTerminalState(r.state)) delete s.provisional;
      if (isTerminalState(r.state)) {
        const prior = s.terminal;
        if (prior && prior.state !== r.state) return s;
        // A receipt that says the turn failed on a filtered or refused response drops nothing: it cannot tell which response that was
        // (one that succeeded may be the last this page has). Until the error frame places it, the last response is not shown as the
        // answer (rejectPending); a failed turn has no saved copy to read it back from.
        if (!prior && r.state === 'failed' && REJECTED_CODES.has(str(r.error_code)) && !(s.error && REJECTED_CODES.has(s.error.code)) && !s.rejectPending) {
          s.rejectPending = true; s.rejectWhy = 'rejected';
          s.rejectFrom = withholdFrom(s);
        }
        // (an interrupted turn too: a shutdown may have cut the stream with a verdict's error never sent; only the end frame seen with
        // no gap, or a later error frame, settles it)
        if (!prior && (r.state === 'cancelled' || r.state === 'interrupted')) uncheckedOnCancel(s, false);
        // (a completed receipt accepts nothing: it may come before stream frames still on their way, a draft's retirement and its retry
        // among them; the end frame, in stream order, does. A response a missed stretch may yet take back is withheld, unchecked.)
        if (!prior) withholdUnsettled(s);
        s.terminal = {
          // xAI's own reason names the cause better than a general code an earlier frame left.
          state: r.state, code: providers.grokCode(r.error_provider, r.error_reason) ?? (prior?.code || str(r.error_code)),
          retryAt: prior?.retryAt ?? (RFC3339.test(str(r.retry_at)) ? (r.retry_at as string) : null),
          effects: prior?.effects === true || r.effects_may_have_occurred === true,
          ...unstartedOf(r),
          ...unsavedOf(r.history_save),
          ...(r.history_save === 'none' ? { nothingKept: true as const } : {}),
          ...endedOf(r),
        };
        // (an agent that stopped sends no end event: its run does not go on; a later end event still says how it ended)
        s.runs = R.closedBy(s.runs, undefined, { seg: s.segs.length - 1, step: s.stepsTotal });
        s.gate = null;
        s.decision = null;
        s.stopping = false;
      }
      return s;
    }
    case 'decide':
      if (!s.gate || s.gate.invalid || !is(REQ, a.requestId)) return s;
      s.decision = { requestId: a.requestId, gateId: s.gate.id, generation: s.gate.generation };
      return s;
    case 'decided': {
      const dn = s.decision;
      if (!dn || a.requestId !== dn.requestId || a.gateId !== dn.gateId || a.generation !== dn.generation) return s;
      const body: Rec = isObj(a.body) ? a.body : {};
      if (a.status === 200) {
        if (body.session_scope_applied === false) s.onceOnly = true;
        s.resolved = { outcome: 'answered', mine: true };
        if (s.gate) markClosed(s, s.gate.kind, s.gate.dnum);
        s.gate = null;
        s.decision = null;
        return s;
      }
      const e: Rec = isObj(body.error) ? body.error : body;
      const code = str(e.code), det: Rec = isObj(e.details) ? e.details : {};
      if (code === 'gate_decision_pending') return s; // still pending: read back from the session, never resent
      if (code === 'gate_already_resolved' && det.request_id && det.request_id === dn.requestId) {
        s.resolved = { outcome: 'answered', mine: true };
        if (s.gate) markClosed(s, s.gate.kind, s.gate.dnum);
        s.gate = null;
        s.decision = null;
        return s;
      }
      // A definite refusal that names the gate gone or changed is positive evidence: it goes at once. Anything
      // else is read again, never re-decided on the user's behalf.
      if (own(GATE_GONE, code) && typeof a.status === 'number' && a.status >= 400 && a.status < 500) {
        if (s.gate) markClosed(s, s.gate.kind, s.gate.dnum);
        s.gate = null;
      }
      s.decision = null;
      s.resync = true;
      return s;
    }
    case 'reply': {
      // Stamped with the incarnation epoch and the gate revision current at dispatch: if the stream has moved to
      // another incarnation since, the whole reply is dropped (the caller reads again); if only the gate moved,
      // the snapshot is left out and the receipt and the replay, which are ordered by seq, still count.
      s.replyDropped = false; s.stateLeftOut = false;
      if (a.epoch !== s.epoch) { s.replyDropped = true; return s; }
      // (the replay first: its events came before the receipt's end, and a completed end accepts the text as it stands after them)
      if (a.replay) step(s, { type: 'replay', body: a.replay, turnSince: a.turnSince });
      if (a.receipt) step(s, { type: 'receipt', body: a.receipt });
      if (a.state) {
        if (a.rev === s.gateRev) step(s, { type: 'state', body: a.state, replay: a.replay || null });
        else s.stateLeftOut = true;
      }
      // A snapshot taken before the replay's oldest event says nothing about what came in between: it is applied
      // as far as it goes, and read again.
      const as = a.state, ar = a.replay;
      if (isObj(as) && isObj(ar) && str(as.incarnation) && str(as.incarnation) === str(ar.incarnation) && safeInt(as.seq) && safeInt(ar.min_seq) && as.seq + 1 < ar.min_seq) s.stateLeftOut = true;
      return s;
    }
    case 'stop':
      if (s.turnId && !s.terminal && !s.stopUnsure) s.stopping = true;
      return s;
    case 'stopRefused':
      if (s.turnId === a.turnId && !s.terminal) s.stopping = false;
      return s;
    case 'stopUnsure':
      if (s.turnId === a.turnId && !s.terminal && s.stopping) { s.stopping = false; s.stopUnsure = true; }
      return s;
    case 'split':
      if (s.segs[s.segs.length - 1] !== '') s.segs.push('');
      s.gapNext = false;
      return s;
    case 'reviewReport':
      if (a.report.requested || a.report.turnId !== s.turnId || !agent.reviewSupersedes(s.review, a.report)) return s;
      if (s.reviewSeg === null) s.reviewSeg = s.segs.length - 1;
      s.review = a.report;
      return s;
    case 'resynced':
      s.resync = false;
      s.ended = false;
      return s;
  }
  return s;
}

export type Phase = 'working' | 'waiting' | 'stopping' | 'finishing' | Terminal['state'];
// phase(state) → 'finishing' means the turn stopped running and its receipt is being read.
export function phase(s: AskState): Phase {
  if (s.terminal) return s.terminal.state;
  if (s.done || s.discarded) return 'finishing';
  if (s.stopping) return 'stopping';
  if (s.gate) return 'waiting';
  return 'working';
}
/** The final response: the text after the last tool call. */
export function reply(s: AskState): string {
  return s.segs[s.segs.length - 1] ?? '';
}

// The final response of a persisted conversation (GET /sessions/{id}/transcript): the text of the last
// assistant message after its last tool call, or '' when that message ends in a tool call (or there is none).
export function transcriptReply(body: unknown): string {
  const ms = isObj(body) && Array.isArray(body.messages) ? (body.messages as unknown[]) : [];
  for (let i = ms.length - 1; i >= 0; i--) {
    const m = ms[i];
    if (!isObj(m) || m.role !== 'assistant' || !Array.isArray(m.blocks)) continue;
    let out = '';
    for (const b of m.blocks as unknown[]) {
      if (!isObj(b)) continue;
      if (b.kind === 'tool_use') out = '';
      else if (b.kind === 'text' && typeof b.text === 'string') out += b.text;
    }
    return out.length > MAX_REPLY ? out.slice(0, MAX_REPLY) : out;
  }
  return '';
}

// ── result link ────────────────────────────────────────────────────────────
/** The checks of HubEmbedGuard the result link delegates to (bound host, secrets, the exec host template). */
export interface Guard {
  expectedHost: (catalog: unknown, service: string, ids: { project_id: string; id: string; server_name?: string }, index: number, domain: string) => string;
  boundUrl: (url: string, host: string) => boolean;
  secretIn: (url: string) => boolean;
}
// The exec-1 host of the captured computer, through HubEmbedGuard.expectedHost's label checks.
const EXEC_CAT = {
  host: { template: 'https://{projectId}-{computerId}-{segment}.{serverName}.{computersDomain}' },
  services: { exec: { segment: 'exec-{index}', index: { min: 1, max: 1 } } },
};
/** Builds the execution host for the chosen project and computer. */
export function execHost(project: { id: string } | null, container: { id: string; server_name?: string } | null, domain: string, guard: Guard | null): string {
  if (!guard || !project || !container) return '';
  return guard.expectedHost(EXEC_CAT, 'exec', { project_id: project.id, id: container.id, server_name: container.server_name }, 1, domain);
}
// resultLink(text, {host, path}, guard) → the URL, or null. The candidate must be exactly https://<host><path>,
// optionally wrapped in one pair of <> or backticks, and must also pass the guard's bound-host and secret checks.
export function resultLink(text: unknown, expect: { host?: string; path?: string } | null, guard: Guard | null): string | null {
  if (typeof text !== 'string' || !expect || !expect.host || !expect.path || !guard) return null;
  const lines = text.split(/\r\n|\r|\n/);
  let line = '';
  for (let i = lines.length - 1; i >= 0; i--) if (/\S/.test(lines[i] as string)) { line = (lines[i] as string).trim(); break; }
  const m = /^<([^<>]*)>$/.exec(line) || /^`([^`]*)`$/.exec(line);
  const c = m ? (m[1] as string) : line;
  if (c !== 'https://' + expect.host + expect.path) return null;
  if (/[\u0000-\u0020\u007f\\%]/.test(c)) return null;
  if (!guard.boundUrl(c, expect.host) || guard.secretIn(c)) return null;
  let u: URL;
  try { u = new URL(c); } catch { return null; }
  if (u.pathname !== expect.path || u.search || u.hash) return null;
  return c;
}

/** The words the person's own "New conversation" asks first, or null when it goes at once: a running task keeps running; a first message that
 *  may have gone through (its Check lives only in this conversation) goes out of view; one not sent (`unsent`: its text stands nowhere else) is
 *  lost. A running task's words win. */
export function newAsk(running: boolean, unsure: boolean, unsent: boolean): 'ask.newConfirm' | 'ask.newConfirmUnsure' | 'ask.newConfirmUnsent' | null {
  return running ? 'ask.newConfirm' : unsure ? 'ask.newConfirmUnsure' : unsent ? 'ask.newConfirmUnsent' : null;
}
// ── outcome texts ──────────────────────────────────────────────────────────
// Keys into strings.en.json ("ask.*").
const CODE_KEYS: Readonly<Record<string, string>> = {
  no_credentials: 'ask.noModel', session_unconfigured: 'ask.noModel', model_unavailable: 'ask.noModel',
  auth: 'ask.signInEnded',
  // Claude Code there is too old for this chat: the way on stands under the line (pages/ai/parts/PlanEnded.tsx).
  delegated_version_unsupported: 'ask.planOff.claude',
  // Said of any plan's program (Claude's, Google's): the words name none.
  step_limit_unavailable: 'ask.stepLimit',
  rate_limit: 'ask.rateLimited', quota_wait_too_long: 'ask.rateLimited',
  approval_policy_unsatisfiable: 'ask.policyChanged',
  context_overflow: 'ask.tooLong',
  hoody_budget_exceeded: 'ask.creditNeeded',
};
/** Maps a failure code to its translation key. */
export function failureKey(code: unknown): string {
  return typeof code === 'string' && own(CODE_KEYS, code) ? (CODE_KEYS[code] as string) : 'ask.failed';
}

/** The code a failed turn is worded by: xAI's refusal (on the receipt, else on the newest error), a payment failure, else `code`. */
export const failedCode = (s: AskState, code: string): string =>
  (providers.grokReasonOf(code) ? code : s.refusal ?? (s.creditFailure ? 'hoody_budget_exceeded' : code));

/** Whether a refusal says that the turn in its way waits for the person: details.pending_gate describes the question or approval (an
 *  object; which one it is, the session's own state says). Null, anything but an object, or nothing at all is no such word. */
function gateInDetails(e: Rec): boolean {
  const d = isObj(e.details) ? e.details : isObj(e.data) && isObj(e.data.details) ? e.data.details : {};
  return isObj(d.pending_gate) && !Array.isArray(d.pending_gate) && Object.keys(d.pending_gate).length > 0;
}

export interface ErrorView { key?: string; unknown?: true; consumed?: true; drop?: true }
// A mutation's error → {key, unknown?, consumed?}. unknown: it may have gone through, so nothing is sent again
// under a new key. consumed: a definite create refusal used up its key. drop: the context that sent it is gone
// (stale or superseded refusal); render nothing.
export function errorView(e: unknown): ErrorView {
  if (!isObj(e)) return { key: 'ask.unknown', unknown: true };
  if (e.pending) return { key: 'ask.unknown', unknown: true };
  if (e.stale || e.superseded) return { drop: true };
  if (e.framed) return { key: 'ask.framed' };
  if (e.notSent) return { key: 'ask.failed' };
  const st = e.status, code = str(e.code);
  if (typeof st !== 'number' || st === 0) return { key: 'ask.unknown', unknown: true };
  if (code === 'admission_unconfirmed' || st >= 500) return { key: 'ask.unknown', unknown: true };
  if (code === 'binding_mismatch') return { key: 'ask.bindingFailed', consumed: true };
  // The start's automatic-review settings were refused (nothing was created): the words say which part of the start it was.
  if ((code === 'auto_review_invalid' && st === 400) || (code === 'auto_review_refused_reviewer' && st === 422)) return { key: 'ask.reviewRefused', consumed: true };
  // The folder is not there, is a file, or the agent may not open it: nothing was created, and the same folder is refused again.
  if (code === 'cwd_not_found') return { key: 'ask.folderRefused', consumed: true };
  // The realm's default is Claude Code and it can't start there: nothing was created.
  if (code === 'delegated_agent_unavailable') return { key: 'claude', consumed: true };
  if (code === 'turn_in_flight' && gateInDetails(e)) return { key: 'ask.busyWaits' };
  if (code === 'gate_parked' || code === 'turn_in_flight' || code === 'session_busy') return { key: 'ask.busy' };
  if (/^realm_|^invalid_realm$/.test(code)) return { key: 'ask.realmNeeded', consumed: true };
  if (st === 404) return { key: 'ask.gone', consumed: true };
  if (st === 403 && code === 'forbidden') return { key: 'ask.accessRefused', consumed: true };
  return { key: 'ask.failed', consumed: true };
}
// A preflight or recovery read's error. A failed fetch may be a CORS-hidden refusal, so it is "cannot reach",
// never a diagnosis; an access refusal is named only from the response's code.
export function readView(e: unknown): ErrorView {
  if (!isObj(e)) return { key: 'ask.unreachable' };
  if (e.stale || e.superseded) return { drop: true };
  if (e.status === 403 && e.code === 'forbidden') return { key: 'ask.accessRefused' };
  if (e.status === 404 || e.status === 405) return { key: 'ask.unsupported' };
  return { key: 'ask.unreachable' };
}
// What core's sign-in (signInAgent: one sign-in path for every place) means for a message that waits on it.
// 'hold': it may have gone through (signed in, unknown, or dropped when the Hub moved away), so no second sign-in for that
// computer. 'prove': the agent's own status decides, and a not-ready read after it says "may have been signed in", never
// "could not". 'stale' (core dropped the call: the Hub showed another computer, or the context died) goes no further: no read,
// no session; the message reads not sent, with "may have been signed in". Anything else is a refusal made before or instead of a
// change: the message was not sent, with the same words as the shared box.
export type SignInView = { prove: true; hold: true } | { prove: false; hold: boolean; key: string };
/** Chooses the sign-in feedback for an agent result. */
export function signInView(r: SignInResult): SignInView {
  if (r.kind === 'signedIn' || r.kind === 'unknown') return { prove: true, hold: true };
  if (r.kind === 'stale') return { prove: false, hold: true, key: 'ask.signUnknown' };
  if (r.kind === 'notAllowed') return { prove: false, hold: false, key: r.reason === 'otherAccount' ? 'ask.otherAccount' : r.reason === 'admin' ? 'ask.signAdmin' : r.reason === 'notOwner' ? 'ask.signNotOwner' : 'ask.signShared' };
  switch (r.reason) {
    case 'key': return { prove: false, hold: false, key: 'ask.signInInAgent' };
    // Not proven to be this account's computer, or a sign-in set on the computer itself: sending again meets the same answer,
    // so these say what an agent that takes no sign-in from the Hub says, never "try once more".
    case 'disabled': case 'notThisBox': case 'computerLogin': return { prove: false, hold: false, key: 'ask.signNotOffered' };
    case 'cancelled': return { prove: false, hold: false, key: 'ask.signCancelled' };
    case 'busy': return { prove: false, hold: false, key: 'ask.signBusy' };
    case 'ownerUnread': return { prove: false, hold: false, key: 'ask.signOwnerUnread' };
    default: return { prove: false, hold: false, key: 'ask.signFail' };
  }
}
/** The Hub can't sign this agent in however often it is asked: the words say where that is done instead (a terminal on the computer,
 *  its owner, the account itself). It may be done there before the next message. */
export function signInNotHere(r: SignInResult): boolean {
  return r.kind === 'notAllowed' || (r.kind === 'refused' && (r.reason === 'disabled' || r.reason === 'notThisBox' || r.reason === 'computerLogin'));
}

// ── the agent is signed in to another account ──────────────────────────────
// What the dock shows while the agent names another account (readiness 'otherAccount'). No view shows that account's
// name or address: the status carries them and they are never read here.
//   old            the agent cannot replace a sign-in from the Hub (no replace_dead_login, or the sign-in is not a stored
//                  one): today's refusal, saying where to sign out;
//   token          a shared-access session: only the owner can change it;
//   shared         the computer's project belongs to another account;
//   ownerUnread    Hoody did not say whose computer this is: no action, Check again (a read);
//   dead / maybe   the replace is offered: Hoody refused the other sign-in / not known to be refused;
//   unsure         a sign-in from this Hub may have landed and no status read proved it (Check again, nothing is resent);
//   live, workRunning, notYours, computerLogin, notChecked, failed   what a press found (replaceView). workRunning: chats of the
//                  other account are still open on the agent; after a restart of the computer the replace can be tried again.
export type OtherView = 'old' | 'token' | 'shared' | 'ownerUnread' | 'dead' | 'maybe' | 'unsure' | 'live' | 'workRunning' | 'notYours' | 'computerLogin' | 'notChecked' | 'failed';
/** Whose computer the dock's target is, by the platform (core agentComputerOwner): `mine`, `other` (another account's, or
 *  another project's), `unknown` (no answer). Only `mine` offers the replace. */
export type OwnerOf = 'mine' | 'other' | 'unknown';
export interface OtherFacts { replace: boolean; rejected: boolean; shared: boolean; offered: boolean; unsure: boolean; owner: OwnerOf }
/** Describes the options available for a different login. */
export function otherLoginView(f: OtherFacts): OtherView {
  if (f.unsure) return 'unsure';
  if (!f.replace) return 'old';
  if (f.shared) return 'token';
  if (!f.offered) return 'old';
  if (f.owner === 'other') return 'shared';
  if (f.owner !== 'mine') return 'ownerUnread';
  return f.rejected ? 'dead' : 'maybe';
}
/** The views that offer the replace. */
export const offersReplace = (v: OtherView): boolean => v === 'dead' || v === 'maybe' || v === 'notChecked' || v === 'workRunning';
/** What a press found. `reopen`: the agent's status proved the sign-in, open the dock again. `drop`: core dropped the call
 *  (another computer shown, or the context ended): show nothing new. Else the view, and for `failed` the words (a strings key)
 *  and whether trying again can help. `unsure` for an unknown outcome, never "could not". */
export type ReplaceView = { reopen: true } | { drop: true } | { view: OtherView; why?: string; again?: boolean };
/** Selects the feedback for replacing a login. */
export function replaceView(r: SignInResult): ReplaceView {
  if (r.kind === 'signedIn') return { reopen: true };
  if (r.kind === 'stale') return { drop: true };
  if (r.kind === 'unknown') return { view: 'unsure' };
  if (r.kind === 'notAllowed') {
    if (r.reason === 'notOwner') return { view: 'shared' };
    if (r.reason === 'shared') return { view: 'token' };
    return { view: 'failed', why: r.reason === 'admin' ? 'ask.other.why.admin' : 'ask.other.why.refused' };
  }
  switch (r.reason) {
    case 'liveLogin': return { view: 'live' };
    case 'workRunning': return { view: 'workRunning' };
    case 'notChecked': return { view: 'notChecked' };
    case 'ownerUnread': return { view: 'ownerUnread' };
    case 'notThisBox': return { view: 'notYours' };
    case 'computerLogin': return { view: 'computerLogin' };
    case 'disabled': return { view: 'failed', why: 'ask.other.why.disabled' };
    case 'cancelled': return { view: 'failed', why: 'ask.other.why.cancelled', again: true };
    case 'busy': return { view: 'failed', why: 'ask.other.why.busy', again: true };
    case 'key': return { view: 'failed', why: 'ask.other.why.key', again: true };
    default: return { view: 'failed', why: 'ask.other.why.refused', again: true };
  }
}

// ── storage: hub_ask_v1 ────────────────────────────────────────────────────
// {v:1, a:{<account>: [rec, …]}}, newest first, at most MAX_RECS per account; a (project, computer,
// realm) may hold several, its current one first (conv.ts). rec = {p, c, r, s, t, k1, k2, k3, c3, w, kw, dk, da, dg, dr, rc, n, at, i, q, ph, l, f}: ids, the operation keys (k3: the follow-ups
// not settled yet, an answer lost or a queued receipt, each kept until it commits, is superseded or refused; c3:
// the command id a queued receipt named for such a key;
// w: the turn key k2 was sent and no turn id answered it yet; kw: earlier turn keys sent with w that a newer turn
// key replaced before anything settled them (another tab sent the newer one), kept until settled or dismissed;
// dk: dismissed keys; da: decisions sent and not settled, gate id → request id; dg: gates a page saw end; dr: per gate, the request id a page saw refused while the gate stayed answerable: the
// evidence other tabs read), the recipe id
// ('custom' for a typed message) and nonce, the time, the stream cursor, the last phase, the page language the
// prompt was built in (a preset's body is rebuilt from rc, n, r and l for a same-key retry) and f, whether the
// create asked to follow the realm's backend (kept only when true); wf, whether k2's request carried images or text
// files (never which: their bytes are never stored), and kwf the same for kw keys. Malformed records are dropped one by one.
export const MAX_RECS = 8;
const ACCT = /^(?!__proto__$)[A-Za-z0-9_-]{1,64}$/;
export const PHASES = ['opening', 'sending', 'working', 'waiting', 'stopping', 'finishing', 'completed', 'failed', 'cancelled', 'interrupted', 'unknown', 'gone'] as const;
export type RecPhase = (typeof PHASES)[number];
export interface AskRecord {
  p: string;
  c: string;
  r: string;
  s: string | null;
  t: string | null;
  k1: string;
  k2: string;
  rc: RecipeId | 'custom';
  n: string | null;
  at: number;
  i: string | null;
  q: number;
  ph: RecPhase;
  l: string;
  /** Keys of follow-ups not yet settled (a lost answer or a queued receipt), oldest first, at most K3_MAX. */
  k3?: string[];
  /** The command id a k3 key's queued receipt named (key → id): after a reload that row is read back by its id. */
  c3?: Record<string, string>;
  w?: true;
  /** The request under k2 carried files: after a reload its row never takes retyped text alone. */
  wf?: true;
  /** Turn keys sent (w) that a newer turn key replaced before they settled, oldest first (a new turn key waits
   *  while K3_MAX are unsettled; at most JOURNAL_MAX stored): each stays a text-less row until a page settles it or
   *  the person dismisses it. */
  kw?: string[];
  /** The kw keys whose request carried files (as wf for k2): after a reload their rows never take retyped text. */
  kwf?: string[];
  /** The turn (its id) whose failure the agent's turn list could not confirm when the conversation was read back:
   *  while it is still the record's turn, Recent reads unknown, never Failed or Done; the next read checks again. */
  u?: string;
  /** Keys the person dismissed (any tab): a save never brings back their row, w or live phase. Only the last K3_MAX
   *  are kept; an older tombstone falls out. */
  dk?: string[];
  /** Keys PROVEN never to have reached the agent (the first-message claim under the chat lock that moved or dismissed a key no turn
   *  or entry held, or a fenced/refused turn key). The only evidence of non-admission: a dismissal (dk) is a decision and proves
   *  nothing, since the person may stop tracking an admitted request. Only the last K3_MAX are kept. */
  na?: string[];
  /** A fork: the chat this record's create was asked to branch from (parent session id) and the 0-based turn it copies through
   *  (null: the whole chat). Part of the record's identity with k1 and s: no save drops or changes it. A fork has no first message:
   *  k2 is minted to keep the record well-formed and is never sent. `bad`: the stored identity could not be read (the parent and turn are
   *  unknown): the record is kept as an unresolved fork that only its key can settle, and it blocks a new fork until it is resolved. */
  fk?: ForkOrigin;
  /** Decisions sent and not settled yet (gate id → request id; a new decision waits while K3_MAX are unsettled; at
   *  most JOURNAL_MAX stored): no tab decides those gates again until the agent's evidence settles them. */
  da?: Record<string, string>;
  /** Joined from journal entries only. Never serialized on a chat record. */
  gateAttempts?: Record<string, { g: string; gn?: number; kind: 'message' | 'decision' | 'answer'; ci?: string; turn?: string; inc?: string; explicit?: true }>;
  /** Gates (their da keys) a page saw end (a decision answered, or the gate ended), newest last, at most SETTLED_MAX:
   *  a tab still showing one keeps its card closed until its own read settles it, and a tab that sent a decision on
   *  it never stores that again. A request id missing from da without its gate in dg or itself in dr is not settled
   *  (a stale whole-record write may have dropped it). */
  dg?: string[];
  /** Per gate (gate id → request id), the latest decision a page saw refused definitely while the gate stayed
   *  answerable: a tab holding it lets it go and offers the card again. Cleared when a page sees the gate end; at
   *  most SETTLED_MAX gates. */
  dr?: Record<string, string>;
}
export interface AskStore { v: 1; a: Record<string, AskRecord[]> }

export const K3_MAX = 8;
/** Room the stored kw and da keep: K3_MAX is the admission limit (no new one goes past it); two tabs at that
 *  limit at once can briefly hold more, which are kept rather than dropped. */
export const JOURNAL_MAX = 2 * K3_MAX;
/** Room the settled request ids (dg) and the refused decisions (dr, gates) keep. */
export const SETTLED_MAX = 2 * JOURNAL_MAX;
/** Checks the stored chat record shape. */
export function validRec(x: unknown): AskRecord | null {
  if (!isObj(x) || Array.isArray(x)) return null;
  if (!seg(x.p) || !seg(x.c) || (x.r !== 'global' && !is(REALM, x.r))) return null;
  if (x.s !== null && !seg(x.s)) return null;
  if (x.t !== null && !seg(x.t)) return null;
  if (!is(KEY, x.k1) || !is(KEY, x.k2) || x.k1 === x.k2) return null;
  if (x.rc !== 'custom' && !isRecipeId(x.rc)) return null;
  if (x.rc === 'custom' ? x.n !== null : !is(NONCE, x.n)) return null;
  if (!safeInt(x.at) || !safeInt(x.q) || (x.i !== null && !is(INC, x.i)) || !(PHASES as readonly unknown[]).includes(x.ph) || typeof x.l !== 'string' || !own(LANGS, x.l)) return null;
  const r: AskRecord = {
    p: x.p, c: x.c, r: x.r as string, s: x.s as string | null, t: x.t as string | null, k1: x.k1, k2: x.k2,
    rc: x.rc as AskRecord['rc'], n: x.n as string | null, at: x.at, i: x.i as string | null, q: x.q, ph: x.ph as RecPhase, l: x.l,
  };
  // A single string is the earlier one-slot form.
  const k3 = (Array.isArray(x.k3) ? x.k3 : [x.k3]).filter((k, i, a): k is string => is(KEY, k) && k !== x.k1 && k !== x.k2 && a.indexOf(k) === i).slice(-K3_MAX);
  if (k3.length) r.k3 = k3;
  if (k3.length && isObj(x.c3) && !Array.isArray(x.c3)) {
    const c3: Record<string, string> = {};
    for (const k of k3) if (own(x.c3, k) && seg(x.c3[k])) c3[k] = x.c3[k] as string;
    if (Object.keys(c3).length) r.c3 = c3;
  }
  if (x.w === true) r.w = true;
  if (x.wf === true) r.wf = true;
  if (seg(x.u)) r.u = x.u as string;
  const kw = (Array.isArray(x.kw) ? x.kw : []).filter((k, i, a): k is string => is(KEY, k) && k !== x.k1 && k !== x.k2 && !k3.includes(k) && a.indexOf(k) === i).slice(-JOURNAL_MAX);
  if (kw.length) r.kw = kw;
  const kwf = (Array.isArray(x.kwf) ? x.kwf : []).filter((k, i, a): k is string => typeof k === 'string' && kw.includes(k) && a.indexOf(k) === i);
  if (kwf.length) r.kwf = kwf;
  const dk = (Array.isArray(x.dk) ? x.dk : []).filter((k, i, a): k is string => is(KEY, k) && a.indexOf(k) === i).slice(-K3_MAX);
  if (dk.length) r.dk = dk;
  const na = (Array.isArray(x.na) ? x.na : []).filter((k, i, a): k is string => is(KEY, k) && a.indexOf(k) === i).slice(-K3_MAX);
  if (na.length) r.na = na;
  // A stored fork identity that cannot be read is NOT dropped (the record would become a phantom first-message chat): it is kept as an
  // unresolved fork whose parent and turn are unknown, which only a read of its key can settle.
  if (x.fk !== undefined) {
    r.fk = isObj(x.fk) && !Array.isArray(x.fk) && seg(x.fk.s) && (x.fk.i === null || (typeof x.fk.i === 'number' && Number.isSafeInteger(x.fk.i) && x.fk.i >= 0))
      && (x.fk.on === undefined || (x.fk.on === 'llm' && x.fk.i === null))
      ? { s: x.fk.s as string, i: x.fk.i as number | null, ...(x.fk.on === 'llm' ? { on: 'llm' as const } : {}) }
      : { s: '', i: null, bad: true };
  }
  if (isObj(x.da) && !Array.isArray(x.da)) {
    const da: Record<string, string> = {};
    for (const k of Object.keys(x.da).slice(-JOURNAL_MAX)) if (seg(k) && (is(REQ, (x.da as Rec)[k]) || is(KEY, (x.da as Rec)[k]))) da[k] = (x.da as Rec)[k] as string;
    if (Object.keys(da).length) r.da = da;
  }
  const dg = (Array.isArray(x.dg) ? x.dg : []).filter((k, i, a): k is string => seg(k) && a.indexOf(k) === i).slice(-SETTLED_MAX);
  if (dg.length) r.dg = dg;
  if (isObj(x.dr) && !Array.isArray(x.dr)) {
    const dr: Record<string, string> = {};
    for (const k of Object.keys(x.dr).slice(-SETTLED_MAX)) if (seg(k) && (is(REQ, (x.dr as Rec)[k]) || is(KEY, (x.dr as Rec)[k]))) dr[k] = (x.dr as Rec)[k] as string;
    if (Object.keys(dr).length) r.dr = dr;
  }
  return r;
}
/** Parses stored chat state and rejects malformed records. */
export function parseStore(raw: unknown): AskStore {
  let d: unknown;
  try { d = typeof raw === 'string' ? JSON.parse(raw) : null; } catch { d = null; }
  const out: AskStore = { v: 1, a: {} };
  if (!isObj(d) || d.v !== 1 || !isObj(d.a) || Array.isArray(d.a)) return out;
  const a = d.a;
  for (const k in a) {
    if (!own(a, k) || !ACCT.test(k) || !Array.isArray(a[k])) continue;
    const src = a[k] as unknown[];
    const list: AskRecord[] = [];
    for (let i = 0; i < src.length && list.length < MAX_RECS; i++) { const r = validRec(src[i]); if (r) list.push(r); }
    if (list.length) out.a[k] = list;
  }
  return out;
}
/** Finds the stored record for the requested conversation. */
export function findRec(store: AskStore | null, account: string | null | undefined, p: string, c: string, r: string): AskRecord | null {
  const list = store && ACCT.test(account || '') && own(store.a, account as string) ? (store.a[account as string] as AskRecord[]) : [];
  for (const x of list) if (x.p === p && x.c === c && x.r === r) return x;
  return null;
}
/** A new store with rec first (replacing its slot), or null for an invalid record or account. */
export function putRec(store: AskStore | null, account: string | null | undefined, rec: unknown): AskStore | null {
  const r = validRec(rec);
  if (!r || !ACCT.test(account || '')) return null;
  const out: AskStore = { v: 1, a: {} };
  const src = store && store.a ? store.a : {};
  for (const k in src) if (own(src, k)) out.a[k] = (src[k] as AskRecord[]).slice();
  const acct = account as string;
  const list = (out.a[acct] || []).filter((x) => !(x.p === r.p && x.c === r.c && x.r === r.r));
  list.unshift(r);
  out.a[acct] = list.slice(0, MAX_RECS);
  return out;
}

// Reconnect backoff in ms (the flow adds jitter): 1 s doubling to 30 s.
export function backoff(n: number): number {
  return Math.min(30000, 1000 * Math.pow(2, Math.max(0, Math.min(n, 15))));
}
