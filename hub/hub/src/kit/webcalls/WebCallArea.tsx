// The runs of a computer's scheduled web requests as an area of a page: which request, its runs, and what stands there while the
// requests are read, when there are none and when they could not be read. The page reads them and keeps the choice in its address.
import { ErrorState, IconButton, Row, RowNote, Skeleton, Stack, useStrings } from '@kit';
import type { ReactNode } from 'react';
import { Area } from '../look';
import { PlainPick } from '../pick';
import strings from './strings.en.json';
import { type WebCallReads, WebCallRuns } from './WebCallRuns';

/** The requests of the computer, being read, or why they could not be. */
export type WebRequests = 'busy' | { error: unknown } | { id: string; name: string }[];

export interface WebCallAreaProps {
  list: WebRequests;
  /** The id of the request whose runs are shown. */
  shown: string | undefined;
  onShow: (id: string) => void;
  reads: WebCallReads;
  /** A new value reads the runs again. */
  tick: number;
  refreshLabel: string;
  onRefresh: () => void;
  /** What stands before the choice of the request: the page's own source list. */
  children?: ReactNode;
}

export function WebCallArea({ list, shown, onShow, reads, tick, refreshLabel, onRefresh, children }: WebCallAreaProps) {
  const t = useStrings(strings);
  const options = Array.isArray(list) ? list.map((r) => ({ value: r.id, label: r.name })) : [];
  return (
    <Area sign="web" title={t('source')} tools={<IconButton icon="reload" size="toolbar" label={refreshLabel} shortcut="R" onPress={onRefresh} />}>
      <Stack gap={3}>
        <Row gap={2} wrap>
          {children}
          {options.length > 0 && <PlainPick size="toolbar" label={t('pick')} options={options} value={options.some((o) => o.value === shown) ? shown : undefined} onChange={onShow} />}
        </Row>
        {shown !== undefined ? <WebCallRuns key={shown} schedule={shown} reads={reads} tick={tick} />
          : list === 'busy' ? <Skeleton rows={3} variant="text" />
            : Array.isArray(list) ? <RowNote>{t('noneOn')}</RowNote>
              : <ErrorState size="compact" title={t('requestsFailed')} error={list.error} onRetry={onRefresh} />}
      </Stack>
    </Area>
  );
}
