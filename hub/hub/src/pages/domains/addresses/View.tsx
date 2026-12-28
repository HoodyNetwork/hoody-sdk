// The Domains page's Free addresses view: every address of the account, what the plan includes and what is left of it.
// `?new=1` opens Get a free address, `?address=<name>.<domain>` one address.
import { AnatomySection, artDomain, Band, Button, DataTable, Disclosure, Drawing, EmptyState, HeldBand, PageLinkTo, StatStrip, TablePage, useDataView, useGo, useSearchParam, useStrings, type PageViews, type Stat, type ViewFilter } from '@kit';
import { useMemo } from 'react';
import { links as billingLinks } from '../../billing/links';
import type { View } from '../parts/common';
import { links } from '../links';
import pageStrings from '../strings.en.json';
import { AddressDrawers, useAddressBook } from './Book';
import { useAddresses } from './data';
import { shownOf, type Address, type Shown } from './logic';
import strings from './strings.en.json';
import { RefusedBand } from './use';
import { at, type LimitsNow, type T } from './words';

const SEARCH: readonly string[] = ['address'];
const STATES: readonly Shown[] = ['live', 'getting_ready', 'moving', 'off', 'detached', 'suspended', 'frozen'];

/** The account's numbers, all from the limits read. An access key limited to realms gets only what the plan includes. */
function limitStats(t: T, { limits, changeAt, nameAt }: LimitsNow): Stat[] {
  if (!limits) return [];
  return [
    { label: t('limit.used'), value: limits.used === null ? t('limit.total', { total: limits.total }) : t('limit.usedOf', { used: limits.used, total: limits.total }), detail: t('limit.usedNote') },
    ...(limits.changesLeft === null ? [] : [{ label: t('limit.changes'), value: String(limits.changesLeft), detail: changeAt ? t('limit.next', { at: at(changeAt) }) : t('limit.changesNote', { max: limits.changesPerDay }) }]),
    ...(limits.newNamesLeft === null ? [] : [{ label: t('limit.names'), value: String(limits.newNamesLeft), detail: nameAt ? t('limit.next', { at: at(nameAt) }) : t('limit.namesNote', { max: limits.newNamesPerMonth }) }]),
  ];
}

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
  const filters = useMemo<readonly ViewFilter<Address>[]>(() => [
    { id: 'state', label: t('filter.state'), value: shownOf, options: STATES.map((s) => ({ value: s, label: t(`state.${s}`) })) },
  ], [t]);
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
      <TablePage
        header={{
          title: p('title'), appearance: 'display', subtitle: t('help'),
          primary: none ? undefined : { label: t('get'), icon: 'plus', onPress: get, isDisabled: book.createOff !== undefined, disabledReason: book.createOff },
        }}
        views={views}
        stats={<StatStrip label={t('yours')} items={limitStats(t, book.now)} appearance="quiet-ledger" narrow="rows" />}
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
        <AnatomySection
          id="domains-addresses" title={t('yours')} headless flush
          state={list.error && !rows ? { kind: 'failed', error: list.error, onRetry: list.refetch, busy: list.isFetching } : { kind: 'ready' }}
        >
          <DataTable
            label={t('yours')}
            columns={book.columns}
            view={view}
            toolbarSize="32"
            search={t('search')}
            onRetry={list.refetch}
            onRefresh={list.refetch}
            noMatch={t('noMatch')}
            countLabel={(n) => t('count', { count: n })}
            actions={book.actions}
            storageKey="domains-addresses"
            empty={
              <EmptyState
                icon="link" picture={<Drawing art={artDomain} />} title={t('empty.title')} body={t('empty.body')}
                action={<Button variant="primary" icon="plus" onPress={get} isDisabled={book.createOff !== undefined} disabledReason={book.createOff}>{t('get')}</Button>}
              />
            }
          />
        </AnatomySection>
        {/* Not in the page's questions (faq.ts): those show, and are found by Jump to, also where free addresses are off. */}
        <AnatomySection id="domains-addresses-about" title={t('about.title')}>
          <Disclosure title={t('about.who.q')}>{t('about.who.a')}</Disclosure>
          <Disclosure title={t('about.count.q')}>{t('about.count.a')}</Disclosure>
          <Disclosure title={t('about.off.q')}>{t('about.off.a')}</Disclosure>
          <Disclosure title={t('about.move.q')}>{t('about.move.a')}</Disclosure>
          <Disclosure title={t('about.keep.q')}>{t('about.keep.a')}</Disclosure>
          <Disclosure title={t('about.own.q')}>{t('about.own.a')}</Disclosure>
        </AnatomySection>
      </TablePage>
      <AddressDrawers book={book} />
    </>
  );
}
