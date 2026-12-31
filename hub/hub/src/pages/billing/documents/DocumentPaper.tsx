// Billing > Documents: one document drawn as the paper it is, the same form for an invoice, a receipt and a credit: who sold it
// to whom, its number and dates, what was bought and for which days, the total with its tax line, how it was paid, and the
// documents that belong to it. Everything stands as issued. The Hub is given no tax amount, only the seller's own statement
// about tax, so that statement is the tax line; without one there is none.
import { CopyButton, LinkButton, SR_ONLY, TextButton, cx, maskId, useStrings, type Fact } from '@kit';
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { wayOf } from './way';
import strings from '../strings.en.json';
import { dayOf, docDate, kindWord } from './columns';
import { type DocDetail, type DocRef, displayNumber, docLine, docState, docTotal, settleView } from './logic';
import words from './paper.strings.en.json';
import s from './paper.module.css';

/** One party. The name and the address stand plain, as on paper (their labels are for a screen reader), the rest with its label. */
function Side({ title, items }: { title: string; items: readonly Fact[] }) {
  const t = useStrings(strings);
  return (
    <div className={s.side}>
      <h3 className={s.name}>{title}</h3>
      <dl>
        {items.map((f, i) => (
          <div key={i} className={s.pair}>
            <dt className={i === 0 || f.label === t('doc.f.address') ? SR_ONLY : s.name}>{f.label}</dt>
            <dd className={i === 0 ? s.who : undefined}>{f.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const Facts = ({ items }: { items: readonly { label: ReactNode; value?: ReactNode }[] }) => (
  <dl className={s.facts}>
    {items.map((f, i) => <div key={i}><dt className={s.name}>{f.label}</dt><dd>{f.value}</dd></div>)}
  </dl>
);

/** Everything the sheet stands in carries `data-paper-way`, up to the page itself, while the sheet is there: printed, only that way and
 *  the sheet are left (paper.module.css). Written anew before each print, as the window around it may have been drawn anew. */
function usePaperWay(sheet: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const marked = new Set<Element>();
    const mark = () => { for (let el = sheet.current?.parentElement; el; el = el.parentElement) { el.setAttribute('data-paper-way', ''); marked.add(el); } };
    mark();
    window.addEventListener('beforeprint', mark);
    return () => {
      window.removeEventListener('beforeprint', mark);
      for (const el of marked) el.removeAttribute('data-paper-way');
    };
  }, [sheet]);
}

/** `seller`, `buyer`: the parties in words, the name first; no buyer: `noBuyer` says why. */
export function DocumentPaper({ d, seller, buyer, noBuyer, payment, onOpenDoc }: {
  d: DocDetail; seller: readonly Fact[]; buyer: readonly Fact[]; noBuyer: string | null; payment: readonly Fact[]; onOpenDoc: (id: string) => void;
}) {
  const t = useStrings(strings);
  const w = useStrings(words);
  const sheet = useRef<HTMLElement>(null);
  usePaperWay(sheet);
  const credit =d.kind === 'credit_note' || d.kind === 'credit_advice';
  const to = w(credit ? 'to.credit' : d.kind === 'wallet_receipt' ? 'to.receipt' : 'to');
  const settled = settleView(d);
  const facts = [
    { label: w('number'), value: <span className={s.number}>{displayNumber(d.number)}<CopyButton text={d.number} label={w('number.copy')} /></span> },
    { label: t('doc.f.issued'), value: dayOf(t, d.issueDate) },
    // Said once: the payment has its own day under the total.
    ...(d.paidDate && !settled?.at ? [{ label: t('doc.f.paid'), value: docDate(d.paidDate) }] : []),
    ...(d.voidedAt ? [{ label: t('doc.f.voided'), value: docDate(d.voidedAt) }] : []),
    ...(d.transactionId ? [{ label: t('doc.f.payment'), value: <span className={s.number}>{maskId(d.transactionId)}<CopyButton text={d.transactionId} label={w('payment.copy')} /></span> }] : []),
  ];
  // The way to the server or reservation it is about; a domain and an image have none.
  const about = d.belongsTo;
  const href = wayOf(about);
  const way = about && href ? { href, label: about.type === 'reservation' ? w('way.reservation') : about.name ? w('way', { name: about.name }) : w('way.server') } : null;
  // A sale with credits against it: what was credited and what remains (as the API reckons both).
  const credited = d.kind === 'invoice' && d.creditedAmount !== null && d.creditedAmount > 0;
  const refs: { id: string; label: string; ref: DocRef }[] = [
    ...(d.replacedBy && docState(d) !== 'replaced' ? [{ id: 'next', label: t('doc.link.replacedBy'), ref: d.replacedBy }] : []),
    ...(d.replaces ? [{ id: 'prev', label: t('doc.link.replaces'), ref: d.replaces }] : []),
    ...(d.original ? [{ id: 'orig', label: t('doc.link.original'), ref: d.original }] : []),
  ];
  const money = (label: string, amount: string, className?: string) => (
    <div className={cx(s.line, className)}><dt>{label}</dt><dd className={s.money}>{amount}</dd></div>
  );
  return (
    <article ref={sheet} className={s.paper}data-document-paper="">
      <p className={s.kind} aria-hidden="true">{kindWord(t, d.kind)}</p>
      <div className={s.sides}>
        {seller.length ? <Side title={w('from')} items={seller} /> : null}
        {noBuyer !== null ? <div className={s.side}><h3 className={s.name}>{to}</h3><p>{noBuyer}</p></div> : buyer.length ? <Side title={to} items={buyer} /> : null}
      </div>
      <Facts items={facts} />
      <div>
        <dl aria-label={t('doc.drawer.items')}>
          {d.items.map((it, i) => (
            <div key={i} className={s.line}>
              <dt>
                <span className={s.what}>{it.description}</span>
                {/* The lines as issued: which server, where, what hardware. */}
                {it.details.map((x, n) => <span key={n} className={s.detail}>{x}</span>)}
                {it.periodStart && it.periodEnd ? <span className={s.detail}>{w('period', { from: docDate(it.periodStart), to: docDate(it.periodEnd) })}</span> : null}
                {way && i === 0 ? <span className={s.way}><LinkButton size="sm" href={way.href}>{way.label}</LinkButton></span> : null}
              </dt>
              <dd className={s.money}>{docLine(d.kind, it.amount, d.currency)}</dd>
            </div>
          ))}
          <div className={cx(s.line, s.total)} data-ledger-total="">
            <dt>{t(credit ? 'doc.totalCredited' : 'doc.total')}</dt>
            <dd className={s.money}>{docTotal(d.amount, d.currency)}</dd>
          </div>
          {credited ? money(t('doc.f.credited'), docTotal(d.creditedAmount!, d.currency), s.after) : null}
          {credited && d.remainingAmount !== null ? money(t('doc.f.remaining'), docTotal(d.remainingAmount, d.currency), s.after) : null}
          {d.seller?.taxStatement ? <div className={cx(s.line, s.after, s.tax)}><dt>{t('doc.seller.taxStatement')}</dt><dd>{d.seller.taxStatement}</dd></div> : null}
        </dl>
      </div>
      {payment.length ? <Facts items={payment} /> : null}
      {refs.length || d.credits.length ? (
        <dl className={s.links}>
          {refs.map((l) => (
            <div key={l.id} className={s.pair}>
              <dt className={s.name}>{l.label}</dt>
              <dd><TextButton literal onPress={() => onOpenDoc(l.ref.id)}>{t('doc.ref', { kind: kindWord(t, l.ref.kind), number: displayNumber(l.ref.number) })}</TextButton></dd>
            </div>
          ))}
          {d.credits.map((c) => (
            <div key={c.id} className={s.pair}>
              <dt className={s.name}>{t('doc.link.credit', { amount: docTotal(c.amount, d.currency) })}</dt>
              <dd><TextButton literal onPress={() => onOpenDoc(c.id)}>{displayNumber(c.number)}</TextButton></dd>
            </div>
          ))}
        </dl>
      ) : null}
    </article>
  );
}
