// What the Home widget lists: the paid servers that need money first (unpaid, on hold), then the others by the
// date they are paid until, soonest first. Pure, so the order has a unit test. Rows reuse the page's own subRow.
import { type SubRow, subRow, subRows } from './logic';
import type { RawSub } from './types';

/** How many servers the widget lists. */
export const WIDGET_ROWS = 3;

const ENDED = new Set(['terminated', 'host_wiped', 'wiping']);

function until(sub: RawSub): number {
  const t = typeof sub.paid_through === 'string' ? Date.parse(sub.paid_through) : NaN;
  return Number.isFinite(t) ? t : Infinity;
}

/** The servers to list, at most `limit`: what needs paying first, then the soonest to run out. Ended servers are not listed. */
export function widgetSubs(subs: readonly RawSub[], limit: number = WIDGET_ROWS, now: number = Date.now()): SubRow[] {
  const live = subs.filter((s) => s && typeof s.id === 'string' && s.id && typeof s.state === 'string' && !ENDED.has(s.state));
  const rows = live.map((s) => ({ s, row: subRow(s, {}, now) }));
  rows.sort((a, b) => Number(b.row.pay !== null) - Number(a.row.pay !== null) || until(a.s) - until(b.s));
  // Each server under the name the list gives it: the list's own labelling over every subscription, so two unnamed
  // servers on one plan read apart here as they do there (one row alone cannot know it has a twin).
  const named = new Map(subRows(subs, null, now).map((r) => [r.id, r.host] as const));
  return rows.slice(0, limit).map((x) => ({ ...x.row, host: tailFirst(named.get(x.row.id) ?? x.row.host, x.row.host) }));
}

/** A twin's list label ends with the tail that tells it apart ("Plus · Denver · … · …1aaaa"), and a narrow card cuts a
 *  label at its end: here that tail leads ("…1aaaa · Plus · Denver · …"), so it is the part that stays. */
function tailFirst(listed: string, own: string): string {
  return listed.startsWith(`${own} · `) ? `${listed.slice(own.length + 3)} · ${own}` : listed;
}
