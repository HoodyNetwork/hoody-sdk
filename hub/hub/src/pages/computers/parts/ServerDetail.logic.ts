// What the server detail shows, read from the API's own answers. No React, no I/O.
// GET /servers (the rentals list: real rentals plus the free-tier slices) carries the server snapshot with
// specs as { cpu: { cores }, ram: { capacity_gb }, disks: { config, total_gb, summary }, network, additional }; the computers page's
// computer snapshot spells them cpu_cores / ram_gb / disk_gb. Both are read, so a row of either shape fills the panel.
// The runtime read (GET /rentals/:id/runtime) is a server's whole-box reading or a slice's own.
import { savedServerName, serverFragment, commerceRules, listingRules, stringOrEmpty as str } from '@core';
import { serverFull } from '../logic';
import type { Server } from '../types';

type Raw = Record<string, unknown> | undefined;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export interface ServerFacts {
  displayName?: string;
  version?: string;
  /** The id the rentals routes take: a rental's, or a free slice's own server id. */
  rentalId: string;
  serverId: string;
  name: string;
  city: string;
  cc: string;
  datacenter: string;
  model: string;
  free: boolean;
  /** Free slices (and paid ones) share compute: no per-computer quota. */
  sharedCompute: boolean;
  status: string;
  cores: number | null;
  threads: number | null;
  cpuModel: string;
  ramGb: number | null;
  /** "DDR4 ECC"; '' when the row does not say. */
  ramType: string;
  ramMhz: number | null;
  diskGb: number | null;
  /** The disk groups (specs.disks.config), read the Market's way; the panel words them, never the API's summary sizes. */
  disks: ReturnType<typeof commerceRules.disksOf>;
  diskSummary: string;
  bandwidth: string;
  bandwidthMbps: number | null;
  trafficTb: number | null;
  trafficUnlimited: boolean;
  /** How many IPv4 addresses the server has (the API names no address itself). */
  ipv4Count: number | null;
  /** A free server's network limit in Mbit/s each way (the row's own network_limit_mbps, sent for the caller's free
   *  server only); null when the row sends none or sends no number. */
  netLimitMbps: number | null;
  rentalEnd: string | null;
  days: number | null;
  amount: string;
  /** Whether a computer here can be given /dev/kvm (full VMs); null: not known. */
  kvm: boolean | null;
  /** True: a slice of a shared host; false: a dedicated bare-metal server; null: the row does not say. */
  isVm: boolean | null;
  cap: { used: number; max: number } | null;
}

export function factsOf(row: unknown): ServerFacts | null {
  const x = obj(row);
  if (!x) return null;
  const v = obj(x.server);
  const sp = obj(v?.specs);
  const cpu = obj(sp?.cpu);
  const ram = obj(sp?.ram);
  const disks = obj(sp?.disks);
  const net = obj(sp?.network);
  const add = obj(sp?.additional);
  const cap = obj(v?.computer_capacity);
  const used = num(cap?.used);
  const max = num(cap?.max);
  const free = x.is_free_tier === true || v?.is_free === true;
  const end = str(x.rental_end);
  const serverId = str(v?.id) || str(x.server_id);
  if (!serverId || (x.server_id != null && x.server_id !== serverId)) return null;
  const displayName = savedServerName(v?.display_name, x.server_display_name);
  const version = v?.display_name_version;
  const editable = displayName && v?.id === serverId && x.server_id === serverId && /^[a-f0-9]{24}$/.test(serverId)
    && typeof version === 'string' && /^[a-f0-9]{24}$/.test(version)
    && (free ? x.id === undefined || x.id === serverId : typeof x.id === 'string' && /^[a-f0-9]{24}$/.test(x.id))
    && !(typeof x.is_free_tier === 'boolean' && typeof v.is_free === 'boolean' && v.is_free !== x.is_free_tier)
    && (x.status === undefined || x.status === 'active' || x.status === 'hold');
  return {
    rentalId: str(x.id) || serverId,
    serverId,
    name: str(v?.name),
    displayName,
    ...(editable ? { version } : {}),
    city: serverFragment(listingRules.cityHere(v?.city, v?.country)),
    cc: str(v?.country),
    datacenter: str(v?.datacenter),
    model: str(v?.model),
    free,
    sharedCompute: sp?.shared_compute === true || free,
    status: str(x.status),
    cores: num(cpu?.cores) ?? num(sp?.cpu_cores),
    threads: num(cpu?.threads),
    cpuModel: str(cpu?.model),
    ramGb: num(ram?.capacity_gb) ?? num(sp?.ram_gb),
    ramType: str(ram?.type),
    ramMhz: num(ram?.speed_mhz),
    diskGb: num(disks?.total_gb) ?? num(sp?.disk_gb),
    disks: commerceRules.disksOf(disks?.config),
    diskSummary: str(disks?.summary),
    bandwidth: str(net?.bandwidth_formatted),
    bandwidthMbps: num(net?.bandwidth_mbps),
    trafficTb: num(net?.traffic_tb),
    trafficUnlimited: net?.traffic_unlimited === true,
    ipv4Count: num(add?.ipv4_count),
    netLimitMbps: num(x.network_limit_mbps),
    // A free slice has no end: its rental_end is a far-future placeholder.
    rentalEnd: free || !end ? null : end,
    days: free ? null : num(x.remaining_days),
    amount: free ? '' : str(x.amount),
    kvm: typeof v?.kvm_supported === 'boolean' ? v.kvm_supported : null,
    isVm: typeof v?.is_vm === 'boolean' ? v.is_vm : null,
    cap: used !== null && max !== null ? { used, max } : null,
  };
}

/** What is known of the row that was opened: the server's id, and the list row's own (rental) id when the view has it. */
export interface Who {
  serverId: string;
  rentalId?: string;
}

/**
 * The row of the list that was opened. A server can have several rows (the list keeps rental history), and a rental id
 * and a server id are different things: with the rental id, exactly that row (and it must be on this server); without
 * it, the server's live row (active or on hold), else its latest listed one.
 */
export function pickFacts(raw: unknown, who: Who): ServerFacts | null {
  if (!who.serverId) return null;
  const rows = arr(obj(raw)?.data)
    .map((r) => ({ f: factsOf(r), status: str(obj(r)?.status) }))
    .filter((r): r is { f: ServerFacts; status: string } => r.f !== null && r.f.serverId === who.serverId);
  if (who.rentalId) return rows.find((r) => r.f.rentalId === who.rentalId)?.f ?? null;
  return (rows.find((r) => r.status === 'active' || r.status === 'hold') ?? rows[0])?.f ?? null;
}

/**
 * The answer of GET /servers/:id, read for a server the list does not hold. For a paid subserver it is the server alone
 * (its id as the row's id, no status, end, days or amount: its billing is its subscription's), so those facts stay
 * unknown and show nothing. Only an answer about this server counts.
 */
export function oneFacts(raw: unknown, serverId: string): ServerFacts | null {
  const f = factsOf(obj(raw)?.data);
  return f && serverId && f.serverId === serverId ? f : null;
}

/** A Servers row made from one server's own facts (useServerById), for a link to a server no list row holds: what the
 *  answer gives, nothing more. A rental's id only when the answer is a rental's (a paid subserver's row id is its own). */
export function factsServer(f: ServerFacts): Server {
  return {
    id: f.serverId,
    name: f.name,
    displayName: f.displayName ?? '',
    place: f.city,
    ...(f.cc ? { cc: f.cc } : {}),
    cpu: f.cores,
    ram: f.ramGb,
    disk: f.diskGb,
    free: f.free,
    days: f.days,
    status: f.status,
    cap: f.cap,
    kind: f.free ? 'free' : f.isVm === false ? 'metal' : f.isVm === true ? 'subserver' : null,
    ...(f.rentalId && f.rentalId !== f.serverId ? { rentalId: f.rentalId } : {}),
  };
}

export interface ServerRuntime {
  /** The rental the reading was asked for (a reading of another rental is never this one's). */
  rentalId: string;
  scope: 'server' | 'subserver';
  /** A whole server's seconds since it booted; null for a slice or when not read. */
  uptimeS: number | null;
  cpu: number | null;
  mem: number | null;
  disk: number | null;
  /** The figures are the last known ones, or could not be verified. */
  stale: boolean;
}

export function runtimeOf(raw: unknown, rentalId = ''): ServerRuntime | null {
  const d = obj(obj(raw)?.data);
  if (!d) return null;
  const scope = d.scope === 'subserver' ? 'subserver' : d.scope === 'server' ? 'server' : null;
  if (!scope) return null;
  const cpu = obj(d.cpu);
  const mem = obj(d.mem);
  const disk = obj(scope === 'server' ? d.storage : d.disk);
  return {
    rentalId,
    scope,
    uptimeS: scope === 'server' ? num(d.uptime_s) : null,
    cpu: num(scope === 'server' ? cpu?.busy_pct : cpu?.usage_pct),
    mem: num(mem?.pct),
    disk: num(disk?.pct),
    stale: d.stale === true || d.health === 'unverified',
  };
}

/** True when the server has no room left for another computer: the one rule of the page (serverFull), so the panel,
 *  the lists and the pickers agree (a server that takes none now, max 0, is full everywhere). */
export function capFull(f: Pick<ServerFacts, 'cap'>): boolean {
  return serverFull(f);
}

/** The AI tiers a plan names (the subscription's plan version, ai_tier); any other value names none. */
export type PlanAiTier = 'free' | 'plus' | 'pro';

/**
 * What the panel says about the server's size: a shared plan (a free server, or a slice of a shared host, as the API's
 * own is_free_tier and is_vm say, else the list row's kind) is sized by its plan's limits; a dedicated bare-metal
 * server, or one whose kind nothing says, by its own hardware. Never decided from a name.
 */
export function sizedByPlan(free: boolean, f: Pick<ServerFacts, 'isVm'> | null, kind: Server['kind']): boolean {
  if (free) return true;
  const vm = f && f.isVm !== null ? f.isVm : kind === 'subserver' || kind === 'free' ? true : kind === 'metal' ? false : null;
  return vm === true;
}

export interface PlanLimits {
  /** core's planFacts of the plan version (the facts Billing's plan cards and comparison read), Computers first, then
   *  core's order, as the plan cards list them. */
  facts: commerceRules.PlanFact[];
  /** The plan's AI tier, when it names one. */
  tier: PlanAiTier | null;
}

/**
 * The limits of a shared server's plan. Paid: the plan version its subscription holds (the subscription answer nests it,
 * retired or not, in the catalogue's shape), read by core's planFacts, the same list Billing's plan cards and plans
 * comparison read. Free: what the Free plan card says, the computers it holds (the server's own capacity) and the Free
 * AI tier, with the network limit the API sends for the free server. null when nothing is known (no subscription, or a plan with no fact).
 */
export function planLimits(input: { free: boolean; cap: { max: number } | null; plan: unknown; netLimitMbps?: number | null }): PlanLimits | null {
  if (input.free) {
    const max = input.cap?.max;
    const net = input.netLimitMbps;
    const facts: commerceRules.PlanFact[] = [];
    if (typeof max === 'number' && Number.isInteger(max) && max > 0) facts.push({ id: 'computers', value: max });
    if (typeof net === 'number' && Number.isFinite(net) && net > 0) facts.push({ id: 'net', value: net });
    return { facts, tier: 'free' };
  }
  const plan = obj(input.plan);
  if (!plan) return null;
  const all = commerceRules.planFacts(plan);
  const facts = [...all.filter((x) => x.id === 'computers'), ...all.filter((x) => x.id !== 'computers')];
  const t = plan.ai_tier;
  const tier: PlanAiTier | null = t === 'free' || t === 'plus' || t === 'pro' ? t : null;
  return facts.length || tier ? { facts, tier } : null;
}
