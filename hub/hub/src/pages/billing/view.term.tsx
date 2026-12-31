// The terminal's Billing: it draws the plans as well, since no router there leads their old address on to the page Plans, and the
// machines for rent, which on the web stand under the plans.
import type * as Web from './view';
import { Page } from './frame';
import { PlansSection } from './parts/PlansSection';
import { ServersView } from './servers/View';
import * as wallet from './walletParts';

const offer = { PlansSection, ServersView };

export default function BillingPage(): ReturnType<typeof Web.default> {
  return <Page wallet={wallet} offer={offer} />;
}
