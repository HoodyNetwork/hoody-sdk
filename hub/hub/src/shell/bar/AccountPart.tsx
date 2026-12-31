// The person's own menu at the end of the bar: the account icon opens the Hub's one account menu (account/PersonMenu.tsx), with this
// page's "Put this page on the Board". Connect and the bell, which stand beside it in the wide bar, are not in it a second time.
import { useStrings } from '@kit/strings';
import { useGo, useLiveLocation, usePathname } from '@kit/nav';
import { pageTileLink, tilePageAt, usePageTiles } from '@kit/pageBox';
import { usePageLink } from '../pageLinks';
import { PersonMenu } from '../account/PersonMenu';
import { saidNow } from '../way/here';
import strings from './strings.en.json';

/** One menu for the wide bar and a phone's, so a window that turns narrow or wide while it is open keeps it open. */
export function AccountPart({ phone, onOpenShortcuts }: { phone: boolean; onOpenShortcuts: () => void }) {
  const t = useStrings(strings);
  const board = usePageLink('board');
  const go = useGo();
  const tiles = usePageTiles();
  const page = tilePageAt(tiles?.pages ?? [], usePathname());
  const live = useLiveLocation();
  // The place as it is at the press: a filter may have changed since the last draw.
  const put = () => {
    const at = live();
    if (page) go(pageTileLink(at.pathname + at.searchStr, saidNow()?.here.name ?? page.title));
  };
  return <PersonMenu place={phone ? 'phone' : 'bar'} compact onOpenShortcuts={onOpenShortcuts} {...(!phone && page && board?.kind === 'hub' ? { board: { label: t('more.board'), onPress: put } } : {})} />;
}
