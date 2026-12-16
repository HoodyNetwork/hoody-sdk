// The listing inspector's sections in the terminal: the order (term, ledger, delivery and after the term) first, then
// the four-fact summary, the grouped detail and "Good to know". A short terminal's detail pane has no room for the
// summary and the order together, so in the web's order the amount about to be paid sat below the fold; the title and
// the line under it still name the machine and its place above the order.
import { Stack } from '@kit';
import type * as Web from './DetailSections';

// No blank row between the terms, the sum and the delivery facts: at 80x24 that row put "Total first payment" under
// the footer.
export const ORDER_GAP: typeof Web.ORDER_GAP = 0;

export const DetailSections: typeof Web.DetailSections = ({ summary, specs, order, perks }) => (
  <Stack gap={5}>
    {order}
    {summary}
    {specs}
    {perks}
  </Stack>
);
