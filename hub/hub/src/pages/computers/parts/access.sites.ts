// "Also open to everyone": the websites and ports of a computer (or a project) that stay open beside a choice that closes
// the rest. Pure: no request, no credential.
//
// Contract, in plain words:
//   - A site is one port, or one range of ports, of the special programs `http` and `https`: the only programs whose
//     rules name ports. In a document it is what a group of every IPv4 address (EVERYONE_RANGE) may open.
//   - splitOpen(rules) takes those groups out of a document: `sites` is what they open, `rest` the document without them,
//     which access.logic.ts then reads as one of the choices. The groups' names decide nothing.
//   - A group of every address that does anything else (a program, "*", logs, a refusal, no rule at all, a port no rule can
//     name) makes the answer null: that document is not this form, and nothing of it is changed here.
//   - sitesGroups(rules, sites) writes them back. A group that opens a site still wanted keeps its name; a new port joins
//     the first such group that lists ports, and a range has a group of its own, since a rule holds a list or one range.
//   - Two lists are the same when they open the same ports of the same programs, however they are written.

import { type AccessRules, EVERYONE_RANGE, type RuleGrant as Grant } from '@core';

/** Every IPv4 address, as a group's range: such a group is everyone. */
export { EVERYONE_RANGE };
/** The name the Hub gives the group it adds for open websites. */
export const OPEN_GROUP = 'hub-open';
/** Group names the Hub never writes as a key: `__proto__` set on an object changes its prototype instead of adding
 *  an entry, so the group would vanish from the saved document, and the proxy skips a group with any of the three.
 *  The API still keeps an old group so named. */
export const RESERVED_NAMES: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);
/** The most entries the list takes. */
export const SITES_MAX = 50;
const PORT_MAX = 65_535;
/** The most ports one rule may name (the API's own limit). */
const RULE_PORTS_MAX = 16_384;

export type SiteProgram = 'http' | 'https';
/** One port that everyone can open; with `to`, every port from `port` to `to`. */
export interface Site {
  program: SiteProgram;
  port: number;
  to?: number;
}

export const portOk = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= PORT_MAX;
/** The site's identity in a list. */
export const siteKey = (s: Site): string => `${s.program}:${s.port}${s.to === undefined ? '' : `-${s.to}`}`;
/** The site's port or range as it is written in a rule. */
export const sitePorts = (s: Site): string => (s.to === undefined ? String(s.port) : `${s.port}-${s.to}`);

/** A port as typed: a whole number from 1 to 65535, or null. */
export function parsePort(text: string): number | null {
  const v = text.trim();
  return /^\d{1,5}$/.test(v) && portOk(Number(v)) ? Number(v) : null;
}

/** Whether a group holds every address. */
export const isEveryone = (g: AccessRules['groups'][number]): boolean => g.kind === 'ip' && g.range === EVERYONE_RANGE;

/** The ports of one http or https rule, or null when it is not a list of ports the Hub can read whole. */
function sitesOf(p: Grant): Site[] | null {
  if ((p.program !== 'http' && p.program !== 'https') || p.rule !== 'some' || p.spec === undefined) return null;
  const program: SiteProgram = p.program;
  const range = /^(\d+)-(\d+)$/.exec(p.spec);
  if (range) {
    const port = Number(range[1]);
    const to = Number(range[2]);
    return portOk(port) && portOk(to) && port < to && to - port < RULE_PORTS_MAX ? [{ program, port, to }] : null;
  }
  const ports = p.spec.split(', ').map(Number);
  return ports.every(portOk) ? ports.map((port) => ({ program, port })) : null;
}

/** The sites without the ones listed twice, in their order. */
export function uniqueSites(sites: readonly Site[]): Site[] {
  const seen = new Set<string>();
  return sites.filter((s) => !seen.has(siteKey(s)) && !!seen.add(siteKey(s)));
}

/** The document without its groups of every address, and what those open; null when one of them does anything but open
 *  ports. A document with no such group is its own `rest`. */
export function splitOpen(r: AccessRules): { rest: AccessRules; sites: Site[] } | null {
  const open = r.groups.filter(isEveryone);
  if (open.length === 0) return { rest: r, sites: [] };
  const names = new Set(open.map((g) => g.name));
  const sites: Site[] = [];
  for (const g of open) {
    const grants = r.grants.filter((x) => x.group === g.name);
    const programs = grants[0]?.programs ?? [];
    if (RESERVED_NAMES.has(g.name) || grants.length !== 1 || programs.length === 0) return null;
    for (const p of programs) {
      const some = sitesOf(p);
      if (!some) return null;
      sites.push(...some);
    }
  }
  return { rest: { ...r, groups: r.groups.filter((g) => !names.has(g.name)), grants: r.grants.filter((x) => !names.has(x.group)) }, sites: uniqueSites(sites) };
}

/** The ports a list opens, as joined ranges per program: equal exactly when two lists open the same. */
function cover(sites: readonly Site[]): string {
  return (['http', 'https'] as const).map((program) => {
    const parts = sites.filter((s) => s.program === program).map((s) => [s.port, s.to ?? s.port] as [number, number]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const joined: Array<[number, number]> = [];
    for (const [from, to] of parts) {
      const last = joined[joined.length - 1];
      if (last && from <= last[1] + 1) last[1] = Math.max(last[1], to);
      else joined.push([from, to]);
    }
    return `${program} ${joined.map((x) => x.join('-')).join(' ')}`;
  }).join(';');
}

/** The two lists open the same ports of the same programs. */
export const sameSites = (a: readonly Site[] | undefined, b: readonly Site[] | undefined): boolean => cover(a ?? []) === cover(b ?? []);

/** Whether a list already opens everything `s` names. */
export const coversSite = (sites: readonly Site[], s: Site): boolean => sameSites([...sites, s], sites);

/** A list of sites as a held change records it (their keys, sorted), and back; null for anything else. */
export const siteKeys = (sites: readonly Site[]): string[] => uniqueSites(sites).map(siteKey).sort();
export function sitesFromKeys(v: unknown): Site[] | null {
  if (!Array.isArray(v)) return null;
  const out: Site[] = [];
  for (const k of v) {
    const m = typeof k === 'string' ? /^(https?):(\d+)(?:-(\d+))?$/.exec(k) : null;
    if (!m) return null;
    out.push({ program: m[1] as SiteProgram, port: Number(m[2]), ...(m[3] === undefined ? {} : { to: Number(m[3]) }) });
  }
  return out;
}

const siteOk = (s: Site): boolean => portOk(s.port) && (s.to === undefined || (portOk(s.to) && s.port < s.to && s.to - s.port < RULE_PORTS_MAX));

/** The groups and rules that open `sites`, over rules `r`: groups that already open one of them keep their name and what
 *  is still wanted of them, the rest is added. `taken`: names other groups of the new document have. Null when a site is
 *  not one a rule can name, or the list is too long. */
export function sitesGroups(r: AccessRules, sites: readonly Site[], taken: readonly string[] = []): { groups: Record<string, unknown>; permissions: Record<string, unknown> } | null {
  const wanted = uniqueSites(sites);
  if (wanted.length > SITES_MAX || !wanted.every(siteOk)) return null;
  type Rule = { ports: number[] } | { range: string };
  const out: Array<{ name: string; rules: Partial<Record<SiteProgram, Rule>> }> = [];
  const placed = new Set<string>();
  // Only a document that reads as this form has groups to keep.
  const split = splitOpen(r);
  for (const g of split ? r.groups.filter((x) => isEveryone(x) && !taken.includes(x.name)) : []) {
    const rules: Partial<Record<SiteProgram, Rule>> = {};
    for (const p of r.grants.find((x) => x.group === g.name)?.programs ?? []) {
      const kept = (sitesOf(p) ?? []).filter((s) => wanted.some((w) => siteKey(w) === siteKey(s)));
      if (kept.length === 0) continue;
      kept.forEach((s) => placed.add(siteKey(s)));
      const first = kept[0]!;
      rules[first.program] = first.to === undefined ? { ports: kept.map((s) => s.port) } : { range: sitePorts(first) };
    }
    if (Object.keys(rules).length > 0) out.push({ name: g.name, rules });
  }
  const names = new Set([...taken, ...r.groups.map((g) => g.name)]);
  const add = () => {
    let name = OPEN_GROUP;
    for (let n = 2; names.has(name); n++) name = `${OPEN_GROUP}-${n}`;
    names.add(name);
    const one: (typeof out)[number] = { name, rules: {} };
    out.push(one);
    return one;
  };
  for (const s of wanted) {
    if (placed.has(siteKey(s))) continue;
    if (s.to !== undefined) {
      (out.find((g) => g.rules[s.program] === undefined) ?? add()).rules[s.program] = { range: sitePorts(s) };
      continue;
    }
    const home = out.find((g) => { const x = g.rules[s.program]; return x === undefined || 'ports' in x; }) ?? add();
    const x = home.rules[s.program];
    if (x && 'ports' in x) x.ports.push(s.port);
    else home.rules[s.program] = { ports: [s.port] };
  }
  const groups: Record<string, unknown> = {};
  const permissions: Record<string, unknown> = {};
  for (const g of out) {
    groups[g.name] = { type: 'ip', range: EVERYONE_RANGE };
    permissions[g.name] = Object.fromEntries(Object.entries(g.rules).map(([program, x]) => [program, 'range' in x ? x.range : x.ports]));
  }
  return { groups, permissions };
}

// ---- what "Add a website or port" offers, and how an entry names itself ----

/** A program that listens on this computer, an alias and a free address, narrowed to what an entry shows. */
export interface SiteSources {
  listeners: ReadonlyArray<{ port: number; program: string | null; kind: string; kit?: unknown }>;
  aliases: ReadonlyArray<{ name: string; url: string; port: number; program: SiteProgram }>;
  addresses: ReadonlyArray<{ host: string; url: string; port: number; program: SiteProgram }>;
}

/** One website as the page names it. */
export interface SiteInfo {
  site: Site;
  /** The free address's first word, else the alias, else the program; null when nothing is known. */
  name: string | null;
  program: string | null;
  /** The address people know it by: the free address, else the alias; null: only its own port address. */
  url: string | null;
}

/** What is known of one site: named by the free address that points to it, else its alias, else the program. */
export function siteInfo(site: Site, from: SiteSources): SiteInfo {
  if (site.to !== undefined) return { site, name: null, program: null, url: null };
  const at = (x: { port: number; program: SiteProgram }) => x.port === site.port && x.program === site.program;
  const address = from.addresses.find(at);
  const alias = from.aliases.find(at);
  const program = from.listeners.find((l) => l.port === site.port && !l.kit)?.program ?? null;
  return { site, name: address ? (address.host.split('.')[0] ?? address.host) : (alias?.name ?? program), program, url: address?.url ?? alias?.url ?? null };
}

/** What runs here: the computer's own web programs, and every port an alias or a free address points to, each once, named
 *  ones first. */
export function siteOffers(from: SiteSources): SiteInfo[] {
  const all: Site[] = [
    ...from.addresses.map(({ program, port }) => ({ program, port })),
    ...from.aliases.map(({ program, port }) => ({ program, port })),
    ...from.listeners.filter((l) => l.kind === 'web' && !l.kit && !from.addresses.some((a) => a.port === l.port) && !from.aliases.some((a) => a.port === l.port)).map((l) => ({ program: 'http' as const, port: l.port })),
  ];
  return uniqueSites(all).filter(siteOk).map((s) => siteInfo(s, from));
}
