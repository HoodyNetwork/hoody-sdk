// access-doc.ts: a document of access rules (who can open the programs of a computer, or of a project's computers), read
// into a shape with no secret in it, and the two routes that answer one. The Computers page's drawers and core's own
// question "do these rules keep this Hub out" (shut-out.ts) read it here, so both say the same about one document.
//
// Contract, in plain words:
//   - rulesFrom(answer): the document's version, its groups (name and kind; an IP group keeps its range, every
//     other credential is dropped; of Hoody accounts only whether any will do, or how many are named), what each group may open, the default, whether the proxy is switched off,
//     and how many hooks it has. null when the answer is not a document. Group names are the author's text: whoever shows
//     one masks it like any id (a name may be a 24-hex id).
//   - A grant: true or '*' is every instance; a number, a list or a "start-end" range is some (http and https
//     take ports only); false or an empty list is none; any other value is unknown, never shown as denied.
import { defineRoute } from './routes';
import { recordOrNull as rec } from './shape';

/** A computer's own rules, and a project's. Both answers hold credentials: read them through rulesFrom only. */
export const accessRulesRoute = defineRoute({ method: 'GET', path: '/computers/:id/proxy/permissions', scope: 'realm', secret: true });
export const projectRulesRoute = defineRoute({ method: 'GET', path: '/projects/:pid/proxy/permissions', scope: 'base', secret: true });

/** Every IPv4 address, as one range: a group of it lets everyone in. */
export const EVERYONE_RANGE = '0.0.0.0/0';

/** What one group may open: every instance of a program, none, or some (by number). */
export interface Grant {
  program: string;
  rule: 'all' | 'none' | 'some' | 'unknown';
  /** 'some': which instances or ports, as written ("1, 2", "8080", "8000-8100"). Numbers only, never a credential. */
  spec?: string;
  /** 'none', written as something else than "false" (an empty list, "*" for the logs): it opens nothing, and a password
   *  group's still asks everybody else for its password. */
  empty?: true;
  /** 'unknown', named without a value (null). */
  unset?: true;
}

/** One way into a group. */
export type SignIn = 'ip' | 'password' | 'jwt' | 'token' | 'identity' | 'other';

export interface AccessRules {
  /** file_version: the write's If-Match is `file:v<version>`. 0 before the first write. */
  version: number;
  /** The document's project id (a write must name it); null when the answer has none. Never shown. */
  project: string | null;
  groups: Array<{ name: string; kind: SignIn | 'mixed'; range?: string; /** 'mixed': the kinds of its sign-ins, each once. */ ways?: SignIn[]; /** 'mixed': none of its sign-ins is a password. */ noPassword?: true; /** 'mixed': the address ranges among its sign-ins. */ ranges?: string[]; /** 'mixed': address ranges and nothing else. */ rangeOnly?: true; /** It, or one of its sign-ins, takes every Hoody account. */ anyAccount?: true; /** It takes the account of any administrator. */ anyAdmin?: true; /** How many Hoody accounts it names. */ accounts?: number; /** Whose Hoody accounts count is not told (UNTOLD_ACCOUNT). */ untold?: true; /** Only in both documents as one (access.effective.ts): the project's group, and whether its name is told. */ theirs?: 'named' | 'unnamed'; /** Address ranges of the project that are not told: of any size. */ rangeHidden?: true }>;
  grants: Array<{ group: string; programs: Grant[] }>;
  /** default 'allow' (true), 'deny' (false); null when 'inherit', missing or unknown. */
  allowByDefault: boolean | null;
  /** default 'inherit': the computer uses its project's, so with no project rules it lets everyone in (defaultOf). */
  inherits?: boolean;
  proxyOff: boolean;
  /** enable_proxy as stored: true, false, or null when the computer does not set it (its project's value applies). */
  proxy: boolean | null;
  hooks: number;
  /** The rules as read are saved and not in force at the computer's addresses yet (stillOnWay). Only on a computer's own
   *  read, and only while it holds: a settled document has no such field. */
  onWay?: true;
}

const KINDS = ['ip', 'password', 'jwt', 'token'] as const;

export type Span = [number, number];
/** The first and the last address of an IPv4 range, as numbers, read as the proxy reads it: spaces around it are left out, a
 *  number with a leading zero is none, IPv6 neither. Null: the range matches nobody. */
export function spanOf(range: unknown): Span | null {
  const m = typeof range === 'string' ? /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\/(3[0-2]|[12]?[0-9]))?$/.exec(range.trim()) : null;
  const parts = m ? m.slice(1, 5) : [];
  if (!m || parts.some((x) => (x.length > 1 && x.startsWith('0')) || Number(x) > 255)) return null;
  const size = 2 ** (32 - Number(m[5] ?? 32));
  const at = parts.reduce((n, x) => n * 256 + Number(x), 0);
  const first = at - (at % size);
  return [first, first + size - 1];
}
/** An IPv4 range ending in /0 holds every address, whatever stands before it ("10.0.0.0/0"). */
const everyAddress = (range: unknown): boolean => { const s = spanOf(range); return !!s && s[0] === 0 && s[1] === 2 ** 32 - 1; };

/** The ranges among several sign-ins, those of every address aside. */
function rangesOf(g: readonly unknown[]): { ranges?: string[]; rangeOnly?: true } {
  const ranges = g.flatMap((x) => { const d = rec(x); return d?.type === 'ip' && typeof d.range === 'string' && !everyAddress(d.range) ? [d.range] : []; });
  return ranges.length ? { ranges, ...(g.every((x) => rec(x)?.type === 'ip') ? { rangeOnly: true as const } : {}) } : {};
}

const signInOf = (one: Record<string, unknown> | null): SignIn =>
  one?.type === 'hoody-identity' ? 'identity' : (KINDS as readonly unknown[]).includes(one?.type) ? (one!.type as SignIn) : 'other';

/** Stands in `users` where whose accounts count is not told (access.effective.ts): no account has this name. */
export const UNTOLD_ACCOUNT = '\u0000untold';
/** Whose Hoody accounts the sign-ins take, as the proxy decides it: no `users`, or an empty list, is every account, unless
 *  `allow_types` leaves out ordinary ones ("user") or administrators ("admin"). A field of another form lets nobody in. */
function accountsOf(signIns: readonly unknown[]): { anyAccount?: true; anyAdmin?: true; accounts?: number; untold?: true } {
  const ids = signIns.flatMap((x) => { const d = rec(x); return d && signInOf(d) === 'identity' ? [d] : []; });
  const any = (type: 'user' | 'admin') => ids.some((d) => (d.users === undefined || (Array.isArray(d.users) && d.users.length === 0)) && (d.allow_types === undefined || (Array.isArray(d.allow_types) && d.allow_types.includes(type))));
  const named = new Set<unknown>(ids.flatMap((d) => (Array.isArray(d.users) ? d.users as unknown[] : [])));
  const untold = named.delete(UNTOLD_ACCOUNT);
  return { ...(any('user') ? { anyAccount: true } : {}), ...(any('admin') ? { anyAdmin: true } : {}), ...(named.size ? { accounts: named.size } : {}), ...(untold ? { untold } : {}) };
}

function grantOf(v: unknown): Grant['rule'] {
  if (v === true || v === '*') return 'all';
  if (v === false || (Array.isArray(v) && v.length === 0)) return 'none';
  if ((typeof v === 'number' && Number.isInteger(v)) || Array.isArray(v) || (typeof v === 'string' && /^\d+-\d+$/.test(v))) return 'some';
  return 'unknown';
}

/** The document in an answer, with no credential kept; null when there is none. */
export function rulesFrom(answer: unknown): AccessRules | null {
  const d = rec(rec(answer)?.data);
  if (!d) return null;
  const version = typeof d.file_version === 'number' && Number.isInteger(d.file_version) && d.file_version >= 0 ? d.file_version : null;
  if (version === null) return null;
  const groups: AccessRules['groups'] = Object.entries(rec(d.groups) ?? {}).map(([name, g]) => {
    const one = rec(g);
    // Several sign-ins in one group: any of them is enough, so one address entry of everyone makes it everyone's.
    if (!one) return Array.isArray(g) ? { name, kind: 'mixed', ways: [...new Set(g.map((x) => signInOf(rec(x))))], ...accountsOf(g), ...(g.some((x) => rec(x)?.type === 'ip' && everyAddress(rec(x)?.range)) ? { range: EVERYONE_RANGE } : {}), ...(g.some((x) => rec(x)?.type === 'password') ? {} : { noPassword: true as const }), ...rangesOf(g) } : { name, kind: 'other' };
    const kind = signInOf(one);
    return kind === 'ip' && typeof one.range === 'string' ? { name, kind, range: everyAddress(one.range) ? EVERYONE_RANGE : one.range } : { name, kind, ...accountsOf([one]) };
  });
  const grants = Object.entries(rec(d.permissions) ?? {}).map(([group, p]) => ({
    group,
    programs: Object.entries(rec(p) ?? {}).map(([program, v]) => {
      // Only a plain "true" opens the visit logs.
      const rule = program === 'logs' && v !== true ? 'none' : grantOf(v);
      const nums = Array.isArray(v) ? v.every((x) => typeof x === 'number' && Number.isInteger(x)) : true;
      return rule === 'some' && nums ? { program, rule, spec: Array.isArray(v) ? v.join(', ') : String(v) } : { program, rule, ...(rule === 'none' && v !== false && v !== null ? { empty: true as const } : {}), ...(v === null ? { unset: true as const } : {}) };
    }),
  }));
  const hooks = Object.values(rec(d.hooks) ?? {}).reduce<number>((n, h) => n + (Array.isArray(h) ? h.length : 1), 0);
  return {
    version,
    project: typeof d.project === 'string' && /^[0-9a-f]{24}$/.test(d.project) ? d.project : null,
    groups,
    grants,
    allowByDefault: d.default === 'allow' ? true : d.default === 'deny' ? false : null,
    ...(d.default === 'inherit' ? { inherits: true } : {}),
    proxyOff: d.enable_proxy === false,
    proxy: typeof d.enable_proxy === 'boolean' ? d.enable_proxy : null,
    hooks,
  };
}
