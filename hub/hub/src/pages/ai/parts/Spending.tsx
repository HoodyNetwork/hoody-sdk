// Spending: a period, the AI credit line and what each model cost. A cost is shown only when recorded:
// "No cost recorded", never $0.00. The provider's own bill is the final word.
import { createColumnHelper, DataTable, EmptyState, IconButton, MarkCell, SegmentedControl, useDataView, useSearchParam, useStrings } from '@kit';
import { Area, GaugeRows, Reading, Readings } from '@kit/look';
import { useMemo } from 'react';
import { useCredit, useSpend } from '../data';
import { creditAmount, creditText, money, spendTable, type Period, type SpendRow } from '../logic';
import allowance from '../Allowance.strings.en.json';
import strings from '../strings.en.json';
import { useAi } from './ctx';

const col = createColumnHelper<SpendRow>();
// An answer that is not the rollup (a malformed row included): the table says it could not read it, never a shorter list or a $0 total.
const UNREADABLE = { kind: 'failed', code: 'unreadable', status: 200, retryAfter: null, details: {} } as const;
const PAGE = 6;
const PERIODS: Array<{ id: '7d' | '30d' | 'all'; key: Period }> = [
  { id: '7d', key: 'd7' },
  { id: '30d', key: 'd30' },
  { id: 'all', key: 'all' },
];

/** Show spending by model for the selected period. */
export function SpendingSection() {
  const t = useStrings(strings);
  const { m } = useAi();
  // The period is kept in the URL (?period=30d): a reload keeps it; 7 days is the default.
  const [param] = useSearchParam('period');
  const period: Period = PERIODS.find((p) => p.id === param)?.key ?? 'd7';
  const spend = useSpend(period);
  const credit = useCredit();
  // Every answered read is parsed, a null, false or 0 body included (unreadable, never "No cost recorded"); undefined
  // only while nothing has answered.
  const answered = spend.isSuccess || spend.data !== undefined;
  const table = useMemo(() => (answered ? spendTable(spend.data, m.models) : undefined), [answered, spend.data, m.models]);
  const columns = useMemo(
    () => [
      col.accessor('label', {
        header: t('spend.model'), meta: { pinned: true, list: 'primary' },
        cell: (c) => <MarkCell gutter={false} weight="strong">{c.getValue()}</MarkCell>,
      }),
      col.accessor('provider', { header: t('spend.provider'), meta: { priority: 3, list: 'meta' } }),
      col.accessor('calls', { header: t('spend.calls'), meta: { priority: 2, minWidth: 88, align: 'end', list: 'meta', listLabel: true } }),
      col.accessor('rate', {
        header: t('spend.success'), meta: { priority: 4, align: 'end', list: 'meta', listLabel: true },
        cell: (c) => c.getValue() || t('spend.dash'),
      }),
      // Sorted by the number (a dollar charge above sub-cent ones), shown as its money() text, and as wide as that text:
      // "No cost recorded" is longer than 152 px in most languages.
      col.accessor('costUsd', {
        id: 'cost', header: t('spend.cost'), meta: { priority: 1, minWidth: 152, size: 'fit', fitText: (r: SpendRow) => r.cost, align: 'end', list: 'status' },
        cell: (c) => c.row.original.cost,
      }),
    ],
    [t],
  );
  const view = useDataView({ rows: table?.rows, columns, getRowId: (r: SpendRow) => r.id, search: ['label', 'provider'], param: 'spend', pageSize: PAGE, more: true, isLoading: spend.isPending, error: spend.error ?? (table === null ? UNREADABLE : undefined) });
  const ta = useStrings(allowance);
  const creditLine = credit.isPending ? t('spend.creditLoading') : creditText(credit.data);
  const left = credit.isPending ? null : creditAmount(credit.data);
  // Up to six models need no search and no pages: plain rows, the dearest question answered by the two figures above them.
  const few = table && !spend.error && table.rows.length > 0 && table.rows.length <= PAGE ? table.rows : null;
  // With nothing recorded, or a reading that failed, the list has no line of its own: what is left stands above it.
  const leftAlone = !few && !spend.isPending && (!table || !!spend.error || table.rows.length === 0);
  const summaryLine = [table ? t('spend.note', { total: money(table.total) }) : '', creditLine].filter(Boolean).join(' · ');
  return (
    <Area
      title={t('sec.spending')}
      tools={<SegmentedControl label={t('spend.period')} param="period" items={PERIODS.map((p) => ({ id: p.id, label: t(`spend.p.${p.key}` as never) }))} />}
      action={few ? <IconButton icon="reload" label={t('spend.again')} isDisabled={spend.isFetching} onPress={() => void spend.refetch()} /> : undefined}
    >
      {few && table ? (
        <>
          <Readings>
            <Reading size="lg" value={money(table.total)} label={t('spend.recorded')} means={t('spend.bill')} />
            <Reading size="lg" value={left === null ? '–' : `$${left.toFixed(2)}`} label={ta('credit.title')} means={left === null ? creditLine : ta('credit.separate')} />
          </Readings>
          {/* The bar is the model's part of the recorded cost; one without a recorded cost has none. */}
          <GaugeRows label={t('spend.title')} items={few.map((r) => ({
            id: r.id, name: r.label, amount: r.cost,
            line: [r.provider, t('spend.callsLine', { count: r.calls }), r.rate ? t('spend.worked', { rate: r.rate }) : ''].filter(Boolean).join(' · '),
            bar: r.costUsd && table.total ? { share: (r.costUsd / table.total) * 100, says: `${r.label}: ${r.cost}`, calm: true } : undefined,
          }))} />
        </>
      ) : <>{leftAlone && (
        <Readings>
          <Reading size="lg" value={left === null ? '–' : `$${left.toFixed(2)}`} label={ta('credit.title')} means={left === null ? creditLine : ta('credit.separate')} />
        </Readings>
      )}<DataTable
        fill={false}
        label={t('spend.title')}
        columns={columns}
        view={view}
        toolbarNote={summaryLine || undefined}
        onRefresh={() => void spend.refetch()}
        countLabel={(n) => t('count.model', { count: n })}
        onRetry={() => void spend.refetch()}
        empty={<EmptyState size="compact" icon="wallet" title={t("spend.empty")} />}
        noViewMenu
        presentation="auto"
        groupBy={(r) => (r.other ? 'other' : undefined)}
        groups={[{ id: 'other', label: t('spend.other') }]}
      /></>}
    </Area>
  );
}
