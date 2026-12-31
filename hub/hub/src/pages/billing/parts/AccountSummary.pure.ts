import { serverDate, type ServerRow } from '../inventory';
import { say, type T } from './Bits';

/** The next renewals and ends, soonest first. A rental ending and a plan renewing are different events: each keeps the
 * exact date sentence of its own row, including scheduled changes and manual stops. */
export function nextDates(t: T, upcoming: readonly ServerRow[], now: number) {
  return upcoming.flatMap((row) => {
    if (!row.paidThrough || !row.dates || Date.parse(row.paidThrough) <= now) return [];
    if (row.kind === 'plan' ? !row.renewable || row.stopSoon : row.kind !== 'metal' || row.chip.k === 'subs.chipOnHold') return [];
    return [{ at: serverDate(row, now), row, detail: say(t, row.dates) }];
  }).sort((a, b) => a.at - b.at);
}
