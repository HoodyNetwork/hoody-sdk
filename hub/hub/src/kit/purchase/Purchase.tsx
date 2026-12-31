// The parts every purchase in the Hub is made of, in the order they are read: PurchaseItem (what you buy), then the page's
// own choices (PlaceChoice, the owner of a domain), then PurchasePay (what it costs now, what comes later, the wallet),
// and after the press PurchaseDone. The two other answers are the kit's own: OutcomeBanner says refused and "may have
// gone through". A purchase page passes its words and amounts; it draws no price block of its own.
// Nothing here adds up, reads or sends: every amount is the caller's, already formatted.
import type { ReactNode } from 'react';
import { CountryFlag } from '../controls/CountryFlag';
import { StatusPill } from '../data/Display';
import { Ledger, type LedgerRow } from '../data/Ledger';
import { Icon, type IconName } from '../icons';
import { Heading } from '../layouts/anatomy/Heading';
import { useStrings } from '../strings';
import s from './Purchase.module.css';
import strings from './Purchase.strings.en.json';

export interface PurchaseItemProps {
  /** What is bought, by the name the person knows ("Plus", "ada-studio.com"). */
  name: ReactNode;
  /** Icon of the kind of thing. */
  icon?: IconName;
  /** The words over the name; default "You buy". */
  label?: string;
  /** One or two sentences: what it is, and what stays as it is. */
  children?: ReactNode;
}

/** What is bought: the first thing in a purchase. */
export function PurchaseItem({ name, icon, label, children }: PurchaseItemProps) {
  const t = useStrings(strings);
  const over = label ?? t('buy.item');
  return (
    <div role="group" aria-label={over} className={s.item} data-purchase="item">
      <span className={s.cap}>{icon && <Icon name={icon} size="sm" />}{over}</span>
      {/* The block keeps the page's side (right in Arabic); the name inside it keeps its own direction. */}
      <div className={s.name}><bdi>{name}</bdi></div>
      {children && <div className={s.about}>{children}</div>}
    </div>
  );
}

/** The choices of a purchase, between what it is and what it costs: two short ones stand side by side. */
export function PurchaseChoices({ children }: { children: ReactNode }) {
  return <div className={s.choices} data-purchase="choices">{children}</div>;
}

/** The wallet beside a price. */
export interface PurchaseWallet {
  /** The balance now. */
  now: ReactNode;
  /** The balance once this is paid; leave it out when it isn't known for sure. */
  after?: ReactNode;
}

/** One line about a later charge ("Then each year $18.99"). */
export interface PurchaseLater {
  text: string;
  /** The amount after the words, when it stands on its own. */
  amount?: string;
  /** Why that amount needs a second look (much more than the first year): it is marked, and says this on a press. */
  warn?: string;
}

export interface PurchasePayProps {
  /** What is charged at the press. */
  amount: string;
  /** What the amount is for, with its place ("Plus in Frankfurt, Germany"). */
  what?: string;
  /** What is charged later, and when; one line each. */
  then?: readonly PurchaseLater[];
  /** Lines under the price: what the amount is made of when that is more than one thing, or what the price answer says
   *  about the wallet when it gives no balance ("Your wallet: Covers this price"). */
  rows?: readonly LedgerRow[];
  /** The wallet's amounts, for a purchase whose answer names them. */
  wallet?: PurchaseWallet;
  /** Lines between the two wallet lines (credit that is used first). */
  credit?: readonly LedgerRow[];
  /** The wallet is short: by how much, and the way to add it. */
  short?: { amount: ReactNode; action?: ReactNode };
}

/** What is paid now, what comes later, and what the wallet holds before and after. */
export function PurchasePay({ amount, what, then = [], rows = [], wallet, credit = [], short }: PurchasePayProps) {
  const t = useStrings(strings);
  const over = t('buy.pay');
  const lines: LedgerRow[] = [
    ...rows,
    ...(wallet ? [{ id: 'wallet-now', label: t('buy.walletNow'), amount: wallet.now }] : []),
    ...credit,
    ...(wallet && wallet.after !== undefined && !short ? [{ id: 'wallet-after', label: t('buy.walletAfter'), amount: wallet.after }] : []),
    ...(short ? [{ id: 'short', label: t('buy.short'), amount: <span data-short="">{short.amount}</span>, tone: 'warn' as const, ...(short.action ? { note: <div className={s.act}>{short.action}</div> } : {}) }] : []),
  ];
  return (
    <div role="group" aria-label={over} className={s.pay} data-purchase="pay">
      <div className={s.now}>
        <span className={s.payLabel}>{over}</span>
        <span className={s.amount}><bdi dir="ltr">{amount}</bdi></span>
        {what && <div className={s.what}>{what}</div>}
        {then.map((l) => (
          <div key={l.text} className={s.then}>
            {l.text}
            {l.amount && <>{' '}{l.warn ? <StatusPill plain dot tone="warn" tip={l.warn}>{l.amount}</StatusPill> : <bdi>{l.amount}</bdi>}</>}
          </div>
        ))}
      </div>
      {lines.length > 0 && <div className={s.lines}><Ledger label={t('buy.lines')} rows={lines} /></div>}
    </div>
  );
}

export interface PurchaseDoneProps {
  /** What happened ("Plus is yours"). */
  title: string;
  /** What was charged, and until when it is paid; one line each. */
  lines?: readonly string[];
  /** Where it is, as the answer says: its country code and the whole sentence. */
  place?: { code: string; text: string };
}

/** The purchase went through. Only for an answer that says so. */
export function PurchaseDone({ title, lines = [], place }: PurchaseDoneProps) {
  const t = useStrings(strings);
  return (
    <div role="group" aria-label={t('buy.done')} className={s.item} data-purchase="done">
      <span className={s.cap}><Icon name="check-circle" size="sm" />{t('buy.done')}</span>
      <div className={s.name}><Heading>{title}</Heading></div>
      {lines.map((l) => <div key={l} className={s.about}>{l}</div>)}
      {place && <p className={s.where}><CountryFlag code={place.code}>{place.text}</CountryFlag></p>}
    </div>
  );
}
