// What the disk line of a computer's side card says: how much is left, and what fills the disk as far as the Hub knows it. The disk
// belongs to the server and all its computers fill it (core room.ts), so what this computer uses alone would promise room that
// others have taken. Pure numbers; ComputerSide.tsx draws them.
import { diskLevel, type RoomLevel, type ServerRoom } from '@core';

/** What the page itself read of this computer, in bytes. A total of 0: it has no size of its own. */
export interface OwnDisk { readonly used: number; readonly total: number }

export interface SideDisk {
  readonly total: number;
  readonly used: number;
  readonly free: number;
  /** What this computer uses of it; undefined: the page did not read it. */
  readonly own?: number | undefined;
  /** What else is used on the server; undefined: nothing else is known. */
  readonly others?: number | undefined;
  /** False: more may be in use than was read, so `free` is the most that can be left. */
  readonly sure: boolean;
  readonly level: RoomLevel;
}

/** Null: nothing is known, so nothing is said. A page that read nothing itself says only a figure that is whole and new. */
export function sideDisk(own: OwnDisk | null | undefined, room: ServerRoom | undefined): SideDisk | null {
  const whole = !!room && (room.exact || room.sure) && room.old === undefined;
  if (!own && !whole) return null;
  const total = room?.total || own?.total || 0;
  if (total <= 0) return null;
  const used = Math.min(total, Math.max(room?.used ?? 0, own?.used ?? 0));
  const rest = own ? used - own.used : 0;
  return {
    total, used, free: total - used, own: own?.used, others: rest > 0 ? rest : undefined,
    sure: whole,
    level: diskLevel(used, total, room?.level) ?? 'ok',
  };
}
