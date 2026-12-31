// The room a computer has left. Disk: what is kept of its server (core room.ts), from the stats read its page makes anyway when it
// opens; nothing is asked here. Memory: the computer's own figure, read slowly while its page is open.
import { MEMORY_EVERY_MS, coreSource, hostEnv, memoryLevel, noteMemory, roomSaid, subjectOf, targetOf, useRoomOf, type MemoryReading, type RoomLevel, type Subject } from '@core';
import { useEffect, useState } from 'react';
import { useUsage } from '../../data';
import { bucket } from '../../logic';
import type { Computer } from '../../types';
import { resourcesRoute } from '../inside/overview/traffic';

export interface Room {
  /** Bytes of its server, for all its computers together; null: not read. Without `exact`, `free` is the most that can be left. */
  readonly disk: { readonly used: number; readonly total: number; readonly free: number; readonly exact: boolean; /** Every computer on it was read lately; else `used` is the least. */ readonly sure: boolean; /** When its oldest reading was made, if that is a while ago. */ readonly old?: number | undefined; /** The server's own older figure (core room.ts). */ readonly last?: boolean } | null;
  readonly level: RoomLevel | null;
}

/** The end of a text's name: the server's own figure stands as it is, a sum of its computers says "about". */
export const leftBy = (disk: { readonly exact: boolean }) => (disk.exact ? '.exact' : '');

/** A server without a name of its own is called by its place and size, and that is too long for a sentence: none then. */
export const shortName = (name: string): string => (name.includes(' · ') ? '' : name);

/** Null: nothing to say. One that does not run says only what is wrong: a full disk may be why it does not. */
export function useRoom(c: Computer): Room | null {
  const { isError } = useUsage(c.id, false);
  const room = useRoomOf([c]);
  const on = bucket(c.status) === 'running';
  if (room && (on || room.level !== 'ok')) return { disk: room, level: room.level };
  return on && isError ? { disk: null, level: null } : null;
}

/** Who has the band in front of them is not told once more by a notice; a tab nobody looks at has told nobody. */
export function useRoomSeen(server: string | null | undefined, level: RoomLevel | null | undefined): void {
  useEffect(() => {
    if (!server || (level !== 'low' && level !== 'full')) return;
    const say = () => { if (hostEnv().visible()) roomSaid(server, level); };
    say();
    return hostEnv().onVisibilityChange(say);
  }, [server, level]);
}

const source = coreSource('computers-room-memory', {
  reads: {
    memory: {
      route: resourcesRoute,
      input: (p: Subject) => (p.id && p.project && p.server ? { target: targetOf(p) } : {}),
      // `available_kb`: what a new program can get, so the file cache is not counted as used.
      select: (raw): { free: number; total: number } | null => {
        const m = (raw as { memory?: { available_kb?: unknown; total_kb?: unknown } } | null)?.memory;
        return typeof m?.available_kb === 'number' && typeof m.total_kb === 'number' && m.total_kb > 0 ? { free: m.available_kb * 1024, total: m.total_kb * 1024 } : null;
      },
    },
  },
});

/** The memory left on a computer that has had almost none for a while; null: enough, or not known. */
export function useLowMemory(c: Computer): { readonly free: number; readonly total: number } | null {
  const p = subjectOf(c);
  const on = bucket(c.status) === 'running' && !c.server_expired && !!p.id && !!p.project && !!p.server;
  // A read that failed is not repeated until the page is opened again.
  const [failed, setFailed] = useState('');
  const { data, dataUpdatedAt: at, isError } = source.useQuery<{ free: number; total: number } | null, Subject>('memory', p, { enabled: on, refetchInterval: failed === c.id ? false : MEMORY_EVERY_MS });
  useEffect(() => { setFailed(isError ? c.id : ''); }, [isError, c.id]);
  const [seen, setSeen] = useState<{ id: string; readings: readonly MemoryReading[] }>({ id: '', readings: [] });
  useEffect(() => {
    if (data && at) setSeen({ id: c.id, readings: noteMemory(c.id, { at, used: data.total - data.free, total: data.total }) });
  }, [data, at, c.id]);
  return on && data && !isError && seen.id === c.id && memoryLevel(seen.readings) === 'low' ? data : null;
}
