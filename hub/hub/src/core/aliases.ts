// aliases.ts: the proxy alias routes (a computer's shareable named URL) and the lock Computers and Scripts share.
//
// Contract, in plain words:
//   - Scope is 'realm' for every alias route: the service scopes aliases to the realm host it is called on (the
//     list filters by it and refuses a realm_id that conflicts with it; a create records it). A call on the base
//     host would list and create outside the shown realm.
//   - aliasRoutes.create's body is the service's create body (computer_id and program required; alias, port,
//     index, target_path, allow_path_override, expires_at optional). Computers names a port alias; Scripts points an exec
//     alias at a script path.
//   - aliasRoutes.edit is the service's alias update, the one route for PATCH /proxy/aliases/:id (alias, port,
//     expires_at; a call sends only the keys it changes): Computers renames an alias or moves the port an http/https
//     alias goes to; the Board's broadcast link keeps a short expiry that the live sender extends.
//   - aliasRowsOf parses the list answer, the one parse every page reads aliases through: each row's url is the proxy's own address for the alias, kept as given and never rebuilt from
//     the name. An answer without the list, or with a row without an id, is a read error (unknown), never an empty list. aliasAtPort says whether an alias points at a port (http, https, or no program from an older API).
//   - aliasList is one computer's alias list as a core read (input: the computer id), so a page that shows aliases
//     outside its own source reads it here and a change that proves an alias created or removed names it in coreReads:
//     every page's copy of the list is then read again (Programs shows the list Computers changes).
//   - aliasRoutes.customDomains / customDomainCheck: the HTTPS state of the custom domains pointed at one alias (each
//     domain's state, one plain reason, when it is tried again, and whether a check may be asked now), and the ask to
//     check one domain again. customDomainRowsOf parses the list: an answer without the list, a row without a domain, or
//     the same domain twice is unreadable (BAD_ANSWER); a row whose other fields do not read, or contradict each other
//     (the ready reason in another state, or ok with a reason other than ready or alias_off: a turned-off alias may still
//     hold a valid certificate), is shown as unknown ("Checking HTTPS…") with no check.
//     The check is harmless to repeat (it only asks the proxy to try again; the API allows one per domain per 5 minutes).
//   - aliasLock: one lock for a change of an existing alias (remove, enable/disable, edit), keyed by the alias id, on
//     every page: while one may have gone through, the other page's change of the same alias is refused (BUSY or
//     READ_BACK_FIRST) and never sent. Creates keep their own identities under the same lock base (a port alias
//     {computer, port, name}, a script alias {computer, target}) through aliasLock.lock with their own lockKey.
import { programName } from './hosts';
import { defineQuery } from './query';
import { defineRoute } from './routes';
import { recordOrUndefined as rec, stringOrEmpty as str } from './shape';

export const aliasRoutes = Object.freeze({
  list: defineRoute({ method: 'GET', path: '/proxy/aliases', scope: 'realm', query: ['computer_id'] }),
  create: defineRoute({ method: 'POST', path: '/proxy/aliases', scope: 'realm', body: ['computer_id', 'program', 'port', 'index', 'target_path', 'allow_path_override', 'alias', 'expires_at'] }),
  state: defineRoute({ method: 'PATCH', path: '/proxy/aliases/:id/state', scope: 'realm', body: ['enabled'] }),
  remove: defineRoute({ method: 'DELETE', path: '/proxy/aliases/:id', scope: 'realm' }),
  edit: defineRoute({ method: 'PATCH', path: '/proxy/aliases/:id', scope: 'realm', body: ['alias', 'port', 'expires_at'] }),
  customDomains: defineRoute({ method: 'GET', path: '/proxy/aliases/:id/custom-domains', scope: 'realm' }),
  customDomainCheck: defineRoute({ method: 'POST', path: '/proxy/aliases/:id/custom-domains/check', scope: 'realm', body: ['domain'], codes: ['CERT_BACKOFF', 'CHECK_TOO_SOON'] }),
});

/** One proxy alias as pages read it: a row of the alias list answer. */
export interface AliasRow {
  id: string;
  /** The alias name (the record's `alias`). */
  name: string;
  /** The proxy's own address for the alias (the record's `url`): opened and shown as given, never rebuilt from the name. */
  url: string;
  /** For an http/https alias the port; for a program alias (terminal, desktop...) the program's instance number. */
  port: number;
  /** The alias's program: http/https point at a port; anything else at a Hoody program. Empty from an older API. */
  program?: string;
  /** The path the alias opens in its program (the record's `target_path`; a script's public link: the script's address).
   *  Absent when the record has none. */
  target?: string;
  /** The caller picks the path (the record's `allow_path_override`): the alias opens no one fixed path. */
  anyPath?: true;
  createdAt: string;
}

/** The raw rows of an alias list answer ({data: {aliases: [...]}}), every one an object with a canonical id: a
 *  non-empty string with no white space around it (a blank or padded id names no alias the API keeps, so it can stand
 *  in for none); null when the list is missing or any row's id is not one (the answer is unreadable: it proves no alias
 *  present or gone). The one readability rule of every alias parse (aliasRowsOf; a page's own projection reads through
 *  it too). */
export function aliasListRows(raw: unknown): readonly unknown[] | null {
  const list = rec(rec(raw)?.data)?.aliases;
  return Array.isArray(list) && list.every((a) => { const id = rec(a)?.id; return typeof id === 'string' && id !== '' && id.trim() === id; }) ? list : null;
}

/** The raw rows of `computer`'s alias list answer when it is that computer's WHOLE list, else null: readable
 *  (aliasListRows), `data.count` (the API always sends it) equal to the rows, and no row naming another computer
 *  (`computer_id`, when a row carries one). The one rule of every proof that an alias is gone from a computer (Scripts,
 *  the Board's broadcast links, Computers): a list that fails any part proves nothing. */
export function aliasListWhole(raw: unknown, computer: string): readonly unknown[] | null {
  const list = aliasListRows(raw);
  if (list === null || typeof computer !== 'string' || computer === '') return null;
  if (rec(rec(raw)?.data)?.count !== list.length) return null;
  return list.every((a) => { const c = rec(a)?.computer_id; return c === undefined || c === computer; }) ? list : null;
}

/** The aliases of a list answer ({data: {aliases: [...]}}). An answer without the list, or with a row whose id cannot be
 *  read, is unreadable (it throws BAD_ANSWER: a read error), never "no aliases" or a shorter list: either could prove a
 *  held removal or show a computer without the alias it has. With `computer` (the computer the list was asked for) the
 *  answer must also be that computer's whole list (aliasListWhole): a read whose rows a removal's proof reads. */
export function aliasRowsOf(raw: unknown, computer?: string): AliasRow[] {
  const list = computer === undefined ? aliasListRows(raw) : aliasListWhole(raw, computer);
  if (list === null) throw { kind: 'unavailable', status: 0, code: 'BAD_ANSWER' };
  return list.map((a: unknown) => {
    const x = rec(a);
    const index = x?.index;
    const target = x?.target_path;
    return {
      id: str(x?.id), name: str(x?.alias), url: str(x?.url), port: typeof index === 'number' && Number.isFinite(index) ? index : 0, program: programName(str(x?.program)),
      ...(typeof target === 'string' && target !== '' ? { target } : {}),
      ...(x?.allow_path_override === true ? { anyPath: true as const } : {}),
      createdAt: str(x?.created_at),
    };
  });
}

/** One computer's alias list (input: the computer id), parsed by aliasRowsOf: the core read a change names in coreReads. */
export const aliasList = defineQuery<unknown, AliasRow[], string>(aliasRoutes.list, {
  input: (id) => ({ query: { computer_id: id } }),
  select: aliasRowsOf,
});

/** An alias that points at a port (http/https, or no program from an older API); a program alias's number is an instance, not a port. */
export const aliasAtPort = (a: { program?: string }): boolean => !a.program || a.program === 'http' || a.program === 'https';

/** A custom domain's HTTPS state as the API names it. */
export type CustomDomainState = 'ok' | 'pending' | 'backoff' | 'failed' | 'unknown';
/** Why a custom domain's HTTPS is where it is: one plain reason per domain. */
export type CustomDomainReason = 'https_ready' | 'setting_up' | 'weekly_limit' | 'cname_not_here' | 'cloudflare_proxy' | 'alias_off' | 'ca_refused' | 'temporary_problem' | 'unknown';
export const CUSTOM_DOMAIN_STATES: readonly CustomDomainState[] = ['ok', 'pending', 'backoff', 'failed', 'unknown'];
export const CUSTOM_DOMAIN_REASONS: readonly CustomDomainReason[] = ['https_ready', 'setting_up', 'weekly_limit', 'cname_not_here', 'cloudflare_proxy', 'alias_off', 'ca_refused', 'temporary_problem', 'unknown'];

/** One custom domain of an alias, parsed (customDomainRowsOf). Times are ISO strings that read as dates, else null. */
export interface CustomDomainRow {
  domain: string;
  state: CustomDomainState;
  reason: CustomDomainReason;
  /** When the next try is due (a wait after a refusal or a limit). */
  retryAt: string | null;
  /** When the domain's certificate ends. */
  notAfter: string | null;
  lastAttemptAt: string | null;
  /** The API takes a check of this domain now. */
  canCheckAgain: boolean;
}

// A host name as the API keeps one: letters, digits, dots and dashes, at most 253 characters.
const DOMAIN_RE = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i;
/** A time field: absent or null is null; an ISO string that reads as a date is itself; anything else does not read (undefined). */
function timeOf(v: unknown): string | null | undefined {
  if (v === undefined || v === null) return null;
  return typeof v === 'string' && v !== '' && !Number.isNaN(Date.parse(v)) ? v : undefined;
}
const UNKNOWN_ROW = { state: 'unknown', reason: 'unknown', retryAt: null, notAfter: null, lastAttemptAt: null, canCheckAgain: false } as const;

/** The custom domains of a list answer ({data: [...]}). Unreadable (throws BAD_ANSWER, a read error) when the list is
 *  missing, a row is not an object, a row's domain is not a host name, or a domain is there twice. A row whose state,
 *  reason, times or check flag do not read, or that says ok with a reason other than https_ready or alias_off (or
 *  https_ready in another state), is an unknown row of that domain: "Checking HTTPS…", no check offered. */
export function customDomainRowsOf(raw: unknown): CustomDomainRow[] {
  const list = rec(raw)?.data;
  const bad = { kind: 'unavailable', status: 0, code: 'BAD_ANSWER' };
  if (!Array.isArray(list)) throw bad;
  const seen = new Set<string>();
  return list.map((a: unknown): CustomDomainRow => {
    const x = rec(a);
    const domain = x?.domain;
    if (!x || typeof domain !== 'string' || !DOMAIN_RE.test(domain) || seen.has(domain.toLowerCase())) throw bad;
    seen.add(domain.toLowerCase());
    const state = CUSTOM_DOMAIN_STATES.find((v) => v === x.state);
    const reason = CUSTOM_DOMAIN_REASONS.find((v) => v === x.reason_code);
    const retryAt = timeOf(x.retry_at);
    const notAfter = timeOf(x.not_after);
    const lastAttemptAt = timeOf(x.last_attempt_at);
    const check = x.can_check_again;
    if (state === undefined || reason === undefined || retryAt === undefined || notAfter === undefined || lastAttemptAt === undefined || typeof check !== 'boolean'
      || (reason === 'https_ready' && state !== 'ok') || (state === 'ok' && reason !== 'https_ready' && reason !== 'alias_off')) return { domain, ...UNKNOWN_ROW };
    return { domain, state, reason, retryAt, notAfter, lastAttemptAt, canCheckAgain: check };
  });
}

/** The shared alias lock: spread `{ lock: aliasLock.lock, lockKey: (v) => aliasLock.key(<alias id>) }`. */
export const aliasLock = Object.freeze({
  lock: 'proxy.alias',
  key: (aliasId: string): { alias: string } => ({ alias: aliasId }),
});

// The alias name rules, shared by Computers and Scripts.
/** An alias name's shape as the API accepts it: 3 to 61 lowercase letters, digits and dashes, no dash at either end. */
export const ALIAS_RE = /^[a-z0-9][a-z0-9-]{1,59}[a-z0-9]$/;
// The API's other refusals (its own alias check): the proxy's service labels, as the whole name or
// followed by a dash (`egressmyapp` stays fine), the infrastructure labels `containers` and `computers` exactly, and the shapes of
// the platform's own hostnames.
const ALIAS_RESERVED_PREFIX = /^(egress|workspaces|workspace|os)(-|$)/;
const ALIAS_SYSTEM_SHAPE = /^((proxy|egress|workspaces|workspace|os)-)?[0-9a-f]{24}-[0-9a-f]{24}/;
/** Why the API would refuse this alias name ('rule': its shape; 'reserved': a name kept for the platform), or null. */
export function aliasProblem(v: string): 'rule' | 'reserved' | null {
  if (!ALIAS_RE.test(v)) return 'rule';
  if (v === 'containers' || v === 'computers' || ALIAS_RESERVED_PREFIX.test(v) || ALIAS_SYSTEM_SHAPE.test(v)) return 'reserved';
  return null;
}
/** Checks whether an alias satisfies the naming rules. */
export function validAlias(v: string): boolean {
  return aliasProblem(v) === null;
}

const ALIAS_WORDS_A = ['amber', 'brave', 'calm', 'clever', 'cosmic', 'crisp', 'eager', 'fancy', 'gentle', 'golden', 'happy', 'humble', 'jolly', 'lively', 'lucky', 'mellow', 'misty', 'nimble', 'proud', 'quick', 'quiet', 'rapid', 'shiny', 'silver', 'snowy', 'sunny', 'swift', 'tidy', 'vivid', 'witty'] as const;
const ALIAS_WORDS_B = ['badger', 'breeze', 'canyon', 'cedar', 'comet', 'coral', 'falcon', 'fern', 'forest', 'harbor', 'island', 'lagoon', 'lantern', 'maple', 'meadow', 'otter', 'panda', 'pebble', 'pine', 'planet', 'raven', 'river', 'robin', 'summit', 'thunder', 'tiger', 'valley', 'violet', 'willow', 'zephyr'] as const;
const B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
const ALIAS_SUFFIX_LEN = 16;
const cryptoBytes = (n: number): Uint8Array => crypto.getRandomValues(new Uint8Array(n));

/**
 * An alias name to start from: two words to recognise it, then 16 random letters and digits ("quiet-river-k3…"),
 * about 82 bits, so the address cannot be found by trying names: an alias opens for anyone who has it unless the
 * computer's permissions say otherwise. Never a reserved label (the words are not).
 */
export function suggestAliasName(bytes: (n: number) => Uint8Array = cryptoBytes): string {
  const r = bytes(2 + ALIAS_SUFFIX_LEN * 2);
  const two = (i: number) => (r[i * 2] ?? 0) * 256 + (r[i * 2 + 1] ?? 0);
  const a = ALIAS_WORDS_A[(r[0] ?? 0) % ALIAS_WORDS_A.length];
  const b = ALIAS_WORDS_B[(r[1] ?? 0) % ALIAS_WORDS_B.length];
  let tail = '';
  // Two bytes per character: 65536 % 36 leaves a bias under 0.06 %, far from mattering for guessing.
  for (let i = 1; i <= ALIAS_SUFFIX_LEN; i++) tail += B36[two(i) % 36];
  return `${a}-${b}-${tail}`;
}
