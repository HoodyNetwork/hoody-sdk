// fixtures.edge.model.ts: a stand-in for the proxy in front of a computer, for fixtures and tests only: who a pair of rules
// documents (the project's and the computer's) lets into which program. It follows the published description of the rules
// (docs.hoody.com, Proxy permissions) and nothing else: it proves what the Hub does with such an answer, never what the real
// proxy answers.
//
// What it follows:
//   - The two documents merge: groups add up, and a computer's group of the same name takes the project's place. A group's
//     programs merge one by one, the computer's rule first. The computer's default and switch win where it sets them.
//   - Addresses switched off: 403, before any group is looked at.
//   - A password group asks (401) at every program it has a rule for that is not "refused", from whoever is in no group that
//     may open it. A group with no rule at all asks nowhere and opens nothing.
//   - Whoever is in no group gets the default: in, or 403.
//   - "*" covers every program without a rule of its own, except logs. http and https open only the ports they name.
export interface EdgeGroup { type: string; username?: string; password?: string; header?: string; value?: string; range?: string }
export type EdgeCell = boolean | number | string | readonly number[];
export interface EdgeDoc {
  groups: Record<string, EdgeGroup>;
  permissions: Record<string, Record<string, EdgeCell>>;
  default: 'allow' | 'deny' | 'inherit';
  enable_proxy?: boolean;
  file_version: number;
}
export type EdgeSaysOf = 'in' | 'asks' | 'denied';
export interface EdgeCaller { readonly user?: string; readonly password?: string; readonly headers?: Readonly<Record<string, string>>; readonly ip?: string }

/** A document that changes nothing. */
export const noRules = (): EdgeDoc => ({ groups: {}, permissions: {}, default: 'inherit', file_version: 0 });

const LONG: Readonly<Record<string, string>> = { n: 'notifications', t: 'terminal' };
/** The name a rule uses for the program of a host label ("n-1601": notifications, instance 1601). */
export function ruleProgram(label: string): { program: string; index: number } {
  const at = label.lastIndexOf('-'), slug = label.slice(0, at);
  return { program: LONG[slug] ?? slug, index: Number(label.slice(at + 1)) };
}

function opens(cell: EdgeCell | undefined, index: number): boolean {
  if (cell === undefined || cell === false) return false;
  if (cell === true || cell === '*') return true;
  if (typeof cell === 'number') return cell === index;
  if (typeof cell === 'string') {
    const m = /^(\d+)-(\d+)$/.exec(cell);
    return m !== null && index >= Number(m[1]) && index <= Number(m[2]);
  }
  return cell.includes(index);
}

export function mergeRules(project: EdgeDoc | null, own: EdgeDoc | null): EdgeDoc {
  const p = project ?? noRules(), c = own ?? noRules();
  const permissions: EdgeDoc['permissions'] = {};
  for (const g of new Set([...Object.keys(p.permissions), ...Object.keys(c.permissions)])) permissions[g] = { ...p.permissions[g], ...c.permissions[g] };
  const allows = project === null || p.default !== 'deny';
  return {
    groups: { ...p.groups, ...c.groups }, permissions,
    default: c.default === 'inherit' ? (allows ? 'allow' : 'deny') : c.default,
    enable_proxy: c.enable_proxy ?? p.enable_proxy ?? true,
    file_version: 0,
  };
}

function isIn(g: EdgeGroup, who: EdgeCaller): boolean {
  if (g.type === 'password') return who.user !== undefined && who.user === g.username && who.password === g.password;
  if (g.type === 'token') return g.header !== undefined && g.value !== undefined && who.headers?.[g.header.toLowerCase()] === g.value;
  if (g.type === 'ip') return who.ip !== undefined && (g.range === `${who.ip}/32` || g.range === '0.0.0.0/0');
  return false;
}

/** What the stand-in says to one caller about one program ("files-1"). */
export function edgeDecides(rules: EdgeDoc, label: string, who: EdgeCaller): EdgeSaysOf {
  if (rules.enable_proxy === false) return 'denied';
  const { program, index } = ruleProgram(label);
  const cellOf = (g: string): EdgeCell | undefined => rules.permissions[g]?.[program] ?? (program === 'logs' ? undefined : rules.permissions[g]?.['*']);
  let member = false, asks = false;
  for (const [name, g] of Object.entries(rules.groups)) {
    const cell = cellOf(name);
    if (isIn(g, who)) {
      if (opens(cell, index)) return 'in';
      if (cell !== undefined) member = true;
    } else if (g.type === 'password' && cell !== undefined && cell !== false) asks = true;
  }
  if (member) return 'denied';
  if (asks) return 'asks';
  return rules.default === 'allow' ? 'in' : 'denied';
}

/** The login of a Basic header, or none. */
export function callerOf(authorization: string | null | undefined, headers?: Readonly<Record<string, string>>): EdgeCaller {
  const m = /^Basic (.+)$/.exec(authorization ?? '');
  const at = m ? new TextDecoder().decode(Uint8Array.from(atob(m[1]!), (c) => c.charCodeAt(0))) : '';
  const cut = at.indexOf(':');
  return { ...(cut >= 0 ? { user: at.slice(0, cut), password: at.slice(cut + 1) } : {}), ...(headers ? { headers } : {}) };
}
