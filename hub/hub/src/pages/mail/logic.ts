// Pure functions of the Email page (no React, no I/O). One parser per wire shape: each checks every field it reads
// (optional ones included) and returns a typed value, or null when the answer does not fit (read as unknown, never
// guessed). The types hold no raw fields. Times on the wire are whole Unix seconds; here they are ms since the epoch.

// ── small readers ──
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const optStr = (v: unknown): string | null | undefined => (v === undefined ? undefined : v === null ? null : typeof v === 'string' ? v : undefined);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);
/** Unix seconds → ms; null for anything else. */
const secs = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v * 1000 : null);
const strList = (v: unknown): string[] | null => (Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : null);
/** A field the API may send as null (or leave out): null then, the value read, or undefined when it has the wrong type
 *  (the caller refuses the answer: a wrong type is never read as "none"). */
function nullable<T>(v: unknown, read: (x: unknown) => T | null): T | null | undefined {
  if (v === undefined || v === null) return null;
  const x = read(v);
  return x === null ? undefined : x;
}
/** One of a closed set, else null. */
function oneOf<T extends string>(v: unknown, set: readonly T[]): T | null {
  return typeof v === 'string' && (set as readonly string[]).includes(v) ? (v as T) : null;
}
/** One of a list the API may grow: a value this page does not know yet reads as `other` (a generic row), so a new
 *  value never breaks the page; anything but a string is still malformed (null). */
function oneOrOther<T extends string>(v: unknown, set: readonly T[]): T | 'other' | null {
  return typeof v !== 'string' ? null : (set as readonly string[]).includes(v) ? (v as T) : 'other';
}
/** A list answer `{items, next_cursor}` whose every row parses; null when the envelope or any row does not. */
export interface Paged<T> {
  readonly items: readonly T[];
  readonly next: string | null;
}
export function parsePaged<T>(raw: unknown, row: (r: unknown) => T | null): Paged<T> | null {
  if (!isObj(raw) || !Array.isArray(raw.items)) return null;
  const next = raw.next_cursor === undefined || raw.next_cursor === null ? null : str(raw.next_cursor);
  if (raw.next_cursor !== undefined && raw.next_cursor !== null && next === null) return null;
  const items: T[] = [];
  for (const r of raw.items) {
    const p = row(r);
    if (p === null) return null;
    items.push(p);
  }
  return { items, next };
}
/** The data member of the API's envelope `{statusCode, message, data}`, or the value itself when it has none. */
export function dataOf(raw: unknown): unknown {
  return isObj(raw) && 'data' in raw ? raw.data : raw;
}

// ── entitlements and usage ──
export const LIMIT_KEYS = [
  'subdomain_granted', 'max_mailboxes', 'max_base_addresses', 'custom_domains_allowed', 'max_custom_domains', 'catch_all_allowed',
  'plus_addressing_allowed', 'max_aliases', 'max_throwaways', 'throwaways_per_day', 'sending_mode', 'sends_per_account_per_day',
  'sends_per_mailbox_per_day', 'recipients_per_message', 'max_message_size_mb', 'storage_per_mailbox_mb', 'storage_per_account_mb',
  'retention_days_max', 'trash_days', 'max_hooks', 'hook_calls_per_day', 'ai_filter_allowed', 'ai_filter_calls_per_day',
  'forwarding_allowed', 'max_forward_destinations', 'forwards_per_day', 'auto_reply_allowed', 'sharing_allowed', 'mail_cache_mb',
] as const;
export type LimitKey = (typeof LIMIT_KEYS)[number];
export type LimitKind = 'feature' | 'count' | 'daily' | 'bytes' | 'days' | 'enum';
/** `other`: a mode this page does not know yet; the page does not narrow sending for it (the API still decides). */
export type SendingMode = 'none' | 'internal_only' | 'reply_only' | 'full' | 'other';

export interface UsageItem {
  readonly key: LimitKey;
  readonly kind: LimitKind;
  readonly allowed?: boolean;
  readonly max?: number;
  /** `retention_days_max` may be 'none' (no ceiling); `sending_mode` is a mode. */
  readonly value?: number | 'none' | string;
  /** Missing means unknown, never 0. */
  readonly used?: number;
  readonly effectiveMax?: number;
  readonly rampNextAt?: number;
  readonly custom?: boolean;
  /** The next plan above the account's that allows more of this (`free`: a free server's plan). Absent when none does,
   *  when the limit is set for the account itself, or for a key limited to one realm. */
  readonly unlockedBy?: string;
}
/** The longest Trash window of any plan. */
const TRASH_DAYS_MAX = 365;
/** A shorter Trash window cannot be undone, so it asks first. Judged against the mailbox's own value alone: the plan's days
 *  can have grown since they were read, and no mailbox revision tells. So any number in place of the plan's default (null)
 *  can be shorter, but for the longest there is, and so can one below an own value that the plan held lower. */
export const trashShortens = (current: number | null, next: number): boolean => next < (current ?? TRASH_DAYS_MAX);
/** A shorter "Keep email for" deletes older mail for good, so it asks first. Judged as Trash is: any number can be shorter
 *  than the plan's default (null) or no limit ('none'). */
export const retentionShortens = (current: number | 'none' | null, next: number): boolean => current === null || current === 'none' || next < current;

/** The most trash days a mailbox may keep: the usage answer sends it as the item's value; a max is read should it come as one. */
export function trashDaysCap(item: UsageItem | undefined): number | null {
  return typeof item?.value === 'number' ? item.value : (item?.max ?? null);
}
export interface MailboxUse {
  readonly id: string;
  readonly address: string | null;
  readonly storageUsed?: number;
  readonly storageMax: number;
  readonly sendsToday: number;
  readonly sendsMax: number;
}
export interface Usage {
  readonly tier?: string;
  readonly resetsAt: number | null;
  readonly items: ReadonlyMap<LimitKey, UsageItem>;
  readonly sending: { readonly mode: SendingMode; readonly held: boolean; readonly reasonCode?: string; readonly externalAvailable: boolean };
  readonly forwarding: 'off' | 'pilot' | 'on' | 'other';
  readonly computerHooks: boolean;
  /** Remote pictures can be shown through the image proxy (images=proxy). Absent from an older server: off. */
  readonly imageProxy: boolean;
  readonly mailboxes: readonly MailboxUse[];
}
const KINDS: readonly LimitKind[] = ['feature', 'count', 'daily', 'bytes', 'days', 'enum'];
const MODES: readonly Exclude<SendingMode, 'other'>[] = ['none', 'internal_only', 'reply_only', 'full'];

function parseUsageItem(r: unknown): UsageItem | null | 'skip' {
  if (!isObj(r)) return null;
  if (typeof r.kind !== 'string' || typeof r.key !== 'string') return null;
  // A key or kind this Hub does not know yet is left out, never misread.
  const kind = oneOf(r.kind, KINDS);
  const key = oneOf(r.key, LIMIT_KEYS);
  if (key === null || kind === null) return 'skip';
  const out: { -readonly [K in keyof UsageItem]: UsageItem[K] } = { key, kind };
  if (kind === 'feature') {
    const a = bool(r.allowed);
    if (a === null) return null;
    out.allowed = a;
  } else if (kind === 'enum') {
    if (typeof r.value !== 'string') return null;
    out.value = r.value;
  } else if (kind === 'days') {
    if (r.value === 'none') out.value = 'none';
    else {
      const v = num(r.value);
      if (v === null) return null;
      out.value = v;
    }
  } else {
    const m = num(r.max);
    if (m === null) return null;
    out.max = m;
  }
  if (r.used !== undefined) {
    const u = num(r.used);
    if (u === null) return null;
    out.used = u;
  }
  if (r.effective_max !== undefined) {
    const e = num(r.effective_max);
    if (e === null) return null;
    out.effectiveMax = e;
  }
  if (r.ramp_next_at !== undefined) {
    const n = secs(r.ramp_next_at);
    if (n === null) return null;
    out.rampNextAt = n;
  }
  if (r.source !== undefined) {
    const s = oneOf(r.source, ['plan', 'custom'] as const);
    if (s === null) return null;
    out.custom = s === 'custom';
  }
  if (r.unlocked_by !== undefined && r.unlocked_by !== null) {
    if (typeof r.unlocked_by !== 'string' || r.unlocked_by === '') return null;
    out.unlockedBy = r.unlocked_by;
  }
  return out;
}

export function parseUsage(raw: unknown): Usage | null {
  if (!isObj(raw) || !Array.isArray(raw.items) || !isObj(raw.sending) || !isObj(raw.forwarding) || !isObj(raw.hooks) || !Array.isArray(raw.mailboxes)) return null;
  const items = new Map<LimitKey, UsageItem>();
  for (const r of raw.items) {
    const it = parseUsageItem(r);
    if (it === null) return null;
    if (it !== 'skip') items.set(it.key, it);
  }
  const mode = oneOrOther(raw.sending.mode, MODES);
  // Held only when the API says held; a state this page does not know shows no hold band (the API still refuses).
  const state = oneOrOther(raw.sending.state, ['ok', 'held'] as const);
  const ext = bool(raw.sending.external_available);
  if (mode === null || state === null || ext === null) return null;
  const reason = optStr(raw.sending.reason_code);
  if (reason === undefined && raw.sending.reason_code !== undefined) return null;
  const fwd = oneOrOther(raw.forwarding.available, ['off', 'pilot', 'on'] as const);
  const hooks = bool(raw.hooks.computer_targets_available);
  if (fwd === null || hooks === null) return null;
  const mailboxes: MailboxUse[] = [];
  for (const m of raw.mailboxes) {
    if (!isObj(m)) return null;
    const id = str(m.id);
    const address = m.address === null ? null : str(m.address);
    const smax = num(m.storage_max_bytes);
    const st = num(m.sends_today);
    const sm = num(m.sends_max);
    if (id === null || (m.address !== null && address === null) || smax === null || st === null || sm === null) return null;
    const used = m.storage_used_bytes === undefined ? undefined : num(m.storage_used_bytes);
    if (used === null) return null;
    mailboxes.push({ id, address, storageMax: smax, sendsToday: st, sendsMax: sm, ...(used !== undefined ? { storageUsed: used } : {}) });
  }
  const tier = raw.tier === undefined ? undefined : str(raw.tier);
  if (tier === null) return null;
  const imageProxy = raw.image_proxy === undefined ? false : bool(raw.image_proxy);
  if (imageProxy === null) return null;
  return {
    ...(tier !== undefined ? { tier } : {}),
    resetsAt: raw.resets_at === undefined ? null : typeof raw.resets_at === 'string' ? Date.parse(raw.resets_at) || null : secs(raw.resets_at),
    items,
    sending: { mode, held: state === 'held', ...(reason ? { reasonCode: reason } : {}), externalAvailable: ext },
    forwarding: fwd,
    computerHooks: hooks,
    imageProxy,
    mailboxes,
  };
}

/** A count limit's state: room, near (90% or more), full (used ≥ max), or unknown (no `used`). */
export type LimitState = 'room' | 'near' | 'full' | 'unknown';
export function limitState(it: UsageItem | undefined): LimitState {
  if (!it || it.max === undefined) return 'unknown';
  if (it.used === undefined) return 'unknown';
  const max = it.effectiveMax ?? it.max;
  if (it.used >= max) return 'full';
  return max > 0 && it.used / max >= 0.9 ? 'near' : 'room';
}
/** A mailbox needs a server first: the account holds no server (plan `no_server`), its mailbox ceiling was set to 0 (the
 *  ordinary no-server plan has one mailbox: only a ceiling configured as zero says this) and a free server's plan has
 *  some (`unlocked_by: 'free'`). False while the usage is not read, for a key limited to one realm (it is told no plan)
 *  and on every other plan: their words stay as they are. */
export function needsServer(u: Usage | null | undefined): boolean {
  const it = u?.items.get('max_mailboxes');
  return u?.tier === 'no_server' && it !== undefined && (it.effectiveMax ?? it.max) === 0 && it.unlockedBy === 'free';
}
/** Receive only: the caller's own sending mode is `none` (whatever mailbox the email would go from: the API checks the
 *  sender's own mode as well as the mailbox owner's). False while the usage is not read. */
export function receiveOnly(u: Usage | null | undefined): boolean {
  return sendingMode(u) === 'none';
}
/** A free server would let this account send: plan `no_server`, sending mode `none`, and the API names a free server's
 *  plan as the one that unlocks sending (`sending_mode` item, `unlocked_by: 'free'`). False for hidden or missing plan
 *  data (a key limited to one realm is told no plan) and for a restriction set for the account itself (no unlock). */
export function freeServerSends(u: Usage | null | undefined): boolean {
  return u?.tier === 'no_server' && receiveOnly(u) && u.items.get('sending_mode')?.unlockedBy === 'free';
}
/** A free server would give this account more mailboxes: a configured zero (needsServer), or plan `no_server` with its
 *  mailbox count full or near and a free server's plan naming more (`unlocked_by: 'free'`). False while the count is not
 *  known (a key limited to one realm), on every other plan, and for a ceiling set for the account itself. */
export function freeServerMailboxes(u: Usage | null | undefined): boolean {
  if (needsServer(u)) return true;
  const it = u?.items.get('max_mailboxes');
  const st = limitState(it);
  return u?.tier === 'no_server' && it?.unlockedBy === 'free' && (st === 'full' || st === 'near');
}
/** The lower plans whose own account allowance the API also charges when the person sends from a mailbox shared with
 *  them (the free server's plan, and a no-server plan that may send). */
const ACTOR_CHARGED_TIERS: readonly string[] = ['free', 'no_server'];
/** Whether the person's own daily account count and recipient ceiling apply to a send from this mailbox: their own
 *  mailbox (or none picked yet), or one shared with them while their own plan is one the API charges as well. An
 *  editor on another plan sends under the owner's counts only; a plan not told (a key limited to one realm) is not
 *  assumed: the API decides. */
/** Whether the person's own sending hold stops a send from a mailbox they hold `role` on. On their own mailbox (or none
 *  picked yet) every hold does. On a mailbox shared with them every hold does too, the kill switch included, except
 *  the send pool's low-pool pause (`pool_low`): it is about the pool their own mailboxes send through, and a shared
 *  mailbox sends through its owner's (the API skips it for such a send). The usage read names `pool_low` only when no
 *  other hold is open. */
export function heldFor(u: Usage | null | undefined, role: Role | undefined): boolean {
  if (u?.sending.held !== true) return false;
  if (role === undefined || role === 'owner') return true;
  return u.sending.reasonCode !== 'pool_low';
}
/** Whether a hold stops every send the person could make: held, and no mailbox shared with them that the hold leaves
 *  free (`sharedEditable`: an active mailbox of another owner they may send from). */
export function heldEverywhere(u: Usage | null | undefined, sharedEditable: boolean): boolean {
  return heldFor(u, 'owner') && (!sharedEditable || heldFor(u, 'edit'));
}
/** Whose pause it is: Hoody's own stop for `everyone`, the send `pool`'s pause of newer accounts, this `account`'s own
 *  (a hold with its reason, or a stop support set on it), or `unsure` when the answers do not tell. */
export type Pause = 'everyone' | 'pool' | 'account' | 'unsure';
/** Why outgoing email is paused, or undefined while it is not. The usage read answers one reason, `kill_switch`, for
 *  the stop of everybody and for a stop of this account alone; the account's own read counts only its own, so the two
 *  together tell them apart. A newer API names the first itself: `sending_paused_for_all`. Without
 *  the account's read (a key limited to one realm, a failed read) nobody is told that it is their account. */
export function pauseOf(u: Usage | null | undefined, account: MailAccount | null | undefined): Pause | undefined {
  if (u?.sending.held !== true) return undefined;
  const why = u.sending.reasonCode;
  if (why === 'sending_paused_for_all') return 'everyone';
  if (why === 'pool_low') return 'pool';
  if (why !== 'kill_switch' || account?.held === true) return 'account';
  return account?.active === true ? 'everyone' : 'unsure';
}
export function actorLimitsApply(u: Usage | null | undefined, role: Role | undefined): boolean {
  if (role === undefined || role === 'owner') return true;
  return u?.tier !== undefined && ACTOR_CHARGED_TIERS.includes(u.tier);
}
/** Whether a feature key allows its feature (false when unknown: a control stays off with its reason). */
export function allows(u: Usage | null | undefined, key: LimitKey): boolean {
  return u?.items.get(key)?.allowed === true;
}
export function sendingMode(u: Usage | null | undefined): SendingMode | null {
  const v = u?.items.get('sending_mode')?.value;
  return typeof v === 'string' && (MODES as readonly string[]).includes(v) ? (v as SendingMode) : (u?.sending.mode ?? null);
}

// ── summary ──
export interface Summary {
  readonly mailboxes: readonly { readonly id: string; readonly address: string | null; readonly inbox: number; readonly held: number; readonly spam: number }[];
  readonly unreadTotal: number;
  readonly sendsToday?: number;
  readonly sendsMax?: number;
  readonly held: boolean;
  readonly forwardingPaused: boolean;
  readonly domainsFailing: number;
}
export function parseSummary(raw: unknown): Summary | null {
  if (!isObj(raw) || !Array.isArray(raw.mailboxes)) return null;
  const total = num(raw.unread_total);
  const state = oneOrOther(raw.sending_state, ['ok', 'held'] as const);
  const fp = bool(raw.forwarding_paused);
  const df = num(raw.domains_failing);
  if (total === null || state === null || fp === null || df === null) return null;
  const mailboxes = [];
  for (const m of raw.mailboxes) {
    if (!isObj(m) || !isObj(m.unread)) return null;
    const id = str(m.id);
    const address = m.address === null ? null : str(m.address);
    const inbox = num(m.unread.inbox), held = num(m.unread.held), spam = num(m.unread.spam);
    if (id === null || (m.address !== null && address === null) || inbox === null || held === null || spam === null) return null;
    mailboxes.push({ id, address, inbox, held, spam });
  }
  const st = raw.sends_today === undefined ? undefined : num(raw.sends_today);
  const sm = raw.sends_max === undefined ? undefined : num(raw.sends_max);
  if (st === null || sm === null) return null;
  // A total that disagrees with its own rows is a contradiction: unknown.
  if (mailboxes.reduce((n, m) => n + m.inbox, 0) !== total) return null;
  return { mailboxes, unreadTotal: total, held: state === 'held', forwardingPaused: fp, domainsFailing: df, ...(st !== undefined ? { sendsToday: st } : {}), ...(sm !== undefined ? { sendsMax: sm } : {}) };
}

// ── account ──
export interface Subdomain {
  readonly label: string;
  readonly platformDomainId: string;
  /** `<label>.<platform domain>` */
  readonly domainName: string;
}
/** The account's lifecycle: frozen (Hoody stopped it) and purging (being deleted) take no writes. */
export const ACCOUNT_STATES = ['active', 'frozen', 'purging'] as const;
export type AccountState = (typeof ACCOUNT_STATES)[number] | 'none' | 'other';
export interface MailAccount {
  readonly active: boolean;
  readonly state: AccountState;
  readonly subdomain: Subdomain | null;
  readonly catchAll: boolean;
  readonly defaultMailboxId: string | null;
  readonly held: boolean;
  readonly subdomainChangedAt: number | null;
}
function parseSubdomain(v: unknown): Subdomain | null {
  if (!isObj(v)) return null;
  const label = str(v.label), pd = str(v.platform_domain_id), dn = str(v.domain_name);
  if (label === null || pd === null || dn === null || !dn.startsWith(label + '.')) return null;
  return { label, platformDomainId: pd, domainName: dn };
}
export function parseAccount(raw: unknown): MailAccount | null {
  if (!isObj(raw)) return null;
  if (raw.state === 'none') return { active: false, state: 'none', subdomain: null, catchAll: false, defaultMailboxId: null, held: false, subdomainChangedAt: null };
  if (typeof raw.state !== 'string') return null;
  const state = oneOrOther(raw.state, ACCOUNT_STATES) ?? 'other';
  const sub = raw.subdomain === null || raw.subdomain === undefined ? null : parseSubdomain(raw.subdomain);
  if (raw.subdomain !== null && raw.subdomain !== undefined && sub === null) return null;
  const ca = bool(raw.subdomain_catch_all);
  const st = oneOrOther(raw.sending_state, ['ok', 'held'] as const);
  const def = raw.default_mailbox_id === null ? null : str(raw.default_mailbox_id);
  if (ca === null || st === null || (raw.default_mailbox_id !== null && def === null)) return null;
  return { active: true, state, subdomain: sub, catchAll: ca, defaultMailboxId: def, held: st === 'held', subdomainChangedAt: raw.subdomain_changed_at == null ? null : secs(raw.subdomain_changed_at) };
}

// ── platform domains ──
export interface PlatformDomain {
  readonly id: string;
  readonly name: string;
  readonly isDefault: boolean;
  readonly subdomains: boolean;
  readonly usable: boolean;
  /** Why it is not usable; `unavailable` is what a key limited to one realm is told (no plan detail). */
  readonly reason?: 'tier' | 'paused' | 'retired' | 'unavailable' | 'other';
}
export function parsePlatformDomains(raw: unknown): readonly PlatformDomain[] | null {
  if (!isObj(raw) || !Array.isArray(raw.items)) return null;
  const out: PlatformDomain[] = [];
  for (const r of raw.items) {
    if (!isObj(r)) return null;
    const id = str(r.id), name = str(r.name), d = bool(r.is_default), s = bool(r.subdomains ?? r.subdomains_granted), u = bool(r.usable);
    if (id === null || name === null || d === null || s === null || u === null) return null;
    const reason = r.reason === undefined || r.reason === null ? undefined : oneOrOther(r.reason, ['tier', 'paused', 'retired', 'unavailable'] as const);
    if (reason === null) return null;
    out.push({ id, name, isDefault: d, subdomains: s, usable: u, ...(reason ? { reason } : {}) });
  }
  // At most one default (the list holds active domains only, so the default may be one that is paused); two contradict.
  if (out.filter((p) => p.isDefault).length > 1) return null;
  return out;
}
/** The picker's first choice: the default when usable, else the first usable one. */
export function defaultPlatformDomain(list: readonly PlatformDomain[]): PlatformDomain | null {
  return list.find((p) => p.isDefault && p.usable) ?? list.find((p) => p.usable) ?? null;
}

// ── mailboxes and addresses ──
/** `other`: an access level this page does not know yet; it allows nothing here (the API still decides). */
export type Role = 'owner' | 'read' | 'edit' | 'delete' | 'other';
/** `other`: a state this page does not know yet; such a mailbox is shown but offered for nothing. */
export type MailboxState = 'active' | 'deleting' | 'purged' | 'other';
export interface Mailbox {
  readonly id: string;
  readonly address: string | null;
  readonly displayName: string | null;
  readonly signature: string | null;
  readonly state: MailboxState;
  readonly role: Role;
  readonly unread: { readonly inbox: number; readonly held: number; readonly spam: number };
  readonly storageUsed: number | null;
  readonly storageMax: number;
  readonly plus: boolean;
  readonly createdAt: number | null;
  readonly retentionDays?: number | 'none' | null;
  readonly trashDays?: number | null;
  readonly realmIds?: readonly string[];
  readonly projectId?: string | null;
  readonly pgpFingerprint?: string | null;
  readonly restoreUntil?: number | null;
  readonly restorable?: boolean;
  readonly isDefault: boolean;
  readonly subdomain?: Subdomain;
  /** Counts the mailbox's changes: sent back with a change that is judged against what was shown. */
  readonly revision?: number;
}
const ROLES: readonly Exclude<Role, 'other'>[] = ['owner', 'read', 'edit', 'delete'];
export function parseMailbox(r: unknown): Mailbox | null {
  if (!isObj(r) || !isObj(r.storage)) return null;
  const id = str(r.id);
  const address = r.address === null ? null : str(r.address);
  const state = oneOrOther(r.state, ['active', 'deleting', 'purged'] as const);
  const role = oneOrOther(r.role, ROLES);
  const plus = bool(r.plus_addressing);
  const smax = num(r.storage.max_bytes);
  const sused = r.storage.used_bytes === null ? null : num(r.storage.used_bytes);
  if (id === null || (r.address !== null && address === null) || state === null || role === null || plus === null || smax === null) return null;
  if (r.storage.used_bytes !== null && sused === null) return null;
  const dn = optStr(r.display_name), sig = optStr(r.signature_text);
  if (dn === undefined || sig === undefined) return null;
  // The API always sends the unread counts; a folder it has not counted yet is left out (none unread).
  if (!isObj(r.unread)) return null;
  const u = r.unread;
  const count = (v: unknown) => (v === undefined ? 0 : num(v));
  const inbox = count(u.inbox), held = count(u.held), spam = count(u.spam);
  const createdAt = secs(r.created_at);
  if (inbox === null || held === null || spam === null || createdAt === null) return null;
  if (r.is_default !== undefined && r.is_default !== true) return null;
  const unread = { inbox, held, spam };
  const out: { -readonly [K in keyof Mailbox]: Mailbox[K] } = {
    id, address, displayName: dn, signature: sig, state, role, unread, storageUsed: sused, storageMax: smax, plus,
    createdAt, isDefault: r.is_default === true,
  };
  if ('revision' in r) {
    const rev = num(r.revision);
    if (rev === null) return null;
    out.revision = rev;
  }
  if ('retention_days' in r) {
    const rd = r.retention_days === 'none' ? 'none' : nullable(r.retention_days, num);
    if (rd === undefined) return null;
    out.retentionDays = rd;
  }
  if ('trash_days' in r) {
    const td = nullable(r.trash_days, num);
    if (td === undefined) return null;
    out.trashDays = td;
  }
  if ('realm_ids' in r) {
    const ids = strList(r.realm_ids);
    if (ids === null) return null;
    out.realmIds = ids;
  }
  if ('project_id' in r) {
    const p = nullable(r.project_id, str);
    if (p === undefined) return null;
    out.projectId = p;
  }
  if ('pgp_encrypt_fingerprint' in r) {
    const fp = nullable(r.pgp_encrypt_fingerprint, str);
    if (fp === undefined) return null;
    out.pgpFingerprint = fp;
  }
  if (state === 'deleting') {
    const until = nullable(r.restore_until, secs);
    const rs = bool(r.restorable);
    if (until === undefined || rs === null) return null;
    out.restoreUntil = until;
    out.restorable = rs;
  }
  if (r.subdomain !== undefined) {
    const s = parseSubdomain(r.subdomain);
    if (s === null) return null;
    out.subdomain = s;
  }
  return out;
}

export type AddressKind = 'primary' | 'alias' | 'throwaway';
export type AddressState = 'active' | 'paused' | 'burned' | 'expired';
export interface Address {
  readonly id: string;
  readonly mailboxId: string;
  readonly address: string;
  /** A kind or state this page does not know reads as 'other' (shown as such, never breaking the list). */
  readonly kind: AddressKind | 'other';
  /** Which kind of domain the address sits on; only an address on the platform's own base domain may publish its key for others to find. */
  readonly domain: 'base' | 'subdomain' | 'custom' | 'other';
  /** The custom domain the address sits on (its id), or null (an address on a platform domain, or an older answer). */
  readonly domainId?: string | null;
  readonly state: AddressState | 'other';
  readonly note: string | null;
  readonly generated: boolean;
  readonly expiresAt: number | null;
  readonly createdAt: number | null;
}
/** Whether a key's menu offers "Publish for others to find": only for an address on the base domain; a key already published can always be taken back. */
export const wkdOffered = (published: boolean, domain: Address['domain'] | undefined): boolean => published || domain === 'base';
/** The page's words for a refused "Publish for others to find" (MAIL_FEATURE_NOT_AVAILABLE): by the address's domain; on the base
 *  domain the refusal is about the key (other addresses or a photo on it). */
export const wkdRefusalKey = (domain: Address['domain'] | undefined): 'pgp.refusedSubdomain' | 'pgp.refusedCustom' | 'pgp.refusedOther' =>
  domain === 'subdomain' ? 'pgp.refusedSubdomain' : domain === 'custom' ? 'pgp.refusedCustom' : 'pgp.refusedOther';
export function parseAddress(r: unknown): Address | null {
  if (!isObj(r)) return null;
  const id = str(r.id), mb = str(r.mailbox_id), address = str(r.address);
  const kind = oneOrOther(r.kind, ['primary', 'alias', 'throwaway'] as const);
  const sent = oneOrOther(r.state, ['active', 'paused', 'burned'] as const);
  // A shared mailbox's member is not told the owner's note: absent reads as none.
  const note = 'note' in r ? optStr(r.note) : null;
  const generated = bool(r.generated), expiresAt = nullable(r.expires_at, secs), createdAt = secs(r.created_at);
  if (id === null || mb === null || address === null || kind === null || sent === null || note === undefined) return null;
  if (generated === null || expiresAt === undefined || createdAt === null) return null;
  // The API has no expired state: an address past its expiry that is not burned reads as expired.
  const state = (sent === 'active' || sent === 'paused') && expiresAt !== null && expiresAt <= Date.now() ? 'expired' : sent;
  const domain = oneOrOther(r.domain, ['base', 'subdomain', 'custom'] as const) ?? 'other';
  const domainId = domain === 'custom' && typeof r.domain_id === 'string' ? r.domain_id : null;
  return { id, mailboxId: mb, address, kind, domain, domainId, state, note, generated, expiresAt, createdAt };
}

/** One row of the Addresses table: a mailbox (its primary address) or an alias/throwaway. */
export interface AddressRow {
  readonly id: string;
  readonly kind: 'mailbox' | 'alias' | 'throwaway' | 'other';
  readonly address: string;
  /** The mailbox the address delivers to. */
  readonly mailboxId: string;
  readonly label: string | null;
  readonly state: string;
  readonly createdAt: number | null;
  readonly mailbox?: Mailbox;
  readonly entry?: Address;
}
export function addressRows(mailboxes: readonly Mailbox[], addresses: readonly Address[]): AddressRow[] {
  const rows: AddressRow[] = mailboxes.map((m) => ({
    id: m.id, kind: 'mailbox', address: m.address ?? '', mailboxId: m.id, label: m.displayName, state: m.state, createdAt: m.createdAt, mailbox: m,
  }));
  for (const a of addresses) {
    if (a.kind === 'primary') continue;
    rows.push({ id: a.id, kind: a.kind, address: a.address, mailboxId: a.mailboxId, label: a.note, state: a.state, createdAt: a.createdAt, entry: a });
  }
  return rows;
}

/** The verdict on a wanted address name (a mailbox, an alias or a subdomain). The API's `unavailable` is neutral (it
 *  never says whose or why) and reads as `other`, like a reason this page does not know. `too_short` comes with the
 *  shortest length the domain takes; without that number it reads as `invalid`, whose words name both causes. */
type NameReason = 'reserved' | 'lookalike' | 'retired' | 'invalid' | 'other';
export type NameVerdict = { readonly available: true } | { readonly available: false; readonly reason: NameReason } | { readonly available: false; readonly reason: 'short'; readonly min: number };
const NAME_REASONS: Readonly<Record<string, NameReason>> = {
  retired_own: 'retired', protected_name: 'reserved', reserved: 'reserved', lookalike: 'lookalike', not_allowed: 'invalid', invalid: 'invalid', too_short: 'invalid',
};
export function parseAddressCheck(raw: unknown): NameVerdict | null {
  if (!isObj(raw)) return null;
  if (raw.available === true) return 'reason' in raw && raw.reason != null ? null : { available: true };
  if (raw.available !== false) return null;
  if (typeof raw.reason !== 'string') return null;
  const min = raw.reason === 'too_short' ? num(raw.min_length) : null;
  if (min !== null && min > 0) return { available: false, reason: 'short', min };
  return { available: false, reason: NAME_REASONS[raw.reason] ?? 'other' };
}
/** Whether a mailbox may send from a wanted address (the from-check read). */
export type FromVerdict = { readonly sendable: true } | { readonly sendable: false; readonly reason: string };
export function parseFromCheck(raw: unknown): FromVerdict | null {
  if (!isObj(raw)) return null;
  if (raw.sendable === true) return { sendable: true };
  if (raw.sendable === false || (raw.sendable === undefined && typeof raw.reason === 'string')) return typeof raw.reason === 'string' ? { sendable: false, reason: raw.reason } : null;
  return null;
}
export interface Receipt {
  readonly resourceId: string;
  readonly createdAt: number | null;
}
export function parseReceipt(raw: unknown): Receipt | null {
  if (!isObj(raw)) return null;
  const id = str(raw.resource_id);
  return id === null ? null : { resourceId: id, createdAt: secs(raw.created_at) };
}

// ── messages ──
export const FOLDERS = ['inbox', 'held', 'spam', 'sent', 'trash', 'archive'] as const;
export type Folder = (typeof FOLDERS)[number];
export interface MessageRow {
  /** `<mailbox id>/<message id>`: unique across mailboxes. */
  readonly key: string;
  readonly mailboxId: string;
  readonly messageId: string;
  readonly threadId: string;
  readonly folder: Folder | 'other';
  readonly from: string;
  readonly fromName: string | null;
  readonly tag: string | null;
  readonly subject: string;
  readonly snippet: string;
  readonly at: number;
  readonly size: number;
  readonly unread: boolean;
  readonly flagged: boolean;
  readonly attachments: boolean;
  readonly verified: boolean;
  readonly sendId: string | null;
  readonly trashedAt: number | null;
  /** A thread row: its message count and participants (addresses). */
  readonly count?: number;
  readonly participants?: readonly string[];
  /** Who the email went to, for the Sent list's To column (null: not known, an older mail server). */
  readonly recipients?: Recipients | null;
}

/** The API's `recipients` of a list, thread or read item, typed here until the SDK carries it; remove
 *  then. `addresses`: at most three, To first then Cc, each once; `total`: every distinct recipient; `bccOnly`: a sent
 *  email with no To or Cc, whose addresses are its Bcc. */
export interface Recipients {
  readonly addresses: readonly string[];
  readonly total: number;
  readonly bccOnly: boolean;
}
/** The item's `recipients`, read leniently: missing, null or a shape this page cannot read is "not known" (null), and
 *  never makes the row itself unreadable. */
export function parseRecipients(v: unknown): Recipients | null {
  if (!isObj(v)) return null;
  const addresses = (strList(v.addresses) ?? []).filter((a) => a !== '');
  const total = num(v.total);
  if (addresses.length === 0) return null;
  return { addresses, total: total !== null && total >= addresses.length ? Math.floor(total) : addresses.length, bccOnly: bool(v.bcc_only) === true };
}
/** A row's recipients as the Sent list shows them: the first address, how many more there are in all, and whether they
 *  are Bcc recipients; null when they are not known. */
export function recipientParts(r: Pick<MessageRow, 'recipients'>): { first: string; others: number; bcc: boolean } | null {
  const rc = r.recipients;
  if (!rc || rc.addresses.length === 0) return null;
  return { first: rc.addresses[0] ?? '', others: Math.max(0, rc.total - 1), bcc: rc.bccOnly };
}

/** Who a row is from, as people read it: a single email's sender name where known, else its address; a conversation's
 *  first participant whole, and how many others there are (`more` words it: "ada@hoody.email +2"), never a list of
 *  addresses cut in the middle of one (the list answer carries no names for them). */
export function senderText(r: Pick<MessageRow, 'from' | 'fromName' | 'participants'>, more: (first: string, others: number) => string): string {
  const p = senderParts(r);
  return p.others > 0 ? more(p.first, p.others) : p.first;
}
/** A row's sender as its two parts: the first participant (a single email: its sender's name, else address) and how many
 *  more a conversation has. */
export function senderParts(r: Pick<MessageRow, 'from' | 'fromName' | 'participants'>): { first: string; others: number } {
  if (r.participants && r.participants.length > 0) return { first: r.participants[0] ?? '', others: r.participants.length - 1 };
  return { first: r.fromName || r.from, others: 0 };
}
export function parseMessage(r: unknown): MessageRow | null {
  if (!isObj(r)) return null;
  const mb = str(r.mailbox_id), mid = str(r.message_id), tid = str(r.thread_id), from = str(r.from), subject = str(r.subject), snippet = str(r.snippet);
  // A folder this page does not know yet is `other`: the row still shows.
  const folder = oneOf(r.folder, FOLDERS) ?? (typeof r.folder === 'string' && r.folder !== '' ? 'other' : null);
  const at = secs(r.received_at), size = num(r.size);
  const unread = bool(r.unread), flagged = bool(r.flagged), att = bool(r.has_attachments), ver = bool(r.verified_hoody_sender);
  const fromName = optStr(r.from_name), tag = optStr(r.tag), sendId = optStr(r.send_id);
  if (mb === null || mid === null || tid === null || from === null || subject === null || snippet === null || folder === null || at === null || size === null) return null;
  if (unread === null || flagged === null || att === null || ver === null) return null;
  if ((r.from_name !== undefined && fromName === undefined) || (r.tag !== undefined && tag === undefined) || (r.send_id !== undefined && sendId === undefined)) return null;
  return {
    key: `${mb}/${mid}`, mailboxId: mb, messageId: mid, threadId: tid, folder, from, fromName: fromName ?? null, tag: tag ?? null, subject, snippet, at, size,
    unread, flagged, attachments: att, verified: ver, sendId: sendId ?? null, trashedAt: r.trashed_at == null ? null : secs(r.trashed_at),
    recipients: parseRecipients(r.recipients),
  };
}
export function parseThread(r: unknown): MessageRow | null {
  if (!isObj(r)) return null;
  const mb = str(r.mailbox_id), tid = str(r.thread_id), subject = str(r.subject);
  const parts = strList(r.participants);
  const count = num(r.message_count), unread = num(r.unread_count), at = secs(r.last_at), att = bool(r.has_attachments);
  if (mb === null || tid === null || subject === null || parts === null || count === null || unread === null || at === null || att === null) return null;
  if (unread > count) return null;
  return {
    key: `${mb}/${tid}`, mailboxId: mb, messageId: tid, threadId: tid, folder: 'inbox', from: parts[0] ?? '', fromName: null, tag: null, subject, snippet: '',
    at, size: 0, unread: unread > 0, flagged: false, attachments: att, verified: false, sendId: null, trashedAt: null, count, participants: parts,
  };
}

export type AuthResult = 'pass' | 'fail' | 'softfail' | 'neutral' | 'none' | 'temperror' | 'permerror';
export interface Attachment {
  readonly id: string;
  readonly filename: string;
  readonly contentType: string;
  readonly size: number;
  readonly risk: string;
  readonly inline: boolean;
}
export interface MessageDetail extends MessageRow {
  readonly to: readonly string[];
  readonly cc: readonly string[];
  readonly replyTo: string | null;
  readonly text: string;
  readonly hasHtml: boolean;
  readonly remote: number;
  readonly attachmentList: readonly Attachment[];
  readonly verdicts: { readonly spf: string; readonly dkim: string; readonly dmarc: string; readonly spam: string; readonly ai: string; readonly hook: string };
  readonly reasons: readonly string[];
  readonly headers: readonly (readonly [string, string])[] | null;
  readonly encrypted: boolean;
  readonly senderFlags: readonly string[];
  readonly codes: readonly string[];
  readonly links: readonly string[];
  readonly purgeAt: number | null;
  /** The From the server will use for a reply by this person (older API: absent). */
  readonly replyFrom?: ReplyFrom | null;
  /** The server could not work out the reply's From (it then names none): the person picks one. */
  readonly replyFromUnavailable?: boolean;
  /** The API itself confirms the "Verified Hoody sender" claim (a store's word alone is not enough). */
  readonly verifiedByApi: boolean;
  /** The formatted view is shortened (a very long email is shown in part; the original holds all of it). */
  readonly htmlClipped?: boolean;
  /** The plain text is shortened (a very long text is kept in part; the original holds all of it). */
  readonly textClipped?: boolean;
  /** The person's own address the email arrived at, when the API names it (a catch-all name has no stored address, so
   *  only this says it is theirs): a Reply all never goes back to it. Older API: absent. */
  readonly deliveredTo?: string;
}
/** Where a reply's From comes from: the address the email arrived at, a catch-all name on the owner's own domain, or the mailbox's main address. */
export interface ReplyFrom {
  readonly address: string;
  /** The stored address, or null for a catch-all name (no stored address). */
  readonly addressId: string | null;
  readonly source: 'arrival' | 'catch_all' | 'primary';
}
function parseReplyFrom(v: unknown): ReplyFrom | null | undefined {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (!isObj(v)) return undefined;
  const address = str(v.address), id = v.address_id === null ? null : str(v.address_id), source = oneOf(v.source, ['arrival', 'catch_all', 'primary'] as const);
  // An answer this page cannot read is no answer: the page then says the main address, as for an older API.
  return address === null || address === '' || (id === null && v.address_id !== null) || source === null ? undefined : { address, addressId: id, source };
}
export function parseMessageDetail(raw: unknown): MessageDetail | null {
  const base = parseMessage(raw);
  if (base === null || !isObj(raw) || !isObj(raw.verdicts)) return null;
  const to = strList(raw.to), cc = strList(raw.cc), text = str(raw.text), html = bool(raw.has_html), remote = num(raw.remote_resources), enc = bool(raw.encrypted);
  const reasons = raw.verdict_reasons === undefined ? [] : strList(raw.verdict_reasons);
  const v = raw.verdicts;
  const vs = { spf: str(v.spf), dkim: str(v.dkim), dmarc: str(v.dmarc), spam: str(v.spam), ai: str(v.ai), hook: str(v.hook) };
  if (to === null || cc === null || text === null || html === null || remote === null || enc === null || reasons === null || Object.values(vs).some((x) => x === null)) return null;
  if (!Array.isArray(raw.attachments)) return null;
  const atts: Attachment[] = [];
  for (const a of raw.attachments) {
    if (!isObj(a)) return null;
    const id = str(a.attachment_id), fn = str(a.filename), ct = str(a.content_type), size = num(a.size), risk = str(a.risk), inline = bool(a.inline);
    if (id === null || fn === null || ct === null || size === null || risk === null || inline === null) return null;
    atts.push({ id, filename: fn, contentType: ct, size, risk, inline });
  }
  // An attachment mark on the row with no attachment listed (or the other way round) contradicts itself.
  if (base.attachments && atts.length === 0) return null;
  let headers: [string, string][] | null = null;
  if (raw.headers !== undefined && raw.headers !== null) {
    if (!Array.isArray(raw.headers) || !raw.headers.every((h) => Array.isArray(h) && h.length === 2 && typeof h[0] === 'string' && typeof h[1] === 'string')) return null;
    headers = raw.headers as [string, string][];
  }
  const flags = raw.sender_flags === undefined ? [] : strList(raw.sender_flags);
  const codes = raw.codes === undefined ? [] : strList(raw.codes);
  const links = raw.links === undefined ? [] : strList(raw.links);
  if (flags === null || codes === null || links === null) return null;
  const replyTo = raw.reply_to === undefined || raw.reply_to === null ? null : str(raw.reply_to);
  const confirmed = raw.verified_hoody_sender_confirmed === undefined ? false : bool(raw.verified_hoody_sender_confirmed);
  if (confirmed === null) return null;
  const replyFrom = parseReplyFrom(raw.reply_from);
  const fromUnavailable = raw.reply_from_unavailable === undefined ? false : bool(raw.reply_from_unavailable);
  if (fromUnavailable === null) return null;
  // Present (true) only when the view is shortened; anything else reads as a whole view.
  const clipped = raw.html_clipped === true;
  const textClipped = raw.text_clipped === true;
  // An address-sized string, else none (absent on an older API; anything else is no answer, never a refusal of the email).
  const delivered = typeof raw.delivered_to === 'string' && raw.delivered_to.length >= 3 && raw.delivered_to.length <= 320 ? raw.delivered_to : undefined;
  return {
    ...base, to, cc, replyTo, verifiedByApi: base.verified && confirmed, ...(replyFrom !== undefined ? { replyFrom } : {}), ...(fromUnavailable ? { replyFromUnavailable: true } : {}), text, hasHtml: html, remote, attachmentList: atts,
    verdicts: vs as MessageDetail['verdicts'], reasons, headers, encrypted: enc, senderFlags: flags, codes, links: links.filter(isSafeLink),
    purgeAt: raw.purge_at == null ? null : secs(raw.purge_at),
    ...(clipped ? { htmlClipped: true } : {}),
    ...(textClipped ? { textClipped: true } : {}),
    ...(delivered !== undefined ? { deliveredTo: delivered } : {}),
  };
}
/** Links taken from untrusted text open only when they are http(s). */
export function isSafeLink(u: string): boolean {
  return /^https?:\/\/[^\s]+$/i.test(u);
}

export function parseViewLink(raw: unknown, origin?: string): string | null {
  if (!isObj(raw)) return null;
  const url = str(raw.url);
  // Always the base API origin's public view path (the origin the caller names, when it names one).
  if (url === null || !/^https?:\/\/[^/]+\/api\/v1\/mail\/public\/view\?t=[A-Za-z0-9._~-]+$/.test(url)) return null;
  // Only from a known origin, over https (plain http only when that origin is this machine itself, as in development).
  if (origin === undefined || new URL(url).origin !== origin) return null;
  const local = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin);
  if (!url.startsWith('https://') && !local) return null;
  return url;
}

// ── sends ──
export const SEND_STATES = ['submitting', 'held', 'queued', 'deferred', 'sent', 'partially_failed', 'bounced', 'blocked', 'failed', 'canceled'] as const;
/** A state this page does not know yet is `other`: shown in neutral words, never a broken row. */
export type SendState = (typeof SEND_STATES)[number] | 'other';
export const RECIPIENT_STATES = ['queued', 'deferred', 'sent', 'bounced', 'suppressed', 'blocked', 'canceled'] as const;
/** A known send state, `other` for any other string, null for anything else. */
function sendStateOf(v: unknown): SendState | null {
  return oneOf(v, SEND_STATES) ?? (typeof v === 'string' && v !== '' ? 'other' : null);
}
/** A known recipient state, `other` for any other string, null for anything else. */
function recipientStateOf(v: unknown): string | null {
  return oneOf(v, RECIPIENT_STATES) ?? (typeof v === 'string' && v !== '' ? 'other' : null);
}
/** The answer of a send, a reply, a forward, a cancel and the by-key read: the send and its state now (a new send is
 *  `queued` or `held`; a cancel or a later read may show any state). `unconfirmed` as in SendFound: a key sent again
 *  much later answers the send it made, which may have failed that way by then. */
export interface SendAnswer {
  readonly sendId: string;
  readonly state: SendState;
  readonly unconfirmed: boolean;
}
export function parseSendAnswer(raw: unknown): SendAnswer | null {
  if (!isObj(raw)) return null;
  const id = str(raw.send_id);
  const state = sendStateOf(raw.state);
  if (id === null || state === null || !Array.isArray(raw.recipients)) return null;
  if (raw.unconfirmed !== undefined && typeof raw.unconfirmed !== 'boolean') return null;
  return raw.recipients.every((r) => isObj(r) && recipientStateOf(r.status) !== null) ? { sendId: id, state, unconfirmed: raw.unconfirmed === true } : null;
}
/** The send-by-key lookup's answer `{send_id, state, unconfirmed, recipients}`: the send that key made, in whatever
 *  state it is now. `unconfirmed`: failed only because its relay never confirmed it (the relay may have delivered it). */
export interface SendFound {
  readonly sendId: string;
  readonly state: SendState;
  readonly unconfirmed: boolean;
}
export function parseSendFound(raw: unknown): SendFound | null {
  if (!isObj(raw)) return null;
  const id = str(raw.send_id), state = sendStateOf(raw.state);
  if (id === null || state === null || (raw.recipients !== undefined && !Array.isArray(raw.recipients))) return null;
  if (raw.unconfirmed !== undefined && typeof raw.unconfirmed !== 'boolean') return null;
  return { sendId: id, state, unconfirmed: raw.unconfirmed === true };
}
/** A send whose fate is not known: failed unconfirmed (it may have gone). Never a send that did not go: its key and its
 *  hold stay, the draft is never given back as unsent, and nothing calls it unsent or offers it to be sent again (that
 *  could deliver it twice). */
export const sendUnknown = (f: Pick<SendFound, 'state' | 'unconfirmed'>): boolean => f.state === 'failed' && f.unconfirmed;

// ── bulk ──
export const BATCH_ACTIONS = ['read', 'unread', 'archive', 'spam', 'not_spam', 'trash', 'restore', 'delete_forever'] as const;
export type BatchAction = (typeof BATCH_ACTIONS)[number];
/** At most this many messages per batch call (the API's own bound). */
export const BATCH_MAX = 500;
export interface BatchItemResult {
  readonly mailboxId: string;
  readonly messageId: string;
  /** `ok`, or why this message was not changed (`not_found`, `not_allowed`, `mailbox_not_active`, `failed`, …). */
  readonly result: string;
}
/** The batch answer: one result per message sent. Any result but `ok` is a message that was not changed. */
export function parseBatchResult(raw: unknown): readonly BatchItemResult[] | null {
  if (!isObj(raw) || !Array.isArray(raw.items)) return null;
  const out: BatchItemResult[] = [];
  for (const r of raw.items) {
    if (!isObj(r)) return null;
    const mb = str(r.mailbox_id), mid = str(r.message_id), result = str(r.result);
    if (mb === null || mid === null || result === null) return null;
    out.push({ mailboxId: mb, messageId: mid, result });
  }
  return out;
}
/** Who may run a bulk action: read and unread need the read permission and edit rights on the mailbox; moving needs
 *  manage and edit rights; trash, restore and delete forever need manage and delete rights. */
export function batchNeeds(action: ListAction): { readonly perm: 'read' | 'manage'; readonly role: 'edit' | 'delete' } {
  return {
    perm: action === 'read' || action === 'unread' ? 'read' : 'manage',
    role: action === 'trash' || action === 'restore' || action === 'delete_forever' ? 'delete' : 'edit',
  };
}
/** What the list's bulk bar can do: the batch call's actions, and Move to Inbox (Archive's way back). The batch call
 *  has no move to the Inbox, so that one is sent as each message's own folder change. */
export type ListAction = BatchAction | 'inbox';

// ── the reader's conversation ──
/** The email a conversation opens on: the one asked for (?m=), else the newest in the folder it was opened from (the
 *  Sent folder opens the person's own email, Trash the deleted one), else the newest of all. `msgs` are oldest first. */
export function openedMessage<M extends Pick<MessageRow, 'messageId' | 'folder'>>(msgs: readonly M[], folder: Folder | undefined, picked: string | undefined): M | undefined {
  const asked = picked === undefined ? undefined : msgs.find((m) => m.messageId === picked);
  if (asked) return asked;
  const inFolder = folder === undefined ? [] : msgs.filter((m) => m.folder === folder);
  return inFolder[inFolder.length - 1] ?? msgs[msgs.length - 1];
}
/** The unread emails a conversation marks read when it opens: those of the folder it was opened from (the conversation
 *  as the list showed it, its unread count included), never the open one (it marks itself). */
export function unreadInFolder<M extends Pick<MessageRow, 'messageId' | 'folder' | 'unread'>>(msgs: readonly M[], folder: Folder | undefined, openId: string | undefined): M[] {
  return msgs.filter((m) => m.unread && m.messageId !== openId && (folder === undefined || m.folder === folder));
}

// ── report and sender facts ──
/** What a report says a message is (`not_spam` is the Spam folder's own report). */
export const REPORT_KINDS = ['spam', 'phishing', 'malware', 'other'] as const;
export type ReportKind = (typeof REPORT_KINDS)[number] | 'not_spam';
export const REPORT_NOTE_MAX = 500;
/** The domain of an address: what follows its last `@` (a quoted local part may hold one too). */
export function domainOfAddress(address: string): string {
  return address.slice(address.lastIndexOf('@') + 1);
}
export const SENDER_FLAGS = ['brand_non_hoody', 'display_name_mismatch', 'dmarc_fail', 'first_contact'] as const;
export type SenderFlag = (typeof SENDER_FLAGS)[number];
/** The sender warnings a message earned, most serious first; a flag this page does not know is left out. */
export function senderWarnings(flags: readonly string[]): readonly SenderFlag[] {
  return SENDER_FLAGS.filter((f) => flags.includes(f));
}
/** An attachment's risk as the page marks it: none gets no mark, low a caution, high a warning; an unknown value a caution. */
export function attachmentRisk(risk: string): 'caution' | 'warning' | null {
  return risk === 'none' ? null : risk === 'high' ? 'warning' : 'caution';
}
/** A mailbox's own name compared as the server compares it: trimmed, lower case, and without a `+tag`. */
export const plainAddress = (a: string): string => {
  const n = a.trim().toLowerCase();
  const at = n.lastIndexOf('@'), plus = n.indexOf('+');
  return plus > 0 && at > plus ? `${n.slice(0, plus)}${n.slice(at)}` : n;
};
/** Who a reply goes to, worked out the way the server does it: the Reply-To (else the sender) leads; a Reply all adds
 *  every To and Cc address that is not one of the mailbox's own (a +tag form of one included), each address once, To
 *  before Cc. Under reply-only sending a reply goes to the sender alone. The composer shows exactly this. */
export function replyRecipients(
  m: Pick<MessageDetail, 'from' | 'replyTo' | 'to' | 'cc'>, o: { all: boolean; replyOnly: boolean; own: ReadonlySet<string> },
): { to: string[]; cc: string[] } {
  const seen = new Set<string>();
  const take = (list: string[], a: string): void => {
    const k = a.trim().toLowerCase();
    if (k === '' || seen.has(k)) return;
    seen.add(k);
    list.push(a.trim());
  };
  const to: string[] = [], cc: string[] = [];
  // A Reply-To of only spaces is none: the reply goes to the sender.
  take(to, o.replyOnly ? m.from : (m.replyTo?.trim() || m.from));
  if (o.all && !o.replyOnly) {
    const own = (a: string): boolean => o.own.has(a.trim().toLowerCase()) || o.own.has(plainAddress(a));
    for (const a of m.to) if (!own(a)) take(to, a);
    for (const a of m.cc) if (!own(a)) take(cc, a);
  }
  return { to, cc };
}
/** Bidi control characters: shown inside a name they could reorder the text around it. */
const BIDI_CONTROLS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu;
/** A file name as it is shown: its bidi controls removed (any comparison keeps the name as it came). */
export function shownFileName(raw: string): string {
  return raw.replace(BIDI_CONTROLS, '');
}

/** The mailbox a new email goes from before the person picks one. A session limited to one realm never reads the
 *  account: the mailbox marked default, else the first that can send. Otherwise the account's default when it can send
 *  from it, else the one marked default, else the first. While the account read is out the choice is only shown, never
 *  kept (`settled` false), so a later answer can still name the default. When that read failed and more than one
 *  mailbox can send, none is picked: the From field asks. */
export function composeMailbox(
  usable: readonly { readonly id: string; readonly isDefault: boolean }[],
  o: { realmLimited: boolean; account: { readonly defaultMailboxId: string | null } | undefined; accountFailed: boolean },
): { id: string | undefined; settled: boolean } {
  const marked = usable.find((m) => m.isDefault)?.id;
  if (o.realmLimited) return { id: marked ?? usable[0]?.id, settled: true };
  if (o.account) {
    const dflt = o.account.defaultMailboxId;
    return { id: (dflt != null && usable.some((m) => m.id === dflt) ? dflt : undefined) ?? marked ?? usable[0]?.id, settled: true };
  }
  if (o.accountFailed) return { id: usable.length === 1 ? usable[0]?.id : undefined, settled: true };
  return { id: marked ?? usable[0]?.id, settled: false };
}

/** A send refused for a daily count: which count (the account's or the mailbox's), the mailbox it went from, how many
 *  recipients it had and the day it was refused on. */
export interface DailyCapHit {
  readonly scope: 'account' | 'mailbox';
  readonly mb: string;
  readonly n: number;
  readonly day: number | null;
  /** The count refused is the person's own account count (their own mailbox's account, or their own count read again
   *  after a send from a shared mailbox): it stops every mailbox their own count applies to, not only `mb`. */
  readonly caller?: boolean;
}
/** Whether a refused daily count still stops this draft: the same day, at least as many recipients (each recipient takes
 *  one from the count, so fewer may still fit), and the same mailbox, or any mailbox the person's own count applies to
 *  (`actorLimits`) when the refused count was their own account's. Another owner's count stays on its own mailbox: the
 *  person can switch to another one. */
export function capStillHit(hit: DailyCapHit | null, now: { mb: string | undefined; n: number; day: number | null; actorLimits?: boolean }): boolean {
  return hit !== null && (hit.mb === now.mb || (hit.caller === true && now.actorLimits === true)) && hit.day === now.day && now.n >= hit.n;
}
/** What a fresh read of the person's own usage says about a daily-count refusal: 'clear' (the person's own count that
 *  was refused takes the draft again), 'caller' (the person's own account count is used up: it stops every mailbox it
 *  applies to), or 'keep' (another owner's count, or one the person cannot see: it stays on the refused mailbox for the
 *  day). A shared mailbox's refusal once read as the person's own count (`caller`) clears on room like their own.
 *  `owned`: the draft went from the person's own mailbox; `actorLimits`: the person's own counts applied to it. */
export function capAfterRead(
  hit: Pick<DailyCapHit, 'scope' | 'n' | 'caller'> & { readonly owned: boolean; readonly actorLimits: boolean },
  fresh: { readonly sends: UsageItem | undefined; readonly mbUse: Pick<MailboxUse, 'sendsToday' | 'sendsMax'> | undefined },
): 'clear' | 'caller' | 'keep' {
  const fits = (r: ReturnType<typeof sendRoom>) => r.left !== null && !r.full && !r.short;
  if (hit.scope === 'mailbox') {
    // A mailbox's own count is told only for the person's own mailboxes.
    if (!hit.owned || fresh.mbUse === undefined || fresh.mbUse.sendsMax <= 0) return 'keep';
    return fits(sendRoom(undefined, fresh.mbUse, hit.n)) ? 'clear' : 'keep';
  }
  // The account's count: on the person's own mailbox it is theirs whatever the read says; a count not told stays.
  if (!hit.actorLimits || fresh.sends?.used === undefined) return hit.owned ? 'caller' : 'keep';
  const room = fits(sendRoom(fresh.sends, undefined, hit.n));
  // The person's own count was the refusal (their own mailbox, or a shared one whose earlier read showed their count
  // used up): room now clears it, as on reset.
  if (hit.owned || hit.caller === true) return room ? 'clear' : 'caller';
  // A shared mailbox never read as the person's count: used up now, it is theirs ('caller'); room in it means the
  // owner's count was refused, so the refusal stays on that mailbox alone.
  return room ? 'keep' : 'caller';
}
/** Whether the day's count cannot take this draft: each recipient takes one, and a send has at least one. */
export function sendsWontFit(sends: UsageItem | undefined, nRcpt: number): boolean {
  const max = sends?.effectiveMax ?? sends?.max;
  return sends?.used !== undefined && max !== undefined && sends.used + Math.max(1, nRcpt) > max;
}
/** Today's room for a draft of `nRcpt` recipients on the owner's own counts: the account's and the sending mailbox's
 *  (a mailbox count of 0 is no count; a count not known takes no part). `left` is what the tighter count still takes and
 *  `scope` names it; `full` when it takes nothing more, `short` when some sends are left but fewer than the draft's
 *  recipients (each takes one, a send at least one). */
export function sendRoom(
  sends: UsageItem | undefined, mbUse: Pick<MailboxUse, 'sendsToday' | 'sendsMax'> | undefined, nRcpt: number,
): { readonly left: number | null; readonly scope: 'account' | 'mailbox' | null; readonly full: boolean; readonly short: boolean } {
  const max = sends?.effectiveMax ?? sends?.max;
  const account = sends?.used !== undefined && max !== undefined ? Math.max(0, max - sends.used) : null;
  const mailbox = mbUse !== undefined && mbUse.sendsMax > 0 ? Math.max(0, mbUse.sendsMax - mbUse.sendsToday) : null;
  const scope = account === null && mailbox === null ? null : mailbox === null || (account !== null && account <= mailbox) ? 'account' : 'mailbox';
  const left = scope === 'account' ? account : scope === 'mailbox' ? mailbox : null;
  const full = left !== null && left <= 0;
  return { left, scope, full, short: left !== null && !full && Math.max(1, nRcpt) > left };
}
/** The daily count a send-limit refusal names (`limit`, kept from its data): the mailbox's own, else the account's (the
 *  count checked first, and the one assumed when the refusal names none). */
export function capScope(limit: readonly string[] | undefined): 'account' | 'mailbox' {
  return limit?.[0] === 'sends_per_mailbox_per_day' ? 'mailbox' : 'account';
}

/** The address an email arrived at (`delivered_to`), in its plain form, when a Reply all leaves it out: only a name on
 *  the account's own subdomain or on one of its custom domains with the catch-all on (a catch-all name is no stored
 *  address, so it is told this way). Any other address the email arrived at stays in the Reply all, as before. */
export function catchAllArrival(
  deliveredTo: string | null | undefined, own: { readonly subdomains: readonly (string | null | undefined)[]; readonly domains: readonly Pick<Domain, 'name' | 'catchAll'>[] | undefined },
): string | null {
  if (!deliveredTo) return null;
  const plain = plainAddress(deliveredTo);
  const domain = plain.slice(plain.lastIndexOf('@') + 1);
  if (domain === '' || !plain.includes('@')) return null;
  const ours = own.subdomains.some((s) => typeof s === 'string' && s.toLowerCase() === domain)
    || (own.domains ?? []).some((d) => d.catchAll === true && d.name.toLowerCase() === domain);
  return ours ? plain : null;
}
/** Where an email reached the person (the list's To column, and "to …" under the reader's From): one of the mailbox's own
 *  addresses, or a made-up name on one of the person's catch-all domains (`catchAll`: no stored address). */
export interface Arrival {
  readonly address: string;
  readonly catchAll: boolean;
}
/** The person's own places an email can reach them: the mailbox's stored addresses (lower case) and the domains whose
 *  catch-all is on (the account's subdomain while its catch-all is on, and every custom domain with the catch-all on). */
export interface ArrivalOwn {
  readonly stored: ReadonlySet<string>;
  readonly catchAllDomains: readonly (string | null | undefined)[];
}
/** The first address of `addresses` (To before Cc, as given) that is the person's own: a stored address, or the +tag form
 *  of one, comes first; else a name on a catch-all domain, in its plain form. None: null (a Bcc to the person, or an
 *  address past the ones given). */
/** An address without its +tag, its case kept ("Shop+Orders@x" is "Shop@x"). */
const untagged = (a: string): string => {
  const at = a.lastIndexOf('@'), plus = a.indexOf('+');
  return plus > 0 && at > plus ? `${a.slice(0, plus)}${a.slice(at)}` : a;
};
export function arrivalOf(addresses: readonly string[], own: ArrivalOwn): Arrival | null {
  for (const a of addresses) {
    const k = a.trim().toLowerCase();
    // Said without its +tag (the list's Tag column and the reader's tag already say it), in the case it came in.
    if (k !== '' && (own.stored.has(k) || own.stored.has(plainAddress(k)))) return { address: untagged(a.trim()), catchAll: false };
  }
  const domains = new Set(own.catchAllDomains.filter((d): d is string => typeof d === 'string' && d !== '').map((d) => d.toLowerCase()));
  for (const a of addresses) {
    const plain = plainAddress(a);
    const at = plain.lastIndexOf('@');
    if (at > 0 && domains.has(plain.slice(at + 1))) return { address: plain, catchAll: true };
  }
  return null;
}
/** Whether the arrival is said: the email came through a catch-all, or it reached an address other than the mailbox's
 *  main one (an alias). The main address, or a +tag form of it, says nothing new; a mailbox with no main address (null)
 *  has only other addresses. The caller passes the main address only once the mailbox is known. */
export const arrivalShown = (a: Arrival | null, main: string | null): a is Arrival =>
  a !== null && (a.catchAll || main === null || plainAddress(a.address) !== plainAddress(main));
/** Whether a Reply all reaches anyone a Reply does not: another To or Cc address that is not one of the mailbox's own
 *  (`own`, lower case). On an email to the mailbox alone the two go to the same person, so Reply all is not offered. */
export function replyAllAdds(m: Pick<MessageDetail, 'from' | 'replyTo' | 'to' | 'cc'>, own: ReadonlySet<string>): boolean {
  const r = replyRecipients(m, { all: true, replyOnly: false, own });
  return r.to.length + r.cc.length > 1;
}

// ── file names ──
/** Where a saved name is cut: the same as the Hub's own file saving. */
const SAVED_NAME_MAX = 120;
/** Extensions the store rates high / low (the same lists as its attachment rule). */
const HIGH_EXT = new Set(['exe', 'scr', 'com', 'bat', 'cmd', 'pif', 'msi', 'msp', 'mst', 'jar', 'js', 'jse', 'vbs', 'vbe', 'wsf', 'wsh', 'ws', 'wsc', 'ps1', 'ps1xml', 'ps2', 'psc1', 'psm1', 'hta', 'cpl', 'lnk', 'reg', 'dll', 'sys', 'iso', 'img', 'vhd', 'vhdx', 'docm', 'xlsm', 'pptm', 'dotm', 'xltm', 'xlam', 'ppam', 'potm', 'ppsm', 'sldm', 'xll', 'inf', 'scf', 'url', 'application', 'gadget', 'msc', 'appx', 'appxbundle', 'msix', 'msixbundle', 'chm', 'apk', 'app', 'sh', 'command', 'elf', 'run', 'bin', 'dmg', 'pkg', 'ace', 'one', 'xlm', 'slk', 'iqy', 'settingcontent-ms']);
const LOW_EXT = new Set(['zip', 'rar', '7z', 'gz', 'tgz', 'tar', 'bz2', 'xz', 'cab', 'arj', 'lzh', 'z', 'html', 'htm', 'xhtml', 'shtml', 'mht', 'mhtml', 'svg', 'svgz', 'xml', 'pdf', 'rtf', 'doc', 'xls', 'ppt', 'eml', 'msg']);
/** The one name a file is judged and saved by: letters, marks and digits of any script, dots, spaces, underscores and
 *  dashes (control, path, bidi and zero-width characters and anything else are dropped, as the Hub's own file saving
 *  drops them), no leading or trailing dots or spaces, at most 120 characters with the stem cut and the last extension
 *  kept. `suffix` (".eml") is always the end. A stem that was all removed keeps its extension on `fallback`
 *  ("???.pdf" is `download.pdf`); nothing left gives `fallback`. */
export function savedFileName(raw: string, fallback = 'download', suffix = ''): string {
  const kept = raw.replace(/[^\p{L}\p{M}\p{N}._ -]/gu, '').replace(/[. ]+$/, '');
  const bare = /^[. ]*\.([^. ][^.]*)$/u.exec(kept);
  const clean = Array.from(bare ? `${fallback}.${bare[1]}` : kept.replace(/^[. ]+/, ''));
  const tidy = (x: string[]): string => x.join('').replace(/[. ]+$/, '');
  if (suffix !== '') return `${tidy(clean.slice(0, SAVED_NAME_MAX - suffix.length)) || fallback}${suffix}`;
  if (clean.length <= SAVED_NAME_MAX) return clean.join('') || fallback;
  const dot = clean.lastIndexOf('.');
  const ext = dot > 0 ? clean.slice(dot) : [];
  // An extension too long to keep (nothing sensible follows the last dot) is cut with the rest.
  if (ext.length === 0 || ext.length > 40) return tidy(clean.slice(0, SAVED_NAME_MAX)) || fallback;
  return `${tidy(clean.slice(0, dot).slice(0, SAVED_NAME_MAX - ext.length)) || fallback}${ext.join('')}`;
}
/** An attachment as the page marks and saves it: the name it will be saved under, and the stricter of the store's
 *  rating and the rating of that saved name's extension (so a name the store read differently is never rated lighter). */
export function attachmentMark(rawName: string, risk: string): { name: string; risk: 'caution' | 'warning' | null } {
  const name = savedFileName(rawName);
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '';
  // The lists name ASCII extensions only. A last extension with a letter outside ASCII (".jſ", ".pıf": a letter a system
  // may fold to its ASCII twin when it opens the file) is never rated as nothing: it warns.
  const own = HIGH_EXT.has(ext) || /[^\u0000-\u007f]/.test(ext) ? 'warning' : LOW_EXT.has(ext) ? 'caution' : null;
  const theirs = attachmentRisk(risk);
  return { name, risk: own === 'warning' || theirs === 'warning' ? 'warning' : own ?? theirs };
}

export interface SendRecipient {
  readonly idx: number;
  readonly role: 'to' | 'cc' | 'bcc' | 'other';
  readonly address: string | null;
  readonly domain: string;
  readonly status: string;
  readonly internal: boolean;
  readonly code: string | null;
  readonly nextAttemptAt: number | null;
}
export interface Send {
  readonly id: string;
  readonly mailboxId: string;
  readonly state: SendState;
  readonly recipients: readonly SendRecipient[];
  readonly createdAt: number | null;
  readonly blockReason: string | null;
  /** Failed only because the mail servers' answer was lost: it may have gone (`sendUnknown`). A list row does not say it. */
  readonly unconfirmed: boolean;
}
export function parseSend(raw: unknown): Send | null {
  if (!isObj(raw)) return null;
  const id = str(raw.id ?? raw.send_id), mb = str(raw.mailbox_id);
  const state = sendStateOf(raw.state);
  if (id === null || mb === null || state === null) return null;
  const rs: SendRecipient[] = [];
  if (raw.recipients !== undefined) {
    if (!Array.isArray(raw.recipients)) return null;
    for (const r of raw.recipients) {
      if (!isObj(r)) return null;
      const idx = num(r.idx), role = oneOrOther(r.role, ['to', 'cc', 'bcc'] as const), domain = str(r.domain), status = recipientStateOf(r.status);
      const ra = nullable(r.address, str), code = nullable(r.smtp_enhanced, str), next = nullable(r.next_attempt_at, secs);
      const internal = r.internal === undefined ? false : bool(r.internal);
      if (idx === null || role === null || domain === null || status === null) return null;
      if (ra === undefined || code === undefined || next === undefined || internal === null) return null;
      rs.push({
        idx, role, domain, status, address: ra, internal,
        code, nextAttemptAt: next,
      });
    }
  }
  // A roll-up of "sent" with a recipient still deferred contradicts itself.
  if (state === 'sent' && rs.some((r) => r.status === 'deferred' || r.status === 'queued')) return null;
  // A list row has no block reason; the detail read has it (null when nothing blocked).
  const createdAt = nullable(raw.created_at, secs), blockReason = nullable(raw.block_reason, str);
  if (createdAt === undefined || blockReason === undefined) return null;
  if (raw.unconfirmed !== undefined && typeof raw.unconfirmed !== 'boolean') return null;
  return { id, mailboxId: mb, state, recipients: rs, createdAt, blockReason, unconfirmed: raw.unconfirmed === true };
}
/** The page's sentence key for a send's block reason (`<by>:<reason_code>`, or the bare code), or null when it has none
 *  (the reason is then shown as the API gives it). */
export function blockedKey(reason: string | null | undefined): 'send.blocked.ai_filter_quota' | null {
  if (!reason) return null;
  const code = reason.includes(':') ? reason.slice(reason.indexOf(':') + 1) : reason;
  return code === 'ai_filter_quota' ? 'send.blocked.ai_filter_quota' : null;
}
export function sendTone(s: SendState): 'ok' | 'warn' | 'danger' | 'neutral' | 'info' {
  switch (s) {
    case 'sent': return 'ok';
    case 'deferred': case 'partially_failed': case 'held': return 'warn';
    case 'bounced': case 'blocked': case 'failed': return 'danger';
    case 'queued': case 'submitting': return 'info';
    default: return 'neutral';
  }
}
/** A send is still moving: the status re-reads every 30 s. */
export const sendMoving = (s: SendState): boolean => s === 'queued' || s === 'deferred' || s === 'submitting' || s === 'held';
/** Whether every recipient delivered into a Hoody mailbox ("Delivered" rather than "Sent"). */
export const deliveredInternally = (s: Send): boolean => s.state === 'sent' && s.recipients.length > 0 && s.recipients.every((r) => r.internal || r.status === 'suppressed');

// ── domains ──
/** Every state the domain reads answer (a removed domain is never listed or read). */
export const DOMAIN_STATES = ['pending_proof', 'review', 'verified', 'active', 'failing', 'lost', 'suspended'] as const;
export type DomainState = (typeof DOMAIN_STATES)[number];
/** The states in which a custom domain routes mail: new addresses may go on it. */
export const ROUTING_DOMAIN_STATES: readonly (DomainState | 'other')[] = ['verified', 'active', 'failing'];
/** What the last check found for one kind of record. */
export type CheckState = 'ok' | 'missing' | 'unknown';
const CHECK_STATES: readonly CheckState[] = ['ok', 'missing', 'unknown'];
export interface DnsRecord {
  readonly step: 'prove' | 'receive' | 'sign' | 'send';
  readonly type: string;
  readonly name: string;
  readonly value: string;
  /** MX only: the record's priority. */
  readonly priority?: number;
  /** Whether the last check found this exact value: null before any check. */
  readonly ok: boolean | null;
}
export interface Domain {
  readonly id: string;
  readonly name: string;
  /** A state this page does not know reads as 'other' (shown as such; nothing is offered on it). */
  readonly state: DomainState | 'other';
  readonly reduced: boolean;
  readonly mxState?: CheckState | 'other';
  readonly dkimState?: CheckState | 'other';
  readonly catchAll?: boolean;
  readonly catchAllMailboxId?: string | null;
  readonly lastCheckAt?: number | null;
  readonly nextCheckAt?: number | null;
  readonly records?: readonly DnsRecord[];
}
const RECORD_STEP: Readonly<Record<string, DnsRecord['step']>> = { proof: 'prove', mx: 'receive', dkim: 'sign' };
/** A DNS value as the check compares it: a TXT value exactly (only the outer spaces dropped, its case kept); a
 *  hostname (MX, CNAME) in lower case with no final dot. */
const dnsNorm = (type: string, s: string): string => (type.toUpperCase() === 'TXT' ? s.trim() : s.trim().toLowerCase().replace(/\.$/, ''));
export function parseDomain(raw: unknown): Domain | null {
  if (!isObj(raw)) return null;
  const id = str(raw.id), name = str(raw.name);
  const state = oneOrOther(raw.state, DOMAIN_STATES);
  if (id === null || name === null || state === null) return null;
  // The reduced view (a realm host): name and state only.
  if (!('catch_all_enabled' in raw)) return { id, name, state, reduced: true };
  // The owner's reduced view (a realm host): the catch-all fields beside name and state, and no checks or records.
  if (!('mx_state' in raw) && !('dkim_state' in raw)) {
    const on = bool(raw.catch_all_enabled), to = raw.catch_all_mailbox_id === null ? null : str(raw.catch_all_mailbox_id);
    if (on === null || (raw.catch_all_mailbox_id !== null && to === null)) return null;
    return { id, name, state, reduced: true, catchAll: on, catchAllMailboxId: to };
  }
  const ca = bool(raw.catch_all_enabled);
  const mx = oneOrOther(raw.mx_state, CHECK_STATES), dkim = oneOrOther(raw.dkim_state, CHECK_STATES);
  if (ca === null || mx === null || dkim === null) return null;
  const target = raw.catch_all_mailbox_id === null ? null : str(raw.catch_all_mailbox_id);
  if (raw.catch_all_mailbox_id !== null && target === null) return null;
  const last = nullable(raw.last_check_at, secs), nextCheck = nullable(raw.next_check_at, secs);
  if (last === undefined || nextCheck === undefined) return null;
  const out: { -readonly [K in keyof Domain]: Domain[K] } = {
    id, name, state, reduced: false, mxState: mx, dkimState: dkim, catchAll: ca, catchAllMailboxId: target,
    lastCheckAt: last, nextCheckAt: nextCheck,
  };
  const recs = raw.dns_records;
  if (recs !== undefined) {
    if (!Array.isArray(recs)) return null;
    const list: DnsRecord[] = [];
    for (const r of recs) {
      if (!isObj(r)) return null;
      const kind = str(r.record), type = str(r.type), n = str(r.name), value = str(r.value);
      if (kind === null || type === null || n === null || value === null) return null;
      const pr = r.priority === undefined ? undefined : num(r.priority);
      if (pr === null) return null;
      // What the last check saw at this name: a list of values, or null before any check.
      const seen = r.observed === null || r.observed === undefined ? null : strList(r.observed);
      if (r.observed !== null && r.observed !== undefined && seen === null) return null;
      const ok = seen === null ? null : seen.some((v) => dnsNorm(type, v) === dnsNorm(type, value));
      list.push({ step: RECORD_STEP[kind] ?? 'send', type, name: n, value, ...(pr !== undefined ? { priority: pr } : {}), ok });
    }
    out.records = list;
  }
  return out;
}
/** A setup step's state: 'done', 'now' (the person's to do), 'wait' (Hoody's to do), 'later' (after that), 'unknown'. */
export type DomainStepState = 'done' | 'now' | 'wait' | 'later' | 'unknown';
/** Every step's state of a domain at once, by step. */
export function domainStepStates(d: Domain): Record<DnsRecord['step'], DomainStepState> {
  return { prove: domainStepState(d, 'prove'), receive: domainStepState(d, 'receive'), sign: domainStepState(d, 'sign'), send: domainStepState(d, 'send') };
}
/** One setup step's state: proof is done once the domain routes; mail and signing once their whole check passed. A
 *  domain under review waits on Hoody support: its proof is theirs to settle (wait), and a record step not done yet
 *  comes after that (later), so nothing reads as the person's to do meanwhile. A lost domain (someone else proved it)
 *  is retired and a new check changes nothing: no step is the person's to do (later), none opens by itself. */
export function domainStepState(d: Domain, step: DnsRecord['step']): DomainStepState {
  if (step === 'prove') return ROUTING_DOMAIN_STATES.includes(d.state) || d.state === 'suspended' ? 'done' : d.state === 'review' ? 'wait' : d.state === 'lost' ? 'later' : 'now';
  const st = step === 'receive' ? d.mxState : step === 'sign' ? d.dkimState : undefined;
  if (st === 'ok') return 'done';
  if (st === 'unknown' || st === 'other') return 'unknown';
  const rs = (d.records ?? []).filter((r) => r.step === step);
  if (st === undefined && rs.length > 0 && rs.every((r) => r.ok === true)) return 'done';
  return d.state === 'review' || d.state === 'lost' ? 'later' : 'now';
}

// ── webhooks ──
/** `incoming` sees mail after it is stored, `incoming_strict` decides before, `presend` decides before a send leaves. */
export const HOOK_KINDS = ['incoming', 'incoming_strict', 'presend'] as const;
export type HookKind = (typeof HOOK_KINDS)[number];
export const HOOK_TARGETS = ['external', 'computer'] as const;
export const HOOK_ON_TIMEOUT = ['spam', 'tempfail'] as const;
export type HookOnTimeout = (typeof HOOK_ON_TIMEOUT)[number];
export const HOOK_STATES = ['active', 'paused', 'failing'] as const;
/** Only the deciding kinds wait for an answer, so only they have a timeout choice. */
export const hookDecides = (k: HookKind | 'other'): boolean => k === 'incoming_strict' || k === 'presend';
export interface Hook {
  readonly id: string;
  readonly kind: HookKind | 'other';
  /** `other`: a target this page does not know yet; shown, not editable here. */
  readonly targetKind: (typeof HOOK_TARGETS)[number] | 'other';
  readonly url: string | null;
  readonly computerId: string | null;
  readonly port: number | null;
  readonly path: string | null;
  readonly mailboxIds: readonly string[];
  readonly timeoutMs: number;
  readonly onTimeout: HookOnTimeout | 'other';
  readonly state: (typeof HOOK_STATES)[number] | 'other';
  readonly pauseReason: string | null;
  readonly failStreak: number;
  readonly secretLast4: string | null;
}
export function parseHook(r: unknown): Hook | null {
  if (!isObj(r)) return null;
  const id = str(r.id), kind = oneOrOther(r.kind, HOOK_KINDS), tk = oneOrOther(r.target_kind, HOOK_TARGETS);
  const state = oneOrOther(r.state, HOOK_STATES), to = num(r.timeout_ms), ot = oneOrOther(r.on_timeout, HOOK_ON_TIMEOUT);
  const mbs = strList(r.mailbox_ids);
  if (id === null || kind === null || tk === null || state === null || to === null || ot === null || mbs === null) return null;
  const url = r.url == null ? null : str(r.url), cid = r.computer_id == null ? null : str(r.computer_id);
  if ((r.url != null && url === null) || (r.computer_id != null && cid === null)) return null;
  // An outside hook without its URL, or a computer hook without its computer, contradicts itself.
  if ((tk === 'external' && url === null) || (tk === 'computer' && cid === null)) return null;
  const fs = num(r.fail_streak), port = nullable(r.port, num), path = nullable(r.path, str), why = nullable(r.pause_reason, str), last4 = nullable(r.secret_last4, str);
  if (fs === null || port === undefined || path === undefined || why === undefined || last4 === undefined) return null;
  return { id, kind, targetKind: tk, url, computerId: cid, port, path, mailboxIds: mbs, timeoutMs: to, onTimeout: ot, state, pauseReason: why, failStreak: fs, secretLast4: last4 };
}
/** What a hook edit form holds. */
export interface HookDraft {
  readonly target: (typeof HOOK_TARGETS)[number];
  readonly url: string;
  readonly computer: string | undefined;
  readonly port: number;
  readonly path: string;
  readonly mailboxIds: readonly string[];
  readonly timeoutMs: number;
  readonly onTimeout: HookOnTimeout;
}
const sameIds = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x) => b.includes(x));
/** The PATCH body of a hook edit: only the fields that changed, so a timeout-only edit carries no target or mailboxes
 *  (those can ask for the second factor). A changed target is sent whole, with its kind. Empty when nothing changed. */
export function hookPatch(before: Hook, after: HookDraft): Record<string, unknown> {
  const p: Record<string, unknown> = {};
  const targetMoved = after.target !== before.targetKind || (after.target === 'external'
    ? after.url !== (before.url ?? '')
    : after.computer !== (before.computerId ?? undefined) || after.port !== before.port || after.path !== (before.path ?? '/'));
  if (targetMoved) Object.assign(p, after.target === 'external' ? { target_kind: 'external', url: after.url } : { target_kind: 'computer', computer_id: after.computer, port: after.port, path: after.path });
  if (!sameIds(after.mailboxIds, before.mailboxIds)) p.mailbox_ids = [...after.mailboxIds];
  if (hookDecides(before.kind)) {
    if (after.timeoutMs !== before.timeoutMs) p.timeout_ms = after.timeoutMs;
    if (after.onTimeout !== before.onTimeout) p.on_timeout = after.onTimeout;
  }
  return p;
}
/** Whether a hook edit widens the hook (a new target, or a mailbox added; an empty list means every mailbox): the API
 *  then wants the send right as well as manage. Narrowing and timeout edits need manage only. */
export function hookPatchWidens(before: Hook, patch: Record<string, unknown>): boolean {
  if ('target_kind' in patch) return true;
  const next = patch.mailbox_ids as readonly string[] | undefined;
  if (!next) return false;
  if (next.length === 0) return before.mailboxIds.length !== 0;
  return before.mailboxIds.length !== 0 && next.some((id) => !before.mailboxIds.includes(id));
}
/** Whether a forwarding rule edit widens what is forwarded, as the server decides it: a rule turned active, a
 *  destination added, or the filter loosened from allowlist_only to passed_checks. Those also need the send right and a
 *  plan with forwarding; narrowing needs manage only. */
export function ruleEditWidens(stored: { state: string; filter: string; destination_ids: readonly string[] }, next: { state?: string; filter?: string; destination_ids?: readonly string[]; mode?: string }): boolean {
  if (next.state === 'active' && stored.state !== 'active') return true;
  if (next.filter === 'passed_checks' && stored.filter === 'allowlist_only') return true;
  return next.destination_ids !== undefined && next.destination_ids.some((d) => !stored.destination_ids.includes(d));
}
/** The named patch fields as a hook read shows them, in the patch's own form (the field proof of an edit compares a
 *  mark of these with a mark of the patch; mailbox lists in a fixed order). */
export function hookFields(h: Hook, keys: readonly string[]): Record<string, unknown> {
  const all: Record<string, unknown> = {
    target_kind: h.targetKind, url: h.url, computer_id: h.computerId, port: h.port, path: h.path ?? '/', mailbox_ids: [...h.mailboxIds].sort(), timeout_ms: h.timeoutMs, on_timeout: h.onTimeout,
  };
  return Object.fromEntries(keys.map((k) => [k, all[k]]));
}
/** A patch in that same form: keys in order, mailbox lists sorted. */
export const patchCanon = (p: Record<string, unknown>): string =>
  JSON.stringify(Object.keys(p).sort().map((k) => [k, Array.isArray(p[k]) ? [...(p[k] as string[])].sort() : p[k]]));
/** A delivery's outcome; `pending` until the target answered (a test starts pending). `skipped_dns`: Hoody's own name
 *  lookup failed. An address Hoody refuses to call is a `connect_error`: the API does not tell the two apart. */
export const HOOK_OUTCOMES = ['ok', 'http_error', 'timeout', 'connect_error', 'tls_error', 'invalid_answer', 'hook_unavailable', 'skipped_stale', 'skipped_busy', 'skipped_quota', 'skipped_timeout', 'skipped_paused', 'skipped_dns', 'pending'] as const;
export type HookOutcome = (typeof HOOK_OUTCOMES)[number];
export interface HookDelivery {
  readonly id: string;
  readonly at: number | null;
  readonly result: HookOutcome | 'other';
  readonly status: number | null;
  readonly latencyMs: number | null;
  readonly test: boolean;
  readonly decision: string | null;
}
export function parseHookDelivery(r: unknown): HookDelivery | null {
  if (!isObj(r)) return null;
  // `refused_target` is an older API's word for such an address.
  const id = str(r.delivery_id), result = oneOrOther(r.outcome === 'refused_target' ? 'connect_error' : r.outcome, HOOK_OUTCOMES), at = secs(r.at);
  const status = nullable(r.http_status, num), latency = nullable(r.latency_ms, num), decision = nullable(r.decision, str), test = bool(r.test);
  if (id === null || result === null || at === null) return null;
  if (status === undefined || latency === undefined || decision === undefined || test === null) return null;
  return { id, result, at, status, latencyMs: latency, test, decision };
}
/** A hook secret, shown once: from the create and rotate answers. */
export function secretOf(raw: unknown): string | null {
  return isObj(raw) && typeof raw.secret === 'string' && raw.secret.length >= 16 ? raw.secret : null;
}
/** A web address with a login written into it ("user:pass@host"), its query and its fragment (where a token often
 *  rides) shown as dots: "https://•••@a.example/hook?•••". An address with none of them is returned as it is; text that
 *  is not an address keeps only what comes before a "?" or "#". The login ends at the last "@" before the host's own
 *  end (the first "/", "\\", "?" or "#" after "scheme://"), so an "@" in the path or query is no login. */
export function maskUrlQuery(u: string): string {
  const auth = /^([A-Za-z][A-Za-z0-9+.-]*:\/\/)([^/\\?#]*)/.exec(u);
  const at = auth ? auth[2]!.lastIndexOf('@') : -1;
  const plain = auth && at >= 0 ? `${auth[1]}•••${u.slice(auth[1]!.length + at)}` : u;
  const cut = plain.search(/[?#]/);
  return cut < 0 ? plain : `${plain.slice(0, cut)}${plain[cut]}•••`;
}
/** Whether an https hook URL is acceptable before sending (https, host name, no IP literal, ≤ 2048). */
export function hookUrlProblem(u: string): 'scheme' | 'ip_literal' | 'port' | 'length' | 'invalid' | null {
  if (u.length > 2048) return 'length';
  let p: URL;
  try {
    p = new URL(u);
  } catch {
    return 'invalid';
  }
  if (p.protocol !== 'https:') return 'scheme';
  if (/^\d+\.\d+\.\d+\.\d+$/.test(p.hostname) || p.hostname.startsWith('[')) return 'ip_literal';
  if (p.port !== '' && p.port !== '443') return 'port';
  return null;
}

// ── sender rules, opt-outs ──
export const SENDER_LISTS = ['block', 'allow'] as const;
export const SENDER_MATCHES = ['address', 'domain'] as const;
export interface SenderRule {
  readonly id: string;
  readonly mailboxId: string | null;
  readonly list: 'block' | 'allow' | 'other';
  readonly match: 'address' | 'domain' | 'other';
  readonly value: string;
  readonly note: string | null;
}
export function parseSenderRule(r: unknown): SenderRule | null {
  if (!isObj(r)) return null;
  const id = str(r.id), list = oneOrOther(r.list, SENDER_LISTS), match = oneOrOther(r.match, SENDER_MATCHES), value = str(r.value);
  // A null mailbox is an account-wide rule; a member of a shared mailbox is not told the owner's note.
  const mb = nullable(r.mailbox_id, str), note = nullable(r.note, str);
  if (id === null || list === null || match === null || value === null || mb === undefined || note === undefined) return null;
  return { id, mailboxId: mb, list, match, value, note };
}
export interface OptOut {
  readonly id: string;
  readonly masked: string;
  readonly source: string;
  readonly at: number | null;
}
export function parseOptOut(r: unknown): OptOut | null {
  if (!isObj(r)) return null;
  const id = str(r.id), m = str(r.recipient_masked), s = str(r.source), at = secs(r.created_at);
  return id === null || m === null || s === null || at === null ? null : { id, masked: m, source: s, at };
}

// ── forwarding ──
/** A destination waits for its click (`pending`), then forwards (`confirmed`) until a bounce or complaint pauses it. */
export const DEST_STATES = ['pending', 'confirmed', 'paused_bounce', 'paused_complaint', 'removed'] as const;
export type DestState = (typeof DEST_STATES)[number];
export const destPaused = (s: DestState | 'other'): boolean => s === 'paused_bounce' || s === 'paused_complaint';
/** On the service-wide do-not-forward list: its owner declined forwarded mail, or reported it as unwanted. */
export const destSuppressed = (d: { state: DestState | 'other'; pauseReason: string | null }): boolean =>
  d.state === 'paused_complaint' && (d.pauseReason === 'declined' || d.pauseReason === 'complaint');
/** How a paused destination restarts: Resume after a bounce (straight back to confirmed), Confirm again after a spam
 *  mark (a fresh confirmation), and nothing for an address on the do-not-forward list (removing it is all that is left). */
export function destRestart(d: { state: DestState | 'other'; pauseReason: string | null }): { label: 'fwd.resume' | 'fwd.confirmAgain'; state: 'confirmed' | 'pending' } | null {
  if (!destPaused(d.state) || destSuppressed(d)) return null;
  return d.state === 'paused_complaint' ? { label: 'fwd.confirmAgain', state: 'pending' } : { label: 'fwd.resume', state: 'confirmed' };
}
export interface Destination {
  readonly id: string;
  readonly address: string;
  readonly state: DestState | 'other';
  readonly pauseReason: string | null;
  readonly lastConfirmAt: number | null;
  readonly updatedAt: number | null;
}
export function parseDestination(r: unknown): Destination | null {
  if (!isObj(r)) return null;
  const id = str(r.id), address = str(r.address), state = oneOrOther(r.state, DEST_STATES);
  const why = nullable(r.pause_reason, str), confirmed = nullable(r.last_confirm_at, secs), updatedAt = secs(r.updated_at);
  if (id === null || address === null || state === null || why === undefined || confirmed === undefined || updatedAt === null) return null;
  return { id, address, state, pauseReason: why, lastConfirmAt: confirmed, updatedAt };
}
export const FWD_SOURCES = ['mailbox', 'address', 'tag', 'domain'] as const;
export const FWD_MODES = ['keep_copy', 'forward_only'] as const;
export type FwdMode = (typeof FWD_MODES)[number];
export const FWD_FILTERS = ['passed_checks', 'allowlist_only'] as const;
export const FWD_RULE_STATES = ['active', 'paused'] as const;
export interface FwdRule {
  readonly id: string;
  readonly sourceKind: (typeof FWD_SOURCES)[number] | 'other';
  readonly sourceId: string;
  readonly tag: string | null;
  readonly destinationIds: readonly string[];
  readonly mode: FwdMode | 'other';
  readonly filter: (typeof FWD_FILTERS)[number] | 'other';
  readonly state: 'active' | 'paused' | 'other';
  readonly effectiveState: 'active' | 'paused' | 'other';
}
export function parseFwdRule(r: unknown): FwdRule | null {
  if (!isObj(r)) return null;
  const id = str(r.id), sk = oneOrOther(r.source_kind, FWD_SOURCES), sid = str(r.source_id), ids = strList(r.destination_ids);
  const mode = oneOrOther(r.mode, FWD_MODES), filter = oneOrOther(r.filter, FWD_FILTERS), state = oneOrOther(r.state, FWD_RULE_STATES);
  const eff = oneOrOther(r.effective_state, FWD_RULE_STATES), tag = nullable(r.tag, str);
  if (id === null || sk === null || sid === null || ids === null || mode === null || filter === null || state === null || eff === null || tag === undefined) return null;
  // Paused by itself but effectively active contradicts the roll-up; so does a tag rule without its tag.
  if (state === 'paused' && eff === 'active') return null;
  if (sk === 'tag' && tag === null) return null;
  return { id, sourceKind: sk, sourceId: sid, tag, destinationIds: ids, mode, filter, state, effectiveState: eff };
}

// ── AI filter, auto-reply, PGP, exports ──
export interface AiFilter {
  readonly enabledIn: boolean;
  readonly enabledOut: boolean;
  readonly model: string | null;
  readonly rulesIn: string;
  readonly rulesOut: string;
  readonly strict: boolean;
  /** Whether the AI filter can run where this mailbox is; an older answer without the field means it can. */
  readonly available: boolean;
}
export function parseAiFilter(r: unknown): AiFilter | null {
  if (!isObj(r)) return null;
  const a = bool(r.enabled_in), b = bool(r.enabled_out), s = bool(r.strict_mode), ri = str(r.rules_in), ro = str(r.rules_out);
  const model = r.model == null ? null : str(r.model);
  if (a === null || b === null || s === null || ri === null || ro === null || (r.model != null && model === null)) return null;
  // On without a model contradicts the rule that a model is required to enable it.
  if ((a || b) && model === null) return null;
  return { enabledIn: a, enabledOut: b, model, rulesIn: ri, rulesOut: ro, strict: s, available: r.available !== false };
}
/** What a test run of the AI filter on one email decided (`not_run`: the filter could not run it). */
export const AI_VERDICTS = ['keep', 'spam', 'quarantine', 'delete', 'wake', 'not_run'] as const;
export interface AiTest {
  readonly verdict: (typeof AI_VERDICTS)[number];
  readonly reason: string | null;
}
export function parseAiTest(r: unknown): AiTest | null {
  if (!isObj(r)) return null;
  const verdict = oneOf(r.verdict, AI_VERDICTS), reason = r.reason == null ? null : str(r.reason);
  return verdict === null || (r.reason != null && reason === null) ? null : { verdict, reason };
}
export interface AutoReply {
  readonly enabled: boolean;
  readonly subject: string;
  readonly body: string;
  readonly startsAt: number | null;
  readonly endsAt: number | null;
  readonly onceDays: number;
}
export function parseAutoReply(r: unknown): AutoReply | null {
  if (!isObj(r)) return null;
  const e = bool(r.enabled), subject = str(r.subject), body = str(r.body_text), once = num(r.once_per_sender_days);
  const startsAt = r.starts_at == null ? null : secs(r.starts_at), endsAt = r.ends_at == null ? null : secs(r.ends_at);
  if (e === null || subject === null || body === null || once === null || (r.starts_at != null && startsAt === null) || (r.ends_at != null && endsAt === null)) return null;
  return { enabled: e, subject, body, startsAt, endsAt, onceDays: once };
}
/** A schedule time for the auto-reply write: the API takes ISO date-times (or null for "no bound"). */
export const isoOrNull = (ms: number | null | undefined): string | null => (ms == null || !Number.isFinite(ms) ? null : new Date(ms).toISOString());
export interface PgpKey {
  readonly id: string;
  readonly addressId: string;
  readonly fingerprint: string;
  /** The key's user ids; empty when the answer does not list them. */
  readonly uids: readonly string[];
  readonly wkd: boolean;
}
export function parsePgpKey(r: unknown): PgpKey | null {
  if (!isObj(r)) return null;
  const id = str(r.id), a = str(r.address_id), fp = str(r.fingerprint), uids = r.uids === undefined ? [] : strList(r.uids), w = bool(r.wkd_published);
  return id === null || a === null || fp === null || uids === null || w === null ? null : { id, addressId: a, fingerprint: fp, uids, wkd: w };
}
/** The Hub refuses a private key block before anything is sent. */
export const isPrivateKeyBlock = (s: string): boolean => /-----BEGIN PGP (PRIVATE|SECRET) KEY BLOCK-----/.test(s);
export const isPublicKeyBlock = (s: string): boolean => /-----BEGIN PGP PUBLIC KEY BLOCK-----[\s\S]+-----END PGP PUBLIC KEY BLOCK-----/.test(s);

/** What a key file holds, read from its bytes: an armored block (text), or binary OpenPGP packets: `secret` when any
 *  packet is a secret key or subkey (tag 5 or 7), wherever it sits; `public` when the first is a public key (tag 6) and
 *  all of them are well formed. A secret key is never kept or sent. */
export function keyFileKind(bytes: Uint8Array): 'text' | 'public' | 'secret' | 'unknown' {
  const b = bytes[0];
  if (b === undefined) return 'unknown';
  // Every OpenPGP packet header has its top bit set; armored text never starts with such a byte.
  if ((b & 0x80) === 0) return 'text';
  return packetKind(bytes);
}

/** The tag of every packet in binary OpenPGP data, framed as the API reads them; null when they do not add up. */
function packetTags(bytes: Uint8Array): number[] | null {
  const tags: number[] = [];
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++]!;
    if ((b0 & 0x80) === 0) return null;
    let tag: number, len: number;
    if ((b0 & 0x40) !== 0) {
      tag = b0 & 0x3f;
      const o1 = bytes[i++];
      if (o1 === undefined) return null;
      if (o1 < 192) len = o1;
      else if (o1 < 224) {
        const o2 = bytes[i++];
        if (o2 === undefined) return null;
        len = ((o1 - 192) << 8) + o2 + 192;
      } else if (o1 === 255) {
        if (i + 4 > bytes.length) return null;
        len = ((bytes[i]! << 24) >>> 0) + (bytes[i + 1]! << 16) + (bytes[i + 2]! << 8) + bytes[i + 3]!;
        i += 4;
      } else return null;
    } else {
      tag = (b0 >> 2) & 0x0f;
      const width = [1, 2, 4, 0][b0 & 3]!;
      if (width === 0 || i + width > bytes.length) return null;
      len = 0;
      for (let k = 0; k < width; k++) len = len * 256 + bytes[i + k]!;
      i += width;
    }
    if (i + len > bytes.length) return null;
    tags.push(tag);
    i += len;
  }
  return tags;
}
/** Binary key data: `secret` when ANY packet is a secret key or subkey (tag 5 or 7), `public` when the first packet is a
 *  public key and every packet is well formed, else `unknown` (never called a public key). */
function packetKind(bytes: Uint8Array): 'public' | 'secret' | 'unknown' {
  const first = bytes[0]!;
  const firstTag = (first & 0x40) !== 0 ? first & 0x3f : (first >> 2) & 0x0f;
  const tags = packetTags(bytes);
  if (tags === null) return firstTag === 5 || firstTag === 7 ? 'secret' : 'unknown';
  if (tags.some((t) => t === 5 || t === 7)) return 'secret';
  return tags[0] === 6 ? 'public' : 'unknown';
}
/** What a pasted key is, read before anything is sent: `private` when any secret key material is in it (a secret block
 *  or label, or secret packets inside a block labelled public), `ok` for one public block whose packets are all well
 *  formed public ones, else `notKey`. */
/** The longest armored key text the API takes (the same 64 KiB bound). */
export const PGP_ARMORED_MAX = 64 * 1024;
export function pgpPasteState(text: string): 'ok' | 'private' | 'notKey' {
  if (isPrivateKeyBlock(text)) return 'private';
  // What is checked is what is sent: the whole text is exactly one public block and nothing else, as the API wants it.
  if (text.length > PGP_ARMORED_MAX) return 'notKey';
  const m = /^-----BEGIN PGP PUBLIC KEY BLOCK-----\n([\s\S]*?)\n?-----END PGP PUBLIC KEY BLOCK-----$/.exec(text.replace(/\r\n/g, '\n').trim());
  if (!m || /-----(BEGIN|END) PGP /.test(m[1]!)) return 'notKey';
  const lines = m[1]!.split(/\r?\n/);
  const blank = lines.findIndex((l) => l.trim() === '');
  const body = (blank >= 0 && lines.slice(0, blank).every((l) => /^[A-Za-z-]+: /.test(l)) ? lines.slice(blank + 1) : lines).filter((l) => !l.startsWith('=') && l.trim() !== '').join('');
  if (!/^[A-Za-z0-9+/=]+$/.test(body)) return 'notKey';
  let raw: string;
  try {
    raw = atob(body);
  } catch {
    return 'notKey';
  }
  const kind = keyFileKind(Uint8Array.from(raw, (c) => c.charCodeAt(0)));
  return kind === 'secret' ? 'private' : kind === 'public' ? 'ok' : 'notKey';
}

/** RFC 4880 CRC-24 of the armored body. */
function crc24(bytes: Uint8Array): number {
  let crc = 0xb704ce;
  for (const byte of bytes) {
    crc ^= byte << 16;
    for (let i = 0; i < 8; i++) {
      crc <<= 1;
      if (crc & 0x1000000) crc ^= 0x1864cfb;
    }
  }
  return crc & 0xffffff;
}
const b64 = (bytes: Uint8Array): string => {
  let s = '';
  for (const byte of bytes) s += String.fromCharCode(byte);
  return btoa(s);
};

/** A binary public key as the armored block the API takes. */
export function armorPublicKey(bytes: Uint8Array): string {
  const body = b64(bytes).replace(/.{1,64}/g, '$&\n');
  const c = crc24(bytes);
  const sum = b64(new Uint8Array([(c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff]));
  return `-----BEGIN PGP PUBLIC KEY BLOCK-----\n\n${body}=${sum}\n-----END PGP PUBLIC KEY BLOCK-----\n`;
}

/** The custom domains a mailbox gets mail through: those of its own addresses, and those whose catch-all delivers to it. */
export function mailboxDomainIds(mb: string, addresses: readonly Pick<Address, 'domainId'>[], domains: readonly Pick<Domain, 'id' | 'catchAll' | 'catchAllMailboxId'>[]): string[] {
  const ids = new Set<string>();
  for (const a of addresses) if (a.domainId) ids.add(a.domainId);
  for (const d of domains) if (d.catchAll === true && d.catchAllMailboxId === mb) ids.add(d.id);
  return [...ids];
}

/** Which webhooks and forwarding rules act on one mailbox: a hook with no mailboxes picked covers them all; a rule
 *  applies when its source is the mailbox, a +tag of it, one of its addresses, or a custom domain it gets mail through
 *  (`domainIds`, from mailboxDomainIds), as delivery matches them. */
export function rulesForMailbox(mb: string, addressIds: readonly string[], hooks: readonly Hook[], rules: readonly FwdRule[], domainIds: readonly string[] = []): { hooks: Hook[]; rules: FwdRule[] } {
  return {
    hooks: hooks.filter((h) => h.mailboxIds.length === 0 || h.mailboxIds.includes(mb)),
    rules: rules.filter((r) =>
      ((r.sourceKind === 'mailbox' || r.sourceKind === 'tag') && r.sourceId === mb)
      || (r.sourceKind === 'address' && addressIds.includes(r.sourceId))
      || (r.sourceKind === 'domain' && domainIds.includes(r.sourceId))),
  };
}

/** An export is `queued`, then `building`, then `ready` (for a day) or `failed`; `expired` once its link lapsed;
 *  `canceled` when it was stopped before it was ready. */
export const EXPORT_STATES = ['queued', 'building', 'ready', 'failed', 'expired', 'canceled'] as const;
export type ExportState = (typeof EXPORT_STATES)[number];
export const exportMoving = (s: ExportState | 'other'): boolean => s === 'queued' || s === 'building';
/** The export list is read again on a timer only while one of its exports is still on its way. */
export const exportsPoll = (items: readonly { state: ExportState | 'other' }[] | undefined): boolean => (items ?? []).some((x) => exportMoving(x.state));
export interface MailExport {
  readonly id: string;
  readonly state: ExportState | 'other';
  /** Known once the export is built; null while it is queued or building. */
  readonly size: number | null;
  readonly expiresAt: number | null;
  readonly createdAt: number | null;
}
export function parseExport(r: unknown): MailExport | null {
  if (!isObj(r)) return null;
  const id = str(r.id), state = oneOrOther(r.state, EXPORT_STATES), size = nullable(r.size_bytes, num);
  const expiresAt = r.expires_at == null ? null : secs(r.expires_at);
  if (id === null || state === null || size === undefined || (r.expires_at != null && expiresAt === null)) return null;
  // A ready export past its expiry reads as expired: its download is refused.
  const lapsed = state === 'ready' && expiresAt !== null && expiresAt < Date.now();
  return { id, state: lapsed ? 'expired' : state, size, expiresAt, createdAt: r.created_at == null ? null : secs(r.created_at) };
}

// ── compose ──
/** Final encoded size of a message: attachments × 4/3 plus text and a header allowance (the API checks the same). */
export function encodedSize(textBytes: number, attachmentBytes: readonly number[]): number {
  return Math.ceil(attachmentBytes.reduce((n, b) => n + b, 0) * (4 / 3)) + textBytes + 4096;
}
/** Under internal-only sending, an address outside the domains Hoody handles is marked. */
export function outsideHoody(address: string, handled: readonly string[]): boolean {
  const at = address.lastIndexOf('@');
  if (at < 0) return false;
  const d = address.slice(at + 1).toLowerCase();
  return !handled.some((h) => d === h || d.endsWith('.' + h));
}
/** At 10 recipients or more the unsubscribe link is on and locked. */
export const unsubscribeLocked = (n: number): boolean => n >= 10;
/** A new idempotency key for a create the page tracks itself (core makes the send keys). */
export function newKey(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}
/** "Re: " once. */
export function replySubject(s: string): string {
  return /^re:/i.test(s.trim()) ? s : `Re: ${s}`;
}
export function forwardSubject(s: string): string {
  return /^fwd?:/i.test(s.trim()) ? s : `Fwd: ${s}`;
}
/** What is wrong with a name a person may choose, each rule by its own word: a sign that is never allowed (`chars`: only
 *  letters, digits, dot, dash and underscore), a dot, dash or underscore at the start or the end (`ends`), two of them in
 *  a row (`runs`, as the API refuses such a new name), or the length (1 to 64). */
export function localPartProblem(s: string): 'empty' | 'long' | 'chars' | 'ends' | 'runs' | null {
  if (s.length === 0) return 'empty';
  if (s.length > 64) return 'long';
  if (!/^[a-z0-9._-]+$/.test(s)) return 'chars';
  if (/^[._-]|[._-]$/.test(s)) return 'ends';
  return /[._-]{2}/.test(s) ? 'runs' : null;
}
/** An address as the API keys it when it compares two: the ASCII spaces at its ends cut (space, tab, CR, LF) and A-Z
 *  lowered, nothing else. A look-alike letter (the Kelvin sign for k) stays itself, so it never matches the sender. */
export function replyKey(s: string): string {
  return s.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '').replace(/[A-Z]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 32));
}
/** An address that can be named inside a sentence: none with a bidi control, which could turn the text around it. */
export function sayableAddress(s: string): boolean {
  return !/[\u{61C}\u{200E}\u{200F}\u{202A}-\u{202E}\u{2066}-\u{2069}]/u.test(s);
}
export function domainNameProblem(s: string): boolean {
  return !/^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(s);
}

// ── sharing: a mailbox shared with one of the owner's projects; the people are that project's members ──
/** A project member's level as the project keeps it. On a shared mailbox: read = reads the mail, edit = also sends
 *  and edits, delete = also removes mail and blocks senders. */
export const MEMBER_LEVELS = ['read', 'edit', 'delete'] as const;
export type MemberLevel = (typeof MEMBER_LEVELS)[number];
export interface Member {
  readonly id: string;
  readonly projectId: string;
  readonly userId: string;
  readonly level: MemberLevel | 'other';
  /** The member's username and display name (absent when the API leaves the person out). */
  readonly username: string | null;
  readonly alias: string | null;
}
/** ISO date-time → ms; null for anything else. */
const isoMs = (v: unknown): number | null => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? Date.parse(v) : null);
export function parseMember(r: unknown): Member | null {
  if (!isObj(r)) return null;
  const id = str(r.id), userId = str(r.user_id), pid = str(r.project_id), level = oneOrOther(r.permission_level, MEMBER_LEVELS);
  if (id === null || userId === null || pid === null || level === null || isoMs(r.created_at) === null || isoMs(r.updated_at) === null) return null;
  if (r.user !== undefined && r.user !== null && !isObj(r.user)) return null;
  const u = isObj(r.user) ? r.user : {};
  const username = nullable(u.username, str), alias = nullable(u.alias, str);
  if (username === undefined || alias === undefined) return null;
  return { id, projectId: pid, userId, level, username, alias };
}
export interface Members {
  readonly items: readonly Member[];
  /** How many members the project has (more than `items` when the list was cut at the page size). */
  readonly total: number;
}
/** The project's member list `{permissions, pagination}`; null when the envelope or any row does not fit. */
export function parseMembers(d: unknown): Members | null {
  if (!isObj(d) || !Array.isArray(d.permissions) || !isObj(d.pagination)) return null;
  const total = num(d.pagination.total);
  const items = d.permissions.map(parseMember);
  if (total === null || items.some((m) => m === null)) return null;
  return { items: items as Member[], total };
}
export interface Project {
  readonly id: string;
  readonly name: string;
  /** The project's owner: a mailbox is shared only with a project its own account owns. */
  readonly userId: string;
}
/** The account's projects `{projects, pagination}` (name = the project's alias). */
export function parseProjects(d: unknown): readonly Project[] | null {
  if (!isObj(d) || !Array.isArray(d.projects)) return null;
  const out: Project[] = [];
  for (const p of d.projects) {
    if (!isObj(p)) return null;
    const id = str(p.id), name = str(p.alias), userId = str(p.user_id);
    if (id === null || name === null || userId === null) return null;
    out.push({ id, name, userId });
  }
  return out;
}
/** A member's name as shown: the display name with the username, or whichever the API gave. */
export const memberName = (m: Member): string => (m.alias && m.username && m.alias !== m.username ? `${m.alias} (${m.username})` : m.alias || m.username || '');
/**
 * The mailbox the all-mailboxes list shows when it must show one (MAIL_LIST_CHOOSE_MAILBOX): the account's default
 * when this session sees it (a key limited to one realm sees only that realm's mailboxes), else the first one the
 * person owns, else the first one they see; undefined when they see none. Never a mailbox outside `seen`.
 */
export function mailboxToShow(seen: readonly { readonly id: string; readonly role: string }[], defaultId: string | null | undefined): string | undefined {
  return seen.find((m) => m.id === defaultId)?.id ?? seen.find((m) => m.role === 'owner')?.id ?? seen[0]?.id;
}
