// The servers on offer to an account with no computer: Plus, Pro and Bare metal, each with its real price and one button. Shown on
// Get started and on Home's setup card. On the web they are the Servers page's own cards in their short form, in the terminal the
// kit's plan cards (ServerCards.tsx, ServerCards.term.tsx).
// What this session may not buy is left out; with nothing left, the kit's line says where to go.
import { hostEnv, isFramed, useCan } from '@core';
import { FreePlanAvailability, Heading, RowNote, Stack, Widget, usePageLink, useStrings } from '@kit';
import { links as billing } from '../billing/links';
import { Arrival } from './arrival';
import s from './arrival.module.css';
import { useOffers } from './data';
import { Included } from './Included';
import type { Stage } from './logic';
import { OrLine } from './OrLine';
import { ServerCards } from './ServerCards';
import strings from './strings.en.json';

/** The offers this session can buy here: the page is served, not framed, an account session holds the permission. */
export function useOfferWays(): { shared: boolean; metal: boolean; any: boolean } {
  const page = usePageLink('billing');
  const owner = useCan('account');
  const plans = useCan('financial.subscriptions.purchase');
  const rent = useCan('financial.server_rental.rent_servers');
  const open = !!page && owner && !isFramed();
  return { shared: open && plans, metal: open && rent, any: open && (plans || rent) };
}

/** Whether the offers have something to sell: no only once every read this session has says there is nothing. A read that
 *  is out or failed is no such answer. `show`: whether the page shows the offers at all (nothing is read otherwise). */
export function useOnSale(show: boolean): boolean {
  const { shared, metal } = useOfferWays();
  const reads = useOffers(show && shared, show && metal);
  return !show || (shared && reads.shared.state !== 'none') || (metal && reads.metal.state !== 'none');
}

/** The offer the page's accent stands on: the first one there is something to buy from. The button of a step above the
 *  offers that leads to the same place (Home's Start here), or null with nothing to buy. `show`: as useOnSale's. */
export function useFirstOffer(show: boolean): { label: string; href: string } | null {
  const t = useStrings(strings);
  const { shared, metal } = useOfferWays();
  const reads = useOffers(show && shared, show && metal);
  if (!show) return null;
  if (shared && reads.shared.state !== 'none') return { label: t('offer.shared.go'), href: billing.view('plans') };
  return metal && reads.metal.state !== 'none' ? { label: t('offer.metal.go'), href: billing.servers() } : null;
}

/** The setup card's title and line where the offers are what it is about (an account asked for an invite code), what a
 *  code gives, and the words of the press that leads to its field. */
export function useOfferWords(): { title: string; body: string; code: string; haveCode: string } {
  const t = useStrings(strings);
  return { title: t('offer.title'), body: t('offer.body'), code: t('offer.code'), haveCode: t('offer.haveCode') };
}

export interface OffersProps {
  /** The page's one accent stands on the first offer (in the terminal; the web's cards have the Servers page's dark buttons).
   *  Off while another control of the page holds it. */
  accent?: boolean;
  /** Words over the cards, where the card's own title speaks of something else: `queue` for a person on the list for a free
   *  server (who keeps the place), `other` for any other state. */
  intro?: 'queue' | 'other';
}

export function Offers({ accent = true, intro }: OffersProps) {
  const t = useStrings(strings);
  const { shared, metal, any } = useOfferWays();
  const reads = useOffers(shared, metal);
  if (!any) return <FreePlanAvailability mode="choices" compact />;
  const sells = (shared && reads.shared.state !== 'none') || (metal && reads.metal.state !== 'none');
  if (!sells) return <RowNote>{t('offer.none')}</RowNote>;
  const offers = (
    <Stack gap={3}>
      {intro && (
        <Stack gap={1}>
          <Heading>{t(intro === 'queue' ? 'skip.action' : 'skip.title')}</Heading>
          {intro === 'queue' && <RowNote>{t('skip.note')}</RowNote>}
        </Stack>
      )}
      <Stack gap={5}>
        <ServerCards shared={shared} metal={metal} reads={reads} accent={accent} />
        <Included />
      </Stack>
    </Stack>
  );
  return intro === 'queue' && hostEnv().browserPage === true ? <div className={s.past}>{offers}</div> : offers;
}

/** The head of the other way in, under the offers: "or", then what an invite code gives. The field or the button for it
 *  follows. Not drawn where nothing is on sale: the code is then the only way. `title`, `note`: for a refused code, that
 *  it did not work (where no field says it) and what to do about it. */
export function OrInvite({ title, note }: { title?: string; note?: string }) {
  const t = useStrings(strings);
  return (
    <>
      <OrLine>{t('offer.or')}</OrLine>
      <div className={s.other}>
        <Stack gap={1}>
          <Heading>{title ?? t('offer.codeTitle')}</Heading>
          <RowNote>{note ?? t('offer.code')}</RowNote>
        </Stack>
      </div>
    </>
  );
}

/** An account the Free plan is not open to: the whole setup card is the offers. Only where useOfferWays says `any`
 *  and something is on sale. */
export function BuyServer() {
  const t = useStrings(strings);
  const stage: Stage = { kind: 'choose', mode: 'unavailable' };
  const offers = <Offers />;
  if (hostEnv().browserPage !== true) return <Widget size="l" fit title={t('offer.title')}><Stack gap={3}><RowNote>{t('offer.unavailable')}</RowNote>{offers}</Stack></Widget>;
  return <Arrival title={t('offer.title')} description={t('offer.unavailable')} stage={stage} scene="offers">{offers}</Arrival>;
}
