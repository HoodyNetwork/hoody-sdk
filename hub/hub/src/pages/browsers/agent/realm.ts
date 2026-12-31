// The one realm a chat on a computer is made in. Under All realms it is the computer's own; for a computer in several the person
// chooses among them where the task is typed. The choice is kept for this visit only.
import { useComputersAll, useRealms } from '@core';
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { aiRealmOf } from '../../ai/aiRealm';
import { membershipOf } from '../../ai/logic';

export interface ChatRealm {
  /** '' while none is known or chosen. */
  readonly realm: string;
  /** The realms to choose among, only where there is a choice. */
  readonly several: readonly string[];
  readonly pick: (realm: string) => void;
}

const NONE: readonly string[] = [];
const picked = new Map<string, string>();
const subs = new Set<() => void>();
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

/** `selected`: the realm at the top. A realm chosen before counts only while the computer is still in it. */
export function chatRealmOf(selected: string, computer: string, rows: readonly unknown[] | undefined, before: string | undefined): Pick<ChatRealm, 'realm' | 'several'> {
  const own = aiRealmOf(selected, computer, rows);
  if (own !== 'all') return { realm: own, several: NONE };
  const row = rows?.find((r) => !!r && typeof r === 'object' && (r as { id?: unknown }).id === computer);
  const several = membershipOf(row, computer) ?? NONE;
  return { realm: before !== undefined && several.includes(before) ? before : '', several };
}

/** Those on a computer that is not in the chat's realm: the agent's sign-in holds for its realm only, so it can't reach them (403, seen on
 *  hoody.com, 12-30). A computer whose realms are not known is not said. */
export function outsideOf<T extends { readonly computer: { readonly id: string } }>(items: readonly T[], realm: string, rows: readonly unknown[] | undefined): readonly T[] {
  if (!realm || realm === 'global') return [];
  return items.filter(({ computer: { id } }) => {
    const row = rows?.find((r) => !!r && typeof r === 'object' && (r as { id?: unknown }).id === id);
    return membershipOf(row, id)?.includes(realm) === false;
  });
}

/** Only under All realms: with a realm chosen at the top, every computer shown is in it. */
export function useOutside<T extends { readonly computer: { readonly id: string } }>(items: readonly T[], realm: string): readonly T[] {
  const all = useRealms().selected === 'all';
  const { rows } = useComputersAll({ enabled: all });
  return useMemo(() => (all ? outsideOf(items, realm, rows ?? undefined) : []), [all, items, realm, rows]);
}

export function useChatRealm(computer: string): ChatRealm {
  const { selected } = useRealms();
  const { rows } = useComputersAll({ enabled: selected === 'all' });
  const before = useSyncExternalStore(subscribe, () => picked.get(computer));
  const pick = useCallback((realm: string) => { picked.set(computer, realm); for (const f of [...subs]) f(); }, [computer]);
  return useMemo(() => ({ ...chatRealmOf(selected, computer, rows ?? undefined, before), pick }), [selected, computer, rows, before, pick]);
}
