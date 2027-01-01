// Every whole machine, found by words, country and readiness, with the pointed one beside the list. Choosing one goes back
// to the offer; nothing is bought here. The Bare metal page keeps the full set of filters, and the reservations.
import { Button, EmptyState, ErrorState, Link, Notice, Skeleton, Switch, formatMemory, formatStorage, useDataView, useIsPhone, useStrings } from '@kit';
import { listingRules } from '@core';
import { ListSearch } from '@kit/data/ListSearch';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { PickFlag, PlacePick, PlainPick } from '../../../kit/pick';
import { placeLine } from '../../../kit/purchase/placeWords';
import { links } from '../links';
import lineupStrings from '../lineup/strings.en.json';
import type { useListings } from '../servers/data';
import { countries, fromTerm, type Listing, machinesIn, money, oneOfEach, rowOf, searchWords } from '../servers/logic';
import { countryName, localCountryName } from '../servers/parts/words';
import { machinesShown, type MachineSort } from './offers.pure';
import s from './getserver.module.css';
import strings from './strings.en.json';

const NO_COLUMNS: readonly never[] = [];
const ANYWHERE = 'any';

/** A machine is called by its processor, as on the Bare metal page: the listing's own name is the provider's. */
export const machineName = (l: Listing): string => l.cpu || l.name;

export function machineLine(w: ReturnType<typeof useStrings<typeof strings>>, l: Listing): string {
  const size = l.cores && l.ramGb && l.diskGb ? w('machine.line', { cores: l.cores, memory: formatMemory(l.ramGb), disk: formatStorage(l.diskGb) }) : l.cpu;
  return [size, l.bandwidthMbps ? listingRules.bandwidthLine(l.bandwidthMbps) : ''].filter(Boolean).join(' · ');
}

export function Machines({ read, selected, onSelect, children }: {
  read: ReturnType<typeof useListings>;
  selected: Listing | null;
  onSelect: (id: string) => void;
  /** Everything about the selected one. */
  children: ReactNode;
}) {
  const w = useStrings(strings);
  const lw = useStrings(lineupStrings);
  // On a phone the facts unfold under the pressed machine.
  const phone = useIsPhone();
  const [country, setCountry] = useState(ANYWHERE);
  const [sort, setSort] = useState<MachineSort>('price');
  const [now, setNow] = useState(false);
  const all = read.data?.listings;
  const places = useMemo(() => countries(all ?? [], localCountryName), [all]);
  const offered = useMemo(() => machinesShown(oneOfEach(all ?? []), { country: country === ANYWHERE ? '' : country, now, sort }), [all, country, now, sort]);
  const view = useDataView<Listing>({
    rows: offered, columns: NO_COLUMNS, getRowId: (l) => l.id, param: 'mach',
    search: (l) => [...searchWords(l, countryName(l.country)), localCountryName(l.country)],
  });
  const rows = view.matchedRows;
  const chosen = rowOf(rows, selected?.id)?.id;
  // Opened on a machine chosen before: its row is in sight. Once, never while the person scrolls or searches.
  const list = useRef<HTMLUListElement>(null);
  const loaded = !!all;
  useEffect(() => { if (loaded) list.current?.querySelector('[aria-current]')?.scrollIntoView?.({ block: 'nearest' }); }, [loaded]);
  const clear = () => { view.setQ(''); setCountry(ANYWHERE); setNow(false); };
  if (read.error) return <ErrorState size="sm" title={w('find.error')} error={read.error} onRetry={() => void read.refetch()} />;
  if (!all) return <Skeleton variant="list" rows={6} />;
  return (
    <div className={s.machines}>
      {read.railError ? <Notice level="warn">{w('find.half')} <Button size="sm" variant="ghost" onPress={() => void read.refetch()}>{w('again')}</Button></Notice> : null}
      <div className={s.find}>
        <div className={s.findWords}><ListSearch view={view} label={w('find')} size="md" /></div>
        <PlacePick label={w('find.country')} value={country} onChange={setCountry} className={s.findPick}
          places={[{ id: ANYWHERE, country: '', city: w('find.anywhere') }, ...places.map((p) => ({ id: p.code, country: p.code }))]} />
        <PlainPick<MachineSort> label={w('find.sort')} value={sort} onChange={setSort} className={s.findPick}
          options={(['price', 'ram', 'cores', 'delivery'] as const).map((v) => ({ value: v, label: w(`sort.${v}`) }))} />
      </div>
      <div className={s.findFoot}>
        <span role="status">{w('find.count', { count: machinesIn(rows) })}</span>
        <Switch label={w('find.now')} isSelected={now} onChange={setNow} />
        <span className={s.findLinks}>
          <Link variant="nav" href={links.servers()}>{w('find.more')}</Link>
          <Link variant="nav" href={links.servers({ tab: 'reservations' })}>{w('find.reservations')}</Link>
        </span>
      </div>
      {rows.length === 0 ? (
        <EmptyState size="sm" title={w('find.none')} action={<Button onPress={clear}>{w('find.clear')}</Button>} />
      ) : (
        <div className={s.split}>
          <ul ref={list} className={s.list}aria-label={w('machines.title')}>
            {rows.map((l) => {
              const from = fromTerm(l);
              return (
                <li key={l.id}>
                  <button type="button" className={s.machine} aria-current={l.id === chosen ? 'true' : undefined} onClick={() => onSelect(l.id)}>
                    <PickFlag code={l.country} place={placeLine(l)} />
                    <span className={s.words}><b>{machineName(l)}</b><span>{[machineLine(w, l), l.same && l.stockLeft ? lw('left', { count: l.stockLeft }) : ''].filter(Boolean).join(' · ')}</span></span>
                    <span className={s.end}>{from ? <><b>{money(from.totalCents)}</b><span>{w('days', { count: from.days })}</span></> : <span>{w('machine.none')}</span>}</span>
                  </button>
                  {phone && l.id === chosen &&<div className={s.detail}>{children}</div>}
                </li>
              );
            })}
          </ul>
          {!phone && <div className={s.detail}>{children}</div>}
        </div>
      )}
    </div>
  );
}
