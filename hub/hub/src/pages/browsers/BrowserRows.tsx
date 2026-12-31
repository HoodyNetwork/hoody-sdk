// All browsers the page knows, what waits for the person on top, then the computers that are off. The menu shows only those
// that run (menu.ts); this is the whole list, with search and open by number.
import { computerSel } from '@core';
import { Button, Disclosure, IconButton, RowNote, formatTime, useDataView, useGo, usePageLink, useStrings } from '@kit';
import { ListSearch } from '@kit/data/ListSearch';
import { Area, Rows, ThingRow } from '@kit/look';
import { links } from '../computers/links';
import { browserLink } from './links';
import type { Item } from './logic';
import strings from './strings.en.json';
import s from './browser.module.css';

const NO_COLUMNS: readonly never[] = [];
const SEARCH_FROM = 8;
/** Up to this many rows in all, the computers that are off stand open. */
const SHORT = 8;

export function BrowserRows({ rows, selected, lookup, reload, reading }: {
  rows: readonly Item[]; selected: string | undefined; lookup: () => void; reload: () => void; reading: boolean;
}) {
  const t = useStrings(strings);
  const go = useGo();
  const computerLink = usePageLink('computers');
  const checked = rows.find(row => row.id === selected)?.entry?.checked;
  const view = useDataView<Item>({
    rows, columns: NO_COLUMNS, getRowId: row => row.id, param: 'rows',
    search: row => [row.host.name, t('numberLabel', { n: row.index }), row.site, row.entry?.name, row.host.place, row.state],
  });
  const words = view.q.trim();
  const found = view.matchedRows;
  const on = found.filter(row => row.available);
  const off = found.filter(row => !row.available);
  const draw = (row: Item) => <ThingRow key={row.id} colour={row.host.color ?? null} name={t('address', { computer: row.host.name, n: row.index })}
    state={{ tone: row.tone, label: row.tone === 'on' && row.site && row.site !== 'about:blank' ? t('on', { site: row.site }) : row.state }}
    {...(row.host.place && !row.available ? { place: { country: row.country, name: row.host.city ?? row.host.place } } : {})}
    end={row.time || undefined}
    {...(row.available ? { onPress: () => go(browserLink(row.id)), selected: row.id === selected }
      : computerLink?.kind === 'hub' ? { href: links.item(computerSel(row.computer)) } : {})} />;
  return (
    <Area title={t('notRunning')} sign="list" count={rows.length} className={s.list}
      action={<>
        <IconButton icon="reload" size="sm" label={checked ? t('refreshed', { time: formatTime(checked) }) : t('refresh')} isDisabled={reading} onPress={reload} />
        <Button size="sm" onPress={lookup}>{t('number')}</Button>
      </>}>
      {rows.filter(row => row.available).length >= SEARCH_FROM && <ListSearch view={view} label={t('search')} />}
      {on.length > 0 && <Rows label={t('all')}>{on.map(draw)}</Rows>}
      {!found.length && <RowNote>{t('noMatch')}</RowNote>}
      {off.length > 0 && <Disclosure title={t('off', { count: off.length })} {...(words ? { isExpanded: true } : { defaultExpanded: rows.length <= SHORT })}>
        <Rows label={t('off', { count: off.length })}>{off.map(draw)}</Rows>
      </Disclosure>}
    </Area>
  );
}
