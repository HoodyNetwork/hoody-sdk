// Pure rules of the computers page: states and
// their allowed actions, the access padlock, id masking, handles for the URL, listeners and
// server rows. No React, no I/O.
import { computerPresentation, serverDisplay, serverDisplays, serverFragment, subscriptionPresentation, type ServerPresentation, commerceRules, listingRules, computerDisplayState, computerNeedsLook, computersByHandle, computerSel, isoTime, namesOneComputer, paidPlaceable, type ComputerDisplayState } from '@core';
import { hubLocale, formatDateTimeUtc, formatMemory, formatPercent, keepUnits } from '@kit';
import type { Computer, Project, Server, Subscription, Usage } from './types';

/** The state words of the API folded into the few the page draws: core's display states, which Home's cards share. */
export type Bucket = ComputerDisplayState;
export const bucket: (status: unknown) => Bucket = computerDisplayState;
export type Op = 'start' | 'stop' | 'restart' | 'resume' | 'force-stop';

const OPS: Partial<Record<Bucket, readonly Op[]>> = { running: ['restart', 'stop'], stopped: ['start'], paused: ['resume'], failed: ['restart'] };

export function opsFor(status: string | undefined): readonly Op[] {
  return OPS[bucket(status)] ?? [];
}

/** The API's reasons of a computer that failed; each has its sentence (`ov.failed.<code>`). */
const FAILURES = ['CREATE_NOT_STARTED', 'CREATE_FAILED', 'COPY_FAILED', 'SERVER_NETWORK_LIMITS_PENDING'] as const;
/** Why it failed, where the server said it in a word the Hub has a sentence for; never guessed. */
export const failureOf = (c: Pick<Computer, 'status' | 'failure_reason'>): (typeof FAILURES)[number] | undefined =>
  bucket(c.status) === 'failed' ? FAILURES.find((code) => code === c.failure_reason?.code) : undefined;

/** The capability each action needs; Resume is a start. */
export const CAPS = {
  start: 'computers.actions.start',
  resume: 'computers.actions.start',
  stop: 'computers.actions.stop',
  'force-stop': 'computers.actions.stop',
  restart: 'computers.actions.restart',
  rename: 'computers.update',
  colour: 'computers.update',
  delete: 'computers.delete',
  realms: 'account',
  sshKey: 'account',
  copy: 'account',
  create: 'account',
  // POST /computers/:id/snapshots also needs computers.update (core/routePerms.ts): the menu checks both.
  snapshot: 'computers.features.snapshots',
} as const;
export type Action = keyof typeof CAPS;

export type Caps = ReadonlySet<string> | 'all';

export function allows(caps: Caps, action: Action): boolean {
  return caps === 'all' || caps.has(CAPS[action]);
}

/** A forced stop is no everyday action: it is offered only beside a Stop or Restart that failed or takes too long (`tried`),
 *  while the computer is not off yet. */
export function canForceStop(c: { status?: string; server_expired?: boolean }, caps: Caps, tried: Op | undefined): boolean {
  return (tried === 'stop' || tried === 'restart' || tried === 'force-stop') && c.server_expired !== true && bucket(c.status) !== 'stopped' && allows(caps, 'stop');
}

/** The lifecycle ops the caller may press on a row. An expired row (server_expired: its server's rental ended) has none:
 *  the API answers 409 COMPUTER_EXPIRED to every lifecycle call on it, whatever its status says. */
export function allowedOps(c: { status?: string; server_expired?: boolean } | undefined, caps: Caps): Op[] {
  if (!c || c.server_expired === true) return [];
  return opsFor(c.status).filter((op) => allows(caps, op));
}

export type Access = { state: 'set'; scope: 'computer' | 'project' | 'both' | 'unknown' } | { state: 'open' } | { state: 'unchecked' } | { state: 'unknown' };

/** Who can open the computer's programs, from fields the list row already carries. 'set' says rules exist, never that they are enough.
 *  A known scope wins; then 'unchecked': the API says it couldn't check (scope 'unknown', or has_proxy_permissions null with no
 *  known scope), so it is never shown as open; then the boolean alone. */
export function access(c: Pick<Computer, 'has_proxy_permissions' | 'proxy_permissions_scope'>): Access {
  const sc = c.proxy_permissions_scope;
  if (sc === 'computer' || sc === 'project' || sc === 'both') return { state: 'set', scope: sc };
  if (sc === 'none') return { state: 'open' };
  if (sc === 'unknown' || c.has_proxy_permissions === null) return { state: 'unchecked' };
  if (typeof c.has_proxy_permissions === 'boolean') return c.has_proxy_permissions ? { state: 'set', scope: 'unknown' } : { state: 'open' };
  return { state: 'unknown' };
}

/** The same masking inside a URL: every 24-hex run is masked (core's maskAddress, which the kit's AddressField shows). */
export { maskAddress as maskUrl } from '@core';

// A computer's own colour lives in core (the Board, the shell and the kit draw it too); re-exported so Computers keeps
// its imports.
export { computerColor } from '@core';

const REALM_PALETTE: ReadonlySet<string> = new Set(['red', 'orange', 'green', 'teal', 'blue', 'purple', 'pink']);
/** A realm's palette name, or null when it is not one (only these names reach a style). */
export function realmColor(v: string | undefined): string | null {
  return typeof v === 'string' && REALM_PALETTE.has(v) ? v : null;
}

// The alias name rules moved to core (shared with Scripts): re-exported here so Computers keeps its imports.
export { ALIAS_RE, aliasProblem, suggestAliasName, validAlias } from '@core';

/** The host an alias answers on (the target of a custom domain's CNAME), from its https address; null when unusable. */
export function aliasHost(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname.includes('.') ? u.hostname : null;
  } catch {
    return null;
  }
}

export const NAME_RE = /^[A-Za-z0-9_-]{3,100}$/;
export function validName(v: string): boolean {
  return NAME_RE.test(v);
}

/** The name a rename sends: trimmed, and by the same rule as a new computer's (the API refuses any other). */
export function cleanRename(v: string): string | null {
  const t = v.trim();
  return validName(t) ? t : null;
}

// ── URL handles: the selection in the URL is never a full id ───────────────────────────

/** `name.abcd`: the name and the last four hex of the id. Names hold no dot. A project's address, and a computer's in links from
 *  before; two computers may share one (selOf names one). */
export function handleOf(c: Pick<Computer, 'id' | 'name'>): string {
  return `${c.name}.${c.id.slice(-4)}`;
}

/** A project in the list's Project filter and in the links that set it. Several are written with commas between them, and a
 *  project's name may hold one. */
export const projectKey = (p: Pick<Project, 'id' | 'name'>): string => handleOf(p).trim().replaceAll(',', '%2C');

/** A computer's address on this page and its row's id in the list: core computerSel, so two computers with one name and
 *  the same last four stay two rows with a page each. */
export const selOf = (c: Pick<Computer, 'id' | 'name'>): string => computerSel(c);

/** The listed computers with exactly the name (and id end, when it has one) of a link. */
function exactlyNamed(list: readonly Computer[], handle: string): Computer[] {
  return handle.lastIndexOf('.') < 1 ? list.filter((c) => c.name === handle) : computersByHandle(list, handle);
}
/** The listed computers with the id end of a link, whatever their name. */
function endingAs(list: readonly Computer[], handle: string): Computer[] {
  const tail = handle.slice(handle.lastIndexOf('.') + 1);
  return handle.lastIndexOf('.') >= 1 && (tail.length === 4 || tail.length === 12) ? list.filter((c) => c.id.endsWith(tail)) : [];
}

/** The one listed computer a link names (selOf, or a handle from before). The name in a link goes out of date with a
 *  rename (this tab's, another tab's, a kept link), the end of the id never does: a link no computer has exactly names the
 *  one listed computer whose id ends as it says. Two that match name neither (never a guess: pickByHandle has them).
 *  `byTail: false` (a list still being read, or one that failed or was capped): only an exact match names a computer, since
 *  a computer on a page not read yet may share the end. */
export function findByHandle(list: readonly Computer[], handle: string | undefined, o: { byTail?: boolean } = {}): Computer | undefined {
  if (!handle) return undefined;
  const exact = exactlyNamed(list, handle);
  const hits = exact.length || o.byTail === false ? exact : endingAs(list, handle);
  return hits.length === 1 ? hits[0] : undefined;
}

/** The computers a person has to choose from when a link from before (a name, or a name and four characters) does not name one for
 *  certain: every match when there are two; the only match while part of the list is missing for good (`list: 'partial'`), as the
 *  part not read may hold another. Empty when there is nothing to ask. */
export function pickByHandle(all: readonly Computer[], handle: string | undefined, list: 'whole' | 'reading' | 'partial'): Computer[] {
  if (!handle || namesOneComputer(handle)) return [];
  const exact = exactlyNamed(all, handle);
  if (exact.length) return exact.length > 1 || list === 'partial' ? exact : [];
  const ending = list === 'reading' ? [] : endingAs(all, handle);
  return ending.length > 1 ? ending : [];
}

// ── list: search, filters, counts ──────────────────────────────────────────────────────

/** `expired`: the row's server_expired. Such a computer reads "Expired" whatever its status says, so it is a problem,
 *  never one of the stopped (nothing here can start it). What is a problem is core's one rule (computerNeedsLook), which
 *  Home counts by too. */
export function stateGroup(status: string | undefined, expired = false): 'running' | 'stopped' | 'problems' | 'starting' {
  if (computerNeedsLook({ status, server_expired: expired })) return 'problems';
  const b = bucket(status);
  return b === 'running' || b === 'starting' ? b : 'stopped';
}

/** Without an id a slice may only be identified by its own technical name, never its parent. */
export function serverKey(c: Computer): string {
  return c.server_id || c.server?.id || c.subserver_name ||
    (c.server?.paid_subserver || c.server?.is_free ? '' : c.server_name || c.server?.name || '');
}

export function serverPresentation(x: Server): ServerPresentation {
  return { id: x.id, display: x.displayName, plan: x.planTitle, city: x.place, cpu: x.cpu, ram: x.ram,
    kind: x.free ? 'free' : x.kind === 'subserver' ? 'paid' : x.kind === 'metal' || x.rentalId ? 'dedicated' : 'server' };
}

export function serverWords(x: Server) {
  return x.shown ?? serverDisplay(serverPresentation(x));
}

export function serverLabel(c: Partial<Computer>): { name: string; place: string; cc?: string } {
  const sv = c.server ?? {};
  const out: { name: string; place: string; cc?: string } = {
    name: serverDisplay(computerPresentation(c)).label,
    place: serverFragment(listingRules.cityHere(sv.city || sv.country_name, sv.country)),
  };
  if (typeof sv.country === 'string' && /^[A-Za-z]{2}$/.test(sv.country)) out.cc = sv.country.toUpperCase();
  return out;
}

/** The summary strip's split of a list: every computer is in exactly one part, so the parts add up to the list's
 *  length. Paused counts with stopped (as the state filter groups it); `other` is what is neither running, stopped,
 *  failed nor starting (expired, being deleted, its server reinstalled, a state the page does not know). */
export function stripParts(list: readonly Computer[]): { running: number; stopped: number; failed: number; starting: number; other: number } {
  const n = { running: 0, stopped: 0, failed: 0, starting: 0, other: 0 };
  for (const c of list) {
    const b = bucket(c.status);
    if (c.server_expired === true) n.other++;
    else if (b === 'running') n.running++;
    else if (b === 'stopped' || b === 'paused') n.stopped++;
    else if (b === 'failed') n.failed++;
    else if (b === 'starting') n.starting++;
    else n.other++;
  }
  return n;
}

/** The split in words: running, stopped and failed always; starting and other only when there are some. */
export function stripSplit(list: readonly Computer[], t: (k: 'strip.split' | 'strip.starting' | 'strip.other', v: Record<string, string | number>) => string): string {
  const n = stripParts(list);
  return [t('strip.split', { running: n.running, stopped: n.stopped, failed: n.failed }), n.starting > 0 ? t('strip.starting', { count: n.starting }) : null, n.other > 0 ? t('strip.other', { count: n.other }) : null].filter(Boolean).join(' · ');
}

export function sizeParts(c: Computer): { cores: number | null; ramGb: number | null; kind: CpuKind } {
  const sp = c.server?.specs;
  return { cores: typeof sp?.cpu_cores === 'number' ? sp.cpu_cores : null, ramGb: typeof sp?.ram_gb === 'number' ? sp.ram_gb : null, kind: cpuKind(serverKindOf(c)) };
}

/** What a count of cores is, by the hardware: shared hardware (a free slice, a paid slice of a shared host) counts
 *  vCPUs; a whole machine counts its own dedicated cores; a kind the row does not say keeps the plain "cores", never a
 *  guess. */
export type CpuKind = 'shared' | 'dedicated' | 'unknown';

/** The cores' kind from either kind spelling (the computer row's `slice`, the server list's `subserver`). */
export function cpuKind(kind: 'free' | 'slice' | 'subserver' | 'metal' | null | undefined): CpuKind {
  if (kind === 'free' || kind === 'slice' || kind === 'subserver') return 'shared';
  return kind === 'metal' ? 'dedicated' : 'unknown';
}

/** A server row's cores' kind: a free slice is shared whatever its kind says. */
export function serverCpuKind(x: Pick<Server, 'free' | 'kind'>): CpuKind {
  return x.free ? 'shared' : cpuKind(x.kind);
}

/** A count of cores in words: "4 vCPU" on shared hardware, "8 dedicated cores" on a whole machine, "8 cores" when the
 *  kind is not known. */
export function coresText(n: number, kind: CpuKind, t: (k: 'size.cores' | 'size.vcpu' | 'size.dedicated', v: Record<string, string | number>) => string): string {
  return keepUnits(kind === 'shared' ? t('size.vcpu', { n }) : t(kind === 'dedicated' ? 'size.dedicated' : 'size.cores', { count: n }));
}

/** A server's cores and memory in one phrase (the new-computer picker and summary): "8 vCPU, 32 GB RAM", "8 dedicated
 *  cores, 32 GB RAM", or "8 cores, 32 GB RAM" when the kind is not known; `ram` is already formatted. */
export function specsText(cpu: number, ram: string, kind: CpuKind, t: (k: 'server.specs' | 'server.specsVcpu' | 'server.specsDedicated', v: Record<string, string | number>) => string): string {
  return keepUnits(kind === 'shared' ? t('server.specsVcpu', { cpu, ram }) : t(kind === 'dedicated' ? 'server.specsDedicated' : 'server.specs', { count: cpu, ram }));
}

/** "4 vCPU · 16 GB RAM" (or "8 dedicated cores" on a whole machine, "8 cores" when the kind is not known), either part
 *  left out when the computer does not say (never "0 GB"); memory by formatMemory. */
export function sizeText(sz: { cores: number | null; ramGb: number | null; kind?: CpuKind }, t: (k: 'size.cores' | 'size.vcpu' | 'size.dedicated' | 'size.ram', v: Record<string, string | number>) => string): string {
  return [sz.cores !== null ? coresText(sz.cores, sz.kind ?? 'unknown', t) : null, sz.ramGb !== null ? t('size.ram', { size: formatMemory(sz.ramGb) }) : null].filter(Boolean).join(' · ');
}

export function projectName(projects: readonly Project[] | undefined, id: string): string {
  return projects?.find((p) => p.id === id)?.name ?? '';
}

/** No room: the API's used/max says every place is taken, or the server takes none now (max 0: paused). */
export function serverFull(s: Pick<Server, 'cap'>): boolean {
  return !!s.cap && (s.cap.max <= 0 || s.cap.used >= s.cap.max);
}

/** The page's paid subscription of a server: the one that names the server's id. Never by name (a name can come back
 *  on another server). null when none is listed, or the list is not known. */
export function subOf(server: Pick<Server, 'id'>, subs: readonly Subscription[] | undefined): Subscription | null {
  if (!server.id) return null;
  return (subs ?? []).find((x) => !!x.server_id && x.server_id === server.id) ?? null;
}

/** States whose server is gone or never came: deleted (host_wiped), closed or deleted after an unpaid hold
 *  (terminated), never delivered (delivery_failed). The id and name may stay on the row; there is no server to open. */
const SUB_NO_SERVER: ReadonlySet<string> = new Set(['host_wiped', 'terminated', 'delivery_failed']);

/** The id of the server a subscription pays for, when there is one to open: it names a server and is not closed. */
export function subServerId(sub: Pick<Subscription, 'state' | 'server_id'>): string | null {
  return sub.server_id && !SUB_NO_SERVER.has(sub.state) ? sub.server_id : null;
}

/** The Servers row of a paid subscription's server, made from the subscription alone. The servers list holds rentals
 *  and free slices, never a paid subserver (it has no rental), so this is its only row: its id, name and place as the
 *  subscription gives them, a subserver (a subscription only ever pays for one), and nothing else. The server panel reads
 *  the rest by the server's id. null while the subscription names no server (being set up) or has none to open (closed,
 *  deleted, never delivered: subServerId). */
export function subServer(sub: Pick<Subscription, 'state' | 'server_id' | 'server_name' | 'region' | 'plan' | 'server_display_name'>): Server | null {
  if (!subServerId(sub) || !sub.server_id || !sub.server_name) return null;
  const cc = sub.region?.country;
  const p = subscriptionPresentation(sub);
  return { id: sub.server_id, name: sub.server_name, displayName: p.display ?? '', planTitle: p.plan ?? '', place: p.city ?? '', ...(cc ? { cc } : {}), cpu: p.cpu ?? null, ram: p.ram ?? null, disk: null, free: false, days: null, status: '', cap: null, kind: 'subserver' };
}

/** The server a paid subscription pays for, as a Servers row (subServer), when it takes a new computer now (core's
 *  paidPlaceable: live, no change of the plan running, paid period not ended; being set up, on hold, owing, closed or
 *  any other state is not offered, as a rental that is not active is not). null otherwise. */
function placeSub(sub: Subscription, now: number): Server | null {
  return paidPlaceable(sub, now) ? subServer(sub) : null;
}

/** The ids of the live paid servers the servers list does not hold: each is read by its id for its size and room. */
export function paidPlaceIds(list: readonly Pick<Server, 'id'>[] | undefined, subs: readonly Subscription[] | undefined, now = Date.now()): string[] {
  const have = new Set((list ?? []).map((x) => x.id));
  const out: string[] = [];
  for (const s of subs ?? []) {
    const r = placeSub(s, now);
    if (r && !have.has(r.id) && !out.includes(r.id)) out.push(r.id);
  }
  return out;
}

/** A plan being set up that names no server yet (the first moments after it is bought): its server is on its way. */
export function subUnplaced(sub: Pick<Subscription, 'state' | 'server_id'>): boolean {
  return sub.state === 'provisioning' && !sub.server_id;
}

/** Why a placed paid server takes no new computer now, as its row's status (placeServers): being set up, a change of
 *  the plan running, a change that did not finish (stuck: the team is on it, so it is not "a few minutes"), on hold, or
 *  a payment due. A row with one of these is listed but never offered (offered() takes
 *  only active rows), so a picker can say why instead of "no server". */
export const PAID_WAIT = { paid_setting_up: 'settingUp', paid_busy: 'busy', paid_stuck: 'stuck', paid_ended: 'ended', paid_held: 'held', paid_past_due: 'pastDue' } as const;
export type PaidWait = (typeof PAID_WAIT)[keyof typeof PAID_WAIT];
/** The wait of a placed paid subscription that takes no computer now; null when it takes one, or names no server
 *  (never placed, closed, deleted, never delivered). */
function paidWaitOf(sub: Subscription, now: number): keyof typeof PAID_WAIT | null {
  // Just bought: the plan is being set up and names no server yet. It is still a server to wait for.
  if (subUnplaced(sub)) return 'paid_setting_up';
  // Being wiped: the server is going away for good, so it is not a server to wait for (the way to a new one stays).
  if (!subServerId(sub) || paidPlaceable(sub, now) || sub.state === 'wiping') return null;
  if (sub.state === 'provisioning') return 'paid_setting_up';
  // A change that did not finish is being looked at by the team: no promise of minutes, nothing to press.
  if (sub.state === 'change_stuck') return 'paid_stuck';
  // Live, nothing running, and its paid period has just ended: it is renewed or stopped within minutes. Nothing is
  // being changed and nothing can be paid yet, so it has its own words.
  const until = sub.paid_through ? Date.parse(sub.paid_through) : NaN;
  if (sub.state === 'active' && !sub.active_operation_id && !Number.isNaN(until) && until <= now) return 'paid_ended';
  // The reason follows what Billing offers for the row (its Pay now, its Try again, or nothing to press), so the next
  // step named here is one the person finds there.
  const fix = paidFix(sub);
  return fix === 'pay' ? 'paid_past_due' : fix === 'retry' ? 'paid_held' : 'paid_busy';
}
/** What Billing offers for a paid subscription that takes no computer now, by Billing's own rule: `pay` where a payment
 *  is owed and can be made (payment due with nothing running, or an unpaid hold: commerceRules.owesPayment), `retry`
 *  where a paid hold's start did not finish (Start it again), `wait` where there is nothing to press: a hold that is
 *  being started again, a stop or a change that is running, a renewal being taken. Pointing those at Billing would send
 *  the person to a row with no action. */
function paidFix(sub: Subscription): 'pay' | 'retry' | 'wait' {
  const running = !!sub.active_operation_id;
  if (sub.state === 'past_due') return running ? 'wait' : 'pay';
  if (sub.state === 'held') return commerceRules.owesPayment(sub) ? 'pay' : running ? 'wait' : 'retry';
  return 'wait';
}
/** The first reason a listed paid server takes no computer now (PAID_WAIT), when no server is offered; else null. */
export function paidWaitIn(servers: readonly Server[] | undefined): PaidWait | null {
  for (const x of servers ?? []) if (Object.hasOwn(PAID_WAIT, x.status)) return PAID_WAIT[x.status as keyof typeof PAID_WAIT];
  return null;
}

/** What a server's own read (GET /servers/:id) gives a paid row: its size and its room. */
export type PlaceFacts = Pick<Server, 'cpu' | 'ram' | 'disk' | 'cap' | 'displayName' | 'cc'> & { place?: string };

/**
 * Every server a computer may be placed on (a new one, a copy, a copy from a snapshot): the servers list (rentals and
 * the free slice) and the server of each live paid subscription, which that list never holds (it has no rental). A paid
 * row is the subscription's (subServer: id, name, place) with the size and room its own read gave (`facts`, by server id);
 * a read that has not answered leaves them unknown, and an unknown room is never full (the API answers if it is). A
 * server in both is the list's row, once. Order: the list's rows that are not free, the paid servers, then the free
 * ones. A placed paid server that takes no computer now is listed with its wait as its status (PAID_WAIT): never
 * offered, never re-offered by a copy (copyRoom), and the pickers' reason. `subs` undefined (not read, or the read
 * failed): the list alone.
 */
export function placeServers(list: readonly Server[], subs: readonly Subscription[] | undefined, facts: ReadonlyMap<string, PlaceFacts> = new Map(), now = Date.now()): Server[] {
  const have = new Set(list.map((x) => x.id));
  const paid: Server[] = [];
  for (const s of subs ?? []) {
    const r = placeSub(s, now);
    // A server being wiped is listed as such (never offered, never a wait), so a copy cannot rebuild it from its row.
    const wait = r ? null : s.state === 'wiping' && subServerId(s) ? 'wiping' : paidWaitOf(s, now);
    // A plan that names no server yet has no server id: its row is keyed by the subscription (never a server's id, so
    // no computer, link or copy matches it), only so the pickers can say the server is being set up.
    const blank = { id: s.server_id ?? `plan:${s.id}`, name: s.server_name ?? '', displayName: '', planTitle: serverFragment(s.plan?.title), place: serverFragment(listingRules.cityHere(s.region?.city, s.region?.country)), cpu: null, ram: null, disk: null, free: false, days: null, cap: null, kind: 'subserver' as const };
    const w = wait && (s.server_id || subUnplaced(s)) ? { ...((s.server_id ? subServer({ ...s, state: 'active' }) : null) ?? blank), status: wait } : null;
    const row = r ?? w;
    if (!row || have.has(row.id)) continue;
    have.add(row.id);
    const f = r ? facts.get(r.id) : undefined;
    paid.push(f ? { ...row, displayName: f.displayName || row.displayName || '', place: f.place || row.place, cpu: f.cpu ?? row.cpu, ram: f.ram ?? row.ram, disk: f.disk, cap: f.cap } : row);
  }
  const rows = paid.length ? [...list.filter((x) => !x.free), ...paid, ...list.filter((x) => x.free)] : [...list];
  const labels = serverDisplays(rows.map(serverPresentation));
  return rows.map((r, i) => labels[i]!.label === serverWords(r).label ? r : { ...r, shown: labels[i]! });
}

/** Days left as a rank: none given (a current free slice or a paid subserver), or not a number, ranks above any count. */
const daysRank = (d: number | null): number => (d === null || Number.isNaN(d) ? Infinity : d);

/** Of the rows that match (a server's rentals), the one with the most days left: no days given comes before any count,
 *  and an ended rental shows 0. */
export function pickRow(rows: readonly Server[], match: (r: Server) => boolean): Server | undefined {
  return rows.filter(match).sort((a, b) => {
    const x = daysRank(a.days);
    const y = daysRank(b.days);
    return x === y ? 0 : x > y ? -1 : 1;
  })[0];
}

/** Servers a new computer may land on: active and with room. */
export function offered(servers: readonly Server[] | undefined): Server[] {
  return (servers ?? []).filter((x) => (x.status === 'active' || !x.status) && !serverFull(x));
}

/** Servers a copy of a computer may land on: only the computer's own server. A copy stays on the machine its computer
 *  runs on, and the server list does not say which servers share a machine, so no other server is offered (the API
 *  refuses a copy to another machine). A listed own server is offered while it is active with room. One the list does
 *  not show (a server the person does not rent) is offered as the computer row names it, once the list is read: the
 *  API places the copy there exactly as for a copy that names no server, and answers if it cannot. */
export function copyRoom(servers: readonly Server[] | undefined, source: Partial<Computer>): Server[] {
  const id = ownServerId(source);
  // Not read yet: nothing is offered until the servers are known (a held paid server must never be offered meanwhile).
  if (!id || servers === undefined) return [];
  const listed = (servers ?? []).find((x) => x.id === id);
  if (listed) return offered([listed]);
  const shown = serverLabel(source); // named, placed and flagged as the Computers list shows the row's server
  const p = computerPresentation(source);
  return [{ id, name: source.subserver_name || (source.server?.paid_subserver ? '' : source.server?.name ?? ''), displayName: p.display ?? '',
    shown: serverDisplay(p), place: shown.place, ...(shown.cc ? { cc: shown.cc } : {}), cpu: p.cpu ?? null, ram: p.ram ?? null, disk: null, free: p.kind === 'free', days: null, status: '', cap: null }];
}

/** Why the computer's own server takes no copy now, when it is a paid server that waits (PAID_WAIT: being set up, being
 *  changed, on hold, a payment due): the reason a copy's Server field gives, never "no room" (the server may have room).
 *  Null when the own server is not listed, not read yet, or waits for nothing. */
export function copyWait(servers: readonly Server[] | undefined, source: Pick<Computer, 'server_id' | 'server'>): PaidWait | null {
  const id = ownServerId(source);
  const own = id ? (servers ?? []).find((x) => x.id === id) : undefined;
  return own ? paidWaitIn([own]) : null;
}
/** The id of the server a computer runs on, as its row gives it: `server_id`, or the nested server's id on a row that
 *  carries only that (the Overview reads it the same way). */
export function ownServerId(source: Pick<Computer, 'server_id' | 'server'>): string | undefined {
  return source.server_id ?? source.server?.id ?? undefined;
}

// ── program links of a computer ────────────────────────────────────────────────────────

/** The programs the Hub offers in an access rule (who may reach them); Logs is a tick of its own. The agent is one: its
 *  address also serves the agent API the Hub's own conversations use. */
export const ACCESS_PROGRAMS = ['agent', 'terminal', 'screen', 'files', 'browser', 'scripts', 'sqlite', 'notifications'] as const;
export type AccessProgram = (typeof ACCESS_PROGRAMS)[number];
/** The programs a computer links to by address (each has a page). The agent is not one: a conversation with it is the
 *  Hub's own (AI), so the Hub never gives out or opens the agent's address as a page. */
export const PROGRAMS = ['terminal', 'screen', 'files', 'browser'] as const satisfies readonly AccessProgram[];
export type ProgramLink = (typeof PROGRAMS)[number];
/** Whether an access program has a page to link to. */
export const hasPage = (p: AccessProgram): p is ProgramLink => (PROGRAMS as readonly AccessProgram[]).includes(p);
/** The slug each program has in a port URL (an access rule names a program by it). */
export const SLUG: Record<AccessProgram, string> = { agent: 'agent', terminal: 'terminal', screen: 'display', files: 'files', browser: 'browser', scripts: 'exec', sqlite: 'sqlite', notifications: 'notifications' };

const HOST_RE = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i;
export function sshHost(c: Pick<Computer, 'ssh_hostname'>): string {
  return typeof c.ssh_hostname === 'string' && HOST_RE.test(c.ssh_hostname) ? c.ssh_hostname : '';
}

export function hasSshKey(c: Pick<Computer, 'ssh_public_key'>): boolean {
  return typeof c.ssh_public_key === 'string' && c.ssh_public_key !== '';
}

// ── listeners: core's classifyRuntime (with the read, in core/computerRuntime.ts) ──────

export { classifyRuntime } from '@core';

// ── servers ────────────────────────────────────────────────────────────────────────────

export type SubKey =
  | 'stProvisioning' | 'stActive' | 'stWiping' | 'stEnded' | 'stFailed' | 'stStuck' | 'stOther'
  | 'stStoppingOff' | 'stStopping' | 'stPastDue' | 'stResuming' | 'stResumeFailed' | 'stHeld' | 'stHeldNoDate';

export const SUB_STATE_KEY: Record<string, SubKey> = {
  provisioning: 'stProvisioning',
  active: 'stActive',
  wiping: 'stWiping',
  terminated: 'stEnded',
  host_wiped: 'stEnded',
  delivery_failed: 'stFailed',
  change_stuck: 'stStuck',
};

export type SubTone = 'ok' | 'warn' | 'danger' | 'neutral';

/** A paid server's Renews words: how often it renews, when, and what the renewal charges (the API's renewal, at today's
 *  rate); a scheduled switch or a fall back to monthly says so. Auto-renew off: when it ends. A row that owes a payment:
 *  since when it is unpaid, as Billing says it (unpaidSince). A row whose term cannot be read keeps the plain date, no
 *  price on a guess. Each is one whole sentence per count (term names never slotted). */
export type RenewsKey = 'sub.renews' | 'sub.stops' | 'sub.renewsPrice' | 'sub.renewsSwitch' | 'sub.renewsFallback' | 'sub.unpaidSince' | 'sub.unpaidSincePrice' | StopSoonKey;
type StopSoonKey = 'sub.stopSoon' | 'sub.stopSoonOff' | 'sub.stopSoonDelete';
type RenewsSub = Pick<Subscription, 'auto_renew' | 'terms'> & Partial<Pick<Subscription, 'state' | 'delete_at' | 'hold_stop_at' | 'plan'>>;

/** An active row whose renewal was not paid: the exact time its computers stop (in UTC with the zone said, as Billing
 *  and the mail say it) and what to do before it. null: no such day runs (commerceRules.stopAhead). */
export function stopSoon(sub: Partial<Pick<Subscription, 'state' | 'auto_renew' | 'delete_at' | 'hold_stop_at'>>): { k: StopSoonKey; v: { date: string } } | null {
  const stop = commerceRules.stopAhead(sub);
  if (!stop) return null;
  return { k: stop.deletes ? 'sub.stopSoonDelete' : sub.auto_renew === false ? 'sub.stopSoonOff' : 'sub.stopSoon', v: { date: formatDateTimeUtc(stop.at) } };
}

export function renewsLine(sub: RenewsSub, date: string): { k: RenewsKey; v: { date: string; price?: string; count?: number } } {
  const soon = stopSoon(sub);
  if (soon) return soon;
  const unpaid = unpaidSince(sub, date);
  if (unpaid) return unpaid.price === null ? { k: 'sub.unpaidSince', v: { date } } : { k: 'sub.unpaidSincePrice', v: { date, price: unpaid.price } };
  if (sub.auto_renew === false) return { k: 'sub.stops', v: { date } };
  const tm = sub.terms;
  if (!tm) return { k: 'sub.renews', v: { date } };
  const r = tm.renewal;
  if (!r) return { k: 'sub.renews', v: { date } };
  const price = commerceRules.centsText(r.chargeCents);
  if (r.fallsBackToMonthly) return { k: 'sub.renewsFallback', v: { date, price } };
  if (tm.nextTermMonths !== null) return { k: 'sub.renewsSwitch', v: { count: r.termMonths, date, price } };
  return { k: 'sub.renewsPrice', v: { count: r.termMonths, date, price } };
}

/** The plan's monthly list price as the subscription answer nests it (the price Pay now charges an owing row); null when
 *  the answer does not carry a whole number of cents. */
function monthlyListCents(sub: Pick<Subscription, 'plan'>): number | null {
  const m = sub.plan?.price_cents_per_month;
  return typeof m === 'number' && Number.isSafeInteger(m) && m >= 0 ? m : null;
}

/** A row that owes a payment (past_due, or held while unpaid): its paid_through date, already past, is when it went
 *  unpaid. Nothing renews on it: the row comes back only through Pay now, which bills one month at list from the day it
 *  is paid and renews monthly, so the price named is the plan's monthly price (null when the answer does not carry it),
 *  never the answer's renewal. null: the row owes nothing (active, or a paid hold). */
export function unpaidSince(sub: Pick<Subscription, 'plan'> & { state?: unknown; delete_at?: unknown }, date: string): { date: string; price: string | null } | null {
  if (!commerceRules.owesPayment(sub)) return null;
  const m = monthlyListCents(sub);
  return { date, price: m === null ? null : commerceRules.centsText(m) };
}

/** Server detail's "Next renewal" fact while the row renews (auto-renew on, a renewal read and no payment owed: an owing
 *  row shows its "Unpaid since" fact instead, unpaidSince): its date and what it bills, said as monthly when it falls
 *  back to monthly. null: the Renews words instead. */
export function nextRenewalFact(sub: RenewsSub, date: string): { k: 'sub.fact.nextRenewalValue' | 'sub.fact.nextRenewalFallback'; v: { date: string; price: string } } | null {
  const r = sub.terms?.renewal;
  if (!r || sub.auto_renew === false || commerceRules.owesPayment(sub) || commerceRules.stopAhead(sub)) return null;
  return { k: r.fallsBackToMonthly ? 'sub.fact.nextRenewalFallback' : 'sub.fact.nextRenewalValue', v: { date, price: commerceRules.centsText(r.chargeCents) } };
}

/** The term a switch scheduled for the next renewal will bill, while it will happen: auto-renew on, the term still
 *  sold (a scheduled term no longer sold renews monthly, which the renewal words say) and no payment owed (Pay now
 *  bills one month and clears the schedule). null: nothing to say. */
export function scheduledTerm(sub: Pick<Subscription, 'auto_renew' | 'terms'> & { state?: unknown; delete_at?: unknown; hold_stop_at?: unknown }): number | null {
  const tm = sub.terms;
  if (!tm || tm.nextTermMonths === null || sub.auto_renew === false || tm.renewal?.fallsBackToMonthly) return null;
  if (commerceRules.owesPayment(sub) || commerceRules.stopAhead(sub)) return null;
  return tm.nextTermMonths;
}

/** A subscription's state key, tone and whether Pay now is due. */
export function subView(sub: { state: string; auto_renew?: boolean; delete_at?: string | null; hold_stop_at?: string | null; active_operation_id?: string | null }): { key: SubKey; tone: SubTone; pay: boolean } {
  const op = !!sub.active_operation_id;
  // Not renewed, its computers still run: it renews from the wallet by itself, so there is nothing to press here.
  if (commerceRules.stopAhead(sub)) return { key: 'stPastDue', tone: 'warn', pay: false };
  if (sub.state === 'past_due') return { key: op ? (sub.auto_renew === false ? 'stStoppingOff' : 'stStopping') : 'stPastDue', tone: 'warn', pay: !op };
  if (sub.state === 'held') {
    // Paid (no deletion date): nothing is owed and starting it again is free, so it is a caution, never an alarm (as Billing).
    const paid = sub.delete_at === null;
    return { key: paid ? (op ? 'stResuming' : 'stResumeFailed') : sub.delete_at ? 'stHeld' : 'stHeldNoDate', tone: paid ? 'warn' : 'danger', pay: !paid };
  }
  return { key: SUB_STATE_KEY[sub.state] ?? 'stOther', tone: sub.state === 'active' ? 'ok' : 'neutral', pay: false };
}

// ── what a computer can be used for (the Overview's cards) ────────────────────────────

export const USES = ['terminal', 'screen', 'files', 'browser', 'agent', 'site', 'ssh'] as const;
export type UseId = (typeof USES)[number];
export type UseState = 'ready' | 'start' | 'key';

/** Made without the Hoody Kit, which can't be added later: none of its programs and no agent answer there, only SSH and
 *  its own ports. Only an exact false says so (an answer without the field says nothing). */
export function withoutKit(c: Pick<Computer, 'hoody_kit'>): boolean {
  return c.hoody_kit === false;
}

/** The uses a computer has: without the Hoody Kit only a website and SSH. */
export function usesOf(c: Pick<Computer, 'hoody_kit'>): readonly UseId[] {
  return withoutKit(c) ? USES.filter((u) => u === 'site' || u === 'ssh') : USES;
}

/** Whether a use is ready, needs the computer started, or needs an SSH key. */
export function readinessOf(use: UseId, c: Pick<Computer, 'status' | 'ssh_hostname' | 'ssh_public_key'>): UseState {
  if (use === 'ssh') return sshHost(c) && hasSshKey(c) ? 'ready' : 'key';
  return bucket(c.status) === 'running' ? 'ready' : 'start';
}

// ── usage numbers ─────────────────────────────────────────────────────────────────────

export function pct(v: { used: number; total: number } | null | undefined): number | null {
  return v && v.total > 0 ? Math.round((v.used / v.total) * 100) : null;
}

/** A percentage as shown everywhere on this page: the kit's formatPercent (the caller adds the %). */
export const pctText = formatPercent;

/** "1.2 GB of 6 GB", "900 GB of 2 TB": each side in its own unit. Memory and a computer's own disk are both sized in
 *  1024s, and the sample's GB are on that step (data.ts), so both read by formatMemory and a disk total matches the
 *  size its plan names; a negative reading is 0. */
export function usageOfText(_kind: 'mem' | 'disk', v: { used: number; total: number }, t: (k: 'usage.of', v: Record<string, string>) => string): string {
  const one = (n: number) => formatMemory(Number.isFinite(n) ? Math.max(0, n) : n);
  return t('usage.of', { used: one(v.used), total: one(v.total) });
}

export type UsageId = 'cpu' | 'mem' | 'disk';
/** The three readings of a usage sample, each with its rounded text: the list column and the Overview tiles draw these. */
export function usageReadings(u: Pick<Usage, 'cpu' | 'mem' | 'disk'>): { id: UsageId; v: number | null; text: string | null }[] {
  const of = (v: number | null) => (v === null || !Number.isFinite(v) ? null : v);
  // Unrounded, so memory and disk round exactly as CPU does (pctText is the only rounding).
  const ratio = (v: { used: number; total: number } | null) => (v && v.total > 0 ? of((v.used / v.total) * 100) : null);
  return [
    { id: 'cpu', v: of(u.cpu) },
    { id: 'mem', v: ratio(u.mem) },
    { id: 'disk', v: ratio(u.disk) },
  ].map((r) => ({ id: r.id as UsageId, v: r.v, text: r.v === null ? null : pctText(r.v) }));
}

// ── programs of a computer (the Programs tab) ─────────────────────────────────────────

export const PROGRAM_ATTENTION: ReadonlySet<string> = new Set(['failed', 'ended', 'restarting', 'unknown']);

/** `3d 2h`, `5h 12m`, `42s`: how long a program has been up. */
export function uptimeParts(seconds: number): { d: number; h: number; m: number; s: number } {
  return { d: Math.floor(seconds / 86400), h: Math.floor((seconds % 86400) / 3600), m: Math.floor((seconds % 3600) / 60), s: seconds % 60 };
}

/** "2 d 3 h" / "3 h 12 m" / "12 m" / "40 s": how long the computer has run, in the Programs tab's words. */
export function upText(seconds: number, t: (k: 'prog.up.dh' | 'prog.up.hm' | 'prog.up.m' | 'prog.up.s', v: Record<string, number>) => string): string {
  const u = uptimeParts(seconds);
  return u.d ? t('prog.up.dh', { d: u.d, h: u.h }) : u.h ? t('prog.up.hm', { h: u.h, m: u.m }) : u.m ? t('prog.up.m', { m: u.m }) : t('prog.up.s', { s: u.s });
}

/** The ids of the listed computers' projects that the realm's projects list lacks (empty while either is loading). */
export function missingProjectIds(realmList: readonly Project[] | undefined, computers: readonly Computer[] | undefined): string[] {
  if (!realmList || !computers) return [];
  const have = new Set(realmList.map((p) => p.id));
  return [...new Set(computers.map((c) => c.project_id).filter((id) => id && !have.has(id)))];
}

/** The projects this realm view shows: its own list, then each listed computer's project that list lacks, as read by
 *  id. Such a project is outside when its own realms leave out the shown realm (`realm`; undefined in All realms,
 *  where nothing is outside); one that names the realm was only past the list's page. A project not read (yet) stays
 *  out (the computer still shows its id). Every such project is read only: a rename or delete is proved by the
 *  realm's list, which does not hold it. Undefined while the realm's list is loading. */
export function projectsInView(realmList: readonly Project[] | undefined, found: readonly Project[] | undefined, computers: readonly Computer[] | undefined, realm?: string): Project[] | undefined {
  if (!realmList) return undefined;
  const missing = new Set(missingProjectIds(realmList, computers));
  const extra = (found ?? []).filter((p) => missing.has(p.id)).map((p) => ({ ...p, outside: realm !== undefined && !(p.realm_ids ?? []).includes(realm), readOnly: true }));
  return extra.length > 0 ? [...realmList, ...extra] : [...realmList];
}

// ── Overview: what the computer row says, as the Overview shows it ─────────────────────────────────────────────

/** What kind of server the computer runs on, from its row: a free slice, a paid slice of a shared host, or a whole
 *  machine. Null when the row does not say (both flags absent), never a guess. */
export function serverKindOf(c: Pick<Computer, 'server'>): 'free' | 'slice' | 'metal' | null {
  const sv = c.server;
  if (sv?.is_free === true) return 'free';
  if (sv?.paid_subserver === true) return 'slice';
  if (sv?.is_free === false && sv.paid_subserver === false) return 'metal';
  return null;
}

/** The computer's disk limit in GB, when its server says one. */
export function diskGbOf(c: Pick<Computer, 'server'>): number | null {
  const d = c.server?.specs?.disk_gb;
  return typeof d === 'number' && Number.isFinite(d) && d > 0 ? d : null;
}

/** A valid ISO date, else null (an unreadable date is never shown). */
export function dateOf(v: unknown): Date | null {
  if (typeof v !== 'string' || v === '') return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * When the computer was created for the person, as the header ("Created 5 minutes ago") and Details show it: the row's
 * `owned_since` (when the account got it: the build's time, or the hand-over of one from the pre-made pool, whose
 * `created_at` is the pool's), else its `created_at` (a computer from before the API stamped `owned_since`). Each is
 * taken only when it is an API date-time (core's strict isoTime: a date and a time with its zone, an impossible
 * calendar date refused, never rolled over) in 1971 or later (a zero stamp is no creation): null when neither is, so
 * the page never shows "Invalid Date", 1970 or a date the API did not send.
 */
export function createdOf(c: Pick<Computer, 'created_at' | 'owned_since'>): Date | null {
  const moment = (v: unknown): Date | null => {
    const ms = isoTime(v);
    if (ms === undefined) return null;
    const d = new Date(ms);
    return d.getUTCFullYear() > 1970 ? d : null;
  };
  return moment(c.owned_since) ?? moment(c.created_at);
}

/** "Nov 5, 2026": the one date format of the Overview. */
export function dayText(d: Date): string {
  return d.toLocaleDateString(hubLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Seconds since `started` at `now`; null when the date is unreadable or in the future. */
export function secondsSince(started: string | null | undefined, now: number): number | null {
  const d = dateOf(started);
  if (!d) return null;
  const s = Math.floor((now - d.getTime()) / 1000);
  return s >= 0 ? s : null;
}
