// The paid reason in the terminal: plain lines, not a Band. A Band's text column starts 30 cells wide, so in the server
// row's value column the sentence broke after about 30 cells with room to spare. Plain text takes its own width: the row
// stacks under its label when the sentence does not fit beside it, and the sentence reads whole at 80 and 120 columns.
import { Link, useStrings, usePageLink } from '@kit';
import { Box, Text } from '@term/prim';
import { links as billingLinks } from '../../../billing/links';
import strings from '../../strings.en.json';
import type * as Web from './PaidNotice';
import { paidNotice } from './Paid';

export const PaidNotice: typeof Web.PaidNotice = ({ wait }) => {
  const t = useStrings(strings);
  const billing = usePageLink('billing');
  const { why, step, billing: inBilling } = paidNotice(t, wait);
  return (
    <Box dir="column" shrink={0}>
      <Text>{why}</Text>
      {/* One line: the std page-link check reads the hub-kind test on the Link's own line. */}
      {inBilling && billing?.kind === 'hub' ? <Box dir="row" shrink={0}><Link href={billingLinks.subscriptions}>{step}</Link></Box> : <Text colour="muted">{step}</Text>}
    </Box>
  );
};
