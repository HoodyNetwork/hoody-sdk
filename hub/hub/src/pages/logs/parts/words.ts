// Shared words and small helpers of the logs page's parts.
import { formatDay, formatNumber, formatShortDateTime, hubLocale, type Translate } from '@kit';
import type { Tx } from '../logic';
import type strings from '../strings.en.json';

export type T = Translate<typeof strings>;
/** The page's `t` as the plain-key function the pure logic takes (one cast, at the edge). */
export const asTx = (t: T): Tx => t as unknown as Tx;

const pad = (n: number) => String(n).padStart(2, '0');
export function clockTime(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
export const shortClock = (ms: number): string => formatShortDateTime(ms);
/** A place on the time line: the clock for up to a day, the day and the clock past that. */
export function axisClock(ms: number, spanMs: number): string {
  // The same clock as the lines below it, so a time found here is found there.
  const at = clockTime(ms).slice(0, 5);
  if (spanMs <= 26 * 3600_000) return at;
  try { return `${new Date(ms).toLocaleDateString(hubLocale(), { weekday: 'short' })} ${at}`; } catch { return at; }
}
/** Format a duration in milliseconds, switching to seconds at 1 s and above. */
export function formatDuration(ms: number, t: T): string {
  if (ms >= 1000) return t('row.sec', { n: (ms / 1000).toFixed(1) });
  return t('row.ms', { n: formatNumber(ms) });
}
/** Format a calendar day heading, using Today/Yesterday when relative to now. */
export function dayLabel(ms: number, t?: T, nowMs = Date.now()): string {
  const d = new Date(ms);
  if (t) {
    const today = new Date(nowMs);
    if (d.toDateString() === today.toDateString()) return t('day.today');
    const yest = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    if (d.toDateString() === yest.toDateString()) return t('day.yesterday');
  }
  return formatDay(d, { weekday: 'long', month: 'long', day: 'numeric' }, { now: nowMs });
}
