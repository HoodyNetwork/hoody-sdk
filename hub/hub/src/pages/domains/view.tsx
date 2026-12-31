// The Domains page: your domains, finding a new name and its price, the prices of every ending, the contacts a domain is
// registered with, and one domain's own page (overview, DNS records, point at a computer). The lists share one view
// switch; a domain's page leads back through its breadcrumbs. Beside them, while the API has them: the free addresses of
// the account's apps (addresses/).
//
// Buying and renewing: a name's checkout (Find), Renew now and the renewal settings (a domain's Overview), its orders (a
// domain's Orders tab) and one order's own screen (orders/<id>). While the API says they are switched off, prices and
// facts show and the controls stay off and say so.
import { hostEnv } from '@core';
import { AnatomySection, NoAccessState, TablePage, matchScreen, useGo, useSearchParam, useSubPath, useStrings } from '@kit';
import { useEffect } from 'react';
import { AddressesView } from './addresses/View';
import { useAddressesShown } from './addresses/limits';
import addressStrings from './addresses/strings.en.json';
import { links } from './links';
import { Board } from './parts/Board';
import { Contacts } from './parts/Contacts';
import { DomainScreen } from './parts/Domain';
import { Find } from './parts/Find';
import { Frame, ListCard } from './parts/Frame';
import { List } from './parts/List';
import { OrderScreen } from './parts/Order';
import { Prices } from './parts/Prices';
import { useIsAccount, useViews } from './parts/common';
import { SCREENS } from './screens';
import strings from './strings.en.json';

/** Free addresses, while the API has them: a link here on an account without them lands on the domains. */
function Addresses() {
  const t = useStrings(strings);
  const a = useStrings(addressStrings);
  const go = useGo();
  const views = useViews('addresses');
  const { shown: on, pending, failed } = useAddressesShown();
  const away = !on && !pending && failed === null;
  useEffect(() => {
    if (away) go('/domains', { replace: true });
  }, [away, go]);
  if (on) return <AddressesView views={views} />;
  return pending || failed ? (
    // The same head as the loaded page, so nothing jumps when the answer comes.
    <Frame title={hostEnv().browserPage ? a('title') : t('title')} why={a('help')} views={views}>
      <ListCard>
        <AnatomySection
          id="domains-addresses" title={a('yours')} headless flush
          state={failed ? { kind: 'failed', error: failed.error, onRetry: failed.retry, busy: failed.busy } : { kind: 'loading', rows: 4, variant: 'table' }}
        >
          {null}
        </AnatomySection>
      </ListCard>
    </Frame>
  ) : null;
}

/** The terminal's list. New address (`?add=1`, a window over the web's list) is a free address's own form here. */
function TerminalList() {
  const go = useGo();
  const [add] = useSearchParam('add');
  const asked = add === '1';
  useEffect(() => {
    if (asked) go(links.newAddress, { replace: true });
  }, [asked, go]);
  return <List />;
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
      // One page on the web: the search, and every ending's prices under it.
      return hostEnv().browserPage === true ? <Find /> : <Prices />;
    case 'contacts':
      return <Contacts />;
    case 'order':
      return <OrderScreen key={screen.params.id} id={screen.params.id ?? ''} />;
    case 'domain':
      return <DomainScreen key={screen.params.name} name={screen.params.name ?? ''} />;
    default:
      return hostEnv().browserPage === true ? <Board /> : <TerminalList />;
  }
}
