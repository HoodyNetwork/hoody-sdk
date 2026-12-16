// The Domains page: your domains, finding a new name and its price, the prices of every ending, the contacts a domain is
// registered with, and one domain's own page (overview, DNS records, point at a computer). The four lists share one view
// switch; a domain's page leads back through its breadcrumbs.
//
// Buying and renewing: a name's checkout (Find), Renew now and the renewal settings (a domain's Overview), its orders (a
// domain's Orders tab) and one order's own screen (orders/<id>). While the API says they are switched off, prices and
// facts show and the controls stay off and say so.
import { Button, NoAccessState, TablePage, matchScreen, useShellData, useSubPath, useStrings } from '@kit';
import { Contacts } from './parts/Contacts';
import { DomainScreen } from './parts/Domain';
import { Find } from './parts/Find';
import { List } from './parts/List';
import { OrderScreen } from './parts/Order';
import { Prices } from './parts/Prices';
import { useIsAccount } from './parts/common';
import { SCREENS } from './screens';
import strings from './strings.en.json';

export default function DomainsPage() {
  const t = useStrings(strings);
  const screen = matchScreen(useSubPath('/domains'), SCREENS) ?? { id: 'list', params: {} };
  const isAccount = useIsAccount();
  // Domains are the account's own: a session on an access key never reaches them (core refuses the calls unsent). The
  // way to them is to sign out and sign in with the account.
  if (!isAccount) {
    return (
      <TablePage header={{ title: t('title'), subtitle: t('subtitle') }}>
        <NoAccessState title={t('token.title')} body={t('token.body')} action={<SignOutAction />} />
      </TablePage>
    );
  }
  switch (screen.id) {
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

/** The way out of an access-key session: the shell's own Sign out, or nothing when the shell has none. */
function SignOutAction() {
  const t = useStrings(strings);
  const { signOut } = useShellData();
  if (!signOut) return null;
  return (
    <Button icon="logout" onPress={signOut}>
      {t('token.signOut')}
    </Button>
  );
}
