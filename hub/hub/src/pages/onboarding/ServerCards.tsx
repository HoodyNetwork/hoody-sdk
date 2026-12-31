// Plus, Pro and Bare metal for an account without a server: the Servers page's own cards in their short form (Billing's Brief), so
// names, prices, words and buttons are the same in both places. The terminal draws its own (ServerCards.term.tsx).
import { Skeleton, lazyPanel, useLiveLocation, useStrings } from '@kit';
import { loadBrief } from '../billing/links';
import type { useOffers } from './data';
import strings from './strings.en.json';

const Brief = lazyPanel(loadBrief, 'Brief', { fallback: <Skeleton variant="detail" rows={6} /> });

export interface ServerCardsProps {
  /** What this session may buy. */
  shared: boolean;
  metal: boolean;
  /** What is on sale, as the page around the cards knows it. */
  reads: ReturnType<typeof useOffers>;
  /** The terminal's one accent stands on the first offer; the web's cards keep the Servers page's own dark buttons. */
  accent: boolean;
}

export function ServerCards({ shared, metal }: ServerCardsProps) {
  const t = useStrings(strings);
  const at = useLiveLocation();
  return <div role="group" aria-label={t('offer.label')} data-offers=""><Brief shared={shared} whole={metal} from={at().pathname} /></div>;
}
