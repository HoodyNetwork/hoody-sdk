// The Domains page's Free addresses view: every address of the account, what the plan includes and what is left of it.
// `?new=1` opens Get a free address, `?address=<name>.<domain>` one address.
import { AnatomySection, artDomain, Band, Button, DataTable, Disclosure, Drawing, EmptyState, FreePlanAvailability, HeldBand, PageLinkTo, StatStrip, useContainerNarrow, useDataView, useGo, useSearchParam, useStrings, type PageViews, type Stat, type ViewFilter } from '@kit';
import { Gauge, Gauges } from '@kit/look';
import { hostEnv } from '@core';
import { useMemo } from 'react';
import { Frame, ListCard } from '../parts/Frame';
import { links as billingLinks } from '../../billing/links';
import type { View } from '../parts/common';
import { links } from '../links';
import pageStrings from '../strings.en.json';
import { AddressDrawers, useAddressBook } from './Book';
import s from './Book.module.css';
import { useAddresses } from './data';
import { shownOf, type Address, type Shown } from './logic';
import strings from './strings.en.json';
import { RefusedBand } from './use';
import { asleepOn, at, type LimitsNow, type T } from './words';

const SEARCH: readonly string[] = ['address'];
const STATES: readonly (Shown | 'asleep')[] = ['live', 'asleep', 'getting_ready', 'moving', 'off', 'detached', 'suspended', 'frozen'];

/** The account's numbers, all from the limits read. An access key limited to realms gets only what the plan includes. */
function limitStats(t: T, { limits, changeAt, nameAt }: LimitsNow): Stat[] {
  if (!limits) return [];
  return [
    { label: t('limit.used'), value: limits.used === null ? t('limit.total', { total: limits.total }) : t('limit.usedOf', { used: limits.used, total: limits.total }), detail: t('limit.usedNote') },
    ...(limits.changesLeft === null ? [] : [{ label: t('limit.changes'), value: String(limits.changesLeft), detail: changeAt ? t('limit.next', { at: at(changeAt) }) : t('limit.changesNote', { max: limits.changesPerDay }) }]),
    ...(limits.newNamesLeft === null ? [] : [{ label: t('limit.names'), value: String(limits.newNamesLeft), detail: nameAt ? t('limit.next', { at: at(nameAt) }) : t('limit.namesNote', { max: limits.newNamesPerMonth }) }]),
  ];
}

/** The same numbers on a browser page: how much of each limit is used, each with its bar. A wait stands under them, because it
 *  stops the next press. */
function Left({ now }: { now: LimitsNow }) {
  const t = useStrings(strings);
  const { limits, changeAt, nameAt } = now;
  if (!limits) return null;
  const all = [
    ...(limits.used === null ? [] : [{ id: 'addresses', used: limits.used, max: limits.total, label: t('left.n.addresses') }]),
    ...(limits.changesLeft === null ? [] : [{ id: 'changes', used: Math.max(0, limits.changesPerDay - limits.changesLeft), max: limits.changesPerDay, label: t('left.n.changes') }]),
    ...(limits.newNamesLeft === null ? [] : [{ id: 'names', used: Math.max(0, limits.newNamesPerMonth - limits.newNamesLeft), max: limits.newNamesPerMonth, label: t('left.n.names') }]),
  ].filter((x) => x.max > 0);
  const wait = changeAt ? t('limit.wait', { at: at(changeAt) }) : nameAt ? t('left.noNames', { at: at(nameAt) }) : null;
  return (
    <div className={s.left}>
      {limits.used === null ? <span>{t('limit.lineTotal', { total: limits.total })}</span> : null}
      {all.length > 0 ? (
        <Gauges label={t('left.more')}>
          {all.map(({ id, used, max, label }) => {
            const of = t('left.of', { total: max });
            return <Gauge key={id} value={used} of={of} label={label} share={(used / max) * 100} says={`${used} ${of} ${label}`} />;
          })}
        </Gauges>
      ) : null}
      {wait ? <span className={s.wait}>{wait}</span> : null}
    </div>
  );
}

/** What people ask about free addresses, first behind the page's "?". Not in the page's own list (faq.ts): that one is found by
 *  Jump to, also where free addresses are off. */
const ABOUT = ['who', 'count', 'off', 'move', 'keep', 'own'] as const;

export function AddressesView({ views }: { views: PageViews<View> }) {
  const t = useStrings(strings);
  const p = useStrings(pageStrings);
  const go = useGo();
  const list = useAddresses(null);
  const rows = list.data;
  const [asked, setAsked] = useSearchParam('new');
  const [shownHost, setShownHost] = useSearchParam('address');
  const book = useAddressBook({
    rows, open: shownHost ?? null,
    // `gone`: a form that closes has asked by then (its `guardParams`), or its address is made or deleted.
    setOpen: (host) => setShownHost(host ?? undefined, { gone: host === null }),
    create: asked === '1' ? {} : null,
    setCreate: (v) => setAsked(v ? '1' : undefined, { gone: v === null }),
    onMade: (a) => go(`${links.addresses}?address=${encodeURIComponent(a.host)}`, { replace: true, keepScroll: true, gone: true }),
  });
  const { limits } = book.now;
  const { byId } = book.computers;
  const web = hostEnv().browserPage === true;
  const narrow = useContainerNarrow(760);
  const filters = useMemo<readonly ViewFilter<Address>[]>(() => [
    { id: 'state', label: t('filter.state'), value: (a) => (asleepOn(a, byId) ? 'asleep' : shownOf(a)), options: STATES.map((x) => ({ value: x, label: t(`state.${x}`) })) },
  ], [t, byId]);
  const view = useDataView<Address>({
    rows, columns: book.columns, getRowId: (r) => r.id, search: SEARCH, filters, pageSize: 25,
    isLoading: list.isPending, error: list.error ?? undefined,
  });
  const none = rows !== undefined && rows.length === 0;
  const get = () => setAsked('1');
  const plans = <PageLinkTo href={billingLinks.plans}>{t('limit.plans')}</PageLinkTo>;
  const over = limits !== null && limits.used !== null && limits.used > limits.total;
  return (
    <>
      <Frame
        title={p('title')}
        why={t('help')}
        primary={none ? undefined : { label: t('get'), icon: 'plus', onPress: get, isDisabled: book.createOff !== undefined, disabledReason: book.createOff }}
        views={views}
        questions={ABOUT.map((x) => ({ id: `free${x[0]!.toUpperCase()}${x.slice(1)}`, q: t(`about.${x}.q`), a: t(`about.${x}.a`), group: t('title') }))}
        stats={web ? <Left now={book.now} /> : <StatStrip label={t('yours')} items={limitStats(t, book.now)} appearance="quiet-ledger" narrow="rows" />}
        notice={
          <>
            {Array.from(book.changes.held).map((h) => (
              <HeldBand key={h.key} text={h.text} readOnly={false} onCheck={h.check} onDismiss={h.stop} overlayId="addresses-held-page" inFlight={h.checking} attempt={h.key} />
            ))}
            <RefusedBand refused={book.busyHere ? null : book.refused.shown} onDismiss={book.refused.clear} />
            {book.noNew ? <Band tone="neutral" icon="info" actions={book.noNewPlan ? plans : undefined}>{book.noNew}</Band> : book.now.full && limits ? (
              <Band tone="neutral" icon="info" actions={plans}>
                {over ? t('limit.over', { used: limits.used ?? 0, total: limits.total }) : t('limit.full', { total: limits.total })}
              </Band>
            ) : null}
            {list.capped ? <Band tone="neutral" icon="info">{t('more', { count: rows?.length ?? 0 })}</Band> : null}
          </>
        }
      >
        <ListCard><AnatomySection
          // In the card the table takes the card's insets (as on Addresses); a terminal has no card.
          id="domains-addresses" title={t('yours')} headless flush={!web}
          state={list.error && !rows ? { kind: 'failed', error: list.error, onRetry: list.refetch, busy: list.isFetching } : { kind: 'ready' }}
        >
          <DataTable
            label={t('yours')}
            columns={book.columns}
            view={view}
            {...(web ? { presentation: narrow ? 'list' as const : 'auto' as const, railLayout: { standalone: true }, railTextWord: true } : { toolbarSize: '32' as const })}
            search={t('search')}
            onRetry={list.refetch}
            onRefresh={list.refetch}
            noMatch={t('noMatch')}
            countLabel={(n) => t('count', { count: n })}
            actions={book.actions}
            storageKey="domains-addresses"
            empty={
              // An address opens something on a computer: with none in the account, first the server. What an address does stands
              // at the top of the page.
              <FreePlanAvailability picture={<Drawing art={artDomain} />}><EmptyState
                icon="link" picture={<Drawing art={artDomain} />} title={t('empty.title')} body={t('empty.body')}
                action={<Button variant="primary" icon="plus" onPress={get} isDisabled={book.createOff !== undefined} disabledReason={book.createOff}>{t('get')}</Button>}
              /></FreePlanAvailability>
            }
          />
        </AnatomySection></ListCard>
        {web ? null : (
          <AnatomySection id="domains-addresses-about" title={t('about.title')}>
            {ABOUT.map((x) => <Disclosure key={x} title={t(`about.${x}.q`)}>{t(`about.${x}.a`)}</Disclosure>)}
          </AnatomySection>
        )}
      </Frame>
      <AddressDrawers book={book} />
    </>
  );
}
