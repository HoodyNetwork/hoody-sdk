// The Support page: your tickets with support, a thread per ticket and
// a New ticket drawer. The list: one exact API filter per segment (a filter change reads page one again,
// the cursor is bound to its filter), search over the loaded subjects only, Load more while a cursor comes back and no
// total (the API sends none). The thread is parts/Thread.tsx, the drawer parts/NewTicket.tsx.
// Account-wide: a token session, a realm sign-in or an account that cannot use support sees why instead.
import {
  Band,
  Button,
  DataTable,
  DetailPage,
  FirstUseState,
  ListDetailPage,
  MarkCell,
  NoAccessState,
  Row,
  RowNote,
  SegmentedControl,
  TextButton,
  createColumnHelper,
  followPageLink,
  formatRelative,
  lazyPanel,
  When,
  useContainerNarrow,
  useDataView,
  useDrawerParam,
  useGo,
  usePageLink,
  useSearchParam,
  useStrings,
  type ViewFilter,
} from '@kit';
import { hostEnv } from '@core';
import { useEffect, useMemo, useState } from 'react';
import { useUnreadCount } from './count';
import { pageFaq } from './faq';
import { useTickets } from './data';
import { noAccessOf, statusWord, type Ticket, type TicketStatus } from './logic';
import { SignOutAction } from './parts/SignOut';
import { CategoryMark } from './parts/CategoryMark';
import { CategoryWord, TicketStatus as StatusOf, TicketUnread } from './parts/Status';
import { Thread } from './parts/Thread';
import strings from './strings.en.json';

// The New ticket drawer (mounted only while open) arrives the first time it opens; held sends live in storage, not in it.
const NewTicket = lazyPanel(() => import('./parts/NewTicket'), 'NewTicket');

type Filter = 'all' | TicketStatus;
const FILTERS: readonly Filter[] = ['all', 'waiting_user', 'open', 'closed'];
const FILTER_KEY = { all: 'filter.all', waiting_user: 'filter.waitingYou', open: 'filter.waitingSupport', closed: 'filter.closed' } as const;
const col = createColumnHelper<Ticket>();

export default function SupportPage() {
  const t = useStrings(strings);
  const [raw, setRaw] = useSearchParam('status');
  const [selectedId] = useSearchParam('sel');
  const filter: Filter = FILTERS.includes(raw as Filter) ? (raw as Filter) : 'all';
  const status = filter === 'all' ? null : filter;
  const list = useTickets(status);
  const unread = useUnreadCount();
  const [table, setTable] = useState(false);
  const narrow = useContainerNarrow(720);
  const web = hostEnv().browserPage === true;
  const [newOpen, openNew, closeNew] = useDrawerParam('new');
  const [followUp, setFollowUp] = useState<Ticket | undefined>(undefined);
  // A created ticket to open once the drawer has closed: the close may step back in history, which lands later, so
  // opening it at once would race the close, and the drawer's guard would ask to discard what was just sent.
  const [openAfterClose, setOpenAfterClose] = useState<string | null>(null);
  const guideLink = usePageLink('guide');
  const go = useGo();

  // A Load more cursor the server no longer takes (INVALID_CURSOR): start again from page one, on its own once per
  // visit to a filter (any filter change, back to an earlier one too, gives the next visit its own). A refusal after
  // that is the partial band's error, whose Try again starts again from page one too (reading the refused cursor
  // again cannot help).
  const [restartedFor, setRestartedFor] = useState<Filter | null>(null);
  const [visiting, setVisiting] = useState<Filter>(filter);
  if (visiting !== filter) {
    setVisiting(filter);
    setRestartedFor(null);
  }
  const refused = list.cursorRefused;
  const { restart } = list;
  useEffect(() => {
    if (refused && restartedFor !== filter) {
      setRestartedFor(filter);
      restart();
    }
  }, [refused, restartedFor, filter, restart]);

  const asList = web && !table;
  const split = web && selectedId !== undefined;
  const statusLabels = useMemo(
    () => [t('status.waitingYou'), t('status.waitingSupport'), t('status.closed'), t('status.closedForGood')],
    [t],
  );
  const columns = useMemo(
    () => [
      col.display({
        id: 'lead',
        header: t('col.subject'),
        enableSorting: false,
        meta: { list: 'lead', table: false },
        cell: (c) => <CategoryMark category={c.row.original.category} unread={c.row.original.unread ? <TicketUnread unread /> : undefined} />,
      }),
      col.accessor('subject', {
        header: t('col.subject'),
        meta: { pinned: true, list: 'primary', listWraps: true },
        // In table presentation the unread mark keeps one start gutter across rows; list rows carry it on CategoryMark.
        cell: (c) => (
          <MarkCell
            mark={asList ? undefined : <TicketUnread unread={c.row.original.unread} />}
            gutter={!asList}
            weight={c.row.original.unread ? 'strong' : c.row.original.status === 'closed' ? 'quiet' : undefined}
          >
            {c.getValue()}
          </MarkCell>
        ),
      }),
      col.accessor('category', {
        header: t('col.category'),
        meta: { width: '140px', priority: 3, list: 'meta' },
        cell: (c) => <CategoryWord category={c.getValue()} />,
      }),
      col.accessor('lastMessageAt', { header: t('col.last'), meta: { width: '140px', align: 'end', priority: 2, list: 'meta' }, cell: (c) => <When at={c.getValue()} text={formatRelative(c.getValue())} /> }),
      // In the narrow split pane, move status into the meta line so subjects keep the full row width; in the full-width
      // list, keep an end-aligned status column with reserved label width so all rows line up cleanly.
      col.accessor('status', {
        header: t('col.status'),
        meta: { width: '200px', priority: 1, list: split ? 'meta' : 'status' },
        cell: (c) => <StatusOf ticket={c.row.original} {...(!split && asList ? { columnLabels: statusLabels } : {})} />,
      }),
      ...(!split
        ? [
            col.display({
              id: 'next',
              header: t('col.status'),
              enableSorting: false,
              meta: { table: false, list: 'meta', listWraps: true },
              cell: (c) => <RowNote>{t(`next.${statusWord(c.row.original)}`)}</RowNote>,
            }),
          ]
        : []),
    ],
    [t, asList, split, statusLabels],
  );

  // The status filter is the table's own segmented filter (it folds into Filters when the list pane is narrow, as on
  // every list page). It only picks what to load: each value is one exact API filter, read from ?status above.
  const filters = useMemo<ViewFilter<Ticket>[]>(
    () => [
      {
        id: 'status',
        label: t('filter.status'),
        display: 'segmented',
        required: true,
        defaultValue: 'all',
        apply: false,
        value: () => filter,
        options: FILTERS.map((f) => ({ value: f, label: t(FILTER_KEY[f]) })),
      },
    ],
    [t, filter],
  );
  // A full list shares the page scroll with Questions. Cursor lists keep their own Load more action.
  const preview = web && !selectedId && !list.paged && !list.nextCursor;
  const view = useDataView<Ticket>({
    pageSize: preview ? 6 : undefined,
    more: preview,
    rows: list.rows,
    columns,
    getRowId: (r) => r.id,
    search: ['subject'],
    filters,
    isLoading: list.isPending,
    error: list.error,
  });

  // The list toolbar folds all its filters. Keep the status choices one press away
  // when there is room, using the very same filter and cursor reset as the tray.
  const statusChip = web && !narrow && !view.activeId ? view.chips.find((chip) => chip.id === 'status') : undefined;

  useEffect(() => {
    if (openAfterClose === null || newOpen !== undefined) return;
    setOpenAfterClose(null);
    view.open(openAfterClose);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the close has landed, not on every view change
  }, [openAfterClose, newOpen]);

  const created = (ticket: Ticket | undefined) => {
    if (ticket) setOpenAfterClose(ticket.id);
    closeNew();
    setFollowUp(undefined);
  };
  const startNew = (from?: Ticket) => {
    setFollowUp(from);
    openNew('1');
  };

  // A session that cannot use Support keeps the page header and explains why with a way out.
  const noAccessHeader = { title: t('title'), subtitle: t('subtitle') };
  if (!list.account) {
    return (
      <DetailPage header={noAccessHeader}>
        <NoAccessState body={t('access.signIn')} action={<SignOutAction />} />
      </DetailPage>
    );
  }
  const err = list.error as { code?: string | null; status?: number | null } | null;
  const no = err ? noAccessOf(err.code, err.status) : null;
  if (no) {
    return (
      <DetailPage header={noAccessHeader}>
        <NoAccessState body={t(`access.${no}`)} action={<SignOutAction />} />
      </DetailPage>
    );
  }

  const isEmpty = filter === 'all' && list.rows?.length === 0 && !list.nextCursor;
  const badgeUnchecked = unread === null && Boolean(list.rows);
  return (
    <>
      <ListDetailPage
        mode="fill"
        emptyAsFrame
        storageKey="support"
        faq={{ items: pageFaq(t).items }}
        header={{
          title: t('title'),
          subtitle: t('subtitle'),
          primary: isEmpty ? undefined : { label: t('action.new'), icon: 'plus', onPress: () => startNew() },
          // An open ticket's reply box owns the one filled button (Send); New ticket stays, quiet.
          primaryQuiet: view.activeId !== undefined,
        }}
        banner={
          list.dropped > 0 || badgeUnchecked || list.partial ? (
            <>
              {list.dropped > 0 && (
                <Band
                  tone="warn"
                  // noDetails: the list answered; a ticket it could not read comes without a rejection, so the count says how many.
                  actions={
                    <Button size="sm" icon="reload" onPress={() => void list.refetch()}>
                      {t('action.refresh')}
                    </Button>
                  }
                >
                  {t('list.dropped', { count: list.dropped })}
                </Band>
              )}
              {list.partial ? (
                <Band
                  tone="warn"
                  error={list.partialError}
                  actions={
                    <Button size="sm" onPress={list.retryPartial}>
                      {t('action.retry')}
                    </Button>
                  }
                >
                  {badgeUnchecked ? t('list.partialBoth') : t('list.partial')}
                </Band>
              ) : badgeUnchecked ? (
                <Band tone="neutral" /* noDetails: the unread-count check failed in the background; no rejection object is kept and the list itself stays usable */>
                  {t('list.badgePartial')}
                </Band>
              ) : null}
            </>
          ) : undefined
        }
        list={
          <>
            <DataTable
              label={t('title')}
              columns={columns}
              presentation={asList ? 'list' : 'auto'}
              fill={!web || Boolean(selectedId)}
              toolbarActions={web && !narrow && !view.activeId ? [{ id: 'table', label: t('list.table'), selected: table, onSelectedChange: setTable }] : undefined}
              rowMark={(r) => (r.status === 'waiting_user' ? 'acc' : false)}
              view={statusChip ? { ...view, chips: view.chips.filter((chip) => chip !== statusChip) } : view}
              toolbarEnd={statusChip ? (
                <SegmentedControl
                  label={statusChip.label}
                  variant="folder"
                  value={filter}
                  onChange={(id) => statusChip.onChange(id)}
                  items={statusChip.options.map((option) => ({ id: option.value, label: option.label }))}
                />
              ) : undefined}
              onRetry={list.refetch}
              onRefresh={web && list.error && !list.rows?.length ? undefined : list.refetch}
              noMatch={t('noMatch')}
              // With a next cursor the API sends no total: what is loaded, and that more can be loaded (said once). A
              // search counts its matches; the foot says which loaded tickets it searched.
              countLabel={(n) => (list.nextCursor && !view.query.q ? t('countMore', { count: n }) : t('count', { count: n }))}
              onRowAction={(r) => view.open(r.id)}
              storageKey="support"
              search={t('search')}
              empty={
                <FirstUseState
                  icon="mail"
                  title={filter === 'all' ? t('empty.title') : t(`empty.${filter}`)}
                  body={filter === 'all' ? t('empty.body') : t('empty.filteredBody')}
                  action={
                    // No ticket at all: the first step. An empty status only: the way back to every ticket (New ticket
                    // stays the header's one filled button).
                    filter === 'all' ? (
                      <Button variant="primary" icon="plus" onPress={() => startNew()}>
                        {t('action.new')}
                      </Button>
                    ) : (
                      <Button onPress={() => setRaw(undefined)}>{t('empty.showAll')}</Button>
                    )
                  }
                  {...(guideLink && filter === 'all'
                    ? {
                        learn: <TextButton onPress={() => followPageLink(guideLink, go)}>{t('empty.learn')}</TextButton>,
                      }
                    : {})}
                />
              }
            />
            {/* The count is the toolbar's; the foot says only what a search covers, and holds Load more. */}
            {list.rows && list.rows.length > 0 && (Boolean(view.query.q) || Boolean(list.nextCursor)) ? (
              <Row gap={2} wrap justify="between">
                <RowNote>{view.query.q ? t('search.note', { count: list.rows.length }) : ''}</RowNote>
                {list.nextCursor ? (
                  <Button size="sm" onPress={list.loadMore} busy={list.loadingMore}>
                    {t('action.loadMore')}
                  </Button>
                ) : null}
              </Row>
            ) : null}
          </>
        }
        detail={view.activeId === undefined ? null : <Thread key={view.activeId} id={view.activeId} onBack={() => view.open(undefined)} onNewTicket={startNew} covered={newOpen !== undefined} />}
      />
      {newOpen !== undefined && <NewTicket key={followUp?.id ?? 'new'} onClose={() => (closeNew(), setFollowUp(undefined))} onCreated={created} {...(followUp ? { followUp } : {})} />}
    </>
  );
}
