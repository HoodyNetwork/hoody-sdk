// Pure rules of the Domains page (no React, no I/O): one parser per wire shape, the money and name rules, the DNS
// record forms and the point rules. Words never leave this file: it hands back string keys and values.
//
// Parse at the boundary: each parser checks every field it reads (optional ones included) and returns a typed value or
// null. A field the API sends as null (or leaves out) is null here, and the page says "not available yet"; it is never
// filled in. A field of the wrong type makes the whole value unreadable (null), never half a guess. A word the page
// does not know (a status added later) reads as 'other', with words of its own, so the page keeps working.
import { hubDir } from '@kit/pure';
import { plainPunctuation } from './contactChecks';

const HEX24 = /^[0-9a-f]{24}$/;
/** The DNS version as the API writes it (unquoted): the If-Match value of a whole-set replace. */
const ETAG = /^zone:v\d{1,15}$/;

class Bad extends Error {}
const bad = (): never => {
  throw new Bad('unreadable');
};
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** A key that is absent or null reads null; any other value goes through `read`, which throws on a wrong type. */
function opt<T>(o: Record<string, unknown>, k: string, read: (v: unknown) => T): T | null {
  const v = o[k];
  return v === undefined || v === null ? null : read(v);
}
const str = (v: unknown): string => (typeof v === 'string' ? v : bad());
const count = (v: unknown): number => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : bad());
const bool = (v: unknown): boolean => (typeof v === 'boolean' ? v : bad());
const hex = (v: unknown): string => (typeof v === 'string' && HEX24.test(v) ? v : bad());
/** A UTC time the API sends as an ISO string. */
const time = (v: unknown): string => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : bad());
/** A word of a known set, 'other' for a word the page does not know, a throw for anything that is not a word. */
const word = <W extends string>(list: readonly W[]) => (v: unknown): W | 'other' => {
  const s = str(v);
  return (list as readonly string[]).includes(s) ? (s as W) : 'other';
};
const list = <T>(v: unknown, item: (x: unknown) => T): T[] => (Array.isArray(v) ? v.map(item) : bad());
/** The API's envelope: `{ data }`. */
export function dataOf(raw: unknown): unknown {
  return isObj(raw) && 'data' in raw ? raw.data : raw;
}
function attempt<T>(f: () => T): T | null {
  try {
    return f();
  } catch (e) {
    if (e instanceof Bad) return null;
    throw e;
  }
}

// ── Word sets the API sends ──────────────────────────────────────────────────────────────────

export const DOMAIN_STATUSES = ['pending', 'active', 'expired', 'redemption', 'pending_delete', 'deleted', 'failed', 'transferred_out'] as const;
export type DomainStatus = (typeof DOMAIN_STATUSES)[number];
export const HOLD_KINDS = ['verification', 'abuse', 'payment_dispute', 'registry'] as const;
export type HoldKind = (typeof HOLD_KINDS)[number];
// not_reported: the registry may ask the owner to confirm their contact details by email, and no state of it reaches Hoody.
export const VERIFICATION_STATUSES = ['unverified', 'pending', 'verifying', 'verified', 'suspended', 'manual_review', 'not_required', 'not_reported'] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];
export const CHECK_STATUSES = ['available', 'taken', 'premium', 'unsupported_tld', 'invalid', 'review_required', 'temporarily_unavailable', 'unchecked'] as const;
export type CheckStatus = (typeof CHECK_STATUSES)[number];
export const RECORD_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'SRV', 'TXT'] as const;
export type RecordType = (typeof RECORD_TYPES)[number];
export const PUBLISH_STATUSES = ['pending', 'published', 'failed'] as const;
export type PublishStatus = (typeof PUBLISH_STATUSES)[number];
export const MODES = ['own_name', 'through_hoody'] as const;
export type Mode = (typeof MODES)[number];
export const COVERAGES = ['covers_term', 'covers_nothing'] as const;
export type Coverage = (typeof COVERAGES)[number];
export const POINT_STATUSES = ['active', 'waiting_dns'] as const;
export const APEX_MODES = ['redirect', 'none'] as const;
export type ApexMode = (typeof APEX_MODES)[number];
export const MAIL_STATUSES = ['pending', 'active', 'failing'] as const;
export const MANAGED_BY = ['point', 'mail'] as const;
/** WHOIS privacy of a domain: active = the choice is saved at the registry service; updating = being applied;
 *  unavailable = not offered for this domain. */
export const PRIVACY_STATUSES = ['active', 'updating', 'unavailable'] as const;
export type PrivacyStatus = (typeof PRIVACY_STATUSES)[number];
/** How a domain's transfer code is given: shown here (code), or got by Hoody for the owner and emailed (by_request). */
export const TRANSFER_METHODS = ['code', 'by_request'] as const;
/** A transfer-code request's state, as the domain read shows it. */
export const TRANSFER_REQUEST_STATUSES = ['requested', 'in_progress', 'sent', 'refused', 'completed'] as const;
export type TransferRequestStatus = (typeof TRANSFER_REQUEST_STATUSES)[number];

// ── Shapes ───────────────────────────────────────────────────────────────────────────────────

export interface Discount {
  readonly registerCents: number;
  readonly listRegisterCents: number;
  readonly endsAt: string;
}
export interface Hold {
  readonly kind: HoldKind | 'other';
  readonly since: string | null;
}
export interface Registrant {
  readonly firstName: string | null;
  readonly lastName: string | null;
  readonly organization: string | null;
  readonly email: string | null;
  readonly country: string | null;
}
export interface Verification {
  readonly status: VerificationStatus | 'other' | null;
  readonly deadlineAt: string | null;
  readonly emailMasked: string | null;
}
export interface Renewal {
  readonly autoRenew: boolean | null;
  readonly leadDays: number | null;
  readonly renewsAt: string | null;
  /** The whole renewal term's price (years × the yearly price); the wallet answer is about this total. */
  readonly chargeCents: number | null;
  /** How many years one renewal adds (an ending may renew for at least 2, e.g. .ai). */
  readonly years: number | null;
  readonly willRenew: boolean | null;
  readonly coverage: Coverage | 'other' | null;
  /** A renewal (or restore) is under way: paid, not completed yet. Another one is refused meanwhile. */
  readonly renewing?: boolean;
  /** The domain's own renewal bounds, from the ending it was bought under (null or absent: not said, or not registered). */
  readonly minYears?: number | null;
  /** The longest one renewal order may add now (at some providers: the longest term priced recently). */
  readonly maxYears?: number | null;
  /** How far ahead of today an expiry may reach after a renewal, in years (the registry's ceiling; null: not said). */
  readonly ceilingYears?: number | null;
  readonly graceDays?: number | null;
  /** Past the expiry: whether it can still be renewed online now (null before the expiry, or not said). */
  readonly graceOnline?: boolean | null;
  /** The instant renewal closes for good (the expiry for an ending without a grace period; refused from it on). null: not
   *  said, not registered or no expiry. */
  readonly graceEndsAt?: string | null;
  /** A restore out of redemption can be made for this domain (its ending sells restores and its provider can restore).
   *  null: not said, or not registered. */
  readonly restoreAvailable?: boolean | null;
  /** The domain was seen moved to another registrar: it renews here no more (no price, no Renew). Not said: false. */
  readonly movedAway?: boolean;
}
export interface DnsState {
  readonly zoneVersion: number | null;
  readonly publishStatus: PublishStatus | 'other' | null;
  readonly publishedAt: string | null;
  /** The record types this domain's DNS takes (the ones the page knows, in its order); null: not said (every type). */
  readonly recordTypes: readonly RecordType[] | null;
  /** The MX/SRV priorities it takes (null: not said; 0 to 65535 then). */
  readonly priorityMin?: number | null;
  readonly priorityMax?: number | null;
  /** Whether a record's cache time (TTL) can be set on this domain's DNS (null: not said; then it can't). */
  readonly ttlEditable?: boolean | null;
  /** The TTLs it takes and the one a record gets when none is chosen, in seconds (null: not said). */
  readonly ttlMin?: number | null;
  readonly ttlMax?: number | null;
  readonly ttlDefault?: number | null;
}
/** The owner's choice of WHOIS privacy and where it stands (never a claim about what public WHOIS shows). */
export interface WhoisPrivacy {
  readonly enabled: boolean | null;
  readonly status: PrivacyStatus | 'other' | null;
}
/** An open or settled request for a transfer code that Hoody gets for the owner (the domain read's projection). */
export interface TransferRequest {
  readonly id: string;
  readonly status: TransferRequestStatus | 'other';
  readonly requestedAt: string | null;
  readonly dueAt: string | null;
  /** The owner email the code goes to, masked. */
  readonly maskedRecipient: string | null;
  /** The code was sent before the domain was unlocked: it works once the domain is unlocked. */
  readonly codeWorksAfterUnlock: boolean;
  readonly canCancel: boolean;
  /** When the code was emailed to the owner (null until it is: set once sent or completed). */
  readonly sentAt: string | null;
  /** A hold keeps the domain from being unlocked for now (the code then works once it is resolved). */
  readonly unlockBlocked?: boolean;
}
export interface TransferOut {
  readonly method: (typeof TRANSFER_METHODS)[number] | 'other' | null;
  readonly request: TransferRequest | null;
}
export interface Point {
  /** Where it points on the computer, when the read carries it (null: not known from this read). */
  readonly port: number | null;
  readonly program: string | null;
  readonly targetPath: string | null;
  readonly computerId: string;
  readonly host: string | null;
  readonly apex: ApexMode | 'other' | null;
  readonly status: (typeof POINT_STATUSES)[number] | 'other' | null;
}
export interface Domain {
  readonly id: string;
  readonly name: string;
  readonly tld: string | null;
  readonly status: DomainStatus | 'other';
  readonly holds: readonly Hold[];
  readonly mode: Mode | 'other' | null;
  readonly registrant: Registrant | null;
  readonly createdAt: string | null;
  /** When the registry registered it (newer APIs; null before registration or when not sent). */
  readonly registeredAt: string | null;
  readonly expiresAt: string | null;
  readonly transferLock: boolean | null;
  /** Browsers open the domain over HTTPS only (newer APIs say it on the domain; else null and the catalogue tells). */
  readonly httpsOnly: boolean | null;
  readonly nameservers: { readonly mode: 'hoody' | 'custom' | 'other' | null; readonly hosts: readonly string[]; readonly maxHosts?: number | null } | null;
  readonly verification: Verification | null;
  readonly renewal: Renewal | null;
  readonly dns: DnsState | null;
  /** null: not pointed (or not known: `pointKnown`). */
  readonly point: Point | null;
  /** The answer carried the point key (null or an object): only then does a null point mean "not pointed". */
  readonly pointKnown: boolean;
  readonly mail: { readonly status: (typeof MAIL_STATUSES)[number] | 'other' | null } | null;
  /** null: the read carries none (an older API). */
  readonly whoisPrivacy: WhoisPrivacy | null;
  /** How the transfer code is given, and the open request; null: the read carries none (the code is shown here). */
  readonly transferOut: TransferOut | null;
}

const discountOf = (v: unknown): Discount => {
  if (!isObj(v)) return bad();
  return { registerCents: count(v.register_cents), listRegisterCents: count(v.list_register_cents), endsAt: time(v.ends_at) };
};

function domainOf(v: unknown): Domain {
  if (!isObj(v)) return bad();
  const holds = opt(v, 'holds', (x) => list(x, (h) => (isObj(h) ? { kind: word(HOLD_KINDS)(h.kind), since: opt(h, 'since', time) } : bad()))) ?? [];
  const reg = opt(v, 'registrant', (x) =>
    isObj(x)
      ? { firstName: opt(x, 'first_name', str), lastName: opt(x, 'last_name', str), organization: opt(x, 'organization', str), email: opt(x, 'email', str), country: opt(x, 'country', str) }
      : bad(),
  );
  const ns = opt(v, 'nameservers', (x) => (isObj(x)
    // max_hosts: the most own nameservers this domain's registration takes (absent: not said; the page's NS_MAX then).
    ? { mode: opt(x, 'mode', word(['hoody', 'custom'] as const)), hosts: opt(x, 'hosts', (h) => list(h, str)) ?? [], maxHosts: opt(x, 'max_hosts', count) }
    : bad()));
  const ver = opt(v, 'verification', (x) =>
    isObj(x) ? { status: opt(x, 'status', word(VERIFICATION_STATUSES)), deadlineAt: opt(x, 'deadline_at', time), emailMasked: opt(x, 'email_masked', str) } : bad(),
  );
  const ren = opt(v, 'renewal', (x) =>
    isObj(x)
      ? {
          autoRenew: opt(x, 'auto_renew', bool),
          leadDays: opt(x, 'renew_lead_days', count),
          renewsAt: opt(x, 'renews_at', time),
          chargeCents: opt(x, 'charge_cents', count),
          years: opt(x, 'years', count),
          willRenew: opt(x, 'will_renew', bool),
          // The API may send "" for "not shown to this caller": the same as null.
          coverage: opt(x, 'wallet_coverage', word(COVERAGES)),
          renewing: opt(x, 'renewing', bool) ?? false,
          minYears: opt(x, 'min_years', count),
          maxYears: opt(x, 'max_years', count),
          ceilingYears: opt(x, 'term_ceiling_years', count),
          graceDays: opt(x, 'grace_days', count),
          graceOnline: opt(x, 'grace_renewal_online', bool),
          graceEndsAt: opt(x, 'grace_ends_at', time),
          restoreAvailable: opt(x, 'restore_available', bool),
          movedAway: opt(x, 'moved_away', bool) === true,
        }
      : bad(),
  );
  const dns = opt(v, 'dns', (x) => (isObj(x)
    ? {
        zoneVersion: opt(x, 'zone_version', count), publishStatus: opt(x, 'publish_status', word(PUBLISH_STATUSES)), publishedAt: opt(x, 'published_at', time),
        // A type the page does not know is left out: the editor never offers one it cannot write.
        recordTypes: opt(x, 'record_types', (l) => RECORD_TYPES.filter((rt) => list(l, str).includes(rt))),
        priorityMin: opt(x, 'priority_min', count),
        priorityMax: opt(x, 'priority_max', count),
        ttlEditable: opt(x, 'ttl_editable', bool),
        ttlMin: opt(x, 'ttl_min', count),
        ttlMax: opt(x, 'ttl_max', count),
        ttlDefault: opt(x, 'ttl_default', count),
      }
    : bad()));
  const point = opt(v, 'point', pointOf);
  const mail = opt(v, 'mail', (x) => (isObj(x) ? { status: opt(x, 'status', word(MAIL_STATUSES)) } : bad()));
  const privacy = opt(v, 'whois_privacy', (x) => (isObj(x) ? { enabled: opt(x, 'enabled', bool), status: opt(x, 'status', word(PRIVACY_STATUSES)) } : bad()));
  const transferOut = opt(v, 'transfer_out', (x) => (isObj(x) ? { method: opt(x, 'method', word(TRANSFER_METHODS)), request: opt(x, 'request', transferRequestOf) } : bad()));
  return {
    id: hex(v.id),
    name: str(v.name),
    tld: opt(v, 'tld', str),
    status: word(DOMAIN_STATUSES)(v.status),
    holds,
    mode: opt(v, 'registration_mode', word(MODES)),
    registrant: reg,
    createdAt: opt(v, 'created_at', time),
    registeredAt: opt(v, 'registered_at', time),
    expiresAt: opt(v, 'expires_at', time),
    transferLock: opt(v, 'transfer_lock', bool),
    httpsOnly: opt(v, 'https_only', bool),
    nameservers: ns,
    verification: ver,
    renewal: ren,
    dns,
    point,
    pointKnown: Object.hasOwn(v, 'point'),
    mail,
    whoisPrivacy: privacy,
    transferOut,
  };
}

function transferRequestOf(x: unknown): TransferRequest {
  if (!isObj(x)) return bad();
  return {
    id: hex(x.id),
    status: word(TRANSFER_REQUEST_STATUSES)(x.status),
    requestedAt: opt(x, 'requested_at', time),
    dueAt: opt(x, 'due_at', time),
    maskedRecipient: opt(x, 'masked_recipient', str),
    codeWorksAfterUnlock: opt(x, 'code_works_after_unlock', bool) ?? false,
    // Not said: not cancellable here (the API refuses a cancel it does not offer).
    canCancel: opt(x, 'can_cancel', bool) ?? false,
    // Always sent (null until the code is sent): a request without the key is not one the page can read.
    sentAt: Object.hasOwn(x, 'sent_at') ? opt(x, 'sent_at', time) : bad(),
    unlockBlocked: opt(x, 'unlock_blocked', bool) ?? false,
  };
}
/** What asking for a transfer code answered: the request (a new one, or the one already open). */
export function parseTransferRequestAnswer(raw: unknown): TransferRequest | null {
  return attempt(() => (isObj(raw) ? transferRequestOf(raw.request) : bad()));
}
/** What a WHOIS privacy change answered: the domain's privacy as it stands now. */
export function parseWhoisPrivacyAnswer(raw: unknown): WhoisPrivacy | null {
  return attempt(() => {
    if (!isObj(raw)) return bad();
    const x = raw.whois_privacy;
    return isObj(x) ? { enabled: opt(x, 'enabled', bool), status: opt(x, 'status', word(PRIVACY_STATUSES)) } : bad();
  });
}
/** The transfer code of this domain is got by Hoody for the owner on request (not shown here). */
export const codeByRequest = (d: Pick<Domain, 'transferOut'>): boolean => d.transferOut?.method === 'by_request';
/** A request Hoody is still working on (the API's one open request a domain): received, or being worked on. Once the code
 *  was sent, or the request refused or completed, it is over, and a new one can be asked (a code that did not work, an
 *  email that never arrived). */
export const requestPending = (r: TransferRequest | null | undefined): boolean =>
  !!r && (r.status === 'requested' || r.status === 'in_progress');

function pointOf(x: unknown): Point {
  if (!isObj(x)) return bad();
  return {
    computerId: hex(x.computer_id), host: opt(x, 'host', str), apex: opt(x, 'apex', word(APEX_MODES)), status: opt(x, 'status', word(POINT_STATUSES)),
    port: opt(x, 'port', (v) => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 65535 ? v : bad())),
    program: opt(x, 'program', str),
    targetPath: opt(x, 'target_path', str),
  };
}

export function parseDomain(raw: unknown): Domain | null {
  return attempt(() => domainOf(raw));
}

export interface DomainPage {
  readonly items: readonly Domain[];
  readonly nextCursor: string | null;
}
export function parseDomainPage(raw: unknown): DomainPage | null {
  return attempt(() => {
    if (!isObj(raw)) return bad();
    return { items: list(raw.items, domainOf), nextCursor: opt(raw, 'next_cursor', hex) };
  });
}

// ── TLD catalogue ──

export interface Tld {
  readonly tld: string;
  readonly modes: readonly (Mode | 'other')[];
  readonly registerCents: number | null;
  readonly renewCents: number | null;
  readonly postExpiryCents: number | null;
  readonly restoreCents: number | null;
  readonly discount: Discount | null;
  readonly graceDays: number | null;
  readonly redemptionDays: number | null;
  readonly minYears: number | null;
  readonly maxYears: number | null;
  /** The registry's ceiling for a renewal: how far past today an expiry may reach, in years (null: not said). */
  readonly ceilingYears?: number | null;
  readonly httpsOnly: boolean | null;
  /** WHOIS privacy for this ending: true = included (free), false = not available (the contact details may be shown in
   *  public WHOIS); null = not said. */
  readonly whoisPrivacy: boolean | null;
  /** The owner details this ending takes, when the catalogue says (null: the page's own checks only). */
  readonly contactRules: ContactRules | null;
  /** How wanted the ending is (1 = most), when the catalogue says: a name typed alone is checked under the ranked endings
   *  first. Absent or null: not ranked. */
  readonly popularityRank?: number | null;
}
export interface ContactRules {
  /** Plain letters only (A-Z, digits, the usual marks): an accent is offered a plain spelling, never changed by itself. */
  readonly asciiOnly: boolean;
  /** The most characters of the owner's first and last name together (with the space between them). */
  readonly ownerNameMax: number | null;
  /** A postal code is needed, except for a country without postal codes. */
  readonly postcodeRequired: boolean;
}
/** The longest term one order takes for an ending (null: the catalogue does not say): the ending's own longest, at most
 *  what this account may order at once (`perOrder`; null while that is not read), never under the ending's shortest. */
export function longestOrder(r: Pick<Tld, 'minYears' | 'maxYears'>, perOrder: number | null | undefined): number | null {
  if (r.maxYears === null) return null;
  return Math.max(r.minYears ?? 1, perOrder != null && perOrder > 0 ? Math.min(perOrder, r.maxYears) : r.maxYears);
}
/** Prices are US dollars; a row in another currency is not one the page can show (unreadable). */
const usdOnly = (o: Record<string, unknown>): void => {
  if (o.currency !== undefined && o.currency !== null && o.currency !== 'USD') bad();
};
function tldOf(v: unknown): Tld {
  if (!isObj(v)) return bad();
  usdOnly(v);
  return {
    tld: str(v.tld),
    modes: opt(v, 'modes', (m) => list(m, word(MODES))) ?? [],
    registerCents: opt(v, 'register_cents', count),
    renewCents: opt(v, 'renew_cents', count),
    postExpiryCents: opt(v, 'post_expiry_renew_cents', count),
    restoreCents: opt(v, 'restore_cents', count),
    discount: opt(v, 'first_year_discount', discountOf),
    graceDays: opt(v, 'grace_days', count),
    redemptionDays: opt(v, 'redemption_days', count),
    minYears: opt(v, 'min_years', count),
    maxYears: opt(v, 'max_years', count),
    ceilingYears: opt(v, 'term_ceiling_years', count),
    httpsOnly: opt(v, 'https_only', bool),
    whoisPrivacy: opt(v, 'whois_privacy', bool),
    contactRules: opt(v, 'contact_rules', contactRulesOf),
    // An older API sends no rank; a rank that isn't a whole number from 1 is read as none (the row stays readable).
    popularityRank: typeof v.popularity_rank === 'number' && Number.isSafeInteger(v.popularity_rank) && v.popularity_rank >= 1 ? v.popularity_rank : null,
  };
}
/** What a registration takes of the owner's details (the catalogue row's, or the held domain's own on its owner read). */
const contactRulesOf = (x: unknown) => (isObj(x)
  ? { asciiOnly: opt(x, 'ascii_only', bool) ?? false, ownerNameMax: opt(x, 'owner_name_max', count), postcodeRequired: opt(x, 'postcode_required', bool) ?? false }
  : bad());
/** The held domain's own owner-detail rules on its owner read (from the registrar that holds it), when the read has them. */
/** The domain's latest owner-detail change, as its owner read says it (null: none, or not said). */
export interface RegistrantChange { readonly id: string; readonly state: 'confirming' | 'applied' | 'not_applied' | 'other' }
export function parseRegistrantChange(raw: unknown): RegistrantChange | null {
  return attempt(() => (isObj(raw)
    ? (opt(raw, 'latest_change', (x) => (isObj(x) ? { id: str(x.id), state: word(['confirming', 'applied', 'not_applied'] as const)(x.state) } : bad())) ?? null)
    : null));
}
export function parseRegistrantRules(raw: unknown): ReturnType<typeof contactRulesOf> | null {
  return attempt(() => (isObj(raw) ? (opt(raw, 'contact_rules', contactRulesOf) ?? null) : null));
}
export function parseTlds(raw: unknown): Tld[] | null {
  return attempt(() => (isObj(raw) ? list(raw.items, tldOf) : bad()));
}
/** The catalogue's WHOIS privacy default for a new registration (null: not said; the checkout then starts it on). */
export function parsePrivacyDefault(raw: unknown): boolean | null {
  return attempt(() => (isObj(raw) ? opt(raw, 'whois_privacy_default', bool) : bad()));
}

// ── Availability and quote ──

export interface Price {
  readonly registerCents: number | null;
  readonly renewCents: number | null;
  readonly discount: Discount | null;
}
export interface CheckResult {
  readonly name: string;
  readonly status: CheckStatus | 'other';
  readonly price: Price | null;
  readonly modes: readonly (Mode | 'other')[];
}
function checkOf(v: unknown): CheckResult {
  if (!isObj(v)) return bad();
  const price = opt(v, 'price', (p) => {
    if (!isObj(p)) return bad();
    usdOnly(p);
    return { registerCents: opt(p, 'register_cents', count), renewCents: opt(p, 'renew_cents', count), discount: opt(p, 'first_year_discount', discountOf) };
  });
  return { name: str(v.name), status: word(CHECK_STATUSES)(v.status), price, modes: opt(v, 'modes', (m) => list(m, word(MODES))) ?? [] };
}
export function parseCheck(raw: unknown): CheckResult[] | null {
  return attempt(() => (isObj(raw) ? list(raw.items, checkOf) : bad()));
}

export interface Quote {
  readonly name: string;
  readonly action: 'register' | 'renew' | 'other';
  readonly years: number;
  readonly totalCents: number;
  readonly renewalChargeCents: number | null;
  readonly newExpiresAt: string | null;
  /** A renewal's quote: the expiry it was priced from (the domain's own at the time; null: not said). */
  readonly baseExpiresAt?: string | null;
  readonly grace: boolean | null;
  readonly httpsOnly: boolean | null;
  readonly discount: Discount | null;
  readonly coverage: Coverage | 'other' | null;
  /** Where the registration agreement the buyer accepts can be read (null: the quote names no address). */
  readonly agreementUrl?: string | null;
}
/** The registration agreement's address, as a quote or the read of an owner names it (`agreement_url`). Only an https
 *  address is followed. An absent one, or anything else, is none: the page then shows the words alone, never a dead
 *  link, and the rest of the read stays good. */
export function agreementUrlOf(raw: unknown): string | null {
  const v = isObj(raw) ? raw.agreement_url : undefined;
  if (typeof v !== 'string' || !/^https:\/\/[^\s]+$/.test(v)) return null;
  try {
    return new URL(v).protocol === 'https:' ? v : null;
  } catch {
    return null;
  }
}
export function parseQuote(raw: unknown): Quote | null {
  return attempt(() => {
    if (!isObj(raw)) return bad();
    // A quote is money: its currency must be said and be dollars.
    if (raw.currency !== 'USD') bad();
    return {
      name: str(raw.name),
      action: word(['register', 'renew'] as const)(raw.action),
      years: count(raw.years),
      totalCents: count(raw.total_cents),
      renewalChargeCents: opt(raw, 'renewal_charge_cents', count),
      newExpiresAt: opt(raw, 'new_expires_at', time),
      baseExpiresAt: opt(raw, 'base_expires_at', time),
      grace: opt(raw, 'grace', bool),
      httpsOnly: opt(raw, 'https_only', bool),
      discount: opt(raw, 'first_year_discount', discountOf),
      coverage: opt(raw, 'wallet_coverage', word(COVERAGES)),
      agreementUrl: agreementUrlOf(raw),
    };
  });
}

export interface Limit {
  readonly used: number | null;
  readonly max: number | null;
}
export interface Limits {
  /** Whether DNS records can be changed now, when the API says (null: not said; the write's own answer decides). */
  readonly dnsWrites: boolean | null;
  /** Whether a domain can be pointed now, when the API says. */
  readonly pointing: boolean | null;
  /** Whether a point may also send the domain itself on to www (apex "redirect"); off, a point serves www only. */
  readonly apexRedirect: boolean | null;
  /** Whether domains can be bought and renewed now (register, renew, auto-renew), when the API says. false: those
   *  routes answer 503 and the page keeps them off; null: not said, the press's own answer decides. */
  readonly purchase: boolean | null;
  readonly registrationsDay: Limit | null;
  readonly domainsHeld: Limit | null;
  readonly contacts: Limit | null;
  readonly yearsPerOrder: number | null;
}
export function parseLimits(raw: unknown): Limits | null {
  return attempt(() => {
    if (!isObj(raw)) return bad();
    const lim = (x: unknown): Limit => (isObj(x) ? { used: opt(x, 'used', count), max: opt(x, 'max', count) } : bad());
    return {
      registrationsDay: opt(raw, 'registrations_day', lim),
      domainsHeld: opt(raw, 'domains_held', lim),
      contacts: opt(raw, 'contacts', lim),
      yearsPerOrder: opt(raw, 'years_per_order', (x) => (isObj(x) ? opt(x, 'max', count) : bad())),
      dnsWrites: opt(raw, 'dns_writes_enabled', bool),
      pointing: opt(raw, 'point_enabled', bool),
      apexRedirect: opt(raw, 'apex_redirect_enabled', bool),
      purchase: opt(raw, 'purchase_enabled', bool),
    };
  });
}

// ── Orders (a registration or a renewal) ──

export const ORDER_STATUSES = ['queued', 'submitted', 'waiting_registry', 'completed', 'failed'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const ORDER_KINDS = ['register', 'renew', 'restore', 'transfer_in'] as const;
export type OrderKind = (typeof ORDER_KINDS)[number];
export interface Refund {
  readonly status: 'completed' | 'other';
  readonly amountCents: number;
}
export interface Order {
  readonly id: string;
  readonly kind: OrderKind | 'other';
  readonly name: string;
  readonly domainId: string | null;
  readonly years: number | null;
  readonly status: OrderStatus | 'other';
  /** true while Hoody confirms with the registry whether a sent order went through: never sent again, only read. */
  readonly outcomePending: boolean;
  /** What was charged; null when this session may not see it (the key absent). */
  readonly totalCents: number | null;
  /** The refund of a failed order; null: none; 'hidden': this session may not see money (the key absent). */
  readonly refund: Refund | null | 'hidden';
  readonly createdAt: string | null;
  readonly completedAt: string | null;
  /** The expiry the order settled at (a renewal's result); null until settled, or from an API that does not send it. */
  readonly resultExpiresAt: string | null;
  /** Why a failed order failed: the registry refused what was sent, nothing reached the registry, or support settled it. */
  readonly failure: 'refused' | 'not_sent' | 'resolved' | 'other' | null;
  /** The part of the refund that paid off credit owed instead of going back to the wallet (null: none known). */
  readonly refundDebtCents: number | null;
}
function orderOf(v: unknown): Order {
  if (!isObj(v)) return bad();
  const refund = Object.hasOwn(v, 'refund')
    ? opt(v, 'refund', (x) => (isObj(x) ? { status: word(['completed'] as const)(x.status), amountCents: count(x.amount_cents) } : bad()))
    : 'hidden';
  return {
    id: hex(v.id),
    kind: word(ORDER_KINDS)(v.kind),
    name: str(v.name),
    domainId: opt(v, 'domain_id', hex),
    years: opt(v, 'years', count),
    status: word(ORDER_STATUSES)(v.status),
    outcomePending: opt(v, 'outcome_pending', bool) ?? false,
    totalCents: opt(v, 'total_cents', count),
    refund,
    createdAt: opt(v, 'created_at', time),
    completedAt: opt(v, 'completed_at', time),
    resultExpiresAt: opt(v, 'result_expires_at', time),
    failure: opt(v, 'failure', word(['refused', 'not_sent', 'resolved'] as const)),
    refundDebtCents: opt(v, 'refund_debt_paid_cents', count),
  };
}
export function parseOrder(raw: unknown): Order | null {
  return attempt(() => orderOf(raw));
}
export interface OrderPage {
  readonly items: readonly Order[];
  readonly nextCursor: string | null;
}
export function parseOrderPage(raw: unknown): OrderPage | null {
  return attempt(() => {
    if (!isObj(raw)) return bad();
    return { items: list(raw.items, orderOf), nextCursor: opt(raw, 'next_cursor', hex) };
  });
}
/** An order that is still on its way: read it again (never send it again). */
export const orderOpen = (o: Pick<Order, 'status' | 'outcomePending'>): boolean =>
  o.outcomePending || o.status === 'queued' || o.status === 'submitted' || o.status === 'waiting_registry';
/** What a buy or a renewal answered (202): the order and the domain, and whether this key had already been used. */
export interface Accepted {
  readonly order: Order;
  readonly domain: Domain | null;
  readonly replayed: boolean;
}
export function parseAccepted(raw: unknown): Accepted | null {
  return attempt(() => {
    if (!isObj(raw)) return bad();
    return { order: orderOf(raw.order), domain: opt(raw, 'domain', domainOf), replayed: opt(raw, 'replayed', bool) ?? false };
  });
}
/** What turning auto-renew on or off answered: the domain, and whether the new lead time makes it renew within the hour. */
export interface AutoRenewAnswer {
  readonly domain: Domain | null;
  readonly withinHour: boolean;
}
export function parseAutoRenew(raw: unknown): AutoRenewAnswer | null {
  return attempt(() => {
    if (!isObj(raw)) return bad();
    return { domain: opt(raw, 'domain', domainOf), withinHour: opt(raw, 'renews_within_hour', bool) ?? false };
  });
}

/** The days before expiry a renewal may be charged (the API's renew_lead_days bounds). */
export const LEAD_DAYS = { min: 7, max: 120, default: 35 } as const;
/** A whole number of lead days in the API's bounds, else null. */
export function leadDaysOf(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,3}$/.test(t)) return null;
  const n = Number(t);
  return n >= LEAD_DAYS.min && n <= LEAD_DAYS.max ? n : null;
}
/** The longest a domain may be held, counted from today (the API's 10 years). */
export const MAX_TERM_YEARS = 10;
/** A time plus whole years in UTC; 29 February lands on 28 February (the API's addYearsUtc). */
export function addYearsUtc(ms: number, years: number): number {
  const out = new Date(ms);
  const month = out.getUTCMonth();
  out.setUTCFullYear(out.getUTCFullYear() + years);
  if (out.getUTCMonth() !== month) out.setUTCDate(0);
  return out.getTime();
}
/** How many years a renewal may add now, as the API counts it: not more than one order may add (the longest term the API
 *  sells now, and the account's longest order), not fewer than the ending's least, and the expiry plus the years may not
 *  pass today plus the registry's ceiling (`ceilingYears`, at most 10; 10 when not said). The two caps are kept apart: a
 *  short longest term never lowers the ceiling. In its grace period a domain renews for exactly 1 year, and an ending
 *  whose least term is longer cannot be renewed then online. max 0: none fits. */
export function renewYears(
  expiresAt: string | null, tld: RenewalTerms | undefined, grace: boolean, now = Date.now(), yearsPerOrder: number | null = null,
): { min: number; max: number; why?: 'graceTerm' | 'accountCap' | 'closed' | 'movedAway' } {
  // Moved to another registrar: no renewal here at all, before anything else (never Support's, never grace's).
  if (tld?.movedAway === true) return { min: 1, max: 0, why: 'movedAway' };
  // The renewal window has closed (no grace period, or its end has passed, whatever the status says yet): no renewal at
  // all, online or by support (why).
  if (tld?.closesAt != null && now >= tld.closesAt) return { min: 1, max: 0, why: 'closed' };
  // An ending whose least term is longer than a year has no online renewal in grace, nor one the domain's own facts say
  // is not sold online: support renews it (why).
  if (grace) return (tld?.minYears ?? 1) > 1 || tld?.graceUnsold === true ? { min: 1, max: 0, why: 'graceTerm' } : { min: 1, max: 1 };
  const min = Math.max(1, tld?.minYears ?? 1);
  // The ending's longest term as the API says it (the longest one priced now); bounds that say none offer only the least.
  const most = Math.min(MAX_TERM_YEARS, tld?.maxYears ?? min);
  // The account's longest order caps one renewal too (the API refuses more: DOMAIN_LIMIT_REACHED).
  const perOrder = yearsPerOrder !== null && yearsPerOrder > 0 ? yearsPerOrder : MAX_TERM_YEARS;
  // The account's longest order is shorter than the ending's least term: no renewal fits on this account (support).
  if (perOrder < min) return { min, max: 0, why: 'accountCap' };
  const at = expiresAt ? Date.parse(expiresAt) : Number.NaN;
  if (!Number.isFinite(at)) return { min, max: Math.max(min, Math.min(most, perOrder)) };
  const ceiling = addYearsUtc(now, Math.min(MAX_TERM_YEARS, tld?.ceilingYears ?? MAX_TERM_YEARS));
  let max = most;
  while (max > 0 && addYearsUtc(at, max) > ceiling) max -= 1;
  max = Math.min(max, perOrder);
  return max < min ? { min, max: 0 } : { min, max };
}

/** In its grace period as the API judges it: expired, or past its expiry before the hourly expiry run marks it. */
export const inGrace = (d: Pick<Domain, 'status' | 'expiresAt'>, now = Date.now()): boolean =>
  d.status === 'expired' || (d.status === 'active' && d.expiresAt !== null && Date.parse(d.expiresAt) <= now);
/** The instant renewal closes for good, ms: the API's `grace_ends_at`, else the expiry plus the ending's grace days (the
 *  expiry itself for an ending without a grace period). null: not known. */
export function renewalClosesAt(d: Pick<Domain, 'expiresAt' | 'renewal'>, graceDays: number | null | undefined): number | null {
  const said = d.renewal?.graceEndsAt ? Date.parse(d.renewal.graceEndsAt) : Number.NaN;
  if (Number.isFinite(said)) return said;
  const at = d.expiresAt ? Date.parse(d.expiresAt) : Number.NaN;
  return graceDays != null && Number.isFinite(at) ? at + graceDays * 86_400_000 : null;
}
/** The longest one wake-up timer waits (a day, well under what a browser timer holds): a boundary further away is reached
 *  by plain wake-ups that only re-arm. */
export const BOUNDARY_WAKE_MAX_MS = 86_400_000;
/** The next wake-up toward the next boundary still ahead (`at`, ms; a boundary passed less than a second ago still
 *  counts): its delay (a second past the boundary, or BOUNDARY_WAKE_MAX_MS when it is further), and whether it reaches the
 *  boundary (then the page reads the domain again). null: no boundary ahead. */
export function boundaryWake(now: number, at: readonly number[]): { delay: number; reaches: boolean } | null {
  const next = at.filter((x) => Number.isFinite(x) && x > now - 1000).sort((a, b) => a - b)[0];
  if (next === undefined) return null;
  const left = Math.max(0, next - now) + 1000;
  return left > BOUNDARY_WAKE_MAX_MS ? { delay: BOUNDARY_WAKE_MAX_MS, reaches: false } : { delay: left, reaches: true };
}
/** The renewal window has closed: in redemption or later, or past the instant renewal closes (at once on the clock, before
 *  the hourly expiry run moves the status). Nothing renews it then, online or by support. */
export function renewalWindowClosed(d: Pick<Domain, 'status' | 'expiresAt' | 'renewal'>, tld: RenewalTerms | undefined, now = Date.now()): boolean {
  if (d.status === 'redemption' || d.status === 'pending_delete' || d.status === 'deleted') return true;
  if (d.status !== 'active' && d.status !== 'expired') return false;
  const closes = tld?.closesAt ?? renewalClosesAt(d, tld?.graceDays ?? d.renewal?.graceDays);
  return closes !== null && now >= closes;
}
/** In grace with no online renewal, so support renews it: an ending whose least term is longer than a year (.ai), or one
 *  whose grace renewal is not sold online, and only while the window is still open (a closed one renews no more). */
export const graceNeedsSupport = (d: Pick<Domain, 'status' | 'expiresAt'> & Partial<Pick<Domain, 'renewal'>>, tld: RenewalTerms | undefined, now = Date.now()): boolean => {
  if (!inGrace(d, now)) return false;
  // Moved to another registrar: nobody here renews it, Support neither.
  if (d.renewal?.movedAway === true) return false;
  if (renewalWindowClosed({ renewal: null, ...d }, tld, now)) return false;
  return (tld?.minYears ?? 1) > 1 || tld?.graceUnsold === true;
};
/** The renewal bounds of a held domain: its ending's catalogue facts (`graceUnsold`: no grace renewal is sold online). */
export interface RenewalTerms {
  readonly minYears: number | null;
  /** The longest one renewal order may add. */
  readonly maxYears?: number | null;
  /** The registry's ceiling: how far past today an expiry may reach, in years (not said: 10). */
  readonly ceilingYears?: number | null;
  readonly graceDays?: number | null;
  readonly graceUnsold?: boolean;
  /** The instant (ms) renewal closes for good for the held domain (`renewalClosesAt`); null or absent: not known. */
  readonly closesAt?: number | null;
  /** The held domain was seen moved to another registrar: no renewal here (`renewYears` says why: 'movedAway'). */
  readonly movedAway?: boolean;
}
/** The bounds a held domain renews within: its ending as the catalogue lists it, or, for an ending the catalogue no longer
 *  lists (sales of it are off, the domain still renews), the domain's own renewal facts, which the API reads from the
 *  ending it was bought under: in its grace period, no price means no renewal sold online (support renews it); before,
 *  one renewal adds at least the years its price is for. */
export function renewalTerms(d: Pick<Domain, 'status' | 'expiresAt' | 'renewal'>, tld: RenewalTerms | undefined, now = Date.now()): RenewalTerms | undefined {
  const terms = termsOf(d, tld, now);
  // With the instant the held domain's renewal window closes (the read's own, else its expiry plus the grace days), and
  // whether it was seen moved to another registrar (it renews here no more).
  return terms ? { ...terms, closesAt: renewalClosesAt(d, terms.graceDays ?? d.renewal?.graceDays), movedAway: d.renewal?.movedAway === true } : undefined;
}
function termsOf(d: Pick<Domain, 'status' | 'expiresAt' | 'renewal'>, tld: RenewalTerms | undefined, now: number): RenewalTerms | undefined {
  const r = d.renewal;
  // The domain's own bounds come first where the read says them (the ending as it was bought; the catalogue may no longer
  // list it, or list it at another provider's bounds); the catalogue fills in what the read leaves out.
  const own = r && (r.minYears != null || r.maxYears != null || r.graceDays != null || r.graceOnline != null || r.ceilingYears != null) ? r : null;
  if (own) {
    return {
      minYears: own.minYears ?? tld?.minYears ?? null,
      maxYears: own.maxYears ?? tld?.maxYears ?? null,
      ceilingYears: own.ceilingYears ?? tld?.ceilingYears ?? null,
      graceDays: own.graceDays ?? tld?.graceDays ?? null,
      graceUnsold: own.graceOnline === false || (own.graceOnline == null && tld?.graceUnsold === true),
    };
  }
  if (tld) return tld;
  if (!r) return undefined;
  if (inGrace(d, now)) return { minYears: null, maxYears: null, graceUnsold: r.chargeCents === null };
  return { minYears: r.years, maxYears: null };
}
/** The registrant of a purchase: a saved contact (its id), or details typed at checkout. */
/** A saved owner's `updatedAt`: the contact's updated_at the buyer saw (sent as contact_updated_at). */
export type Owner = { readonly kind: 'saved'; readonly id: string; readonly updatedAt?: string | null } | { readonly kind: 'new'; readonly fields: ContactFields; readonly save: boolean };
/** The body of a registration, every choice the person saw sent as it was (the same choices give the same body, so a
 *  retry with the same key is the same request). */
export function registerBody(v: {
  name: string; years: number; owner: Owner; autoRenew: boolean; maxCents: number; key: string;
  /** The owner's WHOIS privacy choice; left out only when repeating a send made without it (the same request again). */
  whoisPrivacy?: boolean;
  /** An ending without WHOIS privacy: the buyer accepted that the contact details may be shown in public WHOIS. */
  acceptPublicWhois?: boolean;
}): Record<string, unknown> {
  const owner = v.owner.kind === 'saved'
    ? { contact_id: v.owner.id, ...(v.owner.updatedAt ? { contact_updated_at: v.owner.updatedAt } : {}) }
    : (() => {
        const { label: _label, ...details } = contactBody(v.owner.fields);
        // A contact saved here is labelled by the API ("Registrant of <name>"): the form asks no label.
        return { contact: details, save_contact: v.owner.save };
      })();
  return {
    name: v.name,
    years: v.years,
    registration_mode: 'own_name',
    ...owner,
    auto_renew: v.autoRenew,
    ...(v.whoisPrivacy !== undefined ? { whois_privacy: v.whoisPrivacy } : {}),
    ...(v.acceptPublicWhois ? { accept_public_whois: true } : {}),
    accept_registration_agreement: true,
    idempotency_key: v.key,
    max_charge_cents: v.maxCents,
  };
}
/** The body of a renewal: the expiry the person was shown (never applied twice), the years and the most it may charge. */
export function renewBody(v: { years: number; expected: string; maxCents: number; key: string }): Record<string, unknown> {
  return { years: v.years, expected_expires_at: v.expected, idempotency_key: v.key, max_charge_cents: v.maxCents };
}
/** An idempotency key the API takes (8 to 128 of letters, digits, . _ : -). */
export const isBuyKey = (k: string): boolean => /^[A-Za-z0-9._:-]{8,128}$/.test(k);

// ── DNS ──

export interface DnsRecord {
  readonly id: string;
  readonly type: RecordType | 'other';
  readonly name: string;
  readonly value: string;
  readonly priority: number | null;
  readonly weight: number | null;
  readonly port: number | null;
  /** The cache time it is served with, in seconds (null: not known). */
  readonly ttl: number | null;
  /** null: the person's own record. 'point' / 'mail': kept by that feature, never edited here. */
  readonly managedBy: (typeof MANAGED_BY)[number] | 'other' | null;
}
function recordOf(v: unknown): DnsRecord {
  if (!isObj(v)) return bad();
  return {
    id: hex(v.id),
    type: word(RECORD_TYPES)(v.type),
    name: str(v.name),
    value: str(v.value),
    priority: opt(v, 'priority', count),
    weight: opt(v, 'weight', count),
    port: opt(v, 'port', count),
    ttl: opt(v, 'ttl', count),
    managedBy: opt(v, 'managed_by', word(MANAGED_BY)),
  };
}
/** One read of the records: the list and the version it belongs to (the If-Match of the next whole-set replace). */
export interface DnsList {
  readonly items: readonly DnsRecord[];
  readonly zoneVersion: number;
  readonly etag: string;
}
const etagOf = (v: unknown): string => (typeof v === 'string' && ETAG.test(v) ? v : bad());
export function parseDnsList(raw: unknown): DnsList | null {
  return attempt(() => {
    if (!isObj(raw)) return bad();
    const zoneVersion = count(raw.zone_version);
    const etag = etagOf(raw.etag);
    // The two must name the same version: a list that says otherwise is not one the page can write against.
    if (etag !== `zone:v${zoneVersion}`) bad();
    return { items: list(raw.items, recordOf), zoneVersion, etag };
  });
}
/** What a DNS write answers: the new version and whether it is published yet. */
export interface DnsWrite {
  readonly zoneVersion: number;
  readonly etag: string;
  readonly publishStatus: PublishStatus | 'other' | null;
}
export function parseDnsWrite(raw: unknown): DnsWrite | null {
  return attempt(() => {
    if (!isObj(raw)) return bad();
    const zoneVersion = count(raw.zone_version);
    const etag = etagOf(raw.etag);
    if (etag !== `zone:v${zoneVersion}`) bad();
    return { zoneVersion, etag, publishStatus: opt(raw, 'publish_status', word(PUBLISH_STATUSES)) };
  });
}

/** A record as it is sent: the API's DnsRecordInput. `ttl` only on a domain whose DNS takes a cache time (`ttlRule`);
 *  elsewhere it is left out (the API refuses one there). */
export interface RecordInput {
  readonly type: RecordType;
  readonly name: string;
  readonly value: string;
  readonly priority?: number;
  readonly weight?: number;
  readonly port?: number;
  readonly ttl?: number;
}
export const needsPriority = (t: RecordType): boolean => t === 'MX' || t === 'SRV';
export const needsWeightPort = (t: RecordType): boolean => t === 'SRV';

/** The cache times (TTL, seconds) a record may have, and the one it gets when none is chosen (the API's own bounds). */
export const TTL_MIN = 300;
export const TTL_MAX = 86400;
export const TTL_DEFAULT = 3600;
export interface TtlRule { readonly min: number; readonly max: number; readonly def: number }
/** The domain's TTL rule, or null when its DNS takes no cache time per record (then no record carries one). */
export function ttlRule(d: Pick<Domain, 'dns'>): TtlRule | null {
  if (d.dns?.ttlEditable !== true) return null;
  return { min: d.dns.ttlMin ?? TTL_MIN, max: d.dns.ttlMax ?? TTL_MAX, def: d.dns.ttlDefault ?? TTL_DEFAULT };
}

/** The record as it would be sent again (its own fields only, for the type it is). null for a type the page cannot send.
 *  With `ttl` (the domain takes a cache time), its TTL as read (the default when the read names none). */
export function inputOf(r: DnsRecord, ttl: TtlRule | null = null): RecordInput | null {
  if (r.type === 'other') return null;
  return {
    type: r.type,
    name: r.name,
    value: r.value,
    ...(needsPriority(r.type) && r.priority !== null ? { priority: r.priority } : {}),
    ...(needsWeightPort(r.type) && r.weight !== null ? { weight: r.weight } : {}),
    ...(needsWeightPort(r.type) && r.port !== null ? { port: r.port } : {}),
    ...(ttl ? { ttl: r.ttl ?? ttl.def } : {}),
  };
}

/** An IPv6 address as eight 16-bit groups, or null (the API's own reading, an IPv4 tail included). */
function v6Groups(text: string): number[] | null {
  if (!isIpv6(text)) return null;
  let body = text.toLowerCase();
  const tail: number[] = [];
  const last = body.lastIndexOf(':');
  if (body.slice(last + 1).includes('.')) {
    const o = body.slice(last + 1).split('.').map(Number);
    tail.push((o[0]! << 8) | o[1]!, (o[2]! << 8) | o[3]!);
    body = body.slice(0, last + 1);
    if (!body.endsWith('::')) body = body.slice(0, -1);
  }
  const halves = body.split('::');
  // Every group is 1 to 4 hex digits, read as hex: anything else is no address (never a number parsed out of it).
  const groups = (part: string): number[] | null => {
    if (part === '') return [];
    const gs = part.split(':');
    return gs.every((g) => /^[0-9a-f]{1,4}$/.test(g)) ? gs.map((g) => parseInt(g, 16)) : null;
  };
  const headOrNull = groups(halves[0]!);
  const restOrNull = halves.length === 2 ? groups(halves[1]!) : [];
  if (headOrNull === null || restOrNull === null) return null;
  const head = headOrNull;
  const rest = restOrNull;
  const total = head.length + rest.length + tail.length;
  const all = [...head, ...new Array<number>(Math.max(0, 8 - total)).fill(0), ...rest, ...tail];
  return all.length === 8 ? all : null;
}
/** RFC 5952 text, as the API stores an AAAA value: lower case, no leading zeros, the longest run of two or more zero groups as `::`. */
function v6Text(g: readonly number[]): string {
  let start = -1;
  let len = 0;
  for (let i = 0; i < 8;) {
    if (g[i] !== 0) { i += 1; continue; }
    let j = i;
    while (j < 8 && g[j] === 0) j += 1;
    if (j - i > len && j - i >= 2) { start = i; len = j - i; }
    i = j;
  }
  const hex = (l: readonly number[]) => l.map((x) => x.toString(16)).join(':');
  return start < 0 ? hex(g) : `${hex(g.slice(0, start))}::${hex(g.slice(start + len))}`;
}

/** A record's owner name as it is checked, sent and compared: trimmed, lower case, and an empty name is the domain itself
 *  ('@'), as the API stores it. */
export function recordName(raw: string): string {
  return raw.trim().toLowerCase() || '@';
}

/** `recordName` for a name that may be written in full, as Email and other services show it: `domain` at its end is cut
 *  off, with or without a last dot ("www.ada.dev" and "www.ada.dev." are www), and the domain itself is '@'. The API
 *  takes the short name only. Cut at a dot only: "myada.dev" and "ada.dev.example.net" are not names of ada.dev and
 *  stay as written. */
export function shortName(raw: string, domain?: string): string {
  const name = recordName(raw);
  if (!domain) return name;
  const zone = domain.toLowerCase();
  let rest = name.replace(/\.$/, '');
  if (rest !== zone && !rest.endsWith(`.${zone}`)) return name;
  while (rest.endsWith(`.${zone}`)) rest = rest.slice(0, -zone.length - 1);
  // Nothing before the dot (".ada.dev") is no name: left as written, for `nameProblem` to say so.
  return rest === '' ? name : rest === zone ? '@' : rest;
}

/** A name with a dot at its end is written in full: outside `domain`, it is no name of this domain. */
export const isFullNameElsewhere = (raw: string, domain?: string): boolean => /^[^.]+(\.[^.]+)+\.$/.test(shortName(raw, domain));

/** Endings that say a name was written in full; the domain's own ending is one too. */
const FULL_NAME_ENDINGS: readonly string[] = ['com', 'net', 'org'];
/** A name that reads as one of another domain ("www.example.net", "myada.dev" or "ada.dev.example.net" typed for
 *  ada.dev). Saved, it would only answer under this domain ("www.example.net.ada.dev"). Who means that types it in full,
 *  which is never ambiguous. */
export function looksElsewhere(raw: string, domain: string): boolean {
  const name = recordName(raw);
  if (shortName(name, domain) !== name) return false;
  if (isFullNameElsewhere(name, domain)) return true;
  const zone = domain.toLowerCase();
  const labels = name.split('.');
  if (labels.length < 2) return false;
  const last = labels[labels.length - 1]!;
  return name.endsWith(zone) || `.${name}.`.includes(`.${zone}.`) || last === zone.split('.').pop() || FULL_NAME_ENDINGS.includes(last);
}

/** A record as the API stores it: the name trimmed and in lower case, an empty one as '@' (`recordName`); an IPv6 address
 *  in its canonical text; a host name in lower case without a trailing dot; an IPv4 address and a TXT value as written.
 *  Sent in this form, a record reads back the same. */
export function canonicalRecord(r: RecordInput): RecordInput {
  const v = r.type === 'TXT' ? r.value : r.value.trim();
  const g = r.type === 'AAAA' ? v6Groups(v) : null;
  const value = r.type === 'AAAA' ? (g ? v6Text(g) : v.toLowerCase()) : r.type === 'CNAME' || r.type === 'MX' || r.type === 'SRV' ? v.toLowerCase().replace(/\.$/, '') : v;
  return { ...r, name: recordName(r.name), value };
}

/** How the API compares two records (its unique rule), on the stored form: type, name, value, priority, weight and port. */
export function recordKey(r: { type: string; name: string; value: string; priority?: number | null; weight?: number | null; port?: number | null }): string {
  const c = (RECORD_TYPES as readonly string[]).includes(r.type) ? canonicalRecord({ type: r.type as RecordType, name: r.name, value: r.value }) : { name: recordName(r.name), value: r.value };
  return [r.type, c.name, c.value, r.priority ?? -1, r.weight ?? -1, r.port ?? -1].join('\u0000');
}
/** The record and its cache time: what a write must leave for it to be done (the same record with another TTL is a
 *  change). A record without a TTL (a domain whose DNS takes none) compares by `recordKey` alone. */
export function recordStateKey(r: Parameters<typeof recordKey>[0] & { ttl?: number | null }): string {
  return r.ttl === undefined || r.ttl === null ? recordKey(r) : `${recordKey(r)}\u0000${r.ttl}`;
}

/** The person's own records (the ones a whole-set replace sends and replaces). */
export const ownRecords = (items: readonly DnsRecord[]): DnsRecord[] => items.filter((r) => r.managedBy === null);

const LABEL = /^(?:\*|[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?)$/;
const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
const HOST_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const HOST_LABEL_UNDERSCORE = /^[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?$/;
/** The last label of a host name: letters only, or an IDN ending in its ASCII form. */
const TLD_LABEL = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;

/** A full host name as the API takes it for a CNAME, MX or SRV target (its normalizeHost): at least two labels, the last
 *  shaped like an ending, so an address or a bare label ("mail") is never taken for a host. `_` only in a CNAME target's
 *  labels before the last. A trailing dot is read past. */
export function isHostName(text: string, underscore = false): boolean {
  const host = text.toLowerCase().replace(/\.$/, '');
  if (host.length === 0 || host.length > 253) return false;
  const labels = host.split('.');
  if (labels.length < 2) return false;
  const label = underscore ? HOST_LABEL_UNDERSCORE : HOST_LABEL;
  return labels.slice(0, -1).every((l) => label.test(l)) && TLD_LABEL.test(labels[labels.length - 1]!);
}

/** An IPv6 address in any of its written forms (shape only; the API decides the rest). */
function isIpv6(s: string): boolean {
  if (!/^[0-9a-f:.]+$/i.test(s) || s.includes(':::')) return false;
  const halves = s.split('::');
  if (halves.length > 2) return false;
  const groups = (part: string) => (part === '' ? [] : part.split(':'));
  const all = halves.flatMap(groups);
  const v4 = all.length > 0 && all[all.length - 1]!.includes('.');
  // A dotted quad only as the very last part of the address (`::ffff:192.0.2.1`), never before a `::` or a group.
  if (v4 && (s.endsWith(':') || s.lastIndexOf(':') > s.indexOf('.'))) return false;
  if (v4 && !IPV4.test(all[all.length - 1]!)) return false;
  const hexes = v4 ? all.slice(0, -1) : all;
  if (!hexes.every((g) => /^[0-9a-f]{1,4}$/i.test(g))) return false;
  const n = hexes.length + (v4 ? 2 : 0);
  return halves.length === 2 ? n < 8 : n === 8;
}

/** The longest TXT text the API takes, in bytes (one DNS character-string). */
export const TXT_MAX_BYTES = 255;
/** An IPv4 address a name may point at, as the API judges it: not 0.0.0.0, not loopback (127/8), not multicast (224-239). */
const v4Allowed = (o: readonly number[]): boolean => !(o.every((x) => x === 0) || o[0] === 127 || (o[0]! >= 224 && o[0]! <= 239));
/** The same for an IPv6 address (shape already checked): not ::, not ::1, not multicast (ff00::/8), and an IPv4-mapped one
 *  (::ffff:a.b.c.d) judged as its IPv4 address. */
function v6Allowed(s: string): boolean {
  const text = s.toLowerCase();
  const halves = text.split('::');
  const groups = (part: string): number[] => (part === '' ? [] : part.split(':').flatMap((g) => {
    if (!g.includes('.')) return [parseInt(g, 16)];
    const o = g.split('.').map(Number);
    return [(o[0]! << 8) | o[1]!, (o[2]! << 8) | o[3]!];
  }));
  const head = groups(halves[0]!);
  const tail = halves.length === 2 ? groups(halves[1]!) : [];
  const all = [...head, ...new Array<number>(Math.max(0, 8 - head.length - tail.length)).fill(0), ...tail];
  if (all.length !== 8) return true;
  const unspecified = all.every((g) => g === 0);
  const loopback = all.slice(0, 7).every((g) => g === 0) && all[7] === 1;
  const multicast = (all[0]! & 0xff00) === 0xff00;
  const mapped = all.slice(0, 5).every((g) => g === 0) && all[5] === 0xffff;
  const mappedOk = !mapped || v4Allowed([all[6]! >> 8, all[6]! & 0xff, all[7]! >> 8, all[7]! & 0xff]);
  return !(unspecified || loopback || multicast || !mappedOk);
}

/** A record's owner name, relative to the domain: '@' (or empty: the domain itself), 'www', '*', 'a.b', '_dmarc',
 *  '_sip._tcp'. */
export function nameProblem(raw: string): 'name' | null {
  const name = recordName(raw);
  if (name === '@') return null;
  if (name.length > 253) return 'name';
  const labels = name.split('.');
  return labels.every((l, i) => LABEL.test(l) && (l !== '*' || i === 0)) ? null : 'name';
}

export type RecordProblem = { readonly field: 'name' | 'value' | 'priority' | 'weight' | 'port' | 'ttl'; readonly key: string };
/** The MX/SRV priorities a domain's DNS takes. */
export interface PriorityRange { readonly min: number; readonly max: number }
export const PRIORITY_ANY: PriorityRange = { min: 0, max: 65535 };
/** A domain's priority range: the read's, else every priority the page writes. */
export const priorityRange = (d: Pick<Domain, 'dns'>): PriorityRange => ({ min: d.dns?.priorityMin ?? PRIORITY_ANY.min, max: d.dns?.priorityMax ?? PRIORITY_ANY.max });

/** The first thing to fix before a record is sent, or null. The API checks again and has the last word. With `domain`, a
 *  name written in full ("www.ada.dev" in ada.dev) is read as its short name (`shortName`), which is what a caller sends:
 *  the API refuses the full one. A problem's sentence may name the domain ({{domain}}). */
export function recordProblem(r: RecordInput, domain?: string, priority: PriorityRange = PRIORITY_ANY, ttl: TtlRule | null = null): RecordProblem | null {
  const problem = recordProblemOf(r, domain, priority);
  if (problem) return problem;
  // A cache time outside what this domain's DNS takes (whole seconds, from its least to its most).
  if (r.ttl !== undefined && ttl && !(Number.isInteger(r.ttl) && r.ttl >= ttl.min && r.ttl <= ttl.max)) return { field: 'ttl', key: 'dns.problem.ttl' };
  return null;
}
function recordProblemOf(r: RecordInput, domain?: string, priority: PriorityRange = PRIORITY_ANY): RecordProblem | null {
  const name = shortName(r.name, domain);
  if (nameProblem(name)) return { field: 'name', key: 'dns.problem.name' };
  const v = r.value.trim();
  if (v === '') return { field: 'value', key: 'dns.problem.valueEmpty' };
  if (r.type === 'A' && !IPV4.test(v)) return { field: 'value', key: 'dns.problem.ipv4' };
  if (r.type === 'AAAA' && !isIpv6(v)) return { field: 'value', key: 'dns.problem.ipv6' };
  // An address no one on the internet reaches through a name (unspecified, loopback, multicast): the API refuses it.
  if (r.type === 'A' && !v4Allowed(v.split('.').map(Number))) return { field: 'value', key: 'dns.problem.ipPublic' };
  if (r.type === 'AAAA' && !v6Allowed(v)) return { field: 'value', key: 'dns.problem.ipPublic' };
  if ((r.type === 'CNAME' || r.type === 'MX' || r.type === 'SRV') && !isHostName(v, r.type === 'CNAME')) return { field: 'value', key: 'dns.problem.host' };
  if (r.type === 'CNAME' && name === '@') return { field: 'name', key: 'dns.problem.cnameApex' };
  // A CNAME to its own name (the API refuses it: it would point at itself).
  if (r.type === 'CNAME' && domain && v.toLowerCase().replace(/\.$/, '') === `${name}.${domain.toLowerCase()}`) return { field: 'value', key: 'dns.problem.cnameSelf' };
  if (r.type === 'TXT' && !/^[\x20-\x7e]+$/.test(r.value)) return { field: 'value', key: 'dns.problem.txtChars' };
  if (r.type === 'TXT' && (/^".*"$/.test(r.value) || r.value.includes('" "'))) return { field: 'value', key: 'dns.problem.txtQuoted' };
  // A quote or a bracket inside the text: the DNS service refuses it, so the API does too.
  if (r.type === 'TXT' && /["'()]/.test(r.value)) return { field: 'value', key: 'dns.problem.txtMarks' };
  // Printable ASCII only (above), so each character is one byte: at most 255 of them, as the API counts them.
  if (r.type === 'TXT' && new TextEncoder().encode(r.value).length > TXT_MAX_BYTES) return { field: 'value', key: 'dns.problem.txtLong' };
  const port = (n: number | undefined) => n !== undefined && Number.isInteger(n) && n >= 0 && n <= 65535;
  // The priority this domain's DNS takes (some take 1 to 32767 only: 0 is refused there).
  const inRange = (n: number | undefined) => port(n) && n! >= priority.min && n! <= priority.max;
  if (needsPriority(r.type) && !inRange(r.priority)) return { field: 'priority', key: 'dns.problem.priority' };
  if (needsWeightPort(r.type) && !port(r.weight)) return { field: 'weight', key: 'dns.problem.weight' };
  if (needsWeightPort(r.type) && !port(r.port)) return { field: 'port', key: 'dns.problem.port' };
  return null;
}

/** A cache time in its largest whole unit (86400 is 1 day, 300 is 5 minutes, 90 stays 90 seconds), for its words. */
export function ttlUnit(seconds: number): { readonly unit: 'day' | 'hour' | 'min' | 'sec'; readonly count: number } {
  if (seconds > 0 && seconds % 86400 === 0) return { unit: 'day', count: seconds / 86400 };
  if (seconds > 0 && seconds % 3600 === 0) return { unit: 'hour', count: seconds / 3600 };
  if (seconds > 0 && seconds % 60 === 0) return { unit: 'min', count: seconds / 60 };
  return { unit: 'sec', count: seconds };
}

/** The record's value as one line: "10 mx1.example.net", "0 5 5060 sip.example.net", or the value. */
export function recordData(r: { type: string; value: string; priority?: number | null; weight?: number | null; port?: number | null }): string {
  if (r.type === 'MX') return `${r.priority ?? ''} ${r.value}`.trim();
  if (r.type === 'SRV') return `${r.priority ?? ''} ${r.weight ?? ''} ${r.port ?? ''} ${r.value}`.replace(/\s+/g, ' ').trim();
  return r.value;
}

// ── Records as text (Edit as text: the whole set, one record a line) ──

/** One record a line, as a person writes it: `name TYPE data`, with a TXT value in double quotes; zone-file style
 *  `name ttl TYPE data` when its cache time is not the default (`def`), so the default never shows and a line reads back
 *  as the same record. */
export function recordLine(r: RecordInput, def: number = TTL_DEFAULT): string {
  const data = r.type === 'TXT' ? `"${r.value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"` : recordData(r);
  return r.ttl !== undefined && r.ttl !== def ? `${r.name} ${r.ttl} ${r.type} ${data}` : `${r.name} ${r.type} ${data}`;
}

export interface LineProblem {
  /** 1-based line of the text. */
  readonly line: number;
  readonly key: string;
}
/** `lines`: the text line (1-based) of each record kept, in step with `records` (a refusal naming a record's index names
 *  its line). */
export type ParsedLines = { readonly records: RecordInput[]; readonly problems: LineProblem[]; readonly lines: readonly number[] };

/** One word of a line, and whether it was written in double quotes. */
interface Word {
  readonly text: string;
  readonly quoted: boolean;
}
/** Splits a line into words; a double-quoted run (with \" and \\) is one word. null when a quote is left open. */
function words(line: string): Word[] | null {
  const out: Word[] = [];
  let i = 0;
  while (i < line.length) {
    const c = line[i]!;
    if (c === ' ' || c === '\t') {
      i++;
      continue;
    }
    if (c === '"') {
      let w = '';
      i++;
      let closed = false;
      while (i < line.length) {
        const d = line[i]!;
        if (d === '\\' && i + 1 < line.length) {
          w += line[i + 1];
          i += 2;
          continue;
        }
        if (d === '"') {
          closed = true;
          i++;
          break;
        }
        w += d;
        i++;
      }
      if (!closed) return null;
      out.push({ text: w, quoted: true });
      continue;
    }
    let w = '';
    while (i < line.length && line[i] !== ' ' && line[i] !== '\t') w += line[i++];
    out.push({ text: w, quoted: false });
  }
  return out;
}

/** A line and its zone-file comment: the comment starts at a `;` outside double quotes that opens the line or follows a
 *  space or tab (so `v=DMARC1; p=none` written without quotes keeps its `;`). comment null: none. */
function splitComment(line: string): { body: string; comment: string | null } {
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (quoted && c === '\\') { i++; continue; }
    if (c === '"') quoted = !quoted;
    else if (!quoted && c === ';' && (i === 0 || line[i - 1] === ' ' || line[i - 1] === '\t')) return { body: line.slice(0, i), comment: line.slice(i) };
  }
  return { body: line, comment: null };
}

const wholeNumber = (s: string | undefined): number | undefined => (s !== undefined && /^\d{1,5}$/.test(s) ? Number(s) : undefined);

/** The records a text holds, one a line (empty lines and lines starting with # or ; are skipped), with the problems of
 *  the lines that do not read as a record. Each record is also checked as recordProblem checks a form (with `domain`, as
 *  for that domain). `types`: the record types this domain's DNS takes; a line of another type is a problem of its own.
 *  `ttl`: the domain's TTL rule. With it, a line's cache time (`name ttl TYPE data`) is the record's, and a line without
 *  one gets the default; without it (the domain takes no cache time) a written TTL is read past. */
export function parseRecordLines(text: string, domain?: string, types: readonly RecordType[] = RECORD_TYPES, priority: PriorityRange = PRIORITY_ANY, ttl: TtlRule | null = null): ParsedLines {
  const records: RecordInput[] = [];
  /** The text line of each record kept, in step with `records`. */
  const lines: number[] = [];
  const problems: LineProblem[] = [];
  // The cache time a line without its own gets: the domain's default, or the last `$TTL` of the text (a zone file's).
  let lineDefault = ttl?.def;
  text.split(/\r?\n/).forEach((raw, i) => {
    const n = i + 1;
    // A zone file's comment (`;` outside quotes, at the start or after a space) is not part of the line. A line Point or
    // Email keeps (Hoody's export marks it "; managed by Hoody ...") is not the person's record: skipped, never replaced.
    const { body, comment } = splitComment(raw);
    if (comment !== null && /^;\s*managed by Hoody\b/i.test(comment)) return;
    const line = body.trim();
    if (line === '' || line.startsWith('#')) return;
    // The directives Hoody's own export writes: `$ORIGIN` of this domain (read past) and `$TTL` (the default for the lines
    // after it). Any other directive, or another domain's origin, is a line problem.
    if (line.startsWith('$')) {
      const [name, arg, ...extra] = line.split(/\s+/);
      const directive = (name ?? '').toUpperCase();
      if (directive === '$ORIGIN' && arg && extra.length === 0) {
        const origin = arg.toLowerCase().replace(/\.$/, '');
        if (!domain || origin === domain.toLowerCase()) return;
        return void problems.push({ line: n, key: 'text.problem.origin' });
      }
      if (directive === '$TTL' && arg && extra.length === 0 && /^\d{1,10}$/.test(arg)) {
        if (!ttl) return;
        const s = Number(arg);
        if (s < ttl.min || s > ttl.max) return void problems.push({ line: n, key: 'dns.problem.ttl' });
        lineDefault = s;
        return;
      }
      return void problems.push({ line: n, key: 'text.problem.directive' });
    }
    const w = words(line);
    if (w === null) return void problems.push({ line: n, key: 'text.problem.quote' });
    // A zone file's optional TTL and class between the name and the type (either order, as zone files write them). The
    // TTL is the record's where the domain takes one; elsewhere it is read past.
    const [first, ...after] = w;
    let k = 0;
    let written: number | undefined;
    const isIn = () => after[k] && !after[k]!.quoted && after[k]!.text.toUpperCase() === 'IN';
    const isTtl = () => after[k] && !after[k]!.quoted && /^\d{1,10}$/.test(after[k]!.text);
    if (isIn()) k++;
    if (isTtl()) written = Number(after[k++]!.text);
    if (written !== undefined && isIn()) k++;
    // A name is read as the form and the API read it: trimmed, in lower case ("WWW A ..." is www), and an empty one
    // (written "" or " ") is the domain itself, '@'.
    // A name written in full is read as its short one, as in the form.
    const name = first ? shortName(first.text, domain) : undefined;
    const typeRaw = after[k]?.text;
    const rest = after.slice(k + 1);
    const type = (typeRaw ?? '').toUpperCase();
    if (name === undefined || !(RECORD_TYPES as readonly string[]).includes(type)) return void problems.push({ line: n, key: typeRaw ? 'text.problem.type' : 'text.problem.short' });
    const t = type as RecordType;
    if (!types.includes(t)) return void problems.push({ line: n, key: 'text.problem.typeNotHere' });
    // Without a dot at its end a name belongs to this domain, as in every zone file (so a stored "a.net" stays one).
    if (domain && isFullNameElsewhere(name, domain)) return void problems.push({ line: n, key: 'text.problem.nameOther' });
    const txt = rest.map((x) => x.text);
    let rec: RecordInput | null = null;
    if (t === 'MX') {
      const p = wholeNumber(txt[0]);
      rec = txt.length === 2 && p !== undefined ? { type: t, name, value: txt[1]! , priority: p } : null;
    } else if (t === 'SRV') {
      const [p, wt, pt] = [wholeNumber(txt[0]), wholeNumber(txt[1]), wholeNumber(txt[2])];
      rec = txt.length === 4 && p !== undefined && wt !== undefined && pt !== undefined ? { type: t, name, value: txt[3]!, priority: p, weight: wt, port: pt } : null;
    } else if (t === 'TXT') {
      // Quoted strings are one value written in pieces (a long DKIM key): joined with nothing between them, as DNS
      // reads them. Bare words are joined with single spaces. A mix of the two is ambiguous: refused.
      const quoted = rest.filter((x) => x.quoted).length;
      if (rest.length > 0 && quoted > 0 && quoted < rest.length) return void problems.push({ line: n, key: 'text.problem.txtMixed' });
      const value = quoted > 0 ? txt.join('') : txt.join(' ');
      // An empty text (`@ TXT ""`) is a line not written as a TXT record: its line says how to write one.
      rec = rest.length >= 1 && value.trim() !== '' ? { type: t, name, value } : null;
    } else {
      rec = txt.length === 1 ? { type: t, name, value: txt[0]! } : null;
    }
    if (!rec) return void problems.push({ line: n, key: `text.problem.shape.${t}` });
    if (ttl) rec = { ...rec, ttl: written ?? lineDefault ?? ttl.def };
    const p = recordProblem(rec, domain, priority, ttl);
    if (p) return void problems.push({ line: n, key: p.key });
    records.push(canonicalRecord(rec));
    lines.push(n);
  });
  // The API refuses a set that holds the same record twice: say which line repeats one.
  const seen = new Map<string, number>();
  records.forEach((r, i) => {
    const k = recordKey(r);
    if (seen.has(k)) problems.push({ line: lines[i] ?? 0, key: 'text.problem.twice' });
    else seen.set(k, i);
  });
  return { records, problems, lines };
}
/** What a whole-set replace does to the person's own records, by the API's compare: the records it deletes (each with
 *  its text line), the ones it adds, the ones it keeps with a new cache time (`changes`: the API keeps such a record and
 *  changes its TTL, so nothing of it is deleted), and how many stay as they are. Duplicates count one by one. */
export interface SetDiff {
  readonly deletes: readonly RecordInput[];
  readonly adds: readonly RecordInput[];
  readonly changes: readonly RecordInput[];
  readonly unchanged: number;
}
export function diffRecordSets(before: readonly RecordInput[], after: readonly RecordInput[]): SetDiff {
  const left = new Map<string, RecordInput[]>();
  for (const r of before) left.set(recordKey(r), [...(left.get(recordKey(r)) ?? []), r]);
  const adds: RecordInput[] = [];
  const changes: RecordInput[] = [];
  let unchanged = 0;
  // As the API matches them: by the record first, then its TTL decides between "as it is" and "changed".
  for (const r of after) {
    const bucket = left.get(recordKey(r));
    if (!bucket || bucket.length === 0) {
      adds.push(r);
      continue;
    }
    const same = bucket.findIndex((x) => (x.ttl ?? null) === (r.ttl ?? null));
    if (same >= 0) {
      bucket.splice(same, 1);
      unchanged++;
    } else {
      bucket.pop();
      changes.push(r);
    }
  }
  return { deletes: [...left.values()].flat(), adds, changes, unchanged };
}

/** The same multiset of records (by the API's own compare, and each one's cache time where it has one): what a
 *  whole-set replace proves by a fresh read. */
export function sameRecordSet(a: readonly { type: string; name: string; value: string; priority?: number | null; weight?: number | null; port?: number | null; ttl?: number | null }[], b: typeof a): boolean {
  if (a.length !== b.length) return false;
  const ka = a.map(recordStateKey).sort();
  const kb = b.map(recordStateKey).sort();
  return ka.every((k, i) => k === kb[i]);
}

// ── Point ──

export interface PointAnswer {
  readonly point: Point | null;
  readonly manualRecords: readonly RecordInput[];
  readonly publishStatus: PublishStatus | 'other' | null;
  readonly httpsOnly: boolean | null;
  /** The route this point replaced keeps serving until then (a re-point to another computer). */
  readonly previousRouteUntil: string | null;
}
export function parsePointAnswer(raw: unknown): PointAnswer | null {
  return attempt(() => {
    if (!isObj(raw)) return bad();
    const manual = opt(raw, 'manual_records', (m) =>
      list(m, (r) => {
        if (!isObj(r)) return bad();
        const type = str(r.type);
        if (!(RECORD_TYPES as readonly string[]).includes(type)) return bad();
        return {
          type: type as RecordType,
          name: str(r.name),
          value: str(r.value),
          ...(opt(r, 'priority', count) !== null ? { priority: count(r.priority) } : {}),
          ...(opt(r, 'weight', count) !== null ? { weight: count(r.weight) } : {}),
          ...(opt(r, 'port', count) !== null ? { port: count(r.port) } : {}),
        };
      }),
    );
    return {
      point: opt(raw, 'point', pointOf), manualRecords: manual ?? [], publishStatus: opt(raw, 'publish_status', word(PUBLISH_STATUSES)), httpsOnly: opt(raw, 'https_only', bool),
      previousRouteUntil: opt(raw, 'previous_route_until', time),
    };
  });
}

// ── The owner, nameservers, the transfer lock ──

/** The owner on record, whole (GET …/registrant). A field this session may not see is null (the fence leaves only the
 *  country). */
export interface RegistrantFull {
  readonly firstName: string | null;
  readonly lastName: string | null;
  readonly organization: string | null;
  readonly email: string | null;
  readonly phone: string | null;
  readonly address1: string | null;
  readonly address2: string | null;
  readonly city: string | null;
  readonly state: string | null;
  readonly postalCode: string | null;
  readonly country: string | null;
}
function registrantOf(v: unknown): RegistrantFull {
  if (!isObj(v)) return bad();
  const f = (k: string) => opt(v, k, str);
  return {
    firstName: f('first_name'), lastName: f('last_name'), organization: f('organization'), email: f('email'), phone: f('phone'), address1: f('address1'),
    address2: f('address2'), city: f('city'), state: f('state'), postalCode: f('postal_code'), country: f('country'),
  };
}
export function parseRegistrant(raw: unknown): RegistrantFull | null {
  return attempt(() => registrantOf(raw));
}
/** What an owner change answered: the owner on record, and whether the registry shows it now (applied) or Hoody is still
 *  confirming it (confirming: never sent again, read later). */
export interface RegistrantAnswer {
  readonly registrant: RegistrantFull | null;
  readonly changeStatus: 'applied' | 'confirming' | 'other' | null;
  /** The change this answer made (the owner read's latest_change names it while it is confirmed); null: not said. */
  readonly changeId?: string | null;
}
export function parseRegistrantAnswer(raw: unknown): RegistrantAnswer | null {
  return attempt(() => {
    if (!isObj(raw)) return bad();
    return {
      registrant: opt(raw, 'registrant', registrantOf), changeStatus: opt(raw, 'change_status', word(['applied', 'confirming'] as const)),
      changeId: opt(raw, 'change_id', str),
    };
  });
}
/** A read of the owner on record shows every address field an address change sent (the API's keys, as stored). */
export function registrantShows(r: RegistrantFull, sent: Readonly<Record<string, string | null>>): boolean {
  const on: Record<string, string | null> = {
    phone: r.phone, address1: r.address1, address2: r.address2, city: r.city, state: r.state, postal_code: r.postalCode, country: r.country,
  };
  const keys = Object.keys(sent);
  return keys.length > 0 && keys.every((k) => Object.hasOwn(on, k) && (on[k] ?? null) === (sent[k] ?? null));
}
/** The owner's address and phone as form fields (the rest of a contact's fields left empty). */
export function addressFields(r: RegistrantFull | null): ContactFields {
  return {
    ...EMPTY_CONTACT, phone: r?.phone ?? '', address1: r?.address1 ?? '', address2: r?.address2 ?? '', city: r?.city ?? '', state: r?.state ?? '',
    postalCode: r?.postalCode ?? '', country: r?.country ?? '',
  };
}
/** The address and phone fields that changed, as the API's `contact` keys (an address change is never a legal-owner change). */
export function addressChanges(start: ContactFields, now: ContactFields): Record<string, string | null> {
  const a = contactBody(start);
  const b = contactBody(now);
  return Object.fromEntries(['phone', 'address1', 'address2', 'city', 'state', 'postal_code', 'country'].filter((k) => a[k] !== b[k]).map((k) => [k, b[k]!]));
}

/** What a nameserver change answered: the nameservers now, the lock as the registrar holds it, whether it could be locked
 *  again after the change, and (own nameservers) the records to create at the person's DNS provider. */
export interface NameserversAnswer {
  readonly mode: 'hoody' | 'custom' | 'other' | null;
  readonly hosts: readonly string[];
  readonly transferLock: boolean | null;
  readonly relock: 'not_needed' | 'done' | 'failed' | 'other' | null;
  readonly manualRecords: readonly RecordInput[];
}
export function parseNameserversAnswer(raw: unknown): NameserversAnswer | null {
  return attempt(() => {
    if (!isObj(raw)) return bad();
    const ns = opt(raw, 'nameservers', (x) => (isObj(x) ? { mode: opt(x, 'mode', word(['hoody', 'custom'] as const)), hosts: opt(x, 'hosts', (h) => list(h, str)) ?? [] } : bad()));
    const manual = parsePointAnswer({ manual_records: raw.manual_records ?? [] })?.manualRecords;
    if (manual === undefined) return bad();
    return {
      mode: ns?.mode ?? null, hosts: ns?.hosts ?? [], transferLock: opt(raw, 'transfer_lock', bool), relock: opt(raw, 'relock', word(['not_needed', 'done', 'failed'] as const)),
      manualRecords: manual,
    };
  });
}
/** What a transfer lock change answered: the lock as the registrar holds it now (and the domain, when sent). */
export interface LockAnswer {
  readonly transferLock: boolean | null;
  readonly domain: Domain | null;
}
export function parseLockAnswer(raw: unknown): LockAnswer | null {
  return attempt(() => {
    if (!isObj(raw)) return bad();
    return { transferLock: opt(raw, 'transfer_lock', bool), domain: opt(raw, 'domain', domainOf) };
  });
}
/** What a resend of the owner-email confirmation answered: the confirmation as the domain shows it. */
export function parseVerification(raw: unknown): Verification | null {
  return attempt(() => {
    if (!isObj(raw)) return bad();
    return { status: opt(raw, 'status', word(VERIFICATION_STATUSES)), deadlineAt: opt(raw, 'deadline_at', time), emailMasked: opt(raw, 'email_masked', str) };
  });
}
/** The most nameservers a domain takes, and the fewest. */
export const NS_MIN = 2;
export const NS_MAX = 13;
/** The nameservers typed, one host name each: trimmed, lower case, without a trailing dot; empty lines dropped. */
export const nsHosts = (rows: readonly string[]): string[] => rows.map((h) => h.trim().toLowerCase().replace(/\.$/, '')).filter((h) => h !== '');
/** What is wrong with a list of nameservers, or null: too few, too many, one that is not a host name (an IP address
 *  included), or the same one twice. The API checks again. */
export function nsProblem(rows: readonly string[], max: number = NS_MAX): { key: 'ns.problem.few' | 'ns.problem.many' | 'ns.problem.host' | 'ns.problem.twice'; host?: string } | null {
  const hosts = nsHosts(rows);
  const badHost = hosts.find((h) => !isHostName(h) || IPV4.test(h));
  if (badHost !== undefined) return { key: 'ns.problem.host', host: badHost };
  const twice = hosts.find((h, i) => hosts.indexOf(h) !== i);
  if (twice !== undefined) return { key: 'ns.problem.twice', host: twice };
  if (hosts.length < NS_MIN) return { key: 'ns.problem.few' };
  if (hosts.length > max) return { key: 'ns.problem.many' };
  return null;
}

/** The person's own records a point would replace: any of theirs at www; at the domain itself only A and AAAA, and only
 *  with the redirect. The same rule as the API's; the API's refusal (DOMAIN_POINT_CONFLICT) still has the last word. */
export function pointConflicts(items: readonly DnsRecord[], apex: ApexMode): DnsRecord[] {
  return items.filter((r) => (r.name === 'www' ? true : apex === 'redirect' && r.name === '@' && (r.type === 'A' || r.type === 'AAAA')));
}

// ── Contacts ──

export interface ContactFields {
  readonly label: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly organization: string;
  readonly email: string;
  readonly phone: string;
  readonly address1: string;
  readonly address2: string;
  readonly city: string;
  readonly state: string;
  readonly postalCode: string;
  readonly country: string;
}
export interface Contact {
  readonly id: string;
  readonly label: string;
  readonly isDefault: boolean;
  readonly country: string | null;
  readonly emailMasked: string | null;
  /** The full details, or null when this session may see only the label, country and masked email. */
  readonly details: ContactFields | null;
  /** When it was last changed (a buy sends it: a contact changed after the buyer saw it is refused, never registered). */
  readonly updatedAt: string | null;
}
function contactOf(v: unknown): Contact {
  if (!isObj(v)) return bad();
  const has = (k: string) => v[k] !== undefined;
  // The full view carries the name and address; the fenced view carries none of them (never some).
  const full = has('first_name') || has('last_name') || has('address1');
  const s = (k: string): string => opt(v, k, str) ?? '';
  const details: ContactFields | null = full
    ? {
        label: str(v.label),
        firstName: str(v.first_name),
        lastName: str(v.last_name),
        organization: s('organization'),
        email: str(v.email),
        phone: str(v.phone),
        address1: str(v.address1),
        address2: s('address2'),
        city: str(v.city),
        state: s('state'),
        // A country without postal codes (e.g. Hong Kong) keeps none: null reads as empty.
        postalCode: s('postal_code'),
        country: str(v.country),
      }
    : null;
  // The full view carries the email and no masked one: masked here as the API masks it, so a choice between contacts
  // that differ only by email still says which is which.
  const emailMasked = opt(v, 'email_masked', str) ?? (details && details.email !== '' ? maskContactEmail(details.email) : null);
  return { id: hex(v.id), label: str(v.label), isDefault: bool(v.is_default), country: opt(v, 'country', str), emailMasked, details, updatedAt: opt(v, 'updated_at', time) };
}
/** `ada@example.com` as `a***@example.com`, the API's mask of a contact email. */
export function maskContactEmail(email: string): string {
  const at = email.lastIndexOf('@');
  return at <= 0 ? '***' : `${email[0]}***${email.slice(at)}`;
}
export function parseContacts(raw: unknown): Contact[] | null {
  return attempt(() => (isObj(raw) ? list(raw.items, contactOf) : bad()));
}
export function parseContact(raw: unknown): Contact | null {
  return attempt(() => contactOf(raw));
}

export const EMPTY_CONTACT: ContactFields = { label: '', firstName: '', lastName: '', organization: '', email: '', phone: '', address1: '', address2: '', city: '', state: '', postalCode: '', country: '' };

/** The body of a contact create or a full edit (optional fields left empty are sent as null). */
export function contactBody(f: ContactFields): Record<string, string | null> {
  // As the API stores it: trimmed, runs of spaces collapsed to one, then NFC (an accent typed as a separate mark is its
  // one letter). The label is the account's own and is kept as typed.
  const t = (s: string) => s.trim().replace(/\s+/g, ' ');
  const n = (s: string) => t(s).normalize('NFC');
  // The name and address fields with the marks phones type by themselves written plain ("O’Brien" is stored as
  // "O'Brien"), so what is sent, and remembered of a send, is what a read shows afterwards.
  const p = (s: string) => plainPunctuation(n(s));
  const orNull = (s: string) => (p(s) === '' ? null : p(s));
  return {
    label: t(f.label),
    first_name: p(f.firstName),
    last_name: p(f.lastName),
    organization: orNull(f.organization),
    // The API keeps the address with its host in lower case (Ada@Example.COM is stored as Ada@example.com).
    email: n(f.email).replace(/@.*$/, (host) => host.toLowerCase()),
    phone: n(f.phone).replace(/\s+/g, ''),
    address1: p(f.address1),
    address2: orNull(f.address2),
    city: p(f.city),
    state: orNull(f.state),
    // "N/A" (or "NA") is no postal code: the API stores none.
    postal_code: /^n\/?a$/i.test(p(f.postalCode)) ? null : orNull(f.postalCode),
    country: n(f.country).toUpperCase(),
  };
}

export type ContactField = keyof ContactFields;
const REQUIRED: readonly ContactField[] = ['label', 'firstName', 'lastName', 'email', 'phone', 'address1', 'city', 'postalCode', 'country'];
/** The fields still to fill or fix, field by field (string keys). The API checks again and has the last word. */
export function contactProblems(f: ContactFields): Partial<Record<ContactField, string>> {
  const out: Partial<Record<ContactField, string>> = {};
  // "N/A" (or "NA") is no postal code: the API stores it as none, so where one is required it is still missing.
  const none = (k: ContactField): boolean => f[k].trim() === '' || (k === 'postalCode' && /^n\/?a$/i.test(f[k].trim()));
  for (const k of REQUIRED) if (none(k)) out[k] = 'contact.problem.required';
  if (!out.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) out.email = 'contact.problem.email';
  if (!out.phone && !/^\+\d{1,3}\.\d{4,14}$/.test(f.phone.trim().replace(/\s+/g, ''))) out.phone = 'contact.problem.phone';
  if (!out.country && !/^[A-Za-z]{2}$/.test(f.country.trim())) out.country = 'contact.problem.country';
  return out;
}

/** The fields of a contact edit that differ from the details the form opened with, as the API's body keys: only these
 *  are sent, so an edit made elsewhere to another field meanwhile is kept. */
export function contactChanges(start: ContactFields, now: ContactFields): Record<string, string | null> {
  const a = contactBody(start);
  const b = contactBody(now);
  return Object.fromEntries(Object.keys(b).filter((k) => a[k] !== b[k]).map((k) => [k, b[k]!]));
}

/** A contact read back shows every field that was sent (as the API stores them: trimmed, the country upper-case). */
export function contactShows(c: Contact, sent: Readonly<Record<string, string | null>>): boolean {
  if (!c.details) return false;
  const got = contactBody(c.details);
  return Object.keys(sent).every((k) => got[k] === sent[k]);
}

// ── A registration still open ──

/** How long a registration or renewal stays "a few minutes" on the page. Most answer within seconds; past this the page
 *  says it is taking longer than usual (or still being confirmed), and that the payment is refunded if it did not go through. */
export const CONFIRMING_AFTER_MS = 15 * 60_000;
/** When an order (or the domain it registers) placed at `since` passes CONFIRMING_AFTER_MS (epoch ms); null with no time. */
export function confirmingAt(since: string | null | undefined): number | null {
  const at = since ? Date.parse(since) : Number.NaN;
  return Number.isFinite(at) ? at + CONFIRMING_AFTER_MS : null;
}
/** The order (or the domain it registers) was placed at `since` and has had no answer for CONFIRMING_AFTER_MS. */
export function stillConfirming(since: string | null | undefined, now: number): boolean {
  const at = confirmingAt(since);
  return at !== null && now >= at;
}
/** Where an open order stands, for its band's words. Only `accepted` (`waiting_registry`: the registry's acceptance is
 *  recorded, its result awaited) may speak of the registry. `queued` is not sent yet; `sent` (`submitted`) is recorded
 *  before the send goes out, so it is no proof the order reached the registry; `lost` (its outcome being confirmed: an
 *  answer lost, or an order held for a check before it is sent) proves nothing either; nothing is refunded before the
 *  result is known. */
export function openOrderStage(o: Pick<Order, 'status' | 'outcomePending'>): 'queued' | 'sent' | 'accepted' | 'lost' {
  if (o.outcomePending) return 'lost';
  return o.status === 'queued' ? 'queued' : o.status === 'waiting_registry' ? 'accepted' : 'sent';
}

// ── Names to check ──

/** The most names a search takes as typed (a name typed alone then goes under many endings, a few at a time). */
export const CHECK_MAX = 10;
/** The names a person typed: split on commas, spaces and new lines, lower-case, each once, in the order typed. */
export function namesOf(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const n of text.split(/[\s,]+/)) {
    const v = n.trim().toLowerCase().replace(/\.$/, '');
    if (v === '' || seen.has(v)) continue;
    seen.add(v);
    out.push(v);
  }
  return out;
}
/** A name typed without its ending ("example"): one label of letters, digits and inner hyphens. */
const BARE_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
/** A name as `namesOf` gives it that is typed without its ending, so a check asks for it under the endings on sale. */
export const isBareName = (n: string): boolean => BARE_LABEL.test(n);

// ── Finding a name typed alone, a few endings at a time ──

/** The endings people look for first, most wanted first: after the endings a name itself suggests, a name typed alone
 *  is checked under these (the ones on sale) before the rest. */
export const POPULAR_ENDINGS = ['com', 'net', 'org', 'io', 'ai', 'si', 'dev', 'app', 'co', 'xyz', 'online', 'me', 'tech', 'site', 'store', 'cloud', 'shop', 'blog', 'info'] as const;
/** Names one check request asks for: the most one check takes (CHECK_MAX), so each request counts once against the
 *  per-minute check limit for as many names as it can. */
export const FIND_BATCH = CHECK_MAX;
/** Names of a search checked by themselves: one request, so the first answers come after one round trip and a search
 *  spends one check until the person asks for more; Load more checks the next batch. */
export const FIND_AUTO = FIND_BATCH;

/** A first year's price as charged: a running discount's, else the list price. */
const firstYearOf = (r: Pick<Tld, 'registerCents' | 'discount'>): number | null => r.discount?.registerCents ?? r.registerCents;

/** The endings on sale (a register price), in the order a name typed alone (`label`) is checked under them:
 *  1. endings the name itself suggests: at least 3 letters, and the name starts or ends with it ("agenthosting" suggests
 *     hosting, "myshop" shop), the longest first;
 *  2. the popular endings: the ones the catalogue ranks (`popularityRank`, 1 first), or, when it ranks none, the ones
 *     of POPULAR_ENDINGS in that order;
 *  3. the rest: endings whose renewal costs at least twice the first year come last; otherwise the cheapest first year
 *     first (a running discount counted), then by name. */
export function rankEndings(label: string, tlds: readonly Tld[]): string[] {
  const byName = new Map<string, Tld>();
  for (const r of tlds) {
    const e = r.tld.toLowerCase();
    if (r.registerCents !== null && !byName.has(e)) byName.set(e, r);
  }
  const all = [...byName.keys()];
  const suggested = all.filter((e) => /^[a-z]{3,}$/.test(e) && (label.startsWith(e) || label.endsWith(e)))
    .sort((a, b) => b.length - a.length || a.localeCompare(b));
  const taken = new Set(suggested);
  // The catalogue's own ranking when it gives one (any ranked ending on sale), else the page's POPULAR_ENDINGS.
  const rankOf = (e: string): number | null => byName.get(e)!.popularityRank ?? null;
  const ranked = all.filter((e) => rankOf(e) !== null);
  const popular = ranked.length > 0
    ? ranked.filter((e) => !taken.has(e)).sort((a, b) => rankOf(a)! - rankOf(b)! || a.localeCompare(b))
    : POPULAR_ENDINGS.filter((e) => byName.has(e) && !taken.has(e));
  for (const e of popular) taken.add(e);
  const jumps = (e: string): boolean => {
    const r = byName.get(e)!;
    return renewJumps(firstYearOf(r), r.renewCents);
  };
  const rest = all.filter((e) => !taken.has(e)).sort((a, b) => {
    const ja = jumps(a);
    const jb = jumps(b);
    if (ja !== jb) return ja ? 1 : -1;
    const pa = firstYearOf(byName.get(a)!) ?? Number.MAX_SAFE_INTEGER;
    const pb = firstYearOf(byName.get(b)!) ?? Number.MAX_SAFE_INTEGER;
    return pa - pb || a.localeCompare(b);
  });
  return [...suggested, ...popular, ...rest];
}

/** Which endings a name typed alone is checked under: `suggested`, most likely first (rankEndings), or `cheapest`, the
 *  lowest first year first (rankByFirstYear). A full name is checked as typed in either. */
export type EndingMode = 'suggested' | 'cheapest';

/** Every ending on sale (a register price), the lowest first year first: a running discount's price, else the list
 *  price (0 counts, and comes first); equal prices by name, in plain character order so every language ranks alike.
 *  Each ending once, whatever its case (the first record of it). The renewal plays no part: the cards show it. */
export function rankByFirstYear(tlds: readonly Tld[] | undefined): string[] {
  const seen = new Set<string>();
  const out: { e: string; cents: number }[] = [];
  for (const r of tlds ?? []) {
    const e = r.tld.toLowerCase();
    const cents = firstYearOf(r);
    if (r.registerCents === null || cents === null || seen.has(e)) continue;
    seen.add(e);
    out.push({ e, cents });
  }
  return out.sort((a, b) => a.cents - b.cents || (a.e < b.e ? -1 : a.e > b.e ? 1 : 0)).map((x) => x.e);
}

/** The catalogue as on sale at `now`: a first-year discount past its end is dropped (a page keeps the catalogue it read
 *  for as long as it stays open; the API leaves an ended offer out only when it serves the catalogue again). A record
 *  whose offer still runs is the same object. */
export const liveOffers = (tlds: readonly Tld[] | undefined, now: number): Tld[] =>
  (tlds ?? []).map((r) => (r.discount && !(Date.parse(r.discount.endsAt) > now) ? { ...r, discount: null } : r));

/** When the next first-year discount still running at `now` ends (ms), or null: the page reads its offers again then. */
export function nextOfferEnd(tlds: readonly Tld[] | undefined, now: number): number | null {
  let next: number | null = null;
  for (const r of tlds ?? []) {
    const end = r.discount ? Date.parse(r.discount.endsAt) : NaN;
    if (end > now && (next === null || end < next)) next = end;
  }
  return next;
}

/** The popular endings a page shows first (Find a domain's strip, the Prices group), as many as `fallback` has: the
 *  endings on sale (a register price) the catalogue ranks (`popularityRank`, 1 first, then by name), or, when it ranks
 *  none on sale, `fallback` in its own order. */
export function popularEndings(tlds: readonly Tld[] | undefined, fallback: readonly string[]): string[] {
  const ranked = (tlds ?? [])
    .filter((r) => r.popularityRank != null && r.registerCents !== null)
    .map((r) => ({ tld: r.tld.toLowerCase(), rank: r.popularityRank! }))
    .sort((a, b) => a.rank - b.rank || a.tld.localeCompare(b.tld))
    .map((r) => r.tld);
  return ranked.length > 0 ? [...new Set(ranked)].slice(0, fallback.length) : [...fallback];
}

/** The endings with the lowest first year (a running discount counted), cheapest first, then by name: on sale and not in
 *  `shown` (the popular strip). One that renews dear is among them: its card says the renewal and warns of it
 *  (renewJumps). At most `count`. */
export function cheapestEndings(tlds: readonly Tld[] | undefined, shown: readonly string[], count: number): Tld[] {
  const skip = new Set(shown.map((e) => e.toLowerCase()));
  const seen = new Set<string>();
  const out: { r: Tld; cents: number }[] = [];
  for (const r of tlds ?? []) {
    const e = r.tld.toLowerCase();
    const cents = firstYearOf(r);
    if (r.registerCents === null || cents === null || skip.has(e) || seen.has(e)) continue;
    seen.add(e);
    out.push({ r, cents });
  }
  return out.sort((a, b) => a.cents - b.cents || a.r.tld.localeCompare(b.r.tld)).slice(0, count).map((x) => x.r);
}

/** Every name a search can check, in the order it checks them. */
export interface FindQueue {
  /** The names, in order: the full names typed, then the names typed alone taking turns under their ranked endings. */
  readonly names: string[];
  /** Each name's turn (parallel to `names`): -1 for a full name, else the place of its ending in its name's ranking. */
  readonly turns: number[];
  /** Every name each turn stands for, one per name typed alone (also the ones a full name typed already put in the queue). */
  readonly turnNames: string[][];
  /** How many names were typed without an ending (and are checked under endings). */
  readonly bare: number;
  /** The endings on sale each name typed alone can be checked under. */
  readonly endings: number;
  /** Names typed alone were left out: no ending is on sale to check them under. */
  readonly noEndings: boolean;
}
/** The whole queue of a search: the full names typed first (never cut), then each name typed alone under its first
 *  ranked ending, then each under its second, and so on, so one name never crowds out another. A name already in the
 *  queue is not repeated. With no ending on sale, a name typed alone is left out (`noEndings`). `mode` ranks the
 *  endings: most likely first (each name its own order), or the lowest first year first (one order for every name). */
export function findQueue(typed: readonly string[], tlds: readonly Tld[], mode: EndingMode = 'suggested'): FindQueue {
  const names: string[] = [];
  const turns: number[] = [];
  const seen = new Set<string>();
  const add = (n: string, turn: number) => {
    if (seen.has(n)) return;
    seen.add(n);
    names.push(n);
    turns.push(turn);
  };
  for (const n of typed) if (!isBareName(n)) add(n, -1);
  const bares = typed.filter(isBareName);
  const cheapest = mode === 'cheapest' ? rankByFirstYear(tlds) : null;
  const ranked = bares.map((b) => cheapest ?? rankEndings(b, tlds));
  const endings = ranked[0]?.length ?? (cheapest ?? rankEndings('', tlds)).length;
  if (endings === 0) return { names, turns, turnNames: [], bare: bares.length, endings: 0, noEndings: bares.length > 0 };
  const turnNames: string[][] = [];
  for (let i = 0; i < endings; i++) {
    const ofTurn = bares.map((b, j) => `${b}.${ranked[j]![i]}`);
    turnNames.push(ofTurn);
    for (const n of ofTurn) add(n, i);
  }
  return { names, turns, turnNames, bare: bares.length, endings, noEndings: false };
}

/** How many endings every name typed alone has been checked under: the turns all of whose names have been checked,
 *  wherever they sit in the queue (a gap does not stop the count; a name a full name typed already put in the queue
 *  counts once it is checked; 0 when no name was typed alone). `checked`: the names answered with what they are. */
export function turnsAnswered(q: Pick<FindQueue, 'turnNames' | 'bare'>, checked: ReadonlySet<string>): number {
  if (q.bare === 0) return 0;
  return q.turnNames.filter((ofTurn) => ofTurn.every((n) => checked.has(n))).length;
}

/** The first batches a search checks by itself: the full names typed (never cut) or the first FIND_AUTO names, whichever
 *  is more, FIND_BATCH names a batch. */
export function firstBatches(q: Pick<FindQueue, 'names' | 'turns'>): string[][] {
  const full = q.turns.filter((t) => t === -1).length;
  const head = q.names.slice(0, Math.max(FIND_AUTO, full));
  const out: string[][] = [];
  for (let i = 0; i < head.length; i += FIND_BATCH) out.push(head.slice(i, i + FIND_BATCH));
  return out;
}

// ── Money ──

const grouped = (whole: string): string => whole.replace(/\B(?=(\d{3})+$)/g, ',');
/** Left-to-right isolate marks around an amount inside a right-to-left sentence, so its "$" stays in place. */
function isolate(text: string): string {
  return hubDir() === 'rtl' ? `⁦${text}⁩` : text;
}
/** Integer cents as US dollars ("$18.99"). null when there is no amount. */
export function cents(c: number | null | undefined): string | null {
  if (typeof c !== 'number' || !Number.isSafeInteger(c) || c < 0) return null;
  const f = c % 100;
  return isolate(`$${grouped(String((c - f) / 100))}.${f < 10 ? '0' : ''}${f}`);
}
/** An ending with no grace period after expiry (grace_days 0): a domain there can't be renewed once it expires, so no
 *  late-renewal price is ever offered (never "not available yet"). */
export const noLateRenewal = (tld: Pick<Tld, 'graceDays'> | null | undefined): boolean => tld?.graceDays === 0;

/** First-year rates are annual even when the minimum purchase is several years. */
export const firstYearCents = (p: Price | null): number | null => p?.discount?.registerCents ?? p?.registerCents ?? null;

/** Pick one of the lowest priced offers. No comparison for a lone rate or a flat price list. */
export function lowestFirstYear<T>(rows: readonly T[], priceOf: (row: T) => Price | null): T | undefined {
  let lowest: T | undefined;
  let min = Infinity;
  let max = -Infinity;
  for (const row of rows) {
    const price = firstYearCents(priceOf(row));
    if (price === null) continue;
    if (price < min) {
      min = price;
      lowest = row;
    }
    max = Math.max(max, price);
  }
  return min < max ? lowest : undefined;
}

/** What a name costs, as the page says it: the first year (with the list price when a discount runs) and every year
 *  after. null parts are not known. */
export interface PriceWords {
  readonly first: string | null;
  readonly list: string | null;
  readonly then: string | null;
  readonly discountEnds: string | null;
}
export function priceWords(p: Price | null): PriceWords {
  if (!p) return { first: null, list: null, then: null, discountEnds: null };
  const d = p.discount;
  return {
    first: cents(firstYearCents(p)),
    list: d ? cents(d.listRegisterCents) : null,
    then: cents(p.renewCents),
    discountEnds: d ? d.endsAt : null,
  };
}

/** The check statuses that can be bought (today: none can, buying is not open; the quote shows the price). */
export const QUOTABLE: ReadonlySet<CheckStatus | 'other'> = new Set<CheckStatus | 'other'>(['available']);
/** An answer that says what the name is: not "couldn't check now", not "not checked yet", not unreadable. */
export const isChecked = (r: Pick<CheckResult, 'status'> | undefined): boolean =>
  !!r && r.status !== 'temporarily_unavailable' && r.status !== 'unchecked' && r.status !== 'other';

/** Sort rank: what a person can act on first. */
export function checkRank(s: CheckStatus | 'other'): number {
  const order: readonly (CheckStatus | 'other')[] = ['available', 'unchecked', 'temporarily_unavailable', 'premium', 'review_required', 'taken', 'unsupported_tld', 'invalid', 'other'];
  return order.indexOf(s);
}

/** Domains that need a look first: suspended or held, then pending, then the rest by name. */
export function attentionRank(d: Domain): number {
  if (d.holds.length > 0 || d.verification?.status === 'suspended') return 0;
  // An owner-email deadline: the domain stops working if it is missed.
  if (d.verification?.status === 'pending') return 1;
  if (d.status === 'expired' || d.status === 'redemption' || d.status === 'pending_delete') return 1;
  if (d.status === 'pending') return 2;
  if (d.status === 'active') return 3;
  return 4;
}

/** The days left until a time, rounded down (never below 0); null when there is no time. */
export function daysUntil(iso: string | null, now: number = Date.now()): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((t - now) / 86_400_000));
}

/** A domain whose records can be edited on Hoody DNS now: active (or expired, kept while in grace) on Hoody's nameservers. */
export function dnsEditable(d: Domain): 'yes' | 'custom' | 'status' {
  if (d.nameservers?.mode === 'custom') return 'custom';
  return d.status === 'active' ? 'yes' : 'status';
}

/** The record types the add form offers: every type the page writes, or only the ones this domain's DNS takes. */
export const ADDABLE: readonly RecordType[] = RECORD_TYPES;
export const addableTypes = (d: Pick<Domain, 'dns'>): readonly RecordType[] => d.dns?.recordTypes ?? ADDABLE;

/** A renewal price at least twice the first year's: said louder next to the first-year price. A free first year that
 *  renews at a price is the largest jump of all; free both years is none. */
export const renewJumps = (firstCents: number | null | undefined, renewCents: number | null | undefined): boolean =>
  typeof firstCents === 'number' && typeof renewCents === 'number' && firstCents >= 0 && renewCents > 0 && renewCents >= 2 * firstCents;
/** WHOIS privacy of an ending: included (true), not available (false), or not said (null). */
export const privacyOf = (tld: Pick<Tld, 'whoisPrivacy'> | undefined): boolean | null => tld?.whoisPrivacy ?? null;

// ── Handles: short words for a record or a contact in the address (never a full id) ──

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'x';
/** The end of an id that tells it apart: its last four characters, or more when another id among the same-word rows ends
 *  the same (the shortest that is unique; the whole id at most). */
function idTail(id: string, prefix: string, among: readonly { readonly id: string }[] | undefined, prefixOf: (x: never) => string): string {
  const others = (among ?? []).filter((x) => x.id !== id && prefixOf(x as never) === prefix).map((x) => x.id);
  let n = Math.min(4, id.length);
  while (n < id.length && others.some((o) => o.endsWith(id.slice(-n)))) n += 1;
  return id.slice(-n);
}
const recordPrefix = (r: Pick<DnsRecord, 'name' | 'type'>): string => `${slug(r.name === '@' ? 'apex' : r.name)}-${r.type.toLowerCase()}`;
const contactPrefix = (c: Pick<Contact, 'label'>): string => slug(c.label);
/** A record's handle in the address: its name, its type and the end of its id ("www-cname-c9d0"); `among` (the list it is
 *  in) makes the end longer when another record of the same name and type ends the same. */
export const recordHandle = (r: Pick<DnsRecord, 'id' | 'name' | 'type'>, among?: readonly Pick<DnsRecord, 'id' | 'name' | 'type'>[]): string =>
  `${recordPrefix(r)}-${idTail(r.id, recordPrefix(r), among, recordPrefix as (x: never) => string)}`;
/** A contact's handle in the address: its label and the end of its id ("personal-0001"), longer as for a record. */
export const contactHandle = (c: Pick<Contact, 'id' | 'label'>, among?: readonly Pick<Contact, 'id' | 'label'>[]): string =>
  `${contactPrefix(c)}-${idTail(c.id, contactPrefix(c), among, contactPrefix as (x: never) => string)}`;
/** The one item a handle names, or null (none, or more than one: never a guess). */
export function byHandle<T>(items: readonly T[] | undefined, handle: string | undefined, handleOf: (x: T) => string): T | null {
  if (!items || !handle) return null;
  const found = items.filter((x) => handleOf(x) === handle);
  return found.length === 1 ? found[0]! : null;
}

// ── Holds and the status pill (one rule for the list and the domain's header) ──

/** What the list and the header say about a domain: its state, or the pause that matters more. A payment dispute only
 *  restricts owner changes (the domain keeps working), so it never reads as "paused". */
export function pillOf(d: Pick<Domain, 'status' | 'holds'>): { tone: 'ok' | 'warn' | 'danger' | 'info' | 'neutral'; key: 'status' | 'paused' | 'restricted' } {
  const kinds = d.holds.map((h) => h.kind);
  if (kinds.some((k) => k !== 'payment_dispute')) return { tone: 'danger', key: 'paused' };
  if (kinds.includes('payment_dispute')) return { tone: 'warn', key: 'restricted' };
  return { tone: 'neutral', key: 'status' };
}
/** An abuse pause stops DNS changes and pointing (the API refuses them with DOMAIN_HOLD_ACTIVE). */
export const abuseHeld = (d: Pick<Domain, 'holds'>): boolean => d.holds.some((h) => h.kind === 'abuse');

/** The catalogue row of a name's ending: the longest ending that matches ("example.com.au" is .com.au, never .au). */
export function tldFor<T extends { tld: string }>(name: string, tlds: readonly T[] | undefined): T | undefined {
  let best: T | undefined;
  for (const t of tlds ?? []) if (name.toLowerCase().endsWith(`.${t.tld.toLowerCase()}`) && (!best || t.tld.length > best.tld.length)) best = t;
  return best;
}

/** Statuses a domain is still the account's in (the list shows these unless asked for every row). */
export const CURRENT_STATUSES: ReadonlySet<DomainStatus | 'other'> = new Set<DomainStatus | 'other'>(['pending', 'active', 'expired', 'redemption', 'pending_delete', 'other']);
/** How the API is asked about this row: by name while it is the account's current domain of that name, by its id once
 *  it has ended (another row of the same name may be current; its records are not this one's). */
export const rowRef = (d: Pick<Domain, 'status' | 'name' | 'id'>): string => (CURRENT_STATUSES.has(d.status) ? d.name : d.id);
