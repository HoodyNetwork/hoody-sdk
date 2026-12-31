// Who may open a program's address, read from the computer's own access rules (the Permissions tab's reads and its one
// reading of them): one choice for the whole computer, and beside it the ports that stay open to everyone. Read only:
// a change is made on the computer's Permissions tab, which holds its versions and its lock.
// A word is a promise, so it says only what the rule does (the same as pages/computers/parts/inside/programs/Who.tsx): an
// internet address lets in everybody behind it, and it is "mine" only when it is the one this person comes from now.
import type { Target } from '@core';
import { useMemo } from 'react';
import { useAccessLock, useAccessRules, useAccessScope, useMyIp, type LockOf } from '../../computers/data';
import { modeOf, sitesIn, type AccessMode } from '../../computers/parts/access.logic';

export type Who = 'everyone' | 'people' | 'peopleAndIps' | 'myIp' | 'oneIp' | 'ips' | 'private' | 'own';

export interface WhoRead {
  /** Undefined while it is read; null where this sign-in cannot read it. */
  of: (port: number) => Who | null | undefined;
}

/** Whether everyone can open this port beside a choice that closes the rest. */
const openBeside = (m: AccessMode, port: number): boolean => sitesIn(m).some((x) => port >= x.port && port <= (x.to ?? x.port));

/** `me`: the internet address this person comes from now; null while it is not known. */
export function whoOf(m: AccessMode, port: number, me: string | null): Who {
  if (openBeside(m, port)) return 'everyone';
  switch (m.kind) {
    case 'anyone': return 'everyone';
    // `open`: people were added, and everybody else is still let in.
    case 'people': return m.open ? 'everyone' : m.myIp ? 'peopleAndIps' : 'people';
    case 'myIp': return me !== null && m.ip === me ? 'myIp' : 'oneIp';
    case 'advanced': return 'own';
    default: return m.kind;
  }
}

export function useWho(target: Target | null, enabled: boolean): WhoRead {
  const id = target?.container.id;
  const rules = useAccessRules(id, enabled);
  const scope = useAccessScope(id, enabled);
  // A change just saved, of its own rules or of its project's, takes some seconds to hold: until then nothing is said, and
  // nothing either while asking whether it holds fails.
  const said = useAccessLock<LockOf>({ id: (enabled && id) || '', project_id: (enabled && target?.project.id) || '' }).rules;
  const lost = said === 'unread';
  const onWay = said === 'way';
  const mode = useMemo(() => (rules.data && scope.data && !onWay && !lost ? modeOf(rules.data, scope.data) : null), [rules.data, scope.data, onWay, lost]);
  const me = useMyIp(enabled && mode?.kind === 'myIp');
  const mine = me.isError ? null : me.data?.ip ?? null;
  const reading = enabled && !!id && !mode && (onWay || rules.isPending || (scope.isPending && !rules.isError));
  // Whose address it is comes a moment later: until then "Checking…", never one word and then another.
  const asking = mode?.kind === 'myIp' && me.isPending && me.fetchStatus !== 'paused';
  return useMemo(() => ({
    of: (port: number) => {
      if (!mode) return reading ? undefined : null;
      const k = whoOf(mode, port, mine);
      return asking && k === 'oneIp' ? undefined : k;
    },
  }), [mode, mine, reading, asking]);
}
