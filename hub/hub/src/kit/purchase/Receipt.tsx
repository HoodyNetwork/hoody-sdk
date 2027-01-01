// What a payment costs, as one receipt: what the sum is made of, what is paid today, what the wallet has or lacks, what comes
// later, and quiet notes at the foot. The next step (adding what is missing) is the window's own main button, never a second one
// here. It adds nothing up and reads nothing: each amount is the caller's own, already formatted.
import type { ReactNode } from 'react';
import { InfoTip } from '../overlays/InfoTip';
import s from './Receipt.module.css';

export interface ReceiptRow {
  id: string;
  name: string;
  /** The details behind the name. */
  tip?: string | undefined;
  value: ReactNode;
  /** A quiet second line under the row. */
  note?: ReactNode;
  /** `ok`: a saving. `short`: what is missing. */
  tone?: 'ok' | 'short' | undefined;
}

export interface ReceiptNote {
  id: string;
  /** The words that carry the tooltip, at the start of the sentence. */
  name?: string;
  tip?: string;
  text: ReactNode;
}

export interface ReceiptProps {
  /** The list's accessible name. */
  label: string;
  /** What the sum is made of; none where it is one amount. */
  parts: readonly ReceiptRow[];
  total: { name: string; tip?: string | undefined; amount: string };
  /** The wallet: credit used first, the balance, then what is left or missing. */
  wallet: readonly ReceiptRow[];
  /** Until when it is paid and what comes after. */
  terms: readonly ReceiptRow[];
  /** A switch of the server, as a row of the terms (`data-renew`). */
  children?: ReactNode;
  /** A choice that belongs to the later price. */
  choice?: ReactNode;
  notes: readonly ReceiptNote[];
}

const Name = ({ name, tip }: { name: string; tip?: string | undefined }) => (tip ? <InfoTip text={tip} subject={name}>{name}</InfoTip> : <>{name}</>);

function Row({ r }: { r: ReceiptRow }) {
  return (
    <div data-tone={r.tone} className={r.tone && s[r.tone]}>
      <dt><Name name={r.name} tip={r.tip} /></dt>
      {/* A saving keeps its minus before the amount in a right-to-left language too. */}
      <dd>{r.tone === 'ok' ? <bdi dir="ltr">{r.value}</bdi> : r.value}</dd>
      {r.note && <dd className={s.under}>{r.note}</dd>}
    </div>
  );
}

export function Receipt({ label, parts, total, wallet, terms, children, choice, notes }: ReceiptProps) {
  return (
    <div className={s.receipt}>
      <dl aria-label={label}>
        {parts.map((r) => <Row key={r.id} r={r} />)}
        <div className={s.total}>
          <dt><Name name={total.name} tip={total.tip} /></dt>
          <dd>{total.amount}</dd>
        </div>
        {wallet.map((r) => <Row key={r.id} r={r} />)}
      </dl>
      {(terms.length > 0 || children) && (
        <dl className={s.terms}>
          {terms.map((r) => <Row key={r.id} r={r} />)}
          {children}
        </dl>
      )}
      {choice && <div className={s.choice}>{choice}</div>}
      {notes.length > 0 && (
        <div className={s.notes}>
          {notes.map((n) => <p key={n.id}>{n.name && <Name name={n.name} tip={n.tip} />}{n.text}</p>)}
        </div>
      )}
    </div>
  );
}
