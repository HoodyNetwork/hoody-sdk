// Twelve months of earnings as blocks, and the exact amounts with reversals in a table one press below. The API lists only
// months with earnings, so a month it leaves out earned nothing. Earned includes credit still on hold.
import { createColumnHelper, DataTable, Disclosure, useDataView, useNow, useSearch } from '@kit';
import { commerceRules } from '@core';
import { hubLocale } from '@kit/pure';
import { useMemo } from 'react';
import { monthLabel, type Month } from '../logic';
import s from './look.module.css';
import { Reading } from '@kit/look';
import { Columns } from '@kit/look/Columns';
import type { T } from './types';

const col = createColumnHelper<Month>();
const key = (year: number, month: number) => {
  const d = new Date(Date.UTC(year, month, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** The twelve calendar months that end with this one, or with the newest the API lists. */
function lastTwelve(rows: readonly Month[], now: number): string[] {
  const d = new Date(now);
  const last = rows.reduce((a, r) => (r.month > a ? r.month : a), key(d.getUTCFullYear(), d.getUTCMonth()));
  const [year, month] = last.split('-').map(Number) as [number, number];
  return Array.from({ length: 12 }, (_, i) => key(year, month - 12 + i));
}

const short = (month: string) => new Intl.DateTimeFormat(hubLocale(), { month: 'short', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));

function Chart({ t, rows }: { t: T; rows: Month[] }) {
  const now = useNow(false);
  const cents = new Map(rows.map((r) => [r.month, commerceRules.buy.centsFromUsdString(r.earned)]));
  const items = lastTwelve(rows, now).map((month) => {
    const value = cents.get(month) ?? 0;
    const amount = commerceRules.buy.fmtCents(value);
    return { id: month, name: short(month), value, amount, says: t('brought.month', { month: monthLabel(month), amount }) };
  });
  // In cents: no step under a dollar.
  return <Columns items={items} least={100} scaleLabel={(at) => commerceRules.buy.fmtCents(at).replace(/\.00$/, '')} />;
}

export function Monthly({ t, rows, earned }: { t: T; rows: Month[]; earned?: number | null }) {
  const columns = useMemo(
    () => [
      col.accessor('month', { header: t('monthly.month'), meta: { pinned: true, minWidth: 100 }, cell: (c) => monthLabel(c.getValue()) }),
      col.accessor('earned', { header: t('monthly.earned'), meta: { priority: 1, minWidth: 88, mono: true, align: 'end' }, cell: (c) => commerceRules.usdText(c.getValue()) }),
      col.accessor('reversed', { header: t('monthly.reversed'), meta: { priority: 2, minWidth: 112, mono: true, align: 'end' }, cell: (c) => commerceRules.usdText(c.getValue()) }),
    ],
    [t],
  );
  const view = useDataView({ rows, columns, getRowId: (r: Month) => r.month, search: false, param: 'month' });
  const sorted = useSearch().monthsort !== undefined;
  if (!rows.length) return <p className={s.say}>{t('monthly.empty')}</p>;
  return (
    <div className={s.block} id="referral-monthly">
      <Reading value={commerceRules.buy.fmtCents(earned)} label={t('brought.earned')} />
      <Chart t={t} rows={rows} />
      <Disclosure title={t('brought.table')} defaultExpanded={sorted}>
        <p className={s.say}>{t('monthly.caption')}</p>
        <DataTable
          label={t('monthly.title')}
          columns={columns}
          view={view}
          search={false}
          noViewMenu
          onRowAction={false}
          countLabel={(n) => t('monthly.count', { count: n })}
          emptySpec={{ title: t('monthly.empty'), body: t('monthly.caption'), icon: 'wallet' }}
        />
      </Disclosure>
    </div>
  );
}
