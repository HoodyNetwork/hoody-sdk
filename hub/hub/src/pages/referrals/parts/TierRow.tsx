// The level cards' row (Levels and its preview): the kit's tier grid. Its .term sibling lets each card keep its own
// height (the level cards differ by several lines, and a stretched short card reads as blank space).
import { PlanGrid } from '@kit';
import type { ReactNode } from 'react';

export function TierRow({ columns, children }: { columns: 2 | 3; children: ReactNode }) {
  return (
    <PlanGrid columns={columns} arrangement="tiers">
      {children}
    </PlanGrid>
  );
}
