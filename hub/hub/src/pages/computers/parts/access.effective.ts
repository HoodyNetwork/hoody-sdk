// The rules that apply to one computer, its own and its project's put together (GET /computers/:id/proxy/permissions/effective),
// as the same AccessRules shape a document of its own is read into: with it the page says who gets in, also where the
// project has rules, and not only that it can't tell.
//
//   - The API puts the two together as the proxy does. It tells no secret, and of the project's groups neither the name
//     (unless the computer uses the same one) nor the address range. Such a group is `theirs`; its range is `rangeHidden`.
//   - A hidden range may be of any size, so it is never said to be small, and never read as closed.
//   - What it answers is only for showing. The choices are still made and written on the computer's own document.
import { UNTOLD_ACCOUNT } from '@core';
import type { AccessRules } from './access.logic';
import { rulesFrom } from './access.logic';
import { EVERYONE_RANGE } from './access.sites';

type Raw = Record<string, unknown>;
const rec = (v: unknown): Raw | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : null);

/** With what the computer's own document says of its own groups: that names whose accounts count and which addresses. */
export function withOwn(e: Effective, own: AccessRules): AccessRules {
  return { ...e.rules, groups: e.rules.groups.map((g) => (g.theirs ? g : own.groups.find((o) => o.name === g.name) ?? g)) };
}

/** Both documents as one, put together here as the proxy does it, for a sign-in that may read the project's: then its groups
 *  have their names and ranges. A group of the computer's replaces the project's of the same name; rules add up per group; the
 *  computer's default and switch win when it sets them; a project without a readable default lets nobody else in. */
export function bothOf(own: AccessRules, project: AccessRules): AccessRules {
  const mine = new Set(own.groups.map((g) => g.name));
  const names = [...new Set([...project.grants, ...own.grants].map((g) => g.group))];
  const cells = (r: AccessRules, group: string) => r.grants.find((g) => g.group === group)?.programs ?? [];
  return {
    ...own,
    groups: [...project.groups.filter((g) => !mine.has(g.name)).map((g) => ({ ...g, theirs: 'named' as const })), ...own.groups],
    grants: names.map((group) => {
      const wins = cells(own, group);
      return { group, programs: [...cells(project, group).filter((p) => !wins.some((w) => w.program === p.program)), ...wins] };
    }),
    allowByDefault: own.inherits ? project.allowByDefault === true : own.allowByDefault,
    inherits: false,
    proxyOff: own.proxy === null ? project.proxyOff : own.proxyOff,
  };
}

export interface Effective {
  /** Both documents as one. `version` is the computer's own document's. */
  rules: AccessRules;
  /** 'way': one of the two is saved and not in force yet (or nothing brings it), so older rules may still hold. */
  state: 'inForce' | 'way';
  /** Whether the project has rules at all. */
  project: 'yes' | 'no';
}

const STATES: readonly unknown[] = ['none', 'in_force', 'on_the_way', 'not_in_force'];

/** The answer as rules; null when it is not one, or when any part of it can't be read: then nothing is said from it. */
export function effectiveFrom(answer: unknown): Effective | null {
  const d = rec(rec(answer)?.data);
  if (!d || !Array.isArray(d.groups) || typeof d.enable_proxy !== 'boolean' || (d.default !== 'allow' && d.default !== 'deny')) return null;
  if (!STATES.includes(d.computer_rules) || !STATES.includes(d.project_rules)) return null;
  const groups: Raw = {};
  const permissions: Raw = {};
  const theirs = new Map<string, { named: boolean; rangeHidden: boolean }>();
  for (const [i, one] of d.groups.entries()) {
    const g = rec(one);
    const cells = rec(g?.permissions);
    if (!g || !cells || !Array.isArray(g.methods) || (g.name !== null && typeof g.name !== 'string')) return null;
    const methods = g.methods.map(rec);
    if (methods.some((m) => m === null || typeof m.type !== 'string')) return null;
    // A name no document can hold twice: a group without a name gets one of its own.
    const name = typeof g.name === 'string' ? g.name : `\u0000project-${i}`;
    const defs = methods.map((m) => (m!.type === 'ip' ? { type: 'ip', ...(m!.everyone === true ? { range: EVERYONE_RANGE } : typeof m!.range === 'string' ? { range: m!.range } : {}) }
      // Whose accounts count is not told: never "every account".
      : m!.type === 'hoody-identity' ? { type: m!.type, users: [UNTOLD_ACCOUNT] } : { type: m!.type }));
    // A name with permissions and no way in: nobody is in it.
    if (defs.length) groups[name] = defs.length === 1 ? defs[0] : defs;
    permissions[name] = cells;
    if (g.source === 'project') theirs.set(name, { named: g.name !== null, rangeHidden: methods.some((m) => m!.range_hidden === true && m!.everyone !== true) });
  }
  const rules = rulesFrom({ data: { file_version: d.file_version, default: d.default, enable_proxy: d.enable_proxy, groups, permissions } });
  if (!rules) return null;
  const marked = rules.groups.map((g) => {
    const p = theirs.get(g.name);
    return p ? { ...g, theirs: p.named ? 'named' as const : 'unnamed' as const, ...(p.rangeHidden ? { rangeHidden: true as const } : {}) } : g;
  });
  const settled = (s: unknown) => s === 'none' || s === 'in_force';
  return { rules: { ...rules, groups: marked }, state: settled(d.computer_rules) && settled(d.project_rules) ? 'inForce' : 'way', project: d.project_rules === 'none' ? 'no' : 'yes' };
}
