// In a short terminal the subdomain card is folded under one line ("▸ Your subdomain  ada.hoody.email"); open, it is the
// web's card. Shown open at 80x24 it took 12 of the 22 rows above the list, which then kept two addresses in sight. A
// tall terminal keeps it open, as the web does.
import { Disclosure, useShortScreen } from '@kit';
import type * as Web from './SubdomainFold';

export const SubdomainFold: typeof Web.SubdomainFold = ({ title, domain, children }) => {
  return !useShortScreen() ? <>{children}</> : <Disclosure title={title} description={domain}>{children}</Disclosure>;
};
