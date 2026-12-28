// Removing a storage from its page. Between the person's press and the send lie two reads (is a folder of it open?), and a lot can
// happen in them: the person goes elsewhere, the network goes away and the reads end much later, somebody opens the storage. So a
// press holds everything that opens or removes storage on this computer from its first moment, and it ends unsent when its page is
// left, its computer or its right to change is gone, or the network was away; and right before the send core itself is asked
// whether a folder is being opened there, in any tab. The program closes a storage's folders with it, so a folder opened under a
// removal would be lost with it.
import { heldChanges, sendingChanges, subjectOf } from '@core';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FilesComputer } from '../data';
import { MOUNT_LOCK, type RemoveVars, type useBackends, type useMounts } from '../storage/data';
import { isMounted, type Backend } from '../storage/logic';
import { removedInPart } from '../storage/StorageTab';

/** `done`; `open`: a folder of it is open, or being opened; `unread`: the lists could not be read, so nothing was sent; `ended`: the
 *  person left, or it is not theirs to remove any more; `part`: the program closed some of its folders and refused; `not`: refused,
 *  or its answer was lost (the change's own outcome says so). */
export type Removed = 'done' | 'open' | 'unread' | 'ended' | 'part' | 'not';

const onComputer = (identity: unknown, id: string): boolean => (identity as { computer?: unknown } | null)?.computer === id;
/** Whether a folder is being opened on this computer now, or may have been, in any tab; one nobody can place counts too. */
const opensNow = (id: string): boolean =>
  sendingChanges(MOUNT_LOCK).some((x) => !x.attributed || onComputer(x.identity, id)) || heldChanges(MOUNT_LOCK).some((x) => onComputer(x.identity, id));

/** A press on Remove while its reads run, and why it must not be sent any more. */
interface Press { ended: 'left' | 'offline' | null }

export function useRemoval({ c, at, able, backends, mounts, send, changed }: {
  c: FilesComputer;
  /** What the page shows: a press belongs to it, and ends when it changes. */
  at: string;
  /** The person may change storage here now: the computer runs, both lists are read whole, and no other change holds it. */
  able: boolean;
  backends: ReturnType<typeof useBackends>;
  mounts: ReturnType<typeof useMounts>;
  send: (v: RemoveVars) => Promise<{ outcome: string; code?: string }>;
  /** Something is gone for certain: the lists are to be read again. */
  changed: () => void;
}): { readonly checking: boolean; readonly holds: () => boolean; readonly remove: (b: Backend, name: string) => Promise<Removed> } {
  const [checking, setChecking] = useState(false);
  const press = useRef<Press | null>(null);
  const end = (why: 'left' | 'offline') => { if (press.current) press.current.ended ??= why; };
  // As they are when the reads come back: the press's own render is old by then.
  const now = useRef({ able, id: c.id });
  now.current = { able, id: c.id };
  useEffect(() => () => end('left'), [at, c.id]);
  useEffect(() => {
    const gone = () => end('offline');
    window.addEventListener('offline', gone);
    return () => window.removeEventListener('offline', gone);
  }, []);

  const holds = useCallback(() => press.current !== null, []);
  const remove = async (b: Backend, name: string): Promise<Removed> => {
    if (press.current || !able) return 'ended';
    if (navigator.onLine === false) return 'unread';
    const mine: Press = { ended: null };
    const over = (): Removed | null => (mine.ended === 'offline' ? 'unread' : mine.ended ? 'ended' : null);
    press.current = mine;
    setChecking(true);
    try {
      const from = Date.now();
      const [fb, fm] = await Promise.all([backends.refetch(), mounts.refetch()]);
      const ended = over();
      if (ended) return ended;
      const whole = [fb, fm].every((q) => !q.isError && !!q.data?.complete && q.data.computer === c.id && q.dataUpdatedAt >= from);
      if (!whole || !fb.data || !fm.data) return 'unread';
      const cur = fb.data.items.find((x) => x.id === b.id && x.type === b.type && x.user === b.user);
      if (!cur || now.current.id !== c.id || !now.current.able) return 'ended';
      if (isMounted(cur, fm.data.items) || opensNow(c.id)) return 'open';
      const r = await send({ ...subjectOf(c), backend: cur.id, name });
      const part = removedInPart(r);
      if (r.outcome === 'done' || part) changed();
      return r.outcome === 'done' ? 'done' : part ? 'part' : 'not';
    } finally {
      press.current = null;
      setChecking(false);
    }
  };
  return { checking, holds, remove };
}
