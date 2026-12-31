// Billing > Documents on the web: the one list of documents. What it is and its number stand together, then the day, the
// state and the amount at the right edge. The terminal keeps the plain columns (columns.tsx).
import { CellLines, MarkCell, PixelSign, RowNote, StatusPill, byLocale, createColumnHelper, useLineColumn, type PixelSignName } from '@kit';
import { useMemo } from 'react';
import { type DocT, dayOf, docDate, kindWord, statusTone, statusWord } from './columns';
import { type DocKind, type DocSummary, displayNumber, docTotal } from './logic';
import s from './documents.module.css';

const SIGN: Partial<Record<DocKind, PixelSignName>> = { wallet_receipt: 'wallet' };

export function useWebColumns(t: DocT) {
  return useMemo(() => {
    const col = createColumnHelper<DocSummary>();
    return [
      col.accessor('number', {
        id: 'number',
        header: t('doc.col.document'),
        meta: { pinned: true, priority: 1, list: 'primary', wraps: true, listWraps: true, minWidth: 156, fitText: (d) => kindWord(t, d.kind), fitType: 'group', fitPad: 52 },
        cell: function DocumentCell({ row: { original: d } }) {
          const beside = useLineColumn('no');
          return (
            <MarkCell mark={<PixelSign name={SIGN[d.kind] ?? 'list'} />}>
              <CellLines>
                <strong className={s.kind}>{kindWord(t, d.kind)}</strong>
                {beside ? null : <RowNote><span className={s.number}>{displayNumber(d.number)}</span></RowNote>}
              </CellLines>
            </MarkCell>
          );
        },
      }),
      // Its number: a column where there is room, else the line under what it is.
      col.accessor((d) => displayNumber(d.number), {
        id: 'no', header: t('doc.col.number'), enableSorting: false, meta: { lineOf: 'number', size: 'fit', list: false },
      }),
      col.accessor('issueDate', { id: 'issued', header: t('doc.col.issued'), meta: { width: '112px', priority: 1, list: 'meta', listWraps: true }, cell: (c) => dayOf(t, c.getValue()) }),
      col.accessor('status', {
        id: 'status',
        header: t('doc.col.status'),
        meta: { width: '84px', priority: 1, list: 'status' },
        cell: ({ row: { original: d } }) => {
          // One word; since when it is void, or that it replaces another, is behind the word.
          const more = d.status === 'void' && d.voidedAt ? t('doc.tip.void', { date: docDate(d.voidedAt) })
            : d.replacesId ? t('doc.tip.replacement') : d.legacy ? t('doc.tip.older') : undefined;
          return <StatusPill tone={statusTone(d.status)} {...(more ? { tip: more } : {})}>{statusWord(t, d.status)}</StatusPill>;
        },
      }),
      col.accessor('amount', {
        id: 'amount',
        header: t('doc.col.amount'),
        meta: { width: '84px', align: 'end', priority: 1, list: 'meta' },
        cell: (c) => <MarkCell gutter={false} weight="strong">{docTotal(c.getValue(), c.row.original.currency)}</MarkCell>,
      }),
    ];
  }, [t]);
}

const month = byLocale((l) => new Intl.DateTimeFormat(l, { month: 'long', year: 'numeric', timeZone: 'UTC' }));

/** The month a document was issued in, on the issuer's calendar (UTC, as its number has it); none without a date. */
export const monthOf = (d: DocSummary): string | undefined => d.issueDate?.slice(0, 7);

/** One heading for each month among these rows, in the order the rows have. */
export function monthsOf(rows: readonly DocSummary[]): { id: string; label: string; level: 3 }[] {
  const ids = [...new Set(rows.map(monthOf).filter((m): m is string => !!m))];
  return ids.map((id) => ({ id, label: month().format(new Date(`${id}-01T00:00:00Z`)), level: 3 }));
}
