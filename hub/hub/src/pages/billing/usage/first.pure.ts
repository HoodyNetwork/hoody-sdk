// What the AI usage page says first: the allowance that is used up, else the one that runs low, else that there is room.
import { clock, laneLevel, type Lane, type UsageRow } from '../logic';

/** When a reading drops back: the time alone on the same day, else with its weekday (core's clock). */
export function backAt(iso: string | null, now = new Date()): string | null {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return null;
  return d.toDateString() === now.toDateString() ? new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(d) : clock(iso);
}

export type First =
  | { kind: 'unread' }
  /** `count`: allowances used up in all; `resets`: when the first of them drops back. */
  | { kind: 'full'; row: UsageRow; lane: Lane; count: number; resets: string | null }
  | { kind: 'high'; row: UsageRow; lane: Lane; pct: number; resets: string | null }
  /** `all`: every server could be read. */
  | { kind: 'room'; servers: number; all: boolean; name: string };

const at = (iso: string | null) => (iso ? new Date(iso).getTime() : Infinity);

export function firstOf(rows: readonly UsageRow[]): First {
  const read = rows.filter((r) => r.ok && r.lanes.some((l) => l.pct !== null));
  if (!read.length) return { kind: 'unread' };
  const lanes = read
    .flatMap((row) => row.lanes.map((l) => ({ row, l, pct: l.pct ?? -1 })))
    .sort((a, b) => b.pct - a.pct || at(a.l.resets) - at(b.l.resets));
  const top = lanes[0]!, level = laneLevel(top.pct), said = { row: top.row, lane: top.l.lane, resets: top.l.resets };
  if (level === 'full') return { kind: 'full', ...said, count: lanes.filter((x) => laneLevel(x.pct) === 'full').length };
  if (level === 'high') return { kind: 'high', ...said, pct: top.pct };
  return { kind: 'room', servers: read.length, all: read.length === rows.length, name: top.row.name };
}

/** The oldest reading on the page; null when a server that was read names no time. */
export function readAt(rows: readonly UsageRow[]): string | null {
  const times = rows.filter((r) => r.ok).map((r) => r.asOf);
  if (!times.length || times.some((t) => !t || Number.isNaN(new Date(t).getTime()))) return null;
  return (times as string[]).reduce((a, b) => (at(a) <= at(b) ? a : b));
}
