// Whether a machine's row says how many drives it has. Several drives come joined as RAID 0, where one failed drive can lose
// everything, and that has to be said before the payment. So a row without the number is sold only with a box of its own to
// tick, and a machine about which nothing could be read is not sold at all (parts/CheckoutDrawer).
import { listingRules } from '@core';

type Row = Parameters<typeof listingRules.diskLayout>[0];

/** True when the row says how many drives there are (one, or several: core's diskLayout then has the RAID 0 note), or when
 *  it is a virtual machine, which has no drives of its own. */
export function drivesKnown(row: Row): boolean {
  if (row.isVm === true || listingRules.diskLayout(row) !== null) return true;
  if (row.disks?.length) return row.disks.every((d) => d.count !== null && Number.isInteger(d.count) && d.count > 0);
  // One drive in words ("480 GB SSD") has no layout. Said twice it is a set, but only if core can read the words at all.
  const said = row.diskSummary?.trim();
  return !!said && listingRules.diskLayout({ ...row, diskSummary: `${said} + ${said}` }) !== null;
}
