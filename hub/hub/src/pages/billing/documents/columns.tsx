// Billing > Documents: the documents table's columns and the words of a document's kind and status, shared by the web view
// and its terminal sibling (both draw the same summaries).
import { StatusPill, byLocale, createColumnHelper, type Tone, type useStrings } from '@kit';
import { useMemo } from 'react';
import type strings from '../strings.en.json';
import { type DocKind, type DocStatus, type DocSummary, displayNumber, docTotal } from './logic';

export type DocT = ReturnType<typeof useStrings<typeof strings>>;

const KIND_KEY = {
  invoice: 'doc.kind.invoice',
  wallet_receipt: 'doc.kind.wallet_receipt',
  credit_note: 'doc.kind.credit_note',
  credit_advice: 'doc.kind.credit_advice',
  legacy: 'doc.kind.legacy',
} as const satisfies Record<DocKind, string>;
const STATUS_KEY = {
  draft: 'doc.status.draft',
  sent: 'doc.status.sent',
  paid: 'doc.status.paid',
  void: 'doc.status.void',
  issued: 'doc.status.issued',
} as const satisfies Record<DocStatus, string>;
const STATUS_TONE: Record<DocStatus, Tone> = { draft: 'neutral', sent: 'accent', paid: 'ok', void: 'neutral', issued: 'info' };

export const kindWord = (t: DocT, k: DocKind): string => t(KIND_KEY[k]);
export const statusWord = (t: DocT, s: DocStatus): string => t(STATUS_KEY[s]);
export const statusTone = (s: DocStatus): Tone => STATUS_TONE[s];
const utcDay = byLocale((l) => new Intl.DateTimeFormat(l, { dateStyle: 'medium', timeZone: 'UTC' }));
/** A document's date on the issuer's calendar (UTC, as its number and PDF have it), in the language in use: an invoice
 *  issued at 00:30 UTC on 17 December reads 17 December wherever it is opened. */
export const docDate = (iso: string): string => utcDay().format(new Date(iso));
/** A date the API gave, or the words for none. */
export const dayOf = (t: DocT, iso: string | null): string => (iso ? docDate(iso) : t('doc.noDate'));

/** What a summary row says beside its status: replaced, a replacement, an older document. */
export function rowMark(t: DocT, d: DocSummary): string | null {
  if (d.status === 'void' && d.voidedAt) return t('doc.mark.voided', { date: docDate(d.voidedAt) });
  if (d.replacesId) return t('doc.mark.replacement');
  if (d.legacy) return t('doc.mark.older');
  return null;
}

/** The documents table's columns: number, kind, issue date, status and amount. Sorting runs on the server. */
export function useDocColumns(t: DocT) {
  return useMemo(() => {
    const col = createColumnHelper<DocSummary>();
    return [
      col.accessor('number', { id: 'number', header: t('doc.col.number'), meta: { pinned: true, mono: true, listLabel: true }, cell: (c) => displayNumber(c.getValue()) }),
      col.accessor('kind', { id: 'kind', header: t('doc.col.kind'), meta: { width: '110px', priority: 2 }, cell: (c) => kindWord(t, c.getValue()) }),
      col.accessor('issueDate', { id: 'issued', header: t('doc.col.issued'), meta: { width: '120px', priority: 1 }, cell: (c) => dayOf(t, c.getValue()) }),
      col.accessor('status', {
        id: 'status',
        header: t('doc.col.status'),
        meta: { width: '200px', priority: 2 },
        cell: (c) => {
          const mark = rowMark(t, c.row.original);
          return <StatusPill tone={statusTone(c.getValue())}>{mark ? t('doc.statusWithMark', { status: statusWord(t, c.getValue()), mark }) : statusWord(t, c.getValue())}</StatusPill>;
        },
      }),
      col.accessor('amount', { id: 'amount', header: t('doc.col.amount'), meta: { width: '100px', align: 'end', priority: 1 }, cell: (c) => docTotal(c.getValue(), c.row.original.currency) }),
    ];
  }, [t]);
}
