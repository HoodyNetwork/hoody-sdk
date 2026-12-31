// Which access keys can open the vault shown, and the one press that stops one. The list, its rules and the Pause
// are the Keys page's own (same request, same lock, same sender), so a pause sent here is checked and freed there.
import { hostEnv } from '@core';
import { useStrings } from '@kit';
import { useMemo, useState } from 'react';
import { useFreshList, useKeyList, useKeySends, useRealms, useSetEnabled } from '../keys/data';
import { handleOf, normToken, shownState, view, withMakers } from '../keys/logic';
import { PREFIX } from '../keys/share-logic';
import { grantsTransfer } from '../keys/parts/TransferProof';
import { realmName } from '../keys/parts/words.pure';
import type { Key, KeyShown } from '../keys/types';
import { GLOBAL, type Partition } from './logic';
import strings from './strings.en.json';

export interface Reader {
  id: string;
  name: string;
  /** The stored name behind a name of ours, its long ids cut short; shown on hover. */
  stored?: string | undefined;
  handle: string;
  /** Made by the Hoody agent for itself. */
  agent: boolean;
  state: KeyShown;
  usedAt: string | null;
  usedFrom: string | null;
  endsAt: string | null;
  /** What one press may ask for here; null: only the Keys page can change it. */
  press: 'pause' | 'resume' | null;
}

/** Keys with the Vault right that work where these entries live. Global is read outside any realm. */
const opens = (k: Key, partition: Partition): boolean =>
  k.vault && (k.allRealms || (partition === GLOBAL ? k.noRealm : k.realms.includes(partition)));

const RANK: Record<KeyShown, number> = { active: 0, off: 1, paused: 1, expired: 2 };

/** On the web a key the agent made for itself is named by what it is for, as on the Keys page (keys/parts/webName.ts). */
function nameOf(t: ReturnType<typeof useStrings<typeof strings>>, k: Key, realms: ReturnType<typeof useRealms>): string {
  if (hostEnv().browserPage === true) {
    if (k.managed === 'boot') return t(k.name.startsWith('hoody-agent auto term ') ? 'readers.agentTerminal' : 'readers.agent');
    if (k.managed === 'realm' && k.realms.length === 1) return t('readers.agentRealm', { realm: realmName(realms, k.realms[0] as string) });
  }
  return k.name || k.prefix;
}

export function useReaders(partition: Partition) {
  const t = useStrings(strings);
  const realms = useRealms();
  const list = useKeyList();
  const readers = useMemo<Reader[] | undefined>(() => {
    if (!list.data) return undefined;
    const now = Date.now();
    const keys = withMakers(list.data.rows.map((r) => normToken(r, null, now)), list.data.truncated);
    return view(keys, partition === GLOBAL ? undefined : partition).rows
      .filter(({ key }) => opens(key, partition))
      .map(({ key: k, editable }): Reader => {
        const free = editable && k.state !== 'expired' && !k.name.startsWith(PREFIX);
        return {
          id: k.id,
          name: nameOf(t, k, realms),
          stored: k.managed && k.name ? k.name.replace(/\b[0-9a-f]{24}\b/g, (id) => `${id.slice(0, 4)}…${id.slice(-4)}`) : undefined,
          handle: handleOf(k),
          agent: k.managed !== '',
          state: shownState(k),
          usedAt: k.lastUsedAt,
          usedFrom: k.lastUsedIp,
          endsAt: k.endsAt,
          press: !free ? null : k.enabled ? 'pause' : grantsTransfer(k.perms) ? null : 'resume',
        };
      })
      .sort((a, b) => RANK[a.state] - RANK[b.state] || (b.usedAt ?? '').localeCompare(a.usedAt ?? '') || a.name.localeCompare(b.name));
  }, [list.data, partition, realms, t]);
  return { readers, truncated: list.data?.truncated === true, error: list.error, pending: list.isPending, retry: () => void list.refetch() };
}

export type PressEnd = 'busy' | 'pending' | 'failed';

/** Pause or resume one key. `ended`: what a press that did not simply work came to, by key. */
export function useStopReader() {
  const send = useSetEnabled();
  const sends = useKeySends();
  const fresh = useFreshList();
  const [going, setGoing] = useState<ReadonlySet<string>>(new Set());
  const [ended, setEnded] = useState<ReadonlyMap<string, PressEnd>>(new Map());
  const end = (id: string, how: PressEnd | null) =>
    setEnded((m) => {
      const next = new Map(m);
      if (how) next.set(id, how);
      else next.delete(id);
      return next;
    });
  const press = async (r: Reader): Promise<void> => {
    if (!r.press || going.has(r.id)) return;
    // As on Keys: nothing is sent while an edit of the key is on its way or held.
    if (sends.edit || sends.heldNow(r.id).edit) {
      end(r.id, 'busy');
      return;
    }
    end(r.id, null);
    setGoing((s) => new Set(s).add(r.id));
    try {
      const c = await send({ id: r.id, on: r.press === 'resume' });
      if (c.outcome === 'done') await fresh();
      else if (!c.cancelled) end(r.id, c.outcome === 'pending' ? 'pending' : 'failed');
    } finally {
      setGoing((s) => {
        const next = new Set(s);
        next.delete(r.id);
        return next;
      });
    }
  };
  return { press, going, ended };
}
