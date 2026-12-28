// Computer firewall: the Hoody API's firewall routes and their core table, apart from data.ts.
// Changes are sent once and never retried: a lost answer is held until a fresh read of the computer's rules
// proves it (parts/Firewall.logic.ts *Proved) or its sender dismisses that hold after a warning.
// One lock for every firewall change of a computer; the lock key adds the rule, so changes of different rules can
// run side by side while a second change of the same rule waits. A reset names no rule and the page lets it go only
// while nothing is held on that computer (and nothing else while a reset is held).
import { coreSource, defineQuery, defineRoute, type SourceTable } from '@core';
import { addProved, matchBodyOf, listOf, exactKey, removeProved, resetProved, ruleKey, shapeKey, toggleProved, type FwList, type FwRule, type RuleState } from './parts/Firewall.logic';
import { networkSetOf, networkSettingOf, type NetworkSet, type NetworkSetting, type SettingRead } from './parts/NetworkSetting.logic';

const RULE_BODY = ['action', 'protocol', 'description', 'destination_port', 'source_port', 'state', 'icmp_type', 'icmp_code'] as const;

export const firewallRoutes = {
  rules: defineRoute({ method: 'GET', path: '/computers/:id/firewall/rules', scope: 'realm' }),
  reset: defineRoute({ method: 'POST', path: '/computers/:id/firewall/reset', scope: 'realm' }),
  addIn: defineRoute({ method: 'POST', path: '/computers/:id/firewall/ingress', scope: 'realm', body: [...RULE_BODY, 'source'] }),
  addOut: defineRoute({ method: 'POST', path: '/computers/:id/firewall/egress', scope: 'realm', body: [...RULE_BODY, 'destination'] }),
  removeIn: defineRoute({ method: 'DELETE', path: '/computers/:id/firewall/ingress', scope: 'realm', body: [...RULE_BODY, 'source'] }),
  removeOut: defineRoute({ method: 'DELETE', path: '/computers/:id/firewall/egress', scope: 'realm', body: [...RULE_BODY, 'destination'] }),
  toggleIn: defineRoute({ method: 'PATCH', path: '/computers/:id/firewall/ingress', scope: 'realm', body: [...RULE_BODY, 'source'] }),
  toggleOut: defineRoute({ method: 'PATCH', path: '/computers/:id/firewall/egress', scope: 'realm', body: [...RULE_BODY, 'destination'] }),
};

/** The computer's own network setting (a proxy for all its traffic, or a block of it), which stands apart from the firewall.
 *  Read only, for what the Network tab says about internet access. */
export const networkSettingRoute = defineRoute({ method: 'GET', path: '/computers/:id/network', scope: 'realm' });

export const FW_LOCK = 'computer.firewall';

export interface FwVars { computer: string }
export interface RuleVars extends FwVars { rule: FwRule }
export interface ToggleVars extends RuleVars { state: RuleState }

const add = (dir: 'ingress' | 'egress') => ({
  route: dir === 'ingress' ? firewallRoutes.addIn : firewallRoutes.addOut,
  input: (v: RuleVars) => {
    const { direction: _d, ...body } = v.rule;
    return { params: { id: v.computer }, body };
  },
  reads: ['fwRules'],
  lock: FW_LOCK,
  // A computer is the same computer in every realm view: a lost send shows, and keeps every change of it off, in each.
  acrossRealms: true,
  lockKey: (v: RuleVars) => ({ computer: v.computer, key: ruleKey(v.rule) }),
  identity: (v: RuleVars) => ({ computer: v.computer, act: 'add', key: exactKey(v.rule), rule: v.rule }),
  // The answer's warnings (a rule covering Hoody kit ports) reach the page; nothing else of it is kept.
  select: (raw: unknown) => {
    const w = (raw as { warnings?: unknown })?.warnings;
    return { warnings: Array.isArray(w) ? w : [] };
  },
  proves: addProved,
});
const remove = (dir: 'ingress' | 'egress') => ({
  route: dir === 'ingress' ? firewallRoutes.removeIn : firewallRoutes.removeOut,
  input: (v: RuleVars) => ({ params: { id: v.computer }, body: matchBodyOf(v.rule) }),
  reads: ['fwRules'],
  lock: FW_LOCK,
  // A computer is the same computer in every realm view: a lost send shows, and keeps every change of it off, in each.
  acrossRealms: true,
  lockKey: (v: RuleVars) => ({ computer: v.computer, key: ruleKey(v.rule) }),
  identity: (v: RuleVars) => ({ computer: v.computer, act: 'remove', key: exactKey(v.rule), rule: v.rule }),
  select: () => undefined,
  proves: removeProved,
});
const toggle = (dir: 'ingress' | 'egress') => ({
  route: dir === 'ingress' ? firewallRoutes.toggleIn : firewallRoutes.toggleOut,
  // The rule's fields name it; `state` is the new one (the host does not pick the rule by state on a switch).
  input: (v: ToggleVars) => ({ params: { id: v.computer }, body: { ...matchBodyOf(v.rule), state: v.state } }),
  reads: ['fwRules'],
  lock: FW_LOCK,
  // A computer is the same computer in every realm view: a lost send shows, and keeps every change of it off, in each.
  acrossRealms: true,
  lockKey: (v: ToggleVars) => ({ computer: v.computer, key: ruleKey(v.rule) }),
  identity: (v: ToggleVars) => ({ computer: v.computer, act: 'toggle', shape: shapeKey(v.rule), from: v.rule.state, state: v.state, rule: v.rule }),
  select: () => undefined,
  proves: toggleProved,
});

export const firewallTable: SourceTable = {
  reads: {
    fwRules: {
      route: firewallRoutes.rules,
      input: (p: FwVars) => ({ params: { id: p.computer } }),
      select: (raw, p: FwVars): FwList => {
        const l = listOf(raw, p.computer);
        if (!l) throw new Error('FIREWALL_UNREADABLE');
        return l;
      },
      staleTime: 0,
    },
    networkSetting: {
      route: networkSettingRoute,
      input: (p: FwVars) => ({ params: { id: p.computer } }),
      select: (raw, p: FwVars): NetworkSetting => {
        const n = networkSettingOf(raw, p.computer);
        if (!n) throw new Error('NETWORK_SETTING_UNREADABLE');
        return n;
      },
      staleTime: 0,
    },
    networkSet: {
      route: networkSettingRoute,
      input: (p: FwVars) => ({ params: { id: p.computer } }),
      select: (raw, p: FwVars): NetworkSet => {
        const set = networkSetOf(raw, p.computer);
        if (set === null) throw new Error('NETWORK_SETTING_UNREADABLE');
        return { computer: p.computer, set };
      },
      staleTime: 0,
    },
  },
  changes: {
    fwAddIn: add('ingress'),
    fwAddOut: add('egress'),
    fwRemoveIn: remove('ingress'),
    fwRemoveOut: remove('egress'),
    fwToggleIn: toggle('ingress'),
    fwToggleOut: toggle('egress'),
    fwReset: {
      route: firewallRoutes.reset,
      input: (v: FwVars) => ({ params: { id: v.computer } }),
      reads: ['fwRules'],
      lock: FW_LOCK,
      // As the rule changes: one computer's hold in every realm view.
      acrossRealms: true,
      lockKey: (v: FwVars) => ({ computer: v.computer, key: 'reset' }),
      identity: (v: FwVars) => ({ computer: v.computer, act: 'reset' }),
      select: () => undefined,
      proves: resetProved,
    },
  },
};

const source = coreSource('computers', firewallTable);
export const firewallSource = source;
export const useFirewall = (computer: string, enabled: boolean) => source.useQuery<FwList, FwVars>('fwRules', { computer }, { enabled: enabled && !!computer });
const rulesQ = defineQuery<unknown, unknown, FwVars>(firewallRoutes.rules, { input: (p) => ({ params: { id: p.computer } }) });
/** A computer's rules read now, by no section: for a change of several steps whose section went away between two of them (a
 *  section's own read is cancelled with it). Undefined when the read did not answer or is no list of rules. */
export async function readRules(computer: string): Promise<FwList | undefined> {
  const got = await rulesQ.readFresh({ computer }, { own: true }).catch(() => null);
  return (got && listOf(got.data, computer)) ?? undefined;
}
/** Whether the computer's network setting blocks its outgoing traffic, as far as it is known, and a new read of it. A failed read
 *  proves nothing: what was read before may be old. */
export function useNetworkSetting(computer: string, enabled = true): { setting: SettingRead; busy: boolean; again: () => void } {
  const q = source.useQuery<NetworkSetting, FwVars>('networkSetting', { computer }, { enabled: enabled && !!computer });
  const read = q.data?.computer === computer ? q.data : undefined;
  const setting = q.isError ? 'unread' : read ? (read.blocks ? 'blocks' : 'open') : q.fetchStatus === 'paused' ? 'unread' : 'reading';
  return { setting, busy: q.isFetching, again: () => void q.refetch() };
}
/** Whether the computer has a network setting at all, on or stopped. `unknown` = the read failed, can't be made (offline) or does
 *  not tell. Only an answer read since the form named this computer counts: a setting made elsewhere after an earlier read
 *  would be missed. */
export function useNetworkSet(computer: string): 'set' | 'none' | 'reading' | 'unknown' {
  const q = source.useQuery<NetworkSet, FwVars>('networkSet', { computer }, { enabled: !!computer });
  if (!q.isFetchedAfterMount) return q.fetchStatus === 'paused' ? 'unknown' : 'reading';
  if (q.isError || q.data?.computer !== computer) return 'unknown';
  return q.data.set ? 'set' : 'none';
}
export const useAddRule = (dir: 'ingress' | 'egress') => source.useMutation<{ warnings: unknown[] } | undefined, RuleVars>(dir === 'ingress' ? 'fwAddIn' : 'fwAddOut');
export const useRemoveRule = (dir: 'ingress' | 'egress') => source.useMutation<unknown, RuleVars>(dir === 'ingress' ? 'fwRemoveIn' : 'fwRemoveOut');
export const useToggleRule = (dir: 'ingress' | 'egress') => source.useMutation<unknown, ToggleVars>(dir === 'ingress' ? 'fwToggleIn' : 'fwToggleOut');
export const useResetFirewall = () => source.useMutation<unknown, FwVars>('fwReset');
