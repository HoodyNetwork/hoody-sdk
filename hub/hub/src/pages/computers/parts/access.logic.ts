// Who can open a computer's programs: its own access rules document (GET /computers/:id/proxy/permissions),
// read into a shape with no secret in it, and which of the drawer's choices it is.
//
// Contract, in plain words:
//   - The document itself is read by core (core/access-doc.ts rulesFrom): no credential of it reaches this page. Group
//     names are the author's text: the drawer shows them masked like any id (a name may be a 24-hex id).
//   - modeOf(rules, projectRules): 'anyone' only for the plain open document (no groups, no grants, default
//     allow, proxy on, no hooks); 'private' only for the shut one (the same, default deny: nobody gets in by
//     address); 'myIp' for one group of one IPv4 /32, allowed everything and logs, default deny, whatever its name (except
//     the name the Hub gives an address of "Only these IPs"); 'ips' ("Only these IPs") for a document whose every
//     group is one IPv4 range, each allowed everything and logs, default deny, whatever the groups are named (a
//     list made elsewhere is read, and its names are kept: ipsOf); 'people' only for a document of the drawer's own
//     person and key-link groups (access.picked.ts peopleOf, finished or cut short); anything else, or any rule on the computer's
//     project (or not knowing), is 'advanced': shown, and only ever replaced as a whole when the person asks for that
//     (replaceBody), so nothing set elsewhere is lost unseen.
//   - Beside each choice that closes, a group of every address may open some http and https ports: "Also open to everyone"
//     (access.sites.ts). It is read by what it does, never by its name, and is part of the choice (`sites`).
//   - The proxy merges the project's document under the computer's (the computer's wins, groups add up), so a
//     project rule can let more people in than the computer's choice says: the drawer only offers its choices
//     when the project has none.

import { type AccessRules, ALLOWLIST_MAX, ipv4Problem, type IpProblemCode, maskAddress, parseAllowlist, recordOrNull as rec, type RuleGrant as Grant, rulesFrom, spanOf, type Span } from '@core';
import { shownText } from '@kit';
import type { ProjectRules } from './access.own';
import { type Entry, peopleOf } from './access.picked';
import { EVERYONE_RANGE, isEveryone, RESERVED_NAMES, sameSites, type Site, siteKeys, sitePorts, sitesFromKeys, sitesGroups, splitOpen } from './access.sites';

export { rulesFrom, type AccessRules, type RuleGrant as Grant } from '@core';
export { ON_WAY_LATE_MS, onWayAfter, ownRulesFrom, projectRulesOf, stillOnWay, type OnWay, type ProjectRules } from './access.own';

export const MY_IP_GROUP = 'hub-my-ip';
/** The name the Hub gives a group it adds for "Only these IPs": the prefix, then the range with "-" for "." and "/". */
export const IP_GROUP_PREFIX = 'hub-ip-';
/** The most addresses "Only these IPs" takes (the API's own limit is 256 groups in a document). */
export const IPS_MAX = ALLOWLIST_MAX;

/** One address of "Only these IPs": its group as stored, and its range (canonical IPv4 CIDR, never /0). */
export interface IpEntry {
  group: string;
  range: string;
}

export type AdvancedWhy = 'proxyOff' | 'hooks' | 'rules' | 'project' | 'projectUnknown';
/** `sites`: the websites open to everyone beside the choice, only when there are some. `group`: the address's group when it
 *  has another name than the Hub's own. */
export type AccessMode = { kind: 'anyone' } | { kind: 'private'; sites?: Site[] } | { kind: 'myIp'; ip: string; group?: string; sites?: Site[] } | { kind: 'ips'; entries: IpEntry[]; sites?: Site[] } | { kind: 'people'; entries: Entry[]; unfinished: boolean; open: boolean; myIp: boolean; listLeft?: true; sites?: Site[] } | { kind: 'advanced'; why: AdvancedWhy[] };

const V4_32 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}\/32$/;

/** What a group's own rules open: every program, some of them, or none. */
export function openedBy(r: AccessRules, group: string): 'all' | 'some' | 'none' {
  const ps = r.grants.find((g) => g.group === group)?.programs ?? [];
  if (ps.some((p) => p.program === '*' && p.rule === 'all') && ps.every((p) => p.rule === 'all')) return 'all';
  return ps.some((p) => p.rule !== 'none') ? 'some' : 'none';
}
/** What the groups of every address open, all of them together: what everybody gets by these rules, whatever the default. */
export function everybodyOpens(r: AccessRules): 'all' | 'some' | 'none' {
  const all = r.groups.filter((g) => g.range === EVERYONE_RANGE).map((g) => openedBy(r, g.name));
  return all.includes('all') ? 'all' : all.includes('some') ? 'some' : 'none';
}

/** The rules as the proxy counts them: http and https open named ports only, so a bare "all" there has no say (the group's
 *  rule for every program decides, else the default). */
export function counted(r: AccessRules): AccessRules {
  const idle = (p: Grant) => (p.program === 'http' || p.program === 'https') && p.rule === 'all';
  if (!r.grants.some((g) => g.programs.some(idle))) return r;
  return { ...r, grants: r.grants.map((g) => ({ ...g, programs: g.programs.filter((p) => !idle(p)) })) };
}

/** What one visitor gets of one program: all of it, a part (`some`: the rules that say which), nothing, a question for the
 *  password of another group, or not said by these rules. */
export type Verdict = { is: 'all' | 'none' | 'asks' | 'unsaid' } | { is: 'some'; some: Grant[] };
/** Stands for every program no rule names. */
export const OTHER = '*';

type Group = AccessRules['groups'][number];
/** The ranges a group lets in: its own, or those among its sign-ins. */
const spansOf = (g: Group): Span[] => (g.kind === 'ip' ? [g.range] : g.ranges ?? []).flatMap((r) => { const s = spanOf(r); return s ? [s] : []; });
const holds = (outer: Span, inner: Span): boolean => outer[0] <= inner[0] && outer[1] >= inner[1];
/** A group of an address range the proxy can't read: nobody is in it, and its rules count for nobody. */
export const matchesNobody = (g: Group): boolean => g.kind === 'ip' && !g.rangeHidden && g.range !== EVERYONE_RANGE && spanOf(g.range) === null;
/** The ranges that together hold every address, where no single one does ("0.0.0.0/1" with "128.0.0.0/1"): everybody comes
 *  from one of them. Null: some address is in none. */
export function everybodyIn(rules: AccessRules): Span[] | null {
  const all = rules.groups.filter((g) => g.range !== EVERYONE_RANGE).flatMap(spansOf);
  const outer = all.filter((x) => !all.some((y) => y !== x && holds(y, x) && !holds(x, y))).sort((a, b) => a[0] - b[0]);
  let next = 0;
  for (const x of outer) { if (x[0] > next) return null; next = Math.max(next, x[1] + 1); }
  return next === 2 ** 32 ? outer : null;
}
const MOST_OPEN = ['all', 'some', 'asks', 'unsaid', 'none'] as const;

/** What the rules let `who` open, decided in the order the proxy decides: everybody is in a group of every address, whatever
 *  else they are in, an address is in every range that holds it, and any one group that opens a program is enough. Else a rule
 *  of theirs that names it refuses it; else a password group's rule for it asks for that password; else the default holds. A
 *  group's rule for a program goes before its rule for every program, which never opens the visit logs. `who`: the group they
 *  are in; null: anybody at all. Somebody with a Hoody account is in every group that takes any account. `rules`: one whole
 *  document (`counted`), the project's included. Where they may come from several ranges, it is what the most open of them
 *  gives, never less. */
export function letsIn(rules: AccessRules, who: string | null, program: string): Verdict {
  const mine = rules.groups.find((g) => g.name === who);
  // By address alone; nobody is in a range that can't be read, so what holds there is what holds for anybody.
  const byRange = !!mine && !mine.rangeHidden && (mine.kind === 'ip' || !!mine.rangeOnly);
  const from = byRange && mine.range !== EVERYONE_RANGE ? spansOf(mine) : [];
  const name = byRange ? null : who;
  const places = from.length ? from : name === null ? everybodyIn(rules) ?? [null] : [null];
  return places.map((at) => letsFrom(rules, name, at, program)).sort((a, b) => MOST_OPEN.indexOf(a.is) - MOST_OPEN.indexOf(b.is))[0]!;
}

const onlyAccounts = (g: Group): boolean => (g.ways ?? [g.kind]).join() === 'identity';
/** A group of Hoody accounts that is neither for any account nor for named ones, where that is told: for administrators only. */
export const otherAccounts = (g: Group): boolean => onlyAccounts(g) && !g.anyAccount && !g.accounts && !g.untold;

/** `name`: the group whose sign-in they have; `from`: the range they come from. */
function letsFrom(rules: AccessRules, name: string | null, from: Span | null, program: string): Verdict {
  const own = (group: string, p: string) => rules.grants.find((g) => g.group === group)?.programs.find((x) => x.program === p);
  const isLogs = program === 'logs';
  // Of several sign-ins the row speaks of each: only where all are accounts does everybody in it have one.
  const account = rules.groups.find((g) => g.name === name && onlyAccounts(g));
  // One of a group for administrators only is an administrator; anybody else counts as an ordinary account.
  const isIn = (g: Group) => g.name === name || g.range === EVERYONE_RANGE || (!!account && !!(otherAccounts(account) ? g.anyAdmin : g.anyAccount)) || (from !== null && spansOf(g).some((s) => holds(s, from)));
  const hasPassword = (g: Group) => g.kind === 'password' || (g.kind === 'mixed' && !g.noPassword);
  const some: Grant[] = [];
  let refused = false;
  let asks = false;
  for (const g of rules.groups) {
    const p = own(g.name, program) ?? (isLogs ? undefined : own(g.name, OTHER));
    // A program named without a value: the group has no say on it, its rule for every program neither.
    if (!p || p.unset) continue;
    if (!isIn(g)) { if (hasPassword(g) && (p.rule !== 'none' || p.empty)) asks = true; } else if (p.rule === 'all') return { is: 'all' };
    // A part of the logs is no rule the proxy knows.
    else if (p.rule === 'none' || isLogs) refused = true;
    else some.push({ ...p, program });
  }
  if (some.length) return { is: 'some', some };
  if (refused) return { is: 'none' };
  if (asks) return { is: 'asks' };
  if (rules.allowByDefault === null) return { is: 'unsaid' };
  if (!rules.allowByDefault) return { is: 'none' };
  if (isLogs) {
    // An open default gives no logs where the rule for every program refuses, or asks for a password.
    const stars = rules.groups.filter((g) => !own(g.name, 'logs') && own(g.name, OTHER) && !own(g.name, OTHER)?.unset);
    const refuses = (g: Group) => { const p = own(g.name, OTHER); return p?.rule === 'none' && !p.empty; };
    if (stars.some((g) => isIn(g) && !refuses(g))) return { is: 'all' };
    if (stars.some(isIn)) return { is: 'none' };
    if (stars.some((g) => hasPassword(g) && !refuses(g))) return { is: 'asks' };
  }
  return { is: 'all' };
}

/** All `who` gets: by program that a rule names, the visit logs, and every program no rule names. */
export function allFor(rules: AccessRules, who: string | null): { other: Verdict; logs: Verdict; named: Array<{ program: string; v: Verdict }> } {
  const there = new Set(rules.groups.map((g) => g.name));
  const names = new Set(rules.grants.filter((g) => there.has(g.group)).flatMap((g) => g.programs.map((p) => p.program)));
  names.delete(OTHER);
  names.delete('logs');
  return { other: letsIn(rules, who, OTHER), logs: letsIn(rules, who, 'logs'), named: [...names].map((program) => ({ program, v: letsIn(rules, who, program) })) };
}
const opensSome = (v: Verdict) => v.is === 'all' || v.is === 'some';
/** Whether they get anything at all. */
export const getsIn = (a: ReturnType<typeof allFor>): boolean => opensSome(a.other) || opensSome(a.logs) || a.named.some((x) => opensSome(x.v));

/** The untouched open document: no group, no grant, default allow, proxy on, no hooks. */
export function plainOpen(r: AccessRules): boolean {
  return r.groups.length === 0 && r.grants.length === 0 && r.allowByDefault === true && !r.proxyOff && r.hooks === 0;
}


/** The default that applies: the document's own, or, when it inherits, the project's when the project has no rules
 *  (allow). Null when it depends on project rules, and when it is missing (never guessed). */
function defaultOf(r: AccessRules, project: ProjectRules): boolean | null {
  return r.allowByDefault ?? (r.inherits && project === 'no' ? true : null);
}

// ---- "Only these IPs": the ranges, and the document that holds them ----

/** A range an access rule can take from the Hub: canonical IPv4 CIDR with a prefix from 1 to 32 and zero host bits.
 *  Never looser than the API (its own check also takes leading zeros and host bits; the edge refuses leading zeros).
 *  /0 is every address, which is no list. */
export function rangeOk(range: unknown): range is string {
  return typeof range === 'string' && range.includes('/') && !range.endsWith('/0') && ipv4Problem(range) === null;
}

/** A range as shown and typed: one address without its "/32". */
export const shownRange = (range: string): string => (range.endsWith('/32') ? range.slice(0, -3) : range);

/** The group name the Hub gives a new range. */
export const ipGroupName = (range: string): string => IP_GROUP_PREFIX + range.replace(/[./]/g, '-');

export interface ParsedIps {
  /** The valid ranges, each once, in typed order (one address is its /32). */
  ranges: string[];
  /** Every refused entry as typed, with why: the kit list's reasons, or 'all' for a /0. */
  errors: Array<{ entry: string; code: IpProblemCode | 'all' }>;
  tooMany: boolean;
}

/** The typed list of "Only these IPs" (spaces, commas or new lines between entries). An entry is refused, never
 *  repaired; nothing is dropped behind the person's back. */
export function parseIps(text: string): ParsedIps {
  const p = parseAllowlist(text, IPS_MAX);
  const ranges: string[] = [];
  const errors: ParsedIps['errors'] = [...p.errors];
  for (const e of p.entries) {
    const range = e.includes('/') ? e : `${e}/32`;
    if (range.endsWith('/0')) errors.push({ entry: e, code: 'all' });
    else if (!ranges.includes(range)) ranges.push(range);
  }
  return { ranges, errors, tooMany: ranges.length > IPS_MAX };
}

/** The list as the field shows it: one entry per line. */
export const ipsText = (ranges: readonly string[]): string => ranges.map(shownRange).join('\n');

/** The same set of ranges, in any order. */
export function sameRanges(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && new Set(a).size === a.length && a.every((x) => b.includes(x));
}

const num = (ip: string): number => ip.split('.').reduce((n, o) => n * 256 + Number(o), 0);
/** Whether one IPv4 address is inside any of the ranges (to say whether the person's own address stays in). */
export function coversIp(ranges: readonly string[], ip: string): boolean {
  if (!V4.test(ip)) return false;
  return ranges.some((r) => {
    if (!rangeOk(r)) return false;
    const [net, bits] = r.split('/') as [string, string];
    const size = 2 ** (32 - Number(bits));
    return Math.floor(num(ip) / size) === Math.floor(num(net) / size);
  });
}

/** A group may open everything: every program and logs. A program named beside "*" and allowed whole says nothing new; one
 *  refused, or allowed in part, makes it less than everything. */
function opensAll(programs: readonly Grant[]): boolean {
  return programs.every((x) => x.rule === 'all') && programs.some((x) => x.program === '*') && programs.some((x) => x.program === 'logs');
}

/** The entries when the document is "Only these IPs": one group or more (at most IPS_MAX), every one a single IPv4
 *  range the Hub can take (rangeOk), no range twice, each allowed everything and logs (opensAll), no rule for a missing
 *  group, everyone else kept out. The groups' names are whatever their author gave them, except a reserved name
 *  (RESERVED_NAMES): that document stays Advanced. Null for any other
 *  document. (The proxy switch and hooks are judged by the caller, as for every choice.) */
export function ipsOf(r: AccessRules): IpEntry[] | null {
  if (r.allowByDefault !== false || r.groups.length === 0 || r.groups.length > IPS_MAX || r.grants.length !== r.groups.length) return null;
  const entries: IpEntry[] = [];
  for (const g of r.groups) {
    if (g.kind !== 'ip' || RESERVED_NAMES.has(g.name) || !rangeOk(g.range) || entries.some((e) => e.group === g.name || e.range === g.range)) return null;
    const grant = r.grants.filter((x) => x.group === g.name);
    if (grant.length !== 1 || !opensAll(grant[0]?.programs ?? [])) return null;
    entries.push({ group: g.name, range: g.range });
  }
  return entries;
}

/** The groups and permissions of "Only these IPs" for `ranges`, over rules `r`. A range `r` already holds keeps its
 *  group's name, whatever it is: a computer's own rules name a project's group to narrow it, and a renamed group would
 *  lose that. The one exception is the "Only my IP" group, which is that choice's own. A new range gets ipGroupName,
 *  or that name with a number when a group `r` holds (kept or going) already has it, so no name ever moves from one
 *  range to another. Null when a range is not one the Hub takes, or the list is empty, too long or names a range twice. */
export function ipsGroups(r: AccessRules, ranges: readonly string[]): { groups: Record<string, unknown>; permissions: Record<string, unknown> } | null {
  if (ranges.length === 0 || ranges.length > IPS_MAX || new Set(ranges).size !== ranges.length || !ranges.every(rangeOk)) return null;
  const keptName = (range: string) => r.groups.find((g) => g.kind === 'ip' && g.range === range && g.name !== MY_IP_GROUP && !RESERVED_NAMES.has(g.name))?.name;
  const taken = new Set(r.groups.map((g) => g.name));
  const groups: Record<string, unknown> = {};
  const permissions: Record<string, unknown> = {};
  for (const range of ranges) {
    let name = keptName(range);
    if (name === undefined) {
      const own = ipGroupName(range);
      name = own;
      for (let n = 2; taken.has(name); n++) name = `${own}-${n}`;
      taken.add(name);
    }
    groups[name] = { type: 'ip', range };
    // '*' never covers logs at the edge, so each rule names logs too (as Only my IP's own).
    permissions[name] = { '*': true, logs: true };
  }
  return { groups, permissions };
}

/** Which choice the document is; 'advanced' for anything the drawer did not write. */
export function modeOf(rules: AccessRules, project: ProjectRules): AccessMode {
  const r: AccessRules = { ...rules, allowByDefault: defaultOf(rules, project) };
  const why: AdvancedWhy[] = [];
  if (project === 'yes') why.push('project');
  if (project === 'unknown') why.push('projectUnknown');
  if (r.proxyOff) why.push('proxyOff');
  if (r.hooks > 0) why.push('hooks');
  // The websites open to everyone come off first; what is left is one of the choices, or this page's choices can't hold it.
  const split = splitOpen(r);
  const x = split?.rest ?? r;
  const open = x.groups.length === 0 && x.grants.length === 0 && r.allowByDefault === true && split?.sites.length === 0;
  const shut = x.groups.length === 0 && x.grants.length === 0 && r.allowByDefault === false;
  const g = x.groups[0];
  const p = x.grants[0];
  // One address alone is "Only my IP" whatever its group is called, except under the name the Hub gives an address of
  // "Only these IPs": there the person typed it as a list.
  const mine = x.groups.length === 1 && x.grants.length === 1 && g?.kind === 'ip' && typeof g.range === 'string'
    && V4_32.test(g.range) && p?.group === g.name && r.allowByDefault === false && !RESERVED_NAMES.has(g.name)
    && g.name !== ipGroupName(g.range) && opensAll(p.programs);
  const people = split ? peopleOf(r) : null;
  const ips = mine ? null : ipsOf(x);
  if (!split || (!open && !shut && !mine && !ips && !people)) why.push('rules');
  if (why.length) return { kind: 'advanced', why };
  const sites = split?.sites.length ? { sites: split.sites } : {};
  if (people) return { kind: 'people', ...people, ...sites };
  if (mine && g?.range) return { kind: 'myIp', ip: g.range.slice(0, -3), ...(g.name === MY_IP_GROUP ? {} : { group: g.name }), ...sites };
  if (ips) return { kind: 'ips', entries: ips, ...sites };
  return shut ? { kind: 'private', ...sites } : { kind: 'anyone' };
}

/** Whether these rules are only what the choices of this page make: private, one address, a list of addresses, people and
 *  keys with their programs, anyone, each also with websites open to everybody. Only then does the page say who is kept out
 *  and what somebody can't open. In any other rules groups can overlap in ways it doesn't work out: it shows them as they
 *  stand. `rules`: all that decide, a project's included; what a project doesn't tell is never plain. */
export function isPlain(rules: AccessRules): boolean {
  return modeOf({ ...rules, hooks: 0 }, 'no').kind !== 'advanced' && everybodyIn(rules) === null
    && !rules.groups.some((g) => g.rangeHidden || g.theirs === 'unnamed' || matchesNobody(g));
}

/** Whether one login could stand in two groups that open different things. The API never tells a password or a key, so the
 *  page can't see it: whoever has such a login may open more than each group's row says. */
export function mayStandTwice(rules: AccessRules): boolean {
  const opens = rules.groups.filter((g) => g.kind !== 'ip' && !isEveryone(g)).map((g) => JSON.stringify(
    rules.grants.filter((x) => x.group === g.name).flatMap((x) => x.programs).map((p) => [p.program, p.rule, p.spec ?? '']).sort((a, b) => (`${a}` < `${b}` ? -1 : 1))));
  return new Set(opens).size > 1;
}

/** The ranges a mode lets in when it is one of the two address choices; none otherwise. */
export const rangesIn = (m: AccessMode | null): string[] => (m?.kind === 'ips' ? m.entries.map((e) => e.range) : m?.kind === 'myIp' ? [`${m.ip}/32`] : []);
/** The websites a choice leaves open to everyone. */
export const sitesIn = (m: AccessMode): Site[] => ('sites' in m && m.sites ? m.sites : []);

// ---- the plain summary the drawer shows (no AI), and the snapshot an Agent conversation is started with ----

/** One summary sentence: a strings key (AccessDrawer.strings.en.json `sum.*`) and its values. */
export interface SumLine {
  key: 'sum.ownLead' | 'sum.rules' | 'sum.rulesFor' |'sum.anyone' | 'sum.anyoneGroups' | 'sum.only' | 'sum.onlyIps' | 'sum.nobody' | 'sum.sites' | 'sum.restIps' | 'sum.restGroups' | 'sum.restNobody' | 'sum.mixed' | 'sum.noDefault' | 'sum.off' | 'sum.offProject' | 'sum.projectToo' | 'sum.projectUnknown' | 'sum.hooks';
  vars?: Record<string, string | number>;
}

/** The sentences that say of somebody that they are kept out. */
const SAYS_SHUT: ReadonlySet<SumLine['key']> = new Set(['sum.only', 'sum.onlyIps', 'sum.nobody', 'sum.restIps', 'sum.restGroups', 'sum.restNobody']);

/** Who can open the programs, in a few fixed sentences read straight from the document (the rules win over any
 *  Agent answer). Group names are masked like any id.
 *  Only when the project has no rules is that who gets in. Otherwise the sentences say what the computer's own
 *  rules say, then that the project's apply too: they can let more people in, ask for a password or switch the
 *  addresses off, and the Hub cannot tell from an answer whether the computer has a document of its own (a
 *  deleted one still answers with a version; one from before versions answers 0), so it never says who gets in. */
/** `subject` 'project': a project's own document: no own-rules lead, no project lines and no hooks line (the edge
 *  never runs a project's hooks; the project tab says so itself). */
export function summaryOf(r: AccessRules, project: ProjectRules, subject: 'computer' | 'project' = 'computer'): SumLine[] {
  const out: SumLine[] = [];
  const computer = subject === 'computer';
  if (computer && project !== 'no') out.push({ key: 'sum.ownLead' });
  if (r.proxyOff) out.push({ key: computer ? 'sum.off' : 'sum.offProject' });
  else if ((computer ? defaultOf(r, project) : r.allowByDefault) === true) {
    // Rules for every program can leave nothing of an open default, or only what a group of every address opens.
    const one = { ...counted(r), allowByDefault: true };
    const anybody = allFor(one, null);
    const names = r.groups.filter((g) => getsIn(allFor(one, g.name))).map((g) => maskAddress(g.name));
    if (!getsIn(anybody)) out.push(names.length === 0 ? { key: 'sum.nobody' } : { key: 'sum.only', vars: { groups: names.join(', '), count: names.length } });
    else {
      // "Anything else stays closed" holds only where the open default gives nobody more than the groups do.
      const shut = allFor({ ...one, allowByDefault: false }, null);
      const same = [anybody.other, anybody.logs, ...anybody.named.map((x) => x.v)].every((v, i) => opensSome(v) === opensSome([shut.other, shut.logs, ...shut.named.map((x) => x.v)][i]!));
      out.push({ key: r.groups.length === 0 ? 'sum.anyone' : same && r.groups.some((g) => g.range === EVERYONE_RANGE) ? 'sum.mixed' : 'sum.anyoneGroups' });
    }
  }
  else if (r.allowByDefault === false && (everybodyOpens(r) === 'all' || (everybodyIn(r) && allFor(counted(r), null).other.is === 'all'))) out.push({ key: 'sum.anyone' });
  // Ranges that hold every address between them and open a part: a list of them would sound closed.
  else if (r.allowByDefault === false && everybodyIn(r) && getsIn(allFor(counted(r), null))) out.push({ key: 'sum.mixed' });
  else if (r.allowByDefault === false && r.groups.some((g) => g.range === EVERYONE_RANGE)) {
    // Somebody is everyone: never "only members of ... everyone else is kept out". A choice with open websites says both
    // halves; any other such document is read in its rows.
    const m = modeOf({ ...r, hooks: 0 }, 'no');
    const sites = sitesIn(m);
    if (sites.length === 0) out.push({ key: 'sum.mixed' });
    else {
      out.push({ key: 'sum.sites', vars: { ports: sites.map(sitePorts).join(', ') } });
      out.push(m.kind === 'myIp' || m.kind === 'ips' ? { key: 'sum.restIps', vars: { ips: rangesIn(m).map(shownRange).join(', ') } }
        : m.kind === 'people' ? { key: 'sum.restGroups', vars: { groups: r.groups.filter((g) => !isEveryone(g)).map((g) => maskAddress(g.name)).join(', ') } }
        : { key: 'sum.restNobody' });
    }
  } else if (r.allowByDefault === false) {
    // A choice of addresses says the addresses: the names of its groups are the Hub's own, nobody chose them.
    const ranges = rangesIn(modeOf({ ...r, hooks: 0 }, 'no'));
    const names = r.groups.map((g) => maskAddress(g.name));
    out.push(ranges.length ? { key: 'sum.onlyIps', vars: { ips: ranges.map(shownRange).join(', ') } } : names.length ? { key: 'sum.only', vars: { groups: names.join(', '), count: names.length } } : { key: 'sum.nobody' });
  } else out.push({ key: 'sum.noDefault' });
  // Of rules this page doesn't make nobody is said to be kept out: only that anybody gets in, or that the rules decide.
  if (out.some((l) => SAYS_SHUT.has(l.key)) && !isPlain(counted({ ...r, allowByDefault: computer ? defaultOf(r, project) : r.allowByDefault }))) {
    const groups = r.groups.map((g) => maskAddress(g.name)).join(', ');
    out.splice(0, out.length, ...out.filter((l) => l.key === 'sum.ownLead'), groups ? { key: 'sum.rulesFor', vars: { groups } } : { key: 'sum.rules' });
  }
  if (computer && project === 'yes') out.push({ key: 'sum.projectToo' });
  if (computer && project === 'unknown') out.push({ key: 'sum.projectUnknown' });
  if (computer && r.hooks > 0) out.push({ key: 'sum.hooks', vars: { count: r.hooks } });
  return out;
}

/** The longest snapshot an Agent conversation starts with; what does not fit is counted, never silently dropped. */
export const SNAPSHOT_MAX = 6000;

// Author text (a computer, group or program name) goes in quoted and escaped, with every 24-hex run masked, so a
// name can neither carry an id nor break out of its line.
const q = (v: string) => JSON.stringify(maskAddress(v.length > 120 ? `${v.slice(0, 119)}…` : v));

const KIND_TEXT: Record<AccessRules['groups'][number]['kind'], string> = {
  ip: 'IP range', password: 'password sign-in', jwt: 'signed token (JWT)', token: 'access token',
  identity: 'Hoody account sign-in, not for every account', mixed: 'any of several sign-ins', other: 'another kind of sign-in',
};

/** Who is in a group: each of its ways in, with its address ranges, and of Hoody accounts whether any will do or how many are
 *  named, never which. */
function groupText(g: AccessRules['groups'][number]): string {
  const ranges = [...(g.range ? [g.range] : []), ...(g.ranges ?? [])].map(q).join(', ');
  const accounts = [...(g.anyAccount ? ['any Hoody account'] : g.anyAdmin ? ['any Hoody administrator'] : []), ...(g.accounts ? [`these Hoody accounts: ${g.accounts}`] : []), ...(g.untold ? ['Hoody account sign-in (whose accounts count is not told)'] : [])];
  const one = (k: AccessRules['groups'][number]['kind']): string => (k === 'identity' && accounts.length ? accounts.join(', ') : k === 'ip' && ranges ? `${KIND_TEXT.ip} ${ranges}` : KIND_TEXT[k]);
  return g.ways?.length ? `${KIND_TEXT.mixed}: ${g.ways.map(one).join(', ')}` : one(g.kind);
}

function grantText(p: Grant): string {
  const what = p.program === '*' ? '"*" (every program; never grants the group logs)' : q(p.program);
  if (p.rule === 'all') return what;
  if (p.rule === 'none') return `${what}: refused`;
  if (p.rule === 'some') return `${what}: only ${p.spec ?? 'some instances or ports'}`;
  return `${what}: a rule the Hub can't read`;
}

/** The lines of one document, secret-free (built from AccessRules, which keeps no credential). */
function docLines(r: AccessRules): string[] {
  const lines = [
    // The version alone never says whether the document exists (a deleted one keeps a version; one stored before
    // versions answers 0): printed as it is.
    `  version: ${r.version}`,
    `  programs' web addresses: ${r.proxy === false ? 'switched off' : r.proxy === true ? 'on' : 'not set here (the project value applies, on unless it says off)'}`,
    `  everyone not in a group: ${r.allowByDefault === true ? 'let in, after the group checks (a password group asks for sign-in first on the programs it names; a group\'s refusal applies to its own members)' : r.allowByDefault === false ? 'kept out' : r.inherits ? 'as the project\'s default says (let in when the project has no rules)' : 'not stated'}`,
  ];
  if (!r.groups.length) lines.push('  groups: none');
  for (const g of r.groups) {
    const grant = r.grants.find((x) => x.group === g.name);
    const opens = !grant ? 'nothing granted' : grant.programs.length ? grant.programs.map(grantText).join('; ') : 'nothing';
    lines.push(`  group ${q(g.name)}: ${groupText(g)}; may open: ${opens}`);
  }
  for (const grant of r.grants) {
    if (!r.groups.some((g) => g.name === grant.group)) lines.push(`  rule for undefined group ${q(grant.group)}: ${grant.programs.map(grantText).join('; ') || 'nothing'}`);
  }
  if (r.hooks > 0) lines.push(`  hooks: ${r.hooks} (each runs a script on the visits it matches)`);
  return lines;
}

/** A project document's lines: as a computer's, but its hooks never run (the edge runs a computer's own only). */
function projectDocLines(r: AccessRules): string[] {
  const lines = docLines({ ...r, hooks: 0 });
  if (r.hooks > 0) lines.push(`  hooks: ${r.hooks} (a project's hooks are not used: only a computer's own hooks run)`);
  return lines;
}

// How the two documents combine: said once in every snapshot, so the Agent never guesses it.
const HOW_RULES = [
  'How the rules combine: the project\'s groups and the computer\'s add up. A computer group with the same name replaces the project group\'s sign-in, but program rules merge program by program: the computer\'s rule for a program wins, the project\'s rules for other programs stay.',
  'The computer\'s address switch and its "everyone not in a group" win when the computer sets them; otherwise the project\'s apply. The Hub cannot always tell whether the computer has a document of its own, so when the project has rules, who gets in depends on both.',
  'Logs: a group gets logs only from its own "logs" rule, never from "*" (under "let in", people not in a group still get logs). Under "let in", for a group with no "logs" rule of its own, its "*": refused also refuses its members logs, and a password group whose "*" is not refused asks for sign-in on logs.',
];

const MODE_TEXT: Record<AccessMode['kind'], string> = {
  anyone: 'Anyone with the address', myIp: 'Only my IP', ips: 'Only these IPs (the address ranges listed in the document)', private: 'Private (nobody by address)', people: 'Only people or key links picked in the Permissions tab (password sign-in, or a key in the link)', advanced: 'Rules set outside the Hub',
};

const modeText = (m: AccessMode): string => MODE_TEXT[m.kind] + (sitesIn(m).length ? `, and open to everyone: ${sitesIn(m).map((s) => `${s.program} ${sitePorts(s)}`).join(', ')}` : '');

/** One computer's access, for a chat that starts on that computer: it is "this computer" there, never its name. */
export interface SnapshotOf {
  rules: AccessRules;
  project: ProjectRules;
  /** The project's own document when it was read; undefined when not read. */
  projectRules?: AccessRules | null;
}

/** The text an Agent conversation about one computer's access starts with, with how many lines did not fit. */
export function snapshotOf(x: SnapshotOf, max = SNAPSHOT_MAX): { text: string; left: number } {
  const mode = modeOf(x.rules, x.project);
  const head = [
    `Access rules of this computer (who can open its programs, such as terminal, files and screen, through their web addresses).`,
    `The Hub reads this as: ${modeText(mode)}.`,
    ...HOW_RULES,
    'Computer document:',
  ];
  const project = x.projectRules
    ? ['Project document:', ...docLines(x.projectRules)]
    : [`Project document: ${x.project === 'yes' ? 'it has rules, not included here' : x.project === 'no' ? 'none (the API says the project has no rules)' : 'unknown (the Hub could not tell)'}`];
  return bounded([...head, ...docLines(x.rules), ...project], [], max);
}

/** One computer of a project in its snapshot: whether it has an access document of its own (projectPerms.logic.ts
 *  ownOf: 'yes', 'no', or not known). */
export interface ProjectSnapshotComputer {
  name: string;
  own: 'yes' | 'no' | 'notKnown' | 'failed';
}

const OWN_TEXT: Record<ProjectSnapshotComputer['own'], string> = {
  yes: 'has rules of its own (it inherits the project\'s groups and rules)',
  no: 'has no rules of its own (the project\'s rules decide)',
  notKnown: 'the Hub cannot tell whether it has rules of its own',
  failed: 'the Hub could not read whether it has rules of its own',
};

/** The text an Agent conversation about a project's access rules starts with: the project document, never
 *  a credential, then each computer shown with whether it has rules of its own. A project with no computer shown
 *  gives the project block alone. Bounded like the others. */
export function projectSnapshotOf(name: string, rules: AccessRules, computers: readonly ProjectSnapshotComputer[], max = SNAPSHOT_MAX): { text: string; left: number } {
  const lines = [
    `Access rules of project ${q(name)}: every computer in it inherits them, now and later, in every realm.`,
    `The Hub reads this as: ${modeText(modeOf({ ...rules, hooks: 0 }, 'no'))}.`,
    ...HOW_RULES,
    'Project document:',
    ...projectDocLines(rules),
  ];
  if (computers.length) lines.push(`Computers of this project shown in the Hub (${computers.length}):`);
  for (const c of computers) lines.push(`  computer ${q(c.name)}: ${OWN_TEXT[c.own]}`);
  return bounded(lines, [], max);
}

/** One computer in a realm-wide snapshot: its rules, or null when they could not be read. */
export interface RealmItem {
  name: string;
  rules: AccessRules | null;
  project: ProjectRules;
}

/** The realm-wide snapshot: every computer read, in order, bounded; `left` counts the lines that did not fit and
 *  `skipped` the computers not read at all (passed by the caller, said in the text). */
export function realmSnapshotOf(items: readonly RealmItem[], skipped = 0, max = SNAPSHOT_MAX): { text: string; left: number } {
  const lines = ['Access rules of the computers in this realm (who can open their programs through their web addresses).', ...HOW_RULES];
  for (const it of items) {
    if (!it.rules) {
      lines.push(`Computer ${q(it.name)}: rules could not be read.`);
      continue;
    }
    lines.push(`Computer ${q(it.name)}: ${modeText(modeOf(it.rules, it.project))}; project rules: ${it.project === 'yes' ? 'yes' : it.project === 'no' ? 'no' : 'unknown'}`, ...docLines(it.rules));
  }
  // Said outside the cut, so a long document never hides how many computers were not read at all.
  return bounded(lines, skipped > 0 ? [`${skipped} more computer${skipped === 1 ? '' : 's'} not read (left out to keep this short).`] : [], max);
}

/** A realm-wide snapshot as the parts a person reads it in: how the rules combine (everything before the first
 *  computer), then one part per computer, then what the snapshot says it left out. Joined with a line break, the
 *  parts' texts are the snapshot, character for character: a part is only a place to fold it. */
export function realmSnapshotParts(text: string): { k: 'how' | 'computer' | 'left'; name?: string; text: string }[] {
  const out: { k: 'how' | 'computer' | 'left'; name?: string; lines: string[] }[] = [];
  for (const line of text.split('\n')) {
    const m = /^Computer (".*?"|\S+): /.exec(line);
    const left = /^\(\d+ more lines? left out /.test(line) || /^\d+ more computers? not read /.test(line);
    const last = out[out.length - 1];
    if (m) out.push({ k: 'computer', name: nameOf(m[1] as string), lines: [line] });
    else if (left && last?.k !== 'left') out.push({ k: 'left', lines: [line] });
    else if (last) last.lines.push(line);
    else out.push({ k: 'how', lines: [line] });
  }
  return out.map(({ lines, ...rest }) => ({ ...rest, text: lines.join('\n') }));
}

/** One computer's snapshot (snapshotOf) as the parts a person reads it in: how the rules combine (its sentences, up to
 *  the "Computer document:" line), then the documents (a listing, from that line on). Joined with a line break, the
 *  parts' texts are the snapshot, character for character. A snapshot cut before its documents is one listing part. */
export function snapshotParts(text: string): { k: 'how' | 'documents'; text: string }[] {
  const lines = text.split('\n');
  const at = lines.indexOf('Computer document:');
  if (at < 1) return [{ k: 'documents', text }];
  return [{ k: 'how', text: lines.slice(0, at).join('\n') }, { k: 'documents', text: lines.slice(at).join('\n') }];
}

/** A name as the snapshot quotes it (q above), read back; as written when it is not a quoted string. */
function nameOf(quoted: string): string {
  try {
    const v: unknown = JSON.parse(quoted);
    return typeof v === 'string' ? v : quoted;
  } catch {
    return quoted;
  }
}

function bounded(lines: string[], tail: string[] = [], max = SNAPSHOT_MAX): { text: string; left: number } {
  const kept: string[] = [];
  let size = tail.reduce((n, l) => n + l.length + 1, 0);
  for (const l of lines) {
    if (size + l.length + 1 > max - 80) break;
    kept.push(l);
    size += l.length + 1;
  }
  const left = lines.length - kept.length;
  if (left > 0) kept.push(`(${left} more line${left === 1 ? '' : 's'} left out to keep this short; say so if they matter.)`);
  return { text: [...kept, ...tail].join('\n'), left };
}

// The two Explain questions. Each is shown and sent as the new conversation's first message; the snapshot goes with
// it as the message's Context (the kit's startAgentConversation), shown under the question, never hidden.
const CONTEXT_RULES = 'Answer only from the snapshot in the Context below. Quote the rule you are reading. If the snapshot does not say, answer "I\'m not sure" rather than guess. Never ask for or repeat passwords, tokens or secrets: the snapshot leaves them out on purpose.';

/** "Explain with the Agent": who can open the computer, from the snapshot. */
export const EXPLAIN_QUESTION = [
  'Explain in plain English who can open this computer\'s programs and from where, what is blocked, what a person who only has a program\'s address can and cannot do, and anything risky. Do not change anything.',
  CONTEXT_RULES,
].join('\n');

/** "Explain access" (Computers list): who can open each computer, as a short list. The answer is read beside the
 *  list, so the question asks for one bullet per computer and a few risks, never an essay over every rule; a short
 *  Markdown list, which the Agent panel draws as a list (the kit's Markdown renderer). */
export const EXPLAIN_ALL_QUESTION = [
  'Answer as a short Markdown list, with nothing before it. One bullet per computer in the Context: its name in bold, then one short line saying who can open its programs (for example: anyone with the address; only 203.0.113.0/24; only the people and key links in its rules; nobody), adding "project rules too" when they apply. Then the line "**Risks**" and at most three bullets under it, or the line "No risks found." If the Context says some computers were not read, say how many in one last line. No tables, no headings, no explanation of how rules work. Do not change anything.',
  'Answer only from the snapshot in the Context below. If it does not say, write "not sure". Never ask for or repeat passwords, tokens or secrets: the snapshot leaves them out on purpose.',
].join('\n');

/** Which note an Explain button shows: a start that may have reached the Agent outranks a read that failed (another
 *  button may have started the same question while this one's read was out), so it is never described as not sent. */
export function askNote(outcome: 'sent' | 'notSent' | 'unknown' | null, unread: boolean): 'unknown' | 'unread' | 'notSent' | null {
  if (outcome === 'unknown') return 'unknown';
  if (unread) return 'unread';
  return outcome === 'notSent' ? 'notSent' : null;
}

/** "Explain with the Agent" on a project's Permissions: who can open the programs of its computers. */
export const EXPLAIN_PROJECT_QUESTION = [
  'Explain in plain English who can open the programs of this project\'s computers and from where: for computers without rules of their own, and for those with rules of their own (they inherit the project\'s groups and rules). Name what is blocked and anything risky. Do not change anything.',
  CONTEXT_RULES,
].join('\n');

/** A question and the snapshot sent with it as its Context. */
export interface AgentQuestion {
  text: string;
  context: string;
  /** The request in one line, when the question has one: the Agent panel shows it as the message (kit AgentQuestion). */
  title?: string;
}

/** The Explain question with its snapshot, both within `room` characters (the Agent's message limit less the
 *  Context marker): the snapshot gets what the question leaves, and says what it left out, so the kit never has
 *  to cut it. */
export function explainStart(x: SnapshotOf, room: number): AgentQuestion {
  return { text: EXPLAIN_QUESTION, context: snapshotOf(x, room - EXPLAIN_QUESTION.length).text };
}

/** The project question with its snapshot within `room` characters. */
export function explainProjectStart(name: string, rules: AccessRules, computers: readonly ProjectSnapshotComputer[], room: number): AgentQuestion {
  return { text: EXPLAIN_PROJECT_QUESTION, context: projectSnapshotOf(name, rules, computers, room - EXPLAIN_PROJECT_QUESTION.length).text };
}

/** The realm-wide question with its snapshot within `room` characters; it still says how many computers were not read. */
export function explainAllStart(items: readonly RealmItem[], skipped: number, room: number): AgentQuestion {
  return { text: EXPLAIN_ALL_QUESTION, context: realmSnapshotOf(items, skipped, room - EXPLAIN_ALL_QUESTION.length).text };
}

/** The longest request "Tell the Agent what you want" takes; a longer one is refused, never cut. */
export const CHANGE_MAX = 1000;

/** Why a "Tell the Agent what you want" request cannot go: empty, longer than CHANGE_MAX (refused, never cut: a cut
 *  request could drop what the person asked), or holding what may be a password or key: a run of 16 or more letters,
 *  digits, "+", "/" or "=" that mixes any two of capitals, small letters and digits. Every password and key link the
 *  drawer makes (makeSecret: 20 or 32 characters drawn from capitals, small letters and digits) is such a run unless
 *  all its characters come from one class (about 1 in 10^7 for 20 characters). A whole 24-hex id is the one exception: it
 *  is masked in the message. The cost is that a long mixed name ("ProductionAdmins2", "AlexanderHamilton@...") is
 *  refused too, and the drawer says why. Such a run is never sent, not even masked: the Agent never needs one, and
 *  the tools it changes the rules with cannot add a password, token or JWT group anyway. */
export function changeProblem(request: string): 'empty' | 'long' | 'secret' | null {
  const ask = request.trim();
  if (!ask) return 'empty';
  if (ask.length > CHANGE_MAX) return 'long';
  return hasSecretRun(ask) ? 'secret' : null;
}

// The one rule for "may be a password or key" in what an Agent conversation is given (changeProblem above; the
// Firewall's Agent start uses it too): a run of 16 or more letters, digits, "+", "/" or "=" that mixes any two of
// capitals, small letters and digits, a whole 24-hex id excepted (masked instead, maskSeenIds). The run is read as a
// reader sees the text (the kit's shownText: no control, format character, combining mark, variation selector or blank
// filler), so nothing that shows nothing splits it; the text itself is never rewritten except where a run is hidden or
// an id shortened (an emoji's joiner, a script's marks and bidi marks elsewhere stay as written).
const RUN = /[A-Za-z0-9+/=]{16,}/g;
const ID = /[0-9a-f]{24}/gi;
const secretRun = (run: string) => !/^[0-9a-f]{24}$/i.test(run) && [/[A-Z]/, /[a-z]/, /\d/].filter((c) => c.test(run)).length >= 2;
/** Each match of `re` in the text as a reader sees it (shownText) replaced, in the text as written, by `to(match)`
 *  (undefined: kept): the written span runs from the match's first seen character to its last, what shows nothing
 *  inside it included. */
function replaceSeen(text: string, re: RegExp, to: (seen: string) => string | undefined): string {
  let seen = '';
  const at: number[] = [];
  let i = 0;
  for (const ch of text) {
    if (shownText(ch) !== '') {
      seen += ch;
      for (let k = 0; k < ch.length; k++) at.push(i + k);
    }
    i += ch.length;
  }
  let out = '';
  let from = 0;
  for (const m of seen.matchAll(re)) {
    const v = to(m[0]);
    if (v === undefined || m[0].length === 0) continue;
    const a = at[m.index]!;
    const b = at[m.index + m[0].length - 1]! + 1;
    out += text.slice(from, a) + v;
    from = b;
  }
  return out + text.slice(from);
}
/** Whether the text holds a run that may be a password or key, at any length (the length limit is the caller's). */
export function hasSecretRun(text: string): boolean {
  return (shownText(text).match(RUN) ?? []).some(secretRun);
}
/** The text with each run that may be a password or key replaced by "[hidden]", for author text the person did not
 *  type for the Agent (a rule's description): never refused, never sent whole. */
export function hideSecretRuns(text: string): string {
  return replaceSeen(text, RUN, (run) => (secretRun(run) ? '[hidden]' : undefined));
}
/** The text with every 24-hex id shortened (core maskAddress), an id split by something that shows nothing included. */
export function maskSeenIds(text: string): string {
  return maskAddress(replaceSeen(text, ID, (id) => maskAddress(id)));
}

// What the change conversation is told after the person's request. The Agent's own tools do the work: the get tool
// reads the rules with every credential withheld, the set tool shows the person a before → after card and writes
// once on approval (the agent's own tools). Both act on the computer the conversation is bound to.
const CHANGE_RULES = [
  'Make this change to this computer\'s access rules (who can open its programs through their web addresses).',
  'Read the current rules with hoody_proxy_permissions_get first: the snapshot in the Context below is what the Hub showed and may be out of date. Then change them only with hoody_proxy_permissions_set, which shows the person a before → after card to approve. Change only what was asked; keep every other group and rule. If the change could lock the person out (for example "only my IP" when you do not know their address), say so and ask before writing.',
  'You cannot add password, token or signed-token (JWT) groups: for people who sign in with a password, or links with a key, tell the person to add them in this computer\'s Permissions tab ("Only people or keys I pick"). Never ask for or repeat passwords, tokens or secrets: the snapshot leaves them out on purpose.',
  'If the tools are missing or refuse, say what happened and change nothing another way (not through the hoody command line, files on the computer, or the API).',
].join('\n');

/** The longest request that travels as the message's title (the kit's ASK_LABEL_MAX), and what the title's marker takes
 *  of the room (the kit's ASK_REQUEST_MARK, rounded up). */
const CHANGE_TITLE_MAX = 120;
const TITLE_MARK = 20;

/** "Tell the Agent what you want": the person's request (ids masked: a pasted id never reaches the Agent whole),
 *  then how to make the change, with the drawer's snapshot as the Context in what is left of `room`; null when
 *  changeProblem refuses the request. */
export function changeStart(request: string, x: SnapshotOf, room: number): AgentQuestion | null {
  if (changeProblem(request)) return null;
  const ask = maskAddress(request.trim());
  // A short request on one line is the message's title: the Agent panel shows the person's own words and keeps how to
  // make the change with the context, one press away. A longer one is sent, and shown, as before.
  if (!ask.includes('\n') && ask.length <= CHANGE_TITLE_MAX) return { title: ask, text: CHANGE_RULES, context: snapshotOf(x, room - ask.length - TITLE_MARK - CHANGE_RULES.length).text };
  const text = `${ask}\n\n${CHANGE_RULES}`;
  return { text, context: snapshotOf(x, room - text.length).text };
}

// ---- the write: only from a document the drawer can read whole, and proved by a fresh read ----

/** What the drawer can write: the documents it understands. `ranges`: canonical IPv4 CIDR (parseIps). `sites`: the websites
 *  that stay open to everyone. 'people': the same people and key links, with another list of websites. 'restore': the
 *  rules from before a replacement, named by what they read as (rulesPrint). */
export type Want = { kind: 'anyone' } | { kind: 'private'; sites?: Site[] } | { kind: 'myIp'; ip: string; sites?: Site[] } | { kind: 'ips'; ranges: string[]; sites?: Site[] } | { kind: 'people'; sites: Site[] } | { kind: 'restore'; print: string };
/** The choices that close the computer (or a project's computers) and are written from the choice alone. */
export type ClosingWant = Extract<Want, { kind: 'private' | 'myIp' | 'ips' }>;
/** One IPv4 address (the only kind an access rule can take for Only my IP). */
export const V4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

/** The whole document to PUT for `want`, or null when the drawer must not write: the current document is not one
 *  of its own (anything set elsewhere would be lost: groups, grants, hooks, the proxy off, any project
 *  rule), it names no project, or the address is not one IPv4 address. The stored enable_proxy is kept as is
 *  (unset stays unset). Never a credential, except for 'people': its groups' passwords and keys are in `stored`, the
 *  API's own answer read for this one write, and are sent back as they came. */
export function bodyFor(r: AccessRules, mode: AccessMode, want: Want, container: string, stored?: unknown): Record<string, unknown> | null {
  // The people-and-keys document may hold many groups: every one is the drawer's own (peopleOf), so none is lost.
  // "Only these IPs" likewise: every group is one of its ranges (ipsOf), shown in the list the person edits. So are the
  // groups that open websites to everyone (splitOpen).
  const split = splitOpen(r);
  if (mode.kind === 'advanced' || r.hooks > 0 || r.proxyOff || !split || (mode.kind !== 'people' && mode.kind !== 'ips' && (split.rest.groups.length > 1 || split.rest.grants.length > 1)) || !r.project) return null;
  if (!/^[0-9a-f]{24}$/.test(container) || want.kind === 'restore') return null;
  const head = { project: r.project, computer: container, ...(r.proxy === true ? { enable_proxy: true } : {}) };
  if (want.kind === 'people') return mode.kind === 'people' && !mode.unfinished ? peopleBody(r, want.sites, head, stored) : null;
  if (want.kind === 'anyone') return { ...head, groups: {}, permissions: {}, default: 'allow' };
  return closedBody(r, want, head, mode.kind === 'myIp' && mode.ip === (want.kind === 'myIp' ? want.ip : null) ? mode.group : undefined);
}

/** The document of a choice that closes, over rules `r` (whose group names it keeps where it holds the same thing), under
 *  `head`; null when an address, a range or a port is not one a rule can name. `keep`: the name of the group that already
 *  holds the address of Only my IP. */
export function closedBody(r: AccessRules, want: ClosingWant, head: Record<string, unknown>, keep: string = MY_IP_GROUP): Record<string, unknown> | null {
  if (want.kind === 'myIp' && !V4.test(want.ip)) return null;
  // '*' never covers logs at the edge, so the drawer's own rule names logs too.
  const base = want.kind === 'ips' ? ipsGroups(r, want.ranges)
    : want.kind === 'myIp' ? { groups: { [keep]: { type: 'ip', range: `${want.ip}/32` } }, permissions: { [keep]: { '*': true, logs: true } } }
    : { groups: {}, permissions: {} };
  const open = base && sitesGroups(r, want.sites ?? [], Object.keys(base.groups));
  return base && open ? { ...head, groups: { ...base.groups, ...open.groups }, permissions: { ...base.permissions, ...open.permissions }, default: 'deny' } : null;
}

/** The people document with another list of open websites, from the API's own answer `stored`: null unless that answer
 *  reads as exactly the rules `r` the person was shown, at the same version. */
function peopleBody(r: AccessRules, sites: readonly Site[], head: Record<string, unknown>, stored: unknown): Record<string, unknown> | null {
  const d = rec(stored);
  const read = rulesFrom({ data: d });
  if (!d || !read || read.version !== r.version || rulesPrint(read) !== rulesPrint(r)) return null;
  const kept = new Set(r.groups.filter((g) => !isEveryone(g)).map((g) => g.name));
  const open = sitesGroups(r, sites, [...kept]);
  if (!open) return null;
  const only = (v: unknown) => Object.fromEntries(Object.entries(rec(v) ?? {}).filter(([name]) => kept.has(name)));
  return { ...head, groups: { ...only(d.groups), ...open.groups }, permissions: { ...only(d.permissions), ...open.permissions }, default: 'deny' };
}

/** "Replace these rules": the choice alone, over rules this page's choices can't hold. Nothing of them is kept, their group
 *  names included; addresses that were switched off are on again. Null as for closedBody, or for a kind no
 *  replacement offers. */
export function replaceBody(r: AccessRules, want: Want, ids: { project: string; computer?: string }): Record<string, unknown> | null {
  const head = { ...ids, ...(r.proxyOff || r.proxy === true ? { enable_proxy: true } : {}) };
  if (want.kind === 'anyone') return { ...head, groups: {}, permissions: {}, default: 'allow' };
  if (want.kind === 'people' || want.kind === 'restore') return null;
  return closedBody({ ...r, groups: [], grants: [] }, want, head);
}

/** A stored document as it goes back by PUT: whole, credentials and hooks included, without the fields the API sets itself.
 *  Null when the answer holds none. */
export function restoreBody(stored: unknown): Record<string, unknown> | null {
  const d = rec(stored);
  if (!d || !rec(d.groups) || !rec(d.permissions)) return null;
  return Object.fromEntries(['project', 'computer', 'groups', 'permissions', 'default', 'enable_proxy', 'hooks'].filter((k) => d[k] !== undefined && d[k] !== null).map((k) => [k, d[k]]));
}

/** What rules read as, as a short print: the same for the same groups, rules, default, switch and hooks at any version. It
 *  names nothing and holds no credential. */
export function rulesPrint(r: AccessRules): string {
  const text = JSON.stringify([r.groups.map((g) => [g.name, g.kind, g.range ?? null]).sort(), r.grants.map((g) => [g.group, g.programs.map((p) => [p.program, p.rule, p.spec ?? null]).sort()]).sort(), r.allowByDefault, r.inherits === true, r.proxy, r.hooks]);
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x01000193) >>> 0;
    b = Math.imul(b + text.charCodeAt(i), 0x85ebca6b) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/** A choice as readsAs compares it. */
export function asRead(w: Exclude<Want, { kind: 'restore' }> | { kind: 'none' }): { kind: string; ip?: string; ips?: readonly string[]; sites?: readonly Site[] } {
  return {
    kind: w.kind,
    ...(w.kind === 'myIp' ? { ip: w.ip } : {}),
    ...(w.kind === 'ips' ? { ips: w.ranges } : {}),
    ...('sites' in w && w.sites ? { sites: w.sites } : {}),
  };
}

/** What a held write records of its choice (never a credential): the kind, and what tells it from another of its kind. */
export function wantIdentity(w: Exclude<Want, { kind: 'restore' }> | { kind: 'restore'; print: string } | { kind: 'none' }): Record<string, unknown> {
  return {
    want: w.kind,
    ...(w.kind === 'myIp' ? { ip: w.ip } : {}),
    ...(w.kind === 'ips' ? { ips: [...w.ranges].sort() } : {}),
    ...(w.kind === 'restore' ? { print: w.print } : {}),
    ...('sites' in w && w.sites?.length ? { sites: siteKeys(w.sites) } : {}),
  };
}

/** One write's variables (data.ts `access`): the computer, what was asked, the version it was made against and
 *  the whole document (bodyFor). */
export interface AccessWrite {
  id: string;
  want: Want;
  from: number;
  body: Record<string, unknown>;
}

/** The held write's identity: the computer, what was asked, and the version it was made against. */
/** The computer's own stored document (proxy_permissions_computer_state): missing (none: it follows only its
 *  project), default (one that changes nothing), applied (one with rules), invalid (unreadable, applies nothing),
 *  unknown (the API could not check). Undefined: an answer without the field (an older API). */
export type OwnState = 'missing' | 'default' | 'applied' | 'invalid' | 'unknown';
export function ownStateOf(v: unknown): OwnState | undefined {
  return v === 'missing' || v === 'default' || v === 'applied' || v === 'invalid' || v === 'unknown' ? v : undefined;
}

/** "Use only the project's rules": DELETE the computer's own document, If-Match the version read. */
export interface ClearWrite {
  id: string;
  from: number;
}

/** What a fresh read-back proves about a sent clear (reads: accessRules, accessOwn, accessScope). Only a state that
 *  reads 'missing' proves it: no document of its own is stored now. Anything else proves nothing and the change stays
 *  held, a newer version included: core reads the two in parallel, so a present state may have been read before our
 *  own DELETE committed (the reads are ordered: never a terminal "moved"). */
export function clearVerdict(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  const i = (identity ?? {}) as { computer?: unknown; from?: unknown; clear?: unknown };
  if (typeof i.computer !== 'string' || typeof i.from !== 'number' || i.clear !== true) return undefined;
  let own: unknown;
  for (const a of answers[1] ?? []) {
    const one = (a as Record<string, unknown> | null)?.[i.computer];
    if (one !== undefined) own = one;
  }
  return own === 'missing' ? 'applied' : undefined;
}

/** After a clear that is still held: what the fresh reads show (Check again's line). 'stillThere' when the computer
 *  keeps a document at the version the DELETE was sent on, 'newer' for any other version (written after the send,
 *  a document made again after a delete included, or ours raced the read: never said as definite). */
export function clearHeldLine(from: number, version: number | undefined, own: OwnState | undefined): 'stillThere' | 'newer' | null {
  if (own !== 'default' && own !== 'applied') return null;
  if (version === undefined) return null;
  return version === from ? 'stillThere' : 'newer';
}

export interface WriteIdentity {
  computer: string;
  want: Want['kind'];
  ip?: string;
  /** "Only these IPs": the ranges sent, sorted. */
  ips?: string[];
  /** The websites left open to everyone (siteKeys); absent when there are none. */
  sites?: string[];
  /** 'restore': what the rules put back read as (rulesPrint). */
  print?: string;
  from: number;
}

/** A held write's ranges, when its identity carries a list of strings. */
export function heldRanges(v: unknown): string[] | null {
  return Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : null;
}

/** The rules read as what a write asked for: the same choice, for the two address choices the same address or
 *  exactly the same set of ranges (one more or one fewer is not what was asked; one address alone is the same thing in
 *  either choice), and the same websites open to everyone. */
export function readsAs(m: AccessMode, want: { kind: string; ip?: string | undefined; ips?: readonly string[] | null | undefined; sites?: readonly Site[] | null | undefined }): boolean {
  if (m.kind === 'advanced' || !sameSites(sitesIn(m), want.sites ?? [])) return false;
  if (want.kind === 'myIp' || want.kind === 'ips') {
    const ranges = want.kind === 'ips' ? want.ips : want.ip === undefined ? null : [`${want.ip}/32`];
    return (m.kind === 'myIp' || m.kind === 'ips') && !!ranges && sameRanges(rangesIn(m), ranges);
  }
  return m.kind === want.kind;
}

/**
 * The one verdict of a write sent with If-Match over version `from` (the whole access rules, a people-or-keys step, a
 * project's rules), from a fresh read of the document at `version`; `asAsked`: that read shows what the write asked.
 * - `version` still `from` or older: undefined. A lost write may still be on its way, and the API takes it while
 *   the stored version is `from`; a read does not stop it, so it stays held until the version moves.
 * - moved on and as asked: 'applied' (core completes it: lock and key go).
 * - moved on and otherwise: 'not_applied' in core's sense: the write can no longer take effect,
 *   because the API takes it only over `from`, so core releases it with its key kept. That says nothing about
 *   whether it took effect earlier. Only at `from + 1` (one write since, and not this one) is it known not to
 *   have; past that it may have applied and been overwritten. So no page words this release as "not
 *   made": each says what its own read shows, and that the outcome is not known (AccessDrawer acc.movedUnknown,
 *   ProjectRulesChange pp.rules.settled, AccessPeople the steps a fresh read shows missing).
 */
export function ifMatchVerdict(from: number, version: number, asAsked: () => boolean): 'applied' | 'not_applied' | undefined {
  if (!Number.isFinite(version) || version <= from) return undefined;
  return asAsked() ? 'applied' : 'not_applied';
}

/** What a fresh read of the access rules proves about a held write: ifMatchVerdict over the computer's document.
 *  No fresh document for this computer proves nothing (undefined). An identity with no choice can be read as
 *  nothing asked: past `from` it can no longer take effect, so it is released. */
export function writeVerdict(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | 'not_applied' | undefined {
  const i = (identity ?? {}) as Partial<WriteIdentity>;
  if (typeof i.computer !== 'string' || typeof i.from !== 'number') return undefined;
  let r: AccessRules | null | undefined;
  for (const a of answers[0] ?? []) {
    const one = (a as Record<string, AccessRules | null> | null)?.[i.computer];
    if (one) r = one;
  }
  if (!r) return undefined;
  const want = i.want;
  const rules = r;
  return ifMatchVerdict(i.from, rules.version, () => typeof want === 'string' && (want === 'restore' ? rulesPrint(rules) === i.print : readsAs(modeOf(rules, 'no'), { kind: want, ip: i.ip, ips: heldRanges(i.ips), sites: sitesFromKeys(i.sites ?? []) })));
}
