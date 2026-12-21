// Why a paid server can't take a computer now, and the next step, beside the server choice (Get a computer and Copy).
// The terminal draws it as plain lines at the row's full width (PaidNotice.term.tsx).
import { Band, Link, usePageLink, useStrings } from '@kit';
import { links as billingLinks } from '../../../billing/links';
import type { PaidWait } from '../../logic';
import strings from '../../strings.en.json';
import { paidNotice } from './Paid';

export function PaidNotice({ wait }: { wait: PaidWait }) {
  const t = useStrings(strings);
  const billing = usePageLink('billing');
  const { why, step, billing: inBilling } = paidNotice(t, wait);
  return (
    <Band size="table" /* noDetails: the subscription state is a successful read */>
      {inBilling && billing?.kind === 'hub' ? <>{why} <Link href={billingLinks.subscriptions}>{step}</Link></> : `${why} ${step}`}
    </Band>
  );
}
