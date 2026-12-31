// Every app opened on the computer (`?app=opened`): what the old table in Programs could do. Search by name, one state,
// newest or by name, ask the computer how they all are, and each row's own steps (OpenedRows).
import { Button, ComputerLink, EmptyState, ErrorState, LinkButton, Skeleton, useDataView, useIsPhone, useSearchParam, useStringParts, useStrings } from '@kit';
import { ListSearch } from '@kit/data/ListSearch';
import { Area, LookPage, PageLead } from '@kit/look';
import { PlainPick } from '@kit/pick';
import { useEffect, useState } from 'react';
import { LIVE } from '../data';
import { OPEN_FILTERS, openMatches, type OpenFilter } from '../logic';
import { refresh } from '../parts/live';
import { OpenedRows } from './OpenedRows';
import strings from './strings.en.json';
import type { Shelving } from './Tile';
import { appHref, type Thing } from './things';
import s from './shelf.module.css';

const NO_COLUMNS: readonly never[] = [];
/** Rows drawn at once; the rest one press away. */
const STEP = 50;

/** `focus`: the opened app whose row takes the focus as the list is drawn (its key). `onFocused`: the list was drawn, with it or without. */
export function AllOpened({ things, focus, onFocused, ...on }: Shelving & { things: readonly Thing[]; focus?: string | undefined; onFocused?: () => void }) {
  const { a, computer } = on;
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const phone = useIsPhone();
  const view = useDataView({ rows: a.rows, columns: NO_COLUMNS, getRowId: (r) => r.key, search: (r) => [r.name, r.app], param: 'op', context: on.cid });
  // The state stands in the address, under the old table's key: other pages link to what needs attention.
  const [inAddress, setInAddress] = useSearchParam('appf');
  const state: OpenFilter | 'all' = OPEN_FILTERS.find((f) => f === inAddress) ?? 'all';
  const setState = (f: OpenFilter | 'all') => setInAddress(f === 'all' ? undefined : f, { replace: true });
  const [order, setOrder] = useState<'new' | 'name'>('new');
  const [max, setMax] = useState(STEP);
  const found = view.matchedRows;
  const count = (f: OpenFilter | 'all') => found.filter((r) => openMatches(r, f === 'all' ? undefined : f)).length;
  const rows = found.filter((r) => openMatches(r, state === 'all' ? undefined : state)).sort((x, y) => (order === 'name' ? x.name.localeCompare(y.name) || y.startedAt - x.startedAt : y.startedAt - x.startedAt));
  const drawn = !a.opened.isPending || a.rows.length > 0;
  useEffect(() => { if (drawn) onFocused?.(); }, [drawn, onFocused]);
  const label = t('opened', { computer });
  return (
    <LookPage>
      <PageLead title={label} signed={tp('opened', { computer: <ComputerLink name={computer} id={on.cid} /> })} sign="pulse" more={<LinkButton href={appHref.shelf} icon="arrow-left" chip={false}>{t('back')}</LinkButton>} />
      <div className={s.seek}>
        <div><ListSearch view={view} label={a.t('search')} size="md" /></div>
        <div className={s.kind}><PlainPick<OpenFilter | 'all'> label={a.t('filter.state')} value={state} onChange={setState}
          options={(['all', ...OPEN_FILTERS] as const).map((f) => ({ value: f, label: f === 'all' ? t('state.all') : a.t(`filter.${f}`), aside: { text: String(count(f)) } }))} /></div>
        <div className={s.kind}><PlainPick<'new' | 'name'> label={t('order')} value={order} onChange={setOrder} options={[{ value: 'new', label: t('order.new') }, { value: 'name', label: t('order.name') }]} /></div>
      </div>
      <Area title={state === 'all' ? a.t('tab.open') :a.t(`filter.${state}`)} sign="hub" count={rows.length}
        action={<Button size="sm" variant="ghost" onPress={() => (LIVE ? refresh(a.live, false) : void a.opened.refetch())}>{a.t('act.check')}</Button>}>
        {a.opened.error && !a.rows.length ? <ErrorState title={t('opened.failed')} error={a.opened.error} onRetry={() => void a.opened.refetch()} size="sm" />
          : a.opened.isPending && !a.rows.length ? <Skeleton rows={6} />
            : rows.length ? <OpenedRows {...on} focus={focus} full={!phone} label={label} seeOpen={() => { view.setQ(''); setState('running'); }} things={things} rows={rows.slice(0, max)} />
              : a.rows.length ? <EmptyState size="sm" icon="search" title={a.t('nomatch.title')} body={a.t('nomatch.body')} />
                : <div className={s.nothing}><h3>{t('opened.none')}</h3><p>{t('opened.noneWhy')}</p></div>}
        {rows.length > max ? <div><Button size="sm" chip={false} onPress={() => setMax(max + STEP)}>{t('found.more', { count: Math.min(STEP, rows.length - max) })}</Button></div> : null}
      </Area>
    </LookPage>
  );
}
