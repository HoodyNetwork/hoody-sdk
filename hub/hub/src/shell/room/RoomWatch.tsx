// Runs the slow check of the servers' disks (core room.ts) and says once when one gets low, and once when it is full. Nothing is
// said while the page that shows the same thing is open: its band writes that down (roomSaid) before the wait here is over.
import { useEffect, useMemo, useRef } from 'react';
import { computerSel, computerServers, roomSaid, settleRooms, useRoomWatch, type RoomRow } from '@core';
import { hostEnv } from '@core/host-env';
import { formatBinaryBytes } from '@kit/format';
import { useGo } from '@kit/nav';
import { closeToast, showToast } from '@kit/states/Toast.store';
import { useStrings } from '@kit/strings';
import strings from './room.strings.en.json';

const WAIT_MS = 1_500;
const SHOWN_MS = 12_000;

export function RoomWatch({ rows, account, scope, whole }: { rows: readonly RoomRow[] | undefined; account: string | null; scope?: string; whole?: boolean }) {
  const t = useStrings(strings);
  const go = useGo();
  const rooms = useRoomWatch(rows, account, scope, whole);
  const names = useMemo(() => {
    const at = computerServers(rows ?? []);
    return new Map((rows ?? []).flatMap((r, i) => (r.server_id && at[i] ? [[r.server_id, at[i].name] as const] : [])));
  }, [rows]);
  // What the notice says is taken when it is due: a new list of computers must not start the wait again.
  const now = useRef({ rooms, names, rows, go });
  now.current = { rooms, names, rows, go };
  /** The notices of a full disk that were shown, by server. */
  const full = useRef(new Map<string, string>());
  const key = rooms.map((r) => r.server + r.level + r.told + r.good).join();
  useEffect(() => {
    if (!key || !account) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      // A tab nobody looks at says nothing: it says it when it is in sight again, unless another tab has by then.
      if (!hostEnv().visible()) return;
      const { rooms: all, names: called, rows: list, go: open } = now.current;
      const due = settleRooms(all);
      // Room again, by a good reading: what still says full is not true any more.
      for (const room of all) {
        const up = room.good && room.level !== 'full' ? full.current.get(room.server) : undefined;
        if (up !== undefined) { closeToast(up); full.current.delete(room.server); }
      }
      for (const room of due) {
        const row = list?.find((r) => r.id === room.open);
        // A server without a name of its own is called by its place and size: too long for a notice.
        const name = called.get(room.server), server = name && !name.includes(' · ') ? name : t('unnamed');
        if (!row) continue;
        // The figure and the word come from the same readings.
        roomSaid(room.server, room.told);
        const id = 'room-' + room.server;
        const show = { label: t('open'), onAction: () => open('/computers?sel=' + encodeURIComponent(computerSel(row as Parameters<typeof computerSel>[0]))) };
        // Programs can no longer save on a full disk: that stays until it is closed or there is room. Low is a word in time, and goes.
        if (room.told === 'full') full.current.set(room.server, showToast({ id, tone: 'error', title: t('full', { server }), body: t('full.body'), action: show }));
        else showToast({ id, tone: 'warn', title: t('low', { server }), body: t(room.exact ? 'low.body.exact' : 'low.body', { free: formatBinaryBytes(room.toldFree) }), action: show }, SHOWN_MS);
      }
    };
    const wait = () => { clearTimeout(timer); timer = setTimeout(look, WAIT_MS); };
    const off = hostEnv().onVisibilityChange(wait);
    wait();
    return () => { clearTimeout(timer); off(); };
  }, [key, account, t]);
  return null;
}
