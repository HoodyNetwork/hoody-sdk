// Access compared with what the rules really let through, over every combination of a small set of rules: the computer's
// default (allow, deny, inherit, or no rules at all) x the project's (none, allow, deny) x a group in each x what it may open.
// `lets` below is the proxy's own order of deciding,
// written down apart from the page's code. Rules the page counts as its own (isPlain): every sentence and row is exactly that.
// Any others: nobody is said to be kept out, what a group's rule is said to open it opens, and that anybody gets in is never
// left unsaid.
import { describe, expect, it } from 'vitest';
import { effectiveSample, mergedSample, type SampleDoc } from './fixtures.effective';
import { bothOf, effectiveFrom, withOwn } from './parts/access.effective';
import { type AccessRules, isPlain, letsIn, modeOf, rulesFrom, sitesIn } from './parts/access.logic';
import { sayWho } from './parts/AccessDrawer';
import { type Beside, whoRows } from './parts/AccessSites';

type Cells = Record<string, unknown>;
type Def = Record<string, unknown>;
const t = ((k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(' ')}` : k)) as never;
const from = { listeners: [], aliases: [], addresses: [] };

// ---- what the proxy lets through ----

/** What is asked for: a program a rule may name, three numbers of one (rules name two), one no rule here names, the visit logs, three ports (rules name two). */
const ASKED = ['files', 'terminal:1', 'terminal:2', 'terminal:3', 'agent', 'logs', 'http:7070', 'http:8080', 'http:9090'] as const;
type Asked = (typeof ASKED)[number];
const isAll = (v: unknown) => v === true || v === '*';
/** An IPv4 range as the proxy takes it: spaces around it don't count, and no number has a leading zero. */
const known = (range: string) => /^(0|[1-9]\d*)(\.(0|[1-9]\d*)){3}(\/\d+)?$/.test(range.trim());
const everyone = (d: Def) => d.type === 'ip' && known(String(d.range)) && String(d.range).trim().endsWith('/0');
const signs = (d: Def | undefined): Def[] => (Array.isArray(d) ? d as Def[] : d ? [d] : []);
/** Whether a sign-in with Hoody accounts takes this type of them: both, where it says nothing. */
const takesType = (d: Def, type: 'user' | 'admin'): boolean => ((d.allow_types as string[] | undefined) ?? ['user', 'admin']).includes(type);
/** A sign-in any Hoody account of this type passes: nobody is named (an empty list names nobody), and the type is not left out. */
const takesAny = (d: Def, type: 'user' | 'admin'): boolean => d.type === 'hoody-identity' && !((d.users as string[] | undefined) ?? []).length && takesType(d, type);

/** Whether an address is in a range, bit by bit. */
function inRange(ip: string, range: string): boolean {
  const bits = (x: string) => x.split('.').map((n) => Number(n).toString(2).padStart(8, '0')).join('');
  if (!known(range)) return false;
  const [net, size = '32'] = range.trim().split('/');
  return bits(ip).slice(0, Number(size)) === bits(net!).slice(0, Number(size));
}
/** Addresses to come from with nothing: the first that no range here names; where the ranges hold them all, each of them. */
function outside(doc: ReturnType<typeof mergedSample>): string[] {
  const some = ['8.8.8.8', '200.0.0.1'];
  const ranges = Object.values(doc.groups).flatMap((g) => signs(g as Def)).filter((d) => d.type === 'ip' && !everyone(d)).map((d) => String(d.range));
  const free = some.filter((ip) => !ranges.some((r) => inRange(ip, r)));
  return free.length ? free.slice(0, 1) : some;
}
/** Somebody in the group `who`: from its first address, or with its sign-in from an address no rule here names (`at`); null:
 *  from that address, with nothing. A group is theirs by its address too, whatever they came for. */
function memberOf(doc: ReturnType<typeof mergedSample>, who: string | null, at: string): (name: string) => boolean {
  // Of several sign-ins the row speaks of each: a password from anywhere gives the least, so that one is taken.
  const all = who === null ? [] : signs(doc.groups[who] as Def);
  const mine = all.length === 1 && all[0]!.type === 'ip' ? all[0] : undefined;
  // Nobody comes from a range that can't be read: what holds for anybody holds.
  const ip = mine && known(String(mine.range)) ? String(mine.range).trim().split('/')[0]! : at;
  // Whoever proves one Hoody account is in every group that takes any of its type: an ordinary one, where theirs takes those.
  const account = all.length > 0 && all.every((d) => d.type === 'hoody-identity');
  const type = all.some((d) => takesType(d, 'user')) ? 'user' : 'admin';
  return (name) => (name === who && !mine) || (account && signs(doc.groups[name] as Def).some((d) => takesAny(d, type))) || signs(doc.groups[name] as Def).some((d) => d.type === 'ip' && inRange(ip, String(d.range)));
}

/** A group's rule for what is asked: its own, else the one for every program. Undefined: it has no say. */
function cellOf(cells: Cells | undefined, asked: Asked): { value: unknown; port?: number } | undefined {
  if (!cells) return undefined;
  const [program, number] = asked.split(':') as [string, string | undefined];
  // A cell without a value has no say, and the rule for every program isn't asked then.
  if (cells[program] === null) return undefined;
  // A bare "all" for http counts as not set there. Only a plain true opens the logs; anything but false still asks.
  if (program in cells && !(program === 'http' && isAll(cells.http))) return { value: program === 'logs' && cells.logs === '*' ? [] : cells[program], ...(number ? { port: Number(number) } : {}) };
  // The logs are never opened by the rule for every program.
  return asked !== 'logs' && '*' in cells && cells['*'] !== null ? { value: cells['*'] } : undefined;
}
/** One number, a list of them, or "from-to". */
const names = (v: unknown, n: number): boolean => (Array.isArray(v) ? v.some((x) => names(x, n)) : typeof v === 'string' && v.includes('-') ? n >= Number(v.split('-')[0]) && n <= Number(v.split('-')[1]) : Number(v) === n && v !== true && v !== false);
const opensIt = (c: { value: unknown; port?: number }) => isAll(c.value) || (c.port !== undefined && names(c.value, c.port));

/** Whether somebody in the group `who` (and in every group of every address), or in no other group, gets what is asked. */
function lets(doc: ReturnType<typeof mergedSample>, who: string | null, asked: Asked, at: string): boolean {
  if (!doc.enable_proxy) return false;
  const all = [...new Set([...Object.keys(doc.groups), ...Object.keys(doc.permissions)])];
  const isIn = memberOf(doc, who, at);
  const byPassword = (name: string) => signs(doc.groups[name] as Def).some((d) => d.type === 'password');
  let ruled = false;
  let asks = false;
  for (const name of all) {
    const c = cellOf(doc.permissions[name], asked);
    if (!c) continue;
    if (isIn(name)) {
      if (opensIt(c)) return true;
      ruled = true;
    } else if (byPassword(name) && c.value !== false) asks = true;
  }
  if (ruled || asks || doc.default !== 'allow') return false;
  // An open default gives no logs where the rule for every program refuses, or asks for a password.
  if (asked === 'logs') {
    const stars = all.filter((n) => doc.permissions[n] && '*' in doc.permissions[n]! && doc.permissions[n]!['*'] !== null && !('logs' in doc.permissions[n]!));
    if (stars.some((n) => isIn(n) && doc.permissions[n]!['*'] !== false)) return true;
    if (stars.some((n) => isIn(n) || (byPassword(n) && doc.permissions[n]!['*'] !== false))) return false;
  }
  return true;
}
const gets = (doc: ReturnType<typeof mergedSample>, who: string | null) => { const from = outside(doc); return ASKED.filter((a) => from.some((at) => lets(doc, who, a, at))); };

// ---- the combinations ----

const DEFS: Record<string, Def> = {
  password: { type: 'password', password: 'x' }, ip: { type: 'ip', range: '198.51.100.0/24' }, every: { type: 'ip', range: '0.0.0.0/0' }, token: { type: 'token', param: 'k', value: 'x' },
};
const CELLS: Record<string, Cells | null> = {
  noRules: null, everything: { '*': true, logs: true }, star: { '*': true }, nothing: { '*': false }, files: { files: true }, notFiles: { files: false },
  onlyFiles: { '*': false, files: true }, allButFiles: { '*': true, files: false }, port: { http: [8080] }, bareHttp: { http: true },
};
const group = (name: string, def: string, cells: string, dflt: string): SampleDoc => ({ groups: { [name]: DEFS[def] }, permissions: CELLS[cells] ? { [name]: CELLS[cells]! } : {}, default: dflt });

/** Two groups in one document, no project: ranges that hold each other, halves of every address, sign-ins of each kind, several
 *  in one group, numbers and port ranges, the logs alone. */
const TWO_DEFS: Record<string, Def | Def[]> = {
  every: DEFS.every!, wide: { type: 'ip', range: '198.51.100.0/24' }, one: { type: 'ip', range: '198.51.100.7/32' }, low: { type: 'ip', range: '0.0.0.0/1' }, high: { type: 'ip', range: '128.0.0.0/1' },
  password: DEFS.password!, jwt: { type: 'jwt', secret: 'x' }, account: { type: 'hoody-identity' }, alice: { type: 'hoody-identity', users: ['alice'] }, either: [{ type: 'password', password: 'x' }, { type: 'token', param: 'k', value: 'x' }],
  listed: [{ type: 'ip', range: '198.51.100.7/32' }], homeOr: [{ type: 'ip', range: '198.51.100.0/24' }, { type: 'password', password: 'x' }],
  zeros: { type: 'ip', range: '00.0.0.0/0' }, spaced: { type: 'ip', range: ' 0.0.0.0/0' }, six: { type: 'ip', range: '2001:db8::/32' },
};
/** The same kind of sign-in twice, each with a secret, a key or an account of its own. */
const another = (d: Def | Def[] | undefined): unknown => JSON.parse(JSON.stringify(d).replaceAll('"x"', '"y"').replaceAll('"alice"', '"bob"'));
const TWO_CELLS: Record<string, Cells> = {
  everything: { '*': true, logs: true }, star: { '*': true }, nothing: { '*': false }, notTerminal: { terminal: false }, first: { terminal: [1] }, second: { terminal: 2 }, allButFiles: { '*': true, files: false }, empty: { '*': [] },
  ports: { http: '8000-8100' }, emptyPorts: { http: [] }, onePort: { http: 9090 }, noPorts: { http: false, '*': true }, noLogs: { '*': true, logs: false }, logs: { logs: true }, oldLogs: { logs: '*' }, unset: { '*': true, files: null }, unsetAll: { '*': null },
};
function pairs(): Case[] {
  const out: Case[] = [];
  const all = Object.keys(TWO_DEFS).flatMap((d) => Object.keys(TWO_CELLS).map((c) => [d, c] as const));
  // Without a project, "inherit" is "allow": the combinations above hold it.
  for (const dflt of ['allow', 'deny']) for (const [d1, c1] of all) for (const [d2, c2] of all) {
    if (d1 > d2 || (d1 === d2 && c1 > c2)) continue;
    out.push({ name: `${dflt} | ${d1} ${c1} | ${d2} ${c2}`, own: { groups: { a: TWO_DEFS[d1], b: another(TWO_DEFS[d2]) }, permissions: { a: TWO_CELLS[c1]!, b: TWO_CELLS[c2]! }, default: dflt }, project: null });
  }
  return out;
}

/** What the page's own buttons make: people and keys with every program, some or none yet; addresses, one in another too; a
 *  website open to everybody beside them; everybody else kept out or (an add that was cut) let in. */
function ownForms(): Case[] {
  const HELD: Record<string, Cells> = { all: { '*': true }, allAndLogs: { '*': true, logs: true }, files: { files: true }, two: { files: true, terminal: true }, logs: { logs: true }, notYet: {} };
  const out: Case[] = [];
  const add = (name: string, groups: Record<string, unknown>, permissions: Record<string, Cells>) => {
    for (const dflt of ['deny', 'allow']) for (const open of [false, true]) {
      out.push({ name: `${dflt}${open ? ' and a website' : ''} | ${name}`, project: null, own: {
        groups: { ...groups, ...(open ? { 'hub-open': DEFS.every! } : {}) }, permissions: { ...permissions, ...(open ? { 'hub-open': { http: [8080] } } : {}) }, default: dflt } });
    }
  };
  add('nobody named', {}, {});
  const people = ['hub-person-anna', 'hub-key-site'];
  const secret = (n: string): Def => (n.startsWith('hub-key-') ? { type: 'token', source: 'query', param: 'hub_key', value: n } : { type: 'password', password: n });
  for (const [a, x] of Object.entries(HELD)) {
    for (const n of people) add(`${n} ${a}`, { [n]: secret(n) }, { [n]: x });
    for (const [b, y] of Object.entries(HELD)) for (const [n, m] of [people, ['hub-person-anna', 'hub-person-bob']] as Array<[string, string]>) add(`${n} ${a}, ${m} ${b}`, { [n]: secret(n), [m]: secret(m) }, { [n]: x, [m]: y });
  }
  const RANGES = ['198.51.100.0/24', '198.51.100.7/32', '203.0.113.7/32', '0.0.0.0/1', '128.0.0.0/1'];
  for (const n of ['hub-my-ip', 'home']) add(`one address ${n}`, { [n]: { type: 'ip', range: RANGES[1]! } }, { [n]: HELD.allAndLogs! });
  for (const a of RANGES) for (const b of RANGES) if (a !== b) add(`addresses ${a}, ${b}`, { one: { type: 'ip', range: a }, two: { type: 'ip', range: b } }, { one: HELD.allAndLogs!, two: HELD.allAndLogs! });
  return out;
}

/** Hoody accounts, alone and among other sign-ins, by themselves and beside a second group. */
const ACCOUNT_DEFS: Record<string, Def | Def[]> = (() => {
  const any = { type: 'hoody-identity' }, alice = { ...any, users: ['alice'] }, pass = DEFS.password!;
  return { any, listOfOne: [any], passOrAny: [pass, any], anyOrPass: [any, pass], keyOrAny: [DEFS.token!, any], rangeOrAny: [DEFS.ip!, any], aliceOrAny: [alice, any], nobodyNamed: { ...any, users: [] }, passOrNobodyNamed: [pass, { ...any, users: [] }],
    alice, passOrAlice: [pass, alice], admins: { ...any, allow_types: ['admin'] }, passOrAdmins: [pass, { ...any, allow_types: ['admin'] }], ordinary: { ...any, allow_types: ['user'] } };
})();
const ACCOUNT_CELLS: Record<string, Cells> = { everything: { '*': true }, files: { files: true }, refused: { '*': false }, notFiles: { files: false }, noValue: { '*': null }, filesNoValue: { '*': true, files: null } };
function accounts(): Case[] {
  const out: Case[] = [], cells = Object.entries(ACCOUNT_CELLS);
  const beside = Object.entries({ ...ACCOUNT_DEFS, pass: DEFS.password!, range: DEFS.ip!, every: DEFS.every!, token: DEFS.token! });
  for (const dflt of ['allow', 'deny']) for (const [d, def] of Object.entries(ACCOUNT_DEFS)) for (const [c, cell] of cells) {
    out.push({ name: `${dflt} | ${d} ${c}`, project: null, own: { groups: { a: def }, permissions: { a: cell }, default: dflt } });
    for (const [e, second] of beside) for (const [f, other] of cells) {
      out.push({ name: `${dflt} | ${d} ${c} | ${e} ${f}`, project: null, own: { groups: { a: def, b: second }, permissions: { a: cell, b: other }, default: dflt } });
    }
  }
  return out;
}

interface Case { name: string; own: SampleDoc | null; project: SampleDoc | null }
function cases(): Case[] {
  const out: Case[] = [];
  const side = (name: string, dflts: readonly string[], few: boolean): Array<[string, SampleDoc | null]> => [
    ['none', null],
    ...dflts.map((d): [string, SampleDoc] => [d, { groups: {}, permissions: {}, default: d }]),
    ...dflts.flatMap((d) => Object.keys(DEFS).flatMap((def) => Object.keys(CELLS).filter((c) => !few || c !== 'bareHttp')
      .map((c): [string, SampleDoc] => [`${d} ${def} ${c}`, group(name, def, c, d)]))),
  ];
  const owns = side('mine', ['allow', 'deny', 'inherit'], false);
  // The project's group under a name of its own, and under the computer's.
  for (const [a, own] of owns) for (const same of [false, true]) for (const [b, project] of side(same ? 'mine' : 'theirs', ['allow', 'deny'], true)) {
    out.push({ name: `computer: ${a} | project${same ? ' (same name)' : ''}: ${b}`, own, project });
  }
  return out;
}

// ---- what the page says ----

/** What a row says somebody can open, of what is asked: what it names, and with "every (other) program" all but the visit logs,
 *  the programs it says they can't open, and those of which it names a part. */
function saidOf(row: ReturnType<typeof whoRows>[number]): Asked[] | null {
  if (row.can.is === 'unknown') return null;
  if (row.can.is === 'none') return [];
  if (row.can.is === 'all') return [...ASKED];
  const chips = row.can.is === 'some' ? row.can.things.map((x) => ({ id: x.id.replace(/#\d+$/, ''), text: x.text })) : [];
  const not = new Set((row.not ?? []).map((x) => x.id));
  return ASKED.filter((a) => {
    const [program, number] = a.split(':') as [string, string | undefined];
    // "http:8000-8100" and "http:8080" name ports, "Terminal (1)" numbers of a program.
    const own = chips.filter((x) => x.id === program || x.id.startsWith(`${program}:`));
    if (own.some((x) => { const spec = x.id.includes(':') ? x.id.split(':')[1] : /\((.*)\)$/.exec(x.text)?.[1]; return spec === undefined || (!!number && spec.split(', ').some((s) => names(s, Number(number)))); })) return true;
    return own.length === 0 && chips.some((x) => x.id === '*' || x.id === 'other') && a !== 'logs' && !not.has(program);
  });
}

const read = (d: SampleDoc | null): AccessRules => rulesFrom({ data: { groups: {}, permissions: {}, default: 'inherit', ...(d ?? {}), file_version: d ? 1 : 0 } })!;

/** Every false word of the page about one combination; empty when all is true. */
function faults(given: Case, how: 'whole' | 'here' | 'apart'): string[] {
  // A range of the project the API does not tell can't be compared with the computer's: here it is another one. Both read by
  // the page itself: the same one.
  const elsewhere = (d: SampleDoc): SampleDoc => ({ ...d, groups: Object.fromEntries(Object.entries(d.groups ?? {}).map(([n, g]) => [n, g === DEFS.ip ? { type: 'ip', range: '203.0.113.0/24' } : g])) });
  const c = how !== 'here' && given.project ? { ...given, project: elsewhere(given.project) } : given;
  const doc = mergedSample(c.own, c.project);
  const own = read(c.own);
  const here = how === 'here' && c.project ? bothOf(own, rulesFrom({ data: { ...c.project, file_version: 1 } })!) : null;
  if (here) how = 'whole';
  const whole = here ??withOwn(effectiveFrom({ data: { ...effectiveSample(c.own ? { ...c.own, file_version: 1 } : null, c.project) } })!, own);
  const [rules, project, beside]: [AccessRules, 'yes' | 'no', Beside] = how === 'whole' ? [whole, 'no', 'no'] : [own, c.project ? 'yes' : 'no', c.project ? 'may' : 'no'];
  const bad: string[] = [];
  const plain = beside === 'no' && isPlain(rules);
  const nobody = gets(doc, null);
  const groups = Object.keys(doc.groups).filter((g) => !everyone(doc.groups[g] as Def));
  const say = sayWho(rules, modeOf(rules, project), project, { t, name: 'x', ip: null, sites: (m) => (sitesIn(m).length ? 'sites' : '') });
  const key = say.say.split(' ')[0]!;

  // The sentence. `closed`: it says that somebody in no group gets nothing.
  const opened = groups.filter((g) => gets(doc, g).length > 0);
  if (say.unsure === undefined) {
    if (key === 'acc.short.private' && (nobody.length > 0 || opened.length > 0)) bad.push(`says nobody, but ${nobody.length ? 'anybody' : opened} gets in`);
    if (key === 'acc.short.anyone' && nobody.length < ASKED.length - 1) bad.push(`says anyone can open the programs, but anybody gets only ${nobody}`);
    if (key === 'acc.say.anyoneAsks' && nobody.length === 0) bad.push('says anyone, but nobody gets in without a password');
    if (key === 'acc.say.part' && (nobody.length === 0 || nobody.length === ASKED.length)) bad.push(`says a part, but anybody gets ${nobody.length ? 'all' : 'nothing'}`);
    if (['acc.short.ips', 'acc.short.myIp'].includes(key) && nobody.length > 0) bad.push(`says only some, but anybody gets ${nobody}`);
    if (key.startsWith('acc.now.') && nobody.length > 0 && key !== 'acc.now.anyone' && say.sign !== 'web') bad.push(`${key}: anybody gets ${nobody}`);
  } else if (how === 'whole' && say.unsure !== 'acc.say.hidden') bad.push(`not certain although both documents were read: ${say.unsure}`);
  // Rules of another make: nobody is said to be kept out, and that anybody gets in is said.
  if (plain && key === 'acc.say.rules') bad.push('its own rules, but not worked out');
  if (!plain && (key.startsWith('acc.now.') || ['acc.short.private', 'acc.short.ips', 'acc.short.myIp'].includes(key))) bad.push(`${key} of rules it doesn't make`);
  if (how === 'whole' && key === 'acc.say.rules' && nobody.length > 0) bad.push(`keeps quiet that anybody gets ${nobody}`);
  // An address range of the project that is not told is never left out.
  if (how === 'whole' && whole.groups.some((g) => g.rangeHidden && gets(doc, 'theirs').length > 0) && nobody.length === 0 && say.unsure === undefined) bad.push('keeps quiet about ranges of the project');

  // The rows: what each group's says is what somebody in it gets.
  const rows = whoRows(rules, { me: null, from, beside, t });
  const nameOf = (id: string) => { const n = id.replace(/^(group|grant):/, ''); return n.startsWith('\u0000') ? Object.keys(c.project?.groups ?? {})[0] ?? '' : n; };
  const cellsOf = (g: string) => (doc.permissions[g] ?? {}) as Cells;
  const everyNames = Object.keys(doc.groups).filter((g) => everyone(doc.groups[g] as Def));
  // "Everything … except where a password above is asked": the programs those password groups name.
  const gated = new Set(groups.filter((g) => signs(doc.groups[g] as Def).some((d) => d.type === 'password')).flatMap((g) => Object.keys(cellsOf(g)).filter((p) => p !== '*' && !(p === 'http' && isAll(cellsOf(g)[p])) && cellsOf(g)[p] !== false)));
  for (const r of rows) {
    const g = nameOf(r.id);
    const isRest = r.id === 'default';
    if (!isRest && !(g in doc.groups)) continue;
    const real = gets(doc, isRest || everyNames.includes(g) ? null : g);
    if (!plain) {
      if (r.can.is === 'none') bad.push(`${r.who}: says Nothing of rules it doesn't make`);
      // The last row says what holds "where no rule decides otherwise"; a range that matches nobody opens nothing to anybody.
      const opens = isRest || r.line?.includes('acc.who.rangeBad') ? [] : saidOf(r) ?? [];
      const more = opens.filter((a) => !real.includes(a));
      // Only the computer's own rules read: the project's can hold a group of the same name, whose rules count in it.
      const shared = how === 'apart' && g in (c.project?.permissions ?? {});
      if (more.length && !shared) bad.push(`${r.who}: says its rule opens ${more}`);
      continue;
    }
    const excepted = r.can.is === 'all' && r.line?.includes('acc.who.openAsks') ? gated : new Set<string>();
    const said = saidOf(r)?.filter((a) => real.includes(a) || !excepted.has(a.split(':')[0]!));
    if (!said) { bad.push(`${r.who}: can't tell, although these are its own rules`); continue; }
    const more = said.filter((a) => !real.includes(a));
    const less = real.filter((a) => !said.includes(a));
    if (more.length) bad.push(`${r.who}: says ${more} too`);
    if (less.length) bad.push(`${r.who}: leaves out ${less}`);
  }
  // Who gets something has a row, and so has everybody who is let in.
  if (how === 'whole') for (const g of opened) if (!rows.some((r) => nameOf(r.id) === g)) bad.push(`no row for ${g}`);
  // Where ranges hold every address between them, their rows say it.
  if (plain && nobody.length > 0 && !rows.some((r) => (r.id === 'default' || everyNames.includes(nameOf(r.id)) || outside(doc).length > 1) && r.can.is !== 'none')) bad.push('no row says that anybody gets in');
  return bad;
}

const list = (how: 'whole' | 'here' | 'apart', from: Case[] = cases()) => {
  const all = from.filter((c) => how !== 'here' || c.project);
  const wrong = all.flatMap((c) => { const f = faults(c, how); return f.length ? [`${c.name} => ${f.join('; ')}`] : []; });
  // One example of each kind of fault, so that a red run says all that is wrong and not one thing many times.
  const kinds = new Map<string, { n: number; one: string }>();
  for (const w of wrong) { const k = w.replace(/^.* => /, ''); kinds.set(k, { n: (kinds.get(k)?.n ?? 0) + 1, one: kinds.get(k)?.one ?? w }); }
  return { count: all.length, wrong: wrong.length, first: [...kinds.values()].sort((a, b) => b.n - a.n).slice(0, 40).map((k) => `${k.n} x ${k.one}`) };
};
const none = (r: ReturnType<typeof list>) => { if (r.wrong) throw new Error(`${r.wrong} of ${r.count} wrong: ${r.first.join(' ## ')}`); };

describe('Access says what the rules let through', () => {
  it('both documents read as one: the sentence and every row, in every combination', () => {
    const r = list('whole');
    expect(r.count).toBeGreaterThan(10_000);
    none(r);
  }, 300_000);
  it('both documents put together by the page itself: the same', () => {
    const r = list('here');
    expect(r.count).toBeGreaterThan(10_000);
    none(r);
  }, 300_000);
  it('two groups in one document: ranges that hold each other, numbers, port ranges, logs, several sign-ins', () => {
    const r = list('whole', pairs());
    expect(r.count).toBeGreaterThan(15_000);
    none(r);
  }, 300_000);
  it('Hoody accounts, any or named, alone and in a list: the sentence, every row, and what each group gets', () => {
    const all = accounts();
    expect(all.length).toBeGreaterThan(15_000);
    none(list('whole', all));
    const wrong = all.flatMap((c) => {
      const doc = mergedSample(c.own, null), rules = read(c.own);
      return [null, 'a', 'b'].filter((g) => g === null || g in doc.groups).flatMap((g) => (['files', 'agent', 'logs'] as const).flatMap((p) => {
        const real = gets(doc, g).includes(p), said = letsIn(rules, g, p).is === 'all';
        return real === said ? [] : [`${c.name}: ${g ?? 'anybody'} ${p} ${real ? 'left out' : 'said too'}`];
      }));
    });
    expect([wrong.length, wrong.slice(0, 12)]).toEqual([0, []]);
  }, 300_000);
  it('wherever a range lets somebody in, the row names it', () => {
    const ways: Record<string, unknown> = { ...DEFS, ...TWO_DEFS, ...ACCOUNT_DEFS, rangeOrPass: [DEFS.ip!, DEFS.password!], ranges: [DEFS.ip!, { type: 'ip', range: '203.0.113.0/24' }], all: [DEFS.every!, DEFS.ip!] };
    const seen = Object.entries(ways).flatMap(([name, def]) => ['allow', 'deny'].flatMap((dflt) => [true, false].map((opens) => {
      const sample = { groups: { a: def }, permissions: { a: { files: opens } }, default: dflt };
      const row = whoRows(read(sample), { me: null, from, beside: 'no', t }).find((r) => r.id === 'group:a')!, said = `${row.who} ${row.line ?? ''}`;
      const ranges = signs(def as Def).filter((d) => d.type === 'ip' && known(String(d.range))).map((d) => String(d.range));
      const everybody = ranges.some((r) => r.trim().endsWith('/0'));
      // "Connections from" under a row about sign-ins would read as a condition for them: there it is only ever a row's name,
      // but for a group whose rule opens nothing. Nothing says of that one that it needs no sign-in.
      if (opens) expect(row.line ?? '', name).not.toMatch(/^acc\.who\.ip /);
      else expect(row.line ?? '', name).not.toMatch(/^acc\.who\.ipToo /);
      // The same group as the project's: its addresses are not told, only that there are some.
      const theirs = whoRows(effectiveFrom({ data: effectiveSample(null, sample) })!.rules, { me: null, from, beside: 'no', t })[0]!;
      const types = new Set(signs(def as Def).map((d) => d.type)), whose = types.has('hoody-identity') ? 'acc.who.project.identity' : undefined;
      const lines = opens ? ['acc.say.hidden', whose] : [whose, undefined];
      if (ranges.length && !everybody) expect([theirs.who, theirs.line, theirs.also], name).toEqual(types.size > 1 ? ['acc.who.project.mixed', ...lines] : ['acc.who.project.ip', undefined, undefined]);
      return { name, ranges, ok: everybody ? said.includes('acc.who.everyone') : ranges.every((r) => said.includes(r.trim().replace(/\/32$/, ''))) };
    })));
    expect(seen.filter((x) => !x.ok).map((x) => x.name)).toEqual([]);
    expect(seen.filter((x) => x.ranges.length > 0).length).toBeGreaterThan(16);
  });
  it('what this page\'s own buttons make counts as its own, and is said exactly', () => {
    const made = ownForms();
    none(list('whole', made));
    // Not its own: every address held by a list, and everybody let in beside a website or a list of addresses.
    const other = made.filter((c) => !isPlain(read(c.own))).map((c) => c.name);
    expect(other.filter((n) => !n.includes('0.0.0.0/1, 128') && !n.includes('128.0.0.0/1, 0') && !/^allow.*\| (one|addresses|nobody)/.test(n))).toEqual([]);
  }, 300_000);
  it('only the computer\'s own document read, its project has rules: nothing certain that is false', () => {
    none(list('apart'));
  }, 300_000);
});

describe('the answer with both documents', () => {
  it('names no range and no group of the project, and marks them', () => {
    const e = effectiveFrom({ data: effectiveSample({ default: 'inherit', file_version: 4 }, group('office', 'ip', 'everything', 'deny')) })!;
    expect(e.rules.version).toBe(4);
    expect(e.rules.groups).toEqual([{ name: expect.stringContaining('project-'), kind: 'other', theirs: 'unnamed', rangeHidden: true }].map((g) => ({ ...g, kind: 'ip' })));
    expect(e).toMatchObject({ state: 'inForce', project: 'yes' });
  });
  it('an answer that can\'t be read whole says nothing', () => {
    const good = effectiveSample(group('mine', 'password', 'files', 'deny'), null);
    for (const bad of [{}, { ...good, default: 'maybe' }, { ...good, enable_proxy: undefined }, { ...good, groups: [{ name: 'x' }] }, { ...good, project_rules: 'soon' }]) expect(effectiveFrom({ data: bad })).toBeNull();
  });
  it('rules on their way are not said to hold', () => {
    expect(effectiveFrom({ data: { ...effectiveSample(null, group('a', 'ip', 'everything', 'deny')), project_rules: 'on_the_way' } })!.state).toBe('way');
  });
});
