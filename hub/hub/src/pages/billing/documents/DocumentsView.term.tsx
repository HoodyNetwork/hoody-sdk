// Billing > Documents in the terminal: the document summaries, natively (number, issue date, status, amount, and the type
// where the width allows; the same server paging, number search, filters and sort as the web), and one hand-off to the web
// Hub for everything that shows identity or changes anything: billing details, a document's detail, its PDF, an invoice
// for a past purchase and a replacement. The hand-off comes first, so a short terminal shows it before the table. The
// terminal hands off the page path only (no ?view=), so its words say to select Documents there. It reads no billing
// details and no document detail, and sends no change.
import { DataTable, Handoff, StatusPill, useDataView, useStrings } from '@kit';
import { useMemo, useState } from 'react';
import strings from '../strings.en.json';
import { Section } from '../parts/Bits';
import { kindWord, statusTone, statusWord, useDocColumns } from './columns';
import { useDocList } from './data';
import { DOC_KINDS, STATUS_FILTERS, type DocSummary, listQuery } from './logic';
import type * as Web from './DocumentsView';

const PAGE = 20;

export const DocumentsView: typeof Web.DocumentsView = ({ banned }) => {
  const t = useStrings(strings);
  const web = useDocColumns(t);
  // The status is what a row is for here: a compact cell (the status word alone, no mark) that keeps its place at 80
  // columns; the type is the column a narrow terminal drops first.
  const columns = useMemo(
    () =>
      web.map((c) => {
        if (c.id === 'status') {
          return {
            ...c,
            meta: { ...c.meta, width: '90px', priority: 1 },
            cell: (x: { row: { original: DocSummary } }) => <StatusPill tone={statusTone(x.row.original.status)}>{statusWord(t, x.row.original.status)}</StatusPill>,
          } as typeof c;
        }
        if (c.id === 'kind') return { ...c, meta: { ...c.meta, priority: 3 } } as typeof c;
        return c;
      }),
    [web, t],
  );
  const [ask, setAsk] = useState<Record<string, string> | null>(null);
  const list = useDocList(ask ?? {}, { enabled: ask !== null });
  const view = useDataView<DocSummary>({
    rows: ask ? list.data?.rows : undefined,
    columns,
    getRowId: (r) => r.id,
    search: ['number'],
    filters: [
      { id: 'kind', label: t('doc.filter.kind'), value: (r) => r.kind, options: DOC_KINDS.map((k) => ({ value: k, label: kindWord(t, k) })), apply: false },
      { id: 'status', label: t('doc.filter.status'), value: (r) => r.status, options: STATUS_FILTERS.map((s) => ({ value: s, label: statusWord(t, s) })), apply: false },
    ],
    sort: '-issued',
    pageSize: PAGE,
    param: 'doc',
    server: { total: list.data?.total, isLoading: !ask || list.isPending, error: list.error },
  });
  const { query } = view;
  const want = listQuery({ q: query.q, page: query.page, pageSize: PAGE, sort: query.sort, kind: query.filters.kind, status: query.filters.status });
  if (JSON.stringify(want) !== JSON.stringify(ask)) setAsk(want);
  return (
    <>
      {/* A suspended account changes nothing on the web either, so the hand-off offers only what it can still read. */}
      <Handoff size="line" reason={t(banned ? 'doc.term.handoffBanned' : 'doc.term.handoff')} what={t('doc.term.what')} />
      <Section id="documents" title={t('doc.list.title')} description={t('doc.list.desc')}>
        <DataTable<DocSummary>
          label={t('doc.list.title')}
          view={view}
          columns={columns}
          search={t('doc.search')}
          onRetry={() => void list.refetch()}
          onRefresh={() => void list.refetch()}
          noViewMenu
          fill={false}
          countLabel={(n) => t('doc.count', { count: n })}
          noMatch={t('doc.noMatch')}
          emptySpec={{ icon: 'file', title: t('doc.empty.title'), body: t('doc.empty.body') }}
        />
      </Section>
    </>
  );
};
