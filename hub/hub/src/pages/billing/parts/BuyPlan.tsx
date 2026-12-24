// Buying a plan in the shared purchase look (kit PurchaseItem, PurchasePay, PurchaseDone): what is bought, what it costs
// now and later with the place chosen above it, and the receipt. The Checkout drawer owns the flow; every amount here is
// the quote's or the answer's own.
import { Button, type LedgerRow, PurchaseDone, PurchaseItem, PurchasePay, useStringParts, useStrings } from '@kit';
import type { CheckoutQuote, QuoteLine } from '../checkout-logic';
import { cents } from '../logic';
import { placeName } from '../plans-regions';
import strings from '../strings.en.json';
import type { Word } from '../types';
import { Money, say } from './Bits';
import buyStrings from './buy.strings.en.json';
import type { LocChoice } from './LocationField';

/** The quote's notes that say what is paid later: they stand under the price, the others under the money. */
const LATER: ReadonlySet<string> = new Set(['co.renewsFromWallet', 'buy.paidUntilEff', 'buy.thenTerm', 'buy.thenTermQuarterly', 'buy.thenTermYearly']);
export const paidLater = (w: Word): boolean => LATER.has(w.k);

/** The general wallet and Referral credit as the quote's lines say them; credit 0 without a line, null when not an amount. */
const purse = (q: CheckoutQuote): { general: number | null; credit: number | null } => {
  const credit = q.lines.find((l) => l.label === 'buy.referral');
  return { general: q.lines.find((l) => l.label === 'buy.wallet')?.cents ?? null, credit: credit ? (credit.cents ?? null) : 0 };
};

/** The general wallet now, the server's newest number: a purchase refused for the wallet brings a newer balance than the
 *  quote's lines, and what is missing is counted from that one. Null when no amount is known, or when the newer balance
 *  can't be told apart from Referral credit. */
export function walletNow(q: CheckoutQuote): number | null {
  const { general, credit } = purse(q);
  if (general === null || q.balanceCents === null) return null;
  return credit === 0 ? q.balanceCents : credit !== null && general + credit === q.balanceCents ? general : null;
}

/** The general wallet once this is paid: Referral credit goes first, the wallet pays the rest. Null while the quote's
 *  own numbers don't add up to what can be spent, or don't cover the charge. */
export function walletAfter(q: CheckoutQuote): number | null {
  const { general, credit } = purse(q);
  if (general === null || credit === null || q.balanceCents !== general + credit) return null;
  const after = general - Math.max(0, q.chargeCents - credit);
  return after >= 0 ? after : null;
}

/** The months the answer's amount pays for: a price that came back for another term than the one asked for goes with
 *  that term ("$100.00 each year", never "$100.00 each month"); null when the answer names none. */
export function paidForMonths(q: CheckoutQuote, asked: number): number | null {
  if (q.blocked?.k === 'term.unread') return null;
  return q.blocked?.k === 'term.mismatch' ? Number(q.blocked.v?.count) : asked;
}

/** What is bought: the plan, that it adds a server, and that the free one stays. */
export function BuyItem({ plan, adds, freeServer }: { plan: string; adds: Word | null; freeServer: string | null }) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  return (
    <PurchaseItem icon="hoody-virtual-server" name={plan}>
      {adds || freeServer ? <>{adds && say(t, adds)}{adds && freeServer && ' '}{freeServer && tp('keepsFree', { server: <b>{freeServer}</b> })}</> : null}
    </PurchaseItem>
  );
}

export interface BuyPayProps {
  q: CheckoutQuote;
  plan: string;
  /** The place chosen; null: Automatic. */
  chosen: LocChoice | null;
  /** The purchase is made on another page, and its place chosen there: no place is named here. */
  placeElsewhere: boolean;
  /** The purchase was just refused for its place. */
  refused: boolean;
  short: number;
  onFunds: (() => void) | null;
  lock: boolean;
}

/** The price: now, for what and where, then later, then the wallet before and after (or what is missing). Every amount is
 *  the quote's: the plan list's own price is never said here, it may be an older one. */
export function BuyPay({ q, plan, chosen, placeElsewhere, refused, short, onFunds, lock }: BuyPayProps) {
  const t = useStrings(strings);
  const tb = useStrings(buyStrings);
  const at = q.lines.findIndex((l) => l.strong);
  const order = q.lines.slice(0, Math.max(0, at));
  const row = (l: QuoteLine): LedgerRow => ({
    id: l.label,
    label: l.note ? `${t(l.label, l.vars)} (${say(t, l.note)})` : t(l.label, l.vars),
    amount: <Money cents={l.cents} {...(l.tone === 'ok' ? { sign: '-' as const } : {})} />,
    ...(l.tone ? { tone: l.tone } : {}),
  });
  const now = walletNow(q);
  const after = walletAfter(q);
  // The place is said only when the price read answers for it, and never after a refusal of it.
  const place = placeElsewhere || refused ? null : (q.place ?? null);
  const what = !place ? plan
    : !chosen ? tb('what.inAuto', { plan, place: placeName(place) })
      : place.region === chosen.code ? tb('what.in', { plan, place: chosen.name }) : plan;
  const later = q.notes.filter(paidLater);
  return (
    <PurchasePay
      amount={cents(q.chargeCents)}
      what={what}
      then={later.map((w) => ({ text: say(t, w) }))}
      // One line that only repeats the price is left out.
      rows={order.length === 1 && order[0]!.cents === q.chargeCents && !order[0]!.note ? [] : order.map(row)}
      {...(now !== null ? { wallet: { now: <Money cents={now} />, ...(after !== null ? { after: <Money cents={after} /> } : {}) } } : {})}
      // Beside the wallet's amount only: without one, the credit read with it is not known to be right either.
      credit={now === null ? [] : q.lines.filter((l) => l.label === 'buy.referral').map(row)}
      {...(short > 0
        ? { short: { amount: <Money cents={short} />, ...(onFunds ? { action: <Button variant="secondary" size="sm" isDisabled={lock} onPress={onFunds}>{t('addFunds')}</Button> } : {}) } }
        : {})}
    />
  );
}

/** The receipt: what was charged, until when it is paid, and where the new server is (only as the answer says). */
export function BuyDone({ title, charged, until, place }: { title: string; charged: string; until: string | null; place: { region: string; country: string; city: string } | null }) {
  const t = useStrings(strings);
  return (
    <PurchaseDone
      title={title}
      lines={[charged, ...(until ? [t('co.paidUntil', { date: until })] : [])]}
      {...(place ? { place: { code: place.country, text: t('loc.in', { place: placeName(place) }) } } : {})}
    />
  );
}
