// Buying a name in the shared purchase look (kit PurchaseItem, PurchasePay): what is bought, and its price now with every
// later price beside it. The quote says only whether the wallet covers the price, never how much it holds, so the wallet
// is a sentence here, not two amounts.
import { Disclosure, Facts, PurchaseItem, PurchasePay, formatDate, useStrings } from '@kit';
import type { ReactNode } from 'react';
import type { useQuote } from '../data';
import { cents, renewJumps } from '../logic';
import strings from '../strings.en.json';
import buyStrings from './buy.strings.en.json';
import { formatDay } from './common';

type Quote = NonNullable<ReturnType<typeof useQuote>['data']>;
type Fact = { label: string; value: ReactNode };

/** The longest name the Buy button says; a longer one is in the drawer's title and the button says the price alone. */
const NAME_ON_BUTTON = 24;

/** The Buy button's words: the name and the price (the price alone beside a long name). */
export function useBuyLabel(): (name: string, price: string) => string {
  const t = useStrings(strings);
  const tb = useStrings(buyStrings);
  return (name, price) => (name.length <= NAME_ON_BUTTON ? tb('go', { name, price }) : t('buy.cta', { price }));
}

/** What is bought: the name, with Hoody DNS. */
export function BuyName({ name }: { name: string }) {
  const t = useStrings(strings);
  return <PurchaseItem icon="globe" name={name}>{t('buy.dnsNote')}</PurchaseItem>;
}

/** The wallet's answer: a few words beside its name (it covers the price, or not known), or a sentence that it does not.
 *  The way to add what is missing is a row of the checkout's own, under the term. */
export type BuyWallet =
  | { covers: string }
  | { says: string };

export interface BuyPriceProps {
  name: string;
  years: number;
  q: Quote;
  /** The first year's price, for the warning when later years cost far more. */
  firstYear: number | null | undefined;
  /** What the quote says about the wallet; null: nothing. */
  wallet: BuyWallet | null;
  /** The ending renews for several years at once: what one renewal charges. */
  renewal: readonly Fact[];
  /** Browsers open names of this ending over HTTPS only. */
  httpsOnly: boolean;
  /** Prices of what may come later: renewing after expiry, restoring. */
  late: readonly Fact[];
}

/** The words over the choices of the checkout (how many years, and whose name it is registered in), why an order waits
 *  while one of the same name is out, and what is said of a name that is this account's already. */
export function useBuyParts(): { years: string; owner: string; out: string; mine: (name: string, registering: boolean) => string; open: string } {
  const tb = useStrings(buyStrings);
  return { years: tb('years'), owner: tb('owner'), out: tb('out'), mine: (name, registering) => tb(registering ? 'mineSoon' : 'mine', { name }), open: tb('open') };
}

/** The price now and each year after, until when it runs, and (folded) what being late costs. */
export function BuyPrice({ name, years, q, firstYear, wallet, renewal, httpsOnly, late }: BuyPriceProps) {
  const t = useStrings(strings);
  const tb = useStrings(buyStrings);
  return (
    <>
      <PurchasePay
        amount={cents(q.totalCents) ?? t('notYet')}
        what={tb('what', { name, term: t('quote.years', { count: years }) })}
        then={[
          // The offer is about the price above it, so it comes before the later years.
          ...(q.discount ? [{ text: t('quote.discountMeta', { list: cents(q.discount.listRegisterCents) ?? '', date: formatDate(q.discount.endsAt) }) }] : []),
          {
            text: t('quote.thenYear'),
            amount: cents(q.renewalChargeCents) ?? t('notYet'),
            ...(renewJumps(firstYear, q.renewalChargeCents) ? { warn: t('price.renewJumpTip') } : {}),
          },
        ]}
        // Everything about this purchase stands in the one box: until when it runs, how it renews, then the wallet.
        rows={[
          { id: 'expires', label: t('col.expires'), amount: q.newExpiresAt ? formatDay(q.newExpiresAt) : t('notYet') },
          ...renewal.map((f) => ({ id: f.label, label: f.label, amount: f.value })),
          // A sentence has a line of its own: the amount's column never wraps.
          ...(httpsOnly ? [{ id: 'browsers', label: t('quote.browsers'), amount: null, note: t('quote.httpsOnly') }] : []),
          ...(!wallet ? [] : [{
            id: 'wallet',
            label: t('quote.wallet'),
            ...('covers' in wallet ? { amount: wallet.covers } : { amount: null, note: wallet.says }),
          }]),
        ]}
      />
      <Disclosure title={tb('late')}>
        <Facts layout="spec" items={[...late]} />
      </Disclosure>
    </>
  );
}
