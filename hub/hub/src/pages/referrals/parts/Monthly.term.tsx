// The months with earnings in the last 12, newest first, as the API lists them (a month without earnings is not a
// row). Earned includes credit still on hold. A kit table under the `month` URL prefix: Month, Earned and Reversed sort
// (`?monthsort=`), the amounts are mono cells (tabular numerals), end-aligned so the cents line up. These columns have
// short contents, so the pinned Month column keeps a small floor and Reversed stays on a phone. Refresh is the page
// header's (view.tsx): an empty table draws no toolbar to hold it.
import { AnatomySection, createColumnHelper, DataTable, useDataView } from '@kit';
import { commerceRules } from '@core';
import { useMemo } from 'react';
import { monthLabel, type Month } from '../logic';
import type { T } from './types';

const col = createColumnHelper<Month>();

export function Monthly({ t, rows }: { t: T; rows: Month[]; earned?: number | null }) {
  const columns = useMemo(
    () => [
      col.accessor('month', { header: t('monthly.month'), meta: { pinned: true, minWidth: 100 }, cell: (c) => monthLabel(c.getValue()) }),
      col.accessor('earned', { header: t('monthly.earned'), meta: { priority: 1, minWidth: 88, mono: true, align: 'end' }, cell: (c) => commerceRules.usdText(c.getValue()) }),
      col.accessor('reversed', { header: t('monthly.reversed'), meta: { priority: 2, minWidth: 112, mono: true, align: 'end' }, cell: (c) => commerceRules.usdText(c.getValue()) }),
    ],
    [t],
  );
  const view = useDataView({ rows, columns, getRowId: (r: Month) => r.month, search: false, param: 'month' });
  return (
    <AnatomySection id="referral-monthly" headingStyle="feature" title={t('monthly.title')} description={rows.length ? t('monthly.caption') : undefined} state={{ kind: 'ready' }} flush>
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
    </AnatomySection>
  );
}
