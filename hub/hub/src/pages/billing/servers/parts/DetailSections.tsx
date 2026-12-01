// The listing inspector's sections in reading order: the four-fact summary, the grouped detail, the order (term, ledger,
// delivery and after the term) and "Good to know". The terminal sibling puts the order first, so the amount about to be
// paid is on the first screen of a short terminal.
import type { ReactNode } from 'react';
import { Stack } from '@kit';

export interface DetailSectionsProps {
  summary: ReactNode;
  specs: ReactNode;
  order: ReactNode;
  perks: ReactNode;
}

export function DetailSections({ summary, specs, order, perks }: DetailSectionsProps) {
  return (
    <Stack gap={5}>
      {summary}
      {specs}
      {order}
      {perks}
    </Stack>
  );
}
