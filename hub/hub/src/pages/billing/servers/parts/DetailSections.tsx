// The listing inspector's sections in reading order: the four-fact summary, the order (term, ledger,
// delivery and after the term), the grouped detail and "Good to know". The terminal sibling puts the order first, so the amount about to be
// paid is on the first screen of a short terminal.
import type { ReactNode } from 'react';
import { Stack } from '@kit';

export interface DetailSectionsProps {
  summary: ReactNode;
  specs: ReactNode;
  order: ReactNode;
  perks: ReactNode;
}

/** The space between the parts of "Your order" (the terms, the sum, the delivery facts). The terminal sibling keeps
 *  none, so the sum is on the first screen of a short terminal. */
export const ORDER_GAP: 0 | 4 = 4;

export function DetailSections({ summary, specs, order, perks }: DetailSectionsProps) {
  return (
    <Stack gap={3}>
      {summary}
      {order}
      {specs}
      {perks}
    </Stack>
  );
}
