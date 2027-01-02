// Presentation only. No routing host, rental id, subscription id or revision belongs in a label.
import { formatMemory, keepUnits } from '../kit/format';
import { makeT, shownInOrder } from '../kit/strings';
import { cityHere } from '../kit/placeNames';
import { routingNode } from './hosts';
import words from './listing-facts.strings.en.json';

const t = makeT(words);
type Kind = 'paid' | 'free' | 'dedicated' | 'server';
export interface ServerPresentation {
  id?: string | undefined;
  display?: string | undefined;
  kind?: Kind | undefined;
  plan?: string | undefined;
  city?: string | undefined;
  cpu?: number | null | undefined;
  ram?: number | null | undefined;
}
export interface ServerDisplay {
  label: string;
  named: boolean;
  includesCity: boolean;
  includesSize: boolean;
  includesPlan: boolean;
  collision?: { base: string; suffix: string };
}

// Match the API's comparison key. Only a whole free host or old #id placeholder is a machine label.
const machine = /paid-[a-f0-9]+|[a-f0-9]{24}|^free-[a-z]+-[a-z]+-[a-f0-9]{3}-[a-z]{2}-[0-9]{3}$|^#[a-f0-9]+$/;
const unsafe = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u00ad\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]/u;
const machineLabel = (value: string) => machine.test(value.normalize('NFKC').toLowerCase());

export function serverFragment(value: unknown): string {
  if (typeof value !== 'string' || unsafe.test(value) || machineLabel(value.trim())) return '';
  return /[\p{L}\p{Nd}]/u.test(value) ? value.trim() : '';
}

// The API owns spelling and character policy. Keep its saved text intact, including script
// joiners and variation selectors, but never pick a side when two wire fields disagree.
export function savedServerName(value: unknown, flat?: unknown): string {
  if (value !== undefined && flat !== undefined && value !== flat) return '';
  const x = value ?? flat;
  return typeof x === 'string' && x.trim() && [...x].length <= 48 && !unsafe.test(x) && !machineLabel(x.trim()) ? x : '';
}

const positive = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null;
const obj = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
const idOf = (v: unknown) => typeof v === 'string' && v ? v : undefined;

export function subscriptionPresentation(row: unknown): ServerPresentation {
  const s = obj(row), plan = obj(s.plan), limits = obj(plan.resources), at = obj(s.region);
  const id = idOf(s.server_id);
  return { id, display: id ? savedServerName(s.server_display_name) : '', kind: 'paid', plan: serverFragment(plan.title),
    city: serverFragment(cityHere(at.city, at.country)), cpu: positive(limits.cpu_cores), ram: positive(limits.ram_gb) };
}

export function computerPresentation(row: unknown): ServerPresentation {
  const c = obj(row), s = obj(c.server), specs = obj(s.specs);
  const id = idOf(c.server_id) ?? idOf(s.id);
  const conflict = !!s.id && s.id !== id;
  const kind = s.is_free === true ? 'free' : s.paid_subserver === true ? 'paid'
    : s.paid_subserver === false && s.is_free === false ? 'dedicated' : 'server';
  return { id, kind, display: conflict ? '' : savedServerName(s.display_name, c.server_display_name),
    city: serverFragment(cityHere(s.city ?? c.city, s.country ?? c.country)), cpu: positive(specs.cpu_cores), ram: positive(specs.ram_gb) };
}

/** A server's processor in words: "4 vCPU" of a shared one, "6 dedicated cores" of a whole machine. */
export const serverCores = (kind: Kind, count: number): string => keepUnits(t(kind === 'dedicated' ? 'server.dedicatedCores' : kind === 'server' ? 'server.cores' : 'server.vcpu', { count }));

export function serverDisplay(f: ServerPresentation): ServerDisplay {
  const display = savedServerName(f.display);
  if (display) return { label: display, named: true, includesCity: false, includesSize: false, includesPlan: false };
  const kind = f.kind ?? 'server';
  const plan = serverFragment(f.plan), city = serverFragment(f.city);
  const cpu = positive(f.cpu), ram = positive(f.ram);
  const count = cpu ? serverCores(kind, cpu) : '';
  return { label: shownInOrder([plan || t(`server.${kind}`), city, count, ram ? formatMemory(ram) : ''].filter(Boolean).join(' · ')),
    named: false, includesCity: !!city, includesSize: !!(cpu || ram), includesPlan: !!plan };
}

/** Only distinct placements count. Never use the id of a subscription as a stand-in for an unplaced server. */
export function serverDisplays(rows: readonly ServerPresentation[]): ServerDisplay[] {
  const labels = rows.map(serverDisplay);
  const groups = new Map<string, Set<string>>();
  rows.forEach(({ id }, i) => {
    if (!id || !/^[a-f0-9]{24}$/i.test(id)) return;
    const key = labels[i]!.label;
    if (!groups.has(key)) groups.set(key, new Set());
    groups.get(key)!.add(id);
  });
  return labels.map((d, i) => {
    const id = rows[i]!.id, ids = groups.get(d.label);
    if (d.named || !id || !ids?.has(id) || ids.size < 2) return d;
    let n = 4;
    while (n < id.length - 1 && [...ids].some((x) => x !== id && x.endsWith(id.slice(-n)))) n++;
    const tail = [...ids].some((x) => x !== id && x.endsWith(id.slice(-n))) ? id.slice(0, 1) + '…' + id.slice(-4) : '…' + id.slice(-n);
    return { ...d, collision: { base: d.label, suffix: tail }, label: d.label + ' · ' + tail };
  });
}

function placedLabel(facts: ServerPresentation, d: ServerDisplay) {
  return d.named && facts.city ? [facts.city, d.label].join(' · ') : d.label;
}

export function computerPlace(row: unknown): string {
  const facts = computerPresentation(row);
  return placedLabel(facts, serverDisplay(facts));
}

export function computerPlaces(rows: readonly unknown[]): string[] {
  const facts = rows.map(computerPresentation);
  return serverDisplays(facts).map((d, i) => placedLabel(facts[i]!, d));
}

/** A computer's server as facts: how it is called for people, its exact name (`host`, the one in the computer's addresses,
 *  which support asks for) and its city while the name does not say it already. The exact name is a fact of its own, never
 *  part of a label. `saved`: the name is the one saved for the server, not a label made of its facts. */
export interface ServerPlace {
  readonly name: string;
  readonly saved?: true;
  readonly host?: string;
  readonly city?: string;
  /** Its id, to find it in another list (the usage of its Hoody AI). Never shown. */
  readonly id?: string;
}

/** The exact name of a row's server: a host name, and none that carries a whole id (an older API's paid server). */
const exact = (row: unknown): string => {
  const node = routingNode(obj(row));
  return /^[a-z0-9][a-z0-9.-]{0,252}$/i.test(node) && !/[a-f0-9]{24}/i.test(node) ? node : '';
};

/** The server of each listed computer, named as computerPlaces names it. Where the row tells nothing else that sets its
 *  server apart (no saved name, no city, no size), the exact name is the name: "Server" alone is no answer to "which one".
 *  Null where there is no exact name either. */
export function computerServers(rows: readonly unknown[]): (ServerPlace | null)[] {
  const facts = rows.map(computerPresentation);
  return serverDisplays(facts).map((d, i) => {
    const host = exact(rows[i]);
    const id = facts[i]!.id ? { id: facts[i]!.id! } : {};
    if (!d.named && !d.includesCity && !d.includesSize) return host ? { name: host, ...id } : null;
    const city = d.includesCity ? '' : facts[i]!.city;
    return { name: d.label, ...id,...(d.named ? { saved: true as const } : {}), ...(host ? { host } : {}), ...(city ? { city } : {}) };
  });
}

/** GET /servers, /rentals and usage snapshots. Only a real rental establishes dedicated hardware by itself. */
export function rentalPresentation(row: unknown): ServerPresentation {
  const r = obj(row), s = obj(r.server), spec = obj(s.specs);
  const id = idOf(r.server_id) ?? idOf(s.id);
  const free = r.is_free_tier === true || s.is_free === true;
  const kind = free ? 'free' : s.is_vm === true ? 'paid'
    : s.is_vm === false || (r.id && r.id !== id) ? 'dedicated' : 'server';
  return { id, kind, display: s.id && s.id !== id ? '' : savedServerName(s.display_name),
    city: serverFragment(cityHere(s.city, s.country)), cpu: positive(obj(spec.cpu).cores ?? spec.cpu_cores),
    ram: positive(obj(spec.ram).capacity_gb ?? spec.ram_gb) };
}
