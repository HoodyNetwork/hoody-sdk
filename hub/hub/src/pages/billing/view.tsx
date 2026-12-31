// The page Billing: the wallet and the documents, in the frame it shares with Plans (frame.tsx).
import { Page } from './frame';
import * as wallet from './walletParts';

export default function BillingPage() {
  return <Page wallet={wallet} />;
}
