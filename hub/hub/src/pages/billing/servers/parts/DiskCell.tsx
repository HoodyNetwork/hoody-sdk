// The Listings Disk cell in short words (tableHost.ts useShortSpecs): the size of each kind of disk, in one line. The web
// never says them short; a narrow terminal draws DiskCell.term.tsx.
import type { ReactNode } from 'react';

/** `kinds`: one text per kind of disk ("3.84 TB NVMe", "16 TB HDD"). */
export function diskCell(kinds: readonly string[]): ReactNode {
  return kinds.join(' + ');
}
