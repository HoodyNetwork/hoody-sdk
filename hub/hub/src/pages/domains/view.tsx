// The Domains page: your domains, finding a new name and its price, the prices of every ending, the contacts a domain is
// registered with, and one domain's own page (overview, DNS records, point at a computer). The lists share one view
// switch; a domain's page leads back through its breadcrumbs. Beside them, while the API has them: the free addresses of
// the account's apps (addresses/).
//
// Buying and renewing: a name's checkout (Find), Renew now and the renewal settings (a domain's Overview), its orders (a
// domain's Orders tab) and one order's own screen (orders/<id>). While the API says they are switched off, prices and
// facts show and the controls stay off and say so.
import { AnatomySection, NoAccessState, TablePage, matchScreen, useGo, useSubPath, useStrings } from '@kit';
import { useEffect } from 'react';
import { AddressesView } from './addresses/View';
import { useAddressesShown } from './addresses/limits';
import { Contacts } from './parts/Contacts';
import { DomainScreen } from './parts/Domain';
import { Find } from './parts/Find';
import { List } from './parts/List';
import { OrderScreen } from './parts/Order';
import { Prices } from './parts/Prices';
import { useIsAccount, useViews } from './parts/common';
import { SCREENS } from './screens';
import strings from './strings.en.json';

/** Free addresses, while the API has them: a link here on an account without them lands on the domains. */
function Addresses() {
  const t = useStrings(strings);
  const go = useGo();
  const views = useViews('addresses');
  const { shown: on, pending, failed } = useAddressesShown();
  const away = !on && !pending && failed === null;
  useEffect(() => {
    if (away) go('/domains', { replace: true });
  }, [away, go]);
  if (on) return <AddressesView views={views} />;
  return pending || failed ? (
    <TablePage header={{ title: t('title') }}>
      <AnatomySection
        id="domains-addresses" title={t('title')} headless flush
        state={failed ? { kind: 'failed', error: failed.error, onRetry: failed.retry, busy: failed.busy } : { kind: 'loading', rows: 4, variant: 'table' }}
      >
        {null}
      </AnatomySection>
    </TablePage>
  ) : null;
}

export default function DomainsPage() {
  const t = useStrings(strings);
  const screen = matchScreen(useSubPath('/domains'), SCREENS) ?? { id: 'list', params: {} };
  const isAccount = useIsAccount();
  // Domains are the account's own: a session on an access key never reaches them (core refuses the calls unsent). The
  // way to them is to sign out and sign in with the account.
  if (!isAccount) {
    return (
      <TablePage header={{ title: t('title'), subtitle: t('subtitle') }}>
        <NoAccessState title={t('token.title')} body={t('token.body')} signOut />
      </TablePage>
    );
  }
  switch (screen.id) {
    case 'addresses':
      return <Addresses />;
    case 'find':
      return <Find />;
    case 'prices':
      return <Prices />;
    case 'contacts':
      return <Contacts />;
    case 'order':
      return <OrderScreen key={screen.params.id} id={screen.params.id ?? ''} />;
    case 'domain':
      return <DomainScreen key={screen.params.name} name={screen.params.name ?? ''} />;
    default:
      return <List />;
  }
}
