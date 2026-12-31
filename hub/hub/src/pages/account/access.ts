// Everyone and everything with a key to the account: the access keys, last used first, and the people a realm is shared
// with; and the one press that pauses or resumes a key. The list, its rules and the send are the Keys page's own (same
// request, same lock), so a pause sent here is checked and freed there.
import { useStrings } from '@kit';
import { useMemo, useState } from 'react';
import { useExpiryNow, useFreshList, useKeyList, useKeySends, useRealm, useRealms, useSetEnabled, useTemplates } from '../keys/data';
import { catalogue, endsNear,handleOf, normToken, shownState, view, withMakers } from '../keys/logic';
import { grantsTransfer } from '../keys/parts/TransferProof';
import { shownName, storedName } from '../keys/parts/webName';
import { PREFIX, isShareRow, whoOf } from '../keys/share-logic';
import keyStrings from '../keys/strings.en.json';
import type { Key, KeyShown } from '../keys/types';

export interface AccessKey {
  id: string;
  name: string;
  /** The stored name behind a name of ours, shown on hover. */
  stored?: string | undefined;
  handle: string;
  /** Made by the Hoody agent for itself. */
  agent: boolean;
  state: KeyShown;
  usedAt: string | null;
  /** Can't be changed in the realm shown. */
  elsewhere: boolean;
  /** What one press may ask for here; null: only the Keys page can change it. */
  press: 'pause' | 'resume' | null;
  /** full: every right, in every realm. part: fewer rights or some realms only. unknown: the rights could not be read. */
  reach: 'full' | 'part' | 'unknown';
  /** What its rights are, for the Keys page's own words. */
  access: Key['access'];
  /** The realms it works in, by name; null: all of them. */
  realms: readonly string[] | null;
  /** It works from some addresses only. */
  limited: boolean;
  endsAt: string | null;
  endsSoon: boolean;
}

export interface SharedWith {
  id: string;
  /** Who it was made for; null: no name was given. */
  who: string | null;
  realms: readonly string[] | null;
  endsAt: string | null;
  endsSoon: boolean;
  paused: boolean;
}

const RANK: Record<KeyShown, number> = { active: 0, off: 1, paused: 1, expired: 2 };

export function useAccessKeys() {
  const tk = useStrings(keyStrings);
  const list = useKeyList();
  const templates = useTemplates();
  const realms = useRealms();
  const { realm, showAll } = useRealm();
  const now = useExpiryNow(list.data?.rows);
  const cat = useMemo(() => (templates.data ? catalogue(templates.data) : null), [templates.data]);
  const keys = useMemo<AccessKey[] | undefined>(() => {
    if (!list.data) return undefined;
    const all = withMakers(list.data.rows.map((r) => normToken(r, cat, now)), list.data.truncated);
    // The account's keys of every realm; one that can't be changed in the realm shown has no button (the Keys page's rule).
    const free = new Set(view(all, realm).rows.filter((r) => r.editable).map((r) => r.key.id));
    return all
      // Shared access is a link for a person: it is listed apart (`shared`).
      .filter((k) => !k.name.startsWith(PREFIX))
      .map((k): AccessKey => ({
        id: k.id,
        name: k.name ? shownName(tk, k, realms) : k.prefix,
        stored: storedName(k),
        handle: handleOf(k),
        agent: k.managed !== '',
        state: shownState(k),
        usedAt: k.lastUsedAt,
        elsewhere: !free.has(k.id),
        press: !free.has(k.id) || k.state === 'expired' ? null : k.enabled ? 'pause' : grantsTransfer(k.perms) ? null : 'resume',
        reach: !k.access ? 'unknown' : k.access.full && k.allRealms ? 'full' : 'part',
        access: k.access,
        realms: k.allRealms ? null : k.realms.map((id) => realmName(realms, id)),
        limited: k.ips.length > 0,
        endsAt: k.endsAt,
        endsSoon: endsNear(k, now),
      }))
      .sort((a, b) => RANK[a.state] - RANK[b.state] || (b.usedAt ?? '').localeCompare(a.usedAt ?? '') || a.name.localeCompare(b.name));
  }, [list.data, realm, realms, cat, now, tk]);
  const shared = useMemo<SharedWith[] | undefined>(
    () =>
      list.data?.rows
        .filter((r) => isShareRow(r, r.realm_ids?.[0] ?? '', now))
        .map((r) => ({
          id: r.id,
          who: whoOf(r.alias),
          realms: r.realm_ids?.length ? r.realm_ids.map((id) => realmName(realms, id)) : null,
          endsAt: r.expires_at ?? null,
          endsSoon: endsNear({ endsAt: r.expires_at ?? null, state: 'active' }, now),
          paused: r.is_enabled === false,
        })),
    [list.data, realms, now],
  );
  // A key that works in every realm is changed from All realms only: `showAll` goes there, for the keys alone.
  const tied = keys?.some((k) => k.press === null && k.state !== 'expired' && k.elsewhere) === true;
  return { keys, shared, tied, showAll, truncated: list.data?.truncated === true, error: list.error, pending: list.isPending, retry: () => void list.refetch() };
}

const realmName = (realms: ReturnType<typeof useRealms>, id: string): string =>
  realms?.find((r) => r.id === id)?.name ?? `${id.slice(0, 4)}…${id.slice(-4)}`;

export type PressEnd = 'busy' | 'pending' | 'failed';

/** Pause or resume one key. `ended`: what a press that did not simply work came to, by key. */
export function usePressKey() {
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
  const press = async (k: AccessKey): Promise<void> => {
    if (!k.press || going.has(k.id)) return;
    // As on Keys: nothing is sent while an edit of the key is on its way or held.
    if (sends.edit || sends.heldNow(k.id).edit) {
      end(k.id, 'busy');
      return;
    }
    end(k.id, null);
    setGoing((s) => new Set(s).add(k.id));
    try {
      const c = await send({ id: k.id, on: k.press === 'resume' });
      if (c.outcome === 'done') await fresh();
      else if (!c.cancelled) end(k.id, c.outcome === 'pending' ? 'pending' : 'failed');
    } finally {
      setGoing((s) => {
        const next = new Set(s);
        next.delete(k.id);
        return next;
      });
    }
  };
  return { press, going, ended };
}
