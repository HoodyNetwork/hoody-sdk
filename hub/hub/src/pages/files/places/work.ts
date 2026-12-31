// The changes a place takes: connect a service, open it as a folder, close that folder, remove the service, test it. They are the
// Storage tab's own sends under its own locks (storage/data.ts), so a change held there is held here and the other way round. What
// is new is the order: a person adds one place, so a service that was just connected is opened as a folder in the same go, and
// nobody has to know that these are two things.
import { subjectOf, useHeldChangeOf, useRunner } from '@core';
import { useStrings } from '@kit';
import { useEffect } from 'react';
import type { FilesComputer } from '../data';
import { CONNECT_LOCK, MOUNT_LOCK, REMOVE_LOCK, UNMOUNT_LOCK, useConnect, useMount, useRemove, useUnmount, type ConnectVars } from '../storage/data';
import { folderLeaf, suggestLabel, type Backend, type Mount } from '../storage/logic';
import type { ProviderId } from '../storage/providers';
import { backendName, ownHold } from '../storage/StorageTab';
import storageStrings from '../storage/strings.en.json';
import { useRemoval } from './removal';
import type { PlacesRead } from './usePlaces';

/** `at`: what the page shows now (its address): a removal pressed there ends when it is left. */
export function useStorageWork(c: FilesComputer, read: PlacesRead, canWrite: boolean, at: string) {
  const ts = useStrings(storageStrings);
  const subject = subjectOf(c);
  const pick = (i: Record<string, unknown>) => i.computer === c.id;
  const connectM = useConnect();
  const connect = useRunner(connectM, { lock: CONNECT_LOCK, pick, vars: (i): ConnectVars => ({ ...subject, type: String(i.type ?? '') as ProviderId, body: {} }) });
  const mount = useRunner(useMount(), { lock: MOUNT_LOCK, pick, vars: (i) => ({ ...subject, backend: String(i.backend ?? ''), label: String(i.label ?? ''), leaf: String(i.leaf ?? '') }) });
  const unmount = useRunner(useUnmount(), { lock: UNMOUNT_LOCK, pick, vars: (i) => ({ ...subject, mount: String(i.mount ?? ''), label: String(i.label ?? '') }) });
  const remove = useRunner(useRemove(), { lock: REMOVE_LOCK, pick, vars: (i) => ({ ...subject, backend: String(i.backend ?? ''), name: String(i.name ?? '') }) });
  const own = {
    connect: ownHold('connect', useHeldChangeOf(CONNECT_LOCK, pick)),
    mount: ownHold('mount', useHeldChangeOf(MOUNT_LOCK, pick)),
    unmount: ownHold('unmount', useHeldChangeOf(UNMOUNT_LOCK, pick)),
    remove: ownHold('remove', useHeldChangeOf(REMOVE_LOCK, pick)),
  };
  // Another computer: no outcome of the one before stays.
  useEffect(() => {
    connectM.reset();
    connect.reset();
    mount.reset();
    unmount.reset();
    remove.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id]);

  const find = async (sent: { backend: string; leaf: string }): Promise<Mount | null> => {
    const list = await read.mounts.refetch();
    const hits = list.isSuccess ? list.data.items.filter((m) => m.backend === sent.backend && m.path.split('/').pop() === sent.leaf) : [];
    return hits.length === 1 ? hits[0]! : null;
  };
  /** Both lists read whole: only then may a folder open or a service go. */
  const ready = read.live && !read.backends.isError && !!read.backends.data?.complete && !read.mounts.isError && !!read.mounts.data?.complete;
  /** Both have answered, and not whole: said so also while they are read again, which happens by itself every so often. */
  const stalled = read.live && !ready && [read.backends, read.mounts].every((q) => q.data !== undefined || q.isError);
  const others = mount.busy || mount.held !== null || unmount.busy || unmount.held !== null;
  const removal = useRemoval({ c, at, able: canWrite && ready && !others && !remove.busy && remove.held === null, backends: read.backends, mounts: read.mounts, send: remove.run, changed: read.retry });
  return {
    connect, mount, unmount, remove, own, ready, stalled,
    forget: connectM.reset,
    /** Something of this computer's storage is under way; a removal from its press on, before anything of it is sent. */
    locked: others || removal.checking || remove.busy || remove.held !== null,
    startAdding: () => { connect.reset(); },
    /** The connection a connect answered with, as a fresh list has it, and the folder it is open as already (a connection that was
     *  there takes the new details and stays open). null: the answer named none, or the list does not have it under that kind. What
     *  is new in the list is never taken for it: that may be somebody else's. */
    added: async (made: { id: string } | null, type: string): Promise<{ b: Backend; m: Mount | null } | null> => {
      if (!made) { await read.backends.refetch(); return null; }
      const [list, folders] = await Promise.all([read.backends.refetch(), read.mounts.refetch()]);
      const b = list.isSuccess ? list.data.items.find((x) => x.id === made.id && x.type === type) : undefined;
      if (!b) return null;
      const open = folders.isSuccess ? folders.data.items.filter((m) => m.backend === b.id) : [];
      return { b, m: open.find((m) => m.status === 'active') ?? open[0] ?? null };
    },
    /** Opens a service as a folder, under `name` or the one the Storage tab suggests; the folder from a fresh list, or null. */
    open: async (b: Backend, name?: string): Promise<Mount | null> => {
      if (removal.holds()) return null;
      const label = name ?? suggestLabel(backendName(ts, b.type, b.user), read.mounts.data?.items ?? []);
      const sent = { backend: b.id, leaf: folderLeaf(label) };
      const r = await mount.run({ ...subject, ...sent, label });
      return r.outcome === 'done' ? find(sent) : null;
    },
    /** The folder a storage was opened at, from a fresh list; null when it does not show there. */
    find,
    close: async (m: Mount): Promise<boolean> => {
      const r = await unmount.run({ ...subject, mount: m.id, label: m.label || m.path });
      if (r.outcome === 'done') read.retry();
      return r.outcome === 'done';
    },
    /** Never with a folder of it open or being opened, and never once its page was left (removal.ts). */
    removeNow: removal.remove,
  };
}
export type StorageWork = ReturnType<typeof useStorageWork>;
